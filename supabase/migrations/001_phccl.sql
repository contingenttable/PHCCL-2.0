-- PHCCL 2.0 online schema starter. Apply manually after reviewing. 
-- Public access is read-only and limited to published match summaries.
create extension if not exists pgcrypto;
create table if not exists public.phccl_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null default 'viewer' check(role in ('viewer','scorer','admin'))
);
create table if not exists public.phccl_matches (
 id uuid primary key default gen_random_uuid(),
 team_a text not null,team_b text not null,
 status text not null default 'scheduled',published boolean not null default false,
 revision bigint not null default 0,score_snapshot jsonb not null default '{}'::jsonb,
 updated_at timestamptz not null default now()
);
create table if not exists public.phccl_events (
 id uuid primary key default gen_random_uuid(),
 match_id uuid not null references public.phccl_matches(id) on delete cascade,
 client_event_id uuid not null unique,
 revision bigint not null,
 payload jsonb not null,
 actor_id uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 unique(match_id,revision)
);
create table if not exists public.phccl_scoring_assignments (
 match_id uuid not null references public.phccl_matches(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 primary key(match_id,user_id)
);
alter table public.phccl_profiles enable row level security;
alter table public.phccl_matches enable row level security;
alter table public.phccl_events enable row level security;
alter table public.phccl_scoring_assignments enable row level security;
create policy "read published matches" on public.phccl_matches for select to anon,authenticated using (published=true);
create policy "assigned users read match" on public.phccl_matches for select to authenticated using (exists(select 1 from public.phccl_scoring_assignments s where s.match_id=id and s.user_id=(select auth.uid())));
create policy "read published events" on public.phccl_events for select to anon,authenticated using (exists(select 1 from public.phccl_matches m where m.id=match_id and m.published=true));
-- No direct insert/update/delete policies: all score writes must go through a separately audited, authenticated server RPC.
-- Do NOT create a public security-definer bypass function without strong role/rule validation.
-- Site can subscribe to public matches only after match publication is configured by a privileged backend.
