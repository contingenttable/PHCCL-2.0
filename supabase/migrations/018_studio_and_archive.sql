-- PHCCL 018 — server-confirmed deletion, stable squad ids, Broadcast Studio, match reports, season archives.
-- Run AFTER 001…017. Safe to re-run. Adds; it does not change or drop any existing table.
--
--   1. phccl_delete_match / phccl_delete_team   say exactly what was removed, so the app can wait for the server before it forgets anything
--   2. phccl_league_directory                   now carries each player's stable id next to the name
--   3. phccl_broadcasts                         what the OBS overlay shows, plus the public YouTube link (never a stream key)
--   4. phccl_match_reports                      a report is public only after an Admin approved that exact text
--   5. phccl_season_archives                    a frozen, read-only copy of a finished season
--
-- SECURITY MODEL: every table has row-level security. The public may only SELECT the listed columns of approved / published rows.
-- All writes go through the security-definer functions below, which check the caller's role.

-- ═══ 1. deletion ═════════════════════════════════════════════════════════════════════════════════════════
create or replace function public.phccl_delete_match(p_match_id uuid) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype; adm boolean:=public.phccl_is_admin(); reg boolean; gone int; r text;
begin
  if uid is null or not public.phccl_is_scorer() then raise exception 'Your account is not a scorer' using errcode='42501'; end if;
  if p_match_id='00000000-0000-0000-0000-000000000002'::uuid then raise exception 'Reserved id' using errcode='42501'; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id for update;
  reg:=found;
  if reg and not adm then                                                     -- same rules as phccl_withdraw_score (010)
    if a.scorer_id is distinct from uid then raise exception 'You are not the assigned scorer for this match' using errcode='42501'; end if;
    if a.status='completed' and public.phccl_setting('lock_completed_matches')='true'::jsonb then
      raise exception 'The result is final — ask an Admin to remove it' using errcode='42501'; end if;
  elsif not reg and not adm then
    if not exists(select 1 from public.phccl_public_scores where id=p_match_id and owner_id=uid) then raise exception 'Not your match' using errcode='42501'; end if;
  end if;
  delete from public.phccl_public_scores where id=p_match_id; get diagnostics gone=row_count;
  delete from public.phccl_broadcasts where match_id=p_match_id;
  delete from public.phccl_match_reports where match_id=p_match_id;
  if reg then update public.phccl_match_assignments set status='cancelled',session_id=null,session_at=null,updated_at=now() where match_id=p_match_id; end if;
  r:=coalesce(nullif(a.team_a,'')||' v '||nullif(a.team_b,''),p_match_id::text);
  perform public.phccl_log('delete_match',r,p_match_id::text);
  return jsonb_build_object('ok',true,'match_id',p_match_id,'public_rows_removed',gone,'assignment_closed',reg);
end $$;

