#!/bin/bash
# Migration 018 — deletion, Broadcast Studio, reports, archives. Needs scratch PostgreSQL with stub + 001…018 (see tests/run.sh).
DB="psql -h ${PGHOST_DIR:-/tmp} -p ${PGPORT_T:-54329} -U pgtest -X -q -t -A ${DBN:-t}"
pass=0; fail=0
as(){ local role=$1 uid=$2 sql=$3; $DB -c "begin; set local role $role; select set_config('request.jwt.claim.sub','$uid',true); $sql; commit;" 2>&1 | grep -v "^set_config\|^$" | { [ -n "$uid" ] && grep -vx "$uid" || cat; }; }
expect(){ local name=$1 want=$2 got=$3; if echo "$got" | grep -qiE "$want"; then pass=$((pass+1)); echo "PASS  $name"; else fail=$((fail+1)); echo "FAIL  $name  (wanted /$want/, got: $(echo $got | cut -c1-220))"; fi; }
id(){ $DB -c "select id from auth.users where email='$1'"; }
$DB <<SQL >/dev/null
delete from public.phccl_match_assignments; delete from public.phccl_public_scores; delete from public.phccl_broadcasts; delete from public.phccl_match_reports; delete from public.phccl_season_archives; delete from public.phccl_teams;
delete from public.phccl_roles where user_id in (select id from auth.users where email like '%@st.example'); delete from auth.users where email like '%@st.example';
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at)
select gen_random_uuid(),'authenticated','authenticated',e,'x',now(),now(),now() from (values ('sa@st.example'),('adm@st.example'),('s1@st.example'),('s2@st.example'),('ply@st.example')) v(e);
SQL
SA=$(id sa@st.example); ADM=$(id adm@st.example); S1=$(id s1@st.example); S2=$(id s2@st.example); PLY=$(id ply@st.example)
$DB -c "insert into public.phccl_roles(user_id,role) values('$SA','super_admin'),('$ADM','admin'),('$S1','scorer'),('$S2','scorer'),('$PLY','player')" >/dev/null
M1=aaaaaaaa-1111-1111-1111-111111111111; M2=aaaaaaaa-2222-2222-2222-222222222222; T1=bbbbbbbb-1111-1111-1111-111111111111
SETUP='{"teamIds":["a","b"],"overs":10,"battingFirst":{"id":"a","name":"Alpha","players":["P1","P2"]},"bowlingFirst":{"id":"b","name":"Beta","players":["Q1","Q2"]}}'
SNAP='{"teamA":"Alpha","teamB":"Beta","overs":10,"status":"live"}'
for m in $M1 $M2; do as authenticated $ADM "select public.phccl_register_match('$m','s1@st.example','$SETUP'::jsonb,'Final','Alpha','Beta',10)" >/dev/null; as authenticated $S1 "select public.phccl_publish_score('$m','$SNAP','dev-AAAAAAAA')" >/dev/null; done

