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
