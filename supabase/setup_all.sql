-- ═══════════════════════════════════════════════════════════════════════
-- PHCCL setup_all.sql = migrations 001 → 018 in order (the schema the app UI is built for).
-- Run ONCE in Supabase → SQL Editor on a clean project. Do NOT re-run it on a project that already has it:
--   to upgrade an existing project, run only the newest migration file(s) from supabase/migrations/.
-- BEFORE running: in section '5. DEFAULT SUPER ADMIN' below, replace CHANGE-ME-BEFORE-RUNNING with your own 12+ char password.
-- If 100_fresh_start_v2.sql was run earlier, run RESET_public_schema.sql first.
-- ═══════════════════════════════════════════════════════════════════════


-- ──────────── 001_complete.sql ────────────
-- PHCCL Complete Schema - Single Migration
-- Safe to re-run. Run in Supabase SQL Editor.
-- This replaces all previous migrations with one clean, simple setup.

create extension if not exists pgcrypto;

-- SAFETY: 001 is the FIRST migration only. After 002 the roles table is multi-role and 002..006 replace many functions;
-- running 001 again would downgrade them (and break multi-role accounts). Stop instead of silently doing that.
do $$
begin
  if to_regclass('public.phccl_roles') is not null
     and exists(select 1 from pg_constraint where conrelid=to_regclass('public.phccl_roles') and contype='p' and array_length(conkey,1)>1) then
    raise exception '001 must not be re-run on a database that already has 002+. Run only the migrations you have not run yet.';
  end if;
end $$;

-- ═══════════════════════════════════════════════════════════════════
-- 1. USER ROLES (Login system)
-- ═══════════════════════════════════════════════════════════════════
create table if not exists public.phccl_roles(
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin','admin','scorer','team_admin','player')),
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.phccl_roles enable row level security;
revoke all on public.phccl_roles from anon, authenticated;

-- Role check functions
create or replace function public.phccl_my_role() returns text
language sql stable security definer set search_path=public as $$
  select coalesce((select role from public.phccl_roles where user_id=(select auth.uid())),'none')
$$;

create or replace function public.phccl_is_super_admin() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.phccl_roles where user_id=(select auth.uid()) and role='super_admin')
$$;

create or replace function public.phccl_is_admin() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.phccl_roles where user_id=(select auth.uid()) and role in ('super_admin','admin'))
$$;

create or replace function public.phccl_is_scorer() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.phccl_roles where user_id=(select auth.uid()) and role in ('super_admin','admin','team_admin','scorer'))
$$;

-- Admin manages roles
create or replace function public.phccl_grant_role(p_email text, p_role text)
returns void language plpgsql security definer set search_path=public,auth as $$
declare uid uuid;
begin
  if p_role='super_admin' and not public.phccl_is_super_admin() then
    raise exception 'Only super admins can grant super_admin' using errcode='42501';
  elsif p_role='admin' and not public.phccl_is_super_admin() then
    raise exception 'Only super admins can grant admin' using errcode='42501';
  elsif p_role in ('scorer','team_admin','player') and not public.phccl_is_admin() then
    raise exception 'Admins only' using errcode='42501';
  end if;
  
  select id into uid from auth.users where lower(email)=lower(trim(p_email));
  if uid is null then raise exception 'No account with that email'; end if;
  
  insert into public.phccl_roles(user_id,role,granted_by)
  values(uid,p_role,(select auth.uid()))
  on conflict(user_id) do update set role=excluded.role, granted_by=excluded.granted_by;
end $$;

create or replace function public.phccl_revoke_role(p_email text)
returns void language plpgsql security definer set search_path=public,auth as $$
declare uid uuid;
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  select id into uid from auth.users where lower(email)=lower(trim(p_email));
  if uid is null then return; end if;
  if uid=(select auth.uid()) then raise exception 'Cannot remove your own role'; end if;
  delete from public.phccl_roles where user_id=uid;
end $$;

create or replace function public.phccl_list_roles()
returns table(email text,role text,created_at timestamptz)
language plpgsql stable security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  return query select u.email::text,r.role,r.created_at 
  from public.phccl_roles r 
  join auth.users u on u.id=r.user_id 
  order by r.role,u.email;
end $$;

grant execute on function 
  public.phccl_my_role(),
  public.phccl_is_super_admin(),
  public.phccl_is_admin(),
  public.phccl_is_scorer(),
  public.phccl_grant_role(text,text),
  public.phccl_revoke_role(text),
  public.phccl_list_roles()
to authenticated;

-- ═══════════════════════════════════════════════════════════════════
-- 2. TEAM REGISTRATION (Public form)
-- ═══════════════════════════════════════════════════════════════════
create table if not exists public.phccl_team_registrations (
  id uuid primary key default gen_random_uuid(),
  team_name text not null,
  captain text not null,
  contact text not null,
  city text not null default '',
  players jsonb not null default '[]',
  notes text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  review_note text not null default '',
  owner_email text not null default '',
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz
);

alter table public.phccl_team_registrations enable row level security;
revoke all on public.phccl_team_registrations from anon, authenticated;

grant insert on public.phccl_team_registrations to anon, authenticated;
grant select, update on public.phccl_team_registrations to authenticated;

drop policy if exists "public submit registration" on public.phccl_team_registrations;
create policy "public submit registration" on public.phccl_team_registrations
  for insert to anon, authenticated with check (status = 'pending');

drop policy if exists "admin reads registrations" on public.phccl_team_registrations;
create policy "admin reads registrations" on public.phccl_team_registrations
  for select to authenticated using (public.phccl_is_admin());

drop policy if exists "admin updates registrations" on public.phccl_team_registrations;
create policy "admin updates registrations" on public.phccl_team_registrations
  for update to authenticated
  using (public.phccl_is_admin()) with check (public.phccl_is_admin());

-- Registration functions
create or replace function public.phccl_submit_registration(
  p_team_name text, p_captain text, p_contact text, p_city text,
  p_players jsonb, p_notes text)
returns uuid language plpgsql security definer set search_path=public as $$
declare new_id uuid;
begin
  if length(trim(p_team_name))=0 then raise exception 'Team name required'; end if;
  if length(trim(p_captain))=0 then raise exception 'Captain name required'; end if;
  if length(trim(p_contact))=0 then raise exception 'Contact required'; end if;
  
  insert into public.phccl_team_registrations
    (team_name,captain,contact,city,players,notes)
  values(trim(p_team_name),trim(p_captain),trim(p_contact),
         trim(coalesce(p_city,'')),coalesce(p_players,'[]'),coalesce(p_notes,''))
  returning id into new_id;
  return new_id;
end $$;

create or replace function public.phccl_list_registrations(p_status text default 'pending')
returns table(id uuid, team_name text, captain text, contact text, city text,
              players jsonb, notes text, status text, review_note text,
              owner_email text, submitted_at timestamptz, reviewed_at timestamptz)
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  return query select r.id,r.team_name,r.captain,r.contact,r.city,r.players,r.notes,
    r.status,r.review_note,r.owner_email,r.submitted_at,r.reviewed_at
  from public.phccl_team_registrations r
  where (p_status='all' or r.status=p_status)
  order by r.submitted_at desc;
end $$;

create or replace function public.phccl_approve_registration(
  p_reg_id uuid, p_note text default '', p_owner_email text default '')
returns void language plpgsql security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  update public.phccl_team_registrations
  set status='approved', reviewed_by=(select auth.uid()),
      review_note=coalesce(p_note,''),
      owner_email=lower(trim(coalesce(p_owner_email,''))),
      reviewed_at=now()
  where id=p_reg_id;
end $$;

create or replace function public.phccl_reject_registration(
  p_reg_id uuid, p_note text default '')
returns void language plpgsql security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  update public.phccl_team_registrations
  set status='rejected', reviewed_by=(select auth.uid()),
      review_note=coalesce(p_note,''), reviewed_at=now()
  where id=p_reg_id;
end $$;

grant execute on function
  public.phccl_submit_registration(text,text,text,text,jsonb,text),
  public.phccl_list_registrations(text),
  public.phccl_approve_registration(uuid,text,text),
  public.phccl_reject_registration(uuid,text)
to authenticated;

grant execute on function public.phccl_submit_registration(text,text,text,text,jsonb,text) to anon;

-- ═══════════════════════════════════════════════════════════════════
-- 3. LEAGUE SYNC (Optional backup - teams/players stored client-side)
-- ═══════════════════════════════════════════════════════════════════
create table if not exists public.phccl_league_state(
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint league_payload_size check (octet_length(payload::text) < 2000000)
);

alter table public.phccl_league_state enable row level security;
revoke all on public.phccl_league_state from anon, authenticated;
grant select, insert, update on public.phccl_league_state to authenticated;

drop policy if exists "scorer reads own league" on public.phccl_league_state;
create policy "scorer reads own league" on public.phccl_league_state
  for select to authenticated using(user_id=(select auth.uid()) and public.phccl_is_scorer());

drop policy if exists "scorer inserts own league" on public.phccl_league_state;
create policy "scorer inserts own league" on public.phccl_league_state
  for insert to authenticated with check(user_id=(select auth.uid()) and public.phccl_is_scorer());

drop policy if exists "scorer updates own league" on public.phccl_league_state;
create policy "scorer updates own league" on public.phccl_league_state
  for update to authenticated
  using(user_id=(select auth.uid()) and public.phccl_is_scorer())
  with check(user_id=(select auth.uid()) and public.phccl_is_scorer());

-- ═══════════════════════════════════════════════════════════════════
-- 4. LIVE PUBLISHING (Match broadcasts)
-- ═══════════════════════════════════════════════════════════════════
create table if not exists public.phccl_public_scores (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  published boolean not null default false,
  score_snapshot jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint snapshot_size_limit check (octet_length(score_snapshot::text) < 300000)
);

create index if not exists phccl_scores_public_updated 
  on public.phccl_public_scores(updated_at desc) where published=true;

alter table public.phccl_public_scores enable row level security;
revoke all on public.phccl_public_scores from anon, authenticated;
grant select on public.phccl_public_scores to anon, authenticated;
grant insert, update, delete on public.phccl_public_scores to authenticated;

drop policy if exists "published public scores read" on public.phccl_public_scores;
create policy "published public scores read" on public.phccl_public_scores 
  for select to anon,authenticated using(published=true);

drop policy if exists "owner reads own scores" on public.phccl_public_scores;
create policy "owner reads own scores" on public.phccl_public_scores 
  for select to authenticated using(owner_id=(select auth.uid()));

drop policy if exists "owner creates score" on public.phccl_public_scores;
create policy "owner creates score" on public.phccl_public_scores 
  for insert to authenticated 
  with check(owner_id=(select auth.uid()) and public.phccl_is_scorer());

drop policy if exists "owner updates score" on public.phccl_public_scores;
create policy "owner updates score" on public.phccl_public_scores 
  for update to authenticated 
  using(owner_id=(select auth.uid()) and public.phccl_is_scorer())
  with check(owner_id=(select auth.uid()) and public.phccl_is_scorer());

drop policy if exists "owner deletes score" on public.phccl_public_scores;
create policy "owner deletes score" on public.phccl_public_scores 
  for delete to authenticated
  using(owner_id=(select auth.uid()) and public.phccl_is_scorer());

drop policy if exists "admin moderates scores" on public.phccl_public_scores;
create policy "admin moderates scores" on public.phccl_public_scores 
  for all to authenticated
  using(public.phccl_is_admin()) with check(public.phccl_is_admin());

-- ═══════════════════════════════════════════════════════════════════
-- 5. DEFAULT SUPER ADMIN (vikash)
-- ═══════════════════════════════════════════════════════════════════
do $$
declare uid uuid; em text:='vikash@phccl.example';
  -- !!! EDIT THIS before running: choose your own strong password (12+ characters). Never commit it or paste it into chat/README.
  pw text:='CHANGE-ME-BEFORE-RUNNING';
