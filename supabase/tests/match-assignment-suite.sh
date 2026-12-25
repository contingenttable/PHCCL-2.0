#!/bin/bash
# Migration 010 — one assigned scorer per match, device lock, settings, health. Needs scratch PostgreSQL with stub + 001…010.
DB="psql -h ${PGHOST_DIR:-/tmp} -p ${PGPORT_T:-54329} -U pgtest -X -q -t -A ${DBN:-t}"
pass=0; fail=0
as(){ local role=$1 uid=$2 sql=$3; $DB -c "begin; set local role $role; select set_config('request.jwt.claim.sub','$uid',true); $sql; rollback;" 2>&1 | grep -v "^set_config\|^$" | { [ -n "$uid" ] && grep -vx "$uid" || cat; }; }
asc(){ local role=$1 uid=$2 sql=$3; $DB -c "begin; set local role $role; select set_config('request.jwt.claim.sub','$uid',true); $sql; commit;" 2>&1 | grep -v "^set_config\|^$" | { [ -n "$uid" ] && grep -vx "$uid" || cat; }; }
expect(){ local name=$1 want=$2 got=$3; if echo "$got" | grep -qiE "$want"; then pass=$((pass+1)); echo "PASS  $name"; else fail=$((fail+1)); echo "FAIL  $name  (wanted /$want/, got: $(echo $got | cut -c1-220))"; fi; }
id(){ $DB -c "select id from auth.users where email='$1'"; }
$DB <<SQL >/dev/null
delete from public.phccl_match_assignments; delete from public.phccl_public_scores; delete from public.phccl_settings; delete from public.phccl_admin_log;
delete from public.phccl_team_scorers; delete from public.phccl_roles where user_id in (select id from auth.users where email like '%@ma.example');
delete from auth.users where email like '%@ma.example';
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at)
select gen_random_uuid(),'authenticated','authenticated',e,'x',case when c then now() end,now(),now()
from (values ('sa@ma.example',true),('adm@ma.example',true),('s1@ma.example',true),('s2@ma.example',true),('ta@ma.example',true),('plyr@ma.example',true),('late@ma.example',false)) v(e,c);
SQL
SA=$(id sa@ma.example); ADM=$(id adm@ma.example); S1=$(id s1@ma.example); S2=$(id s2@ma.example); TA=$(id ta@ma.example); PLY=$(id plyr@ma.example); LATE=$(id late@ma.example)
$DB -c "insert into public.phccl_roles(user_id,role) values('$SA','super_admin'),('$ADM','admin'),('$S1','scorer'),('$S2','scorer'),('$TA','team_admin'),('$TA','scorer'),('$PLY','player'),('$LATE','scorer')" >/dev/null
$DB -c "insert into public.phccl_team_scorers(user_id,team_id,team_role) values('$TA','team-alpha','team_admin')" >/dev/null
M1=11111111-1111-1111-1111-111111111111; M2=22222222-2222-2222-2222-222222222222; M3=33333333-3333-3333-3333-333333333333
SNAP='{"teamA":"Alpha","teamB":"Beta","overs":10,"status":"live"}'; DONE='{"teamA":"Alpha","teamB":"Beta","overs":10,"status":"completed"}'
# 011 refuses a setup without both squads, so the fixtures carry them
SETUP='{"teamIds":["team-alpha","team-beta"],"overs":10,"battingFirst":{"id":"team-alpha","name":"Alpha","players":["A1","A2"]},"bowlingFirst":{"id":"team-beta","name":"Beta","players":["B1","B2"]}}'
reg(){ asc authenticated $1 "select public.phccl_register_match('$2','$3','$SETUP'::jsonb,'Final','Alpha','Beta',10)"; }

echo "=== A. registering ==="
expect "Admin assigns s1 to match 1" "s1@ma.example" "$(reg $ADM $M1 s1@ma.example)"
expect "Team Admin of Alpha assigns s2 to match 2" "s2@ma.example" "$(reg $TA $M2 s2@ma.example)"
expect "plain scorer cannot assign ANOTHER scorer" "can assign another scorer" "$(reg $S1 $M3 s2@ma.example)"
expect "player-only account cannot register" "Scorer role required" "$(reg $PLY $M3 plyr@ma.example)"
expect "cannot assign someone who is not a scorer" "not a Scorer" "$(reg $ADM $M3 plyr@ma.example)"
expect "cannot assign an unconfirmed account" "not confirmed" "$(reg $ADM $M3 late@ma.example)"
expect "cannot assign a non-existent account" "No account" "$(reg $ADM $M3 ghost@ma.example)"
expect "same match cannot be registered twice" "already registered" "$(reg $ADM $M1 s2@ma.example)"
expect "scorer may register a match for THEMSELVES (default setting)" "s1@ma.example" "$(asc authenticated $S1 "select public.phccl_register_match('$M3','s1@ma.example','$SETUP','Quick','A','B',5)")"
expect "anon cannot register" "permission denied" "$(as anon '' "select public.phccl_register_match('$M3','s1@ma.example')")"

