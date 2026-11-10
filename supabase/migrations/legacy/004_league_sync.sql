-- local · rev 8 — private league backup for each approved scorer.
-- Run AFTER 002_live_publish.sql and 003_admin_roles.sql (needs phccl_is_scorer()).
-- Safe to re-run.
--
-- What this does
--   Teams, players, matches, tournaments and ball-by-ball events stay on the
--   scorer's device AND are upserted here, keyed by the signed-in user.
--   Viewers cannot read this table. Public live scores still use phccl_public_scores
--   after the scorer taps Go live.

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
  for select to authenticated
  using(user_id=(select auth.uid()) and public.phccl_is_scorer());

drop policy if exists "scorer inserts own league" on public.phccl_league_state;
create policy "scorer inserts own league" on public.phccl_league_state
  for insert to authenticated
  with check(user_id=(select auth.uid()) and public.phccl_is_scorer());

drop policy if exists "scorer updates own league" on public.phccl_league_state;
create policy "scorer updates own league" on public.phccl_league_state
  for update to authenticated
  using(user_id=(select auth.uid()) and public.phccl_is_scorer())
  with check(user_id=(select auth.uid()) and public.phccl_is_scorer());
