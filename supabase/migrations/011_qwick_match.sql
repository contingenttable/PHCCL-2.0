-- PHCCL 011 — Qwick Match 2.0: Smart Toss, delegated scorers, scorer settings, backup scorer, event log.
-- Run AFTER 001…010. Safe to re-run. Re-run this file LAST (its grant block is order-proof, like 006 and 010).
--
-- WHAT IS NEW
--   1. Roles        phccl_tournaments + phccl_tournament_staff  → "Match Coordinator" and per-tournament "Tournament Admin".
--                   Global `admin` keeps meaning "admin of every tournament". Nothing is altered in phccl_roles.
--   2. Open matches a match can be registered with no scorer (claim_status='open'); scorers claim it (trust tiers) or an
--                   invite link / QR assigns it. Team nominees (primary / backup) are stored per team.
--   3. Smart Toss   phccl_match_toss: window, caller rule, server-side coin (gen_random_bytes), remote links, auto-toss.
--   4. Settings     per-match rules + scorer permissions (jsonb, validated, capped by a league ceiling).
--   5. Backup       backup_scorer_id, stale-session takeover, request / hand control.
--   6. Event log    phccl_match_events: append-only, idempotent by (match_id, seq) → lossless takeover.
--   7. Repair       phccl_repair_match_setup fixes rows registered with an empty setup (010's backfill created them);
--                   phccl_register_match now refuses a setup without both teams.
--
-- SECURITY MODEL (same as 010): every table is private (RLS on, no grants); every read/write goes through a
-- security-definer function that checks the caller. The only functions an anonymous visitor may run are
-- phccl_submit_registration (006) and the two token functions phccl_toss_by_token / phccl_toss_status_by_token, which are
-- protected by a 192-bit random token whose hash is the only thing stored. Scorer *permission toggles* are enforced by the
-- scorer app and audited; the database enforces WHO may write, not whether a ball edit was allowed.
create extension if not exists pgcrypto;
create schema if not exists phccl_private;
revoke all on schema phccl_private from public, anon, authenticated;

-- ═══ 0. settings: more keys, typed validation ══════════════════════════════════════════════════════════════
create or replace function public.phccl_setting(p_key text) returns jsonb
language sql stable security definer set search_path=public as $$
  select coalesce((select value from public.phccl_settings where key=p_key),
    case p_key
      when 'require_scorer_assignment' then 'true'::jsonb
      when 'scorers_may_self_assign'   then 'true'::jsonb
      when 'lock_completed_matches'    then 'true'::jsonb
      when 'session_ttl_seconds'       then '90'::jsonb
      when 'toss_open_min'             then '30'::jsonb
      when 'toss_grace_min'            then '0'::jsonb
      when 'toss_caller'               then '"visitor"'::jsonb
      when 'toss_elect_min'            then '10'::jsonb
      when 'auto_toss_policy'          then '"virtual_flip"'::jsonb
      when 'default_scorer_mode'       then '"home_nominee"'::jsonb
      when 'claim_close_min'           then '60'::jsonb
      when 'release_free_hours'        then '12'::jsonb
      when 'trust_trusted_min'         then '3'::jsonb
      when 'trust_senior_min'          then '15'::jsonb
      when 'probation_max_open'        then '1'::jsonb
      when 'trusted_max_open'          then '2'::jsonb
      when 'senior_max_open'           then '5'::jsonb
      when 'perm_ceiling'              then '{"editPastBalls":"any","overrideUmpire":"reason","retireHurt":true,"retireOut":true,"outOfOrderBowler":"warn"}'::jsonb
    end)
$$;

create or replace function public.phccl_get_settings() returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_object_agg(k, public.phccl_setting(k)) from unnest(array[
    'require_scorer_assignment','scorers_may_self_assign','lock_completed_matches','session_ttl_seconds',
    'toss_open_min','toss_grace_min','toss_caller','toss_elect_min','auto_toss_policy','default_scorer_mode',
    'claim_close_min','release_free_hours','trust_trusted_min','trust_senior_min','probation_max_open','trusted_max_open',
    'senior_max_open','perm_ceiling']) k
$$;

create or replace function public.phccl_set_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path=public,auth as $$
declare lo int; hi int; n numeric;
begin
  if not public.phccl_is_super_admin() then raise exception 'Super Admins only' using errcode='42501'; end if;
  if p_key in ('require_scorer_assignment','scorers_may_self_assign','lock_completed_matches') then
    if jsonb_typeof(p_value)<>'boolean' then raise exception '% must be on or off',p_key; end if;
  elsif p_key in ('session_ttl_seconds','toss_open_min','toss_grace_min','toss_elect_min','claim_close_min','release_free_hours',
                  'trust_trusted_min','trust_senior_min','probation_max_open','trusted_max_open','senior_max_open') then
    select a,b into lo,hi from (values
      ('session_ttl_seconds',30,600),('toss_open_min',0,1440),('toss_grace_min',0,30),('toss_elect_min',2,30),
      ('claim_close_min',0,1440),('release_free_hours',0,168),('trust_trusted_min',1,100),('trust_senior_min',1,500),
      ('probation_max_open',1,20),('trusted_max_open',1,20),('senior_max_open',1,50)) t(k,a,b) where k=p_key;
    if jsonb_typeof(p_value)<>'number' then raise exception '% must be a number',p_key; end if;
    n:=(p_value#>>'{}')::numeric;
    if n<>trunc(n) or n not between lo and hi then raise exception '% must be a whole number from % to %',p_key,lo,hi; end if;
  elsif p_key='toss_caller' then
    if p_value#>>'{}' not in ('home','visitor','either') then raise exception 'toss_caller must be home, visitor or either'; end if;
  elsif p_key='auto_toss_policy' then
    if p_value#>>'{}' not in ('virtual_flip','home_bats','visitor_bats') then raise exception 'auto_toss_policy must be virtual_flip, home_bats or visitor_bats'; end if;
  elsif p_key='default_scorer_mode' then
    if p_value#>>'{}' not in ('home_nominee','either_nominee','open_queue') then raise exception 'default_scorer_mode must be home_nominee, either_nominee or open_queue'; end if;
  elsif p_key='perm_ceiling' then
    perform phccl_private.check_permissions(p_value,null);
  else raise exception 'Unknown setting %',p_key; end if;
  insert into public.phccl_settings(key,value,updated_by,updated_at) values(p_key,p_value,(select auth.uid()),now())
  on conflict(key) do update set value=excluded.value, updated_by=excluded.updated_by, updated_at=now();
  perform public.phccl_log('setting',p_key,p_value::text);
end $$;

-- ═══ 1. validators for rules and permissions (private) ═════════════════════════════════════════════════════
create or replace function phccl_private.perm_rank(p text) returns int language sql immutable as $$
  select case p when 'off' then 0 when 'over' then 1 when 'any' then 2 when 'reason' then 1 when 'warn' then 1 else 0 end $$;

-- p: permissions object. ceiling: league ceiling object or null (when validating the ceiling itself)
create or replace function phccl_private.check_permissions(p jsonb, ceiling jsonb) returns void
language plpgsql immutable as $$
declare k text; v jsonb;
begin
  if p is null or jsonb_typeof(p)<>'object' then raise exception 'Permissions must be an object'; end if;
  for k,v in select * from jsonb_each(p) loop
    if k='editPastBalls' then
      if v#>>'{}' not in ('off','over','any') then raise exception 'editPastBalls must be off, over or any'; end if;
      if ceiling is not null and phccl_private.perm_rank(v#>>'{}')>phccl_private.perm_rank(ceiling->>'editPastBalls') then
        raise exception 'editPastBalls is above the league ceiling (%)',ceiling->>'editPastBalls'; end if;
    elsif k='overrideUmpire' then
      if v#>>'{}' not in ('off','reason') then raise exception 'overrideUmpire must be off or reason'; end if;
      if ceiling is not null and phccl_private.perm_rank(v#>>'{}')>phccl_private.perm_rank(ceiling->>'overrideUmpire') then
        raise exception 'overrideUmpire is above the league ceiling (%)',ceiling->>'overrideUmpire'; end if;
    elsif k='outOfOrderBowler' then
      if v#>>'{}' not in ('off','warn') then raise exception 'outOfOrderBowler must be off or warn'; end if;
      if ceiling is not null and phccl_private.perm_rank(v#>>'{}')>phccl_private.perm_rank(ceiling->>'outOfOrderBowler') then
        raise exception 'outOfOrderBowler is above the league ceiling'; end if;
    elsif k in ('retireHurt','retireOut') then
      if jsonb_typeof(v)<>'boolean' then raise exception '% must be true or false',k; end if;
      if ceiling is not null and v='true'::jsonb and coalesce(ceiling->>k,'true')='false' then raise exception '% is switched off for the whole league',k; end if;
    else raise exception 'Unknown permission %',k; end if;
  end loop;
end $$;

create or replace function phccl_private.check_rules(r jsonb) returns void
language plpgsql immutable as $$
declare k text; v jsonb; ov int; e jsonb; prev int:=0; so jsonb;
begin
  if r is null or jsonb_typeof(r)<>'object' then raise exception 'Rules must be an object'; end if;
  ov:=coalesce((r->>'overs')::int,10);
  for k,v in select * from jsonb_each(r) loop
    if k='overs' then if jsonb_typeof(v)<>'number' or (v#>>'{}')::numeric<>trunc((v#>>'{}')::numeric) or (v#>>'{}')::int not between 1 and 99 then raise exception 'overs must be 1–99'; end if;
    elsif k='ballsPerOver' then if jsonb_typeof(v)<>'number' or (v#>>'{}')::int not between 1 and 12 then raise exception 'ballsPerOver must be 1–12'; end if;
    elsif k='maxWickets' then if jsonb_typeof(v)<>'number' or (v#>>'{}')::int not between 1 and 14 then raise exception 'maxWickets must be 1–14'; end if;
    elsif k='maxOversPerBowler' then if v<>'null'::jsonb and (jsonb_typeof(v)<>'number' or (v#>>'{}')::int not between 1 and 99) then raise exception 'maxOversPerBowler must be 1–99 or empty'; end if;
    elsif k in ('wideRuns','noBallRuns') then if jsonb_typeof(v)<>'number' or (v#>>'{}')::int not between 1 and 5 then raise exception '% must be 1–5 (a wide or no-ball always costs at least one run)',k; end if;
    elsif k='freeHit' then if jsonb_typeof(v)<>'boolean' then raise exception 'freeHit must be true or false'; end if;
    elsif k='powerplay' then
      if jsonb_typeof(v)<>'array' or jsonb_array_length(v)>4 then raise exception 'powerplay is a list of at most 4 phases'; end if;
      for e in select * from jsonb_array_elements(v) loop
        if jsonb_typeof(e)<>'object' or (e->>'from') !~ '^\d{1,2}$' or (e->>'to') !~ '^\d{1,2}$' then raise exception 'each powerplay phase needs whole-number from and to overs'; end if;
        if (e->>'from')::int<1 or (e->>'to')::int<(e->>'from')::int or (e->>'to')::int>ov then raise exception 'powerplay phases must sit inside the innings (1–%)',ov; end if;
        if (e->>'from')::int<=prev then raise exception 'powerplay phases must not overlap'; end if;
        prev:=(e->>'to')::int;
        if length(coalesce(e->>'label',''))>24 then raise exception 'powerplay label is too long'; end if;
      end loop;
    elsif k='superOver' then
      so:=v;
      if jsonb_typeof(so)<>'object' then raise exception 'superOver must be an object'; end if;
      if jsonb_typeof(so->'enabled')<>'boolean' then raise exception 'superOver.enabled must be true or false'; end if;
      if so?'overs' and ((so->>'overs')::int not between 1 and 5) then raise exception 'superOver.overs must be 1–5'; end if;
      if so?'maxWickets' and ((so->>'maxWickets')::int not between 1 and 10) then raise exception 'superOver.maxWickets must be 1–10'; end if;
      if so?'tie' and (so->>'tie') not in ('boundaries','repeat','share') then raise exception 'superOver.tie must be boundaries, repeat or share'; end if;
    else raise exception 'Unknown rule %',k; end if;
  end loop;
end $$;

-- is p_setup a usable setup (both teams present, with a name)?
create or replace function phccl_private.setup_ok(p_setup jsonb) returns boolean language sql immutable as $$
  select p_setup is not null and jsonb_typeof(p_setup)='object'
     and jsonb_typeof(p_setup->'battingFirst')='object' and jsonb_typeof(p_setup->'bowlingFirst')='object'
     and length(trim(coalesce(p_setup#>>'{battingFirst,name}','')))>0 and length(trim(coalesce(p_setup#>>'{bowlingFirst,name}','')))>0
$$;

-- ═══ 2. tournaments + staff ════════════════════════════════════════════════════════════════════════════════
create table if not exists public.phccl_tournaments(
  id text primary key check (length(id) between 1 and 64),
  name text not null default '' check (length(name)<=80),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now());
alter table public.phccl_tournaments enable row level security;
revoke all on public.phccl_tournaments from anon, authenticated;

create table if not exists public.phccl_tournament_staff(
  user_id uuid not null references auth.users(id) on delete cascade,
  tournament_id text not null references public.phccl_tournaments(id) on delete cascade,
  role text not null check (role in ('tournament_admin','match_coordinator')),
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key(user_id,tournament_id));
alter table public.phccl_tournament_staff enable row level security;
revoke all on public.phccl_tournament_staff from anon, authenticated;

-- ═══ 3. match assignments: new columns ═════════════════════════════════════════════════════════════════════
alter table public.phccl_match_assignments
  add column if not exists tournament_id text references public.phccl_tournaments(id) on delete set null,
  add column if not exists scheduled_at timestamptz,
  add column if not exists backup_scorer_id uuid references auth.users(id) on delete set null,
  add column if not exists claim_status text not null default 'assigned',
  add column if not exists claim_requested_by uuid references auth.users(id) on delete set null,
  add column if not exists control_request_by uuid references auth.users(id) on delete set null,
  add column if not exists control_request_at timestamptz,
  add column if not exists rules jsonb not null default '{}'::jsonb,
  add column if not exists permissions jsonb not null default '{}'::jsonb;
do $$ begin
  if not exists(select 1 from pg_constraint where conrelid='public.phccl_match_assignments'::regclass and conname='phccl_assign_claim_status') then
    alter table public.phccl_match_assignments add constraint phccl_assign_claim_status check (claim_status in ('assigned','open','requested'));
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.phccl_match_assignments'::regclass and conname='phccl_assign_cfg_size') then
    alter table public.phccl_match_assignments add constraint phccl_assign_cfg_size check (octet_length(rules::text)<4000 and octet_length(permissions::text)<2000);
  end if;
end $$;
create index if not exists phccl_assign_open on public.phccl_match_assignments(scheduled_at) where claim_status in ('open','requested') and status='scheduled';
create index if not exists phccl_assign_backup on public.phccl_match_assignments(backup_scorer_id) where status in ('scheduled','live');

-- caller's rank in a tournament: 3 super/global admin · 2 tournament admin · 1 coordinator · 0 none
create or replace function phccl_private.t_rank(p_tournament text) returns int
language sql stable security definer set search_path=public as $$
  select case when public.phccl_is_admin() then 3
              else coalesce((select case role when 'tournament_admin' then 2 else 1 end from public.phccl_tournament_staff
                              where user_id=(select auth.uid()) and tournament_id=p_tournament),0) end
$$;

-- may the caller coordinate this match? (global admin, tournament staff, the match creator, or Team Admin of a playing team)
create or replace function phccl_private.can_manage(a public.phccl_match_assignments) returns boolean
language sql stable security definer set search_path=public as $$
  select coalesce(public.phccl_is_admin() or coalesce(($1).created_by=(select auth.uid()),false) or public.phccl_ta_of_match(($1).setup)
      or (($1).tournament_id is not null and phccl_private.t_rank(($1).tournament_id)>=1),false)
$$;
-- stricter: staff only (no creator / Team Admin) — for approvals and role changes
create or replace function phccl_private.is_coordinator(a public.phccl_match_assignments) returns boolean
language sql stable security definer set search_path=public as $$
  select public.phccl_is_admin() or (($1).tournament_id is not null and phccl_private.t_rank(($1).tournament_id)>=1)
$$;

create or replace function public.phccl_set_tournament_staff(p_tournament_id text, p_tournament_name text, p_email text, p_role text default null) returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); tid uuid; tconf timestamptz; em text:=lower(trim(coalesce(p_email,''))); rk int;
begin
  if uid is null then raise exception 'Sign in first' using errcode='42501'; end if;
  if coalesce(p_tournament_id,'')='' then raise exception 'Tournament id required'; end if;
  insert into public.phccl_tournaments(id,name,created_by) values(left(p_tournament_id,64),left(coalesce(p_tournament_name,''),80),uid)
  on conflict(id) do update set name=case when public.phccl_tournaments.name='' then excluded.name else public.phccl_tournaments.name end;
  rk:=phccl_private.t_rank(p_tournament_id);
  if p_role is not null and p_role not in ('tournament_admin','match_coordinator') then raise exception 'Unknown tournament role'; end if;
  -- Tournament Admins may appoint coordinators; only global Admins appoint Tournament Admins
  if rk<2 or (p_role='tournament_admin' and rk<3) then raise exception 'Not allowed to grant that role in this tournament' using errcode='42501'; end if;
  select id,email_confirmed_at into tid,tconf from auth.users where lower(email)=em;
  if tid is null then raise exception 'No account with that e-mail'; end if;
  if p_role is null then
    delete from public.phccl_tournament_staff where user_id=tid and tournament_id=p_tournament_id;
    perform public.phccl_log('tournament_staff_remove',em,p_tournament_id);
    return;
  end if;
  if tconf is null then raise exception 'That account has not confirmed its e-mail yet'; end if;
  if not exists(select 1 from public.phccl_roles where user_id=tid and role in ('scorer','team_admin','admin','super_admin')) then
    raise exception 'That account is not a Scorer — grant it the Scorer role first'; end if;
  insert into public.phccl_tournament_staff(user_id,tournament_id,role,granted_by) values(tid,p_tournament_id,p_role,uid)
  on conflict(user_id,tournament_id) do update set role=excluded.role, granted_by=excluded.granted_by;
  perform public.phccl_log('tournament_staff',em,p_tournament_id||' → '||p_role);
end $$;

create or replace function public.phccl_my_tournament_roles() returns table(tournament_id text, tournament_name text, role text)
language sql stable security definer set search_path=public as $$
  select s.tournament_id,t.name,s.role from public.phccl_tournament_staff s join public.phccl_tournaments t on t.id=s.tournament_id
   where s.user_id=(select auth.uid())
$$;

-- ═══ 4. registering a match (replaces 010's; refuses an empty setup, allows an open match) ═════════════════
drop function if exists public.phccl_register_match(uuid,text,jsonb,text,text,text,int);
create or replace function public.phccl_register_match(p_match_id uuid, p_scorer_email text, p_setup jsonb default '{}'::jsonb,
  p_title text default '', p_team_a text default '', p_team_b text default '', p_overs int default null,
  p_scheduled_at timestamptz default null, p_tournament_id text default '', p_tournament_name text default '', p_open boolean default false) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); em text:=lower(trim(coalesce(p_scorer_email,''))); tid uuid; tconf timestamptz;
  adm boolean:=public.phccl_is_admin(); ta boolean; selfok boolean:=public.phccl_setting('scorers_may_self_assign')='true'::jsonb;
  open_m boolean:=coalesce(p_open,false) or em=''; trn text:=nullif(left(coalesce(p_tournament_id,''),64),''); coord boolean:=false;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  if p_match_id='00000000-0000-0000-0000-000000000002'::uuid then raise exception 'Reserved id' using errcode='42501'; end if;
  if p_setup is null or jsonb_typeof(p_setup)<>'object' then p_setup:='{}'::jsonb; end if;
  if octet_length(p_setup::text)>=100000 then raise exception 'Match setup is too large'; end if;
  if not phccl_private.setup_ok(p_setup) then raise exception 'This match has no team details — both teams are required to register it'; end if;
  if p_overs is not null and p_overs not between 1 and 99 then raise exception 'Overs must be 1–99'; end if;
  if trn is not null then
    insert into public.phccl_tournaments(id,name,created_by) values(trn,left(coalesce(p_tournament_name,''),80),uid)
    on conflict(id) do update set name=case when public.phccl_tournaments.name='' then excluded.name else public.phccl_tournaments.name end;
    coord:=phccl_private.t_rank(trn)>=1;
  end if;
  ta:=public.phccl_ta_of_match(p_setup);
  if open_m then
    tid:=null;
  else
    select id,email_confirmed_at into tid,tconf from auth.users where lower(email)=em;
    if tid is null then raise exception 'No account with that e-mail'; end if;
    if tconf is null then raise exception 'That account has not confirmed its e-mail yet'; end if;
    if not exists(select 1 from public.phccl_roles where user_id=tid and role in ('scorer','team_admin','admin','super_admin')) then
      raise exception 'That account is not a Scorer — grant it the Scorer role first'; end if;
    if tid=uid then
      if not (adm or ta or coord or selfok) then raise exception 'Self-assignment is switched off — ask an Admin or the Team Admin to assign you' using errcode='42501'; end if;
    elsif not (adm or ta or coord) then
      raise exception 'Only an Admin, a Match Coordinator or the Team Admin of a playing team can assign another scorer' using errcode='42501';
    end if;
  end if;
  insert into public.phccl_match_assignments(match_id,created_by,scorer_id,title,team_a,team_b,overs,setup,scheduled_at,tournament_id,claim_status)
  values(p_match_id,uid,tid,left(coalesce(p_title,''),120),left(coalesce(p_team_a,''),60),left(coalesce(p_team_b,''),60),p_overs,p_setup,p_scheduled_at,trn,
         case when open_m then 'open' else 'assigned' end)
  on conflict(match_id) do nothing;
  if not found then raise exception 'This match is already registered — use Change scorer instead'; end if;
  perform public.phccl_log(case when open_m then 'match_open' else 'match_assign' end,case when open_m then '' else em end,
    p_match_id::text||' '||left(coalesce(p_team_a,''),40)||' v '||left(coalesce(p_team_b,''),40));
  return jsonb_build_object('match_id',p_match_id,'scorer',case when open_m then null else em end,'open',open_m);
end $$;

create or replace function public.phccl_repair_match_setup(p_match_id uuid, p_setup jsonb) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype; uid uuid:=(select auth.uid());
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not (phccl_private.can_manage(a) or coalesce(a.scorer_id=uid,false)) then raise exception 'Only the creator, the scorer, a Coordinator or an Admin can repair a match' using errcode='42501'; end if;
  if a.status in ('completed','cancelled') then raise exception 'This match is %',a.status; end if;
  if p_setup is null or jsonb_typeof(p_setup)<>'object' or octet_length(p_setup::text)>=100000 then raise exception 'Invalid setup'; end if;
  if not phccl_private.setup_ok(p_setup) then raise exception 'The setup still has no team details'; end if;
  update public.phccl_match_assignments set setup=p_setup, updated_at=now() where match_id=p_match_id;
  perform public.phccl_log('match_repair',p_match_id::text,'setup rebuilt');
  return jsonb_build_object('match_id',p_match_id,'repaired',true);
end $$;

-- ═══ 5. team nominees (primary / backup scorer per team) ═══════════════════════════════════════════════════
create table if not exists public.phccl_team_nominees(
  team_id text not null check (length(team_id) between 1 and 64),
  slot text not null check (slot in ('primary','backup')),
  user_id uuid not null references auth.users(id) on delete cascade,
  set_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key(team_id,slot));
alter table public.phccl_team_nominees enable row level security;
revoke all on public.phccl_team_nominees from anon, authenticated;

create or replace function public.phccl_nominate_scorer(p_team_id text, p_email text, p_slot text default 'primary') returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); em text:=lower(trim(coalesce(p_email,''))); tid uuid; tconf timestamptz;
begin
  if uid is null then raise exception 'Sign in first' using errcode='42501'; end if;
  if p_slot not in ('primary','backup') then raise exception 'Slot must be primary or backup'; end if;
  if coalesce(p_team_id,'')='' then raise exception 'Team required'; end if;
  if not (public.phccl_is_admin() or public.phccl_owns_team(p_team_id)) then
    raise exception 'Only an Admin or the Team Admin of that team can nominate its scorer' using errcode='42501'; end if;
  if em='' then
    delete from public.phccl_team_nominees where team_id=p_team_id and slot=p_slot;
    perform public.phccl_log('team_nominee_clear',p_team_id,p_slot); return;
  end if;
  select id,email_confirmed_at into tid,tconf from auth.users where lower(email)=em;
  if tid is null then raise exception 'No account with that e-mail'; end if;
  if tconf is null then raise exception 'That account has not confirmed its e-mail yet'; end if;
  if not exists(select 1 from public.phccl_roles where user_id=tid and role in ('scorer','team_admin','admin','super_admin')) then
    raise exception 'That account is not a Scorer — grant it the Scorer role first'; end if;
  if exists(select 1 from public.phccl_team_nominees where team_id=p_team_id and user_id=tid and slot<>p_slot) then
    raise exception 'The same person cannot be both primary and backup'; end if;
  insert into public.phccl_team_nominees(team_id,slot,user_id,set_by) values(p_team_id,p_slot,tid,uid)
  on conflict(team_id,slot) do update set user_id=excluded.user_id,set_by=excluded.set_by,created_at=now();
  insert into public.phccl_team_scorers(user_id,team_id,team_role) values(tid,p_team_id,'scorer') on conflict do nothing;
  perform public.phccl_log('team_nominee',em,p_team_id||' '||p_slot);
end $$;

create or replace function public.phccl_team_nominees_get(p_team_ids text[]) returns table(team_id text, slot text, email text)
language sql stable security definer set search_path=public,auth as $$
  select n.team_id,n.slot,u.email::text from public.phccl_team_nominees n join auth.users u on u.id=n.user_id
   where public.phccl_is_scorer() and n.team_id=any(coalesce(p_team_ids,'{}'::text[]))
$$;

-- ═══ 6. trust tiers + claim queue ══════════════════════════════════════════════════════════════════════════
create table if not exists public.phccl_scorer_stats(
  user_id uuid primary key references auth.users(id) on delete cascade,
  completed int not null default 0,
  abandoned int not null default 0,
  late_releases int not null default 0,
  senior_granted boolean not null default false,
  updated_at timestamptz not null default now());
alter table public.phccl_scorer_stats enable row level security;
revoke all on public.phccl_scorer_stats from anon, authenticated;

create or replace function phccl_private.bump(p_user uuid, p_col text) returns void
language plpgsql security definer set search_path=public as $$
begin
  if p_user is null then return; end if;
  insert into public.phccl_scorer_stats(user_id) values(p_user) on conflict do nothing;
  if p_col='completed' then update public.phccl_scorer_stats set completed=completed+1,updated_at=now() where user_id=p_user;
  elsif p_col='abandoned' then update public.phccl_scorer_stats set abandoned=abandoned+1,updated_at=now() where user_id=p_user;
  elsif p_col='late' then update public.phccl_scorer_stats set late_releases=late_releases+1,updated_at=now() where user_id=p_user;
  end if;
end $$;

create or replace function phccl_private.tier(p_user uuid) returns text
language sql stable security definer set search_path=public as $$
  select case
    when s.user_id is null then 'probation'
    when s.senior_granted and s.completed>=(public.phccl_setting('trust_senior_min'))::text::int and s.abandoned=0 then 'senior'
    when s.completed>=(public.phccl_setting('trust_trusted_min'))::text::int and s.abandoned=0 then 'trusted'
    else 'probation' end
  from (select 1) x left join public.phccl_scorer_stats s on s.user_id=p_user
$$;

create or replace function phccl_private.open_count(p_user uuid) returns int
language sql stable security definer set search_path=public as $$
  select count(*)::int from public.phccl_match_assignments
   where status='scheduled' and (scorer_id=p_user or claim_requested_by=p_user) $$;

create or replace function public.phccl_my_trust() returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object('tier',phccl_private.tier(u),'completed',coalesce(s.completed,0),'abandoned',coalesce(s.abandoned,0),
    'late_releases',coalesce(s.late_releases,0),'open',phccl_private.open_count(u))
  from (select (select auth.uid()) u) x left join public.phccl_scorer_stats s on s.user_id=x.u
$$;

create or replace function public.phccl_set_scorer_tier(p_email text, p_senior boolean) returns void
language plpgsql security definer set search_path=public,auth as $$
declare tid uuid; em text:=lower(trim(coalesce(p_email,'')));
begin
  if not public.phccl_is_admin() then raise exception 'Admins only' using errcode='42501'; end if;
  select id into tid from auth.users where lower(email)=em;
  if tid is null then raise exception 'No account with that e-mail'; end if;
  insert into public.phccl_scorer_stats(user_id,senior_granted) values(tid,coalesce(p_senior,false))
  on conflict(user_id) do update set senior_granted=excluded.senior_granted,updated_at=now();
  perform public.phccl_log('scorer_tier',em,case when p_senior then 'senior granted' else 'senior removed' end);
end $$;

-- scorers see open matches; instant_ok tells the app which button to show
create or replace function public.phccl_list_open_matches(p_limit int default 60) returns table(
  match_id uuid, title text, team_a text, team_b text, overs int, scheduled_at timestamptz, tournament_id text, setup jsonb,
  claim_status text, requested_by_me boolean, claim_closes_at timestamptz, tier text, instant_ok boolean, blocked text)
language plpgsql stable security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); tr text; cap int; mine int; close_min int:=(public.phccl_setting('claim_close_min'))::text::int;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  tr:=phccl_private.tier(uid); mine:=phccl_private.open_count(uid);
  cap:=case tr when 'senior' then (public.phccl_setting('senior_max_open'))::text::int
               when 'trusted' then (public.phccl_setting('trusted_max_open'))::text::int
               else (public.phccl_setting('probation_max_open'))::text::int end;
  return query
   select a.match_id,a.title,a.team_a,a.team_b,a.overs,a.scheduled_at,a.tournament_id,a.setup,a.claim_status,(a.claim_requested_by=uid),
          case when a.scheduled_at is null then null else a.scheduled_at-make_interval(mins=>close_min) end,
          tr,
          (tr<>'probation' and mine<cap and not (coalesce(a.setup->>'stage','') in ('knockout','semi','final') and tr<>'senior')),
          case when a.claim_status='requested' and a.claim_requested_by<>uid then 'Another scorer has asked for this match'
               when a.scheduled_at is not null and a.scheduled_at-make_interval(mins=>close_min)<now() and not phccl_private.is_coordinator(a) then 'Claiming has closed for this match'
               when mine>=cap then 'You already hold '||mine||' upcoming match(es)'
               when exists(select 1 from public.phccl_player_links l where l.user_id=uid and l.team_id=any(array(select jsonb_array_elements_text(case when jsonb_typeof(a.setup->'teamIds')='array' then a.setup->'teamIds' else '[]'::jsonb end)))) then 'You play for one of these teams'
               else null end
     from public.phccl_match_assignments a
    where a.status='scheduled' and a.claim_status in ('open','requested') and a.scorer_id is null
    order by a.scheduled_at nulls last, a.created_at
    limit least(greatest(coalesce(p_limit,60),1),200);
end $$;

create or replace function public.phccl_claim_match(p_match_id uuid) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; tr text; cap int; close_min int:=(public.phccl_setting('claim_close_min'))::text::int;
  instant boolean; clash boolean; em text;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.status<>'scheduled' then raise exception 'This match is %, it can no longer be claimed',a.status; end if;
  if a.scorer_id is not null or a.claim_status='assigned' then raise exception 'This match already has a scorer'; end if;
  if a.claim_status='requested' and a.claim_requested_by is distinct from uid then raise exception 'Another scorer has already asked for this match'; end if;
  if a.claim_requested_by=uid then raise exception 'You have already asked for this match'; end if;
  if a.scheduled_at is not null and a.scheduled_at-make_interval(mins=>close_min)<now() and not phccl_private.is_coordinator(a) then
    raise exception 'Claiming closed % minutes before the start — ask a Coordinator',close_min; end if;
  if exists(select 1 from public.phccl_player_links l where l.user_id=uid and l.team_id=any(array(select jsonb_array_elements_text(case when jsonb_typeof(a.setup->'teamIds')='array' then a.setup->'teamIds' else '[]'::jsonb end)))) then
    raise exception 'You play for one of these teams, so you cannot score this match'; end if;
  if a.scheduled_at is not null then
    select exists(select 1 from public.phccl_match_assignments o where o.match_id<>a.match_id and o.status in ('scheduled','live') and o.scorer_id=uid
       and o.scheduled_at is not null and abs(extract(epoch from (o.scheduled_at-a.scheduled_at)))<3*3600) into clash;
    if clash then raise exception 'You already score another match within 3 hours of this one'; end if;
  end if;
  tr:=phccl_private.tier(uid);
  cap:=case tr when 'senior' then (public.phccl_setting('senior_max_open'))::text::int
               when 'trusted' then (public.phccl_setting('trusted_max_open'))::text::int
               else (public.phccl_setting('probation_max_open'))::text::int end;
  if phccl_private.open_count(uid)>=cap then raise exception 'Your % tier allows % upcoming match(es) at a time',tr,cap; end if;
  instant:=tr<>'probation' and not (coalesce(a.setup->>'stage','') in ('knockout','semi','final') and tr<>'senior');
  select lower(email) into em from auth.users where id=uid;
  if instant then
    update public.phccl_match_assignments set scorer_id=uid, claim_status='assigned', claim_requested_by=null, assigned_at=now(), updated_at=now(), session_id=null, session_at=null where match_id=p_match_id;
    perform public.phccl_log('match_claim',em,p_match_id::text||' instant ('||tr||')');
    return jsonb_build_object('match_id',p_match_id,'status','assigned','tier',tr);
  end if;
  update public.phccl_match_assignments set claim_status='requested', claim_requested_by=uid, updated_at=now() where match_id=p_match_id;
  perform public.phccl_log('match_claim_request',em,p_match_id::text||' ('||tr||')');
  return jsonb_build_object('match_id',p_match_id,'status','requested','tier',tr);
end $$;

create or replace function public.phccl_list_claim_requests() returns table(
  match_id uuid, title text, scheduled_at timestamptz, requester_email text, tier text, completed int)
language sql stable security definer set search_path=public,auth as $$
  select a.match_id,a.title,a.scheduled_at,u.email::text,phccl_private.tier(a.claim_requested_by),coalesce(s.completed,0)
    from public.phccl_match_assignments a join auth.users u on u.id=a.claim_requested_by
    left join public.phccl_scorer_stats s on s.user_id=a.claim_requested_by
   where a.claim_status='requested' and a.status='scheduled' and phccl_private.is_coordinator(a)
   order by a.scheduled_at nulls last
$$;

create or replace function public.phccl_approve_claim(p_match_id uuid, p_approve boolean, p_reason text default '') returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype; em text;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.is_coordinator(a) then raise exception 'Only an Admin or a Match Coordinator can approve a claim' using errcode='42501'; end if;
  if a.claim_status<>'requested' or a.claim_requested_by is null then raise exception 'There is no pending claim on this match'; end if;
  select lower(email) into em from auth.users where id=a.claim_requested_by;
  if coalesce(p_approve,false) then
    if not exists(select 1 from public.phccl_roles where user_id=a.claim_requested_by and role in ('scorer','team_admin','admin','super_admin')) then
      raise exception 'That account no longer has the Scorer role'; end if;
    update public.phccl_match_assignments set scorer_id=a.claim_requested_by, claim_status='assigned', claim_requested_by=null, assigned_at=now(), updated_at=now(), session_id=null, session_at=null where match_id=p_match_id;
    perform public.phccl_log('match_claim_approve',em,p_match_id::text);
    return jsonb_build_object('match_id',p_match_id,'status','assigned','scorer',em);
  end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason for declining'; end if;
  update public.phccl_match_assignments set claim_status='open', claim_requested_by=null, updated_at=now() where match_id=p_match_id;
  perform public.phccl_log('match_claim_decline',em,p_match_id::text||' — '||left(trim(p_reason),150));
  return jsonb_build_object('match_id',p_match_id,'status','open');
end $$;

create or replace function public.phccl_release_match(p_match_id uuid, p_reason text default '') returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; late boolean:=false; free_h int:=(public.phccl_setting('release_free_hours'))::text::int;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.scorer_id is distinct from uid then raise exception 'You are not the assigned scorer for this match' using errcode='42501'; end if;
  if a.status<>'scheduled' then raise exception 'A match that has started cannot be released — hand it over instead'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason'; end if;
  late:=a.scheduled_at is not null and a.scheduled_at-make_interval(hours=>free_h)<now();
  update public.phccl_match_assignments set scorer_id=null, claim_status='open', claim_requested_by=null, session_id=null, session_at=null, updated_at=now() where match_id=p_match_id;
  if late then perform phccl_private.bump(uid,'late'); end if;
  perform public.phccl_log('match_release',p_match_id::text,case when late then 'LATE — ' else '' end||left(trim(p_reason),150));
  return jsonb_build_object('match_id',p_match_id,'late',late);
end $$;

-- ═══ 7. invite links / QR ══════════════════════════════════════════════════════════════════════════════════
create table if not exists public.phccl_scorer_invites(
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.phccl_match_assignments(match_id) on delete cascade,
  token_hash text not null unique,
  slot text not null default 'primary' check (slot in ('primary','backup')),
  created_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null,
  used_by uuid references auth.users(id) on delete set null,
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now());
alter table public.phccl_scorer_invites enable row level security;
revoke all on public.phccl_scorer_invites from anon, authenticated;

create or replace function phccl_private.new_token() returns text language sql volatile as $$
  select encode(gen_random_bytes(24),'hex') $$;
create or replace function phccl_private.hash_token(p text) returns text language sql immutable as $$
  select encode(digest(coalesce(p,''),'sha256'),'hex') $$;

create or replace function public.phccl_create_invite(p_match_id uuid, p_slot text default 'primary', p_hours int default 48) returns jsonb
language plpgsql security definer set search_path=public,auth,extensions as $$
declare a public.phccl_match_assignments%rowtype; tok text; exp timestamptz; h int:=least(greatest(coalesce(p_hours,48),1),168);
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.can_manage(a) then raise exception 'Only an Admin, a Coordinator, the creator or the Team Admin can invite a scorer' using errcode='42501'; end if;
  if a.status in ('completed','cancelled') then raise exception 'This match is %',a.status; end if;
  if p_slot not in ('primary','backup') then raise exception 'Slot must be primary or backup'; end if;
  exp:=now()+make_interval(hours=>h);
  if a.scheduled_at is not null and a.scheduled_at>now() and a.scheduled_at<exp then exp:=a.scheduled_at; end if;
  update public.phccl_scorer_invites set revoked_at=now() where match_id=p_match_id and slot=p_slot and used_at is null and revoked_at is null;
  tok:=phccl_private.new_token();
  insert into public.phccl_scorer_invites(match_id,token_hash,slot,created_by,expires_at) values(p_match_id,phccl_private.hash_token(tok),p_slot,(select auth.uid()),exp);
  perform public.phccl_log('invite_create',p_match_id::text,p_slot);
  return jsonb_build_object('token',tok,'expires_at',exp,'slot',p_slot);
end $$;

create or replace function public.phccl_revoke_invites(p_match_id uuid) returns int
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype; n int;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.can_manage(a) then raise exception 'Not allowed' using errcode='42501'; end if;
  update public.phccl_scorer_invites set revoked_at=now() where match_id=p_match_id and used_at is null and revoked_at is null;
  get diagnostics n=row_count;
  perform public.phccl_log('invite_revoke',p_match_id::text,n||' link(s)');
  return n;
end $$;

create or replace function public.phccl_accept_invite(p_token text) returns jsonb
language plpgsql security definer set search_path=public,auth,extensions as $$
declare uid uuid:=(select auth.uid()); inv public.phccl_scorer_invites%rowtype; a public.phccl_match_assignments%rowtype; em text; old uuid;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Sign in with a Scorer account to accept this invite' using errcode='42501'; end if;
  select * into inv from public.phccl_scorer_invites where token_hash=phccl_private.hash_token(p_token) for update;
  if not found or inv.revoked_at is not null or inv.used_at is not null or inv.expires_at<now() then raise exception 'This invite link is not valid any more'; end if;
  select * into a from public.phccl_match_assignments where match_id=inv.match_id for update;
  if a.status in ('completed','cancelled') then raise exception 'This match is %',a.status; end if;
  select lower(email) into em from auth.users where id=uid;
  if inv.slot='primary' then
    if a.status='live' and a.scorer_id is not null and a.scorer_id<>uid then raise exception 'This match is already being scored — ask a Coordinator to hand it over'; end if;
    old:=a.scorer_id;
    update public.phccl_match_assignments set scorer_id=uid, claim_status='assigned', claim_requested_by=null, assigned_at=now(), updated_at=now(), session_id=null, session_at=null,
           backup_scorer_id=case when backup_scorer_id=uid then null else backup_scorer_id end where match_id=a.match_id;
    update public.phccl_public_scores set owner_id=uid where id=a.match_id;
  else
    if coalesce(a.scorer_id=uid,false) then raise exception 'You are already the primary scorer of this match'; end if;
    update public.phccl_match_assignments set backup_scorer_id=uid, updated_at=now() where match_id=a.match_id;
  end if;
  update public.phccl_scorer_invites set used_by=uid, used_at=now() where id=inv.id;
  perform public.phccl_log('invite_accept',em,a.match_id::text||' as '||inv.slot);
  return jsonb_build_object('match_id',a.match_id,'slot',inv.slot);
end $$;

-- ═══ 8. Smart Toss ═════════════════════════════════════════════════════════════════════════════════════════
-- Sides: 'a' = Team A = the HOME team (setup.battingFirst before the toss), 'b' = Team B = the visitor.
create table if not exists public.phccl_match_toss(
  match_id uuid primary key references public.phccl_match_assignments(match_id) on delete cascade,
  state text not null default 'pending' check (state in ('pending','done_manual','done_remote','auto','voided')),
  policy text not null default 'virtual_flip' check (policy in ('virtual_flip','home_bats','visitor_bats')),
  open_min int not null default 30 check (open_min between 0 and 1440),
  grace_min int not null default 0 check (grace_min between 0 and 30),
  caller text not null default 'visitor' check (caller in ('home','visitor','either')),
  elect_min int not null default 10 check (elect_min between 2 and 30),
  in_person boolean not null default false,
  caller_side text check (caller_side in ('a','b')),
  call text check (call in ('heads','tails')),
  coin text check (coin in ('heads','tails')),
  flipped_at timestamptz,
  winner_side text check (winner_side in ('a','b')),
  elected text check (elected in ('bat','bowl')),
  decided_at timestamptz,
  note text not null default '',
  updated_at timestamptz not null default now());
alter table public.phccl_match_toss enable row level security;
revoke all on public.phccl_match_toss from anon, authenticated;

create table if not exists public.phccl_toss_tokens(
  match_id uuid not null references public.phccl_match_assignments(match_id) on delete cascade,
  side text not null check (side in ('a','b')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key(match_id,side));
alter table public.phccl_toss_tokens enable row level security;
revoke all on public.phccl_toss_tokens from anon, authenticated;

create or replace function phccl_private.toss_json(a public.phccl_match_assignments, t public.phccl_match_toss) returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object('match_id',($1).match_id,'state',($2).state,'policy',($2).policy,'caller',($2).caller,'in_person',($2).in_person,
    'opens_at',case when ($1).scheduled_at is null then null else ($1).scheduled_at-make_interval(mins=>($2).open_min) end,
    'closes_at',case when ($1).scheduled_at is null then null else ($1).scheduled_at+make_interval(mins=>($2).grace_min) end,
    'elect_deadline',case when ($2).flipped_at is not null and ($2).elected is null then ($2).flipped_at+make_interval(mins=>($2).elect_min) end,
    'caller_side',($2).caller_side,'call',($2).call,'coin',($2).coin,'winner_side',($2).winner_side,'elected',($2).elected,'decided_at',($2).decided_at,
    'awaiting_choice',(($2).state='pending' and ($2).winner_side is not null and ($2).elected is null),'note',($2).note,
    'team_a',($1).setup#>>'{battingFirst,name}','team_b',($1).setup#>>'{bowlingFirst,name}','scheduled_at',($1).scheduled_at,'now',now())
$$;

-- default row from league settings (created lazily)
create or replace function phccl_private.ensure_toss(p_match uuid) returns public.phccl_match_toss
language plpgsql security definer set search_path=public as $$
declare t public.phccl_match_toss;
begin
  select * into t from public.phccl_match_toss where match_id=p_match;
  if found then return t; end if;
  insert into public.phccl_match_toss(match_id,policy,open_min,grace_min,caller,elect_min)
  values(p_match,public.phccl_setting('auto_toss_policy')#>>'{}',(public.phccl_setting('toss_open_min'))::text::int,
         (public.phccl_setting('toss_grace_min'))::text::int,public.phccl_setting('toss_caller')#>>'{}',(public.phccl_setting('toss_elect_min'))::text::int)
  on conflict do nothing;
  select * into t from public.phccl_match_toss where match_id=p_match;
  return t;
end $$;

-- applies the auto policy / elect timeout when due. Idempotent. p_force = the first ball has been recorded.
create or replace function phccl_private.resolve_toss(p_match uuid, p_force boolean default false) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare a public.phccl_match_assignments%rowtype; t public.phccl_match_toss; w text; el text; closes timestamptz;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match;
  if not found or a.status in ('cancelled') then return null; end if;
  t:=phccl_private.ensure_toss(p_match);
  if t.state<>'pending' then return phccl_private.toss_json(a,t); end if;
  -- a flipped coin whose winner never chose: default to batting
  if t.winner_side is not null and t.elected is null and (p_force or t.flipped_at+make_interval(mins=>t.elect_min)<now()) then
    update public.phccl_match_toss set elected='bat', state='done_remote', decided_at=now(), updated_at=now(),
           note='Winner did not choose in time — bat first applied' where match_id=p_match;
    perform public.phccl_log('toss_default_elect',p_match::text,'bat');
  elsif t.winner_side is null then
    closes:=case when a.scheduled_at is null then null else a.scheduled_at+make_interval(mins=>t.grace_min) end;
    if p_force or (closes is not null and closes<now()) then
      if t.policy='home_bats' then w:='a'; el:='bat';
      elsif t.policy='visitor_bats' then w:='b'; el:='bat';
      else w:=case when get_byte(gen_random_bytes(1),0)%2=0 then 'a' else 'b' end; el:='bat'; end if;
      update public.phccl_match_toss set state='auto', winner_side=w, elected=el, coin=case when t.policy='virtual_flip' then case when get_byte(gen_random_bytes(1),0)%2=0 then 'heads' else 'tails' end end,
             decided_at=now(), flipped_at=coalesce(flipped_at,now()), updated_at=now(),
             note='No captain tossed before the window closed — '||case t.policy when 'virtual_flip' then 'virtual coin flip' when 'home_bats' then 'home team bats first' else 'visiting team bats first' end where match_id=p_match;
      perform public.phccl_log('toss_auto',p_match::text,t.policy||' → '||w||' '||el);
    end if;
  end if;
  select * into t from public.phccl_match_toss where match_id=p_match;
  return phccl_private.toss_json(a,t);
end $$;

-- may this caller act for a side? returns true for staff / scorer / Team Admin of that side's team
create or replace function phccl_private.may_toss_for(a public.phccl_match_assignments, p_side text) returns boolean
language plpgsql stable security definer set search_path=public as $$
declare tid text:=case p_side when 'a' then a.setup#>>'{battingFirst,id}' else a.setup#>>'{bowlingFirst,id}' end;
        cid text:=case p_side when 'a' then a.setup#>>'{battingFirst,cloudId}' else a.setup#>>'{bowlingFirst,cloudId}' end;
begin
  return coalesce(public.phccl_is_admin() or (phccl_private.can_manage(a) and (phccl_private.is_coordinator(a) or coalesce(a.created_by=(select auth.uid()),false)))
      or coalesce(a.scorer_id=(select auth.uid()),false)
      or (tid is not null and public.phccl_owns_team(tid)) or (cid is not null and cid<>'' and public.phccl_owns_team(cid)),false);
end $$;

create or replace function phccl_private.toss_flip(p_match uuid, p_side text, p_call text) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare a public.phccl_match_assignments%rowtype; t public.phccl_match_toss; v_coin text; w text;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.status in ('cancelled','completed') or a.status='live' then raise exception 'The toss can no longer be made — play has started'; end if;
  perform phccl_private.resolve_toss(p_match,false);
  select * into t from public.phccl_match_toss where match_id=p_match for update;
  if t.state<>'pending' then raise exception 'The toss has already been decided'; end if;
  if t.winner_side is not null then raise exception 'The coin has already been flipped'; end if;
  if p_call not in ('heads','tails') then raise exception 'Call heads or tails'; end if;
  if t.caller='home' and p_side<>'a' then raise exception 'In this league the home captain calls the toss'; end if;
  if t.caller='visitor' and p_side<>'b' then raise exception 'In this league the visiting captain calls the toss'; end if;
  if a.scheduled_at is not null and now()<a.scheduled_at-make_interval(mins=>t.open_min) then raise exception 'The toss window has not opened yet'; end if;
  v_coin:=case when get_byte(gen_random_bytes(1),0)%2=0 then 'heads' else 'tails' end;
  w:=case when v_coin=p_call then p_side else case p_side when 'a' then 'b' else 'a' end end;
  update public.phccl_match_toss set caller_side=p_side, call=p_call, coin=v_coin, flipped_at=now(), winner_side=w, updated_at=now(), note='' where match_id=p_match;
  perform public.phccl_log('toss_flip',p_match::text,p_side||' called '||p_call||' · coin '||v_coin||' · winner '||w);
  select * into t from public.phccl_match_toss where match_id=p_match;
  return phccl_private.toss_json(a,t);
end $$;

create or replace function phccl_private.toss_elect(p_match uuid, p_side text, p_elect text, p_by text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare a public.phccl_match_assignments%rowtype; t public.phccl_match_toss;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match for update;
  if not found then raise exception 'Match is not registered'; end if;
  select * into t from public.phccl_match_toss where match_id=p_match for update;
  if not found or t.state<>'pending' or t.winner_side is null or t.elected is not null then raise exception 'There is no toss choice to make'; end if;
  if t.winner_side<>p_side then raise exception 'Only the toss winner chooses'; end if;
  if p_elect not in ('bat','bowl') then raise exception 'Choose bat or bowl'; end if;
  update public.phccl_match_toss set elected=p_elect, state='done_remote', decided_at=now(), updated_at=now() where match_id=p_match;
  perform public.phccl_log('toss_elect',p_match::text,p_by||' '||p_side||' elected to '||p_elect);
  select * into t from public.phccl_match_toss where match_id=p_match;
  return phccl_private.toss_json(a,t);
end $$;

-- staff: set the window / rules for one match
create or replace function public.phccl_set_toss_rules(p_match_id uuid, p_open_min int default null, p_grace_min int default null,
  p_caller text default null, p_policy text default null, p_elect_min int default null, p_in_person boolean default null) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype; t public.phccl_match_toss;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.can_manage(a) then raise exception 'Only an Admin, a Coordinator, the creator or the Team Admin can set the toss rules' using errcode='42501'; end if;
  t:=phccl_private.ensure_toss(p_match_id);
  if t.state<>'pending' or t.winner_side is not null then raise exception 'The toss has already started — void it first'; end if;
  if p_open_min is not null and p_open_min not between 0 and 1440 then raise exception 'Window opens 0–1440 minutes before the start'; end if;
  if p_grace_min is not null and p_grace_min not between 0 and 30 then raise exception 'Grace is 0–30 minutes'; end if;
  if p_elect_min is not null and p_elect_min not between 2 and 30 then raise exception 'Choice time is 2–30 minutes'; end if;
  if p_caller is not null and p_caller not in ('home','visitor','either') then raise exception 'Caller must be home, visitor or either'; end if;
  if p_policy is not null and p_policy not in ('virtual_flip','home_bats','visitor_bats') then raise exception 'Unknown auto-toss policy'; end if;
  update public.phccl_match_toss set open_min=coalesce(p_open_min,open_min), grace_min=coalesce(p_grace_min,grace_min), caller=coalesce(p_caller,caller),
         policy=coalesce(p_policy,policy), elect_min=coalesce(p_elect_min,elect_min), in_person=coalesce(p_in_person,in_person), updated_at=now() where match_id=p_match_id;
  select * into t from public.phccl_match_toss where match_id=p_match_id;
  return phccl_private.toss_json(a,t);
end $$;

-- anyone who may see the match: its toss (creates the default row; resolves it if due)
create or replace function public.phccl_match_toss_get(p_match_id uuid) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype; uid uuid:=(select auth.uid());
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id;
  if not found then raise exception 'Match is not registered'; end if;
  if not (coalesce(a.scorer_id=uid,false) or coalesce(a.backup_scorer_id=uid,false) or phccl_private.can_manage(a)) then raise exception 'Not your match' using errcode='42501'; end if;
  return phccl_private.resolve_toss(p_match_id,false);
end $$;

-- in-person toss entered by the scorer (or staff): records who won and what they chose
create or replace function public.phccl_record_toss(p_match_id uuid, p_winner_side text, p_elected text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype; uid uuid:=(select auth.uid()); t public.phccl_match_toss;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not (coalesce(a.scorer_id=uid,false) or phccl_private.can_manage(a)) then raise exception 'Only the scorer or a Coordinator can record the toss' using errcode='42501'; end if;
  if p_winner_side not in ('a','b') or p_elected not in ('bat','bowl') then raise exception 'Give the winner (a or b) and bat or bowl'; end if;
  if a.status in ('completed','cancelled') then raise exception 'This match is %',a.status; end if;
  t:=phccl_private.ensure_toss(p_match_id);
  if t.state<>'pending' then raise exception 'The toss has already been decided — ask a Coordinator to void it'; end if;
  update public.phccl_match_toss set state='done_manual', in_person=true, winner_side=p_winner_side, elected=p_elected, decided_at=now(), updated_at=now(), note='' where match_id=p_match_id;
  perform public.phccl_log('toss_manual',p_match_id::text,p_winner_side||' elected to '||p_elected);
  select * into t from public.phccl_match_toss where match_id=p_match_id;
  return phccl_private.toss_json(a,t);
end $$;

create or replace function public.phccl_do_toss(p_match_id uuid, p_side text, p_call text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype;
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id;
  if not found then raise exception 'Match is not registered'; end if;
  if p_side not in ('a','b') then raise exception 'Side must be a or b'; end if;
  if not phccl_private.may_toss_for(a,p_side) then raise exception 'Only that team''s captain account, the scorer or a Coordinator can toss' using errcode='42501'; end if;
  return phccl_private.toss_flip(p_match_id,p_side,p_call);
end $$;

create or replace function public.phccl_toss_choose(p_match_id uuid, p_side text, p_elect text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype;
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.may_toss_for(a,p_side) then raise exception 'Only the winning captain, the scorer or a Coordinator can choose' using errcode='42501'; end if;
  return phccl_private.toss_elect(p_match_id,p_side,p_elect,'account');
end $$;

create or replace function public.phccl_void_toss(p_match_id uuid, p_redo boolean, p_reason text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype; t public.phccl_match_toss;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.is_coordinator(a) then raise exception 'Only an Admin or a Match Coordinator can void a toss' using errcode='42501'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason (it is written to the audit log)'; end if;
  if a.status in ('live','completed') and not public.phccl_is_admin() then raise exception 'Play has started — only an Admin can void the toss' using errcode='42501'; end if;
  t:=phccl_private.ensure_toss(p_match_id);
  if coalesce(p_redo,true) then
    update public.phccl_match_toss set state='pending', caller_side=null, call=null, coin=null, flipped_at=null, winner_side=null, elected=null, decided_at=null, note='Toss voided: '||left(trim(p_reason),120), updated_at=now() where match_id=p_match_id;
    delete from public.phccl_toss_tokens where match_id=p_match_id;
  else
    update public.phccl_match_toss set state='voided', note='Toss voided: '||left(trim(p_reason),120), updated_at=now() where match_id=p_match_id;
  end if;
  perform public.phccl_log('toss_void',p_match_id::text,left(trim(p_reason),150));
  select * into t from public.phccl_match_toss where match_id=p_match_id;
  return phccl_private.toss_json(a,t);
end $$;

create or replace function public.phccl_toss_link(p_match_id uuid, p_side text) returns jsonb
language plpgsql security definer set search_path=public,auth,extensions as $$
declare a public.phccl_match_assignments%rowtype; tok text; exp timestamptz; t public.phccl_match_toss;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.can_manage(a) then raise exception 'Only an Admin, a Coordinator, the creator or the Team Admin can create toss links' using errcode='42501'; end if;
  if p_side not in ('a','b') then raise exception 'Side must be a or b'; end if;
  if a.status in ('live','completed','cancelled') then raise exception 'The toss link can no longer be used — match is %',a.status; end if;
  t:=phccl_private.ensure_toss(p_match_id);
  exp:=coalesce(a.scheduled_at+make_interval(mins=>t.grace_min+30),now()+interval '7 days');
  if exp<now() then exp:=now()+interval '1 day'; end if;
  tok:=phccl_private.new_token();
  insert into public.phccl_toss_tokens(match_id,side,token_hash,expires_at,created_by) values(p_match_id,p_side,phccl_private.hash_token(tok),exp,(select auth.uid()))
  on conflict(match_id,side) do update set token_hash=excluded.token_hash, expires_at=excluded.expires_at, created_by=excluded.created_by, created_at=now();
  perform public.phccl_log('toss_link',p_match_id::text,p_side);
  return jsonb_build_object('token',tok,'side',p_side,'expires_at',exp);
end $$;

-- ─ anonymous door: a captain with a link. status | flip(call) | choose(elect). Generic error on any bad token.
create or replace function public.phccl_toss_status_by_token(p_token text) returns jsonb
language plpgsql security definer set search_path=public,auth,extensions as $$
declare k public.phccl_toss_tokens%rowtype; a public.phccl_match_assignments%rowtype; t public.phccl_match_toss; j jsonb;
begin
  select * into k from public.phccl_toss_tokens where token_hash=phccl_private.hash_token(p_token);
  if not found or k.expires_at<now() then raise exception 'This toss link is not valid any more'; end if;
  select * into a from public.phccl_match_assignments where match_id=k.match_id;
  j:=phccl_private.resolve_toss(k.match_id,false);
  select * into t from public.phccl_match_toss where match_id=k.match_id;
  return j||jsonb_build_object('my_side',k.side,
    'may_flip',(t.state='pending' and t.winner_side is null and (t.caller='either' or (t.caller='home' and k.side='a') or (t.caller='visitor' and k.side='b'))
                and (a.scheduled_at is null or now()>=a.scheduled_at-make_interval(mins=>t.open_min)) and a.status='scheduled'),
    'may_choose',(t.state='pending' and t.winner_side=k.side and t.elected is null));
end $$;

create or replace function public.phccl_toss_by_token(p_token text, p_action text, p_value text default null) returns jsonb
language plpgsql security definer set search_path=public,auth,extensions as $$
declare k public.phccl_toss_tokens%rowtype;
begin
  select * into k from public.phccl_toss_tokens where token_hash=phccl_private.hash_token(p_token);
  if not found or k.expires_at<now() then raise exception 'This toss link is not valid any more'; end if;
  if p_action='flip' then perform phccl_private.toss_flip(k.match_id,k.side,p_value);
  elsif p_action='choose' then perform phccl_private.toss_elect(k.match_id,k.side,p_value,'link');
  else raise exception 'Unknown action'; end if;
  return public.phccl_toss_status_by_token(p_token);
end $$;

-- run by pg_cron (if installed) or by anyone's app opening a match
create or replace function phccl_private.resolve_due_tosses() returns int
language plpgsql security definer set search_path=public,extensions as $$
declare r record; n int:=0;
begin
  for r in select a.match_id from public.phccl_match_assignments a where a.status='scheduled'
            and (select count(*) from public.phccl_match_toss t where t.match_id=a.match_id and t.state='pending')>0 loop
    perform phccl_private.resolve_toss(r.match_id,false); n:=n+1;
  end loop;
  return n;
end $$;
create or replace function public.phccl_resolve_due_tosses() returns int
language plpgsql security definer set search_path=public as $$
begin
  if not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  return phccl_private.resolve_due_tosses();
end $$;
do $$ begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname='phccl-resolve-tosses';
    perform cron.schedule('phccl-resolve-tosses','* * * * *','select phccl_private.resolve_due_tosses()');
  end if;
exception when others then raise notice 'pg_cron not configured: %',sqlerrm;
end $$;

-- ═══ 9. per-match rules + scorer permissions ═══════════════════════════════════════════════════════════════
create or replace function public.phccl_set_match_config(p_match_id uuid, p_rules jsonb default null, p_permissions jsonb default null) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype; ceiling jsonb:=public.phccl_setting('perm_ceiling');
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.can_manage(a) then raise exception 'Only an Admin, a Coordinator, the creator or the Team Admin can change match settings' using errcode='42501'; end if;
  if a.status in ('completed','cancelled') then raise exception 'This match is %',a.status; end if;
  if p_rules is not null then
    if a.status='live' and not public.phccl_is_admin() then raise exception 'Rules are locked once the first ball is bowled' using errcode='42501'; end if;
    perform phccl_private.check_rules(p_rules);
  end if;
  if p_permissions is not null then perform phccl_private.check_permissions(p_permissions,ceiling); end if;
  update public.phccl_match_assignments set rules=coalesce(p_rules,rules), permissions=coalesce(p_permissions,permissions), updated_at=now() where match_id=p_match_id;
  perform public.phccl_log('match_config',p_match_id::text,left(coalesce(p_rules::text,'')||' '||coalesce(p_permissions::text,''),200));
  return jsonb_build_object('match_id',p_match_id,'rules',coalesce(p_rules,a.rules),'permissions',coalesce(p_permissions,a.permissions));
end $$;

-- ═══ 10. backup scorer ═════════════════════════════════════════════════════════════════════════════════════
create or replace function public.phccl_set_backup_scorer(p_match_id uuid, p_email text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; em text:=lower(trim(coalesce(p_email,''))); tid uuid; tconf timestamptz;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not (phccl_private.can_manage(a) or coalesce(a.scorer_id=uid,false)) then raise exception 'Only an Admin, a Coordinator, the creator, the Team Admin or the scorer can set the backup' using errcode='42501'; end if;
  if a.status in ('completed','cancelled') then raise exception 'This match is %',a.status; end if;
  if em='' then
    update public.phccl_match_assignments set backup_scorer_id=null, updated_at=now() where match_id=p_match_id;
    perform public.phccl_log('backup_clear',p_match_id::text,''); return jsonb_build_object('match_id',p_match_id,'backup',null);
  end if;
  select id,email_confirmed_at into tid,tconf from auth.users where lower(email)=em;
  if tid is null then raise exception 'No account with that e-mail'; end if;
  if tconf is null then raise exception 'That account has not confirmed its e-mail yet'; end if;
  if not exists(select 1 from public.phccl_roles where user_id=tid and role in ('scorer','team_admin','admin','super_admin')) then raise exception 'That account is not a Scorer — grant it the Scorer role first'; end if;
  if tid=a.scorer_id then raise exception 'The backup must be a different person from the scorer'; end if;
  update public.phccl_match_assignments set backup_scorer_id=tid, updated_at=now() where match_id=p_match_id;
  perform public.phccl_log('backup_set',em,p_match_id::text);
  return jsonb_build_object('match_id',p_match_id,'backup',em);
end $$;

-- the backup asks for control; the scorer may hand it over, or it succeeds after the lock timeout
create or replace function public.phccl_request_control(p_match_id uuid) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.backup_scorer_id is distinct from uid then raise exception 'You are not the backup scorer for this match' using errcode='42501'; end if;
  if a.status not in ('scheduled','live') then raise exception 'This match is %',a.status; end if;
  update public.phccl_match_assignments set control_request_by=uid, control_request_at=now(), updated_at=now() where match_id=p_match_id;
  return jsonb_build_object('match_id',p_match_id,'requested',true);
end $$;

create or replace function public.phccl_hand_control(p_match_id uuid, p_session text default null) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; em text;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.scorer_id is distinct from uid then raise exception 'Only the current scorer can hand over control' using errcode='42501'; end if;
  if a.backup_scorer_id is null then raise exception 'There is no backup scorer'; end if;
  if a.status not in ('scheduled','live') then raise exception 'This match is %',a.status; end if;
  update public.phccl_match_assignments set scorer_id=a.backup_scorer_id, backup_scorer_id=uid, session_id=null, session_at=null, assigned_at=now(),
         control_request_by=null, control_request_at=null, updated_at=now() where match_id=p_match_id;
  update public.phccl_public_scores set owner_id=a.backup_scorer_id where id=p_match_id;
  select lower(email) into em from auth.users where id=a.backup_scorer_id;
  perform public.phccl_log('match_control_handed',em,p_match_id::text);
  return jsonb_build_object('match_id',p_match_id,'scorer',em);
end $$;

create or replace function public.phccl_backup_takeover(p_match_id uuid, p_session text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; ttl int:=(public.phccl_setting('session_ttl_seconds'))::text::int;
  stale boolean; requested boolean; started boolean; em text;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  if length(coalesce(p_session,'')) not between 8 and 80 then raise exception 'Invalid device session'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.backup_scorer_id is distinct from uid then raise exception 'You are not the backup scorer for this match' using errcode='42501'; end if;
  if a.status not in ('scheduled','live') then raise exception 'This match is %',a.status; end if;
  stale:=a.session_at is null or a.session_at<now()-make_interval(secs=>ttl);
  requested:=coalesce(a.control_request_by=uid and a.control_request_at<now()-make_interval(secs=>ttl),false);
  started:=a.status='live' or (a.scheduled_at is not null and a.scheduled_at<now());
  if not ((stale and started) or requested) then
    raise exception 'The scorer is still connected. Ask for control and wait up to % seconds, or ask them to hand over',ttl; end if;
  update public.phccl_match_assignments set scorer_id=uid, backup_scorer_id=a.scorer_id, session_id=p_session, session_at=now(), assigned_at=now(),
         control_request_by=null, control_request_at=null, updated_at=now() where match_id=p_match_id;
  update public.phccl_public_scores set owner_id=uid where id=p_match_id;
  select lower(email) into em from auth.users where id=uid;
  perform public.phccl_log('match_backup_takeover',em,p_match_id::text||' from '||coalesce((select email from auth.users where id=a.scorer_id),'(none)'));
  return jsonb_build_object('ok',true,'ttl',ttl,'was_stale',stale);
end $$;

-- ═══ 11. event log (lossless takeover) ═════════════════════════════════════════════════════════════════════
create table if not exists public.phccl_match_events(
  match_id uuid not null references public.phccl_match_assignments(match_id) on delete cascade,
  seq int not null check (seq>=1),
  op jsonb not null check (octet_length(op::text)<=6000),
  session_id text,
  at timestamptz not null default now(),
  primary key(match_id,seq));
alter table public.phccl_match_events enable row level security;
revoke all on public.phccl_match_events from anon, authenticated;

-- p_ops: [{seq:n, op:{…}}, …]. Only the assigned scorer (or an Admin) from the live device; idempotent on (match_id,seq).
create or replace function public.phccl_push_events(p_match_id uuid, p_ops jsonb, p_session text default null) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; adm boolean:=public.phccl_is_admin(); e jsonb; mx int; ttl int:=(public.phccl_setting('session_ttl_seconds'))::text::int; n int:=0; s int;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Your account is not a scorer' using errcode='42501'; end if;
  if p_ops is null or jsonb_typeof(p_ops)<>'array' or jsonb_array_length(p_ops)=0 or jsonb_array_length(p_ops)>200 then raise exception 'Send between 1 and 200 events'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.status='cancelled' then raise exception 'This match was cancelled by an Admin' using errcode='42501'; end if;
  if a.status='completed' and not adm and public.phccl_setting('lock_completed_matches')='true'::jsonb then raise exception 'The result is final and locked' using errcode='42501'; end if;
  if a.scorer_id is distinct from uid and not adm then raise exception 'You are not the assigned scorer for this match' using errcode='42501'; end if;
  if coalesce(a.scorer_id=uid,false) and p_session is not null and a.session_id is not null and a.session_id<>p_session and a.session_at>now()-make_interval(secs=>ttl) then
    raise exception 'Another device is scoring this match right now. Take over on this device, or wait up to % seconds',ttl; end if;
  select coalesce(max(seq),0) into mx from public.phccl_match_events where match_id=p_match_id;
  for e in select * from jsonb_array_elements(p_ops) loop
    if jsonb_typeof(e)<>'object' or (e->>'seq') !~ '^\d{1,6}$' or jsonb_typeof(e->'op')<>'object' then raise exception 'Malformed event'; end if;
    s:=(e->>'seq')::int;
    if s>mx+1 and s>mx+n+1 then raise exception 'Event % arrived before event % — send them in order',s,mx+n+1; end if;
    if s>5000 then raise exception 'Too many events for one match'; end if;
    insert into public.phccl_match_events(match_id,seq,op,session_id) values(p_match_id,s,e->'op',p_session) on conflict do nothing;
    if found then n:=n+1; end if;
  end loop;
  update public.phccl_match_assignments set session_id=case when scorer_id=uid and p_session is not null then p_session else session_id end,
         session_at=case when scorer_id=uid and p_session is not null then now() else session_at end, updated_at=now() where match_id=p_match_id;
  select coalesce(max(seq),0) into mx from public.phccl_match_events where match_id=p_match_id;
  return jsonb_build_object('ok',true,'stored',n,'last_seq',mx);
end $$;

create or replace function public.phccl_pull_events(p_match_id uuid, p_since int default 0) returns table(seq int, op jsonb)
language plpgsql stable security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id;
  if not found then raise exception 'Match is not registered'; end if;
  if not (coalesce(a.scorer_id=uid,false) or coalesce(a.backup_scorer_id=uid,false) or public.phccl_is_admin() or phccl_private.is_coordinator(a)) then raise exception 'Not your match' using errcode='42501'; end if;
  return query select e.seq,e.op from public.phccl_match_events e where e.match_id=p_match_id and e.seq>greatest(coalesce(p_since,0),0) order by e.seq limit 5000;
end $$;

-- ═══ 12. publishing (replaces 010's): also resolves the toss at the first ball and counts finished matches ═══
create or replace function public.phccl_publish_score(p_match_id uuid, p_snapshot jsonb, p_session text default null) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; adm boolean:=public.phccl_is_admin(); st text;
  ttl int:=(public.phccl_setting('session_ttl_seconds'))::text::int; was text; balls int; tj jsonb;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Your account is not a scorer' using errcode='42501'; end if;
  if p_match_id='00000000-0000-0000-0000-000000000002'::uuid then raise exception 'Reserved id' using errcode='42501'; end if;
  if p_snapshot is null or jsonb_typeof(p_snapshot)<>'object' then raise exception 'Invalid score data'; end if;
  if octet_length(p_snapshot::text)>=300000 then raise exception 'Score data is too large'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then
    if public.phccl_setting('require_scorer_assignment')='true'::jsonb then
      raise exception 'This match has no assigned scorer. Ask an Admin or the match creator to assign one.' using errcode='42501'; end if;
    insert into public.phccl_match_assignments(match_id,created_by,scorer_id,team_a,team_b,overs,status)
    values(p_match_id,uid,uid,left(coalesce(p_snapshot->>'teamA',''),60),left(coalesce(p_snapshot->>'teamB',''),60),
           case when (p_snapshot->>'overs') ~ '^\d{1,2}$' and (p_snapshot->>'overs')::int between 1 and 99 then (p_snapshot->>'overs')::int end,'live')
    returning * into a;
  end if;
  if a.status='cancelled' then raise exception 'This match was cancelled by an Admin' using errcode='42501'; end if;
  if a.status='completed' and not adm and public.phccl_setting('lock_completed_matches')='true'::jsonb then
    raise exception 'The result is final and locked. Ask an Admin or the Team Admin to re-open the match' using errcode='42501'; end if;
  if a.scorer_id is null and a.claim_status<>'assigned' and not adm then raise exception 'This match is still waiting for a scorer' using errcode='42501'; end if;
  if a.scorer_id is distinct from uid then
    if not adm then raise exception 'You are not the assigned scorer for this match' using errcode='42501'; end if;
    perform public.phccl_log('admin_publish',p_match_id::text,'Admin published a score for a match assigned to someone else');
  elsif p_session is not null then
    if length(p_session) not between 8 and 80 then raise exception 'Invalid device session'; end if;
    if a.session_id is not null and a.session_id<>p_session and a.session_at>now()-make_interval(secs=>ttl) then
      raise exception 'Another device is scoring this match right now. Take over on this device, or wait up to % seconds',ttl; end if;
  end if;
  was:=a.status;
  st:=case when p_snapshot->>'status'='completed' then 'completed' else 'live' end;
  update public.phccl_match_assignments set status=st, updated_at=now(),
         completed_at=case when st='completed' then coalesce(completed_at,now()) else null end,
         session_id=case when scorer_id=uid and p_session is not null then p_session else session_id end,
         session_at=case when scorer_id=uid and p_session is not null then now() else session_at end
   where match_id=p_match_id;
  -- first ball: the toss window is over whatever the clock says
  balls:=case when (p_snapshot#>>'{innings,0,balls}') ~ '^\d{1,4}$' then (p_snapshot#>>'{innings,0,balls}')::int else 0 end;
  if balls>0 and was='scheduled' then tj:=phccl_private.resolve_toss(p_match_id,true); end if;
  if st='completed' and was<>'completed' and a.scorer_id is not null then perform phccl_private.bump(a.scorer_id,'completed'); end if;
  insert into public.phccl_public_scores(id,owner_id,published,score_snapshot,updated_at)
  values(p_match_id,a.scorer_id,true,p_snapshot,now())
  on conflict(id) do update set owner_id=excluded.owner_id, published=true, score_snapshot=excluded.score_snapshot, updated_at=now();
  return jsonb_build_object('ok',true,'status',st,'toss',tj);
end $$;

-- scorer gets the match back to themselves: a mid-match hand-off away from a scorer counts against their trust record
create or replace function public.phccl_reassign_match(p_match_id uuid, p_scorer_email text, p_reason text default '') returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); em text:=lower(trim(coalesce(p_scorer_email,''))); tid uuid; tconf timestamptz;
  a public.phccl_match_assignments%rowtype; old text;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not (phccl_private.can_manage(a) or coalesce(a.scorer_id=uid,false)) then
    raise exception 'Only an Admin, a Coordinator, the match creator, the Team Admin or the current scorer can change the scorer' using errcode='42501'; end if;
  if a.status='cancelled' then raise exception 'This match was cancelled'; end if;
  if a.status='completed' and not public.phccl_is_admin() then raise exception 'The match is finished — only an Admin can change its scorer'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason (it is written to the audit log)'; end if;
  select id,email_confirmed_at into tid,tconf from auth.users where lower(email)=em;
  if tid is null then raise exception 'No account with that e-mail'; end if;
  if tconf is null then raise exception 'That account has not confirmed its e-mail yet'; end if;
  if not exists(select 1 from public.phccl_roles where user_id=tid and role in ('scorer','team_admin','admin','super_admin')) then
    raise exception 'That account is not a Scorer — grant it the Scorer role first'; end if;
  if tid=uid and a.scorer_id is distinct from uid and not (public.phccl_is_admin() or coalesce(a.created_by=uid,false) or public.phccl_ta_of_match(a.setup) or phccl_private.is_coordinator(a)
       or public.phccl_setting('scorers_may_self_assign')='true'::jsonb) then
    raise exception 'Self-assignment is switched off' using errcode='42501'; end if;
  select email into old from auth.users where id=a.scorer_id;
  if a.status='live' and a.scorer_id is not null and a.scorer_id<>tid then perform phccl_private.bump(a.scorer_id,'abandoned'); end if;
  update public.phccl_match_assignments set scorer_id=tid, claim_status='assigned', claim_requested_by=null, assigned_at=now(), updated_at=now(), session_id=null, session_at=null,
         backup_scorer_id=case when backup_scorer_id=tid then null else backup_scorer_id end where match_id=p_match_id;
  update public.phccl_public_scores set owner_id=tid where id=p_match_id;
  perform public.phccl_log('match_reassign',em,p_match_id::text||' from '||coalesce(old,'(none)')||' — '||left(trim(p_reason),150));
  return jsonb_build_object('match_id',p_match_id,'scorer',em);
end $$;

-- claim_scoring: the assigned scorer only (the backup uses phccl_backup_takeover). Keeps 010's behaviour.
create or replace function public.phccl_claim_scoring(p_match_id uuid, p_session text, p_takeover boolean default false) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; ttl int:=(public.phccl_setting('session_ttl_seconds'))::text::int;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  if length(coalesce(p_session,'')) not between 8 and 80 then raise exception 'Invalid device session'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if a.scorer_id is distinct from uid then raise exception 'You are not the assigned scorer for this match' using errcode='42501'; end if;
  if a.status in ('completed','cancelled') then raise exception 'This match is %',a.status; end if;
  if a.session_id is not null and a.session_id<>p_session and a.session_at>now()-make_interval(secs=>ttl) and not coalesce(p_takeover,false) then
    raise exception 'Another device is scoring this match right now. Take over on this device, or wait up to % seconds',ttl; end if;
  if a.session_id is distinct from p_session and a.session_id is not null then perform public.phccl_log('match_takeover',p_match_id::text,'scoring moved to a new device'); end if;
  update public.phccl_match_assignments set session_id=p_session, session_at=now(), updated_at=now(), control_request_by=null, control_request_at=null where match_id=p_match_id;
  return jsonb_build_object('ok',true,'ttl',ttl);
end $$;

-- ═══ 12b. SECURITY FIX to 010: cancel / re-open compared "a.created_by = caller" — when the creator's account had been deleted
--          (created_by is NULL) that comparison is NULL, "not (false or NULL or false)" is NULL, and the guard did not fire:
--          any Scorer could cancel or re-open such a match. Both now use the null-safe helper (which also admits Coordinators).
create or replace function public.phccl_cancel_match(p_match_id uuid, p_reason text default '') returns void
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype;
begin
  if (select auth.uid()) is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.can_manage(a) then
    raise exception 'Only an Admin, a Coordinator, the match creator or the Team Admin can cancel a match' using errcode='42501'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason'; end if;
  update public.phccl_match_assignments set status='cancelled', session_id=null, session_at=null, updated_at=now() where match_id=p_match_id;
  update public.phccl_match_toss set state='voided', note='Match cancelled', updated_at=now() where match_id=p_match_id and state='pending';
  update public.phccl_public_scores set published=false, updated_at=now() where id=p_match_id;
  perform public.phccl_log('match_cancel',p_match_id::text,left(trim(p_reason),150));
end $$;

create or replace function public.phccl_reopen_match(p_match_id uuid, p_reason text default '') returns void
language plpgsql security definer set search_path=public,auth as $$
declare a public.phccl_match_assignments%rowtype;
begin
  if (select auth.uid()) is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not phccl_private.can_manage(a) then
    raise exception 'Only an Admin, a Coordinator, the match creator or the Team Admin can re-open a finished match' using errcode='42501'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason'; end if;
  update public.phccl_match_assignments set status='live', completed_at=null, updated_at=now() where match_id=p_match_id and status in ('completed','cancelled');
  perform public.phccl_log('match_reopen',p_match_id::text,left(trim(p_reason),150));
end $$;

-- ═══ 13. lists the apps read (new columns appended) ════════════════════════════════════════════════════════
drop function if exists public.phccl_my_assigned_matches();
create or replace function public.phccl_my_assigned_matches() returns table(
  match_id uuid, title text, team_a text, team_b text, overs int, status text, setup jsonb, created_by_email text, assigned_at timestamptz, locked_elsewhere boolean,
  scheduled_at timestamptz, tournament_id text, my_slot text, other_scorer_email text, rules jsonb, permissions jsonb, toss jsonb, control_requested boolean, setup_ok boolean)
language sql stable security definer set search_path=public,auth as $$
  select a.match_id,a.title,a.team_a,a.team_b,a.overs,a.status,a.setup,
         (select email from auth.users where id=a.created_by), a.assigned_at,
         (a.session_id is not null and a.session_at>now()-make_interval(secs=>(public.phccl_setting('session_ttl_seconds'))::text::int)),
         a.scheduled_at,a.tournament_id,
         case when a.scorer_id=(select auth.uid()) then 'primary' else 'backup' end,
         (select email from auth.users where id=case when a.scorer_id=(select auth.uid()) then a.backup_scorer_id else a.scorer_id end),
         a.rules,a.permissions,
         (select phccl_private.toss_json(a,t) from public.phccl_match_toss t where t.match_id=a.match_id),
         (a.control_request_by is not null), phccl_private.setup_ok(a.setup)
  from public.phccl_match_assignments a
  where (a.scorer_id=(select auth.uid()) or a.backup_scorer_id=(select auth.uid())) and a.status in ('scheduled','live') and public.phccl_is_scorer()
  order by a.scheduled_at nulls last, a.assigned_at desc
$$;

drop function if exists public.phccl_list_match_assignments(text,int);
create or replace function public.phccl_list_match_assignments(p_status text default 'open', p_limit int default 100) returns table(
  match_id uuid, title text, team_a text, team_b text, overs int, status text, scorer_email text, created_by_email text,
  created_at timestamptz, updated_at timestamptz, session_active boolean, can_manage boolean,
  scheduled_at timestamptz, tournament_id text, backup_email text, claim_status text, toss_state text, setup_ok boolean)
language sql stable security definer set search_path=public,auth as $$
  select a.match_id,a.title,a.team_a,a.team_b,a.overs,a.status,
         (select email from auth.users where id=a.scorer_id),(select email from auth.users where id=a.created_by),
         a.created_at,a.updated_at,
         (a.session_id is not null and a.session_at>now()-make_interval(secs=>(public.phccl_setting('session_ttl_seconds'))::text::int)),
         phccl_private.can_manage(a), a.scheduled_at,a.tournament_id,(select email from auth.users where id=a.backup_scorer_id),a.claim_status,
         (select t.state from public.phccl_match_toss t where t.match_id=a.match_id), phccl_private.setup_ok(a.setup)
  from public.phccl_match_assignments a
  where public.phccl_is_scorer()
    and (public.phccl_is_admin() or a.created_by=(select auth.uid()) or a.scorer_id=(select auth.uid()) or a.backup_scorer_id=(select auth.uid())
         or public.phccl_ta_of_match(a.setup) or (a.tournament_id is not null and phccl_private.t_rank(a.tournament_id)>=1))
    and case coalesce(p_status,'open') when 'open' then a.status in ('scheduled','live') when 'all' then true else a.status=p_status end
  order by a.updated_at desc
  limit least(greatest(coalesce(p_limit,100),1),500)
$$;

-- ═══ 14. health check (010's, with 011 awareness) ═══════════════════════════════════════════════════════════
create or replace function public.phccl_system_health() returns table(n int, area text, chk text, status text, detail text)
language plpgsql stable security definer set search_path=public,auth,extensions as $$
#variable_conflict use_column
declare v text; c int;
begin
  if not public.phccl_is_super_admin() then raise exception 'Super Admins only' using errcode='42501'; end if;

  select count(*) into c from auth.users where lower(email)='vikash@phccl.example' and encrypted_password=crypt(coalesce(current_setting('phccl.known_password',true),''),encrypted_password);
  return query select 1,'credentials','super admin still uses the password that was published in an old README',case when c>0 then 'FAIL' when coalesce(current_setting('phccl.known_password',true),'')='' then 'WARN' else 'OK' end,
    case when c>0 then 'Rotate it now: Settings → Super Admin → Change my password.' when coalesce(current_setting('phccl.known_password',true),'')='' then 'Not checked: the old password is no longer kept in this file. If it was never changed, change it now.' else 'Not the published password.' end;

  select count(*),string_agg(u.email,', ') into c,v from public.phccl_roles r join auth.users u on u.id=r.user_id where r.role='super_admin';
  return query select 2,'credentials','number of Super Admins',case when c=0 then 'FAIL' when c>2 then 'WARN' else 'OK' end,c||' account(s): '||coalesce(v,'none');

  select count(*),string_agg(distinct u.email,', ') into c,v from public.phccl_roles r join auth.users u on u.id=r.user_id where u.email_confirmed_at is null;
  return query select 3,'roles','role holders whose e-mail is not confirmed',case when c>0 then 'FAIL' else 'OK' end,coalesce(v,'none');

  select count(*),string_agg(p.proname,', ') into c,v from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname like 'phccl\_%' and p.proname not in ('phccl_submit_registration','phccl_toss_status_by_token','phccl_toss_by_token') and has_function_privilege('anon',p.oid,'EXECUTE');
  return query select 4,'database','functions an anonymous visitor can run',case when c>0 then 'FAIL' else 'OK' end,
    case when c>0 then c||': '||left(v,300)||' — re-run 006_security_hardening.sql' else 'Only phccl_submit_registration and the two captain toss-link functions are public.' end;

  select count(*),string_agg(cl.relname,', ') into c,v from pg_class cl join pg_namespace n on n.oid=cl.relnamespace
   where n.nspname='public' and cl.relkind='r' and cl.relname like 'phccl\_%' and not cl.relrowsecurity;
  return query select 5,'database','tables without row-level security',case when c>0 then 'FAIL' else 'OK' end,coalesce(v,'none');

  select count(*),string_agg(cl.relname,', ') into c,v from pg_class cl join pg_namespace n on n.oid=cl.relnamespace
   where n.nspname='public' and cl.relkind='r' and cl.relname like 'phccl\_%'
     and (has_table_privilege('anon',cl.oid,'INSERT') or has_table_privilege('anon',cl.oid,'UPDATE') or has_table_privilege('anon',cl.oid,'DELETE'));
  return query select 6,'database','tables the public (anon) can write',case when c>0 then 'FAIL' else 'OK' end,
    case when c>0 then v||' — run 007_lock_legacy_tables.sql' else 'none' end;

  select count(*),string_agg(cl.relname,', ') into c,v from pg_class cl join pg_namespace n on n.oid=cl.relnamespace
   where n.nspname='public' and cl.relkind='r' and cl.relname like 'phccl\_%' and cl.relname<>'phccl_public_scores' and cl.relname<>'phccl_roles'
     and has_table_privilege('authenticated',cl.oid,'INSERT') and cl.relname in ('phccl_match_assignments','phccl_settings','phccl_admin_log');
  return query select 7,'database','scorer-proof tables (registry, settings, audit) writable by signed-in users',case when c>0 then 'FAIL' else 'OK' end,coalesce(v,'none');

  return query select 8,'matches','scorer assignment is required before a match can go live',
    case when public.phccl_setting('require_scorer_assignment')='true'::jsonb then 'OK' else 'WARN' end,
    case when public.phccl_setting('require_scorer_assignment')='true'::jsonb then 'Strict mode: only the assigned scorer can publish.'
         else 'Legacy mode: the first scorer to publish a match becomes its scorer. Turn the setting on.' end;

  select count(*) into c from public.phccl_public_scores s where s.id<>'00000000-0000-0000-0000-000000000002'::uuid
     and not exists(select 1 from public.phccl_match_assignments a where a.match_id=s.id);
  return query select 9,'matches','published scores with no assigned scorer',case when c>0 then 'WARN' else 'OK' end,c||' row(s)';

  select count(*),string_agg(coalesce(a.team_a,'?')||' v '||coalesce(a.team_b,'?'),', ') into c,v from public.phccl_match_assignments a
   where a.status in ('scheduled','live') and a.claim_status<>'open' and (a.scorer_id is null or not exists(select 1 from public.phccl_roles r where r.user_id=a.scorer_id and r.role in ('scorer','team_admin','admin','super_admin')));
  return query select 10,'matches','open matches whose scorer lost the Scorer role or was deleted',case when c>0 then 'FAIL' else 'OK' end,
    case when c>0 then left(v,300)||' — assign a new scorer' else 'none' end;

  select count(*),string_agg(coalesce(a.team_a,'?')||' v '||coalesce(a.team_b,'?'),', ') into c,v from public.phccl_match_assignments a
   where a.status='live' and a.updated_at<now()-interval '6 hours';
  return query select 11,'matches','live matches with no update for 6+ hours',case when c>0 then 'WARN' else 'OK' end,
    case when c>0 then left(v,300)||' — finish or cancel them' else 'none' end;

  select count(*) into c from public.phccl_match_assignments where status in ('scheduled','live');
  return query select 12,'matches','open assigned matches','INFO',c||' match(es)';

  select count(*) into c from public.phccl_team_registrations where status='pending';
  return query select 13,'league','team registrations waiting for approval',case when c>20 then 'WARN' else 'INFO' end,c||' pending';

  return query select 14,'migrations','005 super-admin portal / 008 owner-player roles / 010 match assignments',
    case when to_regprocedure('public.phccl_admin_set_password(text,text)') is not null and to_regprocedure('public.phccl_assign_team_admin(text,text)') is not null then 'OK' else 'FAIL' end,
    '010 is installed (you are reading this)';

  select count(*) into c from public.phccl_admin_log where at>now()-interval '24 hours';
  return query select 15,'audit','admin actions in the last 24 hours','INFO',c||' action(s) — see Audit log';
  select count(*) into c from public.phccl_match_assignments where status='scheduled' and claim_status in ('open','requested');
  return query select 16,'011 qwick match','matches waiting for a scorer (open queue)',case when c>10 then 'WARN' else 'INFO' end,c||' match(es)';

  select count(*),string_agg(coalesce(a.team_a,'?')||' v '||coalesce(a.team_b,'?'),', ') into c,v from public.phccl_match_assignments a
   where a.status in ('scheduled','live') and not phccl_private.setup_ok(a.setup);
  return query select 17,'011 qwick match','open matches whose setup has no team details (cannot be opened by their scorer)',case when c>0 then 'WARN' else 'OK' end,
    case when c>0 then c||' match(es): '||left(v,250)||' — creator or Coordinator: Repair setup' else 'none' end;

  select count(*) into c from public.phccl_match_toss t join public.phccl_match_assignments a on a.match_id=t.match_id
   where t.state='pending' and a.status='scheduled' and a.scheduled_at is not null and a.scheduled_at+make_interval(mins=>t.grace_min)<now()-interval '5 minutes';
  return query select 18,'011 qwick match','tosses still pending well after their window closed (auto-toss not running)',case when c>0 then 'WARN' else 'OK' end,
    case when c>0 then c||' match(es) — enable pg_cron or open the match in the app; the first ball also resolves it' else 'none' end;

  select count(*) into c from pg_extension where extname='pg_cron';
  return query select 19,'011 qwick match','pg_cron (minute-level auto-toss)',case when c>0 then 'OK' else 'INFO' end,
    case when c>0 then 'installed' else 'not installed — auto-toss still runs when a scorer opens the match or records the first ball' end;
end $$;


-- ═══ 15. order-proof grants ═══════════════════════════════════════════════════════════════════════════════
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and p.proname like 'phccl\_%' loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.proname in ('phccl_log','phccl_check_password') then
      execute format('revoke execute on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
grant execute on function public.phccl_submit_registration(text,text,text,text,jsonb,text) to anon, authenticated;
grant execute on function public.phccl_toss_status_by_token(text) to anon, authenticated;
grant execute on function public.phccl_toss_by_token(text,text,text) to anon, authenticated;
-- phccl_private is not reachable through the REST API; the security-definer functions above call into it as their owner
