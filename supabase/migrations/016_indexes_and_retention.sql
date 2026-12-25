-- ═══════════════════════════════════════════════════════════════════════
-- 016 · indexes + retention   (safe to run more than once; changes no data the app reads)
-- Found by auditing the 001-015 schema against the web app:
--   1. Foreign keys that the app filters / joins on had no index (Postgres does not create one automatically).
--   2. Expired toss links, old invites and very old log rows were never removed.
-- Nothing is dropped from the app's API: every function the UI calls is left exactly as it is.
-- Run on top of 001-015 (or it is already inside setup_all.sql).
-- ═══════════════════════════════════════════════════════════════════════

-- 1 ── indexes on columns that RLS policies / RPCs look rows up by
create index if not exists phccl_scores_owner        on public.phccl_public_scores(owner_id);
create index if not exists phccl_assign_tournament   on public.phccl_match_assignments(tournament_id) where tournament_id is not null;
create index if not exists phccl_staff_tournament    on public.phccl_tournament_staff(tournament_id);
create index if not exists phccl_invites_match       on public.phccl_scorer_invites(match_id);
create index if not exists phccl_nominees_user       on public.phccl_team_nominees(user_id);

-- 2 ── retention: remove rows that can no longer matter. Match events / scores / teams are NEVER touched.
create schema if not exists phccl_private;
revoke all on schema phccl_private from public, anon, authenticated;

create or replace function phccl_private.purge_stale() returns jsonb
language plpgsql security definer set search_path=public as $$
declare a int; b int; c int; d int;
begin
  -- toss links expire after a day; keep a week for support questions
  delete from public.phccl_toss_tokens   where expires_at < now() - interval '7 days';             get diagnostics a = row_count;
  -- scorer invites: expired / revoked / used long ago
  delete from public.phccl_scorer_invites
   where coalesce(revoked_at, used_at, expires_at) < now() - interval '30 days';                    get diagnostics b = row_count;
  -- admin audit log: keep two years
  delete from public.phccl_admin_log     where at < now() - interval '730 days';                   get diagnostics c = row_count;
  -- daily "peak online" counter: keep two years
  delete from public.phccl_presence_peak where day < (now() at time zone 'Asia/Kolkata')::date - 730; get diagnostics d = row_count;
  return jsonb_build_object('toss_tokens',a,'invites',b,'admin_log',c,'presence_peak',d);
end $$;
revoke all on function phccl_private.purge_stale() from public, anon, authenticated;

-- run it once a day at 03:30 IST (22:00 UTC) if pg_cron is enabled; otherwise run by hand:  select phccl_private.purge_stale();
do $$ begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname='phccl-purge-stale';
    perform cron.schedule('phccl-purge-stale','0 22 * * *','select phccl_private.purge_stale()');
  end if;
exception when others then raise notice 'pg_cron not configured: %', sqlerrm;
end $$;

analyze;