echo "=== B. only the assigned scorer can publish THAT match ==="
expect "assigned scorer publishes match 1" "\"ok\": true" "$(asc authenticated $S1 "select public.phccl_publish_score('$M1','$SNAP','dev-AAAAAAAA')")"
expect "another scorer cannot publish match 1" "not the assigned scorer" "$(as authenticated $S2 "select public.phccl_publish_score('$M1','$SNAP','dev-BBBBBBBB')")"
expect "assigned scorer cannot publish someone else's match 2" "not the assigned scorer" "$(as authenticated $S1 "select public.phccl_publish_score('$M2','$SNAP','dev-AAAAAAAA')")"
expect "a scorer cannot invent an unregistered match" "no assigned scorer" "$(as authenticated $S1 "select public.phccl_publish_score(gen_random_uuid(),'$SNAP','dev-AAAAAAAA')")"
expect "no-role/player account cannot publish" "not a scorer" "$(as authenticated $PLY "select public.phccl_publish_score('$M1','$SNAP')")"
expect "anon cannot publish" "permission denied" "$(as anon '' "select public.phccl_publish_score('$M1','$SNAP')")"
expect "schedule sentinel id is refused" "Reserved" "$(as authenticated $ADM "select public.phccl_publish_score('00000000-0000-0000-0000-000000000002','$SNAP')")"
expect "direct insert into the public table is refused" "row-level security" "$(as authenticated $S1 "insert into public.phccl_public_scores(id,owner_id,published,score_snapshot) values('$M1','$S1',true,'{}')")"
as authenticated $S1 "update public.phccl_public_scores set score_snapshot='{}' where id='$M1'" >/dev/null
expect "direct update by the assigned scorer changes nothing" "Alpha" "$($DB -c "select score_snapshot->>'teamA' from public.phccl_public_scores where id='$M1'")"
asc authenticated $S1 "delete from public.phccl_public_scores where id='$M1'" >/dev/null
expect "direct delete by the assigned scorer removes nothing" "^1$" "$($DB -c "select count(*) from public.phccl_public_scores where id='$M1'")"
expect "the published row is owned by the assigned scorer" "^$S1$" "$($DB -c "select owner_id from public.phccl_public_scores where id='$M1'")"
expect "public (anon) can still read the score" "Alpha" "$(as anon '' "select score_snapshot->>'teamA' from public.phccl_public_scores where id='$M1'")"
expect "oversize snapshot refused" "too large" "$(as authenticated $S1 "select public.phccl_publish_score('$M1',jsonb_build_object('pad',repeat('x',310000)),'dev-AAAAAAAA')")"

echo "=== C. one device at a time ==="
expect "second device of the same account is refused" "Another device" "$(as authenticated $S1 "select public.phccl_publish_score('$M1','$SNAP','dev-CCCCCCCC')")"
expect "claim without takeover is refused" "Another device" "$(as authenticated $S1 "select public.phccl_claim_scoring('$M1','dev-CCCCCCCC')")"
expect "assigned scorer can TAKE OVER on the new device" "\"ok\": true" "$(asc authenticated $S1 "select public.phccl_claim_scoring('$M1','dev-CCCCCCCC',true)")"
expect "…the old device is now locked out" "Another device" "$(as authenticated $S1 "select public.phccl_publish_score('$M1','$SNAP','dev-AAAAAAAA')")"
expect "…the new device publishes" "\"ok\": true" "$(asc authenticated $S1 "select public.phccl_publish_score('$M1','$SNAP','dev-CCCCCCCC')")"
expect "another scorer cannot claim/take over" "not the assigned scorer" "$(as authenticated $S2 "select public.phccl_claim_scoring('$M1','dev-DDDDDDDD',true)")"
$DB -c "update public.phccl_match_assignments set session_at=now()-interval '10 minutes' where match_id='$M1'" >/dev/null
expect "an expired lock frees the match" "\"ok\": true" "$(asc authenticated $S1 "select public.phccl_publish_score('$M1','$SNAP','dev-AAAAAAAA')")"
asc authenticated $S1 "select public.phccl_release_scoring('$M1','dev-AAAAAAAA')" >/dev/null
expect "release clears the lock" "^$" "$($DB -c "select coalesce(session_id,'') from public.phccl_match_assignments where match_id='$M1'")"
expect "takeover is audited" "match_takeover" "$($DB -c "select action from public.phccl_admin_log")"

