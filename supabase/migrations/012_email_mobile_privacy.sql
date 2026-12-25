-- PHCCL 012 — Email and Mobile Privacy Controls   (rev 2: rewritten to be compatible with 010/011)
-- Run AFTER 011. Safe to re-run.
--
-- rev 1 of this file also re-created phccl_list_match_assignments, phccl_my_assigned_matches, phccl_team_nominees_get and
-- phccl_system_health from a pre-011 schema. On a database that already has 011 that fails (42P13: "cannot change return type")
-- and, worse, would have removed 011's columns (scheduled_at, claim_status, toss_state, my_slot, ...) if forced through.
-- Those four are therefore NOT touched here: they keep their 011 shape and the scorer screens keep working.
--
-- What this does:
--  1. phccl_my_email()  — a user can read their OWN email.
--  2. phccl_private.redact_email() — returns '***@***.***' unless the caller is a super admin or it is the caller's own address.
--  3. phccl_list_scorers / phccl_list_all_users / phccl_list_teams / phccl_list_registrations now redact emails, and the
--     registration contact (mobile) is visible to super admins only.
-- Optional (commented out at the bottom): redact scorer e-mails in the league-wide match list.

-- ═══ 1. Helper: get my own email ═══════════════════════════════════════════════════════
create or replace function public.phccl_my_email()
returns text language sql stable security definer set search_path=public,auth as $$
  select coalesce((select email from auth.users where id=(select auth.uid())),'')
$$;
-- new functions are executable by PUBLIC (incl. anon) by default in Postgres: close that door, then open it for signed-in users only
revoke execute on function public.phccl_my_email() from public, anon;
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

comment on function public.phccl_my_email() is
  'Returns the authenticated user''s own email address. Used for self-viewing profile data.';
comment on function phccl_private.redact_email(text) is
  'Redacts email addresses to ***@***.*** unless the caller is a super admin or viewing their own email.';

-- ═══ OPTIONAL — league-wide match list: hide scorer / creator / backup e-mails from non-super-admins ═══
-- Same columns and types as 011, so it is a drop-in replacement. Effect in the app: "Scorer: <name>" in Matches shows ***
-- to team admins / other scorers (the row's own scorer still sees their own address). Uncomment ONLY if you want that.
/*
create or replace function public.phccl_list_match_assignments(p_status text default 'open', p_limit int default 100) returns table(
  match_id uuid, title text, team_a text, team_b text, overs int, status text, scorer_email text, created_by_email text,
  created_at timestamptz, updated_at timestamptz, session_active boolean, can_manage boolean,
  scheduled_at timestamptz, tournament_id text, backup_email text, claim_status text, toss_state text, setup_ok boolean)
language sql stable security definer set search_path=public,auth as $$
  select a.match_id,a.title,a.team_a,a.team_b,a.overs,a.status,
         phccl_private.redact_email((select email::text from auth.users where id=a.scorer_id)),
         phccl_private.redact_email((select email::text from auth.users where id=a.created_by)),
         a.created_at,a.updated_at,
         (a.session_id is not null and a.session_at>now()-make_interval(secs=>(public.phccl_setting('session_ttl_seconds'))::text::int)),
         phccl_private.can_manage(a), a.scheduled_at,a.tournament_id,
         phccl_private.redact_email((select email::text from auth.users where id=a.backup_scorer_id)),
         a.claim_status,
         (select t.state from public.phccl_match_toss t where t.match_id=a.match_id), phccl_private.setup_ok(a.setup)
  from public.phccl_match_assignments a
  where public.phccl_is_scorer()
    and (public.phccl_is_admin() or a.created_by=(select auth.uid()) or a.scorer_id=(select auth.uid()) or a.backup_scorer_id=(select auth.uid())
         or public.phccl_ta_of_match(a.setup) or (a.tournament_id is not null and phccl_private.t_rank(a.tournament_id)>=1))
    and case coalesce(p_status,'open') when 'open' then a.status in ('scheduled','live') when 'all' then true else a.status=p_status end
  order by a.updated_at desc
  limit least(greatest(coalesce(p_limit,100),1),500)
$$;
*/