create or replace function public.phccl_delete_team(p_team_id text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare nm text; gone int;
begin
  if not public.phccl_is_admin() then raise exception 'Only league admins can delete a shared team' using errcode='42501'; end if;
  select name into nm from public.phccl_teams where id::text=p_team_id;
  if nm is null then return jsonb_build_object('ok',true,'removed',0); end if;   -- already gone: the wanted end state
  delete from public.phccl_team_scorers where team_id=p_team_id;
  delete from public.phccl_team_nominees where team_id=p_team_id;
  delete from public.phccl_teams where id::text=p_team_id; get diagnostics gone=row_count;
  perform public.phccl_log('delete_team',nm,p_team_id);
  return jsonb_build_object('ok',true,'removed',gone);
end $$;

-- ═══ 2. stable player ids in the shared squads ═══════════════════════════════════════════════════════════
-- players = [{"id":"…","name":"…"}] when the app knows the id, a plain name for older rows. Still no e-mail, no mobile, no owner.
create or replace function public.phccl_league_directory()
returns table(id uuid,name text,city text,captain text,players jsonb)
language plpgsql stable security definer set search_path=public as $$
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode='42501'; end if;
  return query
    select t.id,t.name,t.city,t.captain,
           coalesce((select jsonb_agg(case when jsonb_typeof(e)='object' and coalesce(e->>'id','')<>'' then jsonb_build_object('id',left(e->>'id',64),'name',e->>'name')
                                           when jsonb_typeof(e)='string' then e else to_jsonb(e->>'name') end)
                     from jsonb_array_elements(coalesce(t.players,'[]'::jsonb)) e
                     where coalesce(case when jsonb_typeof(e)='string' then e#>>'{}' else e->>'name' end,'')<>''),'[]'::jsonb)
    from public.phccl_teams t order by t.name;
end $$;

-- ═══ 3. Broadcast Studio ═════════════════════════════════════════════════════════════════════════════════
create table if not exists public.phccl_broadcasts(
  match_id uuid primary key,
  overlay jsonb not null default '{}' check (jsonb_typeof(overlay)='object' and octet_length(overlay::text)<=4000),
  video_id text check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  video_zero_at timestamptz,                         -- the clock time at which the video is at 0:00 (video ↔ ball sync)
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now());
create index if not exists phccl_broadcasts_updated_by on public.phccl_broadcasts(updated_by);
alter table public.phccl_broadcasts enable row level security;
revoke all on public.phccl_broadcasts from anon, authenticated;
grant select(match_id,overlay,video_id,video_zero_at,updated_at) on public.phccl_broadcasts to anon, authenticated;
drop policy if exists "broadcast settings of published matches are public" on public.phccl_broadcasts;
create policy "broadcast settings of published matches are public" on public.phccl_broadcasts for select to anon, authenticated
  using (exists(select 1 from public.phccl_public_scores s where s.id=match_id and s.published));

create or replace function phccl_private.may_run_match(p_match_id uuid) returns boolean
language plpgsql stable security definer set search_path=public,auth as $$
declare uid uuid:=(select auth.uid()); a public.phccl_match_assignments%rowtype;
begin
  if uid is null or not public.phccl_is_scorer() then return false; end if;
  if public.phccl_is_admin() then return true; end if;
  select * into a from public.phccl_match_assignments where match_id=p_match_id;
  if not found then return false; end if;
  return coalesce(a.scorer_id=uid,false) or coalesce(a.backup_scorer_id=uid,false) or phccl_private.can_manage(a);
end $$;
revoke all on function phccl_private.may_run_match(uuid) from public, anon, authenticated;

-- p_video_id: null = leave as it is, '' = remove the video
create or replace function public.phccl_set_broadcast(p_match_id uuid, p_overlay jsonb default null, p_video_id text default null, p_video_zero_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare k text; row public.phccl_broadcasts%rowtype;
begin
  if not phccl_private.may_run_match(p_match_id) then raise exception 'Only this match''s scorer, its coordinator or an Admin can run the broadcast' using errcode='42501'; end if;
  if p_overlay is not null then
    if jsonb_typeof(p_overlay)<>'object' or octet_length(p_overlay::text)>4000 then raise exception 'Overlay settings are too large'; end if;
    for k in select jsonb_object_keys(p_overlay) loop
      if k !~ '^[a-zA-Z]{1,16}$' or k ~* 'key|secret|token|pass|rtmp' then raise exception 'Overlay setting "%" is not allowed',left(k,20); end if; end loop;
  end if;
  if coalesce(p_video_id,'')<>'' and p_video_id !~ '^[A-Za-z0-9_-]{11}$' then raise exception 'That is not a YouTube video id'; end if;
  insert into public.phccl_broadcasts as b(match_id,overlay,video_id,video_zero_at,updated_by)
  values(p_match_id,coalesce(p_overlay,'{}'),nullif(p_video_id,''),p_video_zero_at,(select auth.uid()))
  on conflict(match_id) do update set overlay=coalesce(p_overlay,b.overlay),
    video_id=case when p_video_id is null then b.video_id else nullif(p_video_id,'') end,
    video_zero_at=case when p_video_id='' then null else coalesce(p_video_zero_at,b.video_zero_at) end,
    updated_by=(select auth.uid()),updated_at=now()
  returning * into row;
  return jsonb_build_object('ok',true,'overlay',row.overlay,'video_id',row.video_id,'video_zero_at',row.video_zero_at,'updated_at',row.updated_at);
end $$;

-- ═══ 4. match reports: draft → approved ═════════════════════════════════════════════════════════════════
create table if not exists public.phccl_match_reports(
  match_id uuid primary key,
  title text not null check (length(title) between 1 and 140),
  body text not null check (length(body) between 1 and 8000),
  status text not null default 'draft' check (status in ('draft','approved')),
  author_id uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  updated_at timestamptz not null default now(),
  check ((status='approved')=(approved_at is not null)));
create index if not exists phccl_reports_public on public.phccl_match_reports(approved_at desc, match_id) where status='approved';
create index if not exists phccl_reports_author on public.phccl_match_reports(author_id);
create index if not exists phccl_reports_approver on public.phccl_match_reports(approved_by);
alter table public.phccl_match_reports enable row level security;
revoke all on public.phccl_match_reports from anon, authenticated;
grant select(match_id,title,body,status,approved_at,updated_at) on public.phccl_match_reports to anon, authenticated;
drop policy if exists "approved reports are public" on public.phccl_match_reports;
create policy "approved reports are public" on public.phccl_match_reports for select to anon, authenticated using (status='approved');

-- Saving always produces a draft: an approved report that is edited has to be approved again.
create or replace function public.phccl_save_report(p_match_id uuid, p_title text, p_body text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
begin
  if not phccl_private.may_run_match(p_match_id) then raise exception 'Only this match''s scorer, its coordinator or an Admin can write its report' using errcode='42501'; end if;
  if length(trim(coalesce(p_title,'')))=0 or length(trim(coalesce(p_body,'')))=0 then raise exception 'A report needs a title and some text'; end if;
  if length(p_title)>140 or length(p_body)>8000 then raise exception 'The report is too long'; end if;
  insert into public.phccl_match_reports(match_id,title,body,author_id) values(p_match_id,trim(p_title),trim(p_body),(select auth.uid()))
  on conflict(match_id) do update set title=excluded.title,body=excluded.body,status='draft',approved_by=null,approved_at=null,author_id=excluded.author_id,updated_at=now();
  return jsonb_build_object('ok',true,'status','draft');
end $$;

-- The Admin approves the text they read: p_seen is the updated_at they were shown; a later edit makes the approval fail.
create or replace function public.phccl_approve_report(p_match_id uuid, p_approve boolean, p_seen timestamptz) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare r public.phccl_match_reports%rowtype;
begin
  if not public.phccl_is_admin() then raise exception 'Only league admins can approve a report' using errcode='42501'; end if;
  select * into r from public.phccl_match_reports where match_id=p_match_id for update;
  if not found then raise exception 'There is no report for this match'; end if;
  if p_approve and r.updated_at is distinct from p_seen then raise exception 'The report was changed after you opened it. Read it again before approving'; end if;
  update public.phccl_match_reports set status=case when p_approve then 'approved' else 'draft' end,
    approved_by=case when p_approve then (select auth.uid()) end, approved_at=case when p_approve then now() end where match_id=p_match_id;
  perform public.phccl_log(case when p_approve then 'approve_report' else 'unapprove_report' end,left(r.title,80),p_match_id::text);
  return jsonb_build_object('ok',true,'status',case when p_approve then 'approved' else 'draft' end);
end $$;

-- Drafts are visible only to the people who may work on them.
create or replace function public.phccl_list_reports(p_limit int default 100) returns table(match_id uuid,title text,body text,status text,approved_at timestamptz,updated_at timestamptz)
language plpgsql stable security definer set search_path=public,auth as $$
begin
  if not public.phccl_is_scorer() then raise exception 'Scorer role required' using errcode='42501'; end if;
  return query select r.match_id,r.title,r.body,r.status,r.approved_at,r.updated_at from public.phccl_match_reports r
    where public.phccl_is_admin() or phccl_private.may_run_match(r.match_id) order by r.updated_at desc limit least(greatest(coalesce(p_limit,100),1),300);
end $$;

-- ═══ 5. season archives ═════════════════════════════════════════════════════════════════════════════════
create table if not exists public.phccl_season_archives(
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=1500000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now());
create unique index if not exists phccl_archives_name on public.phccl_season_archives(lower(trim(name)));
create index if not exists phccl_archives_creator on public.phccl_season_archives(created_by);
alter table public.phccl_season_archives enable row level security;
revoke all on public.phccl_season_archives from anon, authenticated;
grant select(id,name,payload,created_at) on public.phccl_season_archives to anon, authenticated;
drop policy if exists "season archives are public" on public.phccl_season_archives;
create policy "season archives are public" on public.phccl_season_archives for select to anon, authenticated using (true);

-- An archive is written once. To correct one, an Admin deletes it and archives again; both are logged.
create or replace function public.phccl_archive_season(p_name text, p_payload jsonb) returns uuid
language plpgsql security definer set search_path=public,auth as $$
declare nid uuid;
begin
  if not public.phccl_is_admin() then raise exception 'Only league admins can archive a season' using errcode='42501'; end if;
  if length(trim(coalesce(p_name,''))) not between 1 and 80 then raise exception 'Give the season a name of 1 to 80 characters'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>1500000 then raise exception 'The season archive is too large'; end if;
  insert into public.phccl_season_archives(name,payload,created_by) values(trim(p_name),p_payload,(select auth.uid())) returning id into nid;
  perform public.phccl_log('archive_season',trim(p_name),nid::text);
  return nid;
exception when unique_violation then raise exception 'A season with that name is already archived';
end $$;
create or replace function public.phccl_delete_archive(p_id uuid) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare nm text;
begin
  if not public.phccl_is_super_admin() then raise exception 'Super Admins only' using errcode='42501'; end if;
  delete from public.phccl_season_archives where id=p_id returning name into nm;
  if nm is not null then perform public.phccl_log('delete_archive',nm,p_id::text); end if;
  return jsonb_build_object('ok',true,'removed',(nm is not null)::int);
end $$;

-- ═══ 6. paging index for the public score list and the read-only API ════════════════════════════════════
create index if not exists phccl_scores_public_page on public.phccl_public_scores(updated_at desc, id) where published;

-- ═══ 7. close a door that an older file can reopen ═══════════════════════════════════════════════════════
-- 006 creates policies that let a scorer write the public score table directly; 010 removed them. Running 006 again (which the Health check used to
-- advise) brought them back, so a scorer could skip the "assigned scorer" rule. Removed again here, and the Health check now watches for it.
drop policy if exists "owner creates score" on public.phccl_public_scores;
drop policy if exists "owner updates score" on public.phccl_public_scores;
drop policy if exists "owner deletes score" on public.phccl_public_scores;

-- 011's check with three changes: the visitor counter (013) is a known public function, the advice names this file, and the policies above are checked.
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
   where n.nspname='public' and p.proname like 'phccl\_%' and p.proname not in ('phccl_submit_registration','phccl_toss_status_by_token','phccl_toss_by_token','phccl_online_stats','phccl_presence_ping') and has_function_privilege('anon',p.oid,'EXECUTE');
  return query select 4,'database','functions an anonymous visitor can run',case when c>0 then 'FAIL' else 'OK' end,
    case when c>0 then c||': '||left(v,300)||' — re-run 018_studio_and_archive.sql' else 'Only team registration, the two captain toss-link functions and the visitor counter are public.' end;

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

  select count(*),string_agg(pol.polname,', ') into c,v from pg_policy pol where pol.polrelid='public.phccl_public_scores'::regclass and pol.polname in ('owner creates score','owner updates score','owner deletes score');
  return query select 7,'database','scorers can write scores around the assignment check',case when c>0 then 'FAIL' else 'OK' end,case when c>0 then v||' — re-run 018_studio_and_archive.sql' else 'none' end;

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

-- ═══ 8. grants: signed-in users only (each function checks the role itself) ═════════════════════════════
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and p.proname in ('phccl_delete_match','phccl_delete_team','phccl_league_directory','phccl_set_broadcast','phccl_save_report',
             'phccl_approve_report','phccl_list_reports','phccl_archive_season','phccl_delete_archive','phccl_system_health') loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
-- public on purpose: the visitor counter (013) and the captains' toss links (011). Re-running 006 takes these grants away, so they are given again here.
grant execute on function public.phccl_online_stats() to anon, authenticated;
grant execute on function public.phccl_presence_ping(text,text) to anon, authenticated;
grant execute on function public.phccl_toss_status_by_token(text) to anon, authenticated;
grant execute on function public.phccl_toss_by_token(text,text,text) to anon, authenticated;
