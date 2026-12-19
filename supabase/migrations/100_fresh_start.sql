-- ═══════════════════════════════════════════════════════════════════════
-- PHCCL 2.0 - FRESH START MIGRATION (Simplified Production Schema)
-- ═══════════════════════════════════════════════════════════════════════
-- Run this on a NEW Supabase project instead of migrations 001-017
-- For existing projects: backup first, this will drop and recreate tables
-- ═══════════════════════════════════════════════════════════════════════

-- Safety check: prevent accidental run on production with data
do $$
declare
  total_matches int;
begin
  select count(*) into total_matches from information_schema.tables 
  where table_schema='public' and table_name='phccl_matches';
  
  if total_matches > 0 then
    select count(*) into total_matches from public.phccl_matches;
    if total_matches > 10 then
      raise exception 'This database already has % matches. Backup and migrate carefully!', total_matches;
    end if;
  end if;
end $$;

create extension if not exists pgcrypto;

-- Create private schema for internal helper functions
create schema if not exists phccl_private;
grant usage on schema phccl_private to postgres, authenticated;
revoke all on schema phccl_private from public, anon;

-- ═══════════════════════════════════════════════════════════════════════
-- 1. USER ROLES (Simple: super_admin OR scorer)
-- ═══════════════════════════════════════════════════════════════════════

drop table if exists public.phccl_roles cascade;

create table public.phccl_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin','scorer')),
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.phccl_roles enable row level security;

-- Only authenticated users with roles can see roles
drop policy if exists "users_can_read_own_role" on public.phccl_roles;
create policy "users_can_read_own_role" on public.phccl_roles
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "superadmin_can_read_all_roles" on public.phccl_roles;
create policy "superadmin_can_read_all_roles" on public.phccl_roles
  for select to authenticated
  using (exists(
    select 1 from public.phccl_roles 
    where user_id = auth.uid() and role = 'super_admin'
  ));

-- Role check functions
create or replace function public.phccl_my_role() 
returns text
language sql stable security definer set search_path=public 
as $$
  select coalesce(
    (select role from public.phccl_roles where user_id = auth.uid()),
    'viewer'
  )
$$;

create or replace function public.phccl_is_super_admin() 
returns boolean
language sql stable security definer set search_path=public 
as $$
  select exists(
    select 1 from public.phccl_roles 
    where user_id = auth.uid() and role = 'super_admin'
  )
$$;

create or replace function public.phccl_is_scorer() 
returns boolean
language sql stable security definer set search_path=public 
as $$
  select exists(
    select 1 from public.phccl_roles 
    where user_id = auth.uid() and role in ('super_admin','scorer')
  )
$$;

grant execute on function 
  public.phccl_my_role(),
  public.phccl_is_super_admin(),
  public.phccl_is_scorer()
to authenticated, anon;

-- Grant/Revoke roles (super admin only)
create or replace function public.phccl_grant_scorer(p_email text)
returns void 
language plpgsql security definer set search_path=public,auth 
as $$
declare 
  uid uuid;
begin
  if not public.phccl_is_super_admin() then
    raise exception 'Only super admin can grant roles' using errcode='42501';
  end if;
  
  select id into uid from auth.users 
  where lower(email) = lower(trim(p_email));
  
  if uid is null then 
    raise exception 'No account found with email: %', p_email; 
  end if;
  
  insert into public.phccl_roles (user_id, role, granted_by)
  values (uid, 'scorer', auth.uid())
  on conflict (user_id) do update 
  set role = 'scorer', granted_by = excluded.granted_by;
end $$;

create or replace function public.phccl_revoke_scorer(p_email text)
returns void 
language plpgsql security definer set search_path=public,auth 
as $$
declare 
  uid uuid;
begin
  if not public.phccl_is_super_admin() then
    raise exception 'Only super admin can revoke roles' using errcode='42501';
  end if;
  
  select id into uid from auth.users 
  where lower(email) = lower(trim(p_email));
  
  if uid is null then return; end if;
  
  -- Cannot revoke super admin role
  if exists(select 1 from public.phccl_roles where user_id = uid and role = 'super_admin') then
    raise exception 'Cannot revoke super admin role';
  end if;
  
  delete from public.phccl_roles where user_id = uid;
end $$;

create or replace function public.phccl_list_scorers()
returns table(email text, role text, granted_at timestamptz)
language plpgsql stable security definer set search_path=public,auth 
as $$
begin
  if not public.phccl_is_super_admin() then
    raise exception 'Only super admin can list scorers' using errcode='42501';
  end if;
  
  return query 
  select u.email::text, r.role, r.created_at 
  from public.phccl_roles r 
  join auth.users u on u.id = r.user_id 
  order by r.role desc, u.email;
end $$;

grant execute on function
  public.phccl_grant_scorer(text),
  public.phccl_revoke_scorer(text),
  public.phccl_list_scorers()
to authenticated;

-- ═══════════════════════════════════════════════════════════════════════
-- 2. PUBLIC MATCHES (Viewable by everyone, editable by scorers)
-- ═══════════════════════════════════════════════════════════════════════

drop table if exists public.phccl_matches cascade;

