-- PHCCL 010 — one assigned scorer per match + Super Admin settings, health check and audit viewer.
-- Run AFTER 001…009. Safe to re-run.
--
-- THE PROBLEM (found while reading 001–009)
--   A match id was just a client-made UUID. The first Scorer to publish it became its owner, and ANY account with the
--   Scorer role could publish ANY new match id. Nothing said "this match belongs to that scorer": two scorers could
--   publish the same fixture, a scorer could invent a match, the creator could not hand a match to a chosen person, and a
--   finished result could be overwritten. Same account on two phones could also push two different scoreboards.
--
-- THE FIX (modelled on Play-Cricket PCS / MyCricket / PlayHQ / CricHeroes: ONE live scorer per match, enforced by the server)
--   1. phccl_match_assignments   one row per match: creator, the single assigned scorer, setup (teams, squads, overs), status.
--   2. phccl_publish_score(...)  the ONLY way a scorer can write a public score. Checks: Scorer role, assigned to THIS match,
--                                match not cancelled / not finished (unless admin), and a single active DEVICE (session lock).
--   3. Direct scorer writes to phccl_public_scores are removed (only the admin policy remains).
--   4. Settings (Super Admin): require assignment · scorers may self-assign · lock finished matches · device-lock timeout.
--   5. phccl_system_health()     read-only checks for the Settings page (the SQL diagnostics.sql, as a button).
--   6. phccl_list_admin_log()    audit trail viewer for the Settings page.
create extension if not exists pgcrypto;

-- ═══ 1. settings ═══════════════════════════════════════════════════════════════════════════════════════════
create table if not exists public.phccl_settings(
  key text primary key,
  value jsonb not null,
  updated_by uuid,
  updated_at timestamptz not null default now());
alter table public.phccl_settings enable row level security;
revoke all on public.phccl_settings from anon, authenticated;

create or replace function public.phccl_setting(p_key text) returns jsonb
language sql stable security definer set search_path=public as $$
  select coalesce((select value from public.phccl_settings where key=p_key),
    case p_key when 'require_scorer_assignment' then 'true'::jsonb
               when 'scorers_may_self_assign'   then 'true'::jsonb
               when 'lock_completed_matches'    then 'true'::jsonb
               when 'session_ttl_seconds'       then '90'::jsonb end)
$$;

create or replace function public.phccl_get_settings() returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object(
    'require_scorer_assignment',public.phccl_setting('require_scorer_assignment'),
    'scorers_may_self_assign',  public.phccl_setting('scorers_may_self_assign'),
    'lock_completed_matches',   public.phccl_setting('lock_completed_matches'),
    'session_ttl_seconds',      public.phccl_setting('session_ttl_seconds'))
$$;

