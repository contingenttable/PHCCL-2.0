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