create table public.phccl_matches (
  id uuid primary key,
  data jsonb not null,
  scorer_id uuid references auth.users(id) on delete set null,
  device_id text not null default '',
  
  -- Soft delete (prevents reappearing after refresh)
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  
  -- Sync tracking
  version bigint not null default 1,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_matches_deleted on public.phccl_matches(deleted_at) 
where deleted_at is null;

create index idx_matches_updated on public.phccl_matches(updated_at desc);

alter table public.phccl_matches enable row level security;

-- Everyone can read active matches (public viewer)
drop policy if exists "public_can_read_active_matches" on public.phccl_matches;
create policy "public_can_read_active_matches" on public.phccl_matches
  for select to anon, authenticated
  using (deleted_at is null);

-- Scorers can insert new matches
drop policy if exists "scorers_can_insert_matches" on public.phccl_matches;
create policy "scorers_can_insert_matches" on public.phccl_matches
  for insert to authenticated
  with check (public.phccl_is_scorer());

-- Scorers can update their own matches or any if super admin
drop policy if exists "scorers_can_update_matches" on public.phccl_matches;
create policy "scorers_can_update_matches" on public.phccl_matches
  for update to authenticated
  using (
    public.phccl_is_scorer() and deleted_at is null and (
      scorer_id = auth.uid() or 
      public.phccl_is_super_admin()
    )
  );

-- Only super admin can delete (soft delete)
drop policy if exists "superadmin_can_delete_matches" on public.phccl_matches;
create policy "superadmin_can_delete_matches" on public.phccl_matches
  for update to authenticated
  using (public.phccl_is_super_admin());

-- Match CRUD functions
create or replace function public.phccl_publish_match(
  p_id uuid,
  p_data jsonb,
  p_device_id text
)
returns void
language plpgsql security definer set search_path=public,auth
as $$
begin
  if not public.phccl_is_scorer() then
    raise exception 'Scorer role required' using errcode='42501';
  end if;
  
  insert into public.phccl_matches (id, data, scorer_id, device_id, version)
  values (p_id, p_data, auth.uid(), p_device_id, 1)
  on conflict (id) do update
  set 
    data = excluded.data,
    version = public.phccl_matches.version + 1,
    updated_at = now(),
    synced_at = now()
  where public.phccl_matches.deleted_at is null
    and (public.phccl_matches.scorer_id = auth.uid() 
         or public.phccl_is_super_admin());
end $$;

create or replace function public.phccl_delete_match(p_id uuid)
returns void
language plpgsql security definer set search_path=public,auth
as $$
begin
  if not public.phccl_is_super_admin() then
    raise exception 'Only super admin can delete matches' using errcode='42501';
  end if;
  
  update public.phccl_matches
  set deleted_at = now(), deleted_by = auth.uid()
  where id = p_id and deleted_at is null;
end $$;

create or replace function public.phccl_restore_match(p_id uuid)
returns void
language plpgsql security definer set search_path=public,auth
as $$
begin
  if not public.phccl_is_super_admin() then
    raise exception 'Only super admin can restore matches' using errcode='42501';
  end if;
  
  update public.phccl_matches
  set deleted_at = null, deleted_by = null
  where id = p_id;
end $$;

grant execute on function
  public.phccl_publish_match(uuid, jsonb, text),
  public.phccl_delete_match(uuid),
  public.phccl_restore_match(uuid)
to authenticated;

-- ═══════════════════════════════════════════════════════════════════════
-- 3. SYNC QUEUE (Offline-first operation tracking)
-- ═══════════════════════════════════════════════════════════════════════

drop table if exists public.phccl_sync_queue cascade;

create table public.phccl_sync_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null,
  operation text not null check (operation in ('publish','delete','restore')),
  entity_type text not null check (entity_type in ('match','team','fixture')),
  entity_id uuid not null,
  data jsonb,
  status text not null default 'pending' check (status in ('pending','processing','completed','failed')),
  error text,
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create index idx_sync_queue_pending on public.phccl_sync_queue(status, created_at)
where status = 'pending';

alter table public.phccl_sync_queue enable row level security;

-- Users can only see their own queue
drop policy if exists "users_can_see_own_queue" on public.phccl_sync_queue;
create policy "users_can_see_own_queue" on public.phccl_sync_queue
  for all to authenticated
  using (user_id = auth.uid());

-- ═══════════════════════════════════════════════════════════════════════
-- 4. SYSTEM HEALTH CHECK
-- ═══════════════════════════════════════════════════════════════════════

create or replace function public.phccl_system_health()
returns jsonb
language plpgsql security definer set search_path=public
as $$
declare
  result jsonb;
begin
  result := jsonb_build_object(
    'migration', '100_fresh_start',
    'timestamp', now(),
    'tables', jsonb_build_object(
      'phccl_roles', (select count(*) from public.phccl_roles),
      'phccl_matches', (select count(*) from public.phccl_matches where deleted_at is null),
      'phccl_matches_deleted', (select count(*) from public.phccl_matches where deleted_at is not null),
      'phccl_sync_queue', (select count(*) from public.phccl_sync_queue where status = 'pending')
    ),
    'functions', jsonb_build_object(
      'phccl_my_role', (select public.phccl_my_role() is not null),
      'phccl_is_super_admin', (select public.phccl_is_super_admin() is not null),
      'phccl_is_scorer', (select public.phccl_is_scorer() is not null)
    )
  );
  
  return result;
end $$;

grant execute on function public.phccl_system_health() to authenticated, anon;

-- ═══════════════════════════════════════════════════════════════════════
-- 5. ADMIN LOG (Audit trail)
-- ═══════════════════════════════════════════════════════════════════════

drop table if exists public.phccl_admin_log cascade;

create table public.phccl_admin_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text,
  entity_id uuid,
  details jsonb,
  created_at timestamptz not null default now()
);