echo "=== D. changing the scorer ==="
expect "stranger cannot reassign" "Only an Admin" "$(as authenticated $S2 "select public.phccl_reassign_match('$M1','s2@ma.example','because')")"
expect "reassign needs a reason" "reason" "$(as authenticated $ADM "select public.phccl_reassign_match('$M1','s2@ma.example','')")"
expect "Admin reassigns match 1 to s2" "s2@ma.example" "$(asc authenticated $ADM "select public.phccl_reassign_match('$M1','s2@ma.example','s1 phone died')")"
expect "old scorer is locked out immediately" "not the assigned scorer" "$(as authenticated $S1 "select public.phccl_publish_score('$M1','$SNAP','dev-AAAAAAAA')")"
expect "new scorer publishes" "\"ok\": true" "$(asc authenticated $S2 "select public.phccl_publish_score('$M1','$SNAP','dev-EEEEEEEE')")"
expect "public row follows the new scorer" "^$S2$" "$($DB -c "select owner_id from public.phccl_public_scores where id='$M1'")"
expect "current scorer can hand over (Transfer scoring)" "s1@ma.example" "$(asc authenticated $S2 "select public.phccl_reassign_match('$M1','s1@ma.example','handing over for 2nd innings')")"
expect "reassignments are audited with who and why" "s1 phone died" "$($DB -c "select detail from public.phccl_admin_log where action='match_reassign'")"

echo "=== E. finish, lock, re-open, cancel ==="
asc authenticated $S1 "select public.phccl_claim_scoring('$M1','dev-FFFFFFFF',true)" >/dev/null
expect "finishing publishes and marks completed" "completed" "$(asc authenticated $S1 "select public.phccl_publish_score('$M1','$DONE','dev-FFFFFFFF')")"
expect "scorer cannot change a finished result" "final and locked" "$(as authenticated $S1 "select public.phccl_publish_score('$M1','$SNAP','dev-FFFFFFFF')")"
expect "scorer cannot delete a finished result" "final" "$(as authenticated $S1 "select public.phccl_withdraw_score('$M1',true)")"
expect "scorer alone cannot re-open" "Only an Admin" "$(as authenticated $S1 "select public.phccl_reopen_match('$M1','oops')")"
expect "Team Admin of a playing team can re-open" "^$" "$(asc authenticated $TA "select public.phccl_reopen_match('$M1','pressed finish by mistake')" | grep -v '^$')"
expect "after re-open the scorer can continue" "\"ok\": true" "$(asc authenticated $S1 "select public.phccl_publish_score('$M1','$SNAP','dev-FFFFFFFF')")"
expect "Admin can override a locked result (and it is logged)" "completed" "$(asc authenticated $ADM "select public.phccl_publish_score('$M1','$DONE')")"
expect "…override is audited" "admin_publish" "$($DB -c "select action from public.phccl_admin_log")"
expect "cancel needs creator/admin/TA" "Only an Admin" "$(as authenticated $S2 "select public.phccl_cancel_match('$M2','not needed')")"
asc authenticated $TA "select public.phccl_cancel_match('$M2','rain')" >/dev/null
expect "cancelled match cannot be scored" "cancelled" "$(as authenticated $S2 "select public.phccl_publish_score('$M2','$SNAP','dev-GGGGGGGG')")"

echo "=== F. lists ==="
expect "scorer sees only their own assigned open matches" "^$M3$" "$(as authenticated $S1 "select match_id from public.phccl_my_assigned_matches()")"
expect "…not other people's" "^$" "$(as authenticated $S2 "select match_id from public.phccl_my_assigned_matches()" | grep -v "^$")"
expect "Admin lists everything" "$M3" "$(as authenticated $ADM "select match_id from public.phccl_list_match_assignments('all')")"
expect "Team Admin sees matches of their team" "$M1" "$(as authenticated $TA "select match_id from public.phccl_list_match_assignments('all')")"
expect "unrelated scorer does not see others' matches" "^$" "$(as authenticated $S2 "select match_id from public.phccl_list_match_assignments('all') where match_id='$M3'" | grep -v "^$")"
expect "anon cannot list" "permission denied" "$(as anon '' "select * from public.phccl_list_match_assignments()")"
expect "table is closed to signed-in users" "permission denied" "$(as authenticated $ADM "select * from public.phccl_match_assignments")"

