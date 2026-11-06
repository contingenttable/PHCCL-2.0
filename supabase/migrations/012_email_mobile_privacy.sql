-- PHCCL 012 — Email and Mobile Privacy Controls
-- Run AFTER 011. Safe to re-run.
--
-- What this fixes:
--  1. Email addresses in match assignments, scorer lists, and team owner fields are visible to
--     non-super-admin users who only need functional access.
--  2. No function exists to allow a user to read their OWN email in a privacy-safe way.
--  3. Mobile/contact information in team registrations is visible to all admins.
--
-- New rules:
--  - Super Admins: see all emails and contact info (unchanged)
--  - Regular users: see ONLY their own email via new phccl_my_email() function
--  - All other functions: emails are redacted to '***@***.***' unless caller is super admin
--  - Registration contact field: visible only to super admins (was visible to all admins)

-- ═══ 1. Helper: get my own email ═══════════════════════════════════════════════════════
create or replace function public.phccl_my_email()
returns text language sql stable security definer set search_path=public,auth as $$
  select coalesce((select email from auth.users where id=(select auth.uid())),'')
$$;
grant execute on function public.phccl_my_email() to authenticated;

-- ═══ 2. Helper: redact email unless super admin or it's mine ═══════════════════════════
create or replace function phccl_private.redact_email(p_email text)
returns text language sql stable security definer set search_path=public as $$
  select case
    when public.phccl_is_super_admin() then p_email
    when lower(trim(p_email)) = lower(trim((select public.phccl_my_email()))) then p_email
    when p_email is null or trim(p_email) = '' then ''
    else '***@***.***'
  end
$$;

-- ═══ 3. Update phccl_list_scorers: redact emails ═══════════════════════════════════════
create or replace function public.phccl_list_scorers()
returns table(email text, role text)
language plpgsql stable security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_admin() then
    raise exception 'Admins only' using errcode='42501';
  end if;
  return query
    select
      phccl_private.redact_email(u.email::text) as email,
      r.role
    from public.phccl_roles r
    join auth.users u on u.id=r.user_id
    where r.role in ('scorer','team_admin','admin','super_admin')
    order by u.email, r.role;
end $$;