create or replace function public.phccl_set_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_super_admin() then raise exception 'Super Admins only' using errcode='42501'; end if;
  if p_key in ('require_scorer_assignment','scorers_may_self_assign','lock_completed_matches') then
    if jsonb_typeof(p_value)<>'boolean' then raise exception '% must be on or off',p_key; end if;
  elsif p_key='session_ttl_seconds' then
    if jsonb_typeof(p_value)<>'number' or (p_value#>>'{}')::numeric<>trunc((p_value#>>'{}')::numeric)
       or (p_value#>>'{}')::int not between 30 and 600 then raise exception 'session_ttl_seconds must be a whole number from 30 to 600'; end if;
  else raise exception 'Unknown setting %',p_key; end if;
  insert into public.phccl_settings(key,value,updated_by,updated_at) values(p_key,p_value,(select auth.uid()),now())
  on conflict(key) do update set value=excluded.value, updated_by=excluded.updated_by, updated_at=now();
  perform public.phccl_log('setting',p_key,p_value::text);
end $$;

-- ═══ 2. match registry ═════════════════════════════════════════════════════════════════════════════════════
create table if not exists public.phccl_match_assignments(
  match_id uuid primary key,
  created_by uuid references auth.users(id) on delete set null,
  scorer_id uuid references auth.users(id) on delete set null,      -- null = scorer account was deleted → needs a new scorer
  title text not null default '',
  team_a text not null default '',
  team_b text not null default '',
  overs int check (overs is null or overs between 1 and 99),
  setup jsonb not null default '{}'::jsonb,                          -- teams, squads, rules: lets the assigned scorer open the match
  status text not null default 'scheduled' check (status in ('scheduled','live','completed','cancelled')),
  session_id text,                                                   -- the ONE device currently scoring
  session_at timestamptz,
  created_at timestamptz not null default now(),
  assigned_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint phccl_setup_size check (octet_length(setup::text)<100000));
create index if not exists phccl_assign_scorer on public.phccl_match_assignments(scorer_id) where status in ('scheduled','live');
alter table public.phccl_match_assignments enable row level security;
revoke all on public.phccl_match_assignments from anon, authenticated;     -- every read/write goes through the functions below

-- true when the caller is the Team Admin of a team in this match's setup
create or replace function public.phccl_ta_of_match(p_setup jsonb) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from jsonb_array_elements_text(case when jsonb_typeof(p_setup->'teamIds')='array' then p_setup->'teamIds' else '[]'::jsonb end) t(id)
                where public.phccl_owns_team(t.id))
$$;

create or replace function public.phccl_register_match(p_match_id uuid, p_scorer_email text, p_setup jsonb default '{}'::jsonb,
  p_title text default '', p_team_a text default '', p_team_b text default '', p_overs int default null) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); em text:=lower(trim(coalesce(p_scorer_email,''))); tid uuid; tconf timestamptz;
  adm boolean:=public.phccl_is_admin(); ta boolean; selfok boolean:=public.phccl_setting('scorers_may_self_assign')='true'::jsonb;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  if p_match_id='00000000-0000-0000-0000-000000000002'::uuid then raise exception 'Reserved id' using errcode='42501'; end if;
  if p_setup is null or jsonb_typeof(p_setup)<>'object' then p_setup:='{}'::jsonb; end if;
  if octet_length(p_setup::text)>=100000 then raise exception 'Match setup is too large'; end if;
  if p_overs is not null and p_overs not between 1 and 99 then raise exception 'Overs must be 1–99'; end if;
  select id,email_confirmed_at into tid,tconf from auth.users where lower(email)=em;
  if tid is null then raise exception 'No account with that e-mail'; end if;
  if tconf is null then raise exception 'That account has not confirmed its e-mail yet'; end if;
  if not exists(select 1 from public.phccl_roles where user_id=tid and role in ('scorer','team_admin','admin','super_admin')) then
    raise exception 'That account is not a Scorer — grant it the Scorer role first'; end if;
  ta:=public.phccl_ta_of_match(p_setup);
  if tid=uid then
    if not (adm or ta or selfok) then raise exception 'Self-assignment is switched off — ask an Admin or the Team Admin to assign you' using errcode='42501'; end if;
  elsif not (adm or ta) then
    raise exception 'Only an Admin or the Team Admin of a playing team can assign another scorer' using errcode='42501';
  end if;
  insert into public.phccl_match_assignments(match_id,created_by,scorer_id,title,team_a,team_b,overs,setup)
  values(p_match_id,uid,tid,left(coalesce(p_title,''),120),left(coalesce(p_team_a,''),60),left(coalesce(p_team_b,''),60),p_overs,p_setup)
  on conflict(match_id) do nothing;
  if not found then raise exception 'This match is already registered — use Change scorer instead'; end if;
  perform public.phccl_log('match_assign',em,p_match_id::text||' '||left(coalesce(p_team_a,''),40)||' v '||left(coalesce(p_team_b,''),40));
  return jsonb_build_object('match_id',p_match_id,'scorer',em);
end $$;

