-- PHCCL 2.0 live score publishing. Run as project owner in Supabase SQL editor.
-- Public users can SELECT only published match snapshots. Authenticated owners can publish only their own rows.
create extension if not exists pgcrypto;
create table if not exists public.phccl_public_scores (
 id uuid primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 published boolean not null default false,
 score_snapshot jsonb not null default '{}'::jsonb,
 updated_at timestamptz not null default now(),
 constraint snapshot_size_limit check (octet_length(score_snapshot::text) < 300000)
);
create index if not exists phccl_scores_public_updated on public.phccl_public_scores(updated_at desc) where published=true;
alter table public.phccl_public_scores enable row level security;
revoke all on public.phccl_public_scores from anon, authenticated;
grant select on public.phccl_public_scores to anon, authenticated;
grant insert, update on public.phccl_public_scores to authenticated;
drop policy if exists "published public scores read" on public.phccl_public_scores;
create policy "published public scores read" on public.phccl_public_scores for select to anon,authenticated using(published=true);
drop policy if exists "owner reads own scores" on public.phccl_public_scores;
create policy "owner reads own scores" on public.phccl_public_scores for select to authenticated using(owner_id=(select auth.uid()));
drop policy if exists "owner creates score" on public.phccl_public_scores;
create policy "owner creates score" on public.phccl_public_scores for insert to authenticated with check(owner_id=(select auth.uid()));
drop policy if exists "owner updates score" on public.phccl_public_scores;
create policy "owner updates score" on public.phccl_public_scores for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
-- WARNING: Scorer ownership is currently account-based, not a league-admin approval workflow.
-- For production, add admin-approved scorer assignment + server-side scoring validation and event audit.
