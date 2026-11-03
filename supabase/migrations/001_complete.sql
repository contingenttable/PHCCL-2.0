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