echo "=== G. settings ==="
expect "everyone signed in can read settings" "require_scorer_assignment" "$(as authenticated $S1 "select public.phccl_get_settings()")"
expect "only Super Admin can change a setting" "Super Admins only" "$(as authenticated $ADM "select public.phccl_set_setting('require_scorer_assignment','false')")"
expect "unknown setting refused" "Unknown setting" "$(as authenticated $SA "select public.phccl_set_setting('hax','true')")"
expect "wrong type refused" "on or off" "$(as authenticated $SA "select public.phccl_set_setting('lock_completed_matches','\"yes\"')")"
expect "ttl range enforced" "30 to 600" "$(as authenticated $SA "select public.phccl_set_setting('session_ttl_seconds','5')")"
asc authenticated $SA "select public.phccl_set_setting('scorers_may_self_assign','false')" >/dev/null
expect "self-assign off → plain scorer refused" "Self-assignment is switched off" "$(reg $S1 $(cat /proc/sys/kernel/random/uuid) s1@ma.example)"
expect "self-assign off → Admin still can" "adm@ma.example" "$(reg $ADM $(cat /proc/sys/kernel/random/uuid) adm@ma.example)"
asc authenticated $SA "select public.phccl_set_setting('scorers_may_self_assign','true')" >/dev/null
asc authenticated $SA "select public.phccl_set_setting('require_scorer_assignment','false')" >/dev/null
NEWM=$(cat /proc/sys/kernel/random/uuid)
expect "legacy mode: first publisher auto-becomes scorer" "\"ok\": true" "$(asc authenticated $S2 "select public.phccl_publish_score('$NEWM','$SNAP','dev-HHHHHHHH')")"
expect "…and then nobody else can publish it" "not the assigned scorer" "$(as authenticated $S1 "select public.phccl_publish_score('$NEWM','$SNAP','dev-IIIIIIII')")"
asc authenticated $SA "select public.phccl_set_setting('require_scorer_assignment','true')" >/dev/null
asc authenticated $SA "select public.phccl_set_setting('lock_completed_matches','false')" >/dev/null
expect "lock off → scorer may edit a finished match" "\"ok\": true" "$(asc authenticated $S1 "select public.phccl_publish_score('$M1','$SNAP','dev-FFFFFFFF')")"
asc authenticated $SA "select public.phccl_set_setting('lock_completed_matches','true')" >/dev/null
expect "setting changes are audited" "setting" "$($DB -c "select action from public.phccl_admin_log")"

echo "=== H. health + audit viewer ==="
expect "Super Admin runs the health check" "credentials" "$(as authenticated $SA "select area from public.phccl_system_health()")"
$DB -c "delete from public.phccl_roles where user_id='$LATE'" >/dev/null
expect "health reports no FAIL on a clean DB" "^0$" "$(as authenticated $SA "select count(*) from public.phccl_system_health() where status='FAIL'")"
expect "Admin cannot run health" "Super Admins only" "$(as authenticated $ADM "select * from public.phccl_system_health()")"
expect "Scorer cannot read audit log" "Super Admins only" "$(as authenticated $S1 "select * from public.phccl_list_admin_log()")"
expect "Super Admin reads audit log" "match_assign" "$(as authenticated $SA "select action from public.phccl_list_admin_log(50)")"
expect "audit filter works" "^match_cancel$" "$(as authenticated $SA "select distinct action from public.phccl_list_admin_log(50,'match_cancel')")"
$DB -c "update public.phccl_roles set role='player' where user_id='$S2' and role='scorer'" >/dev/null
$DB -c "update public.phccl_match_assignments set scorer_id='$S2', status='live' where match_id='$M3'" >/dev/null
expect "health flags an open match whose scorer lost the role" "FAIL" "$(as authenticated $SA "select status from public.phccl_system_health() where area='matches'")"
expect "…and that scorer can no longer publish" "not a scorer" "$(as authenticated $S2 "select public.phccl_publish_score('$M3','$SNAP','dev-JJJJJJJJ')")"

echo "=== I. grants ==="
expect "anon can run none of the new functions" "^0$" "$($DB -c "select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname in ('phccl_publish_score','phccl_register_match','phccl_reassign_match','phccl_claim_scoring','phccl_system_health','phccl_list_admin_log','phccl_set_setting','phccl_withdraw_score') and has_function_privilege('anon',p.oid,'EXECUTE')")"
expect "re-running 006 does not open anything (order-proof)" "^0$" "$($DB -f ../migrations/006_security_hardening.sql >/dev/null 2>&1; $DB -c "select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname like 'phccl\_%' and proname<>'phccl_submit_registration' and has_function_privilege('anon',p.oid,'EXECUTE')")"
echo; echo "passed=$pass failed=$fail"