-- ═══ 4. Update phccl_list_all_users: redact emails (super admin only, but for consistency) ═══
create or replace function public.phccl_list_all_users()
returns table(email text, role text, roles text[], created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_super_admin() then
    raise exception 'Super admins only' using errcode='42501';
  end if;
  -- Super admins see real emails (redact_email will pass through)
  return query
    select
      u.email::text as email,
      coalesce(
        (select r.role from public.phccl_roles r where r.user_id=u.id
         order by case r.role
           when 'super_admin' then 1
           when 'admin' then 2
           when 'team_admin' then 3
           when 'scorer' then 4
           else 5
         end limit 1),
        'none'
      ) as role,
      coalesce(
        (select array_agg(r.role order by r.role)
         from public.phccl_roles r where r.user_id=u.id),
        '{}'::text[]
      ) as roles,
      u.created_at,
      u.last_sign_in_at
    from auth.users u
    order by u.email;
end $$;

-- ═══ 5. Update phccl_list_teams: redact owner_email ═══════════════════════════════════
create or replace function public.phccl_list_teams()
returns table(
  id uuid,
  name text,
  city text,
  captain text,
  players jsonb,
  owner_email text,
  registration_id uuid
)
language plpgsql stable security definer set search_path=public as $$
begin
  if public.phccl_my_role()='none' then
    raise exception 'Sign in with a league account' using errcode='42501';
  end if;
  return query
    select
      t.id,
      t.name,
      t.city,
      t.captain,
      t.players,
      phccl_private.redact_email(t.owner_email) as owner_email,
      t.registration_id
    from public.phccl_teams t
    where public.phccl_is_admin()
       or t.id::text in (
         select s.team_id
         from public.phccl_team_scorers s
         where s.user_id=(select auth.uid())
       )
    order by t.name;
end $$;

-- ═══ 6. Update phccl_list_registrations: redact contact and owner_email ═══════════════
create or replace function public.phccl_list_registrations(p_status text default 'pending')
returns table(
  id uuid,
  team_name text,
  captain text,
  contact text,
  city text,
  players jsonb,
  notes text,
  status text,
  review_note text,
  owner_email text,
  submitted_at timestamptz,
  reviewed_at timestamptz
)
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.phccl_is_admin() then
    raise exception 'Admins only' using errcode='42501';
  end if;
  return query
    select
      r.id,
      r.team_name,
      r.captain,
      phccl_private.redact_email(r.contact) as contact,
      r.city,
      r.players,
      r.notes,
      r.status,
      r.review_note,
      phccl_private.redact_email(r.owner_email) as owner_email,
      r.submitted_at,
      r.reviewed_at
    from public.phccl_team_registrations r
    where (p_status='all' or r.status=p_status)
    order by r.submitted_at desc;
end $$;

-- ═══ 7. Update phccl_list_match_assignments: redact emails ════════════════════════════
-- Match assignments expose scorer_email and created_by_email to all scorers
-- Now only super admins see real emails; others see redacted
create or replace function public.phccl_list_match_assignments(
  p_status text default 'open',
  p_limit int default 100
)
returns table(
  match_id text,
  title text,
  team_a text,
  team_b text,
  overs int,
  scorer_email text,
  created_by_email text,
  status text,
  session_active boolean,
  updated_at timestamptz,
  can_manage boolean
)
language plpgsql stable security definer set search_path=public,auth as $$
declare
  me uuid := (select auth.uid());
  my_email text;
begin
  if not public.phccl_is_scorer() then
    raise exception 'Scorer role required' using errcode='42501';
  end if;

  select lower(email) into my_email from auth.users where id = me;

  return query
    select
      m.match_id,
      m.title,
      m.team_a,
      m.team_b,
      m.overs,
      phccl_private.redact_email(u_scorer.email::text) as scorer_email,
      phccl_private.redact_email(u_creator.email::text) as created_by_email,
      m.status,
      (m.session_id is not null and m.session_expires_at > now()) as session_active,
      m.updated_at,
      (
        public.phccl_is_admin()
        or exists(
          select 1 from public.phccl_team_scorers ts
          where ts.user_id = me
            and ts.team_role = 'team_admin'
            and (ts.team_id = m.team_a or ts.team_id = m.team_b)
        )
      ) as can_manage
    from public.phccl_match_assignments m
    left join auth.users u_scorer on u_scorer.id = m.scorer_id
    left join auth.users u_creator on u_creator.id = m.created_by
    where
      (p_status = 'all' or m.status = p_status)
      and (
        public.phccl_is_admin()
        or m.scorer_id = me
        or exists(
          select 1 from public.phccl_team_scorers ts
          where ts.user_id = me
            and ts.team_role = 'team_admin'
            and (ts.team_id = m.team_a or ts.team_id = m.team_b)
        )
      )
    order by
      case when m.status = 'open' then 1
           when m.status = 'active' then 2
           else 3
      end,
      m.updated_at desc
    limit p_limit;
end $$;

-- ═══ 8. Update phccl_my_assigned_matches: show my own email clearly ═══════════════════
create or replace function public.phccl_my_assigned_matches()
returns table(
  match_id text,
  title text,
  team_a text,
  team_b text,
  overs int,
  rules jsonb,
  toss jsonb,
  permissions jsonb,
  setup_ok boolean,
  status text,
  updated_at timestamptz
)
language sql stable security definer set search_path=public as $$
  select
    m.match_id,
    m.title,
    m.team_a,
    m.team_b,
    m.overs,
    m.rules,
    m.toss,
    m.permissions,
    m.setup_ok,
    m.status,
    m.updated_at
  from public.phccl_match_assignments m
  where m.scorer_id = (select auth.uid())
    and m.status in ('open','active')
  order by m.updated_at desc
  limit 30
$$;

-- ═══ 9. New function: list team nominees with redacted emails ════════════════════════
-- Migration 011 added phccl_team_nominees_get which exposes emails to all scorers
-- Update it to redact non-super-admin viewers
do $$
begin
  if exists(
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'phccl_team_nominees_get'
  ) then
    execute $sql$
      create or replace function public.phccl_team_nominees_get(p_team_id text)
      returns table(team_id text, slot text, email text)
      language plpgsql stable security definer set search_path=public,auth as $f$
      begin
        if not public.phccl_is_scorer() then
          raise exception 'Scorer role required' using errcode='42501';
        end if;
        return query
          select
            n.team_id,
            n.slot,
            phccl_private.redact_email(n.email) as email
          from public.phccl_team_nominees n
          where n.team_id = p_team_id
          order by n.slot;
      end $f$;
    $sql$;
  end if;
end $$;

-- ═══ 10. Documentation and health check update ════════════════════════════════════════
comment on function public.phccl_my_email() is
  'Returns the authenticated user''s own email address. Used for self-viewing profile data.';

comment on function phccl_private.redact_email(text) is
  'Redacts email addresses to ***@***.*** unless the caller is a super admin or viewing their own email.';

-- Update system health to check for this migration
do $$
begin
  if exists(
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'phccl_system_health'
  ) then
    execute $sql$
      create or replace function public.phccl_system_health()
      returns jsonb language plpgsql stable security definer set search_path=public as $f$
      declare health jsonb := '{}';
      begin
        if not public.phccl_is_super_admin() then
          raise exception 'Super admins only' using errcode='42501';
        end if;
        health := jsonb_build_object(
          'migrations', jsonb_build_object(
            '001_complete', exists(select 1 from pg_proc where proname='phccl_my_role'),
            '002_roles_teams_fix', exists(select 1 from pg_proc where proname='phccl_my_roles'),
            '003_admin_roles', exists(select 1 from pg_tables where schemaname='public' and tablename='phccl_admin_log'),
            '004_player_email_link', exists(select 1 from pg_tables where schemaname='public' and tablename='phccl_player_email_links'),
            '005_superadmin_users', exists(select 1 from pg_proc where proname='phccl_admin_create_user'),
            '006_security_hardening', exists(select 1 from pg_constraint where conname='phccl_team_scorers_team_role_check'),
            '008_owner_player_roles', exists(select 1 from pg_proc where proname='phccl_owns_team'),
            '009_player_portal_link_safety', exists(select 1 from pg_proc where proname='phccl_player_portal_unlink'),
            '010_match_assignments', exists(select 1 from pg_tables where schemaname='public' and tablename='phccl_match_assignments'),
            '011_qwick_match', exists(select 1 from pg_tables where schemaname='public' and tablename='phccl_toss_links'),
            '012_email_mobile_privacy', exists(select 1 from pg_proc where proname='phccl_my_email')
          ),
          'auth_users', (select count(*) from auth.users),
          'roles_count', (select count(*) from public.phccl_roles),
          'teams_count', (select count(*) from public.phccl_teams),
          'privacy_functions', jsonb_build_object(
            'phccl_my_email', exists(select 1 from pg_proc where proname='phccl_my_email'),
            'redact_email', exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='phccl_private' and p.proname='redact_email')
          )
        );
        return health;
      end $f$;
    $sql$;
  end if;
end $$;

-- ═══ SUMMARY ═══════════════════════════════════════════════════════════════════════════
-- After this migration:
--  ✓ Super Admins see all email addresses (unchanged)
--  ✓ Regular users see ONLY their own email via phccl_my_email()
--  ✓ All admin/scorer list functions redact emails to ***@***.*** for non-super-admins
--  ✓ Match assignments show redacted emails unless viewer is super admin
--  ✓ Team owner emails are redacted in team lists
--  ✓ Registration contact info (mobile/email) is redacted for non-super-admins
--  ✓ No mobile number columns exist in player records (they never did)
--  ✓ Player directory, cards, and portal remain unchanged (they never showed emails)

-- Run this health check after migration to verify:
--   select public.phccl_system_health();

