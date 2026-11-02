-- local · rev 10 — full role hierarchy v2
-- Roles: super_admin > admin > team_admin > scorer > player
-- Run AFTER 006_team_registration.sql. Safe to re-run.
--
-- Changes from v1:
--   · Adds 'super_admin' (above admin — can manage admins)
--   · Renames 'team_owner' → 'team_admin' (clearer)
--   · Adds 'player' role (read-only portal: own stats, team fixtures)
--   · phccl_player_profiles — links a player account to a team + player name
--   · phccl_is_super_admin(), phccl_is_team_admin(), phccl_is_player() helpers
--   · Super admin can grant/revoke any role including admin

create extension if not exists pgcrypto;

-- ── 1. Extend role check to include all 5 roles ────────────────────────────
alter table public.phccl_roles
  drop constraint if exists phccl_roles_role_check;
alter table public.phccl_roles
  add  constraint phccl_roles_role_check
  check (role in ('super_admin','admin','team_admin','scorer','player'));

-- ── 2. Role helper functions ────────────────────────────────────────────────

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

create or replace function public.phccl_is_team_admin() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.phccl_roles where user_id=(select auth.uid()) and role in ('super_admin','admin','team_admin'))
$$;

create or replace function public.phccl_is_player() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.phccl_roles where user_id=(select auth.uid()) and role in ('super_admin','admin','team_admin','scorer','player'))
$$;

-- ── 3. Player profiles — links a Supabase account to a player name + team ──
create table if not exists public.phccl_player_profiles (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  player_name text not null,                    -- matches engine player name
  team_id     text not null default '',         -- matches engine team id
  team_name   text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.phccl_player_profiles enable row level security;
revoke all on public.phccl_player_profiles from anon, authenticated;
grant select, insert, update on public.phccl_player_profiles to authenticated;

drop policy if exists "player reads own profile" on public.phccl_player_profiles;
create policy "player reads own profile" on public.phccl_player_profiles
  for select to authenticated using (user_id=(select auth.uid()));

drop policy if exists "admin manages profiles" on public.phccl_player_profiles;
create policy "admin manages profiles" on public.phccl_player_profiles
  for all to authenticated using (public.phccl_is_admin());

-- ── 4. Extended grant function — handles all roles ──────────────────────────
create or replace function public.phccl_grant_role(
  p_email text,
  p_role  text
) returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid;
begin
  -- Super admin can grant anything; admin can grant scorer/team_admin/player
  if p_role='super_admin' then
    if not public.phccl_is_super_admin() then raise exception 'Only super admins can grant super_admin' using errcode='42501'; end if;
  elsif p_role='admin' then
    if not public.phccl_is_super_admin() then raise exception 'Only super admins can grant admin' using errcode='42501'; end if;
  elsif p_role in ('scorer','team_admin','player') then
    if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  else
    raise exception 'Unknown role: %', p_role;
  end if;

  select id into uid from auth.users where lower(email)=lower(trim(p_email));
  if uid is null then
    raise exception 'No account with that email — create the user in Supabase → Authentication first';
  end if;
  insert into public.phccl_roles(user_id,role,granted_by)
  values(uid,p_role,(select auth.uid()))
  on conflict(user_id) do update set role=excluded.role, granted_by=excluded.granted_by;
end $$;

-- Keep old phccl_grant_scorer as alias so existing app code still works
create or replace function public.phccl_grant_scorer(p_email text, p_role text default 'scorer')
returns void
language plpgsql security definer set search_path=public as $$
begin
  perform public.phccl_grant_role(p_email, p_role);
end $$;

-- ── 5. Player profile management RPCs ───────────────────────────────────────

-- Admin links a player account to their name + team
create or replace function public.phccl_link_player(
  p_email       text,
  p_player_name text,
  p_team_id     text,
  p_team_name   text
) returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid;
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  select id into uid from auth.users where lower(email)=lower(trim(p_email));
  if uid is null then raise exception 'No account with that email'; end if;
  -- Grant player role if not already a higher role
  insert into public.phccl_roles(user_id,role,granted_by)
  values(uid,'player',(select auth.uid()))
  on conflict(user_id) do nothing;
  -- Upsert the player profile
  insert into public.phccl_player_profiles(user_id,player_name,team_id,team_name)
  values(uid,trim(p_player_name),trim(p_team_id),trim(p_team_name))
  on conflict(user_id) do update
    set player_name=excluded.player_name, team_id=excluded.team_id,
        team_name=excluded.team_name, updated_at=now();
end $$;

-- Player reads own profile
create or replace function public.phccl_my_profile()
returns table(player_name text, team_id text, team_name text)
language sql stable security definer set search_path=public as $$
  select player_name, team_id, team_name
  from public.phccl_player_profiles
  where user_id=(select auth.uid());
$$;

-- ── 6. Super-admin: list all users + roles ───────────────────────────────────
create or replace function public.phccl_list_all_users()
returns table(email text, role text, created_at timestamptz)
language plpgsql stable security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_super_admin() then raise exception 'Super admins only' using errcode='42501'; end if;
  return query
    select u.email::text,
           coalesce(r.role,'none') as role,
           coalesce(r.created_at, u.created_at) as created_at
    from auth.users u
    left join public.phccl_roles r on r.user_id=u.id
    order by r.role nulls last, u.created_at;
end $$;

-- ── 7. Grant / revoke permissions ────────────────────────────────────────────
revoke all on function
  public.phccl_my_role(),
  public.phccl_is_super_admin(),
  public.phccl_is_admin(),
  public.phccl_is_scorer(),
  public.phccl_is_team_admin(),
  public.phccl_is_player(),
  public.phccl_grant_role(text,text),
  public.phccl_grant_scorer(text,text),
  public.phccl_link_player(text,text,text,text),
  public.phccl_my_profile(),
  public.phccl_list_all_users()
from public, anon;

grant execute on function
  public.phccl_my_role(),
  public.phccl_is_super_admin(),
  public.phccl_is_admin(),
  public.phccl_is_scorer(),
  public.phccl_is_team_admin(),
  public.phccl_is_player(),
  public.phccl_grant_role(text,text),
  public.phccl_grant_scorer(text,text),
  public.phccl_link_player(text,text,text,text),
  public.phccl_my_profile(),
  public.phccl_list_all_users()
to authenticated;

-- ── 8. Default super_admin account ───────────────────────────────────────────
-- Upgrades the existing 'vikash' admin to super_admin.
do $$
declare uid uuid;
begin
  select id into uid from auth.users where email='vikash@phccl.example';
  if uid is not null then
    update public.phccl_roles set role='super_admin' where user_id=uid;
  end if;
end $$;