echo "=== A. broadcast settings ==="
expect "assigned scorer sets overlay and video" '"ok": true' "$(as authenticated $S1 "select public.phccl_set_broadcast('$M1','{\"preset\":\"bug\",\"delay\":10}','dQw4w9WgXcQ')")"
expect "admin may run any match" '"ok": true' "$(as authenticated $ADM "select public.phccl_set_broadcast('$M1','{\"preset\":\"strip\"}')")"
expect "…and the video stays when only the overlay changes" "dQw4w9WgXcQ" "$(as anon '' "select video_id from public.phccl_broadcasts where match_id='$M1'")"
expect "another scorer cannot" "Only this match" "$(as authenticated $S2 "select public.phccl_set_broadcast('$M1','{}')")"
expect "a player cannot" "Only this match" "$(as authenticated $PLY "select public.phccl_set_broadcast('$M1','{}')")"
expect "anon cannot" "permission denied" "$(as anon '' "select public.phccl_set_broadcast('$M1','{}')")"
CTL=00000000-0000-0000-0000-000000000002
as authenticated $ADM "insert into public.phccl_public_scores(id,owner_id,published,score_snapshot,updated_at) values('$CTL','$ADM',true,'{\"type\":\"schedule\",\"items\":[]}'::jsonb,now())" >/dev/null
expect "viewers' live switch: a scorer cannot set it" "Only this match" "$(as authenticated $S1 "select public.phccl_set_broadcast('$CTL','{\"liveMode\":\"off\"}')")"
expect "viewers' live switch: an Admin can" '"ok": true' "$(as authenticated $ADM "select public.phccl_set_broadcast('$CTL','{\"liveMode\":\"slow\"}')")"
expect "viewers' live switch: everybody can read it" "slow" "$(as anon '' "select overlay->>'liveMode' from public.phccl_broadcasts where match_id='$CTL'")"
expect "a stream key field is refused" "not allowed" "$(as authenticated $S1 "select public.phccl_set_broadcast('$M1','{\"streamKey\":\"abcd\"}')")"
expect "a bad video id is refused" "not a YouTube" "$(as authenticated $S1 "select public.phccl_set_broadcast('$M1',null,'https://evil.example')")"
expect "oversize overlay is refused" "too large" "$(as authenticated $S1 "select public.phccl_set_broadcast('$M1',jsonb_build_object('pad',repeat('x',5000)))")"
expect "anon reads the overlay of a published match" "strip" "$(as anon '' "select overlay->>'preset' from public.phccl_broadcasts where match_id='$M1'")"
expect "anon cannot see who changed it" "permission denied" "$(as anon '' "select updated_by from public.phccl_broadcasts")"
expect "anon cannot write the table" "permission denied" "$(as anon '' "update public.phccl_broadcasts set overlay='{}'")"
expect "signed-in users cannot write the table directly" "permission denied" "$(as authenticated $S1 "insert into public.phccl_broadcasts(match_id) values('$M2')")"
expect "'' removes the video" "^t$" "$(as authenticated $S1 "select public.phccl_set_broadcast('$M1',null,'')" >/dev/null; $DB -c "select video_id is null from public.phccl_broadcasts where match_id='$M1'")"

echo "=== B. reports ==="
expect "assigned scorer saves a draft" '"draft"' "$(as authenticated $S1 "select public.phccl_save_report('$M1','Alpha edge it','A close one.')")"
expect "another scorer cannot" "Only this match" "$(as authenticated $S2 "select public.phccl_save_report('$M1','x','y')")"
expect "a draft is NOT public" "^0$" "$(as anon '' "select count(*) from public.phccl_match_reports")"
expect "…nor visible to another scorer" "^0$" "$(as authenticated $S2 "select count(*) from public.phccl_list_reports()")"
expect "its scorer sees it" "^1$" "$(as authenticated $S1 "select count(*) from public.phccl_list_reports()")"
expect "a scorer cannot approve" "Only league admins" "$(as authenticated $S1 "select public.phccl_approve_report('$M1',true,now())")"
SEEN=$($DB -c "select updated_at from public.phccl_match_reports where match_id='$M1'")
as authenticated $S1 "select public.phccl_save_report('$M1','Alpha edge it','Changed after the admin opened it.')" >/dev/null
expect "admin cannot approve a text they did not read" "changed after" "$(as authenticated $ADM "select public.phccl_approve_report('$M1',true,'$SEEN')")"
SEEN=$($DB -c "select updated_at from public.phccl_match_reports where match_id='$M1'")
expect "admin approves the current text" '"approved"' "$(as authenticated $ADM "select public.phccl_approve_report('$M1',true,'$SEEN')")"
expect "now it is public" "Changed after" "$(as anon '' "select body from public.phccl_match_reports")"
expect "anon cannot see the author" "permission denied" "$(as anon '' "select author_id from public.phccl_match_reports")"
expect "an edit takes it back to draft" "^0$" "$(as authenticated $S1 "select public.phccl_save_report('$M1','Alpha edge it','Edited')" >/dev/null; as anon '' "select count(*) from public.phccl_match_reports")"

echo "=== C. season archives ==="
expect "scorer cannot archive" "Only league admins" "$(as authenticated $S1 "select public.phccl_archive_season('2026','{\"v\":1}')")"
expect "admin archives" "^[0-9a-f-]{36}$" "$(as authenticated $ADM "select public.phccl_archive_season('2026','{\"v\":1}')")"
expect "the same season cannot be archived twice" "already archived" "$(as authenticated $ADM "select public.phccl_archive_season(' 2026 ','{\"v\":2}')")"
expect "public can read it" "2026" "$(as anon '' "select name from public.phccl_season_archives")"
expect "nobody can edit it in place" "permission denied" "$(as authenticated $ADM "update public.phccl_season_archives set payload='{}'")"
expect "an admin cannot delete it" "Super Admins only" "$(as authenticated $ADM "select public.phccl_delete_archive((select id from public.phccl_season_archives))")"
expect "a Super Admin can" '"removed": 1' "$(as authenticated $SA "select public.phccl_delete_archive((select id from public.phccl_season_archives))")"

