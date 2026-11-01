-- local · rev 9 — team registration, team_owner role, scorer-team assignments.
-- Run AFTER 005_delete_score.sql. Safe to re-run.
--
-- 1. phccl_roles gains 'team_owner'
-- 2. phccl_team_registrations — public submission; admin approves/rejects
-- 3. phccl_scorer_teams — link scorer → client-side team id
-- 4. Helper RPC functions

-- ── 1. Extend role check ────────────────────────────────────────────────────
alter table public.phccl_roles
  drop constraint if exists phccl_roles_role_check;
alter table public.phccl_roles
  add  constraint phccl_roles_role_check
  check (role in ('admin','scorer','team_owner'));

-- ── 2. Team registration requests ───────────────────────────────────────────
create table if not exists public.phccl_team_registrations (
  id           uuid primary key default gen_random_uuid(),
  team_name    text not null,
  captain      text not null,
  contact      text not null,
  city         text not null default '',
  players      jsonb not null default '[]',
  notes        text not null default '',
  status       text not null default 'pending'
               check (status in ('pending','approved','rejected')),
  reviewed_by  uuid references auth.users(id) on delete set null,
  review_note  text not null default '',
  owner_email  text not null default '',
  submitted_at timestamptz not null default now(),
  reviewed_at  timestamptz
);
alter table public.phccl_team_registrations enable row level security;
revoke all on public.phccl_team_registrations from anon, authenticated;

grant insert          on public.phccl_team_registrations to anon, authenticated;
grant select, update  on public.phccl_team_registrations to authenticated;

drop policy if exists "public submit registration" on public.phccl_team_registrations;
create policy "public submit registration" on public.phccl_team_registrations
  for insert to anon, authenticated with check (status = 'pending');

drop policy if exists "admin reads registrations" on public.phccl_team_registrations;
create policy "admin reads registrations" on public.phccl_team_registrations
  for select to authenticated using (public.phccl_is_admin());

drop policy if exists "admin updates registrations" on public.phccl_team_registrations;
create policy "admin updates registrations" on public.phccl_team_registrations
  for update to authenticated
  using  (public.phccl_is_admin())
  with check (public.phccl_is_admin());

-- ── 3. Scorer–team assignments ───────────────────────────────────────────────
create table if not exists public.phccl_scorer_teams (
  scorer_id  uuid not null references auth.users(id) on delete cascade,
  team_id    text not null,
  created_at timestamptz not null default now(),
  primary key (scorer_id, team_id)
);
alter table public.phccl_scorer_teams enable row level security;
revoke all on public.phccl_scorer_teams from anon, authenticated;
grant select, insert, delete on public.phccl_scorer_teams to authenticated;

drop policy if exists "admin manages scorer teams" on public.phccl_scorer_teams;
create policy "admin manages scorer teams" on public.phccl_scorer_teams
  for all to authenticated using (public.phccl_is_admin());

drop policy if exists "scorer reads own teams" on public.phccl_scorer_teams;
create policy "scorer reads own teams" on public.phccl_scorer_teams
  for select to authenticated using (scorer_id = (select auth.uid()));

-- ── 4. RPC functions ─────────────────────────────────────────────────────────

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
returns void
language plpgsql security definer set search_path=public,auth as $$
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
returns void
language plpgsql security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  update public.phccl_team_registrations
  set status='rejected', reviewed_by=(select auth.uid()),
      review_note=coalesce(p_note,''), reviewed_at=now()
  where id=p_reg_id;
end $$;

create or replace function public.phccl_submit_registration(
  p_team_name text, p_captain text, p_contact text, p_city text,
  p_players jsonb, p_notes text)
returns uuid
language plpgsql security definer set search_path=public as $$
declare new_id uuid;
begin
  if length(trim(p_team_name))=0 then raise exception 'Team name required'; end if;
  if length(trim(p_captain))=0   then raise exception 'Captain name required'; end if;
  if length(trim(p_contact))=0   then raise exception 'Contact required'; end if;
  insert into public.phccl_team_registrations
    (team_name,captain,contact,city,players,notes)
  values(trim(p_team_name),trim(p_captain),trim(p_contact),
         trim(coalesce(p_city,'')),coalesce(p_players,'[]'),coalesce(p_notes,''))
  returning id into new_id;
  return new_id;
end $$;

create or replace function public.phccl_assign_scorer_team(p_email text, p_team_id text)
returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid;
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  select id into uid from auth.users where lower(email)=lower(trim(p_email));
  if uid is null then raise exception 'No account with that email'; end if;
  insert into public.phccl_scorer_teams(scorer_id,team_id) values(uid,trim(p_team_id))
  on conflict do nothing;
end $$;

create or replace function public.phccl_unassign_scorer_team(p_email text, p_team_id text)
returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid;
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  delete from public.phccl_scorer_teams
  where scorer_id=(select id from auth.users where lower(email)=lower(trim(p_email)))
    and team_id=trim(p_team_id);
end $$;

create or replace function public.phccl_my_teams()
returns table(team_id text)
language sql stable security definer set search_path=public as $$
  select team_id from public.phccl_scorer_teams where scorer_id=(select auth.uid());
$$;

-- Grant execute
revoke all on function
  public.phccl_list_registrations(text),
  public.phccl_approve_registration(uuid,text,text),
  public.phccl_reject_registration(uuid,text),
  public.phccl_assign_scorer_team(text,text),
  public.phccl_unassign_scorer_team(text,text),
  public.phccl_my_teams()
from public, anon;

grant execute on function
  public.phccl_list_registrations(text),
  public.phccl_approve_registration(uuid,text,text),
  public.phccl_reject_registration(uuid,text),
  public.phccl_assign_scorer_team(text,text),
  public.phccl_unassign_scorer_team(text,text),
  public.phccl_my_teams()
to authenticated;

-- phccl_submit_registration is intentionally callable by anon too
revoke all on function public.phccl_submit_registration(text,text,text,text,jsonb,text) from public;
grant execute on function public.phccl_submit_registration(text,text,text,text,jsonb,text) to anon, authenticated;