create or replace function public.phccl_reassign_match(p_match_id uuid, p_scorer_email text, p_reason text default '') returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); em text:=lower(trim(coalesce(p_scorer_email,''))); tid uuid; tconf timestamptz;
  a public.phccl_match_assignments%rowtype; adm boolean:=public.phccl_is_admin(); old text;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not (adm or a.created_by=uid or a.scorer_id=uid or public.phccl_ta_of_match(a.setup)) then
    raise exception 'Only an Admin, the match creator, the Team Admin or the current scorer can change the scorer' using errcode='42501'; end if;
  if a.status='cancelled' then raise exception 'This match was cancelled'; end if;
  if a.status='completed' and not adm then raise exception 'The match is finished — only an Admin can change its scorer'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason (it is written to the audit log)'; end if;
  select id,email_confirmed_at into tid,tconf from auth.users where lower(email)=em;
  if tid is null then raise exception 'No account with that e-mail'; end if;
  if tconf is null then raise exception 'That account has not confirmed its e-mail yet'; end if;
  if not exists(select 1 from public.phccl_roles where user_id=tid and role in ('scorer','team_admin','admin','super_admin')) then
    raise exception 'That account is not a Scorer — grant it the Scorer role first'; end if;
  if tid=uid and a.scorer_id is distinct from uid and not (adm or a.created_by=uid or public.phccl_ta_of_match(a.setup) or public.phccl_setting('scorers_may_self_assign')='true'::jsonb) then
    raise exception 'Self-assignment is switched off' using errcode='42501'; end if;
  select email into old from auth.users where id=a.scorer_id;
  update public.phccl_match_assignments set scorer_id=tid, assigned_at=now(), updated_at=now(), session_id=null, session_at=null where match_id=p_match_id;
  update public.phccl_public_scores set owner_id=tid where id=p_match_id;      -- the public row follows the new scorer
  perform public.phccl_log('match_reassign',em,p_match_id::text||' from '||coalesce(old,'(none)')||' — '||left(trim(p_reason),150));
  return jsonb_build_object('match_id',p_match_id,'scorer',em);
end $$;

create or replace function public.phccl_cancel_match(p_match_id uuid, p_reason text default '') returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not (public.phccl_is_admin() or a.created_by=uid or public.phccl_ta_of_match(a.setup)) then
    raise exception 'Only an Admin, the match creator or the Team Admin can cancel a match' using errcode='42501'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason'; end if;
  update public.phccl_match_assignments set status='cancelled', session_id=null, session_at=null, updated_at=now() where match_id=p_match_id;
  update public.phccl_public_scores set published=false, updated_at=now() where id=p_match_id;
  perform public.phccl_log('match_cancel',p_match_id::text,left(trim(p_reason),150));
end $$;

-- a finished match can be re-opened (scorer pressed Finish by mistake / result under review) — never by the scorer alone
create or replace function public.phccl_reopen_match(p_match_id uuid, p_reason text default '') returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype;
begin
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then raise exception 'Match is not registered'; end if;
  if not (public.phccl_is_admin() or a.created_by=uid or public.phccl_ta_of_match(a.setup)) then
    raise exception 'Only an Admin, the match creator or the Team Admin can re-open a finished match' using errcode='42501'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Give a short reason'; end if;
  update public.phccl_match_assignments set status='live', completed_at=null, updated_at=now() where match_id=p_match_id and status in ('completed','cancelled');
  perform public.phccl_log('match_reopen',p_match_id::text,left(trim(p_reason),150));
end $$;

create or replace function public.phccl_my_assigned_matches() returns table(
  match_id uuid, title text, team_a text, team_b text, overs int, status text, setup jsonb, created_by_email text, assigned_at timestamptz, locked_elsewhere boolean)
language sql stable security definer set search_path=public,auth as $$
  select a.match_id,a.title,a.team_a,a.team_b,a.overs,a.status,a.setup,
         (select email from auth.users where id=a.created_by), a.assigned_at,
         (a.session_id is not null and a.session_at>now()-make_interval(secs=>(public.phccl_setting('session_ttl_seconds'))::text::int))
  from public.phccl_match_assignments a
  where a.scorer_id=(select auth.uid()) and a.status in ('scheduled','live') and public.phccl_is_scorer()
  order by a.assigned_at desc
$$;

create or replace function public.phccl_list_match_assignments(p_status text default 'open', p_limit int default 100) returns table(
  match_id uuid, title text, team_a text, team_b text, overs int, status text, scorer_email text, created_by_email text,
  created_at timestamptz, updated_at timestamptz, session_active boolean, can_manage boolean)
