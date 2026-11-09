-- local · rev 8 — admin + approved-scorer roles, and the default admin account.
-- Run AFTER 002_live_publish.sql, in Supabase → SQL Editor (as project owner). Safe to re-run.
--
-- What this does
--   1. phccl_roles: who is an 'admin' or an approved 'scorer'. Locked down — only the functions below touch it.
--   2. Publishing (insert/update on phccl_public_scores) now needs an approved role, not just "any signed-in user".
--      So even if someone signs up on your project, they cannot publish scores.
--   3. Creates the admin account   username: vikash   (login email vikash@phccl.example)   password: (choose your own - the old published default was compromised)
--      The app turns the username "vikash" into that email automatically.
--
-- Changing the password later (do it in Supabase only — the app has no password screen on purpose):
--   • Dashboard → Authentication → Users → vikash@phccl.example → ⋯ → "Send password recovery" is NOT usable
--     (the address is not a real inbox). Use the SQL below instead, in the SQL Editor:
--       update auth.users set encrypted_password = crypt('NEW-PASSWORD-HERE', gen_salt('bf')), updated_at = now()
--       where email = 'vikash@phccl.example';
--   • Or Dashboard → Authentication → Users → open the user → "Update password" (available in newer dashboards).
--   Re-running this file never overwrites a password you changed.

create extension if not exists pgcrypto;

-- 1 ───────── roles table ─────────
create table if not exists public.phccl_roles(
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','scorer')),
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.phccl_roles enable row level security;
revoke all on public.phccl_roles from anon, authenticated;   -- no policies on purpose: reachable only through the functions below

create or replace function public.phccl_my_role() returns text
language sql stable security definer set search_path=public as $$
  select coalesce((select role from public.phccl_roles where user_id=(select auth.uid())),'none')
$$;
create or replace function public.phccl_is_scorer() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.phccl_roles where user_id=(select auth.uid()) and role in ('admin','scorer'))
$$;
create or replace function public.phccl_is_admin() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.phccl_roles where user_id=(select auth.uid()) and role='admin')
$$;

-- admin-only management functions (the app's Settings → Scorers panel calls these)
create or replace function public.phccl_grant_scorer(p_email text,p_role text default 'scorer') returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid;
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  if p_role not in ('admin','scorer') then raise exception 'Role must be admin or scorer'; end if;
  select id into uid from auth.users where lower(email)=lower(trim(p_email));
  if uid is null then raise exception 'No account with that email — create the user in Supabase → Authentication first'; end if;
  insert into public.phccl_roles(user_id,role,granted_by) values(uid,p_role,(select auth.uid()))
  on conflict(user_id) do update set role=excluded.role,granted_by=excluded.granted_by;
end $$;

create or replace function public.phccl_revoke_scorer(p_email text) returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid;
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  select id into uid from auth.users where lower(email)=lower(trim(p_email));
  if uid is null then return; end if;
  if uid=(select auth.uid()) then raise exception 'You cannot remove your own admin role'; end if;
  delete from public.phccl_roles where user_id=uid;
end $$;

create or replace function public.phccl_list_scorers() returns table(email text,role text,created_at timestamptz)
language plpgsql stable security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  return query select u.email::text,r.role,r.created_at from public.phccl_roles r join auth.users u on u.id=r.user_id order by r.role,u.email;
end $$;

revoke all on function public.phccl_my_role(),public.phccl_is_scorer(),public.phccl_is_admin(),
  public.phccl_grant_scorer(text,text),public.phccl_revoke_scorer(text),public.phccl_list_scorers() from public,anon;
grant execute on function public.phccl_my_role(),public.phccl_is_scorer(),public.phccl_is_admin(),
  public.phccl_grant_scorer(text,text),public.phccl_revoke_scorer(text),public.phccl_list_scorers() to authenticated;

-- 2 ───────── publishing needs an approved role ─────────
drop policy if exists "owner creates score" on public.phccl_public_scores;
create policy "owner creates score" on public.phccl_public_scores for insert to authenticated
  with check(owner_id=(select auth.uid()) and public.phccl_is_scorer());
drop policy if exists "owner updates score" on public.phccl_public_scores;
create policy "owner updates score" on public.phccl_public_scores for update to authenticated
  using(owner_id=(select auth.uid()) and public.phccl_is_scorer())
  with check(owner_id=(select auth.uid()) and public.phccl_is_scorer());
-- admins may also take down any broadcast
drop policy if exists "admin moderates scores" on public.phccl_public_scores;
create policy "admin moderates scores" on public.phccl_public_scores for update to authenticated
  using(public.phccl_is_admin()) with check(public.phccl_is_admin());

-- accounts that already existed keep working: they become approved scorers (admin can revoke any time)
insert into public.phccl_roles(user_id,role) select id,'scorer' from auth.users on conflict(user_id) do nothing;

-- 3 ───────── default admin account ─────────
do $$
declare uid uuid; em text:='vikash@phccl.example'; pw text:='CHANGE-ME-BEFORE-RUNNING';
begin
if pw like 'CHANGE-ME%' then raise exception 'LEGACY FILE: not part of a fresh install (see migrations/README.md). If you really need it, set your own strong password in pw above first.'; end if;
  select id into uid from auth.users where email=em;
  if uid is null then
    uid:=gen_random_uuid();
    insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,
                           created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
    values('00000000-0000-0000-0000-000000000000',uid,'authenticated','authenticated',em,crypt(pw,gen_salt('bf')),now(),
           '{"provider":"email","providers":["email"]}','{"username":"vikash"}',now(),now(),'','','','');
    insert into auth.identities(id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
    values(gen_random_uuid(),uid,uid::text,jsonb_build_object('sub',uid::text,'email',em,'email_verified',true),'email',now(),now(),now());
  end if;
  insert into public.phccl_roles(user_id,role) values(uid,'admin') on conflict(user_id) do update set role='admin';
end $$;
