-- ═══════════════ 016 · FAN ZONE (predict the winner + live reactions) ═══════════════
-- Viewers can pick a winner and tap quick reactions on a published match. No account, no name, no IP is stored:
-- only a random per-device id (kept in the viewer's own browser) and the match id.
-- Tables are closed to anon/authenticated; the three SECURITY DEFINER functions below are the only door.
-- Free-plan friendly: reactions are folded into 5 counter rows per match, predictions are one row per device per match.

create table if not exists public.phccl_predictions(
  match_id uuid not null,
  voter    text not null,
  pick     text not null,
  at       timestamptz not null default now(),
  primary key (match_id, voter),
  constraint phccl_pred_voter check (voter ~ '^[A-Za-z0-9_-]{8,64}$'),
  constraint phccl_pred_pick  check (pick in ('a','b'))
);
create table if not exists public.phccl_reactions(
  match_id uuid not null,
  kind     text not null,
  n        bigint not null default 0,
  primary key (match_id, kind),
  constraint phccl_react_kind check (kind in ('four','six','wicket','clap','fire'))
);
create table if not exists public.phccl_react_rate(
  voter    text not null,
  match_id uuid not null,
  bucket   bigint not null,      -- 10-second window
  c        int not null default 0,
  primary key (voter, match_id, bucket)
);

alter table public.phccl_predictions enable row level security;
alter table public.phccl_reactions   enable row level security;
alter table public.phccl_react_rate  enable row level security;
revoke all on public.phccl_predictions, public.phccl_reactions, public.phccl_react_rate from anon, authenticated;

-- One read: {a, b, mine, react:{four:n,…}}  (p_voter optional -> mine is null)
create or replace function public.phccl_fan_stats(p_match uuid, p_voter text default null) returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object(
    'a',    (select count(*)::int from public.phccl_predictions where match_id=p_match and pick='a'),
    'b',    (select count(*)::int from public.phccl_predictions where match_id=p_match and pick='b'),
    'mine', (select pick from public.phccl_predictions where match_id=p_match and voter=p_voter),
    'react',coalesce((select jsonb_object_agg(kind,n) from public.phccl_reactions where match_id=p_match),'{}'::jsonb));
$$;

-- Pick a winner ('a' = first team, 'b' = second). Allowed on a published match until it is completed; can be changed until then.
create or replace function public.phccl_fan_predict(p_match uuid, p_voter text, p_pick text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare st text;
begin
  if p_voter is null or p_voter !~ '^[A-Za-z0-9_-]{8,64}$' then raise exception 'Invalid device'; end if;
  if p_pick is null or p_pick not in ('a','b') then raise exception 'Invalid pick'; end if;
  select score_snapshot->>'status' into st from public.phccl_public_scores where id=p_match and published=true;
  if not found then raise exception 'Match not found'; end if;
  if st = 'completed' then raise exception 'Match is over'; end if;
  insert into public.phccl_predictions(match_id,voter,pick) values (p_match,p_voter,p_pick)
    on conflict (match_id,voter) do update set pick=excluded.pick, at=now();
  return public.phccl_fan_stats(p_match,p_voter);
end $$;

-- Tap reactions (batched client-side). At most 30 taps per device per match per 10 seconds.
create or replace function public.phccl_fan_react(p_match uuid, p_voter text, p_kind text, p_count int default 1) returns jsonb
language plpgsql security definer set search_path=public as $$
declare b bigint := floor(extract(epoch from now())/10)::bigint; k int := greatest(1,least(coalesce(p_count,1),10)); used int;
begin
  if p_voter is null or p_voter !~ '^[A-Za-z0-9_-]{8,64}$' then raise exception 'Invalid device'; end if;
  if p_kind is null or p_kind not in ('four','six','wicket','clap','fire') then raise exception 'Invalid reaction'; end if;
  if not exists(select 1 from public.phccl_public_scores where id=p_match and published=true) then raise exception 'Match not found'; end if;
  insert into public.phccl_react_rate(voter,match_id,bucket,c) values (p_voter,p_match,b,0) on conflict do nothing;
  select c into used from public.phccl_react_rate where voter=p_voter and match_id=p_match and bucket=b for update;
  if used + k > 30 then raise exception 'Slow down'; end if;
  update public.phccl_react_rate set c=c+k where voter=p_voter and match_id=p_match and bucket=b;
  insert into public.phccl_reactions(match_id,kind,n) values (p_match,p_kind,k)
    on conflict (match_id,kind) do update set n=public.phccl_reactions.n+k;
  if random() < 0.02 then delete from public.phccl_react_rate where bucket < b - 30; end if;
  return public.phccl_fan_stats(p_match,p_voter);
end $$;

revoke all on function public.phccl_fan_stats(uuid,text)               from public;
revoke all on function public.phccl_fan_predict(uuid,text,text)        from public;
revoke all on function public.phccl_fan_react(uuid,text,text,int)      from public;
grant execute on function public.phccl_fan_stats(uuid,text)            to anon, authenticated;
grant execute on function public.phccl_fan_predict(uuid,text,text)     to anon, authenticated;
grant execute on function public.phccl_fan_react(uuid,text,text,int)   to anon, authenticated;