language sql stable security definer set search_path=public,auth as $$
  select a.match_id,a.title,a.team_a,a.team_b,a.overs,a.status,
         (select email from auth.users where id=a.scorer_id),(select email from auth.users where id=a.created_by),
         a.created_at,a.updated_at,
         (a.session_id is not null and a.session_at>now()-make_interval(secs=>(public.phccl_setting('session_ttl_seconds'))::text::int)),
         (public.phccl_is_admin() or a.created_by=(select auth.uid()) or public.phccl_ta_of_match(a.setup))
  from public.phccl_match_assignments a
  where public.phccl_is_scorer()
    and (public.phccl_is_admin() or a.created_by=(select auth.uid()) or a.scorer_id=(select auth.uid()) or public.phccl_ta_of_match(a.setup))
    and case coalesce(p_status,'open') when 'open' then a.status in ('scheduled','live') when 'all' then true else a.status=p_status end
  order by a.updated_at desc
  limit least(greatest(coalesce(p_limit,100),1),500)
$$;

-- ═══ 3. one active device per match ════════════════════════════════════════════════════════════════════════
-- p_takeover=true lets the ASSIGNED scorer move scoring to this device (dead battery, new phone). Anyone else is refused.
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
  update public.phccl_match_assignments set session_id=p_session, session_at=now(), updated_at=now() where match_id=p_match_id;
  return jsonb_build_object('ok',true,'ttl',ttl);
end $$;

create or replace function public.phccl_release_scoring(p_match_id uuid, p_session text) returns void
language sql security definer set search_path=public,auth as $$
  update public.phccl_match_assignments set session_id=null, session_at=null
   where match_id=p_match_id and scorer_id=(select auth.uid()) and session_id=p_session
$$;

-- ═══ 4. publishing: the only door ══════════════════════════════════════════════════════════════════════════
create or replace function public.phccl_publish_score(p_match_id uuid, p_snapshot jsonb, p_session text default null) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; adm boolean:=public.phccl_is_admin(); st text;
  ttl int:=(public.phccl_setting('session_ttl_seconds'))::text::int;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Your account is not a scorer' using errcode='42501'; end if;
  if p_match_id='00000000-0000-0000-0000-000000000002'::uuid then raise exception 'Reserved id' using errcode='42501'; end if;
  if p_snapshot is null or jsonb_typeof(p_snapshot)<>'object' then raise exception 'Invalid score data'; end if;
  if octet_length(p_snapshot::text)>=300000 then raise exception 'Score data is too large'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  if not found then
    if public.phccl_setting('require_scorer_assignment')='true'::jsonb then
      raise exception 'This match has no assigned scorer. Ask an Admin or the match creator to assign one.' using errcode='42501'; end if;
    insert into public.phccl_match_assignments(match_id,created_by,scorer_id,team_a,team_b,overs,status)       -- legacy mode: first publisher becomes the scorer
    values(p_match_id,uid,uid,left(coalesce(p_snapshot->>'teamA',''),60),left(coalesce(p_snapshot->>'teamB',''),60),
           case when (p_snapshot->>'overs') ~ '^\d{1,2}$' and (p_snapshot->>'overs')::int between 1 and 99 then (p_snapshot->>'overs')::int end,'live')
    returning * into a;
  end if;
  if a.status='cancelled' then raise exception 'This match was cancelled by an Admin' using errcode='42501'; end if;
  if a.status='completed' and not adm and public.phccl_setting('lock_completed_matches')='true'::jsonb then
    raise exception 'The result is final and locked. Ask an Admin or the Team Admin to re-open the match' using errcode='42501'; end if;
  if a.scorer_id is distinct from uid then
    if not adm then raise exception 'You are not the assigned scorer for this match' using errcode='42501'; end if;
    perform public.phccl_log('admin_publish',p_match_id::text,'Admin published a score for a match assigned to someone else');
  elsif p_session is not null then
    if length(p_session) not between 8 and 80 then raise exception 'Invalid device session'; end if;
    if a.session_id is not null and a.session_id<>p_session and a.session_at>now()-make_interval(secs=>ttl) then
      raise exception 'Another device is scoring this match right now. Take over on this device, or wait up to % seconds',ttl; end if;
  end if;
  st:=case when p_snapshot->>'status'='completed' then 'completed' else 'live' end;
  update public.phccl_match_assignments set status=st, updated_at=now(),
         completed_at=case when st='completed' then coalesce(completed_at,now()) else null end,
         session_id=case when scorer_id=uid and p_session is not null then p_session else session_id end,
         session_at=case when scorer_id=uid and p_session is not null then now() else session_at end
   where match_id=p_match_id;
  insert into public.phccl_public_scores(id,owner_id,published,score_snapshot,updated_at)
  values(p_match_id,a.scorer_id,true,p_snapshot,now())
  on conflict(id) do update set owner_id=excluded.owner_id, published=true, score_snapshot=excluded.score_snapshot, updated_at=now();
  return jsonb_build_object('ok',true,'status',st);