begin
  select id into uid from auth.users where email=em;
  if uid is null then
    if pw='CHANGE-ME-BEFORE-RUNNING' or length(pw)<12 then
      raise exception 'Edit section 5 first: set pw to your own strong password (12+ characters), then run again.';
    end if;
    uid:=gen_random_uuid();
    insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
                           raw_app_meta_data,raw_user_meta_data,created_at,updated_at,
                           confirmation_token,recovery_token,email_change_token_new,email_change)
    values('00000000-0000-0000-0000-000000000000',uid,'authenticated','authenticated',em,
           crypt(pw,gen_salt('bf')),now(),
           '{"provider":"email","providers":["email"]}','{"username":"vikash"}',
           now(),now(),'','','','');
    insert into auth.identities(id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
    values(gen_random_uuid(),uid,uid::text,
           jsonb_build_object('sub',uid::text,'email',em,'email_verified',true),
           'email',now(),now(),now());
  end if;
  insert into public.phccl_roles(user_id,role) values(uid,'super_admin')
  on conflict(user_id) do update set role='super_admin';
end $$;

-- ═══════════════════════════════════════════════════════════════════
-- DONE! Test with:
-- SELECT * FROM auth.users WHERE email='vikash@phccl.example';
-- SELECT * FROM public.phccl_roles;
-- ═══════════════════════════════════════════════════════════════════

-- ──────────── 002_roles_teams_fix.sql ────────────
-- PHCCL 002 — multi-role accounts, server-side team creation, missing RPCs, login fix
-- Run AFTER 001_complete.sql. Safe to re-run.

-- ═══ 0. CLEAN OLD VERSIONS (earlier migrations left functions with other return types) ═══
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and p.proname in (
             'phccl_my_roles','phccl_grant_role','phccl_revoke_role','phccl_list_roles','phccl_grant_scorer',
             'phccl_revoke_scorer','phccl_list_scorers','phccl_list_all_users','phccl_list_teams','phccl_my_teams',
             'phccl_assign_scorer_team','phccl_unassign_scorer_team','phccl_link_player','phccl_my_profile',
             'phccl_claim_my_teams','phccl_approve_registration') loop
    execute format('drop function if exists %s cascade', f.sig);
  end loop;
end $$;

-- ═══ 1. MULTI-ROLE: one account may be player + scorer + admin + super_admin ═══
create table if not exists public.phccl_roles(
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now());
alter table public.phccl_roles add column if not exists granted_by uuid references auth.users(id) on delete set null;
alter table public.phccl_roles add column if not exists created_at timestamptz not null default now();
alter table public.phccl_roles enable row level security;
-- old check constraints only allowed admin/scorer → replace with the full role list
do $$
declare c record;
begin
  for c in select conname from pg_constraint where conrelid='public.phccl_roles'::regclass and contype='c' loop
    execute format('alter table public.phccl_roles drop constraint %I', c.conname);
  end loop;
  alter table public.phccl_roles add constraint phccl_roles_role_check
    check (role in ('super_admin','admin','scorer','team_admin','player'));
  -- primary key (user_id) → (user_id, role)
  for c in select conname from pg_constraint where conrelid='public.phccl_roles'::regclass and contype='p' and array_length(conkey,1)=1 loop
    execute format('alter table public.phccl_roles drop constraint %I', c.conname);
    alter table public.phccl_roles add primary key (user_id, role);
  end loop;
end $$;

create or replace function public.phccl_my_roles() returns text[]
language sql stable security definer set search_path=public as $$
  select coalesce(array_agg(role order by case role when 'super_admin' then 1 when 'admin' then 2
         when 'team_admin' then 3 when 'scorer' then 4 else 5 end), '{}')
  from public.phccl_roles where user_id=(select auth.uid())
$$;
-- Highest role only (kept for old clients)
create or replace function public.phccl_my_role() returns text
language sql stable security definer set search_path=public as $$
  select coalesce((public.phccl_my_roles())[1],'none')
$$;

create or replace function public.phccl_grant_role(p_email text, p_role text)
returns void language plpgsql security definer set search_path=public,auth as $$
declare uid uuid;
begin
  if p_role not in ('super_admin','admin','scorer','team_admin','player') then raise exception 'Unknown role'; end if;
  if p_role in ('super_admin','admin') and not public.phccl_is_super_admin() then
    raise exception 'Only super admins can grant %', p_role using errcode='42501';
  elsif p_role in ('scorer','team_admin','player') and not public.phccl_is_admin() then
    raise exception 'Admins only' using errcode='42501';
  end if;
  select id into uid from auth.users where lower(email)=lower(trim(p_email));
  if uid is null then raise exception 'No account with that email — create it in Supabase → Authentication → Users first'; end if;
  insert into public.phccl_roles(user_id,role,granted_by) values(uid,p_role,(select auth.uid()))
  on conflict (user_id,role) do nothing;          -- ADDS a role; never replaces/demotes
end $$;

create or replace function public.phccl_revoke_role(p_email text, p_role text default null)
returns void language plpgsql security definer set search_path=public,auth as $$
declare uid uuid;
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  if p_role in ('super_admin','admin') and not public.phccl_is_super_admin() then
    raise exception 'Only super admins can remove %', p_role using errcode='42501'; end if;
  select id into uid from auth.users where lower(email)=lower(trim(p_email));
  if uid is null then return; end if;
  if uid=(select auth.uid()) and (p_role is null or p_role in ('super_admin','admin')) then
    raise exception 'You cannot remove your own admin role'; end if;
  delete from public.phccl_roles where user_id=uid and (p_role is null or role=p_role)
    and (public.phccl_is_super_admin() or role not in ('super_admin','admin'));
end $$;

create or replace function public.phccl_list_roles()
returns table(email text,role text,created_at timestamptz)
language plpgsql stable security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  return query select u.email::text,r.role,r.created_at from public.phccl_roles r
    join auth.users u on u.id=r.user_id order by u.email,r.role;
end $$;

-- Names the app already calls (they did not exist before → "Could not find the function")
create or replace function public.phccl_grant_scorer(p_email text, p_role text default 'scorer')
returns void language sql security definer set search_path=public,auth as $$
  select public.phccl_grant_role(p_email,p_role) $$;
create or replace function public.phccl_revoke_scorer(p_email text)
returns void language sql security definer set search_path=public,auth as $$
  select public.phccl_revoke_role(p_email,'scorer') $$;
create or replace function public.phccl_list_scorers()
returns table(email text,role text) language plpgsql stable security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  return query select u.email::text,r.role from public.phccl_roles r join auth.users u on u.id=r.user_id
    where r.role in ('scorer','team_admin','admin','super_admin') order by u.email,r.role;
end $$;

create or replace function public.phccl_list_all_users()
returns table(email text, role text, roles text[], created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_super_admin() then raise exception 'Super admins only' using errcode='42501'; end if;
  return query
    select u.email::text,
           coalesce((select r.role from public.phccl_roles r where r.user_id=u.id
                     order by case r.role when 'super_admin' then 1 when 'admin' then 2 when 'team_admin' then 3 when 'scorer' then 4 else 5 end limit 1),'none'),
           coalesce((select array_agg(r.role order by r.role) from public.phccl_roles r where r.user_id=u.id),'{}'),
           u.created_at, u.last_sign_in_at
    from auth.users u order by u.email;
end $$;

-- ═══ 2. TEAMS (shared, server-side — not inside one user's private blob) ═══
create table if not exists public.phccl_teams(
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text not null default '',
  captain text not null default '',
  players jsonb not null default '[]',
  registration_id uuid unique references public.phccl_team_registrations(id) on delete set null,
  owner_email text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists phccl_teams_name_uq on public.phccl_teams (lower(trim(name)));
alter table public.phccl_teams enable row level security;
revoke all on public.phccl_teams from anon, authenticated;     -- access only through the RPCs below

create table if not exists public.phccl_team_scorers(
  user_id uuid not null references auth.users(id) on delete cascade,
  team_id text not null,
  granted_by uuid references auth.users(id) on delete set null,
  primary key (user_id, team_id)
);
alter table public.phccl_team_scorers enable row level security;
revoke all on public.phccl_team_scorers from anon, authenticated;

create table if not exists public.phccl_player_links(
  user_id uuid primary key references auth.users(id) on delete cascade,
  player_name text not null, team_id text not null default '', team_name text not null default '',
  linked_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now()
);
alter table public.phccl_player_links enable row level security;
revoke all on public.phccl_player_links from anon, authenticated;

-- Approve = ONE atomic step: mark approved + create team + attach owner + grant roles
create or replace function public.phccl_approve_registration(
  p_reg_id uuid, p_note text default '', p_owner_email text default '', p_team_name text default '')
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare r public.phccl_team_registrations%rowtype; tid uuid; uid uuid; em text; nm text;
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  select * into r from public.phccl_team_registrations where id=p_reg_id for update;
  if not found then raise exception 'Registration not found'; end if;
  em:=lower(trim(coalesce(nullif(p_owner_email,''), case when r.contact like '%@%' then r.contact else '' end)));
  nm:=trim(coalesce(nullif(p_team_name,''), r.team_name));
  select id into tid from public.phccl_teams where registration_id=p_reg_id;
  if tid is null then
    begin
      insert into public.phccl_teams(name,city,captain,players,registration_id,owner_email,created_by)
      values(nm,r.city,r.captain,r.players,p_reg_id,em,(select auth.uid())) returning id into tid;
    exception when unique_violation then
      raise exception 'A team named "%" already exists — choose another team name', nm;
    end;
  end if;
  update public.phccl_team_registrations set status='approved', reviewed_by=(select auth.uid()),
    review_note=coalesce(p_note,''), owner_email=em, reviewed_at=now() where id=p_reg_id;
  if em<>'' then
    select id into uid from auth.users where lower(email)=em;
    if uid is not null then
      insert into public.phccl_roles(user_id,role,granted_by) values(uid,'team_admin',(select auth.uid())),(uid,'scorer',(select auth.uid()))
        on conflict do nothing;
      insert into public.phccl_team_scorers(user_id,team_id,granted_by) values(uid,tid::text,(select auth.uid())) on conflict do nothing;
    end if;
  end if;
  return tid;
end $$;
drop function if exists public.phccl_approve_registration(uuid,text,text);

-- Owner signs up AFTER approval → claims team on first login
create or replace function public.phccl_claim_my_teams() returns integer
language plpgsql security definer set search_path=public,auth as $$
declare me uuid:=(select auth.uid()); em text; n int:=0;
begin
  if me is null then return 0; end if;
  select lower(email) into em from auth.users where id=me;
  insert into public.phccl_team_scorers(user_id,team_id)
    select me,t.id::text from public.phccl_teams t where lower(t.owner_email)=em
    on conflict do nothing;
  get diagnostics n=row_count;
  if n>0 or exists(select 1 from public.phccl_teams t where lower(t.owner_email)=em) then
    insert into public.phccl_roles(user_id,role) values(me,'team_admin'),(me,'scorer') on conflict do nothing;
  end if;
  return n;
end $$;

create or replace function public.phccl_list_teams()
returns table(id uuid,name text,city text,captain text,players jsonb,owner_email text,registration_id uuid)
language plpgsql stable security definer set search_path=public as $$
begin
  if public.phccl_my_role()='none' then raise exception 'Sign in with a league account' using errcode='42501'; end if;
  return query select t.id,t.name,t.city,t.captain,t.players,t.owner_email,t.registration_id from public.phccl_teams t
   where public.phccl_is_admin() or t.id::text in (select s.team_id from public.phccl_team_scorers s where s.user_id=(select auth.uid()))
   order by t.name;
end $$;

create or replace function public.phccl_my_teams() returns table(team_id text)
language sql stable security definer set search_path=public as $$
  select s.team_id from public.phccl_team_scorers s where s.user_id=(select auth.uid()) $$;

create or replace function public.phccl_assign_scorer_team(p_email text,p_team_id text) returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid;
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  select id into uid from auth.users where lower(email)=lower(trim(p_email));
  if uid is null then raise exception 'No account with that email'; end if;
  insert into public.phccl_team_scorers(user_id,team_id,granted_by) values(uid,p_team_id,(select auth.uid())) on conflict do nothing;
  insert into public.phccl_roles(user_id,role,granted_by) values(uid,'scorer',(select auth.uid())) on conflict do nothing;
end $$;
create or replace function public.phccl_unassign_scorer_team(p_email text,p_team_id text) returns void
language plpgsql security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  delete from public.phccl_team_scorers where team_id=p_team_id and user_id=(select id from auth.users where lower(email)=lower(trim(p_email)));
end $$;

create or replace function public.phccl_link_player(p_email text,p_player_name text,p_team_id text,p_team_name text) returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid;
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  select id into uid from auth.users where lower(email)=lower(trim(p_email));
  if uid is null then raise exception 'No account with that email'; end if;
  insert into public.phccl_player_links(user_id,player_name,team_id,team_name,linked_by)
  values(uid,trim(p_player_name),coalesce(p_team_id,''),coalesce(p_team_name,''),(select auth.uid()))
  on conflict(user_id) do update set player_name=excluded.player_name,team_id=excluded.team_id,team_name=excluded.team_name,linked_by=excluded.linked_by;
  insert into public.phccl_roles(user_id,role,granted_by) values(uid,'player',(select auth.uid())) on conflict do nothing;
end $$;

create or replace function public.phccl_my_profile()
returns table(player_name text,team_id text,team_name text)
language sql stable security definer set search_path=public as $$
  select l.player_name,l.team_id,l.team_name from public.phccl_player_links l where l.user_id=(select auth.uid()) $$;

grant execute on function
  public.phccl_my_roles(), public.phccl_my_role(), public.phccl_grant_role(text,text), public.phccl_revoke_role(text,text),
  public.phccl_list_roles(), public.phccl_grant_scorer(text,text), public.phccl_revoke_scorer(text), public.phccl_list_scorers(),
  public.phccl_list_all_users(), public.phccl_approve_registration(uuid,text,text,text), public.phccl_claim_my_teams(),
  public.phccl_list_teams(), public.phccl_my_teams(), public.phccl_assign_scorer_team(text,text),
  public.phccl_unassign_scorer_team(text,text), public.phccl_link_player(text,text,text,text), public.phccl_my_profile()
to authenticated;

-- ═══ 3. SUPER ADMIN LOGIN FIX ═══
-- 001 left several auth.users token columns NULL; current Supabase Auth then fails the
-- password login with "Database error querying schema". Normalise them.
update auth.users set
  confirmation_token=coalesce(confirmation_token,''), recovery_token=coalesce(recovery_token,''),
  email_change_token_new=coalesce(email_change_token_new,''), email_change=coalesce(email_change,''),
  email_change_token_current=coalesce(email_change_token_current,''),
  phone_change=coalesce(phone_change,''), phone_change_token=coalesce(phone_change_token,''),
  reauthentication_token=coalesce(reauthentication_token,'')
where email like '%@phccl.example';

-- make sure vikash has the role AND an email identity (needed for password sign-in)
do $$
declare uid uuid; em text:='vikash@phccl.example';
begin
  select id into uid from auth.users where email=em;
  if uid is not null then
    insert into public.phccl_roles(user_id,role) values(uid,'super_admin') on conflict do nothing;
    if not exists(select 1 from auth.identities where user_id=uid and provider='email') then
      insert into auth.identities(id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
      values(gen_random_uuid(),uid,uid::text,jsonb_build_object('sub',uid::text,'email',em,'email_verified',true),'email',now(),now(),now());
    end if;
  else raise notice 'vikash user missing — run 001_complete.sql first'; end if;
end $$;

-- Existing approved registrations that never became teams
insert into public.phccl_teams(name,city,captain,players,registration_id,owner_email)
select r.team_name,r.city,r.captain,r.players,r.id,r.owner_email from public.phccl_team_registrations r
where r.status='approved' and not exists(select 1 from public.phccl_teams t where t.registration_id=r.id)
on conflict do nothing;

-- ──────────── 003_hardening.sql ────────────
-- PHCCL 003 — hardening. Run after 002. Safe to re-run.

-- 1. Public registration: size limits, duplicate guard, no spam floods
create or replace function public.phccl_submit_registration(
  p_team_name text, p_captain text, p_contact text, p_city text, p_players jsonb, p_notes text)
returns uuid language plpgsql security definer set search_path=public as $$
declare new_id uuid; pl jsonb:=coalesce(p_players,'[]'::jsonb);
begin
  if length(trim(coalesce(p_team_name,'')))=0 then raise exception 'Team name required'; end if;
  if length(trim(coalesce(p_captain,'')))=0 then raise exception 'Captain name required'; end if;
  if length(trim(coalesce(p_contact,'')))=0 then raise exception 'Contact required'; end if;
  if length(p_team_name)>60 or length(p_captain)>80 or length(p_contact)>80 or length(coalesce(p_city,''))>60
     or length(coalesce(p_notes,''))>1000 then raise exception 'One of the fields is too long'; end if;
  if jsonb_typeof(pl)<>'array' or jsonb_array_length(pl)>40 or octet_length(pl::text)>8000 then
    raise exception 'Player list must be at most 40 names'; end if;
  if exists(select 1 from public.phccl_team_registrations
            where lower(trim(team_name))=lower(trim(p_team_name)) and status in ('pending','approved')) then
    raise exception 'A registration for "%" already exists', trim(p_team_name); end if;
  if (select count(*) from public.phccl_team_registrations where status='pending')>=500 then
    raise exception 'Registrations are temporarily full — contact the league admin'; end if;
  insert into public.phccl_team_registrations(team_name,captain,contact,city,players,notes)
  values(trim(p_team_name),trim(p_captain),trim(p_contact),trim(coalesce(p_city,'')),pl,coalesce(p_notes,''))
  returning id into new_id;
  return new_id;
end $$;

-- 2. Anonymous visitors must not even be able to CALL admin functions (they refused before; now they cannot reach them)
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and p.proname like 'phccl\_%' loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.proname not in ('phccl_submit_registration','phccl_log','phccl_check_password') then   -- internal helpers stay private
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
grant execute on function public.phccl_submit_registration(text,text,text,text,jsonb,text) to anon, authenticated;

-- ──────────── 004_player_email_link.sql ────────────
-- PHCCL 004 — link a player to a login by E-MAIL. Run after 003. Safe to re-run.
-- Admin types the player's e-mail on the player profile. If the account exists → linked now.
-- If not → saved as "pending" and claimed automatically the first time that e-mail signs in.

create table if not exists public.phccl_player_email_links(
  email text primary key,
  player_name text not null, team_id text not null default '', team_name text not null default '',
  linked_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now());
alter table public.phccl_player_email_links enable row level security;
revoke all on public.phccl_player_email_links from anon, authenticated;

drop function if exists public.phccl_link_player(text,text,text,text) cascade;
create function public.phccl_link_player(p_email text,p_player_name text,p_team_id text,p_team_name text) returns text
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid; em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'Enter a valid e-mail address'; end if;
  if length(trim(coalesce(p_player_name,'')))=0 then raise exception 'Player name required'; end if;
  insert into public.phccl_player_email_links(email,player_name,team_id,team_name,linked_by)
  values(em,trim(p_player_name),coalesce(p_team_id,''),coalesce(p_team_name,''),(select auth.uid()))
  on conflict(email) do update set player_name=excluded.player_name,team_id=excluded.team_id,team_name=excluded.team_name,linked_by=excluded.linked_by;
  select id into uid from auth.users where lower(email)=em;
  if uid is null then return 'pending'; end if;
  insert into public.phccl_player_links(user_id,player_name,team_id,team_name,linked_by)
  values(uid,trim(p_player_name),coalesce(p_team_id,''),coalesce(p_team_name,''),(select auth.uid()))
  on conflict(user_id) do update set player_name=excluded.player_name,team_id=excluded.team_id,team_name=excluded.team_name,linked_by=excluded.linked_by;
  insert into public.phccl_roles(user_id,role,granted_by) values(uid,'player',(select auth.uid())) on conflict do nothing;
  return 'linked';
end $$;

drop function if exists public.phccl_unlink_player(text) cascade;
create function public.phccl_unlink_player(p_email text) returns void
language plpgsql security definer set search_path=public,auth as $$
declare em text:=lower(trim(coalesce(p_email,''))); uid uuid;
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  delete from public.phccl_player_email_links where email=em;
  select id into uid from auth.users where lower(email)=em;
  if uid is not null then
    delete from public.phccl_player_links where user_id=uid;
    delete from public.phccl_roles where user_id=uid and role='player';
  end if;
end $$;

-- On sign-in: claim approved teams (from 002) AND any pending player link for this e-mail
drop function if exists public.phccl_claim_my_teams() cascade;
create function public.phccl_claim_my_teams() returns integer
language plpgsql security definer set search_path=public,auth as $$
declare me uuid:=(select auth.uid()); em text; n int:=0; l public.phccl_player_email_links%rowtype;
begin
  if me is null then return 0; end if;
  select lower(email) into em from auth.users where id=me;
  insert into public.phccl_team_scorers(user_id,team_id)
    select me,t.id::text from public.phccl_teams t where lower(t.owner_email)=em on conflict do nothing;
  get diagnostics n=row_count;
  if exists(select 1 from public.phccl_teams t where lower(t.owner_email)=em) then
    insert into public.phccl_roles(user_id,role) values(me,'team_admin'),(me,'scorer') on conflict do nothing;
  end if;
  select * into l from public.phccl_player_email_links where email=em;
  if found then
    insert into public.phccl_player_links(user_id,player_name,team_id,team_name,linked_by)
    values(me,l.player_name,l.team_id,l.team_name,l.linked_by)
    on conflict(user_id) do update set player_name=excluded.player_name,team_id=excluded.team_id,team_name=excluded.team_name;
    insert into public.phccl_roles(user_id,role,granted_by) values(me,'player',l.linked_by) on conflict do nothing;
    n:=n+1;
  end if;
  return n;
end $$;

revoke execute on function public.phccl_link_player(text,text,text,text), public.phccl_unlink_player(text), public.phccl_claim_my_teams() from public, anon;
grant execute on function public.phccl_link_player(text,text,text,text), public.phccl_unlink_player(text), public.phccl_claim_my_teams() to authenticated;

-- ──────────── 005_superadmin_users.sql ────────────
-- PHCCL 005 — Super Admin portal: create users, set/reset passwords, delete users, safe role removal.
-- Run AFTER 004. Safe to re-run. Every function below is SUPER ADMIN ONLY and enforced here in the database
-- (the web app only shows the buttons). Passwords never leave Postgres in clear text: they are bcrypt-hashed
-- with crypt() exactly like Supabase Auth does, and the user's existing sessions are revoked.

create extension if not exists pgcrypto;

-- ═══ audit trail of every super-admin action (read it in SQL Editor: select * from phccl_admin_log order by id desc) ═══
create table if not exists public.phccl_admin_log(
  id bigint generated always as identity primary key,
  actor uuid, actor_email text, action text not null, target_email text, detail text not null default '',
  at timestamptz not null default now());
alter table public.phccl_admin_log enable row level security;
revoke all on public.phccl_admin_log from anon, authenticated;

create or replace function public.phccl_log(p_action text, p_target text, p_detail text default '') returns void
language sql security definer set search_path=public,auth as $$
  insert into public.phccl_admin_log(actor,actor_email,action,target_email,detail)
  select (select auth.uid()), (select email from auth.users where id=(select auth.uid())), p_action, p_target, coalesce(p_detail,'') $$;
revoke execute on function public.phccl_log(text,text,text) from public, anon, authenticated;

-- password rule shared by create + reset (bcrypt only uses the first 72 bytes)
create or replace function public.phccl_check_password(p text) returns void
language plpgsql immutable as $$
begin
  if p is null or length(p)<8 then raise exception 'Password must be at least 8 characters'; end if;
  if octet_length(p)>72 then raise exception 'Password must be at most 72 characters'; end if;
end $$;
revoke execute on function public.phccl_check_password(text) from public, anon;

-- ═══ SET / RESET A PASSWORD (any account) ═══
create or replace function public.phccl_admin_set_password(p_email text, p_password text) returns void
language plpgsql security definer set search_path=public,auth,extensions as $$
declare uid uuid; em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_super_admin() then raise exception 'Super admins only' using errcode='42501'; end if;
  perform public.phccl_check_password(p_password);
  select id into uid from auth.users where lower(email)=em;
  if uid is null then raise exception 'No account with that email'; end if;
  update auth.users set encrypted_password=crypt(p_password,gen_salt('bf')), updated_at=now() where id=uid;
  -- sign the user out everywhere (best effort: table layout differs a little between Supabase versions)
  begin delete from auth.refresh_tokens where user_id::text=uid::text; exception when others then null; end;
  begin delete from auth.sessions where user_id=uid; exception when others then null; end;
  perform public.phccl_log('set_password',em,'');
end $$;

-- ═══ CREATE A USER (email confirmed, password set, roles granted) ═══
create or replace function public.phccl_admin_create_user(p_email text, p_password text, p_roles text[] default array['player'])
returns uuid language plpgsql security definer set search_path=public,auth,extensions as $$
declare uid uuid:=gen_random_uuid(); em text:=lower(trim(coalesce(p_email,''))); r text; roles text[]:=coalesce(nullif(p_roles,'{}'),array['player']);
begin
  if not public.phccl_is_super_admin() then raise exception 'Super admins only' using errcode='42501'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'Enter a valid username or e-mail'; end if;
  perform public.phccl_check_password(p_password);
  foreach r in array roles loop
    if r not in ('super_admin','admin','scorer','team_admin','player') then raise exception 'Unknown role %', r; end if;
  end loop;
  if exists(select 1 from auth.users where lower(email)=em) then raise exception 'An account with that email already exists'; end if;
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,
     created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change,email_change_token_current,
     phone_change,phone_change_token,reauthentication_token)
  values('00000000-0000-0000-0000-000000000000',uid,'authenticated','authenticated',em,crypt(p_password,gen_salt('bf')),now(),
     '{"provider":"email","providers":["email"]}',jsonb_build_object('username',split_part(em,'@',1)),now(),now(),'','','','','','','','');
  insert into auth.identities(id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
  values(gen_random_uuid(),uid,uid::text,jsonb_build_object('sub',uid::text,'email',em,'email_verified',true),'email',now(),now(),now());
  foreach r in array roles loop
    insert into public.phccl_roles(user_id,role,granted_by) values(uid,r,(select auth.uid())) on conflict do nothing;
  end loop;
  perform public.phccl_log('create_user',em,array_to_string(roles,','));
  return uid;
end $$;

-- ═══ DELETE A USER (never yourself, never the last super admin) ═══
create or replace function public.phccl_admin_delete_user(p_email text) returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid; em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_super_admin() then raise exception 'Super admins only' using errcode='42501'; end if;
  select id into uid from auth.users where lower(email)=em;
  if uid is null then return; end if;
  if uid=(select auth.uid()) then raise exception 'You cannot delete your own account'; end if;
  if exists(select 1 from public.phccl_roles where user_id=uid and role='super_admin')
     and (select count(*) from public.phccl_roles where role='super_admin')<=1 then
    raise exception 'You cannot delete the last super admin'; end if;
  perform public.phccl_log('delete_user',em,'');
  delete from auth.users where id=uid;   -- cascades roles, team links, player links, league backup and published scores of that user
end $$;

-- ═══ REVOKE ROLE — same rules as 002 plus "never remove the last super admin" ═══
create or replace function public.phccl_revoke_role(p_email text, p_role text default null) returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid; em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  if p_role in ('super_admin','admin') and not public.phccl_is_super_admin() then
    raise exception 'Only super admins can remove %', p_role using errcode='42501'; end if;
  select id into uid from auth.users where lower(email)=em;
  if uid is null then return; end if;
  if uid=(select auth.uid()) and (p_role is null or p_role in ('super_admin','admin')) then
    raise exception 'You cannot remove your own admin role'; end if;
  if (p_role is null or p_role='super_admin')
     and exists(select 1 from public.phccl_roles where user_id=uid and role='super_admin')
     and (select count(*) from public.phccl_roles where role='super_admin')<=1 then
    raise exception 'You cannot remove the last super admin'; end if;
  delete from public.phccl_roles where user_id=uid and (p_role is null or role=p_role)
    and (public.phccl_is_super_admin() or role not in ('super_admin','admin'));
  perform public.phccl_log('revoke_role',em,coalesce(p_role,'ALL'));
end $$;

-- ═══ grants: authenticated only (each function re-checks the role itself) ═══
revoke execute on function public.phccl_admin_set_password(text,text), public.phccl_admin_create_user(text,text,text[]),
  public.phccl_admin_delete_user(text), public.phccl_revoke_role(text,text) from public, anon;
grant execute on function public.phccl_admin_set_password(text,text), public.phccl_admin_create_user(text,text,text[]),
  public.phccl_admin_delete_user(text), public.phccl_revoke_role(text,text) to authenticated;

-- ──────────── 006_security_hardening.sql ────────────
-- PHCCL 006 — security hardening. Run AFTER 005. Safe to re-run.
--
-- What this closes (found in the security review):
--  1. Anyone could INSERT straight into phccl_team_registrations through the REST API (table grant + policy from 001),
--     skipping every size / duplicate / 500-pending limit that 003 put inside the RPC.  → direct insert removed.
--  2. phccl_claim_my_teams() handed Team Admin + Scorer (and a player link) to whoever signed in with the matching e-mail,
--     WITHOUT checking that the e-mail was confirmed.  With open sign-ups an attacker could register someone else's address
--     and inherit their team.  → only confirmed e-mails can claim.
--  3. phccl_grant_role() could attach a role to an account whose e-mail was never confirmed (same impersonation route).
--  4. 003's loop re-granted EXECUTE on internal helpers (phccl_log, phccl_check_password) to every signed-in user, which let
--     any account forge audit-log rows.  → helpers locked again (003 is fixed too, so a re-run cannot undo this).
--  5. Role changes were not audited.  → grants are now written to phccl_admin_log, including AUTOMATIC grants made when an
--     owner / linked player first signs in, so you can always answer "who gave this account Scorer?".
--  6. The shared fixtures row (SCHEDULE_ID) belonged to whichever scorer published first and nobody else could update it.
--     → only an admin may write that row.
--  7. owner_id (an auth user id) was readable by the public on every published score.  → hidden from anon.
--  8. Warns if the default super-admin password from the old README is still active.

-- ═══ 1. registrations: only the RPC may create them ═══════════════════════════════════════
revoke insert on public.phccl_team_registrations from anon, authenticated;
drop policy if exists "public submit registration" on public.phccl_team_registrations;

-- ═══ 2+5. claim only with a CONFIRMED e-mail; audit every automatic grant ═════════════════
drop function if exists public.phccl_claim_my_teams() cascade;
create function public.phccl_claim_my_teams() returns integer
language plpgsql security definer set search_path=public,auth as $$
declare me uuid:=(select auth.uid()); em text; n int:=0; l public.phccl_player_email_links%rowtype; owns boolean;
begin
  if me is null then return 0; end if;
  select lower(email) into em from auth.users where id=me and email_confirmed_at is not null;
  if em is null then return 0; end if;                      -- unconfirmed e-mail → nothing is claimed
  insert into public.phccl_team_scorers(user_id,team_id)
    select me,t.id::text from public.phccl_teams t where lower(t.owner_email)=em on conflict do nothing;
  get diagnostics n=row_count;
  select exists(select 1 from public.phccl_teams t where lower(t.owner_email)=em) into owns;
  if owns then
    insert into public.phccl_roles(user_id,role) values(me,'team_admin'),(me,'scorer') on conflict do nothing;
    if n>0 then perform public.phccl_log('auto_grant_team_owner',em,'team_admin+scorer on first sign-in'); end if;
  end if;
  select * into l from public.phccl_player_email_links where email=em;
  if found then
    if not exists(select 1 from public.phccl_roles where user_id=me and role='player') then
      perform public.phccl_log('auto_grant_player',em,l.player_name);
    end if;
    insert into public.phccl_player_links(user_id,player_name,team_id,team_name,linked_by)
    values(me,l.player_name,l.team_id,l.team_name,l.linked_by)
    on conflict(user_id) do update set player_name=excluded.player_name,team_id=excluded.team_id,team_name=excluded.team_name;
    insert into public.phccl_roles(user_id,role,granted_by) values(me,'player',l.linked_by) on conflict do nothing;
    n:=n+1;
  end if;
  return n;
end $$;

-- ═══ 3+5. grant_role: confirmed accounts only, and logged ═════════════════════════════════
create or replace function public.phccl_grant_role(p_email text, p_role text)
returns void language plpgsql security definer set search_path=public,auth as $$
declare uid uuid; confirmed timestamptz; em text:=lower(trim(coalesce(p_email,'')));
begin
  if p_role is null or p_role not in ('super_admin','admin','scorer','team_admin','player') then raise exception 'Unknown role'; end if;
  if p_role in ('super_admin','admin') and not public.phccl_is_super_admin() then
    raise exception 'Only super admins can grant %', p_role using errcode='42501';
  elsif p_role in ('scorer','team_admin','player') and not public.phccl_is_admin() then
    raise exception 'Admins only' using errcode='42501';
  end if;
  select id,email_confirmed_at into uid,confirmed from auth.users where lower(email)=em;
  if uid is null then raise exception 'No account with that email — create it in Supabase → Authentication → Users first'; end if;
  if confirmed is null then raise exception 'That account has not confirmed its e-mail yet — confirm it first, then grant the role'; end if;
  insert into public.phccl_roles(user_id,role,granted_by) values(uid,p_role,(select auth.uid()))
  on conflict (user_id,role) do nothing;
  perform public.phccl_log('grant_role',em,p_role);
end $$;

-- ═══ 4. internal helpers are NOT callable by signed-in users ═════════════════════════════
revoke execute on function public.phccl_log(text,text,text) from public, anon, authenticated;
revoke execute on function public.phccl_check_password(text) from public, anon, authenticated;
revoke execute on function public.phccl_claim_my_teams() from public, anon;
grant  execute on function public.phccl_claim_my_teams() to authenticated;
revoke execute on function public.phccl_grant_role(text,text) from public, anon;
grant  execute on function public.phccl_grant_role(text,text) to authenticated;

-- ═══ 4b. order-proof function grants (002/004/005 re-create functions with Supabase's default public/anon EXECUTE) ═══
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and p.proname like 'phccl\_%' loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.proname in ('phccl_log','phccl_check_password') then
      execute format('revoke execute on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
grant execute on function public.phccl_submit_registration(text,text,text,text,jsonb,text) to anon, authenticated;

-- ═══ 6. only admins write the shared schedule row ═════════════════════════════════════════
drop policy if exists "owner creates score" on public.phccl_public_scores;
create policy "owner creates score" on public.phccl_public_scores for insert to authenticated
  with check(owner_id=(select auth.uid()) and public.phccl_is_scorer()
             and (id<>'00000000-0000-0000-0000-000000000002'::uuid or public.phccl_is_admin()));
drop policy if exists "owner updates score" on public.phccl_public_scores;
create policy "owner updates score" on public.phccl_public_scores for update to authenticated
  using(owner_id=(select auth.uid()) and public.phccl_is_scorer()
        and (id<>'00000000-0000-0000-0000-000000000002'::uuid or public.phccl_is_admin()))
  with check(owner_id=(select auth.uid()) and public.phccl_is_scorer()
        and (id<>'00000000-0000-0000-0000-000000000002'::uuid or public.phccl_is_admin()));

-- ═══ 7. public readers get the score, not the owner's account id ═════════════════════════
revoke select on public.phccl_public_scores from anon;
grant  select(id,published,score_snapshot,updated_at) on public.phccl_public_scores to anon;

-- ═══ 8. still using the password that shipped in the old README / 001? ═══════════════════
do $$
begin
  if exists(select 1 from auth.users where email='vikash@phccl.example' and encrypted_password=crypt(coalesce(current_setting('phccl.known_password',true),''),encrypted_password)) then
    raise warning E'\n\n*** SECURITY: vikash@phccl.example STILL USES THE PUBLISHED PASSWORD. Anyone who has seen the source can sign in as Super Admin. ***\n*** Change it NOW: sign in as vikash → Settings → Super Admin → Change my password, or run in this editor:\n***   update auth.users set encrypted_password=crypt(''YOUR-NEW-STRONG-PASSWORD'',gen_salt(''bf'')) where email=''vikash@phccl.example'';\n';
  end if;
end $$;

-- ──────────── 007_lock_legacy_tables.sql ────────────
-- PHCCL 007 — OPTIONAL. Lock tables left over from an older version of the project.
-- diagnostics.sql found these publicly WRITABLE in your live database; this app never uses them.
-- Before running, look at what they hold:   select count(*) from public.phccl_matches;  (etc.)
-- Safe to re-run. It only removes the public (anon) write rights; signed-in access and the data are untouched.
-- If another app of yours uses these tables, skip this file and instead write proper RLS policies for them.
do $$
declare t text;
begin
  foreach t in array array['phccl_scoring_assignments','phccl_profiles','phccl_matches','phccl_events'] loop
    if to_regclass('public.'||t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('revoke insert, update, delete, truncate on public.%I from anon', t);
    end if;
  end loop;
end $$;

-- ──────────── 008_owner_player_roles.sql ────────────
-- PHCCL 008 — Team Admin / Owner who is ALSO a Player (and the gaps between the roles).
-- Run AFTER 007 (or after 006 if you skip 007). Safe to re-run.
--
-- An account holds THREE independent things; 001–007 mixed them up:
--   ROLE        what the account may do in general           phccl_roles            (player / scorer / team_admin / admin / super_admin)
--   MEMBERSHIP  which team(s) it manages or scores for       phccl_team_scorers     (now typed: team_admin | scorer)
--   IDENTITY    which squad player it is                     phccl_player_links     (one person ↔ one player record)
--
-- Gaps found by probing a real database (see supabase/tests/owner-player-suite.sh):
--  1. An owner who also plays had no way to become a Player: link_player was admin-only, and approving a registration
--     never linked the owner to a squad slot.  → owners/Team Admins can link themselves and their own roster; approval can
--     say "owner also plays as …".
--  2. Membership was untyped. A Team Admin of team A who the league admin merely assigned as scorer to team B was treated as
--     Team Admin of B too (role is global, membership was just "a team id").  → team_role column + phccl_my_teams() returns it.
--  3. phccl_approve_registration / assign_scorer_team / link_player attached roles to UNCONFIRMED accounts (006 only fixed
--     grant_role and the claim).  → confirmed accounts only; otherwise the claim handles it after the e-mail is confirmed.
--  4. Removing Team Admin from an owner (or un-assigning them) was undone at their next sign-in because claim_my_teams
--     re-granted from teams.owner_email.  → removal now clears ownership, so it sticks.
--  5. Role revocations were not audited.  → logged.

-- ═══ 0. private schema: helpers here are NOT reachable through the REST API and are skipped by the grant loops in 003/006 ═══
create schema if not exists phccl_private;
revoke all on schema phccl_private from public, anon, authenticated;

-- ═══ 1. typed team membership ═════════════════════════════════════════════════════════════════
do $$
begin
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='phccl_team_scorers' and column_name='team_role') then
    alter table public.phccl_team_scorers add column team_role text not null default 'scorer';
    -- one-time backfill so nobody loses access they had before:
    --   a) the e-mail on the team record is the owner → team_admin
    update public.phccl_team_scorers s set team_role='team_admin'
     where exists(select 1 from public.phccl_teams t join auth.users u on lower(u.email)=lower(t.owner_email)
                   where u.id=s.user_id and t.id::text=s.team_id);
    --   b) legacy: Team Admin role with no owned team → keep Team Admin on the teams they were given
    update public.phccl_team_scorers s set team_role='team_admin'
     where exists(select 1 from public.phccl_roles r where r.user_id=s.user_id and r.role='team_admin')
       and not exists(select 1 from public.phccl_team_scorers x where x.user_id=s.user_id and x.team_role='team_admin');
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.phccl_team_scorers'::regclass and conname='phccl_team_scorers_team_role_check') then
    alter table public.phccl_team_scorers add constraint phccl_team_scorers_team_role_check check (team_role in ('team_admin','scorer'));
  end if;
end $$;

-- the caller holds the Team Admin ROLE *and* is Team Admin of THIS team
create or replace function public.phccl_owns_team(p_team_id text) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.phccl_team_scorers s
                  join public.phccl_roles r on r.user_id=s.user_id and r.role='team_admin'
                 where s.user_id=(select auth.uid()) and s.team_id=p_team_id and s.team_role='team_admin')
$$;

drop function if exists public.phccl_my_teams();
create function public.phccl_my_teams() returns table(team_id text, team_role text)
language sql stable security definer set search_path=public as $$
  select s.team_id, s.team_role from public.phccl_team_scorers s where s.user_id=(select auth.uid()) $$;

-- ═══ 2. the one place that writes a player link (private) ═════════════════════════════════════
create or replace function phccl_private.link_player(p_email text, p_name text, p_team_id text, p_team_name text, p_by uuid)
returns text language plpgsql security definer set search_path=public,auth as $$
declare uid uuid; em text:=lower(trim(coalesce(p_email,''))); nm text:=trim(coalesce(p_name,''));
begin
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'Enter a valid e-mail address'; end if;
  if length(nm)=0 then raise exception 'Player name required'; end if;
  if length(nm)>80 then raise exception 'Player name is too long'; end if;
  insert into public.phccl_player_email_links(email,player_name,team_id,team_name,linked_by)
  values(em,nm,coalesce(p_team_id,''),coalesce(p_team_name,''),p_by)
  on conflict(email) do update set player_name=excluded.player_name,team_id=excluded.team_id,team_name=excluded.team_name,linked_by=excluded.linked_by;
  -- only a CONFIRMED account is linked now; an unconfirmed one stays pending and is claimed after it confirms its e-mail
  select id into uid from auth.users where lower(email)=em and email_confirmed_at is not null;
  if uid is null then return 'pending'; end if;
  insert into public.phccl_player_links(user_id,player_name,team_id,team_name,linked_by)
  values(uid,nm,coalesce(p_team_id,''),coalesce(p_team_name,''),p_by)
  on conflict(user_id) do update set player_name=excluded.player_name,team_id=excluded.team_id,team_name=excluded.team_name,linked_by=excluded.linked_by;
  insert into public.phccl_roles(user_id,role,granted_by) values(uid,'player',p_by) on conflict do nothing;
  return 'linked';
end $$;
revoke all on function phccl_private.link_player(text,text,text,text,uuid) from public, anon, authenticated;

-- ═══ 3. link / unlink: admins, OR the Team Admin of that team (themselves included) ═══════════
drop function if exists public.phccl_link_player(text,text,text,text) cascade;
create function public.phccl_link_player(p_email text,p_player_name text,p_team_id text,p_team_name text) returns text
language plpgsql security definer set search_path=public,auth as $$
declare em text:=lower(trim(coalesce(p_email,''))); res text;
begin
  if not public.phccl_is_admin() then
    if coalesce(p_team_id,'')='' or not public.phccl_owns_team(p_team_id) then
      raise exception 'Only a league admin or the Team Admin of that team can link a player account' using errcode='42501'; end if;
    -- a Team Admin may not take over a link that belongs to another team
    if exists(select 1 from public.phccl_player_email_links l where l.email=em and l.team_id<>p_team_id) then
      raise exception 'That e-mail is already linked to a player in another team — ask a league admin' using errcode='42501'; end if;
  end if;
  res:=phccl_private.link_player(p_email,p_player_name,p_team_id,p_team_name,(select auth.uid()));
  perform public.phccl_log('link_player',em,trim(coalesce(p_player_name,''))||' @ '||coalesce(p_team_name,''));
  return res;
end $$;

drop function if exists public.phccl_unlink_player(text) cascade;
create function public.phccl_unlink_player(p_email text) returns void
language plpgsql security definer set search_path=public,auth as $$
declare em text:=lower(trim(coalesce(p_email,''))); uid uuid; l public.phccl_player_email_links%rowtype;
begin
  select * into l from public.phccl_player_email_links where email=em;
  if not public.phccl_is_admin() then
    if not found or coalesce(l.team_id,'')='' or not public.phccl_owns_team(l.team_id) then
      raise exception 'Only a league admin or the Team Admin of that player''s team can unlink a player account' using errcode='42501'; end if;
  end if;
  delete from public.phccl_player_email_links where email=em;
  select id into uid from auth.users where lower(email)=em;
  if uid is not null then
    delete from public.phccl_player_links where user_id=uid;
    delete from public.phccl_roles where user_id=uid and role='player';
  end if;
  perform public.phccl_log('unlink_player',em,'');
end $$;

-- ═══ 4. approve: owner may also be a player; roles only for CONFIRMED accounts ═══════════════
drop function if exists public.phccl_approve_registration(uuid,text,text,text) cascade;
drop function if exists public.phccl_approve_registration(uuid,text,text,text,text) cascade;
create function public.phccl_approve_registration(
  p_reg_id uuid, p_note text default '', p_owner_email text default '', p_team_name text default '', p_owner_player text default '')
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare r public.phccl_team_registrations%rowtype; tid uuid; uid uuid; em text; nm text; op text:=trim(coalesce(p_owner_player,'')); pl jsonb; res text;
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  select * into r from public.phccl_team_registrations where id=p_reg_id for update;
  if not found then raise exception 'Registration not found'; end if;
  em:=lower(trim(coalesce(nullif(p_owner_email,''), case when r.contact like '%@%' then r.contact else '' end)));
  nm:=trim(coalesce(nullif(p_team_name,''), r.team_name));
  if op<>'' and em='' then raise exception 'Give the owner''s e-mail to link the owner as a player'; end if;
  if length(op)>80 then raise exception 'Player name is too long'; end if;
  pl:=coalesce(r.players,'[]'::jsonb);
  -- the owner-player must be in the squad: add them when the registration list missed them
  if op<>'' and jsonb_typeof(pl)='array' and not exists(
       select 1 from jsonb_array_elements(pl) e
        where lower(trim(case jsonb_typeof(e) when 'string' then e#>>'{}' else e->>'name' end))=lower(op)) then
    pl:=pl||to_jsonb(op);
  end if;
  select id into tid from public.phccl_teams where registration_id=p_reg_id;
  if tid is null then
    begin
      insert into public.phccl_teams(name,city,captain,players,registration_id,owner_email,created_by)
      values(nm,r.city,r.captain,pl,p_reg_id,em,(select auth.uid())) returning id into tid;
    exception when unique_violation then
      raise exception 'A team named "%" already exists — choose another team name', nm;
    end;
  end if;
  update public.phccl_team_registrations set status='approved', reviewed_by=(select auth.uid()),
    review_note=coalesce(p_note,''), owner_email=em, reviewed_at=now() where id=p_reg_id;
  if em<>'' then
    select id into uid from auth.users where lower(email)=em and email_confirmed_at is not null;   -- unconfirmed → claimed after confirmation
    if uid is not null then
      insert into public.phccl_roles(user_id,role,granted_by) values(uid,'team_admin',(select auth.uid())),(uid,'scorer',(select auth.uid()))
        on conflict do nothing;
      insert into public.phccl_team_scorers(user_id,team_id,team_role,granted_by) values(uid,tid::text,'team_admin',(select auth.uid()))
        on conflict (user_id,team_id) do update set team_role='team_admin';
      perform public.phccl_log('approve_owner',em,nm);
    end if;
    if op<>'' then
      res:=phccl_private.link_player(em,op,tid::text,nm,(select auth.uid()));
      perform public.phccl_log('link_owner_player',em,op||' @ '||nm||' ('||res||')');
    end if;
  end if;
  return tid;
end $$;

-- ═══ 5. sign-in claim: ownership comes from teams.owner_email; removing it (below) is what makes a demotion stick ═══
drop function if exists public.phccl_claim_my_teams() cascade;
create function public.phccl_claim_my_teams() returns integer
language plpgsql security definer set search_path=public,auth as $$
declare me uuid:=(select auth.uid()); em text; n int:=0; k int; l public.phccl_player_email_links%rowtype;
begin
  if me is null then return 0; end if;
  select lower(email) into em from auth.users where id=me and email_confirmed_at is not null;
  if em is null then return 0; end if;                                  -- unconfirmed e-mail → nothing is claimed
  insert into public.phccl_team_scorers(user_id,team_id,team_role)
    select me,t.id::text,'team_admin' from public.phccl_teams t where lower(t.owner_email)=em
    on conflict (user_id,team_id) do update set team_role='team_admin' where public.phccl_team_scorers.team_role<>'team_admin';
  get diagnostics n=row_count;
  if exists(select 1 from public.phccl_teams t where lower(t.owner_email)=em) then
    insert into public.phccl_roles(user_id,role) values(me,'team_admin'),(me,'scorer') on conflict do nothing;
    get diagnostics k=row_count;
    if k>0 then perform public.phccl_log('auto_grant_team_owner',em,'team_admin+scorer on sign-in'); end if;
  end if;
  select * into l from public.phccl_player_email_links where email=em;
  if found then
    if not exists(select 1 from public.phccl_roles where user_id=me and role='player') then
      perform public.phccl_log('auto_grant_player',em,l.player_name);
    end if;
    insert into public.phccl_player_links(user_id,player_name,team_id,team_name,linked_by)
    values(me,l.player_name,l.team_id,l.team_name,l.linked_by)
    on conflict(user_id) do update set player_name=excluded.player_name,team_id=excluded.team_id,team_name=excluded.team_name;
    insert into public.phccl_roles(user_id,role,granted_by) values(me,'player',l.linked_by) on conflict do nothing;
    n:=n+1;
  end if;
  return n;
end $$;

-- ═══ 6. assign scorer / Team Admin to a team (confirmed accounts only) ════════════════════════
create or replace function public.phccl_assign_scorer_team(p_email text,p_team_id text) returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid; confirmed timestamptz; em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  if coalesce(trim(p_team_id),'')='' then raise exception 'Team required'; end if;
  select id,email_confirmed_at into uid,confirmed from auth.users where lower(email)=em;
  if uid is null then raise exception 'No account with that email'; end if;
  if confirmed is null then raise exception 'That account has not confirmed its e-mail yet — confirm it first'; end if;
  insert into public.phccl_team_scorers(user_id,team_id,team_role,granted_by) values(uid,p_team_id,'scorer',(select auth.uid()))
    on conflict (user_id,team_id) do nothing;                          -- never downgrades an existing Team Admin
  insert into public.phccl_roles(user_id,role,granted_by) values(uid,'scorer',(select auth.uid())) on conflict do nothing;
  perform public.phccl_log('assign_scorer_team',em,p_team_id);
end $$;

create or replace function public.phccl_assign_team_admin(p_email text,p_team_id text) returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid; confirmed timestamptz; em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  if coalesce(trim(p_team_id),'')='' then raise exception 'Team required'; end if;
  select id,email_confirmed_at into uid,confirmed from auth.users where lower(email)=em;
  if uid is null then raise exception 'No account with that email'; end if;
  if confirmed is null then raise exception 'That account has not confirmed its e-mail yet — confirm it first'; end if;
  insert into public.phccl_team_scorers(user_id,team_id,team_role,granted_by) values(uid,p_team_id,'team_admin',(select auth.uid()))
    on conflict (user_id,team_id) do update set team_role='team_admin';
  insert into public.phccl_roles(user_id,role,granted_by) values(uid,'team_admin',(select auth.uid())),(uid,'scorer',(select auth.uid())) on conflict do nothing;
  perform public.phccl_log('assign_team_admin',em,p_team_id);
end $$;

create or replace function public.phccl_unassign_scorer_team(p_email text,p_team_id text) returns void
language plpgsql security definer set search_path=public,auth as $$
declare em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  delete from public.phccl_team_scorers where team_id=p_team_id and user_id=(select id from auth.users where lower(email)=em);
  -- if that person is the OWNER on the team record, clear it, otherwise the next sign-in would hand the team straight back
  update public.phccl_teams set owner_email='' where id::text=p_team_id and lower(owner_email)=em;
  perform public.phccl_log('unassign_team',em,p_team_id);
end $$;

-- ═══ 7. revoke: removing Team Admin also ends team ownership; every revoke is audited ═════════
create or replace function public.phccl_revoke_role(p_email text, p_role text default null)
returns void language plpgsql security definer set search_path=public,auth as $$
declare uid uuid; em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  if p_role in ('super_admin','admin') and not public.phccl_is_super_admin() then
    raise exception 'Only super admins can remove %', p_role using errcode='42501'; end if;
  select id into uid from auth.users where lower(email)=em;
  if uid is null then return; end if;
  if uid=(select auth.uid()) and (p_role is null or p_role in ('super_admin','admin')) then
    raise exception 'You cannot remove your own admin role'; end if;
  delete from public.phccl_roles where user_id=uid and (p_role is null or role=p_role)
    and (public.phccl_is_super_admin() or role not in ('super_admin','admin'));
  if p_role is null or p_role='team_admin' then
    update public.phccl_team_scorers set team_role='scorer' where user_id=uid and team_role='team_admin';
    update public.phccl_teams set owner_email='' where lower(owner_email)=em;
  end if;
  perform public.phccl_log('revoke_role',em,coalesce(p_role,'ALL'));
end $$;

-- ═══ 8. order-proof grants (same loop as 006; phccl_private is outside it on purpose) ═════════
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and p.proname like 'phccl\_%' loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.proname in ('phccl_log','phccl_check_password') then
      execute format('revoke execute on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
grant execute on function public.phccl_submit_registration(text,text,text,text,jsonb,text) to anon, authenticated;

-- ──────────── 009_player_portal_link_safety.sql ────────────
-- PHCCL 009 — keep player identity links consistent during account changes.
-- Run AFTER 008_owner_player_roles.sql. Safe to re-run.
-- Existing app rows are keyed by auth user id; the e-mail link table is the scoped Team Admin guard.
-- Backfill old links first so Team Admin restrictions also cover databases upgraded from 002–003.
insert into public.phccl_player_email_links(email,player_name,team_id,team_name,linked_by)
select lower(u.email),l.player_name,l.team_id,l.team_name,l.linked_by
from public.phccl_player_links l
join auth.users u on u.id=l.user_id
where coalesce(trim(u.email),'')<>''
on conflict (email) do nothing;

-- Replace the link for the SAME player/team as one transaction. A failure leaves the old login intact.
create or replace function public.phccl_link_player(
  p_email text,p_player_name text,p_team_id text,p_team_name text
) returns text
language plpgsql security definer set search_path=public,auth as $$
declare
  em text:=lower(trim(coalesce(p_email,'')));
  nm text:=trim(coalesce(p_player_name,''));
  tid text:=coalesce(p_team_id,'');
  res text;
  old_link record;
  old_uid uuid;
begin
  if not public.phccl_is_admin() then
    if tid='' or not public.phccl_owns_team(tid) then
      raise exception 'Only a league admin or the Team Admin of that team can link a player account' using errcode='42501';
    end if;
    if exists(select 1 from public.phccl_player_email_links l where l.email=em and l.team_id<>tid) then
      raise exception 'That e-mail is already linked to a player in another team — ask a league admin' using errcode='42501';
    end if;
  end if;
  if exists(select 1 from public.phccl_player_email_links l
             where l.email=em and (lower(trim(l.player_name))<>lower(nm) or l.team_id<>tid)) then
    raise exception 'That account is already linked to a different player — unlink it first' using errcode='23505';
  end if;

  -- Remove a superseded login for this same squad player only. This is safe for Team Admins because
  -- the permission check above scopes them to the team whose link is being replaced.
  for old_link in
    select l.email,l.player_name,l.team_id
    from public.phccl_player_email_links l
    where lower(trim(l.player_name))=lower(nm) and l.team_id=tid and l.email<>em
    for update
  loop
    delete from public.phccl_player_email_links where email=old_link.email;
    select u.id into old_uid from auth.users u where lower(u.email)=old_link.email;
    if old_uid is not null then
      delete from public.phccl_player_links l where l.user_id=old_uid
        and lower(trim(l.player_name))=lower(nm) and l.team_id=tid;
      if not exists(select 1 from public.phccl_player_links l where l.user_id=old_uid) then
        delete from public.phccl_roles r where r.user_id=old_uid and r.role='player';
      end if;
    end if;
  end loop;

  res:=phccl_private.link_player(p_email,nm,tid,coalesce(p_team_name,''),(select auth.uid()));
  perform public.phccl_log('link_player',em,nm||' @ '||coalesce(p_team_name,''));
  return res;
end $$;
revoke execute on function public.phccl_link_player(text,text,text,text) from public,anon;
grant execute on function public.phccl_link_player(text,text,text,text) to authenticated;


-- Shared team name + squad metadata. Team Admins can change only a team assigned to them;
-- full Admin/Super Admin can create and update any team.
create or replace function public.phccl_create_team(p_team_id uuid,p_name text,p_players jsonb default '[]'::jsonb)
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare nm text:=trim(coalesce(p_name,'')); roster jsonb:=coalesce(p_players,'[]'::jsonb);
begin
  if not public.phccl_is_admin() then raise exception 'Only league admins can create teams' using errcode='42501'; end if;
  if nm='' or length(nm)>60 then raise exception 'Team name must be 1–60 characters'; end if;
  if jsonb_typeof(roster)<>'array' then raise exception 'Players must be a list'; end if;
  if jsonb_array_length(roster)>40 then raise exception 'A team can have at most 40 players'; end if;
  insert into public.phccl_teams(id,name,players,created_by)
  values(p_team_id,nm,roster,(select auth.uid()));
  return p_team_id;
exception when unique_violation then
  raise exception 'A team with that name or ID already exists';
end $$;

create or replace function public.phccl_update_team(p_team_id text,p_name text,p_players jsonb default '[]'::jsonb)
returns void language plpgsql security definer set search_path=public,auth as $$
declare nm text:=trim(coalesce(p_name,'')); roster jsonb:=coalesce(p_players,'[]'::jsonb);
begin
  if not public.phccl_is_admin() and not public.phccl_owns_team(coalesce(p_team_id,'')) then
    raise exception 'Only a league admin or the Team Admin of this team can update it' using errcode='42501';
  end if;
  if nm='' or length(nm)>60 then raise exception 'Team name must be 1–60 characters'; end if;
  if jsonb_typeof(roster)<>'array' then raise exception 'Players must be a list'; end if;
  if jsonb_array_length(roster)>40 then raise exception 'A team can have at most 40 players'; end if;
  if not exists(select 1 from public.phccl_teams where id::text=p_team_id) then raise exception 'Team not found in the shared league'; end if;
  update public.phccl_teams set name=nm,players=roster where id::text=p_team_id;
  perform public.phccl_log('update_team',nm,p_team_id);
exception when unique_violation then
  raise exception 'A team with that name already exists';
end $$;
revoke execute on function public.phccl_create_team(uuid,text,jsonb),public.phccl_update_team(text,text,jsonb) from public,anon;
grant execute on function public.phccl_create_team(uuid,text,jsonb),public.phccl_update_team(text,text,jsonb) to authenticated;

-- ──────────── 010_match_assignments.sql ────────────
-- PHCCL 010 — one assigned scorer per match + Super Admin settings, health check and audit viewer.
-- Run AFTER 001…009. Safe to re-run.
--
-- THE PROBLEM (found while reading 001–009)
--   A match id was just a client-made UUID. The first Scorer to publish it became its owner, and ANY account with the
--   Scorer role could publish ANY new match id. Nothing said "this match belongs to that scorer": two scorers could
--   publish the same fixture, a scorer could invent a match, the creator could not hand a match to a chosen person, and a
--   finished result could be overwritten. Same account on two phones could also push two different scoreboards.
--
-- THE FIX (modelled on Play-Cricket PCS / MyCricket / PlayHQ / CricHeroes: ONE live scorer per match, enforced by the server)
--   1. phccl_match_assignments   one row per match: creator, the single assigned scorer, setup (teams, squads, overs), status.
--   2. phccl_publish_score(...)  the ONLY way a scorer can write a public score. Checks: Scorer role, assigned to THIS match,
--                                match not cancelled / not finished (unless admin), and a single active DEVICE (session lock).
--   3. Direct scorer writes to phccl_public_scores are removed (only the admin policy remains).
--   4. Settings (Super Admin): require assignment · scorers may self-assign · lock finished matches · device-lock timeout.
--   5. phccl_system_health()     read-only checks for the Settings page (the SQL diagnostics.sql, as a button).
--   6. phccl_list_admin_log()    audit trail viewer for the Settings page.
create extension if not exists pgcrypto;

-- ═══ 1. settings ═══════════════════════════════════════════════════════════════════════════════════════════
create table if not exists public.phccl_settings(
  key text primary key,
  value jsonb not null,
  updated_by uuid,
  updated_at timestamptz not null default now());
alter table public.phccl_settings enable row level security;
revoke all on public.phccl_settings from anon, authenticated;

create or replace function public.phccl_setting(p_key text) returns jsonb
language sql stable security definer set search_path=public as $$
  select coalesce((select value from public.phccl_settings where key=p_key),
    case p_key when 'require_scorer_assignment' then 'true'::jsonb
               when 'scorers_may_self_assign'   then 'true'::jsonb
               when 'lock_completed_matches'    then 'true'::jsonb
               when 'session_ttl_seconds'       then '90'::jsonb end)
$$;

create or replace function public.phccl_get_settings() returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object(
    'require_scorer_assignment',public.phccl_setting('require_scorer_assignment'),
    'scorers_may_self_assign',  public.phccl_setting('scorers_may_self_assign'),
    'lock_completed_matches',   public.phccl_setting('lock_completed_matches'),
    'session_ttl_seconds',      public.phccl_setting('session_ttl_seconds'))
$$;

create or replace function public.phccl_set_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_super_admin() then raise exception 'Super Admins only' using errcode='42501'; end if;
  if p_key in ('require_scorer_assignment','scorers_may_self_assign','lock_completed_matches') then
    if jsonb_typeof(p_value)<>'boolean' then raise exception '% must be on or off',p_key; end if;
  elsif p_key='session_ttl_seconds' then
    if jsonb_typeof(p_value)<>'number' or (p_value#>>'{}')::numeric<>trunc((p_value#>>'{}')::numeric)
       or (p_value#>>'{}')::int not between 30 and 600 then raise exception 'session_ttl_seconds must be a whole number from 30 to 600'; end if;
  else raise exception 'Unknown setting %',p_key; end if;
  insert into public.phccl_settings(key,value,updated_by,updated_at) values(p_key,p_value,(select auth.uid()),now())
  on conflict(key) do update set value=excluded.value, updated_by=excluded.updated_by, updated_at=now();
  perform public.phccl_log('setting',p_key,p_value::text);
end $$;

-- ═══ 2. match registry ═════════════════════════════════════════════════════════════════════════════════════
create table if not exists public.phccl_match_assignments(
  match_id uuid primary key,
  created_by uuid references auth.users(id) on delete set null,
  scorer_id uuid references auth.users(id) on delete set null,      -- null = scorer account was deleted → needs a new scorer
  title text not null default '',
  team_a text not null default '',
  team_b text not null default '',
  overs int check (overs is null or overs between 1 and 99),
  setup jsonb not null default '{}'::jsonb,                          -- teams, squads, rules: lets the assigned scorer open the match
  status text not null default 'scheduled' check (status in ('scheduled','live','completed','cancelled')),
  session_id text,                                                   -- the ONE device currently scoring
  session_at timestamptz,
  created_at timestamptz not null default now(),
  assigned_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint phccl_setup_size check (octet_length(setup::text)<100000));
create index if not exists phccl_assign_scorer on public.phccl_match_assignments(scorer_id) where status in ('scheduled','live');
alter table public.phccl_match_assignments enable row level security;
revoke all on public.phccl_match_assignments from anon, authenticated;     -- every read/write goes through the functions below

-- true when the caller is the Team Admin of a team in this match's setup
create or replace function public.phccl_ta_of_match(p_setup jsonb) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from jsonb_array_elements_text(case when jsonb_typeof(p_setup->'teamIds')='array' then p_setup->'teamIds' else '[]'::jsonb end) t(id)
                where public.phccl_owns_team(t.id))
$$;

create or replace function public.phccl_register_match(p_match_id uuid, p_scorer_email text, p_setup jsonb default '{}'::jsonb,
  p_title text default '', p_team_a text default '', p_team_b text default '', p_overs int default null) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); em text:=lower(trim(coalesce(p_scorer_email,''))); tid uuid; tconf timestamptz;
  adm boolean:=public.phccl_is_admin(); ta boolean; selfok boolean:=public.phccl_setting('scorers_may_self_assign')='true'::jsonb;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  if p_match_id='00000000-0000-0000-0000-000000000002'::uuid then raise exception 'Reserved id' using errcode='42501'; end if;
  if p_setup is null or jsonb_typeof(p_setup)<>'object' then p_setup:='{}'::jsonb; end if;
  if octet_length(p_setup::text)>=100000 then raise exception 'Match setup is too large'; end if;
  if p_overs is not null and p_overs not between 1 and 99 then raise exception 'Overs must be 1–99'; end if;
  select id,email_confirmed_at into tid,tconf from auth.users where lower(email)=em;
  if tid is null then raise exception 'No account with that e-mail'; end if;
  if tconf is null then raise exception 'That account has not confirmed its e-mail yet'; end if;
  if not exists(select 1 from public.phccl_roles where user_id=tid and role in ('scorer','team_admin','admin','super_admin')) then
    raise exception 'That account is not a Scorer — grant it the Scorer role first'; end if;
  ta:=public.phccl_ta_of_match(p_setup);
  if tid=uid then
    if not (adm or ta or selfok) then raise exception 'Self-assignment is switched off — ask an Admin or the Team Admin to assign you' using errcode='42501'; end if;
  elsif not (adm or ta) then
    raise exception 'Only an Admin or the Team Admin of a playing team can assign another scorer' using errcode='42501';
  end if;
  insert into public.phccl_match_assignments(match_id,created_by,scorer_id,title,team_a,team_b,overs,setup)
  values(p_match_id,uid,tid,left(coalesce(p_title,''),120),left(coalesce(p_team_a,''),60),left(coalesce(p_team_b,''),60),p_overs,p_setup)
  on conflict(match_id) do nothing;
  if not found then raise exception 'This match is already registered — use Change scorer instead'; end if;
  perform public.phccl_log('match_assign',em,p_match_id::text||' '||left(coalesce(p_team_a,''),40)||' v '||left(coalesce(p_team_b,''),40));
  return jsonb_build_object('match_id',p_match_id,'scorer',em);
end $$;

create or replace function public.phccl_reassign_match(p_match_id uuid, p_scorer_email text, p_reason text default '') returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); em text:=lower(trim(coalesce(p_scorer_email,''))); tid uuid; tconf timestamptz;
  a public.phccl_match_assignments%rowtype; adm boolean:=public.phccl_is_admin(); old text;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not (adm or a.created_by=uid or a.scorer_id=uid or public.phccl_ta_of_match(a.setup)) then
    raise exception 'Only an Admin, the match creator, the Team Admin or the current scorer can change the scorer' using errcode='42501'; end if;
  if a.status='cancelled' then raise exception 'This match was cancelled'; end if;
  if a.status='completed' and not adm then raise exception 'The match is finished — only an Admin can change its scorer'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason (it is written to the audit log)'; end if;
  select id,email_confirmed_at into tid,tconf from auth.users where lower(email)=em;
  if tid is null then raise exception 'No account with that e-mail'; end if;
  if tconf is null then raise exception 'That account has not confirmed its e-mail yet'; end if;
  if not exists(select 1 from public.phccl_roles where user_id=tid and role in ('scorer','team_admin','admin','super_admin')) then
    raise exception 'That account is not a Scorer — grant it the Scorer role first'; end if;
  if tid=uid and a.scorer_id is distinct from uid and not (adm or a.created_by=uid or public.phccl_ta_of_match(a.setup) or public.phccl_setting('scorers_may_self_assign')='true'::jsonb) then
    raise exception 'Self-assignment is switched off' using errcode='42501'; end if;
  select email into old from auth.users where id=a.scorer_id;
  update public.phccl_match_assignments set scorer_id=tid, assigned_at=now(), updated_at=now(), session_id=null, session_at=null where match_id=p_match_id;
  update public.phccl_public_scores set owner_id=tid where id=p_match_id;      -- the public row follows the new scorer
  perform public.phccl_log('match_reassign',em,p_match_id::text||' from '||coalesce(old,'(none)')||' — '||left(trim(p_reason),150));
  return jsonb_build_object('match_id',p_match_id,'scorer',em);
end $$;

create or replace function public.phccl_cancel_match(p_match_id uuid, p_reason text default '') returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not (public.phccl_is_admin() or a.created_by=uid or public.phccl_ta_of_match(a.setup)) then
    raise exception 'Only an Admin, the match creator or the Team Admin can cancel a match' using errcode='42501'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason'; end if;
  update public.phccl_match_assignments set status='cancelled', session_id=null, session_at=null, updated_at=now() where match_id=p_match_id;
  update public.phccl_public_scores set published=false, updated_at=now() where id=p_match_id;
  perform public.phccl_log('match_cancel',p_match_id::text,left(trim(p_reason),150));
end $$;

-- a finished match can be re-opened (scorer pressed Finish by mistake / result under review) — never by the scorer alone
create or replace function public.phccl_reopen_match(p_match_id uuid, p_reason text default '') returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not (public.phccl_is_admin() or a.created_by=uid or public.phccl_ta_of_match(a.setup)) then
    raise exception 'Only an Admin, the match creator or the Team Admin can re-open a finished match' using errcode='42501'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason'; end if;
  update public.phccl_match_assignments set status='live', completed_at=null, updated_at=now() where match_id=p_match_id and status in ('completed','cancelled');
  perform public.phccl_log('match_reopen',p_match_id::text,left(trim(p_reason),150));
end $$;

create or replace function public.phccl_my_assigned_matches() returns table(
  match_id uuid, title text, team_a text, team_b text, overs int, status text, setup jsonb, created_by_email text, assigned_at timestamptz, locked_elsewhere boolean)
language sql stable security definer set search_path=public,auth as $$
  select a.match_id,a.title,a.team_a,a.team_b,a.overs,a.status,a.setup,
         (select email from auth.users where id=a.created_by), a.assigned_at,
         (a.session_id is not null and a.session_at>now()-make_interval(secs=>(public.phccl_setting('session_ttl_seconds'))::text::int))
  from public.phccl_match_assignments a
  where a.scorer_id=(select auth.uid()) and a.status in ('scheduled','live') and public.phccl_is_scorer()
  order by a.assigned_at desc
$$;

create or replace function public.phccl_list_match_assignments(p_status text default 'open', p_limit int default 100) returns table(
  match_id uuid, title text, team_a text, team_b text, overs int, status text, scorer_email text, created_by_email text,
  created_at timestamptz, updated_at timestamptz, session_active boolean, can_manage boolean)
language sql stable security definer set search_path=public,auth as $$
  select a.match_id,a.title,a.team_a,a.team_b,a.overs,a.status,
         (select email from auth.users where id=a.scorer_id),(select email from auth.users where id=a.created_by),
         a.created_at,a.updated_at,
         (a.session_id is not null and a.session_at>now()-make_interval(secs=>(public.phccl_setting('session_ttl_seconds'))::text::int)),
         (public.phccl_is_admin() or a.created_by=(select auth.uid()) or public.phccl_ta_of_match(a.setup))
  from public.phccl_match_assignments a
  where public.phccl_is_scorer()
    and (public.phccl_is_admin() or a.created_by=(select auth.uid()) or a.scorer_id=(select auth.uid()) or public.phccl_ta_of_match(a.setup))
    and case coalesce(p_status,'open') when 'open' then a.status in ('scheduled','live') when 'all' then true else a.status=p_status end
  order by a.updated_at desc
  limit least(greatest(coalesce(p_limit,100),1),500)
$$;

-- ═══ 3. one active device per match ════════════════════════════════════════════════════════════════════════
-- p_takeover=true lets the ASSIGNED scorer move scoring to this device (dead battery, new phone). Anyone else is refused.
create or replace function public.phccl_claim_scoring(p_match_id uuid, p_session text, p_takeover boolean default false) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; ttl int:=(public.phccl_setting('session_ttl_seconds'))::text::int;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  if length(coalesce(p_session,'')) not between 8 and 80 then raise exception 'Invalid device session'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.scorer_id is distinct from uid then raise exception 'You are not the assigned scorer for this match' using errcode='42501'; end if;
  if a.status in ('completed','cancelled') then raise exception 'This match is %',a.status; end if;
  if a.session_id is not null and a.session_id<>p_session and a.session_at>now()-make_interval(secs=>ttl) and not coalesce(p_takeover,false) then
    raise exception 'Another device is scoring this match right now. Take over on this device, or wait up to % seconds',ttl; end if;
  if a.session_id is distinct from p_session and a.session_id is not null then perform public.phccl_log('match_takeover',p_match_id::text,'scoring moved to a new device'); end if;
  update public.phccl_match_assignments set session_id=p_session, session_at=now(), updated_at=now() where match_id=p_match_id;
  return jsonb_build_object('ok',true,'ttl',ttl);
end $$;

create or replace function public.phccl_release_scoring(p_match_id uuid, p_session text) returns void
language sql security definer set search_path=public,auth as $$
  update public.phccl_match_assignments set session_id=null, session_at=null
   where match_id=p_match_id and scorer_id=(select auth.uid()) and session_id=p_session
$$;

-- ═══ 4. publishing: the only door ══════════════════════════════════════════════════════════════════════════
create or replace function public.phccl_publish_score(p_match_id uuid, p_snapshot jsonb, p_session text default null) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; adm boolean:=public.phccl_is_admin(); st text;
  ttl int:=(public.phccl_setting('session_ttl_seconds'))::text::int;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Your account is not a scorer' using errcode='42501'; end if;
  if p_match_id='00000000-0000-0000-0000-000000000002'::uuid then raise exception 'Reserved id' using errcode='42501'; end if;
  if p_snapshot is null or jsonb_typeof(p_snapshot)<>'object' then raise exception 'Invalid score data'; end if;
  if octet_length(p_snapshot::text)>=300000 then raise exception 'Score data is too large'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then
    if public.phccl_setting('require_scorer_assignment')='true'::jsonb then
      raise exception 'This match has no assigned scorer. Ask an Admin or the match creator to assign one.' using errcode='42501'; end if;
    insert into public.phccl_match_assignments(match_id,created_by,scorer_id,team_a,team_b,overs,status)       -- legacy mode: first publisher becomes the scorer
    values(p_match_id,uid,uid,left(coalesce(p_snapshot->>'teamA',''),60),left(coalesce(p_snapshot->>'teamB',''),60),
           case when (p_snapshot->>'overs') ~ '^\d{1,2}$' and (p_snapshot->>'overs')::int between 1 and 99 then (p_snapshot->>'overs')::int end,'live')
    returning * into a;
  end if;
  if a.status='cancelled' then raise exception 'This match was cancelled by an Admin' using errcode='42501'; end if;
  if a.status='completed' and not adm and public.phccl_setting('lock_completed_matches')='true'::jsonb then
    raise exception 'The result is final and locked. Ask an Admin or the Team Admin to re-open the match' using errcode='42501'; end if;
  if a.scorer_id is distinct from uid then
    if not adm then raise exception 'You are not the assigned scorer for this match' using errcode='42501'; end if;
    perform public.phccl_log('admin_publish',p_match_id::text,'Admin published a score for a match assigned to someone else');
  elsif p_session is not null then
    if length(p_session) not between 8 and 80 then raise exception 'Invalid device session'; end if;
    if a.session_id is not null and a.session_id<>p_session and a.session_at>now()-make_interval(secs=>ttl) then
      raise exception 'Another device is scoring this match right now. Take over on this device, or wait up to % seconds',ttl; end if;
  end if;
  st:=case when p_snapshot->>'status'='completed' then 'completed' else 'live' end;
  update public.phccl_match_assignments set status=st, updated_at=now(),
         completed_at=case when st='completed' then coalesce(completed_at,now()) else null end,
         session_id=case when scorer_id=uid and p_session is not null then p_session else session_id end,
         session_at=case when scorer_id=uid and p_session is not null then now() else session_at end
   where match_id=p_match_id;
  insert into public.phccl_public_scores(id,owner_id,published,score_snapshot,updated_at)
  values(p_match_id,a.scorer_id,true,p_snapshot,now())
  on conflict(id) do update set owner_id=excluded.owner_id, published=true, score_snapshot=excluded.score_snapshot, updated_at=now();
  return jsonb_build_object('ok',true,'status',st);
end $$;

create or replace function public.phccl_withdraw_score(p_match_id uuid, p_delete boolean default false) returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; adm boolean:=public.phccl_is_admin();
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Your account is not a scorer' using errcode='42501'; end if;
  if p_match_id='00000000-0000-0000-0000-000000000002'::uuid and not adm then raise exception 'Reserved id' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id;
  if found and not adm then
    if a.scorer_id is distinct from uid then raise exception 'You are not the assigned scorer for this match' using errcode='42501'; end if;
    if a.status='completed' and public.phccl_setting('lock_completed_matches')='true'::jsonb then
      raise exception 'The result is final — ask an Admin to remove it' using errcode='42501'; end if;
  elsif not found and not adm then
    if not exists(select 1 from public.phccl_public_scores where id=p_match_id and owner_id=uid) then raise exception 'Not your match' using errcode='42501'; end if;
  end if;
  if p_delete then delete from public.phccl_public_scores where id=p_match_id;
  else update public.phccl_public_scores set published=false, updated_at=now() where id=p_match_id; end if;
  if found then update public.phccl_match_assignments set session_id=null, session_at=null where match_id=p_match_id; end if;
end $$;

-- ═══ 5. existing rows keep working: whoever published a match is its assigned scorer ═══════════════════════
insert into public.phccl_match_assignments(match_id,created_by,scorer_id,title,team_a,team_b,overs,status,created_at,updated_at,completed_at)
select s.id,s.owner_id,s.owner_id,'',left(coalesce(s.score_snapshot->>'teamA',''),60),left(coalesce(s.score_snapshot->>'teamB',''),60),
       case when (s.score_snapshot->>'overs') ~ '^\d{1,2}$' and (s.score_snapshot->>'overs')::int between 1 and 99 then (s.score_snapshot->>'overs')::int end,
       case when s.score_snapshot->>'status'='completed' then 'completed' else 'live' end, s.updated_at, s.updated_at,
       case when s.score_snapshot->>'status'='completed' then s.updated_at end
from public.phccl_public_scores s
where s.id<>'00000000-0000-0000-0000-000000000002'::uuid
on conflict(match_id) do nothing;

-- scorers no longer write the public table directly — only phccl_publish_score / phccl_withdraw_score (and Admin moderation)
drop policy if exists "owner creates score" on public.phccl_public_scores;
drop policy if exists "owner updates score" on public.phccl_public_scores;
drop policy if exists "owner deletes score" on public.phccl_public_scores;

-- ═══ 6. Super Admin: audit log viewer + health check ═══════════════════════════════════════════════════════
create or replace function public.phccl_list_admin_log(p_limit int default 60, p_action text default null) returns table(
  id bigint, at timestamptz, actor_email text, action text, target text, detail text)
language plpgsql stable security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_super_admin() then raise exception 'Super Admins only' using errcode='42501'; end if;
  return query select l.id,l.at,l.actor_email,l.action,l.target_email,l.detail from public.phccl_admin_log l
    where p_action is null or p_action='' or l.action=p_action order by l.id desc limit least(greatest(coalesce(p_limit,60),1),300);
end $$;

create or replace function public.phccl_system_health() returns table(n int, area text, chk text, status text, detail text)
language plpgsql stable security definer set search_path=public,auth,extensions as $$
#variable_conflict use_column
declare v text; c int;
begin
  if not public.phccl_is_super_admin() then raise exception 'Super Admins only' using errcode='42501'; end if;

  select count(*) into c from auth.users where lower(email)='vikash@phccl.example' and encrypted_password=crypt(coalesce(current_setting('phccl.known_password',true),''),encrypted_password);
  return query select 1,'credentials','super admin still uses the password that was published in an old README',case when c>0 then 'FAIL' when coalesce(current_setting('phccl.known_password',true),'')='' then 'WARN' else 'OK' end,
    case when c>0 then 'Rotate it now: Settings → Super Admin → Change my password.' when coalesce(current_setting('phccl.known_password',true),'')='' then 'Not checked: the old password is no longer kept in this file. If it was never changed, change it now.' else 'Not the published password.' end;

  select count(*),string_agg(u.email,', ') into c,v from public.phccl_roles r join auth.users u on u.id=r.user_id where r.role='super_admin';
  return query select 2,'credentials','number of Super Admins',case when c=0 then 'FAIL' when c>2 then 'WARN' else 'OK' end,c||' account(s): '||coalesce(v,'none');

  select count(*),string_agg(distinct u.email,', ') into c,v from public.phccl_roles r join auth.users u on u.id=r.user_id where u.email_confirmed_at is null;
  return query select 3,'roles','role holders whose e-mail is not confirmed',case when c>0 then 'FAIL' else 'OK' end,coalesce(v,'none');

  select count(*),string_agg(p.proname,', ') into c,v from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname like 'phccl\_%' and p.proname<>'phccl_submit_registration' and has_function_privilege('anon',p.oid,'EXECUTE');
  return query select 4,'database','functions an anonymous visitor can run',case when c>0 then 'FAIL' else 'OK' end,
    case when c>0 then c||': '||left(v,300)||' — re-run 006_security_hardening.sql' else 'Only phccl_submit_registration is public.' end;

  select count(*),string_agg(cl.relname,', ') into c,v from pg_class cl join pg_namespace n on n.oid=cl.relnamespace
   where n.nspname='public' and cl.relkind='r' and cl.relname like 'phccl\_%' and not cl.relrowsecurity;
  return query select 5,'database','tables without row-level security',case when c>0 then 'FAIL' else 'OK' end,coalesce(v,'none');

  select count(*),string_agg(cl.relname,', ') into c,v from pg_class cl join pg_namespace n on n.oid=cl.relnamespace
   where n.nspname='public' and cl.relkind='r' and cl.relname like 'phccl\_%'
     and (has_table_privilege('anon',cl.oid,'INSERT') or has_table_privilege('anon',cl.oid,'UPDATE') or has_table_privilege('anon',cl.oid,'DELETE'));
  return query select 6,'database','tables the public (anon) can write',case when c>0 then 'FAIL' else 'OK' end,
    case when c>0 then v||' — run 007_lock_legacy_tables.sql' else 'none' end;

  select count(*),string_agg(cl.relname,', ') into c,v from pg_class cl join pg_namespace n on n.oid=cl.relnamespace
   where n.nspname='public' and cl.relkind='r' and cl.relname like 'phccl\_%' and cl.relname<>'phccl_public_scores' and cl.relname<>'phccl_roles'
     and has_table_privilege('authenticated',cl.oid,'INSERT') and cl.relname in ('phccl_match_assignments','phccl_settings','phccl_admin_log');
  return query select 7,'database','scorer-proof tables (registry, settings, audit) writable by signed-in users',case when c>0 then 'FAIL' else 'OK' end,coalesce(v,'none');

  return query select 8,'matches','scorer assignment is required before a match can go live',
    case when public.phccl_setting('require_scorer_assignment')='true'::jsonb then 'OK' else 'WARN' end,
    case when public.phccl_setting('require_scorer_assignment')='true'::jsonb then 'Strict mode: only the assigned scorer can publish.'
         else 'Legacy mode: the first scorer to publish a match becomes its scorer. Turn the setting on.' end;

  select count(*) into c from public.phccl_public_scores s where s.id<>'00000000-0000-0000-0000-000000000002'::uuid
     and not exists(select 1 from public.phccl_match_assignments a where a.match_id=s.id);
  return query select 9,'matches','published scores with no assigned scorer',case when c>0 then 'WARN' else 'OK' end,c||' row(s)';

  select count(*),string_agg(coalesce(a.team_a,'?')||' v '||coalesce(a.team_b,'?'),', ') into c,v from public.phccl_match_assignments a
   where a.status in ('scheduled','live') and (a.scorer_id is null or not exists(select 1 from public.phccl_roles r where r.user_id=a.scorer_id and r.role in ('scorer','team_admin','admin','super_admin')));
  return query select 10,'matches','open matches whose scorer lost the Scorer role or was deleted',case when c>0 then 'FAIL' else 'OK' end,
    case when c>0 then left(v,300)||' — assign a new scorer' else 'none' end;

  select count(*),string_agg(coalesce(a.team_a,'?')||' v '||coalesce(a.team_b,'?'),', ') into c,v from public.phccl_match_assignments a
   where a.status='live' and a.updated_at<now()-interval '6 hours';
  return query select 11,'matches','live matches with no update for 6+ hours',case when c>0 then 'WARN' else 'OK' end,
    case when c>0 then left(v,300)||' — finish or cancel them' else 'none' end;

  select count(*) into c from public.phccl_match_assignments where status in ('scheduled','live');
  return query select 12,'matches','open assigned matches','INFO',c||' match(es)';

  select count(*) into c from public.phccl_team_registrations where status='pending';
  return query select 13,'league','team registrations waiting for approval',case when c>20 then 'WARN' else 'INFO' end,c||' pending';

  return query select 14,'migrations','005 super-admin portal / 008 owner-player roles / 010 match assignments',
    case when to_regprocedure('public.phccl_admin_set_password(text,text)') is not null and to_regprocedure('public.phccl_assign_team_admin(text,text)') is not null then 'OK' else 'FAIL' end,
    '010 is installed (you are reading this)';

  select count(*) into c from public.phccl_admin_log where at>now()-interval '24 hours';
  return query select 15,'audit','admin actions in the last 24 hours','INFO',c||' action(s) — see Audit log';
end $$;

-- ═══ 7. order-proof grants (same rule as 006): nobody anonymous, signed-in users only; internal helpers stay private ═══
revoke execute on function public.phccl_ta_of_match(jsonb) from public, anon;
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and p.proname like 'phccl\_%' loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.proname in ('phccl_log','phccl_check_password') then
      execute format('revoke execute on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
grant execute on function public.phccl_submit_registration(text,text,text,text,jsonb,text) to anon, authenticated;

-- ──────────── 011_qwick_match.sql ────────────
-- PHCCL 011 — Qwick Match 2.0: Smart Toss, delegated scorers, scorer settings, backup scorer, event log.
-- Run AFTER 001…010. Safe to re-run. Re-run this file LAST (its grant block is order-proof, like 006 and 010).
--
-- WHAT IS NEW
--   1. Roles        phccl_tournaments + phccl_tournament_staff  → "Match Coordinator" and per-tournament "Tournament Admin".
--                   Global `admin` keeps meaning "admin of every tournament". Nothing is altered in phccl_roles.
--   2. Open matches a match can be registered with no scorer (claim_status='open'); scorers claim it (trust tiers) or an
--                   invite link / QR assigns it. Team nominees (primary / backup) are stored per team.
--   3. Smart Toss   phccl_match_toss: window, caller rule, server-side coin (gen_random_bytes), remote links, auto-toss.
--   4. Settings     per-match rules + scorer permissions (jsonb, validated, capped by a league ceiling).
--   5. Backup       backup_scorer_id, stale-session takeover, request / hand control.
--   6. Event log    phccl_match_events: append-only, idempotent by (match_id, seq) → lossless takeover.
--   7. Repair       phccl_repair_match_setup fixes rows registered with an empty setup (010's backfill created them);
--                   phccl_register_match now refuses a setup without both teams.
--
-- SECURITY MODEL (same as 010): every table is private (RLS on, no grants); every read/write goes through a
-- security-definer function that checks the caller. The only functions an anonymous visitor may run are
-- phccl_submit_registration (006) and the two token functions phccl_toss_by_token / phccl_toss_status_by_token, which are
-- protected by a 192-bit random token whose hash is the only thing stored. Scorer *permission toggles* are enforced by the
-- scorer app and audited; the database enforces WHO may write, not whether a ball edit was allowed.
create extension if not exists pgcrypto;
create schema if not exists phccl_private;
revoke all on schema phccl_private from public, anon, authenticated;

-- ═══ 0. settings: more keys, typed validation ══════════════════════════════════════════════════════════════
create or replace function public.phccl_setting(p_key text) returns jsonb
language sql stable security definer set search_path=public as $$
  select coalesce((select value from public.phccl_settings where key=p_key),
    case p_key
      when 'require_scorer_assignment' then 'true'::jsonb
      when 'scorers_may_self_assign'   then 'true'::jsonb
      when 'lock_completed_matches'    then 'true'::jsonb
      when 'session_ttl_seconds'       then '90'::jsonb
      when 'toss_open_min'             then '30'::jsonb
      when 'toss_grace_min'            then '0'::jsonb
      when 'toss_caller'               then '"visitor"'::jsonb
      when 'toss_elect_min'            then '10'::jsonb
      when 'auto_toss_policy'          then '"virtual_flip"'::jsonb
      when 'default_scorer_mode'       then '"home_nominee"'::jsonb
      when 'claim_close_min'           then '60'::jsonb
      when 'release_free_hours'        then '12'::jsonb
      when 'trust_trusted_min'         then '3'::jsonb
      when 'trust_senior_min'          then '15'::jsonb
      when 'probation_max_open'        then '1'::jsonb
      when 'trusted_max_open'          then '2'::jsonb
      when 'senior_max_open'           then '5'::jsonb
      when 'perm_ceiling'              then '{"editPastBalls":"any","overrideUmpire":"reason","retireHurt":true,"retireOut":true,"outOfOrderBowler":"warn"}'::jsonb
    end)
$$;

create or replace function public.phccl_get_settings() returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_object_agg(k, public.phccl_setting(k)) from unnest(array[
    'require_scorer_assignment','scorers_may_self_assign','lock_completed_matches','session_ttl_seconds',
    'toss_open_min','toss_grace_min','toss_caller','toss_elect_min','auto_toss_policy','default_scorer_mode',
    'claim_close_min','release_free_hours','trust_trusted_min','trust_senior_min','probation_max_open','trusted_max_open',
    'senior_max_open','perm_ceiling']) k
$$;

create or replace function public.phccl_set_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path=public,auth as $$
declare lo int; hi int; n numeric;
begin
  if not public.phccl_is_super_admin() then raise exception 'Super Admins only' using errcode='42501'; end if;
  if p_key in ('require_scorer_assignment','scorers_may_self_assign','lock_completed_matches') then
    if jsonb_typeof(p_value)<>'boolean' then raise exception '% must be on or off',p_key; end if;
  elsif p_key in ('session_ttl_seconds','toss_open_min','toss_grace_min','toss_elect_min','claim_close_min','release_free_hours',
                  'trust_trusted_min','trust_senior_min','probation_max_open','trusted_max_open','senior_max_open') then
    select a,b into lo,hi from (values
      ('session_ttl_seconds',30,600),('toss_open_min',0,1440),('toss_grace_min',0,30),('toss_elect_min',2,30),
      ('claim_close_min',0,1440),('release_free_hours',0,168),('trust_trusted_min',1,100),('trust_senior_min',1,500),
      ('probation_max_open',1,20),('trusted_max_open',1,20),('senior_max_open',1,50)) t(k,a,b) where k=p_key;
    if jsonb_typeof(p_value)<>'number' then raise exception '% must be a number',p_key; end if;
    n:=(p_value#>>'{}')::numeric;
    if n<>trunc(n) or n not between lo and hi then raise exception '% must be a whole number from % to %',p_key,lo,hi; end if;
  elsif p_key='toss_caller' then
    if p_value#>>'{}' not in ('home','visitor','either') then raise exception 'toss_caller must be home, visitor or either'; end if;
  elsif p_key='auto_toss_policy' then
    if p_value#>>'{}' not in ('virtual_flip','home_bats','visitor_bats') then raise exception 'auto_toss_policy must be virtual_flip, home_bats or visitor_bats'; end if;
  elsif p_key='default_scorer_mode' then
    if p_value#>>'{}' not in ('home_nominee','either_nominee','open_queue') then raise exception 'default_scorer_mode must be home_nominee, either_nominee or open_queue'; end if;
  elsif p_key='perm_ceiling' then
    perform phccl_private.check_permissions(p_value,null);
  else raise exception 'Unknown setting %',p_key; end if;
  insert into public.phccl_settings(key,value,updated_by,updated_at) values(p_key,p_value,(select auth.uid()),now())
  on conflict(key) do update set value=excluded.value, updated_by=excluded.updated_by, updated_at=now();
  perform public.phccl_log('setting',p_key,p_value::text);
end $$;

-- ═══ 1. validators for rules and permissions (private) ═════════════════════════════════════════════════════
create or replace function phccl_private.perm_rank(p text) returns int language sql immutable as $$
  select case p when 'off' then 0 when 'over' then 1 when 'any' then 2 when 'reason' then 1 when 'warn' then 1 else 0 end $$;

-- p: permissions object. ceiling: league ceiling object or null (when validating the ceiling itself)
create or replace function phccl_private.check_permissions(p jsonb, ceiling jsonb) returns void
language plpgsql immutable as $$
declare k text; v jsonb;
begin
  if p is null or jsonb_typeof(p)<>'object' then raise exception 'Permissions must be an object'; end if;
  for k,v in select * from jsonb_each(p) loop
    if k='editPastBalls' then
      if v#>>'{}' not in ('off','over','any') then raise exception 'editPastBalls must be off, over or any'; end if;
      if ceiling is not null and phccl_private.perm_rank(v#>>'{}')>phccl_private.perm_rank(ceiling->>'editPastBalls') then
        raise exception 'editPastBalls is above the league ceiling (%)',ceiling->>'editPastBalls'; end if;
    elsif k='overrideUmpire' then
      if v#>>'{}' not in ('off','reason') then raise exception 'overrideUmpire must be off or reason'; end if;
      if ceiling is not null and phccl_private.perm_rank(v#>>'{}')>phccl_private.perm_rank(ceiling->>'overrideUmpire') then
        raise exception 'overrideUmpire is above the league ceiling (%)',ceiling->>'overrideUmpire'; end if;
    elsif k='outOfOrderBowler' then
      if v#>>'{}' not in ('off','warn') then raise exception 'outOfOrderBowler must be off or warn'; end if;
      if ceiling is not null and phccl_private.perm_rank(v#>>'{}')>phccl_private.perm_rank(ceiling->>'outOfOrderBowler') then
        raise exception 'outOfOrderBowler is above the league ceiling'; end if;
    elsif k in ('retireHurt','retireOut') then
      if jsonb_typeof(v)<>'boolean' then raise exception '% must be true or false',k; end if;
      if ceiling is not null and v='true'::jsonb and coalesce(ceiling->>k,'true')='false' then raise exception '% is switched off for the whole league',k; end if;
    else raise exception 'Unknown permission %',k; end if;
  end loop;
end $$;

create or replace function phccl_private.check_rules(r jsonb) returns void
language plpgsql immutable as $$
declare k text; v jsonb; ov int; e jsonb; prev int:=0; so jsonb;
begin
  if r is null or jsonb_typeof(r)<>'object' then raise exception 'Rules must be an object'; end if;
  ov:=coalesce((r->>'overs')::int,10);
  for k,v in select * from jsonb_each(r) loop
    if k='overs' then if jsonb_typeof(v)<>'number' or (v#>>'{}')::numeric<>trunc((v#>>'{}')::numeric) or (v#>>'{}')::int not between 1 and 99 then raise exception 'overs must be 1–99'; end if;
    elsif k='ballsPerOver' then if jsonb_typeof(v)<>'number' or (v#>>'{}')::int not between 1 and 12 then raise exception 'ballsPerOver must be 1–12'; end if;
    elsif k='maxWickets' then if jsonb_typeof(v)<>'number' or (v#>>'{}')::int not between 1 and 14 then raise exception 'maxWickets must be 1–14'; end if;
    elsif k='maxOversPerBowler' then if v<>'null'::jsonb and (jsonb_typeof(v)<>'number' or (v#>>'{}')::int not between 1 and 99) then raise exception 'maxOversPerBowler must be 1–99 or empty'; end if;
    elsif k in ('wideRuns','noBallRuns') then if jsonb_typeof(v)<>'number' or (v#>>'{}')::int not between 1 and 5 then raise exception '% must be 1–5 (a wide or no-ball always costs at least one run)',k; end if;
    elsif k='freeHit' then if jsonb_typeof(v)<>'boolean' then raise exception 'freeHit must be true or false'; end if;
    elsif k='powerplay' then
      if jsonb_typeof(v)<>'array' or jsonb_array_length(v)>4 then raise exception 'powerplay is a list of at most 4 phases'; end if;
      for e in select * from jsonb_array_elements(v) loop
        if jsonb_typeof(e)<>'object' or (e->>'from') !~ '^\d{1,2}$' or (e->>'to') !~ '^\d{1,2}$' then raise exception 'each powerplay phase needs whole-number from and to overs'; end if;
        if (e->>'from')::int<1 or (e->>'to')::int<(e->>'from')::int or (e->>'to')::int>ov then raise exception 'powerplay phases must sit inside the innings (1–%)',ov; end if;
        if (e->>'from')::int<=prev then raise exception 'powerplay phases must not overlap'; end if;
        prev:=(e->>'to')::int;
        if length(coalesce(e->>'label',''))>24 then raise exception 'powerplay label is too long'; end if;
      end loop;
    elsif k='superOver' then
      so:=v;
      if jsonb_typeof(so)<>'object' then raise exception 'superOver must be an object'; end if;
      if jsonb_typeof(so->'enabled')<>'boolean' then raise exception 'superOver.enabled must be true or false'; end if;
      if so?'overs' and ((so->>'overs')::int not between 1 and 5) then raise exception 'superOver.overs must be 1–5'; end if;
      if so?'maxWickets' and ((so->>'maxWickets')::int not between 1 and 10) then raise exception 'superOver.maxWickets must be 1–10'; end if;
      if so?'tie' and (so->>'tie') not in ('boundaries','repeat','share') then raise exception 'superOver.tie must be boundaries, repeat or share'; end if;
    else raise exception 'Unknown rule %',k; end if;
  end loop;
end $$;

-- is p_setup a usable setup (both teams present, with a name)?
create or replace function phccl_private.setup_ok(p_setup jsonb) returns boolean language sql immutable as $$
  select p_setup is not null and jsonb_typeof(p_setup)='object'
     and jsonb_typeof(p_setup->'battingFirst')='object' and jsonb_typeof(p_setup->'bowlingFirst')='object'
     and length(trim(coalesce(p_setup#>>'{battingFirst,name}','')))>0 and length(trim(coalesce(p_setup#>>'{bowlingFirst,name}','')))>0
$$;

-- ═══ 2. tournaments + staff ════════════════════════════════════════════════════════════════════════════════
create table if not exists public.phccl_tournaments(
  id text primary key check (length(id) between 1 and 64),
  name text not null default '' check (length(name)<=80),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now());
alter table public.phccl_tournaments enable row level security;
revoke all on public.phccl_tournaments from anon, authenticated;

create table if not exists public.phccl_tournament_staff(
  user_id uuid not null references auth.users(id) on delete cascade,
  tournament_id text not null references public.phccl_tournaments(id) on delete cascade,
  role text not null check (role in ('tournament_admin','match_coordinator')),
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key(user_id,tournament_id));
alter table public.phccl_tournament_staff enable row level security;
revoke all on public.phccl_tournament_staff from anon, authenticated;

-- ═══ 3. match assignments: new columns ═════════════════════════════════════════════════════════════════════
alter table public.phccl_match_assignments
  add column if not exists tournament_id text references public.phccl_tournaments(id) on delete set null,
  add column if not exists scheduled_at timestamptz,
  add column if not exists backup_scorer_id uuid references auth.users(id) on delete set null,
  add column if not exists claim_status text not null default 'assigned',
  add column if not exists claim_requested_by uuid references auth.users(id) on delete set null,
  add column if not exists control_request_by uuid references auth.users(id) on delete set null,
  add column if not exists control_request_at timestamptz,
  add column if not exists rules jsonb not null default '{}'::jsonb,
  add column if not exists permissions jsonb not null default '{}'::jsonb;
do $$ begin
  if not exists(select 1 from pg_constraint where conrelid='public.phccl_match_assignments'::regclass and conname='phccl_assign_claim_status') then
    alter table public.phccl_match_assignments add constraint phccl_assign_claim_status check (claim_status in ('assigned','open','requested'));
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.phccl_match_assignments'::regclass and conname='phccl_assign_cfg_size') then
    alter table public.phccl_match_assignments add constraint phccl_assign_cfg_size check (octet_length(rules::text)<4000 and octet_length(permissions::text)<2000);
  end if;
end $$;
create index if not exists phccl_assign_open on public.phccl_match_assignments(scheduled_at) where claim_status in ('open','requested') and status='scheduled';
create index if not exists phccl_assign_backup on public.phccl_match_assignments(backup_scorer_id) where status in ('scheduled','live');

-- caller's rank in a tournament: 3 super/global admin · 2 tournament admin · 1 coordinator · 0 none
create or replace function phccl_private.t_rank(p_tournament text) returns int
language sql stable security definer set search_path=public as $$
  select case when public.phccl_is_admin() then 3
              else coalesce((select case role when 'tournament_admin' then 2 else 1 end from public.phccl_tournament_staff
                              where user_id=(select auth.uid()) and tournament_id=p_tournament),0) end
$$;

-- may the caller coordinate this match? (global admin, tournament staff, the match creator, or Team Admin of a playing team)
create or replace function phccl_private.can_manage(a public.phccl_match_assignments) returns boolean
language sql stable security definer set search_path=public as $$
  select coalesce(public.phccl_is_admin() or coalesce(($1).created_by=(select auth.uid()),false) or public.phccl_ta_of_match(($1).setup)
      or (($1).tournament_id is not null and phccl_private.t_rank(($1).tournament_id)>=1),false)
$$;
-- stricter: staff only (no creator / Team Admin) — for approvals and role changes
create or replace function phccl_private.is_coordinator(a public.phccl_match_assignments) returns boolean
language sql stable security definer set search_path=public as $$
  select public.phccl_is_admin() or (($1).tournament_id is not null and phccl_private.t_rank(($1).tournament_id)>=1)
$$;

create or replace function public.phccl_set_tournament_staff(p_tournament_id text, p_tournament_name text, p_email text, p_role text default null) returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); tid uuid; tconf timestamptz; em text:=lower(trim(coalesce(p_email,''))); rk int;
begin
  if uid is null then raise exception 'Sign in first' using errcode='42501'; end if;
  if coalesce(p_tournament_id,'')='' then raise exception 'Tournament id required'; end if;
  insert into public.phccl_tournaments(id,name,created_by) values(left(p_tournament_id,64),left(coalesce(p_tournament_name,''),80),uid)
  on conflict(id) do update set name=case when public.phccl_tournaments.name='' then excluded.name else public.phccl_tournaments.name end;
  rk:=phccl_private.t_rank(p_tournament_id);
  if p_role is not null and p_role not in ('tournament_admin','match_coordinator') then raise exception 'Unknown tournament role'; end if;
  -- Tournament Admins may appoint coordinators; only global Admins appoint Tournament Admins
  if rk<2 or (p_role='tournament_admin' and rk<3) then raise exception 'Not allowed to grant that role in this tournament' using errcode='42501'; end if;
  select id,email_confirmed_at into tid,tconf from auth.users where lower(email)=em;
  if tid is null then raise exception 'No account with that e-mail'; end if;
  if p_role is null then
    delete from public.phccl_tournament_staff where user_id=tid and tournament_id=p_tournament_id;
    perform public.phccl_log('tournament_staff_remove',em,p_tournament_id);
    return;
  end if;
  if tconf is null then raise exception 'That account has not confirmed its e-mail yet'; end if;
  if not exists(select 1 from public.phccl_roles where user_id=tid and role in ('scorer','team_admin','admin','super_admin')) then
    raise exception 'That account is not a Scorer — grant it the Scorer role first'; end if;
  insert into public.phccl_tournament_staff(user_id,tournament_id,role,granted_by) values(tid,p_tournament_id,p_role,uid)
  on conflict(user_id,tournament_id) do update set role=excluded.role, granted_by=excluded.granted_by;
  perform public.phccl_log('tournament_staff',em,p_tournament_id||' → '||p_role);
end $$;

create or replace function public.phccl_my_tournament_roles() returns table(tournament_id text, tournament_name text, role text)
language sql stable security definer set search_path=public as $$
  select s.tournament_id,t.name,s.role from public.phccl_tournament_staff s join public.phccl_tournaments t on t.id=s.tournament_id
   where s.user_id=(select auth.uid())
$$;

-- ═══ 4. registering a match (replaces 010's; refuses an empty setup, allows an open match) ═════════════════
drop function if exists public.phccl_register_match(uuid,text,jsonb,text,text,text,int);
create or replace function public.phccl_register_match(p_match_id uuid, p_scorer_email text, p_setup jsonb default '{}'::jsonb,
  p_title text default '', p_team_a text default '', p_team_b text default '', p_overs int default null,
  p_scheduled_at timestamptz default null, p_tournament_id text default '', p_tournament_name text default '', p_open boolean default false) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); em text:=lower(trim(coalesce(p_scorer_email,''))); tid uuid; tconf timestamptz;
  adm boolean:=public.phccl_is_admin(); ta boolean; selfok boolean:=public.phccl_setting('scorers_may_self_assign')='true'::jsonb;
  open_m boolean:=coalesce(p_open,false) or em=''; trn text:=nullif(left(coalesce(p_tournament_id,''),64),''); coord boolean:=false;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  if p_match_id='00000000-0000-0000-0000-000000000002'::uuid then raise exception 'Reserved id' using errcode='42501'; end if;
  if p_setup is null or jsonb_typeof(p_setup)<>'object' then p_setup:='{}'::jsonb; end if;
  if octet_length(p_setup::text)>=100000 then raise exception 'Match setup is too large'; end if;
  if not phccl_private.setup_ok(p_setup) then raise exception 'This match has no team details — both teams are required to register it'; end if;
  if p_overs is not null and p_overs not between 1 and 99 then raise exception 'Overs must be 1–99'; end if;
  if trn is not null then
    insert into public.phccl_tournaments(id,name,created_by) values(trn,left(coalesce(p_tournament_name,''),80),uid)
    on conflict(id) do update set name=case when public.phccl_tournaments.name='' then excluded.name else public.phccl_tournaments.name end;
    coord:=phccl_private.t_rank(trn)>=1;
  end if;
  ta:=public.phccl_ta_of_match(p_setup);
  if open_m then
    tid:=null;
  else
    select id,email_confirmed_at into tid,tconf from auth.users where lower(email)=em;
    if tid is null then raise exception 'No account with that e-mail'; end if;
    if tconf is null then raise exception 'That account has not confirmed its e-mail yet'; end if;
    if not exists(select 1 from public.phccl_roles where user_id=tid and role in ('scorer','team_admin','admin','super_admin')) then
      raise exception 'That account is not a Scorer — grant it the Scorer role first'; end if;
    if tid=uid then
      if not (adm or ta or coord or selfok) then raise exception 'Self-assignment is switched off — ask an Admin or the Team Admin to assign you' using errcode='42501'; end if;
    elsif not (adm or ta or coord) then
      raise exception 'Only an Admin, a Match Coordinator or the Team Admin of a playing team can assign another scorer' using errcode='42501';
    end if;
  end if;
  insert into public.phccl_match_assignments(match_id,created_by,scorer_id,title,team_a,team_b,overs,setup,scheduled_at,tournament_id,claim_status)
  values(p_match_id,uid,tid,left(coalesce(p_title,''),120),left(coalesce(p_team_a,''),60),left(coalesce(p_team_b,''),60),p_overs,p_setup,p_scheduled_at,trn,
         case when open_m then 'open' else 'assigned' end)
  on conflict(match_id) do nothing;
  if not found then raise exception 'This match is already registered — use Change scorer instead'; end if;
  perform public.phccl_log(case when open_m then 'match_open' else 'match_assign' end,case when open_m then '' else em end,
    p_match_id::text||' '||left(coalesce(p_team_a,''),40)||' v '||left(coalesce(p_team_b,''),40));
  return jsonb_build_object('match_id',p_match_id,'scorer',case when open_m then null else em end,'open',open_m);
end $$;

create or replace function public.phccl_repair_match_setup(p_match_id uuid, p_setup jsonb) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype; uid uuid:=(select auth.uid());
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not (phccl_private.can_manage(a) or coalesce(a.scorer_id=uid,false)) then raise exception 'Only the creator, the scorer, a Coordinator or an Admin can repair a match' using errcode='42501'; end if;
  if a.status in ('completed','cancelled') then raise exception 'This match is %',a.status; end if;
  if p_setup is null or jsonb_typeof(p_setup)<>'object' or octet_length(p_setup::text)>=100000 then raise exception 'Invalid setup'; end if;
  if not phccl_private.setup_ok(p_setup) then raise exception 'The setup still has no team details'; end if;
  update public.phccl_match_assignments set setup=p_setup, updated_at=now() where match_id=p_match_id;
  perform public.phccl_log('match_repair',p_match_id::text,'setup rebuilt');
  return jsonb_build_object('match_id',p_match_id,'repaired',true);
end $$;

-- ═══ 5. team nominees (primary / backup scorer per team) ═══════════════════════════════════════════════════
create table if not exists public.phccl_team_nominees(
  team_id text not null check (length(team_id) between 1 and 64),
  slot text not null check (slot in ('primary','backup')),
  user_id uuid not null references auth.users(id) on delete cascade,
  set_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key(team_id,slot));
alter table public.phccl_team_nominees enable row level security;
revoke all on public.phccl_team_nominees from anon, authenticated;

create or replace function public.phccl_nominate_scorer(p_team_id text, p_email text, p_slot text default 'primary') returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); em text:=lower(trim(coalesce(p_email,''))); tid uuid; tconf timestamptz;
begin
  if uid is null then raise exception 'Sign in first' using errcode='42501'; end if;
  if p_slot not in ('primary','backup') then raise exception 'Slot must be primary or backup'; end if;
  if coalesce(p_team_id,'')='' then raise exception 'Team required'; end if;
  if not (public.phccl_is_admin() or public.phccl_owns_team(p_team_id)) then
    raise exception 'Only an Admin or the Team Admin of that team can nominate its scorer' using errcode='42501'; end if;
  if em='' then
    delete from public.phccl_team_nominees where team_id=p_team_id and slot=p_slot;
    perform public.phccl_log('team_nominee_clear',p_team_id,p_slot); return;
  end if;
  select id,email_confirmed_at into tid,tconf from auth.users where lower(email)=em;
  if tid is null then raise exception 'No account with that e-mail'; end if;
  if tconf is null then raise exception 'That account has not confirmed its e-mail yet'; end if;
  if not exists(select 1 from public.phccl_roles where user_id=tid and role in ('scorer','team_admin','admin','super_admin')) then
    raise exception 'That account is not a Scorer — grant it the Scorer role first'; end if;
  if exists(select 1 from public.phccl_team_nominees where team_id=p_team_id and user_id=tid and slot<>p_slot) then
    raise exception 'The same person cannot be both primary and backup'; end if;
  insert into public.phccl_team_nominees(team_id,slot,user_id,set_by) values(p_team_id,p_slot,tid,uid)
  on conflict(team_id,slot) do update set user_id=excluded.user_id,set_by=excluded.set_by,created_at=now();
  insert into public.phccl_team_scorers(user_id,team_id,team_role) values(tid,p_team_id,'scorer') on conflict do nothing;
  perform public.phccl_log('team_nominee',em,p_team_id||' '||p_slot);
end $$;

create or replace function public.phccl_team_nominees_get(p_team_ids text[]) returns table(team_id text, slot text, email text)
language sql stable security definer set search_path=public,auth as $$
  select n.team_id,n.slot,u.email::text from public.phccl_team_nominees n join auth.users u on u.id=n.user_id
   where public.phccl_is_scorer() and n.team_id=any(coalesce(p_team_ids,'{}'::text[]))
$$;

-- ═══ 6. trust tiers + claim queue ══════════════════════════════════════════════════════════════════════════
create table if not exists public.phccl_scorer_stats(
  user_id uuid primary key references auth.users(id) on delete cascade,
  completed int not null default 0,
  abandoned int not null default 0,
  late_releases int not null default 0,
  senior_granted boolean not null default false,
  updated_at timestamptz not null default now());
alter table public.phccl_scorer_stats enable row level security;
revoke all on public.phccl_scorer_stats from anon, authenticated;

create or replace function phccl_private.bump(p_user uuid, p_col text) returns void
language plpgsql security definer set search_path=public as $$
begin
  if p_user is null then return; end if;
  insert into public.phccl_scorer_stats(user_id) values(p_user) on conflict do nothing;
  if p_col='completed' then update public.phccl_scorer_stats set completed=completed+1,updated_at=now() where user_id=p_user;
  elsif p_col='abandoned' then update public.phccl_scorer_stats set abandoned=abandoned+1,updated_at=now() where user_id=p_user;
  elsif p_col='late' then update public.phccl_scorer_stats set late_releases=late_releases+1,updated_at=now() where user_id=p_user;
  end if;
end $$;

create or replace function phccl_private.tier(p_user uuid) returns text
language sql stable security definer set search_path=public as $$
  select case
    when s.user_id is null then 'probation'
    when s.senior_granted and s.completed>=(public.phccl_setting('trust_senior_min'))::text::int and s.abandoned=0 then 'senior'
    when s.completed>=(public.phccl_setting('trust_trusted_min'))::text::int and s.abandoned=0 then 'trusted'
    else 'probation' end
  from (select 1) x left join public.phccl_scorer_stats s on s.user_id=p_user
$$;

create or replace function phccl_private.open_count(p_user uuid) returns int
language sql stable security definer set search_path=public as $$
  select count(*)::int from public.phccl_match_assignments
   where status='scheduled' and (scorer_id=p_user or claim_requested_by=p_user) $$;

create or replace function public.phccl_my_trust() returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object('tier',phccl_private.tier(u),'completed',coalesce(s.completed,0),'abandoned',coalesce(s.abandoned,0),
    'late_releases',coalesce(s.late_releases,0),'open',phccl_private.open_count(u))
  from (select (select auth.uid()) u) x left join public.phccl_scorer_stats s on s.user_id=x.u
$$;

create or replace function public.phccl_set_scorer_tier(p_email text, p_senior boolean) returns void
language plpgsql security definer set search_path=public,auth as $$
declare tid uuid; em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  select id into tid from auth.users where lower(email)=em;
  if tid is null then raise exception 'No account with that e-mail'; end if;
  insert into public.phccl_scorer_stats(user_id,senior_granted) values(tid,coalesce(p_senior,false))
  on conflict(user_id) do update set senior_granted=excluded.senior_granted,updated_at=now();
  perform public.phccl_log('scorer_tier',em,case when p_senior then 'senior granted' else 'senior removed' end);
end $$;

-- scorers see open matches; instant_ok tells the app which button to show
create or replace function public.phccl_list_open_matches(p_limit int default 60) returns table(
  match_id uuid, title text, team_a text, team_b text, overs int, scheduled_at timestamptz, tournament_id text, setup jsonb,
  claim_status text, requested_by_me boolean, claim_closes_at timestamptz, tier text, instant_ok boolean, blocked text)
language plpgsql stable security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); tr text; cap int; mine int; close_min int:=(public.phccl_setting('claim_close_min'))::text::int;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  tr:=phccl_private.tier(uid); mine:=phccl_private.open_count(uid);
  cap:=case tr when 'senior' then (public.phccl_setting('senior_max_open'))::text::int
               when 'trusted' then (public.phccl_setting('trusted_max_open'))::text::int
               else (public.phccl_setting('probation_max_open'))::text::int end;
  return query
   select a.match_id,a.title,a.team_a,a.team_b,a.overs,a.scheduled_at,a.tournament_id,a.setup,a.claim_status,(a.claim_requested_by=uid),
          case when a.scheduled_at is null then null else a.scheduled_at-make_interval(mins=>close_min) end,
          tr,
          (tr<>'probation' and mine<cap and not (coalesce(a.setup->>'stage','') in ('knockout','semi','final') and tr<>'senior')),
          case when a.claim_status='requested' and a.claim_requested_by<>uid then 'Another scorer has asked for this match'
               when a.scheduled_at is not null and a.scheduled_at-make_interval(mins=>close_min)<now() and not phccl_private.is_coordinator(a) then 'Claiming has closed for this match'
               when mine>=cap then 'You already hold '||mine||' upcoming match(es)'
               when exists(select 1 from public.phccl_player_links l where l.user_id=uid and l.team_id=any(array(select jsonb_array_elements_text(case when jsonb_typeof(a.setup->'teamIds')='array' then a.setup->'teamIds' else '[]'::jsonb end)))) then 'You play for one of these teams'
               else null end
     from public.phccl_match_assignments a
    where a.status='scheduled' and a.claim_status in ('open','requested') and a.scorer_id is null
    order by a.scheduled_at nulls last, a.created_at
    limit least(greatest(coalesce(p_limit,60),1),200);
end $$;

create or replace function public.phccl_claim_match(p_match_id uuid) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; tr text; cap int; close_min int:=(public.phccl_setting('claim_close_min'))::text::int;
  instant boolean; clash boolean; em text;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.status<>'scheduled' then raise exception 'This match is %, it can no longer be claimed',a.status; end if;
  if a.scorer_id is not null or a.claim_status='assigned' then raise exception 'This match already has a scorer'; end if;
  if a.claim_status='requested' and a.claim_requested_by is distinct from uid then raise exception 'Another scorer has already asked for this match'; end if;
  if a.claim_requested_by=uid then raise exception 'You have already asked for this match'; end if;
  if a.scheduled_at is not null and a.scheduled_at-make_interval(mins=>close_min)<now() and not phccl_private.is_coordinator(a) then
    raise exception 'Claiming closed % minutes before the start — ask a Coordinator',close_min; end if;
  if exists(select 1 from public.phccl_player_links l where l.user_id=uid and l.team_id=any(array(select jsonb_array_elements_text(case when jsonb_typeof(a.setup->'teamIds')='array' then a.setup->'teamIds' else '[]'::jsonb end)))) then
    raise exception 'You play for one of these teams, so you cannot score this match'; end if;
  if a.scheduled_at is not null then
    select exists(select 1 from public.phccl_match_assignments o where o.match_id<>a.match_id and o.status in ('scheduled','live') and o.scorer_id=uid
       and o.scheduled_at is not null and abs(extract(epoch from (o.scheduled_at-a.scheduled_at)))<3*3600) into clash;
    if clash then raise exception 'You already score another match within 3 hours of this one'; end if;
  end if;
  tr:=phccl_private.tier(uid);
  cap:=case tr when 'senior' then (public.phccl_setting('senior_max_open'))::text::int
               when 'trusted' then (public.phccl_setting('trusted_max_open'))::text::int
               else (public.phccl_setting('probation_max_open'))::text::int end;
  if phccl_private.open_count(uid)>=cap then raise exception 'Your % tier allows % upcoming match(es) at a time',tr,cap; end if;
  instant:=tr<>'probation' and not (coalesce(a.setup->>'stage','') in ('knockout','semi','final') and tr<>'senior');
  select lower(email) into em from auth.users where id=uid;
  if instant then
    update public.phccl_match_assignments set scorer_id=uid, claim_status='assigned', claim_requested_by=null, assigned_at=now(), updated_at=now(), session_id=null, session_at=null where match_id=p_match_id;
    perform public.phccl_log('match_claim',em,p_match_id::text||' instant ('||tr||')');
    return jsonb_build_object('match_id',p_match_id,'status','assigned','tier',tr);
  end if;
  update public.phccl_match_assignments set claim_status='requested', claim_requested_by=uid, updated_at=now() where match_id=p_match_id;
  perform public.phccl_log('match_claim_request',em,p_match_id::text||' ('||tr||')');
  return jsonb_build_object('match_id',p_match_id,'status','requested','tier',tr);
end $$;

create or replace function public.phccl_list_claim_requests() returns table(
  match_id uuid, title text, scheduled_at timestamptz, requester_email text, tier text, completed int)
language sql stable security definer set search_path=public,auth as $$
  select a.match_id,a.title,a.scheduled_at,u.email::text,phccl_private.tier(a.claim_requested_by),coalesce(s.completed,0)
    from public.phccl_match_assignments a join auth.users u on u.id=a.claim_requested_by
    left join public.phccl_scorer_stats s on s.user_id=a.claim_requested_by
   where a.claim_status='requested' and a.status='scheduled' and phccl_private.is_coordinator(a)
   order by a.scheduled_at nulls last
$$;

create or replace function public.phccl_approve_claim(p_match_id uuid, p_approve boolean, p_reason text default '') returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype; em text;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.is_coordinator(a) then raise exception 'Only an Admin or a Match Coordinator can approve a claim' using errcode='42501'; end if;
  if a.claim_status<>'requested' or a.claim_requested_by is null then raise exception 'There is no pending claim on this match'; end if;
  select lower(email) into em from auth.users where id=a.claim_requested_by;
  if coalesce(p_approve,false) then
    if not exists(select 1 from public.phccl_roles where user_id=a.claim_requested_by and role in ('scorer','team_admin','admin','super_admin')) then
      raise exception 'That account no longer has the Scorer role'; end if;
    update public.phccl_match_assignments set scorer_id=a.claim_requested_by, claim_status='assigned', claim_requested_by=null, assigned_at=now(), updated_at=now(), session_id=null, session_at=null where match_id=p_match_id;
    perform public.phccl_log('match_claim_approve',em,p_match_id::text);
    return jsonb_build_object('match_id',p_match_id,'status','assigned','scorer',em);
  end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason for declining'; end if;
  update public.phccl_match_assignments set claim_status='open', claim_requested_by=null, updated_at=now() where match_id=p_match_id;
  perform public.phccl_log('match_claim_decline',em,p_match_id::text||' — '||left(trim(p_reason),150));
  return jsonb_build_object('match_id',p_match_id,'status','open');
end $$;

create or replace function public.phccl_release_match(p_match_id uuid, p_reason text default '') returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; late boolean:=false; free_h int:=(public.phccl_setting('release_free_hours'))::text::int;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.scorer_id is distinct from uid then raise exception 'You are not the assigned scorer for this match' using errcode='42501'; end if;
  if a.status<>'scheduled' then raise exception 'A match that has started cannot be released — hand it over instead'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason'; end if;
  late:=a.scheduled_at is not null and a.scheduled_at-make_interval(hours=>free_h)<now();
  update public.phccl_match_assignments set scorer_id=null, claim_status='open', claim_requested_by=null, session_id=null, session_at=null, updated_at=now() where match_id=p_match_id;
  if late then perform phccl_private.bump(uid,'late'); end if;
  perform public.phccl_log('match_release',p_match_id::text,case when late then 'LATE — ' else '' end||left(trim(p_reason),150));
  return jsonb_build_object('match_id',p_match_id,'late',late);
end $$;

-- ═══ 7. invite links / QR ══════════════════════════════════════════════════════════════════════════════════
create table if not exists public.phccl_scorer_invites(
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.phccl_match_assignments(match_id) on delete cascade,
  token_hash text not null unique,
  slot text not null default 'primary' check (slot in ('primary','backup')),
  created_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null,
  used_by uuid references auth.users(id) on delete set null,
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now());
alter table public.phccl_scorer_invites enable row level security;
revoke all on public.phccl_scorer_invites from anon, authenticated;

create or replace function phccl_private.new_token() returns text language sql volatile as $$
  select encode(gen_random_bytes(24),'hex') $$;
create or replace function phccl_private.hash_token(p text) returns text language sql immutable as $$
  select encode(digest(coalesce(p,''),'sha256'),'hex') $$;

create or replace function public.phccl_create_invite(p_match_id uuid, p_slot text default 'primary', p_hours int default 48) returns jsonb
language plpgsql security definer set search_path=public,auth,extensions as $$
declare a public.phccl_match_assignments%rowtype; tok text; exp timestamptz; h int:=least(greatest(coalesce(p_hours,48),1),168);
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.can_manage(a) then raise exception 'Only an Admin, a Coordinator, the creator or the Team Admin can invite a scorer' using errcode='42501'; end if;
  if a.status in ('completed','cancelled') then raise exception 'This match is %',a.status; end if;
  if p_slot not in ('primary','backup') then raise exception 'Slot must be primary or backup'; end if;
  exp:=now()+make_interval(hours=>h);
  if a.scheduled_at is not null and a.scheduled_at>now() and a.scheduled_at<exp then exp:=a.scheduled_at; end if;
  update public.phccl_scorer_invites set revoked_at=now() where match_id=p_match_id and slot=p_slot and used_at is null and revoked_at is null;
  tok:=phccl_private.new_token();
  insert into public.phccl_scorer_invites(match_id,token_hash,slot,created_by,expires_at) values(p_match_id,phccl_private.hash_token(tok),p_slot,(select auth.uid()),exp);
  perform public.phccl_log('invite_create',p_match_id::text,p_slot);
  return jsonb_build_object('token',tok,'expires_at',exp,'slot',p_slot);
end $$;

create or replace function public.phccl_revoke_invites(p_match_id uuid) returns int
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype; n int;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.can_manage(a) then raise exception 'Not allowed' using errcode='42501'; end if;
  update public.phccl_scorer_invites set revoked_at=now() where match_id=p_match_id and used_at is null and revoked_at is null;
  get diagnostics n=row_count;
  perform public.phccl_log('invite_revoke',p_match_id::text,n||' link(s)');
  return n;
end $$;

create or replace function public.phccl_accept_invite(p_token text) returns jsonb
language plpgsql security definer set search_path=public,auth,extensions as $$
declare uid uuid:=(select auth.uid()); inv public.phccl_scorer_invites%rowtype; a public.phccl_match_assignments%rowtype; em text; old uuid;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Sign in with a Scorer account to accept this invite' using errcode='42501'; end if;
  select * into inv from public.phccl_scorer_invites where token_hash=phccl_private.hash_token(p_token) for update;
  if not found or inv.revoked_at is not null or inv.used_at is not null or inv.expires_at<now() then raise exception 'This invite link is not valid any more'; end if;
  select * into a from public.phccl_match_assignments where match_id=inv.match_id for update;
  if a.status in ('completed','cancelled') then raise exception 'This match is %',a.status; end if;
  select lower(email) into em from auth.users where id=uid;
  if inv.slot='primary' then
    if a.status='live' and a.scorer_id is not null and a.scorer_id<>uid then raise exception 'This match is already being scored — ask a Coordinator to hand it over'; end if;
    old:=a.scorer_id;
    update public.phccl_match_assignments set scorer_id=uid, claim_status='assigned', claim_requested_by=null, assigned_at=now(), updated_at=now(), session_id=null, session_at=null,
           backup_scorer_id=case when backup_scorer_id=uid then null else backup_scorer_id end where match_id=a.match_id;
    update public.phccl_public_scores set owner_id=uid where id=a.match_id;
  else
    if coalesce(a.scorer_id=uid,false) then raise exception 'You are already the primary scorer of this match'; end if;
    update public.phccl_match_assignments set backup_scorer_id=uid, updated_at=now() where match_id=a.match_id;
  end if;
  update public.phccl_scorer_invites set used_by=uid, used_at=now() where id=inv.id;
  perform public.phccl_log('invite_accept',em,a.match_id::text||' as '||inv.slot);
  return jsonb_build_object('match_id',a.match_id,'slot',inv.slot);
end $$;

-- ═══ 8. Smart Toss ═════════════════════════════════════════════════════════════════════════════════════════
-- Sides: 'a' = Team A = the HOME team (setup.battingFirst before the toss), 'b' = Team B = the visitor.
create table if not exists public.phccl_match_toss(
  match_id uuid primary key references public.phccl_match_assignments(match_id) on delete cascade,
  state text not null default 'pending' check (state in ('pending','done_manual','done_remote','auto','voided')),
  policy text not null default 'virtual_flip' check (policy in ('virtual_flip','home_bats','visitor_bats')),
  open_min int not null default 30 check (open_min between 0 and 1440),
  grace_min int not null default 0 check (grace_min between 0 and 30),
  caller text not null default 'visitor' check (caller in ('home','visitor','either')),
  elect_min int not null default 10 check (elect_min between 2 and 30),
  in_person boolean not null default false,
  caller_side text check (caller_side in ('a','b')),
  call text check (call in ('heads','tails')),
  coin text check (coin in ('heads','tails')),
  flipped_at timestamptz,
  winner_side text check (winner_side in ('a','b')),
  elected text check (elected in ('bat','bowl')),
  decided_at timestamptz,
  note text not null default '',
  updated_at timestamptz not null default now());
alter table public.phccl_match_toss enable row level security;
revoke all on public.phccl_match_toss from anon, authenticated;

create table if not exists public.phccl_toss_tokens(
  match_id uuid not null references public.phccl_match_assignments(match_id) on delete cascade,
  side text not null check (side in ('a','b')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key(match_id,side));
alter table public.phccl_toss_tokens enable row level security;
revoke all on public.phccl_toss_tokens from anon, authenticated;

create or replace function phccl_private.toss_json(a public.phccl_match_assignments, t public.phccl_match_toss) returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object('match_id',($1).match_id,'state',($2).state,'policy',($2).policy,'caller',($2).caller,'in_person',($2).in_person,
    'opens_at',case when ($1).scheduled_at is null then null else ($1).scheduled_at-make_interval(mins=>($2).open_min) end,
    'closes_at',case when ($1).scheduled_at is null then null else ($1).scheduled_at+make_interval(mins=>($2).grace_min) end,
    'elect_deadline',case when ($2).flipped_at is not null and ($2).elected is null then ($2).flipped_at+make_interval(mins=>($2).elect_min) end,
    'caller_side',($2).caller_side,'call',($2).call,'coin',($2).coin,'winner_side',($2).winner_side,'elected',($2).elected,'decided_at',($2).decided_at,
    'awaiting_choice',(($2).state='pending' and ($2).winner_side is not null and ($2).elected is null),'note',($2).note,
    'team_a',($1).setup#>>'{battingFirst,name}','team_b',($1).setup#>>'{bowlingFirst,name}','scheduled_at',($1).scheduled_at,'now',now())
$$;

-- default row from league settings (created lazily)
create or replace function phccl_private.ensure_toss(p_match uuid) returns public.phccl_match_toss
language plpgsql security definer set search_path=public as $$
declare t public.phccl_match_toss;
begin
  select * into t from public.phccl_match_toss where match_id=p_match;
  if found then return t; end if;
  insert into public.phccl_match_toss(match_id,policy,open_min,grace_min,caller,elect_min)
  values(p_match,public.phccl_setting('auto_toss_policy')#>>'{}',(public.phccl_setting('toss_open_min'))::text::int,
         (public.phccl_setting('toss_grace_min'))::text::int,public.phccl_setting('toss_caller')#>>'{}',(public.phccl_setting('toss_elect_min'))::text::int)
  on conflict do nothing;
  select * into t from public.phccl_match_toss where match_id=p_match;
  return t;
end $$;

-- applies the auto policy / elect timeout when due. Idempotent. p_force = the first ball has been recorded.
create or replace function phccl_private.resolve_toss(p_match uuid, p_force boolean default false) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare a public.phccl_match_assignments%rowtype; t public.phccl_match_toss; w text; el text; closes timestamptz;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match;
  if not found or a.status in ('cancelled') then return null; end if;
  t:=phccl_private.ensure_toss(p_match);
  if t.state<>'pending' then return phccl_private.toss_json(a,t); end if;
  -- a flipped coin whose winner never chose: default to batting
  if t.winner_side is not null and t.elected is null and (p_force or t.flipped_at+make_interval(mins=>t.elect_min)<now()) then
    update public.phccl_match_toss set elected='bat', state='done_remote', decided_at=now(), updated_at=now(),
           note='Winner did not choose in time — bat first applied' where match_id=p_match;
    perform public.phccl_log('toss_default_elect',p_match::text,'bat');
  elsif t.winner_side is null then
    closes:=case when a.scheduled_at is null then null else a.scheduled_at+make_interval(mins=>t.grace_min) end;
    if p_force or (closes is not null and closes<now()) then
      if t.policy='home_bats' then w:='a'; el:='bat';
      elsif t.policy='visitor_bats' then w:='b'; el:='bat';
      else w:=case when get_byte(gen_random_bytes(1),0)%2=0 then 'a' else 'b' end; el:='bat'; end if;
      update public.phccl_match_toss set state='auto', winner_side=w, elected=el, coin=case when t.policy='virtual_flip' then case when get_byte(gen_random_bytes(1),0)%2=0 then 'heads' else 'tails' end end,
             decided_at=now(), flipped_at=coalesce(flipped_at,now()), updated_at=now(),
             note='No captain tossed before the window closed — '||case t.policy when 'virtual_flip' then 'virtual coin flip' when 'home_bats' then 'home team bats first' else 'visiting team bats first' end where match_id=p_match;
      perform public.phccl_log('toss_auto',p_match::text,t.policy||' → '||w||' '||el);
    end if;
  end if;
  select * into t from public.phccl_match_toss where match_id=p_match;
  return phccl_private.toss_json(a,t);
end $$;

-- may this caller act for a side? returns true for staff / scorer / Team Admin of that side's team
create or replace function phccl_private.may_toss_for(a public.phccl_match_assignments, p_side text) returns boolean
language plpgsql stable security definer set search_path=public as $$
declare tid text:=case p_side when 'a' then a.setup#>>'{battingFirst,id}' else a.setup#>>'{bowlingFirst,id}' end;
        cid text:=case p_side when 'a' then a.setup#>>'{battingFirst,cloudId}' else a.setup#>>'{bowlingFirst,cloudId}' end;
begin
  return coalesce(public.phccl_is_admin() or (phccl_private.can_manage(a) and (phccl_private.is_coordinator(a) or coalesce(a.created_by=(select auth.uid()),false)))
      or coalesce(a.scorer_id=(select auth.uid()),false)
      or (tid is not null and public.phccl_owns_team(tid)) or (cid is not null and cid<>'' and public.phccl_owns_team(cid)),false);
end $$;

create or replace function phccl_private.toss_flip(p_match uuid, p_side text, p_call text) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare a public.phccl_match_assignments%rowtype; t public.phccl_match_toss; v_coin text; w text;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.status in ('cancelled','completed') or a.status='live' then raise exception 'The toss can no longer be made — play has started'; end if;
  perform phccl_private.resolve_toss(p_match,false);
  select * into t from public.phccl_match_toss where match_id=p_match for update;
  if t.state<>'pending' then raise exception 'The toss has already been decided'; end if;
  if t.winner_side is not null then raise exception 'The coin has already been flipped'; end if;
  if p_call not in ('heads','tails') then raise exception 'Call heads or tails'; end if;
  if t.caller='home' and p_side<>'a' then raise exception 'In this league the home captain calls the toss'; end if;
  if t.caller='visitor' and p_side<>'b' then raise exception 'In this league the visiting captain calls the toss'; end if;
  if a.scheduled_at is not null and now()<a.scheduled_at-make_interval(mins=>t.open_min) then raise exception 'The toss window has not opened yet'; end if;
  v_coin:=case when get_byte(gen_random_bytes(1),0)%2=0 then 'heads' else 'tails' end;
  w:=case when v_coin=p_call then p_side else case p_side when 'a' then 'b' else 'a' end end;
  update public.phccl_match_toss set caller_side=p_side, call=p_call, coin=v_coin, flipped_at=now(), winner_side=w, updated_at=now(), note='' where match_id=p_match;
  perform public.phccl_log('toss_flip',p_match::text,p_side||' called '||p_call||' · coin '||v_coin||' · winner '||w);
  select * into t from public.phccl_match_toss where match_id=p_match;
  return phccl_private.toss_json(a,t);
end $$;

create or replace function phccl_private.toss_elect(p_match uuid, p_side text, p_elect text, p_by text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare a public.phccl_match_assignments%rowtype; t public.phccl_match_toss;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match for update;
  if not found then raise exception 'Match is not registered'; end if;
  select * into t from public.phccl_match_toss where match_id=p_match for update;
  if not found or t.state<>'pending' or t.winner_side is null or t.elected is not null then raise exception 'There is no toss choice to make'; end if;
  if t.winner_side<>p_side then raise exception 'Only the toss winner chooses'; end if;
  if p_elect not in ('bat','bowl') then raise exception 'Choose bat or bowl'; end if;
  update public.phccl_match_toss set elected=p_elect, state='done_remote', decided_at=now(), updated_at=now() where match_id=p_match;
  perform public.phccl_log('toss_elect',p_match::text,p_by||' '||p_side||' elected to '||p_elect);
  select * into t from public.phccl_match_toss where match_id=p_match;
  return phccl_private.toss_json(a,t);
end $$;

-- staff: set the window / rules for one match
create or replace function public.phccl_set_toss_rules(p_match_id uuid, p_open_min int default null, p_grace_min int default null,
  p_caller text default null, p_policy text default null, p_elect_min int default null, p_in_person boolean default null) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype; t public.phccl_match_toss;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.can_manage(a) then raise exception 'Only an Admin, a Coordinator, the creator or the Team Admin can set the toss rules' using errcode='42501'; end if;
  t:=phccl_private.ensure_toss(p_match_id);
  if t.state<>'pending' or t.winner_side is not null then raise exception 'The toss has already started — void it first'; end if;
  if p_open_min is not null and p_open_min not between 0 and 1440 then raise exception 'Window opens 0–1440 minutes before the start'; end if;
  if p_grace_min is not null and p_grace_min not between 0 and 30 then raise exception 'Grace is 0–30 minutes'; end if;
  if p_elect_min is not null and p_elect_min not between 2 and 30 then raise exception 'Choice time is 2–30 minutes'; end if;
  if p_caller is not null and p_caller not in ('home','visitor','either') then raise exception 'Caller must be home, visitor or either'; end if;
  if p_policy is not null and p_policy not in ('virtual_flip','home_bats','visitor_bats') then raise exception 'Unknown auto-toss policy'; end if;
  update public.phccl_match_toss set open_min=coalesce(p_open_min,open_min), grace_min=coalesce(p_grace_min,grace_min), caller=coalesce(p_caller,caller),
         policy=coalesce(p_policy,policy), elect_min=coalesce(p_elect_min,elect_min), in_person=coalesce(p_in_person,in_person), updated_at=now() where match_id=p_match_id;
  select * into t from public.phccl_match_toss where match_id=p_match_id;
  return phccl_private.toss_json(a,t);
end $$;

-- anyone who may see the match: its toss (creates the default row; resolves it if due)
create or replace function public.phccl_match_toss_get(p_match_id uuid) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype; uid uuid:=(select auth.uid());
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id;
  if not found then raise exception 'Match is not registered'; end if;
  if not (coalesce(a.scorer_id=uid,false) or coalesce(a.backup_scorer_id=uid,false) or phccl_private.can_manage(a)) then raise exception 'Not your match' using errcode='42501'; end if;
  return phccl_private.resolve_toss(p_match_id,false);
end $$;

-- in-person toss entered by the scorer (or staff): records who won and what they chose
create or replace function public.phccl_record_toss(p_match_id uuid, p_winner_side text, p_elected text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype; uid uuid:=(select auth.uid()); t public.phccl_match_toss;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not (coalesce(a.scorer_id=uid,false) or phccl_private.can_manage(a)) then raise exception 'Only the scorer or a Coordinator can record the toss' using errcode='42501'; end if;
  if p_winner_side not in ('a','b') or p_elected not in ('bat','bowl') then raise exception 'Give the winner (a or b) and bat or bowl'; end if;
  if a.status in ('completed','cancelled') then raise exception 'This match is %',a.status; end if;
  t:=phccl_private.ensure_toss(p_match_id);
  if t.state<>'pending' then raise exception 'The toss has already been decided — ask a Coordinator to void it'; end if;
  update public.phccl_match_toss set state='done_manual', in_person=true, winner_side=p_winner_side, elected=p_elected, decided_at=now(), updated_at=now(), note='' where match_id=p_match_id;
  perform public.phccl_log('toss_manual',p_match_id::text,p_winner_side||' elected to '||p_elected);
  select * into t from public.phccl_match_toss where match_id=p_match_id;
  return phccl_private.toss_json(a,t);
end $$;

create or replace function public.phccl_do_toss(p_match_id uuid, p_side text, p_call text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype;
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id;
  if not found then raise exception 'Match is not registered'; end if;
  if p_side not in ('a','b') then raise exception 'Side must be a or b'; end if;
  if not phccl_private.may_toss_for(a,p_side) then raise exception 'Only that team''s captain account, the scorer or a Coordinator can toss' using errcode='42501'; end if;
  return phccl_private.toss_flip(p_match_id,p_side,p_call);
end $$;

create or replace function public.phccl_toss_choose(p_match_id uuid, p_side text, p_elect text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype;
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.may_toss_for(a,p_side) then raise exception 'Only the winning captain, the scorer or a Coordinator can choose' using errcode='42501'; end if;
  return phccl_private.toss_elect(p_match_id,p_side,p_elect,'account');
end $$;

create or replace function public.phccl_void_toss(p_match_id uuid, p_redo boolean, p_reason text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype; t public.phccl_match_toss;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.is_coordinator(a) then raise exception 'Only an Admin or a Match Coordinator can void a toss' using errcode='42501'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason (it is written to the audit log)'; end if;
  if a.status in ('live','completed') and not public.phccl_is_admin() then raise exception 'Play has started — only an Admin can void the toss' using errcode='42501'; end if;
  t:=phccl_private.ensure_toss(p_match_id);
  if coalesce(p_redo,true) then
    update public.phccl_match_toss set state='pending', caller_side=null, call=null, coin=null, flipped_at=null, winner_side=null, elected=null, decided_at=null, note='Toss voided: '||left(trim(p_reason),120), updated_at=now() where match_id=p_match_id;
    delete from public.phccl_toss_tokens where match_id=p_match_id;
  else
    update public.phccl_match_toss set state='voided', note='Toss voided: '||left(trim(p_reason),120), updated_at=now() where match_id=p_match_id;
  end if;
  perform public.phccl_log('toss_void',p_match_id::text,left(trim(p_reason),150));
  select * into t from public.phccl_match_toss where match_id=p_match_id;
  return phccl_private.toss_json(a,t);
end $$;

create or replace function public.phccl_toss_link(p_match_id uuid, p_side text) returns jsonb
language plpgsql security definer set search_path=public,auth,extensions as $$
declare a public.phccl_match_assignments%rowtype; tok text; exp timestamptz; t public.phccl_match_toss;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.can_manage(a) then raise exception 'Only an Admin, a Coordinator, the creator or the Team Admin can create toss links' using errcode='42501'; end if;
  if p_side not in ('a','b') then raise exception 'Side must be a or b'; end if;
  if a.status in ('live','completed','cancelled') then raise exception 'The toss link can no longer be used — match is %',a.status; end if;
  t:=phccl_private.ensure_toss(p_match_id);
  exp:=coalesce(a.scheduled_at+make_interval(mins=>t.grace_min+30),now()+interval '7 days');
  if exp<now() then exp:=now()+interval '1 day'; end if;
  tok:=phccl_private.new_token();
  insert into public.phccl_toss_tokens(match_id,side,token_hash,expires_at,created_by) values(p_match_id,p_side,phccl_private.hash_token(tok),exp,(select auth.uid()))
  on conflict(match_id,side) do update set token_hash=excluded.token_hash, expires_at=excluded.expires_at, created_by=excluded.created_by, created_at=now();
  perform public.phccl_log('toss_link',p_match_id::text,p_side);
  return jsonb_build_object('token',tok,'side',p_side,'expires_at',exp);
end $$;

-- ─ anonymous door: a captain with a link. status | flip(call) | choose(elect). Generic error on any bad token.
create or replace function public.phccl_toss_status_by_token(p_token text) returns jsonb
language plpgsql security definer set search_path=public,auth,extensions as $$
declare k public.phccl_toss_tokens%rowtype; a public.phccl_match_assignments%rowtype; t public.phccl_match_toss; j jsonb;
begin
  select * into k from public.phccl_toss_tokens where token_hash=phccl_private.hash_token(p_token);
  if not found or k.expires_at<now() then raise exception 'This toss link is not valid any more'; end if;
  select * into a from public.phccl_match_assignments where match_id=k.match_id;
  j:=phccl_private.resolve_toss(k.match_id,false);
  select * into t from public.phccl_match_toss where match_id=k.match_id;
  return j||jsonb_build_object('my_side',k.side,
    'may_flip',(t.state='pending' and t.winner_side is null and (t.caller='either' or (t.caller='home' and k.side='a') or (t.caller='visitor' and k.side='b'))
                and (a.scheduled_at is null or now()>=a.scheduled_at-make_interval(mins=>t.open_min)) and a.status='scheduled'),
    'may_choose',(t.state='pending' and t.winner_side=k.side and t.elected is null));
end $$;

create or replace function public.phccl_toss_by_token(p_token text, p_action text, p_value text default null) returns jsonb
language plpgsql security definer set search_path=public,auth,extensions as $$
declare k public.phccl_toss_tokens%rowtype;
begin
  select * into k from public.phccl_toss_tokens where token_hash=phccl_private.hash_token(p_token);
  if not found or k.expires_at<now() then raise exception 'This toss link is not valid any more'; end if;
  if p_action='flip' then perform phccl_private.toss_flip(k.match_id,k.side,p_value);
  elsif p_action='choose' then perform phccl_private.toss_elect(k.match_id,k.side,p_value,'link');
  else raise exception 'Unknown action'; end if;
  return public.phccl_toss_status_by_token(p_token);
end $$;

-- run by pg_cron (if installed) or by anyone's app opening a match
create or replace function phccl_private.resolve_due_tosses() returns int
language plpgsql security definer set search_path=public,extensions as $$
declare r record; n int:=0;
begin
  for r in select a.match_id from public.phccl_match_assignments a where a.status='scheduled'
            and (select count(*) from public.phccl_match_toss t where t.match_id=a.match_id and t.state='pending')>0 loop
    perform phccl_private.resolve_toss(r.match_id,false); n:=n+1;
  end loop;
  return n;
end $$;
create or replace function public.phccl_resolve_due_tosses() returns int
language plpgsql security definer set search_path=public as $$
begin
  if not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  return phccl_private.resolve_due_tosses();
end $$;
do $$ begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname='phccl-resolve-tosses';
    perform cron.schedule('phccl-resolve-tosses','* * * * *','select phccl_private.resolve_due_tosses()');
  end if;
exception when others then raise notice 'pg_cron not configured: %',sqlerrm;
end $$;

-- ═══ 9. per-match rules + scorer permissions ═══════════════════════════════════════════════════════════════
create or replace function public.phccl_set_match_config(p_match_id uuid, p_rules jsonb default null, p_permissions jsonb default null) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype; ceiling jsonb:=public.phccl_setting('perm_ceiling');
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.can_manage(a) then raise exception 'Only an Admin, a Coordinator, the creator or the Team Admin can change match settings' using errcode='42501'; end if;
  if a.status in ('completed','cancelled') then raise exception 'This match is %',a.status; end if;
  if p_rules is not null then
    if a.status='live' and not public.phccl_is_admin() then raise exception 'Rules are locked once the first ball is bowled' using errcode='42501'; end if;
    perform phccl_private.check_rules(p_rules);
  end if;
  if p_permissions is not null then perform phccl_private.check_permissions(p_permissions,ceiling); end if;
  update public.phccl_match_assignments set rules=coalesce(p_rules,rules), permissions=coalesce(p_permissions,permissions), updated_at=now() where match_id=p_match_id;
  perform public.phccl_log('match_config',p_match_id::text,left(coalesce(p_rules::text,'')||' '||coalesce(p_permissions::text,''),200));
  return jsonb_build_object('match_id',p_match_id,'rules',coalesce(p_rules,a.rules),'permissions',coalesce(p_permissions,a.permissions));
end $$;

-- ═══ 10. backup scorer ═════════════════════════════════════════════════════════════════════════════════════
create or replace function public.phccl_set_backup_scorer(p_match_id uuid, p_email text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; em text:=lower(trim(coalesce(p_email,''))); tid uuid; tconf timestamptz;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not (phccl_private.can_manage(a) or coalesce(a.scorer_id=uid,false)) then raise exception 'Only an Admin, a Coordinator, the creator, the Team Admin or the scorer can set the backup' using errcode='42501'; end if;
  if a.status in ('completed','cancelled') then raise exception 'This match is %',a.status; end if;
  if em='' then
    update public.phccl_match_assignments set backup_scorer_id=null, updated_at=now() where match_id=p_match_id;
    perform public.phccl_log('backup_clear',p_match_id::text,''); return jsonb_build_object('match_id',p_match_id,'backup',null);
  end if;
  select id,email_confirmed_at into tid,tconf from auth.users where lower(email)=em;
  if tid is null then raise exception 'No account with that e-mail'; end if;
  if tconf is null then raise exception 'That account has not confirmed its e-mail yet'; end if;
  if not exists(select 1 from public.phccl_roles where user_id=tid and role in ('scorer','team_admin','admin','super_admin')) then raise exception 'That account is not a Scorer — grant it the Scorer role first'; end if;
  if tid=a.scorer_id then raise exception 'The backup must be a different person from the scorer'; end if;
  update public.phccl_match_assignments set backup_scorer_id=tid, updated_at=now() where match_id=p_match_id;
  perform public.phccl_log('backup_set',em,p_match_id::text);
  return jsonb_build_object('match_id',p_match_id,'backup',em);
end $$;

-- the backup asks for control; the scorer may hand it over, or it succeeds after the lock timeout
create or replace function public.phccl_request_control(p_match_id uuid) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.backup_scorer_id is distinct from uid then raise exception 'You are not the backup scorer for this match' using errcode='42501'; end if;
  if a.status not in ('scheduled','live') then raise exception 'This match is %',a.status; end if;
  update public.phccl_match_assignments set control_request_by=uid, control_request_at=now(), updated_at=now() where match_id=p_match_id;
  return jsonb_build_object('match_id',p_match_id,'requested',true);
end $$;

create or replace function public.phccl_hand_control(p_match_id uuid, p_session text default null) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; em text;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.scorer_id is distinct from uid then raise exception 'Only the current scorer can hand over control' using errcode='42501'; end if;
  if a.backup_scorer_id is null then raise exception 'There is no backup scorer'; end if;
  if a.status not in ('scheduled','live') then raise exception 'This match is %',a.status; end if;
  update public.phccl_match_assignments set scorer_id=a.backup_scorer_id, backup_scorer_id=uid, session_id=null, session_at=null, assigned_at=now(),
         control_request_by=null, control_request_at=null, updated_at=now() where match_id=p_match_id;
  update public.phccl_public_scores set owner_id=a.backup_scorer_id where id=p_match_id;
  select lower(email) into em from auth.users where id=a.backup_scorer_id;
  perform public.phccl_log('match_control_handed',em,p_match_id::text);
  return jsonb_build_object('match_id',p_match_id,'scorer',em);
end $$;

create or replace function public.phccl_backup_takeover(p_match_id uuid, p_session text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; ttl int:=(public.phccl_setting('session_ttl_seconds'))::text::int;
  stale boolean; requested boolean; started boolean; em text;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  if length(coalesce(p_session,'')) not between 8 and 80 then raise exception 'Invalid device session'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.backup_scorer_id is distinct from uid then raise exception 'You are not the backup scorer for this match' using errcode='42501'; end if;
  if a.status not in ('scheduled','live') then raise exception 'This match is %',a.status; end if;
  stale:=a.session_at is null or a.session_at<now()-make_interval(secs=>ttl);
  requested:=coalesce(a.control_request_by=uid and a.control_request_at<now()-make_interval(secs=>ttl),false);
  started:=a.status='live' or (a.scheduled_at is not null and a.scheduled_at<now());
  if not ((stale and started) or requested) then
    raise exception 'The scorer is still connected. Ask for control and wait up to % seconds, or ask them to hand over',ttl; end if;
  update public.phccl_match_assignments set scorer_id=uid, backup_scorer_id=a.scorer_id, session_id=p_session, session_at=now(), assigned_at=now(),
         control_request_by=null, control_request_at=null, updated_at=now() where match_id=p_match_id;
  update public.phccl_public_scores set owner_id=uid where id=p_match_id;
  select lower(email) into em from auth.users where id=uid;
  perform public.phccl_log('match_backup_takeover',em,p_match_id::text||' from '||coalesce((select email from auth.users where id=a.scorer_id),'(none)'));
  return jsonb_build_object('ok',true,'ttl',ttl,'was_stale',stale);
end $$;

-- ═══ 11. event log (lossless takeover) ═════════════════════════════════════════════════════════════════════
create table if not exists public.phccl_match_events(
  match_id uuid not null references public.phccl_match_assignments(match_id) on delete cascade,
  seq int not null check (seq>=1),
  op jsonb not null check (octet_length(op::text)<=6000),
  session_id text,
  at timestamptz not null default now(),
  primary key(match_id,seq));
alter table public.phccl_match_events enable row level security;
revoke all on public.phccl_match_events from anon, authenticated;

-- p_ops: [{seq:n, op:{…}}, …]. Only the assigned scorer (or an Admin) from the live device; idempotent on (match_id,seq).
create or replace function public.phccl_push_events(p_match_id uuid, p_ops jsonb, p_session text default null) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; adm boolean:=public.phccl_is_admin(); e jsonb; mx int; ttl int:=(public.phccl_setting('session_ttl_seconds'))::text::int; n int:=0; s int;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Your account is not a scorer' using errcode='42501'; end if;
  if p_ops is null or jsonb_typeof(p_ops)<>'array' or jsonb_array_length(p_ops)=0 or jsonb_array_length(p_ops)>200 then raise exception 'Send between 1 and 200 events'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.status='cancelled' then raise exception 'This match was cancelled by an Admin' using errcode='42501'; end if;
  if a.status='completed' and not adm and public.phccl_setting('lock_completed_matches')='true'::jsonb then raise exception 'The result is final and locked' using errcode='42501'; end if;
  if a.scorer_id is distinct from uid and not adm then raise exception 'You are not the assigned scorer for this match' using errcode='42501'; end if;
  if coalesce(a.scorer_id=uid,false) and p_session is not null and a.session_id is not null and a.session_id<>p_session and a.session_at>now()-make_interval(secs=>ttl) then
    raise exception 'Another device is scoring this match right now. Take over on this device, or wait up to % seconds',ttl; end if;
  select coalesce(max(seq),0) into mx from public.phccl_match_events where match_id=p_match_id;
  for e in select * from jsonb_array_elements(p_ops) loop
    if jsonb_typeof(e)<>'object' or (e->>'seq') !~ '^\d{1,6}$' or jsonb_typeof(e->'op')<>'object' then raise exception 'Malformed event'; end if;
    s:=(e->>'seq')::int;
    if s>mx+1 and s>mx+n+1 then raise exception 'Event % arrived before event % — send them in order',s,mx+n+1; end if;
    if s>5000 then raise exception 'Too many events for one match'; end if;
    insert into public.phccl_match_events(match_id,seq,op,session_id) values(p_match_id,s,e->'op',p_session) on conflict do nothing;
    if found then n:=n+1; end if;
  end loop;
  update public.phccl_match_assignments set session_id=case when scorer_id=uid and p_session is not null then p_session else session_id end,
         session_at=case when scorer_id=uid and p_session is not null then now() else session_at end, updated_at=now() where match_id=p_match_id;
  select coalesce(max(seq),0) into mx from public.phccl_match_events where match_id=p_match_id;
  return jsonb_build_object('ok',true,'stored',n,'last_seq',mx);
end $$;

create or replace function public.phccl_pull_events(p_match_id uuid, p_since int default 0) returns table(seq int, op jsonb)
language plpgsql stable security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id;
  if not found then raise exception 'Match is not registered'; end if;
  if not (coalesce(a.scorer_id=uid,false) or coalesce(a.backup_scorer_id=uid,false) or public.phccl_is_admin() or phccl_private.is_coordinator(a)) then raise exception 'Not your match' using errcode='42501'; end if;
  return query select e.seq,e.op from public.phccl_match_events e where e.match_id=p_match_id and e.seq>greatest(coalesce(p_since,0),0) order by e.seq limit 5000;
end $$;

-- ═══ 12. publishing (replaces 010's): also resolves the toss at the first ball and counts finished matches ═══
create or replace function public.phccl_publish_score(p_match_id uuid, p_snapshot jsonb, p_session text default null) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; adm boolean:=public.phccl_is_admin(); st text;
  ttl int:=(public.phccl_setting('session_ttl_seconds'))::text::int; was text; balls int; tj jsonb;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Your account is not a scorer' using errcode='42501'; end if;
  if p_match_id='00000000-0000-0000-0000-000000000002'::uuid then raise exception 'Reserved id' using errcode='42501'; end if;
  if p_snapshot is null or jsonb_typeof(p_snapshot)<>'object' then raise exception 'Invalid score data'; end if;
  if octet_length(p_snapshot::text)>=300000 then raise exception 'Score data is too large'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then
    if public.phccl_setting('require_scorer_assignment')='true'::jsonb then
      raise exception 'This match has no assigned scorer. Ask an Admin or the match creator to assign one.' using errcode='42501'; end if;
    insert into public.phccl_match_assignments(match_id,created_by,scorer_id,team_a,team_b,overs,status)
    values(p_match_id,uid,uid,left(coalesce(p_snapshot->>'teamA',''),60),left(coalesce(p_snapshot->>'teamB',''),60),
           case when (p_snapshot->>'overs') ~ '^\d{1,2}$' and (p_snapshot->>'overs')::int between 1 and 99 then (p_snapshot->>'overs')::int end,'live')
    returning * into a;
  end if;
  if a.status='cancelled' then raise exception 'This match was cancelled by an Admin' using errcode='42501'; end if;
  if a.status='completed' and not adm and public.phccl_setting('lock_completed_matches')='true'::jsonb then
    raise exception 'The result is final and locked. Ask an Admin or the Team Admin to re-open the match' using errcode='42501'; end if;
  if a.scorer_id is null and a.claim_status<>'assigned' and not adm then raise exception 'This match is still waiting for a scorer' using errcode='42501'; end if;
  if a.scorer_id is distinct from uid then
    if not adm then raise exception 'You are not the assigned scorer for this match' using errcode='42501'; end if;
    perform public.phccl_log('admin_publish',p_match_id::text,'Admin published a score for a match assigned to someone else');
  elsif p_session is not null then
    if length(p_session) not between 8 and 80 then raise exception 'Invalid device session'; end if;
    if a.session_id is not null and a.session_id<>p_session and a.session_at>now()-make_interval(secs=>ttl) then
      raise exception 'Another device is scoring this match right now. Take over on this device, or wait up to % seconds',ttl; end if;
  end if;
  was:=a.status;
  st:=case when p_snapshot->>'status'='completed' then 'completed' else 'live' end;
  update public.phccl_match_assignments set status=st, updated_at=now(),
         completed_at=case when st='completed' then coalesce(completed_at,now()) else null end,
         session_id=case when scorer_id=uid and p_session is not null then p_session else session_id end,
         session_at=case when scorer_id=uid and p_session is not null then now() else session_at end
   where match_id=p_match_id;
  -- first ball: the toss window is over whatever the clock says
  balls:=case when (p_snapshot#>>'{innings,0,balls}') ~ '^\d{1,4}$' then (p_snapshot#>>'{innings,0,balls}')::int else 0 end;
  if balls>0 and was='scheduled' then tj:=phccl_private.resolve_toss(p_match_id,true); end if;
  if st='completed' and was<>'completed' and a.scorer_id is not null then perform phccl_private.bump(a.scorer_id,'completed'); end if;
  insert into public.phccl_public_scores(id,owner_id,published,score_snapshot,updated_at)
  values(p_match_id,a.scorer_id,true,p_snapshot,now())
  on conflict(id) do update set owner_id=excluded.owner_id, published=true, score_snapshot=excluded.score_snapshot, updated_at=now();
  return jsonb_build_object('ok',true,'status',st,'toss',tj);
end $$;

-- scorer gets the match back to themselves: a mid-match hand-off away from a scorer counts against their trust record
create or replace function public.phccl_reassign_match(p_match_id uuid, p_scorer_email text, p_reason text default '') returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); em text:=lower(trim(coalesce(p_scorer_email,''))); tid uuid; tconf timestamptz;
  a public.phccl_match_assignments%rowtype; old text;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not (phccl_private.can_manage(a) or coalesce(a.scorer_id=uid,false)) then
    raise exception 'Only an Admin, a Coordinator, the match creator, the Team Admin or the current scorer can change the scorer' using errcode='42501'; end if;
  if a.status='cancelled' then raise exception 'This match was cancelled'; end if;
  if a.status='completed' and not public.phccl_is_admin() then raise exception 'The match is finished — only an Admin can change its scorer'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason (it is written to the audit log)'; end if;
  select id,email_confirmed_at into tid,tconf from auth.users where lower(email)=em;
  if tid is null then raise exception 'No account with that e-mail'; end if;
  if tconf is null then raise exception 'That account has not confirmed its e-mail yet'; end if;
  if not exists(select 1 from public.phccl_roles where user_id=tid and role in ('scorer','team_admin','admin','super_admin')) then
    raise exception 'That account is not a Scorer — grant it the Scorer role first'; end if;
  if tid=uid and a.scorer_id is distinct from uid and not (public.phccl_is_admin() or coalesce(a.created_by=uid,false) or public.phccl_ta_of_match(a.setup) or phccl_private.is_coordinator(a)
       or public.phccl_setting('scorers_may_self_assign')='true'::jsonb) then
    raise exception 'Self-assignment is switched off' using errcode='42501'; end if;
  select email into old from auth.users where id=a.scorer_id;
  if a.status='live' and a.scorer_id is not null and a.scorer_id<>tid then perform phccl_private.bump(a.scorer_id,'abandoned'); end if;
  update public.phccl_match_assignments set scorer_id=tid, claim_status='assigned', claim_requested_by=null, assigned_at=now(), updated_at=now(), session_id=null, session_at=null,
         backup_scorer_id=case when backup_scorer_id=tid then null else backup_scorer_id end where match_id=p_match_id;
  update public.phccl_public_scores set owner_id=tid where id=p_match_id;
  perform public.phccl_log('match_reassign',em,p_match_id::text||' from '||coalesce(old,'(none)')||' — '||left(trim(p_reason),150));
  return jsonb_build_object('match_id',p_match_id,'scorer',em);
end $$;

-- claim_scoring: the assigned scorer only (the backup uses phccl_backup_takeover). Keeps 010's behaviour.
create or replace function public.phccl_claim_scoring(p_match_id uuid, p_session text, p_takeover boolean default false) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; ttl int:=(public.phccl_setting('session_ttl_seconds'))::text::int;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  if length(coalesce(p_session,'')) not between 8 and 80 then raise exception 'Invalid device session'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.scorer_id is distinct from uid then raise exception 'You are not the assigned scorer for this match' using errcode='42501'; end if;
  if a.status in ('completed','cancelled') then raise exception 'This match is %',a.status; end if;
  if a.session_id is not null and a.session_id<>p_session and a.session_at>now()-make_interval(secs=>ttl) and not coalesce(p_takeover,false) then
    raise exception 'Another device is scoring this match right now. Take over on this device, or wait up to % seconds',ttl; end if;
  if a.session_id is distinct from p_session and a.session_id is not null then perform public.phccl_log('match_takeover',p_match_id::text,'scoring moved to a new device'); end if;
  update public.phccl_match_assignments set session_id=p_session, session_at=now(), updated_at=now(), control_request_by=null, control_request_at=null where match_id=p_match_id;
  return jsonb_build_object('ok',true,'ttl',ttl);
end $$;

-- ═══ 12b. SECURITY FIX to 010: cancel / re-open compared "a.created_by = caller" — when the creator's account had been deleted
--          (created_by is NULL) that comparison is NULL, "not (false or NULL or false)" is NULL, and the guard did not fire:
--          any Scorer could cancel or re-open such a match. Both now use the null-safe helper (which also admits Coordinators).
create or replace function public.phccl_cancel_match(p_match_id uuid, p_reason text default '') returns void
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype;
begin
  if (select auth.uid()) is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.can_manage(a) then
    raise exception 'Only an Admin, a Coordinator, the match creator or the Team Admin can cancel a match' using errcode='42501'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason'; end if;
  update public.phccl_match_assignments set status='cancelled', session_id=null, session_at=null, updated_at=now() where match_id=p_match_id;
  update public.phccl_match_toss set state='voided', note='Match cancelled', updated_at=now() where match_id=p_match_id and state='pending';
  update public.phccl_public_scores set published=false, updated_at=now() where id=p_match_id;
  perform public.phccl_log('match_cancel',p_match_id::text,left(trim(p_reason),150));
end $$;

create or replace function public.phccl_reopen_match(p_match_id uuid, p_reason text default '') returns void
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype;
begin
  if (select auth.uid()) is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.can_manage(a) then
    raise exception 'Only an Admin, a Coordinator, the match creator or the Team Admin can re-open a finished match' using errcode='42501'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason'; end if;
  update public.phccl_match_assignments set status='live', completed_at=null, updated_at=now() where match_id=p_match_id and status in ('completed','cancelled');
  perform public.phccl_log('match_reopen',p_match_id::text,left(trim(p_reason),150));
end $$;

-- ═══ 13. lists the apps read (new columns appended) ════════════════════════════════════════════════════════
drop function if exists public.phccl_my_assigned_matches();
create or replace function public.phccl_my_assigned_matches() returns table(
  match_id uuid, title text, team_a text, team_b text, overs int, status text, setup jsonb, created_by_email text, assigned_at timestamptz, locked_elsewhere boolean,
  scheduled_at timestamptz, tournament_id text, my_slot text, other_scorer_email text, rules jsonb, permissions jsonb, toss jsonb, control_requested boolean, setup_ok boolean)
language sql stable security definer set search_path=public,auth as $$
  select a.match_id,a.title,a.team_a,a.team_b,a.overs,a.status,a.setup,
         (select email from auth.users where id=a.created_by), a.assigned_at,
         (a.session_id is not null and a.session_at>now()-make_interval(secs=>(public.phccl_setting('session_ttl_seconds'))::text::int)),
         a.scheduled_at,a.tournament_id,
         case when a.scorer_id=(select auth.uid()) then 'primary' else 'backup' end,
         (select email from auth.users where id=case when a.scorer_id=(select auth.uid()) then a.backup_scorer_id else a.scorer_id end),
         a.rules,a.permissions,
         (select phccl_private.toss_json(a,t) from public.phccl_match_toss t where t.match_id=a.match_id),
         (a.control_request_by is not null), phccl_private.setup_ok(a.setup)
  from public.phccl_match_assignments a
  where (a.scorer_id=(select auth.uid()) or a.backup_scorer_id=(select auth.uid())) and a.status in ('scheduled','live') and public.phccl_is_scorer()
  order by a.scheduled_at nulls last, a.assigned_at desc
$$;

drop function if exists public.phccl_list_match_assignments(text,int);
create or replace function public.phccl_list_match_assignments(p_status text default 'open', p_limit int default 100) returns table(
  match_id uuid, title text, team_a text, team_b text, overs int, status text, scorer_email text, created_by_email text,
  created_at timestamptz, updated_at timestamptz, session_active boolean, can_manage boolean,
  scheduled_at timestamptz, tournament_id text, backup_email text, claim_status text, toss_state text, setup_ok boolean)
language sql stable security definer set search_path=public,auth as $$
  select a.match_id,a.title,a.team_a,a.team_b,a.overs,a.status,
         (select email from auth.users where id=a.scorer_id),(select email from auth.users where id=a.created_by),
         a.created_at,a.updated_at,
         (a.session_id is not null and a.session_at>now()-make_interval(secs=>(public.phccl_setting('session_ttl_seconds'))::text::int)),
         phccl_private.can_manage(a), a.scheduled_at,a.tournament_id,(select email from auth.users where id=a.backup_scorer_id),a.claim_status,
         (select t.state from public.phccl_match_toss t where t.match_id=a.match_id), phccl_private.setup_ok(a.setup)
  from public.phccl_match_assignments a
  where public.phccl_is_scorer()
    and (public.phccl_is_admin() or a.created_by=(select auth.uid()) or a.scorer_id=(select auth.uid()) or a.backup_scorer_id=(select auth.uid())
         or public.phccl_ta_of_match(a.setup) or (a.tournament_id is not null and phccl_private.t_rank(a.tournament_id)>=1))
    and case coalesce(p_status,'open') when 'open' then a.status in ('scheduled','live') when 'all' then true else a.status=p_status end
  order by a.updated_at desc
  limit least(greatest(coalesce(p_limit,100),1),500)
$$;

-- ═══ 14. health check (010's, with 011 awareness) ═══════════════════════════════════════════════════════════
create or replace function public.phccl_system_health() returns table(n int, area text, chk text, status text, detail text)
language plpgsql stable security definer set search_path=public,auth,extensions as $$
#variable_conflict use_column
declare v text; c int;
begin
  if not public.phccl_is_super_admin() then raise exception 'Super Admins only' using errcode='42501'; end if;

  select count(*) into c from auth.users where lower(email)='vikash@phccl.example' and encrypted_password=crypt(coalesce(current_setting('phccl.known_password',true),''),encrypted_password);
  return query select 1,'credentials','super admin still uses the password that was published in an old README',case when c>0 then 'FAIL' when coalesce(current_setting('phccl.known_password',true),'')='' then 'WARN' else 'OK' end,
    case when c>0 then 'Rotate it now: Settings → Super Admin → Change my password.' when coalesce(current_setting('phccl.known_password',true),'')='' then 'Not checked: the old password is no longer kept in this file. If it was never changed, change it now.' else 'Not the published password.' end;

  select count(*),string_agg(u.email,', ') into c,v from public.phccl_roles r join auth.users u on u.id=r.user_id where r.role='super_admin';
  return query select 2,'credentials','number of Super Admins',case when c=0 then 'FAIL' when c>2 then 'WARN' else 'OK' end,c||' account(s): '||coalesce(v,'none');

  select count(*),string_agg(distinct u.email,', ') into c,v from public.phccl_roles r join auth.users u on u.id=r.user_id where u.email_confirmed_at is null;
  return query select 3,'roles','role holders whose e-mail is not confirmed',case when c>0 then 'FAIL' else 'OK' end,coalesce(v,'none');

  select count(*),string_agg(p.proname,', ') into c,v from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname like 'phccl\_%' and p.proname not in ('phccl_submit_registration','phccl_toss_status_by_token','phccl_toss_by_token') and has_function_privilege('anon',p.oid,'EXECUTE');
  return query select 4,'database','functions an anonymous visitor can run',case when c>0 then 'FAIL' else 'OK' end,
    case when c>0 then c||': '||left(v,300)||' — re-run 006_security_hardening.sql' else 'Only phccl_submit_registration and the two captain toss-link functions are public.' end;

  select count(*),string_agg(cl.relname,', ') into c,v from pg_class cl join pg_namespace n on n.oid=cl.relnamespace
   where n.nspname='public' and cl.relkind='r' and cl.relname like 'phccl\_%' and not cl.relrowsecurity;
  return query select 5,'database','tables without row-level security',case when c>0 then 'FAIL' else 'OK' end,coalesce(v,'none');

  select count(*),string_agg(cl.relname,', ') into c,v from pg_class cl join pg_namespace n on n.oid=cl.relnamespace
   where n.nspname='public' and cl.relkind='r' and cl.relname like 'phccl\_%'
     and (has_table_privilege('anon',cl.oid,'INSERT') or has_table_privilege('anon',cl.oid,'UPDATE') or has_table_privilege('anon',cl.oid,'DELETE'));
  return query select 6,'database','tables the public (anon) can write',case when c>0 then 'FAIL' else 'OK' end,
    case when c>0 then v||' — run 007_lock_legacy_tables.sql' else 'none' end;

  select count(*),string_agg(cl.relname,', ') into c,v from pg_class cl join pg_namespace n on n.oid=cl.relnamespace
   where n.nspname='public' and cl.relkind='r' and cl.relname like 'phccl\_%' and cl.relname<>'phccl_public_scores' and cl.relname<>'phccl_roles'
     and has_table_privilege('authenticated',cl.oid,'INSERT') and cl.relname in ('phccl_match_assignments','phccl_settings','phccl_admin_log');
  return query select 7,'database','scorer-proof tables (registry, settings, audit) writable by signed-in users',case when c>0 then 'FAIL' else 'OK' end,coalesce(v,'none');

  return query select 8,'matches','scorer assignment is required before a match can go live',
    case when public.phccl_setting('require_scorer_assignment')='true'::jsonb then 'OK' else 'WARN' end,
    case when public.phccl_setting('require_scorer_assignment')='true'::jsonb then 'Strict mode: only the assigned scorer can publish.'
         else 'Legacy mode: the first scorer to publish a match becomes its scorer. Turn the setting on.' end;

  select count(*) into c from public.phccl_public_scores s where s.id<>'00000000-0000-0000-0000-000000000002'::uuid
     and not exists(select 1 from public.phccl_match_assignments a where a.match_id=s.id);
  return query select 9,'matches','published scores with no assigned scorer',case when c>0 then 'WARN' else 'OK' end,c||' row(s)';

  select count(*),string_agg(coalesce(a.team_a,'?')||' v '||coalesce(a.team_b,'?'),', ') into c,v from public.phccl_match_assignments a
   where a.status in ('scheduled','live') and a.claim_status<>'open' and (a.scorer_id is null or not exists(select 1 from public.phccl_roles r where r.user_id=a.scorer_id and r.role in ('scorer','team_admin','admin','super_admin')));
  return query select 10,'matches','open matches whose scorer lost the Scorer role or was deleted',case when c>0 then 'FAIL' else 'OK' end,
    case when c>0 then left(v,300)||' — assign a new scorer' else 'none' end;

  select count(*),string_agg(coalesce(a.team_a,'?')||' v '||coalesce(a.team_b,'?'),', ') into c,v from public.phccl_match_assignments a
   where a.status='live' and a.updated_at<now()-interval '6 hours';
  return query select 11,'matches','live matches with no update for 6+ hours',case when c>0 then 'WARN' else 'OK' end,
    case when c>0 then left(v,300)||' — finish or cancel them' else 'none' end;

  select count(*) into c from public.phccl_match_assignments where status in ('scheduled','live');
  return query select 12,'matches','open assigned matches','INFO',c||' match(es)';

  select count(*) into c from public.phccl_team_registrations where status='pending';
  return query select 13,'league','team registrations waiting for approval',case when c>20 then 'WARN' else 'INFO' end,c||' pending';

  return query select 14,'migrations','005 super-admin portal / 008 owner-player roles / 010 match assignments',
    case when to_regprocedure('public.phccl_admin_set_password(text,text)') is not null and to_regprocedure('public.phccl_assign_team_admin(text,text)') is not null then 'OK' else 'FAIL' end,
    '010 is installed (you are reading this)';

  select count(*) into c from public.phccl_admin_log where at>now()-interval '24 hours';
  return query select 15,'audit','admin actions in the last 24 hours','INFO',c||' action(s) — see Audit log';
  select count(*) into c from public.phccl_match_assignments where status='scheduled' and claim_status in ('open','requested');
  return query select 16,'011 qwick match','matches waiting for a scorer (open queue)',case when c>10 then 'WARN' else 'INFO' end,c||' match(es)';

  select count(*),string_agg(coalesce(a.team_a,'?')||' v '||coalesce(a.team_b,'?'),', ') into c,v from public.phccl_match_assignments a
   where a.status in ('scheduled','live') and not phccl_private.setup_ok(a.setup);
  return query select 17,'011 qwick match','open matches whose setup has no team details (cannot be opened by their scorer)',case when c>0 then 'WARN' else 'OK' end,
    case when c>0 then c||' match(es): '||left(v,250)||' — creator or Coordinator: Repair setup' else 'none' end;

  select count(*) into c from public.phccl_match_toss t join public.phccl_match_assignments a on a.match_id=t.match_id
   where t.state='pending' and a.status='scheduled' and a.scheduled_at is not null and a.scheduled_at+make_interval(mins=>t.grace_min)<now()-interval '5 minutes';
  return query select 18,'011 qwick match','tosses still pending well after their window closed (auto-toss not running)',case when c>0 then 'WARN' else 'OK' end,
    case when c>0 then c||' match(es) — enable pg_cron or open the match in the app; the first ball also resolves it' else 'none' end;

  select count(*) into c from pg_extension where extname='pg_cron';
  return query select 19,'011 qwick match','pg_cron (minute-level auto-toss)',case when c>0 then 'OK' else 'INFO' end,
    case when c>0 then 'installed' else 'not installed — auto-toss still runs when a scorer opens the match or records the first ball' end;
end $$;


-- ═══ 15. order-proof grants ═══════════════════════════════════════════════════════════════════════════════
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and p.proname like 'phccl\_%' loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.proname in ('phccl_log','phccl_check_password') then
      execute format('revoke execute on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
grant execute on function public.phccl_submit_registration(text,text,text,text,jsonb,text) to anon, authenticated;
grant execute on function public.phccl_toss_status_by_token(text) to anon, authenticated;
grant execute on function public.phccl_toss_by_token(text,text,text) to anon, authenticated;
-- phccl_private is not reachable through the REST API; the security-definer functions above call into it as their owner

-- ──────────── 012_email_mobile_privacy.sql ────────────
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

-- ──────────── 013_presence.sql ────────────
-- ═══════════════ 013 · LIVE AUDIENCE ("watching now") ═══════════════
-- Anonymous presence counter. A viewer tab sends a heartbeat every ~25 s with a random per-tab id and the PAGE it is on
-- (live / recent / stats / match:<id>). Nothing else is stored: no IP, no user agent, no account, no name.
-- "Online" = heartbeat in the last 45 s. Rows older than 10 minutes are swept opportunistically.
-- Tables are closed to anon/authenticated; the two SECURITY DEFINER functions below are the only door.

create table if not exists public.phccl_presence(
  session_id text primary key,
  page       text not null default 'other',
  last_seen  timestamptz not null default now(),
  constraint phccl_presence_sid check (session_id ~ '^[A-Za-z0-9_-]{8,64}$')
);
create index if not exists phccl_presence_seen on public.phccl_presence(last_seen desc);

create table if not exists public.phccl_presence_peak(
  day  date primary key,
  peak int  not null default 0,
  at   timestamptz not null default now()
);

alter table public.phccl_presence      enable row level security;
alter table public.phccl_presence_peak enable row level security;
revoke all on public.phccl_presence, public.phccl_presence_peak from anon, authenticated;

-- Read-only snapshot: {online, by_page:{live:3,"match:<id>":2,…}, peak_today}
create or replace function public.phccl_online_stats() returns jsonb
language sql stable security definer set search_path=public as $$
  with live as (select page from public.phccl_presence where last_seen > now() - interval '45 seconds'),
       bp   as (select page, count(*)::int c from live group by page)
  select jsonb_build_object(
    'online',     (select count(*)::int from live),
    'by_page',    coalesce((select jsonb_object_agg(page,c) from bp),'{}'::jsonb),
    'peak_today', coalesce((select peak from public.phccl_presence_peak where day=(now() at time zone 'Asia/Kolkata')::date),0));
$$;

-- Heartbeat + read in ONE call (saves a request every 25 s). Validates everything; unknown pages count as 'other'.
create or replace function public.phccl_presence_ping(p_session text, p_page text default 'other') returns jsonb
language plpgsql security definer set search_path=public as $$
declare pg text; n int; d date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if p_session is null or p_session !~ '^[A-Za-z0-9_-]{8,64}$' then raise exception 'Invalid session'; end if;
  pg := case when p_page in ('live','recent','stats') then p_page
             when p_page ~ '^match:[0-9A-Fa-f-]{8,64}$' then p_page
             else 'other' end;
  -- flood guard: a new session is refused while 20 000 are already online (existing sessions keep working)
  select count(*) into n from public.phccl_presence where last_seen > now() - interval '45 seconds';
  if n >= 20000 and not exists(select 1 from public.phccl_presence where session_id = p_session) then raise exception 'Busy'; end if;
  insert into public.phccl_presence(session_id,page,last_seen) values (p_session,pg,now())
    on conflict (session_id) do update set page = excluded.page, last_seen = now();
  if random() < 0.05 then delete from public.phccl_presence where last_seen < now() - interval '10 minutes'; end if;
  select count(*) into n from public.phccl_presence where last_seen > now() - interval '45 seconds';
  insert into public.phccl_presence_peak(day,peak) values (d,n)
    on conflict (day) do update set peak = greatest(public.phccl_presence_peak.peak, excluded.peak),
      at = case when excluded.peak > public.phccl_presence_peak.peak then now() else public.phccl_presence_peak.at end;
  return public.phccl_online_stats();
end $$;

revoke all on function public.phccl_online_stats()                from public;
revoke all on function public.phccl_presence_ping(text,text)      from public;
grant execute on function public.phccl_online_stats()             to anon, authenticated;
grant execute on function public.phccl_presence_ping(text,text)   to anon, authenticated;

-- ──────────── 014_password_nudge.sql ────────────
-- PHCCL 014 — "temporary password" nudge.
-- When a Super Admin creates an account or resets someone's password, the account is marked
-- user_metadata.must_change_password = true. The web app then asks the person to choose their own password at
-- next sign-in and clears the marker once they do (PUT /auth/v1/user from the app).
--
-- This is a USABILITY marker, not a security control: users can edit their own user_metadata, and the app only
-- uses it to show a prompt. It does NOT block access. Real protection = a strong temporary password + the sign-out-everywhere
-- that phccl_admin_set_password already performs.
--
-- Safe to re-run. Both functions below are byte-for-byte copies of 005_superadmin_users.sql with ONE added field each
-- (marked "-- 014"). Signatures, grants and security settings are unchanged, so nothing else needs to be touched.
-- NOT tested against a live Postgres in the environment where this file was written — run it on a staging project first.

create or replace function public.phccl_admin_set_password(p_email text, p_password text) returns void
language plpgsql security definer set search_path=public,auth,extensions as $$
declare uid uuid; em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_super_admin() then raise exception 'Super admins only' using errcode='42501'; end if;
  perform public.phccl_check_password(p_password);
  select id into uid from auth.users where lower(email)=em;
  if uid is null then raise exception 'No account with that email'; end if;
  update auth.users set encrypted_password=crypt(p_password,gen_salt('bf')),
         raw_user_meta_data=coalesce(raw_user_meta_data,'{}'::jsonb)||jsonb_build_object('must_change_password',true),   -- 014
         updated_at=now() where id=uid;
  -- sign the user out everywhere (best effort: table layout differs a little between Supabase versions)
  begin delete from auth.refresh_tokens where user_id::text=uid::text; exception when others then null; end;
  begin delete from auth.sessions where user_id=uid; exception when others then null; end;
  perform public.phccl_log('set_password',em,'');
end $$;

create or replace function public.phccl_admin_create_user(p_email text, p_password text, p_roles text[] default array['player'])
returns uuid language plpgsql security definer set search_path=public,auth,extensions as $$
declare uid uuid:=gen_random_uuid(); iid uuid; em text:=lower(trim(coalesce(p_email,''))); r text; roles text[]:=coalesce(nullif(p_roles,'{}'),array['player']);
begin
  if not public.phccl_is_super_admin() then raise exception 'Super admins only' using errcode='42501'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'Enter a valid username or e-mail'; end if;
  perform public.phccl_check_password(p_password);
  foreach r in array roles loop
    if r not in ('super_admin','admin','scorer','team_admin','player') then raise exception 'Unknown role %', r; end if;
  end loop;
  if exists(select 1 from auth.users where lower(email)=em) then raise exception 'An account with that email already exists'; end if;
  select id into iid from auth.instances limit 1;
  if iid is null then raise exception 'Supabase Auth instance is unavailable; create users through the Admin Auth API or check the Auth schema'; end if;
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,
     created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change,email_change_token_current,
     phone_change,phone_change_token,reauthentication_token)
  values(iid,uid,'authenticated','authenticated',em,crypt(p_password,gen_salt('bf')),now(),
     '{"provider":"email","providers":["email"]}',jsonb_build_object('username',split_part(em,'@',1),'must_change_password',true),now(),now(),'','','','','','','','');   -- 014
  insert into auth.identities(id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
  values(gen_random_uuid(),uid,uid::text,jsonb_build_object('sub',uid::text,'email',em,'email_verified',true),'email',now(),now(),now());
  foreach r in array roles loop
    insert into public.phccl_roles(user_id,role,granted_by) values(uid,r,(select auth.uid())) on conflict do nothing;
  end loop;
  perform public.phccl_log('create_user',em,array_to_string(roles,','));
  return uid;
end $$;

-- ──────────── 015_league_directory.sql ────────────
-- 015 · League directory — every signed-in account (Player included) can SEE all teams and their squads.
-- Before this, phccl_list_teams only answered for admins / assigned scorers and the league backup is private per scorer,
-- so a Player login opened Teams and found it empty.
-- Read-only, names only: no e-mail, no mobile, no owner. Safe to re-run.

create or replace function public.phccl_league_directory()
returns table(id uuid,name text,city text,captain text,players jsonb)
language plpgsql stable security definer set search_path=public as $$
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode='42501'; end if;
  return query
    select t.id,t.name,t.city,t.captain,
           coalesce((select jsonb_agg(case when jsonb_typeof(e)='string' then e else to_jsonb(e->>'name') end)
                     from jsonb_array_elements(coalesce(t.players,'[]'::jsonb)) e
                     where coalesce(case when jsonb_typeof(e)='string' then e#>>'{}' else e->>'name' end,'')<>''),'[]'::jsonb)
    from public.phccl_teams t order by t.name;
end $$;
revoke execute on function public.phccl_league_directory() from public,anon;
grant execute on function public.phccl_league_directory() to authenticated;

-- Admin / Super Admin: push teams that only exist in their private league backup into the shared table, so players can see them.
-- p_teams = [{"id":"<uuid>","name":"…","players":["A","B"]}]. Existing teams (same id or same name) are updated, never duplicated.
create or replace function public.phccl_sync_teams(p_teams jsonb)
returns integer language plpgsql security definer set search_path=public,auth as $$
declare e jsonb; n int:=0; nm text; roster jsonb; tid uuid;
begin
  if not public.phccl_is_admin() then raise exception 'Only league admins can publish teams' using errcode='42501'; end if;
  if jsonb_typeof(p_teams)<>'array' or jsonb_array_length(p_teams)>200 then raise exception 'Teams must be a list of at most 200'; end if;
  for e in select * from jsonb_array_elements(p_teams) loop
    nm:=trim(coalesce(e->>'name','')); roster:=coalesce(e->'players','[]'::jsonb);
    if nm='' or length(nm)>60 or jsonb_typeof(roster)<>'array' or jsonb_array_length(roster)>40 then continue; end if;
    begin tid:=(e->>'id')::uuid; exception when others then tid:=null; end;
    update public.phccl_teams set players=roster,name=nm
      where (tid is not null and id=tid) or lower(trim(name))=lower(nm);
    if not found then
      insert into public.phccl_teams(id,name,players,created_by) values(coalesce(tid,gen_random_uuid()),nm,roster,(select auth.uid()))
      on conflict do nothing;
    end if;
    n:=n+1;
  end loop;
  return n;
end $$;
revoke execute on function public.phccl_sync_teams(jsonb) from public,anon;
grant execute on function public.phccl_sync_teams(jsonb) to authenticated;

-- ──────────── 016_indexes_and_retention.sql ────────────
-- ═══════════════════════════════════════════════════════════════════════
-- 016 · indexes + retention   (safe to run more than once; changes no data the app reads)
-- Found by auditing the 001-015 schema against the web app:
--   1. Foreign keys that the app filters / joins on had no index (Postgres does not create one automatically).
--   2. Expired toss links, old invites and very old log rows were never removed.
-- Nothing is dropped from the app's API: every function the UI calls is left exactly as it is.
-- Run on top of 001-015 (or it is already inside setup_all.sql).
-- ═══════════════════════════════════════════════════════════════════════

-- 1 ── indexes on columns that RLS policies / RPCs look rows up by
create index if not exists phccl_scores_owner        on public.phccl_public_scores(owner_id);
create index if not exists phccl_assign_tournament   on public.phccl_match_assignments(tournament_id) where tournament_id is not null;
create index if not exists phccl_staff_tournament    on public.phccl_tournament_staff(tournament_id);
create index if not exists phccl_invites_match       on public.phccl_scorer_invites(match_id);
create index if not exists phccl_nominees_user       on public.phccl_team_nominees(user_id);

-- 2 ── retention: remove rows that can no longer matter. Match events / scores / teams are NEVER touched.
create schema if not exists phccl_private;
revoke all on schema phccl_private from public, anon, authenticated;

create or replace function phccl_private.purge_stale() returns jsonb
language plpgsql security definer set search_path=public as $$
declare a int; b int; c int; d int;
begin
  -- toss links expire after a day; keep a week for support questions
  delete from public.phccl_toss_tokens   where expires_at < now() - interval '7 days';             get diagnostics a = row_count;
  -- scorer invites: expired / revoked / used long ago
  delete from public.phccl_scorer_invites
   where coalesce(revoked_at, used_at, expires_at) < now() - interval '30 days';                    get diagnostics b = row_count;
  -- admin audit log: keep two years
  delete from public.phccl_admin_log     where at < now() - interval '730 days';                   get diagnostics c = row_count;
  -- daily "peak online" counter: keep two years
  delete from public.phccl_presence_peak where day < (now() at time zone 'Asia/Kolkata')::date - 730; get diagnostics d = row_count;
  return jsonb_build_object('toss_tokens',a,'invites',b,'admin_log',c,'presence_peak',d);
end $$;
revoke all on function phccl_private.purge_stale() from public, anon, authenticated;

-- run it once a day at 03:30 IST (22:00 UTC) if pg_cron is enabled; otherwise run by hand:  select phccl_private.purge_stale();
do $$ begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname='phccl-purge-stale';
    perform cron.schedule('phccl-purge-stale','0 22 * * *','select phccl_private.purge_stale()');
  end if;
exception when others then raise notice 'pg_cron not configured: %', sqlerrm;
end $$;

analyze;

-- ──────────── 017_league_backup_safety.sql ────────────
-- ═══════════════════════════════════════════════════════════════════════
-- 017 · league backup safety   (safe to run more than once)
-- Why: the app keeps the whole league (teams, players, fixtures, every ball of every match) in ONE JSON row per scorer
--      (phccl_league_state). Audit of 001-016 against the web app found:
--   1. The row was capped at 2 MB. One 12-over match is ~56 KB of ball events, so a 36-match season (28 group + QF/SF/3rd/final)
--      passes 2 MB around match 30 and the cloud backup would start failing in the knockouts. Also jsonb::text is ~10 % bigger than the
--      JSON the browser measures, and Hindi/emoji characters are 3-4 bytes, so the old client check could pass and the DB still refuse.
--   2. Every save OVERWROTE the single row: one bad / stale device (or a restored old file) destroyed the only cloud copy.
-- What changes:
--   • limit 2 MB → 12 MB (the app now checks 10 MB in bytes, so there is always headroom)
--   • phccl_league_state_history: automatic older versions (newest 8 kept per user, one every ≥ 2 h, plus one whenever a save
--     would REDUCE the number of matches / teams / players — the typical "old backup restored over new data" accident)
--   • phccl_league_history_list() / phccl_league_history_restore(id): scorers list and roll back their own versions
-- Nothing the UI already calls is changed or removed.
-- ═══════════════════════════════════════════════════════════════════════

-- 1 ── bigger payload limit
alter table public.phccl_league_state drop constraint if exists league_payload_size;
alter table public.phccl_league_state add constraint league_payload_size check (octet_length(payload::text) < 12000000);

-- 2 ── history table (private: no direct API access, only the two RPCs below)
create table if not exists public.phccl_league_state_history(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null,
  teams int not null default 0,
  players int not null default 0,
  matches int not null default 0,
  bytes int not null default 0,
  state_updated_at timestamptz,
  saved_at timestamptz not null default now()
);
create index if not exists phccl_league_hist_user on public.phccl_league_state_history(user_id, saved_at desc);
alter table public.phccl_league_state_history enable row level security;
revoke all on public.phccl_league_state_history from public, anon, authenticated;

create schema if not exists phccl_private;
revoke all on schema phccl_private from public, anon, authenticated;

create or replace function phccl_private.league_len(p jsonb, k text) returns int
language sql immutable as $$ select case when jsonb_typeof(p->k)='array' then jsonb_array_length(p->k) else 0 end $$;
revoke all on function phccl_private.league_len(jsonb,text) from public, anon, authenticated;

create or replace function phccl_private.league_keep_history() returns trigger
language plpgsql security definer set search_path=public as $$
declare last_at timestamptz; shrank boolean;
begin
  if new.payload is not distinct from old.payload then return new; end if;
  select max(saved_at) into last_at from public.phccl_league_state_history where user_id=old.user_id;
  shrank := phccl_private.league_len(new.payload,'matches') < phccl_private.league_len(old.payload,'matches')
         or phccl_private.league_len(new.payload,'teams')   < phccl_private.league_len(old.payload,'teams')
         or phccl_private.league_len(new.payload,'players') < phccl_private.league_len(old.payload,'players');
  -- never keep an empty league as a "version"
  if phccl_private.league_len(old.payload,'teams')+phccl_private.league_len(old.payload,'matches')=0 then return new; end if;
  if last_at is null or last_at < now() - interval '2 hours' or shrank then
    insert into public.phccl_league_state_history(user_id,payload,teams,players,matches,bytes,state_updated_at)
    values(old.user_id,old.payload,phccl_private.league_len(old.payload,'teams'),phccl_private.league_len(old.payload,'players'),
           phccl_private.league_len(old.payload,'matches'),octet_length(old.payload::text),old.updated_at);
    delete from public.phccl_league_state_history
     where user_id=old.user_id
       and id not in (select id from public.phccl_league_state_history where user_id=old.user_id order by saved_at desc, id desc limit 8);
  end if;
  return new;
end $$;
revoke all on function phccl_private.league_keep_history() from public, anon, authenticated;

drop trigger if exists phccl_league_keep_history on public.phccl_league_state;
create trigger phccl_league_keep_history before update on public.phccl_league_state
  for each row execute function phccl_private.league_keep_history();

-- 3 ── list / roll back (own versions only)
create or replace function public.phccl_league_history_list()
returns table(id bigint, saved_at timestamptz, teams int, players int, matches int, kb int)
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.phccl_is_scorer() then raise exception 'Scorers only' using errcode='42501'; end if;
  return query select h.id,h.saved_at,h.teams,h.players,h.matches,(h.bytes/1024)::int
    from public.phccl_league_state_history h where h.user_id=(select auth.uid()) order by h.saved_at desc, h.id desc;
end $$;

-- Puts an older version back as the live cloud copy. The CURRENT copy is kept as a new history row first, so a rollback can itself be undone.
-- payload.updatedAt is bumped so every device of this user adopts it on its next sign-in / refresh.
create or replace function public.phccl_league_history_restore(p_id bigint)
returns jsonb language plpgsql security definer set search_path=public as $$
declare h public.phccl_league_state_history; cur public.phccl_league_state; stamp timestamptz:=clock_timestamp();
begin
  if not public.phccl_is_scorer() then raise exception 'Scorers only' using errcode='42501'; end if;
  select * into h from public.phccl_league_state_history where id=p_id and user_id=(select auth.uid());
  if not found then raise exception 'That version does not exist'; end if;
  select * into cur from public.phccl_league_state where user_id=h.user_id;
  if found then
    insert into public.phccl_league_state_history(user_id,payload,teams,players,matches,bytes,state_updated_at)
    values(cur.user_id,cur.payload,phccl_private.league_len(cur.payload,'teams'),phccl_private.league_len(cur.payload,'players'),
           phccl_private.league_len(cur.payload,'matches'),octet_length(cur.payload::text),cur.updated_at);
  end if;
  insert into public.phccl_league_state(user_id,payload,updated_at)
  values(h.user_id,jsonb_set(h.payload,'{updatedAt}',to_jsonb(to_char(stamp at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))),stamp)
  on conflict(user_id) do update set payload=excluded.payload, updated_at=excluded.updated_at;
  return jsonb_build_object('restored_id',h.id,'teams',h.teams,'players',h.players,'matches',h.matches);
end $$;

revoke all on function public.phccl_league_history_list(), public.phccl_league_history_restore(bigint) from public, anon;
grant execute on function public.phccl_league_history_list(), public.phccl_league_history_restore(bigint) to authenticated;

analyze public.phccl_league_state_history;


-- ──────────── 018_studio_and_archive.sql ────────────
-- PHCCL 018 — server-confirmed deletion, stable squad ids, Broadcast Studio, match reports, season archives.
-- Run AFTER 001…017. Safe to re-run. Adds; it does not change or drop any existing table.
--
--   1. phccl_delete_match / phccl_delete_team   say exactly what was removed, so the app can wait for the server before it forgets anything
--   2. phccl_league_directory                   now carries each player's stable id next to the name
--   3. phccl_broadcasts                         what the OBS overlay shows, plus the public YouTube link (never a stream key)
--   4. phccl_match_reports                      a report is public only after an Admin approved that exact text
--   5. phccl_season_archives                    a frozen, read-only copy of a finished season
--
-- SECURITY MODEL: every table has row-level security. The public may only SELECT the listed columns of approved / published rows.
-- All writes go through the security-definer functions below, which check the caller's role.

-- ═══ 1. deletion ═════════════════════════════════════════════════════════════════════════════════════════
create or replace function public.phccl_delete_match(p_match_id uuid) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; adm boolean:=public.phccl_is_admin(); reg boolean; gone int; r text;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Your account is not a scorer' using errcode='42501'; end if;
  if p_match_id='00000000-0000-0000-0000-000000000002'::uuid then raise exception 'Reserved id' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  reg:=found;
  if reg and not adm then                                                     -- same rules as phccl_withdraw_score (010)
    if a.scorer_id is distinct from uid then raise exception 'You are not the assigned scorer for this match' using errcode='42501'; end if;
    if a.status='completed' and public.phccl_setting('lock_completed_matches')='true'::jsonb then
      raise exception 'The result is final — ask an Admin to remove it' using errcode='42501'; end if;
  elsif not reg and not adm then
    if not exists(select 1 from public.phccl_public_scores where id=p_match_id and owner_id=uid) then raise exception 'Not your match' using errcode='42501'; end if;
  end if;
  delete from public.phccl_public_scores where id=p_match_id; get diagnostics gone=row_count;
  delete from public.phccl_broadcasts where match_id=p_match_id;
  delete from public.phccl_match_reports where match_id=p_match_id;
  if reg then update public.phccl_match_assignments set status='cancelled',session_id=null,session_at=null,updated_at=now() where match_id=p_match_id; end if;
  r:=coalesce(nullif(a.team_a,'')||' v '||nullif(a.team_b,''),p_match_id::text);
  perform public.phccl_log('delete_match',r,p_match_id::text);
  return jsonb_build_object('ok',true,'match_id',p_match_id,'public_rows_removed',gone,'assignment_closed',reg);
end $$;

create or replace function public.phccl_delete_team(p_team_id text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare nm text; gone int;
begin
  if not public.phccl_is_admin() then raise exception 'Only league admins can delete a shared team' using errcode='42501'; end if;
  select name into nm from public.phccl_teams where id::text=p_team_id;
  if nm is null then return jsonb_build_object('ok',true,'removed',0); end if;   -- already gone: the wanted end state
  delete from public.phccl_team_scorers where team_id=p_team_id;
  delete from public.phccl_team_nominees where team_id=p_team_id;
  delete from public.phccl_teams where id::text=p_team_id; get diagnostics gone=row_count;
  perform public.phccl_log('delete_team',nm,p_team_id);
  return jsonb_build_object('ok',true,'removed',gone);
end $$;

-- ═══ 2. stable player ids in the shared squads ═══════════════════════════════════════════════════════════
-- players = [{"id":"…","name":"…"}] when the app knows the id, a plain name for older rows. Still no e-mail, no mobile, no owner.
create or replace function public.phccl_league_directory()
returns table(id uuid,name text,city text,captain text,players jsonb)
language plpgsql stable security definer set search_path=public as $$
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode='42501'; end if;
  return query
    select t.id,t.name,t.city,t.captain,
           coalesce((select jsonb_agg(case when jsonb_typeof(e)='object' and coalesce(e->>'id','')<>'' then jsonb_build_object('id',left(e->>'id',64),'name',e->>'name')
                                           when jsonb_typeof(e)='string' then e else to_jsonb(e->>'name') end)
                     from jsonb_array_elements(coalesce(t.players,'[]'::jsonb)) e
                     where coalesce(case when jsonb_typeof(e)='string' then e#>>'{}' else e->>'name' end,'')<>''),'[]'::jsonb)
    from public.phccl_teams t order by t.name;
end $$;

-- ═══ 3. Broadcast Studio ═════════════════════════════════════════════════════════════════════════════════
create table if not exists public.phccl_broadcasts(
  match_id uuid primary key,
  overlay jsonb not null default '{}' check (jsonb_typeof(overlay)='object' and octet_length(overlay::text)<=4000),
  video_id text check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  video_zero_at timestamptz,                         -- the clock time at which the video is at 0:00 (video ↔ ball sync)
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now());
create index if not exists phccl_broadcasts_updated_by on public.phccl_broadcasts(updated_by);
alter table public.phccl_broadcasts enable row level security;
revoke all on public.phccl_broadcasts from anon, authenticated;
grant select(match_id,overlay,video_id,video_zero_at,updated_at) on public.phccl_broadcasts to anon, authenticated;
drop policy if exists "broadcast settings of published matches are public" on public.phccl_broadcasts;
create policy "broadcast settings of published matches are public" on public.phccl_broadcasts for select to anon, authenticated
  using (exists(select 1 from public.phccl_public_scores s where s.id=match_id and s.published));

create or replace function phccl_private.may_run_match(p_match_id uuid) returns boolean
language plpgsql stable security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype;
begin
  if uid is null or not public.phccl_is_scorer() then return false; end if;
  if public.phccl_is_admin() then return true; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id;
  if not found then return false; end if;
  return coalesce(a.scorer_id=uid,false) or coalesce(a.backup_scorer_id=uid,false) or phccl_private.can_manage(a);
end $$;
revoke all on function phccl_private.may_run_match(uuid) from public, anon, authenticated;

-- p_video_id: null = leave as it is, '' = remove the video
create or replace function public.phccl_set_broadcast(p_match_id uuid, p_overlay jsonb default null, p_video_id text default null, p_video_zero_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare k text; row public.phccl_broadcasts%rowtype;
begin
  if not phccl_private.may_run_match(p_match_id) then raise exception 'Only this match''s scorer, its coordinator or an Admin can run the broadcast' using errcode='42501'; end if;
  if p_overlay is not null then
    if jsonb_typeof(p_overlay)<>'object' or octet_length(p_overlay::text)>4000 then raise exception 'Overlay settings are too large'; end if;
    for k in select jsonb_object_keys(p_overlay) loop
      if k !~ '^[a-zA-Z]{1,16}$' or k ~* 'key|secret|token|pass|rtmp' then raise exception 'Overlay setting "%" is not allowed',left(k,20); end if; end loop;
  end if;
  if coalesce(p_video_id,'')<>'' and p_video_id !~ '^[A-Za-z0-9_-]{11}$' then raise exception 'That is not a YouTube video id'; end if;
  insert into public.phccl_broadcasts as b(match_id,overlay,video_id,video_zero_at,updated_by)
  values(p_match_id,coalesce(p_overlay,'{}'),nullif(p_video_id,''),p_video_zero_at,(select auth.uid()))
  on conflict(match_id) do update set overlay=coalesce(p_overlay,b.overlay),
    video_id=case when p_video_id is null then b.video_id else nullif(p_video_id,'') end,
    video_zero_at=case when p_video_id='' then null else coalesce(p_video_zero_at,b.video_zero_at) end,
    updated_by=(select auth.uid()),updated_at=now()
  returning * into row;
  return jsonb_build_object('ok',true,'overlay',row.overlay,'video_id',row.video_id,'video_zero_at',row.video_zero_at,'updated_at',row.updated_at);
end $$;

-- ═══ 4. match reports: draft → approved ═════════════════════════════════════════════════════════════════
create table if not exists public.phccl_match_reports(
  match_id uuid primary key,
  title text not null check (length(title) between 1 and 140),
  body text not null check (length(body) between 1 and 8000),
  status text not null default 'draft' check (status in ('draft','approved')),
  author_id uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  updated_at timestamptz not null default now(),
  check ((status='approved')=(approved_at is not null)));
create index if not exists phccl_reports_public on public.phccl_match_reports(approved_at desc, match_id) where status='approved';
create index if not exists phccl_reports_author on public.phccl_match_reports(author_id);
create index if not exists phccl_reports_approver on public.phccl_match_reports(approved_by);
alter table public.phccl_match_reports enable row level security;
revoke all on public.phccl_match_reports from anon, authenticated;
grant select(match_id,title,body,status,approved_at,updated_at) on public.phccl_match_reports to anon, authenticated;
drop policy if exists "approved reports are public" on public.phccl_match_reports;
create policy "approved reports are public" on public.phccl_match_reports for select to anon, authenticated using (status='approved');

-- Saving always produces a draft: an approved report that is edited has to be approved again.
create or replace function public.phccl_save_report(p_match_id uuid, p_title text, p_body text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
begin
  if not phccl_private.may_run_match(p_match_id) then raise exception 'Only this match''s scorer, its coordinator or an Admin can write its report' using errcode='42501'; end if;
  if length(trim(coalesce(p_title,'')))=0 or length(trim(coalesce(p_body,'')))=0 then raise exception 'A report needs a title and some text'; end if;
  if length(p_title)>140 or length(p_body)>8000 then raise exception 'The report is too long'; end if;
  insert into public.phccl_match_reports(match_id,title,body,author_id) values(p_match_id,trim(p_title),trim(p_body),(select auth.uid()))
  on conflict(match_id) do update set title=excluded.title,body=excluded.body,status='draft',approved_by=null,approved_at=null,author_id=excluded.author_id,updated_at=now();
  return jsonb_build_object('ok',true,'status','draft');
end $$;

-- The Admin approves the text they read: p_seen is the updated_at they were shown; a later edit makes the approval fail.
create or replace function public.phccl_approve_report(p_match_id uuid, p_approve boolean, p_seen timestamptz) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare r public.phccl_match_reports%rowtype;
begin
  if not public.phccl_is_admin() then raise exception 'Only league admins can approve a report' using errcode='42501'; end if;
  select * into r from public.phccl_match_reports where match_id=p_match_id for update;
  if not found then raise exception 'There is no report for this match'; end if;
  if p_approve and r.updated_at is distinct from p_seen then raise exception 'The report was changed after you opened it. Read it again before approving'; end if;
  update public.phccl_match_reports set status=case when p_approve then 'approved' else 'draft' end,
    approved_by=case when p_approve then (select auth.uid()) end, approved_at=case when p_approve then now() end where match_id=p_match_id;
  perform public.phccl_log(case when p_approve then 'approve_report' else 'unapprove_report' end,left(r.title,80),p_match_id::text);
  return jsonb_build_object('ok',true,'status',case when p_approve then 'approved' else 'draft' end);
end $$;

-- Drafts are visible only to the people who may work on them.
create or replace function public.phccl_list_reports(p_limit int default 100) returns table(match_id uuid,title text,body text,status text,approved_at timestamptz,updated_at timestamptz)
language plpgsql stable security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  return query select r.match_id,r.title,r.body,r.status,r.approved_at,r.updated_at from public.phccl_match_reports r
    where public.phccl_is_admin() or phccl_private.may_run_match(r.match_id) order by r.updated_at desc limit least(greatest(coalesce(p_limit,100),1),300);
end $$;

-- ═══ 5. season archives ═════════════════════════════════════════════════════════════════════════════════
create table if not exists public.phccl_season_archives(
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=1500000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now());
create unique index if not exists phccl_archives_name on public.phccl_season_archives(lower(trim(name)));
create index if not exists phccl_archives_creator on public.phccl_season_archives(created_by);
alter table public.phccl_season_archives enable row level security;
revoke all on public.phccl_season_archives from anon, authenticated;
grant select(id,name,payload,created_at) on public.phccl_season_archives to anon, authenticated;
drop policy if exists "season archives are public" on public.phccl_season_archives;
create policy "season archives are public" on public.phccl_season_archives for select to anon, authenticated using (true);

-- An archive is written once. To correct one, an Admin deletes it and archives again; both are logged.
create or replace function public.phccl_archive_season(p_name text, p_payload jsonb) returns uuid
language plpgsql security definer set search_path=public,auth as $$
declare nid uuid;
begin
  if not public.phccl_is_admin() then raise exception 'Only league admins can archive a season' using errcode='42501'; end if;
  if length(trim(coalesce(p_name,''))) not between 1 and 80 then raise exception 'Give the season a name of 1 to 80 characters'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>1500000 then raise exception 'The season archive is too large'; end if;
  insert into public.phccl_season_archives(name,payload,created_by) values(trim(p_name),p_payload,(select auth.uid())) returning id into nid;
  perform public.phccl_log('archive_season',trim(p_name),nid::text);
  return nid;
exception when unique_violation then raise exception 'A season with that name is already archived';
end $$;
create or replace function public.phccl_delete_archive(p_id uuid) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare nm text;
begin
  if not public.phccl_is_super_admin() then raise exception 'Super Admins only' using errcode='42501'; end if;
  delete from public.phccl_season_archives where id=p_id returning name into nm;
  if nm is not null then perform public.phccl_log('delete_archive',nm,p_id::text); end if;
  return jsonb_build_object('ok',true,'removed',(nm is not null)::int);
end $$;

-- ═══ 6. paging index for the public score list and the read-only API ════════════════════════════════════
create index if not exists phccl_scores_public_page on public.phccl_public_scores(updated_at desc, id) where published;

-- ═══ 7. close a door that an older file can reopen ═══════════════════════════════════════════════════════
-- 006 creates policies that let a scorer write the public score table directly; 010 removed them. Running 006 again (which the Health check used to
-- advise) brought them back, so a scorer could skip the "assigned scorer" rule. Removed again here, and the Health check now watches for it.
drop policy if exists "owner creates score" on public.phccl_public_scores;
drop policy if exists "owner updates score" on public.phccl_public_scores;
drop policy if exists "owner deletes score" on public.phccl_public_scores;

-- 011's check with three changes: the visitor counter (013) is a known public function, the advice names this file, and the policies above are checked.
create or replace function public.phccl_system_health() returns table(n int, area text, chk text, status text, detail text)
language plpgsql stable security definer set search_path=public,auth,extensions as $$
#variable_conflict use_column
declare v text; c int;
begin
  if not public.phccl_is_super_admin() then raise exception 'Super Admins only' using errcode='42501'; end if;

  select count(*) into c from auth.users where lower(email)='vikash@phccl.example' and encrypted_password=crypt(coalesce(current_setting('phccl.known_password',true),''),encrypted_password);
  return query select 1,'credentials','super admin still uses the password that was published in an old README',case when c>0 then 'FAIL' when coalesce(current_setting('phccl.known_password',true),'')='' then 'WARN' else 'OK' end,
    case when c>0 then 'Rotate it now: Settings → Super Admin → Change my password.' when coalesce(current_setting('phccl.known_password',true),'')='' then 'Not checked: the old password is no longer kept in this file. If it was never changed, change it now.' else 'Not the published password.' end;

  select count(*),string_agg(u.email,', ') into c,v from public.phccl_roles r join auth.users u on u.id=r.user_id where r.role='super_admin';
  return query select 2,'credentials','number of Super Admins',case when c=0 then 'FAIL' when c>2 then 'WARN' else 'OK' end,c||' account(s): '||coalesce(v,'none');

  select count(*),string_agg(distinct u.email,', ') into c,v from public.phccl_roles r join auth.users u on u.id=r.user_id where u.email_confirmed_at is null;
  return query select 3,'roles','role holders whose e-mail is not confirmed',case when c>0 then 'FAIL' else 'OK' end,coalesce(v,'none');

  select count(*),string_agg(p.proname,', ') into c,v from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname like 'phccl\_%' and p.proname not in ('phccl_submit_registration','phccl_toss_status_by_token','phccl_toss_by_token','phccl_online_stats','phccl_presence_ping') and has_function_privilege('anon',p.oid,'EXECUTE');
  return query select 4,'database','functions an anonymous visitor can run',case when c>0 then 'FAIL' else 'OK' end,
    case when c>0 then c||': '||left(v,300)||' — re-run 018_studio_and_archive.sql' else 'Only team registration, the two captain toss-link functions and the visitor counter are public.' end;

  select count(*),string_agg(cl.relname,', ') into c,v from pg_class cl join pg_namespace n on n.oid=cl.relnamespace
   where n.nspname='public' and cl.relkind='r' and cl.relname like 'phccl\_%' and not cl.relrowsecurity;
  return query select 5,'database','tables without row-level security',case when c>0 then 'FAIL' else 'OK' end,coalesce(v,'none');

  select count(*),string_agg(cl.relname,', ') into c,v from pg_class cl join pg_namespace n on n.oid=cl.relnamespace
   where n.nspname='public' and cl.relkind='r' and cl.relname like 'phccl\_%'
     and (has_table_privilege('anon',cl.oid,'INSERT') or has_table_privilege('anon',cl.oid,'UPDATE') or has_table_privilege('anon',cl.oid,'DELETE'));
  return query select 6,'database','tables the public (anon) can write',case when c>0 then 'FAIL' else 'OK' end,
    case when c>0 then v||' — run 007_lock_legacy_tables.sql' else 'none' end;

  select count(*),string_agg(cl.relname,', ') into c,v from pg_class cl join pg_namespace n on n.oid=cl.relnamespace
   where n.nspname='public' and cl.relkind='r' and cl.relname like 'phccl\_%' and cl.relname<>'phccl_public_scores' and cl.relname<>'phccl_roles'
     and has_table_privilege('authenticated',cl.oid,'INSERT') and cl.relname in ('phccl_match_assignments','phccl_settings','phccl_admin_log');
  return query select 7,'database','scorer-proof tables (registry, settings, audit) writable by signed-in users',case when c>0 then 'FAIL' else 'OK' end,coalesce(v,'none');

  select count(*),string_agg(pol.polname,', ') into c,v from pg_policy pol where pol.polrelid='public.phccl_public_scores'::regclass and pol.polname in ('owner creates score','owner updates score','owner deletes score');
  return query select 7,'database','scorers can write scores around the assignment check',case when c>0 then 'FAIL' else 'OK' end,case when c>0 then v||' — re-run 018_studio_and_archive.sql' else 'none' end;

  return query select 8,'matches','scorer assignment is required before a match can go live',
    case when public.phccl_setting('require_scorer_assignment')='true'::jsonb then 'OK' else 'WARN' end,
    case when public.phccl_setting('require_scorer_assignment')='true'::jsonb then 'Strict mode: only the assigned scorer can publish.'
         else 'Legacy mode: the first scorer to publish a match becomes its scorer. Turn the setting on.' end;

  select count(*) into c from public.phccl_public_scores s where s.id<>'00000000-0000-0000-0000-000000000002'::uuid
     and not exists(select 1 from public.phccl_match_assignments a where a.match_id=s.id);
  return query select 9,'matches','published scores with no assigned scorer',case when c>0 then 'WARN' else 'OK' end,c||' row(s)';

  select count(*),string_agg(coalesce(a.team_a,'?')||' v '||coalesce(a.team_b,'?'),', ') into c,v from public.phccl_match_assignments a
   where a.status in ('scheduled','live') and a.claim_status<>'open' and (a.scorer_id is null or not exists(select 1 from public.phccl_roles r where r.user_id=a.scorer_id and r.role in ('scorer','team_admin','admin','super_admin')));
  return query select 10,'matches','open matches whose scorer lost the Scorer role or was deleted',case when c>0 then 'FAIL' else 'OK' end,
    case when c>0 then left(v,300)||' — assign a new scorer' else 'none' end;

  select count(*),string_agg(coalesce(a.team_a,'?')||' v '||coalesce(a.team_b,'?'),', ') into c,v from public.phccl_match_assignments a
   where a.status='live' and a.updated_at<now()-interval '6 hours';
  return query select 11,'matches','live matches with no update for 6+ hours',case when c>0 then 'WARN' else 'OK' end,
    case when c>0 then left(v,300)||' — finish or cancel them' else 'none' end;

  select count(*) into c from public.phccl_match_assignments where status in ('scheduled','live');
  return query select 12,'matches','open assigned matches','INFO',c||' match(es)';

  select count(*) into c from public.phccl_team_registrations where status='pending';
  return query select 13,'league','team registrations waiting for approval',case when c>20 then 'WARN' else 'INFO' end,c||' pending';

  return query select 14,'migrations','005 super-admin portal / 008 owner-player roles / 010 match assignments',
    case when to_regprocedure('public.phccl_admin_set_password(text,text)') is not null and to_regprocedure('public.phccl_assign_team_admin(text,text)') is not null then 'OK' else 'FAIL' end,
    '010 is installed (you are reading this)';

  select count(*) into c from public.phccl_admin_log where at>now()-interval '24 hours';
  return query select 15,'audit','admin actions in the last 24 hours','INFO',c||' action(s) — see Audit log';
  select count(*) into c from public.phccl_match_assignments where status='scheduled' and claim_status in ('open','requested');
  return query select 16,'011 qwick match','matches waiting for a scorer (open queue)',case when c>10 then 'WARN' else 'INFO' end,c||' match(es)';

  select count(*),string_agg(coalesce(a.team_a,'?')||' v '||coalesce(a.team_b,'?'),', ') into c,v from public.phccl_match_assignments a
   where a.status in ('scheduled','live') and not phccl_private.setup_ok(a.setup);
  return query select 17,'011 qwick match','open matches whose setup has no team details (cannot be opened by their scorer)',case when c>0 then 'WARN' else 'OK' end,
    case when c>0 then c||' match(es): '||left(v,250)||' — creator or Coordinator: Repair setup' else 'none' end;

  select count(*) into c from public.phccl_match_toss t join public.phccl_match_assignments a on a.match_id=t.match_id
   where t.state='pending' and a.status='scheduled' and a.scheduled_at is not null and a.scheduled_at+make_interval(mins=>t.grace_min)<now()-interval '5 minutes';
  return query select 18,'011 qwick match','tosses still pending well after their window closed (auto-toss not running)',case when c>0 then 'WARN' else 'OK' end,
    case when c>0 then c||' match(es) — enable pg_cron or open the match in the app; the first ball also resolves it' else 'none' end;

  select count(*) into c from pg_extension where extname='pg_cron';
  return query select 19,'011 qwick match','pg_cron (minute-level auto-toss)',case when c>0 then 'OK' else 'INFO' end,
    case when c>0 then 'installed' else 'not installed — auto-toss still runs when a scorer opens the match or records the first ball' end;
end $$;

-- ═══ 8. grants: signed-in users only (each function checks the role itself) ═════════════════════════════
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and p.proname in ('phccl_delete_match','phccl_delete_team','phccl_league_directory','phccl_set_broadcast','phccl_save_report',
             'phccl_approve_report','phccl_list_reports','phccl_archive_season','phccl_delete_archive','phccl_system_health') loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
-- public on purpose: the visitor counter (013) and the captains' toss links (011). Re-running 006 takes these grants away, so they are given again here.
grant execute on function public.phccl_online_stats() to anon, authenticated;
grant execute on function public.phccl_presence_ping(text,text) to anon, authenticated;
grant execute on function public.phccl_toss_status_by_token(text) to anon, authenticated;
grant execute on function public.phccl_toss_by_token(text,text,text) to anon, authenticated;