echo "=== D. deletion ==="
expect "another scorer cannot delete the match" "not the assigned scorer" "$(as authenticated $S2 "select public.phccl_delete_match('$M1')")"
expect "its scorer deletes it and is told so" '"public_rows_removed": 1' "$(as authenticated $S1 "select public.phccl_delete_match('$M1')")"
expect "score, broadcast and report are gone" "^0$" "$($DB -c "select (select count(*) from public.phccl_public_scores where id='$M1')+(select count(*) from public.phccl_broadcasts where match_id='$M1')+(select count(*) from public.phccl_match_reports where match_id='$M1')")"
expect "a late publish cannot bring it back" "cancelled" "$(as authenticated $S1 "select public.phccl_publish_score('$M1','$SNAP','dev-AAAAAAAA')")"
as authenticated $S1 "select public.phccl_publish_score('$M2','{\"teamA\":\"Alpha\",\"teamB\":\"Beta\",\"overs\":10,\"status\":\"completed\"}','dev-AAAAAAAA')" >/dev/null
expect "a finished match is locked for its scorer" "result is final" "$(as authenticated $S1 "select public.phccl_delete_match('$M2')")"
expect "…an admin can delete it" '"ok": true' "$(as authenticated $ADM "select public.phccl_delete_match('$M2')")"
expect "the schedule row cannot be deleted" "Reserved" "$(as authenticated $ADM "select public.phccl_delete_match('00000000-0000-0000-0000-000000000002')")"
expect "admin creates a team with stable ids" "$T1" "$(as authenticated $ADM "select public.phccl_create_team('$T1','Alpha','[{\"id\":\"p-1\",\"name\":\"Ravi\"},\"Old Name\"]')")"
expect "every account reads id + name" '"id": "p-1"' "$(as authenticated $PLY "select players from public.phccl_league_directory()")"
expect "…and older plain names still work" 'Old Name' "$(as authenticated $PLY "select players from public.phccl_league_directory()")"
expect "a scorer cannot delete the team" "Only league admins" "$(as authenticated $S1 "select public.phccl_delete_team('$T1')")"
expect "an admin can" '"removed": 1' "$(as authenticated $ADM "select public.phccl_delete_team('$T1')")"
expect "deleting again is harmless" '"removed": 0' "$(as authenticated $ADM "select public.phccl_delete_team('$T1')")"
expect "deletions are in the audit log" "^3$" "$($DB -c "select count(*) from public.phccl_admin_log where action in ('delete_match','delete_team') and at>now()-interval '5 minutes' and (target_email='Alpha' or target_email='Alpha v Beta')")"

echo "=== E. nothing new is open ==="
expect "no 018 function runs for anon" "^0$" "$($DB -c "select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'phccl\_%' and p.proname not in ('phccl_submit_registration','phccl_toss_status_by_token','phccl_toss_by_token','phccl_online_stats','phccl_presence_ping') and has_function_privilege('anon',p.oid,'EXECUTE')")"
expect "every phccl table has row-level security" "^0$" "$($DB -c "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname like 'phccl\_%' and not c.relrowsecurity")"
expect "anon can write no phccl table" "^0$" "$($DB -c "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname like 'phccl\_%' and (has_table_privilege('anon',c.oid,'INSERT') or has_table_privilege('anon',c.oid,'UPDATE') or has_table_privilege('anon',c.oid,'DELETE'))")"
$DB -f ../migrations/006_security_hardening.sql >/dev/null 2>&1
expect "Health notices the direct-write policies that re-running 006 brings back" "FAIL" "$(as authenticated $SA "select status from public.phccl_system_health() where chk like 'scorers can write%'")"
$DB -f ../migrations/018_studio_and_archive.sql >/dev/null 2>&1
expect "re-running 018 closes them" "row-level security" "$(as authenticated $S1 "insert into public.phccl_public_scores(id,owner_id,published,score_snapshot) values(gen_random_uuid(),'$S1',true,'{}')")"
expect "…and Health has no FAIL" "^0$" "$(as authenticated $SA "select count(*) from public.phccl_system_health() where status='FAIL'")"
expect "…and the visitor counter still works" "online" "$(as anon '' "select public.phccl_online_stats()")"
expect "…and captains' toss links still work without an account" "not valid|invalid|expired|not found" "$(as anon '' "select public.phccl_toss_status_by_token('nope')")"
echo; echo "RESULT: $pass passed, $fail failed"; [ $fail -eq 0 ]