end $$;

create or replace function public.phccl_withdraw_score(p_match_id uuid, p_delete boolean default false) returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; adm boolean:=public.phccl_is_admin();
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Your account is not a scorer' using errcode='42501'; end if;
  if p_match_id='00000000-0000-0000-0000-000000000002'::uuid and not adm then raise exception 'Reserved id' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id;
  if found and not adm then
    if a.scorer_id is distinct from uid then raise exception 'You are not the assigned scorer for this match' using errcode='42501'; end if;
    if a.status='completed' and public.phccl_setting('lock_completed_matches')='true'::jsonb then
      raise exception 'The result is final — ask an Admin to remove it' using errcode='42501'; end if;
  elsif not found and not adm then
    if not exists(select 1 from public.phccl_public_scores where id=p_match_id and owner_id=uid) then raise exception 'Not your match' using errcode='42501'; end if;
  end if;
  if p_delete then delete from public.phccl_public_scores where id=p_match_id;
  else update public.phccl_public_scores set published=false, updated_at=now() where id=p_match_id; end if;
  if found then update public.phccl_match_assignments set session_id=null, session_at=null where match_id=p_match_id; end if;
end $$;

-- ═══ 5. existing rows keep working: whoever published a match is its assigned scorer ═══════════════════════
insert into public.phccl_match_assignments(match_id,created_by,scorer_id,title,team_a,team_b,overs,status,created_at,updated_at,completed_at)
select s.id,s.owner_id,s.owner_id,'',left(coalesce(s.score_snapshot->>'teamA',''),60),left(coalesce(s.score_snapshot->>'teamB',''),60),
       case when (s.score_snapshot->>'overs') ~ '^\d{1,2}$' and (s.score_snapshot->>'overs')::int between 1 and 99 then (s.score_snapshot->>'overs')::int end,
       case when s.score_snapshot->>'status'='completed' then 'completed' else 'live' end, s.updated_at, s.updated_at,
       case when s.score_snapshot->>'status'='completed' then s.updated_at end
from public.phccl_public_scores s
where s.id<>'00000000-0000-0000-0000-000000000002'::uuid
on conflict(match_id) do nothing;

-- scorers no longer write the public table directly — only phccl_publish_score / phccl_withdraw_score (and Admin moderation)
drop policy if exists "owner creates score" on public.phccl_public_scores;
drop policy if exists "owner updates score" on public.phccl_public_scores;
drop policy if exists "owner deletes score" on public.phccl_public_scores;

-- ═══ 6. Super Admin: audit log viewer + health check ═══════════════════════════════════════════════════════
create or replace function public.phccl_list_admin_log(p_limit int default 60, p_action text default null) returns table(
  id bigint, at timestamptz, actor_email text, action text, target text, detail text)
language plpgsql stable security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_super_admin() then raise exception 'Super Admins only' using errcode='42501'; end if;
  return query select l.id,l.at,l.actor_email,l.action,l.target_email,l.detail from public.phccl_admin_log l
    where p_action is null or p_action='' or l.action=p_action order by l.id desc limit least(greatest(coalesce(p_limit,60),1),300);
end $$;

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
   where n.nspname='public' and p.proname like 'phccl\_%' and p.proname<>'phccl_submit_registration' and has_function_privilege('anon',p.oid,'EXECUTE');
  return query select 4,'database','functions an anonymous visitor can run',case when c>0 then 'FAIL' else 'OK' end,
    case when c>0 then c||': '||left(v,300)||' — re-run 006_security_hardening.sql' else 'Only phccl_submit_registration is public.' end;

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
   where a.status in ('scheduled','live') and (a.scorer_id is null or not exists(select 1 from public.phccl_roles r where r.user_id=a.scorer_id and r.role in ('scorer','team_admin','admin','super_admin')));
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
end $$;

-- ═══ 7. order-proof grants (same rule as 006): nobody anonymous, signed-in users only; internal helpers stay private ═══
revoke execute on function public.phccl_ta_of_match(jsonb) from public, anon;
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
