-- ═══════════════════════════════════════════════════════════════════════
-- 017 · league backup safety   (safe to run more than once)
-- Why: the app keeps the whole league (teams, players, fixtures, every ball of every match) in ONE JSON row per scorer
--      (phccl_league_state). Audit of 001-016 against the web app found:
--   1. The row was capped at 2 MB. One 12-over match is ~56 KB of ball events, so a 36-match season (28 group + QF/SF/3rd/final)
--      passes 2 MB around match 30 and the cloud backup would start failing in the knockouts. Also jsonb::text is ~10 % bigger than the
--      JSON the browser measures, and Hindi/emoji characters are 3-4 bytes, so the old client check could pass and the DB still refuse.
--   2. Every save OVERWROTE the single row: one bad / stale device (or a restored old file) destroyed the only cloud copy.
-- What changes:
--   • limit 2 MB → 12 MB (the app now checks 10 MB in bytes, so there is always headroom)
--   • phccl_league_state_history: automatic older versions (newest 8 kept per user, one every ≥ 2 h, plus one whenever a save
--     would REDUCE the number of matches / teams / players — the typical "old backup restored over new data" accident)
--   • phccl_league_history_list() / phccl_league_history_restore(id): scorers list and roll back their own versions
-- Nothing the UI already calls is changed or removed.
-- ═══════════════════════════════════════════════════════════════════════

-- 1 ── bigger payload limit
alter table public.phccl_league_state drop constraint if exists league_payload_size;
alter table public.phccl_league_state add constraint league_payload_size check (octet_length(payload::text) < 12000000);

-- 2 ── history table (private: no direct API access, only the two RPCs below)
create table if not exists public.phccl_league_state_history(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null,
  teams int not null default 0,
  players int not null default 0,
  matches int not null default 0,
  bytes int not null default 0,
  state_updated_at timestamptz,
  saved_at timestamptz not null default now()
);
create index if not exists phccl_league_hist_user on public.phccl_league_state_history(user_id, saved_at desc);
alter table public.phccl_league_state_history enable row level security;
revoke all on public.phccl_league_state_history from public, anon, authenticated;

create schema if not exists phccl_private;
revoke all on schema phccl_private from public, anon, authenticated;

create or replace function phccl_private.league_len(p jsonb, k text) returns int
language sql immutable as $$ select case when jsonb_typeof(p->k)='array' then jsonb_array_length(p->k) else 0 end $$;
revoke all on function phccl_private.league_len(jsonb,text) from public, anon, authenticated;

create or replace function phccl_private.league_keep_history() returns trigger
language plpgsql security definer set search_path=public as $$
declare last_at timestamptz; shrank boolean;
begin
  if new.payload is not distinct from old.payload then return new; end if;
  select max(saved_at) into last_at from public.phccl_league_state_history where user_id=old.user_id;
  shrank := phccl_private.league_len(new.payload,'matches') < phccl_private.league_len(old.payload,'matches')
         or phccl_private.league_len(new.payload,'teams')   < phccl_private.league_len(old.payload,'teams')
         or phccl_private.league_len(new.payload,'players') < phccl_private.league_len(old.payload,'players');
  -- never keep an empty league as a "version"
  if phccl_private.league_len(old.payload,'teams')+phccl_private.league_len(old.payload,'matches')=0 then return new; end if;
  if last_at is null or last_at < now() - interval '2 hours' or shrank then
    insert into public.phccl_league_state_history(user_id,payload,teams,players,matches,bytes,state_updated_at)
    values(old.user_id,old.payload,phccl_private.league_len(old.payload,'teams'),phccl_private.league_len(old.payload,'players'),
           phccl_private.league_len(old.payload,'matches'),octet_length(old.payload::text),old.updated_at);
    delete from public.phccl_league_state_history
     where user_id=old.user_id
       and id not in (select id from public.phccl_league_state_history where user_id=old.user_id order by saved_at desc, id desc limit 8);
  end if;
  return new;
end $$;
revoke all on function phccl_private.league_keep_history() from public, anon, authenticated;

drop trigger if exists phccl_league_keep_history on public.phccl_league_state;
create trigger phccl_league_keep_history before update on public.phccl_league_state
  for each row execute function phccl_private.league_keep_history();

-- 3 ── list / roll back (own versions only)
create or replace function public.phccl_league_history_list()
returns table(id bigint, saved_at timestamptz, teams int, players int, matches int, kb int)
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.phccl_is_scorer() then raise exception 'Scorers only' using errcode='42501'; end if;
  return query select h.id,h.saved_at,h.teams,h.players,h.matches,(h.bytes/1024)::int
    from public.phccl_league_state_history h where h.user_id=(select auth.uid()) order by h.saved_at desc, h.id desc;
end $$;

-- Puts an older version back as the live cloud copy. The CURRENT copy is kept as a new history row first, so a rollback can itself be undone.
-- payload.updatedAt is bumped so every device of this user adopts it on its next sign-in / refresh.
create or replace function public.phccl_league_history_restore(p_id bigint)
returns jsonb language plpgsql security definer set search_path=public as $$
declare h public.phccl_league_state_history; cur public.phccl_league_state; stamp timestamptz:=clock_timestamp();
begin
  if not public.phccl_is_scorer() then raise exception 'Scorers only' using errcode='42501'; end if;
  select * into h from public.phccl_league_state_history where id=p_id and user_id=(select auth.uid());
  if not found then raise exception 'That version does not exist'; end if;
  select * into cur from public.phccl_league_state where user_id=h.user_id;
  if found then
    insert into public.phccl_league_state_history(user_id,payload,teams,players,matches,bytes,state_updated_at)
    values(cur.user_id,cur.payload,phccl_private.league_len(cur.payload,'teams'),phccl_private.league_len(cur.payload,'players'),
           phccl_private.league_len(cur.payload,'matches'),octet_length(cur.payload::text),cur.updated_at);
  end if;
  insert into public.phccl_league_state(user_id,payload,updated_at)
  values(h.user_id,jsonb_set(h.payload,'{updatedAt}',to_jsonb(to_char(stamp at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))),stamp)
  on conflict(user_id) do update set payload=excluded.payload, updated_at=excluded.updated_at;
  return jsonb_build_object('restored_id',h.id,'teams',h.teams,'players',h.players,'matches',h.matches);
end $$;

revoke all on function public.phccl_league_history_list(), public.phccl_league_history_restore(bigint) from public, anon;
grant execute on function public.phccl_league_history_list(), public.phccl_league_history_restore(bigint) to authenticated;

analyze public.phccl_league_state_history;