create index idx_admin_log_created on public.phccl_admin_log(created_at desc);

alter table public.phccl_admin_log enable row level security;

-- Only super admin can read logs
drop policy if exists "superadmin_can_read_logs" on public.phccl_admin_log;
create policy "superadmin_can_read_logs" on public.phccl_admin_log
  for select to authenticated
  using (public.phccl_is_super_admin());

-- Auto-log important actions (helper function in private schema)
create or replace function phccl_private.log_admin_action()
returns trigger
language plpgsql security definer set search_path=public
as $$
begin
  -- Log role grants
  if TG_TABLE_NAME = 'phccl_roles' then
    if TG_OP = 'INSERT' and NEW.role = 'scorer' then
      insert into public.phccl_admin_log (user_id, action, details)
      values (NEW.granted_by, 'grant_scorer', jsonb_build_object('user_id', NEW.user_id));
    elsif TG_OP = 'DELETE' then
      insert into public.phccl_admin_log (user_id, action, details)
      values (auth.uid(), 'revoke_scorer', jsonb_build_object('user_id', OLD.user_id));
    end if;
  end if;
  
  -- Log match deletions (only if table has deleted_at column)
  if TG_TABLE_NAME = 'phccl_matches' and TG_OP = 'UPDATE' then
    if NEW.deleted_at is not null and OLD.deleted_at is null then
      insert into public.phccl_admin_log (user_id, action, entity_type, entity_id)
      values (NEW.deleted_by, 'delete_match', 'match', NEW.id);
    end if;
  end if;
  
  return NEW;
end $$;

drop trigger if exists tr_log_role_changes on public.phccl_roles;
create trigger tr_log_role_changes
  after insert or delete on public.phccl_roles
  for each row execute function phccl_private.log_admin_action();

drop trigger if exists tr_log_match_deletion on public.phccl_matches;
create trigger tr_log_match_deletion
  after update on public.phccl_matches
  for each row execute function phccl_private.log_admin_action();

-- ═══════════════════════════════════════════════════════════════════════
-- 6. SUPER ADMIN SETUP (Use Supabase Dashboard)
-- ═══════════════════════════════════════════════════════════════════════

-- STEP 1: Create user in Supabase Dashboard
-- Go to: Authentication → Users → Add user
--   - Email: admin@phccl.in
--   - Password: YourStrongPassword
--   - ✅ Auto Confirm User: ON
--   - Click "Create user"

-- STEP 2: Grant super_admin role (run this after creating user):
-- insert into public.phccl_roles (user_id, role)
-- select id, 'super_admin'
-- from auth.users
-- where email = 'admin@phccl.in';

-- Helper function to grant super admin to existing user
create or replace function public.phccl_grant_super_admin(p_email text)
returns text
language plpgsql security definer set search_path=public,auth
as $$
declare
  uid uuid;
begin
  -- Find user
  select id into uid from auth.users 
  where lower(email) = lower(trim(p_email));
  
  if uid is null then
    return 'Error: No user found with email ' || p_email || '. Create user in Dashboard first.';
  end if;
  
  -- Grant super_admin role
  insert into public.phccl_roles (user_id, role)
  values (uid, 'super_admin')
  on conflict (user_id) do update set role = 'super_admin';
  
  return 'Super admin role granted to: ' || p_email;
exception
  when others then
    return 'Error: ' || SQLERRM;
end $$;

grant execute on function public.phccl_grant_super_admin(text) to postgres;

-- To create first super admin, run:
-- select public.phccl_bootstrap_admin('admin@phccl.in', 'your-strong-password');

-- ═══════════════════════════════════════════════════════════════════════
-- MIGRATION COMPLETE
-- ═══════════════════════════════════════════════════════════════════════

-- Verify installation
select public.phccl_system_health();

-- ═══════════════════════════════════════════════════════════════════════
-- NEXT STEPS:
-- ═══════════════════════════════════════════════════════════════════════
-- 1. Create your first super admin:
--    select public.phccl_bootstrap_admin('admin@phccl.in', 'YourStrongPassword123!');
--
-- 2. Or create user in Supabase dashboard (Authentication > Users) then:
--    insert into public.phccl_roles (user_id, role)
--    select id, 'super_admin' from auth.users where email = 'admin@phccl.in';
--
-- 3. Verify setup:
--    select public.phccl_system_health();
-- ═══════════════════════════════════════════════════════════════════════
