#!/bin/bash
SC=/tmp/claude-0/-home-claude/773d4862-869e-53b4-95b1-a0e00890e963/scratchpad
DB="psql -h /tmp -p 54329 -U pgtest -X -q -t -A ${DBN:-t}"
pass=0; fail=0
# as ROLE UID "sql" -> prints output; errors captured
as(){ local role=$1 uid=$2 sql=$3; $DB -c "begin; set local role $role; select set_config('request.jwt.claim.sub','$uid',true); $sql; rollback;" 2>&1 | grep -v "^set_config\|^$" | { [ -n "$uid" ] && grep -vx "$uid" || cat; }; }
asc(){ local role=$1 uid=$2 sql=$3; $DB -c "begin; set local role $role; select set_config('request.jwt.claim.sub','$uid',true); $sql; commit;" 2>&1 | grep -v "^set_config\|^$" | { [ -n "$uid" ] && grep -vx "$uid" || cat; }; }
expect(){ local name=$1 want=$2 got=$3; if echo "$got" | grep -qiE "$want"; then pass=$((pass+1)); echo "PASS  $name"; else fail=$((fail+1)); echo "FAIL  $name  (wanted /$want/, got: $(echo $got | cut -c1-160))"; fi; }

# --- fixtures (as superuser) ---
$DB <<SQL >/dev/null
delete from public.phccl_team_registrations where team_name='Spam FC';
delete from public.phccl_roles where user_id in (select id from auth.users where email like '%@test.example');
delete from auth.users where email like '%@test.example';
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at)
select gen_random_uuid(),'authenticated','authenticated',e,'x',case when c then now() end,now(),now()
from (values ('adm@test.example',true),('scr@test.example',true),('nobody@test.example',true),('player@test.example',true),
             ('owner@test.example',false),('victim@test.example',true)) v(e,c);
SQL
id(){ $DB -c "select id from auth.users where email='$1'"; }
ADM=$(id adm@test.example); SCR=$(id scr@test.example); NOB=$(id nobody@test.example); PLY=$(id player@test.example); OWN=$(id owner@test.example); VIC=$(id victim@test.example)
VIK=$(id vikash@phccl.example)
$DB -c "insert into public.phccl_roles(user_id,role) values('$ADM','admin'),('$SCR','scorer'),('$PLY','player') on conflict do nothing;
 delete from public.phccl_teams where name='Owner XI'; insert into public.phccl_teams(name,owner_email) values('Owner XI','owner@test.example');
 delete from public.phccl_admin_log;" >/dev/null

echo "=== A. anonymous attacker ==="
expect "anon cannot INSERT registrations directly (bypass of size/dup limits)" "permission denied" "$(as anon '' "insert into public.phccl_team_registrations(team_name,captain,contact) values('x','y','z')")"
expect "anon CAN use the registration RPC" "^[0-9a-f-]{36}" "$(asc anon '' "select public.phccl_submit_registration('Spam FC','Cap','cap@x.com','City','[]'::jsonb,'')")"
expect "anon RPC rejects oversize team name" "too long" "$(as anon '' "select public.phccl_submit_registration(repeat('a',200),'c','c','','[]','')")"
expect "anon cannot call phccl_my_roles" "permission denied" "$(as anon '' "select public.phccl_my_roles()")"
expect "anon cannot call grant_role" "permission denied" "$(as anon '' "select public.phccl_grant_role('x@y.z','scorer')")"
expect "anon cannot read roles table" "permission denied" "$(as anon '' "select * from public.phccl_roles")"
expect "anon cannot read registrations table" "permission denied" "$(as anon '' "select * from public.phccl_team_registrations")"
expect "anon cannot see owner_id of public scores" "permission denied" "$(as anon '' "select owner_id from public.phccl_public_scores")"
expect "anon can read published score columns" "^$|^[0-9a-f-]" "$(as anon '' "select id,score_snapshot,updated_at from public.phccl_public_scores limit 1")"
expect "anon cannot publish a score" "permission denied" "$(as anon '' "insert into public.phccl_public_scores(id,owner_id,published) values(gen_random_uuid(),gen_random_uuid(),true)")"

expect "anon cannot read the presence table (no session ids leak)" "permission denied" "$(as anon '' "select * from public.phccl_presence")"
expect "anon cannot write the presence table directly" "permission denied" "$(as anon '' "insert into public.phccl_presence(session_id) values ('abcdefgh12345')")"
expect "anon CAN heartbeat and gets counts back" "online" "$(asc anon '' "select public.phccl_presence_ping('attacksuite0001','live')")"
expect "presence rejects a malformed session id" "invalid session" "$(as anon '' "select public.phccl_presence_ping('x','live')")"
expect "presence rejects an injection-style session id" "invalid session" "$(as anon '' "select public.phccl_presence_ping('a''; drop table x;--','live')")"
expect "anon can read the read-only snapshot" "online" "$(as anon '' "select public.phccl_online_stats()")"
echo "=== B. signed-in account with NO role (the 'everyone is a scorer' scenario) ==="
expect "no-role account has zero roles" "^\{\}$" "$(as authenticated $NOB "select public.phccl_my_roles()")"
expect "no-role account: my_role = none" "none" "$(as authenticated $NOB "select public.phccl_my_role()")"
expect "no-role account cannot publish scores" "row-level security" "$(as authenticated $NOB "insert into public.phccl_public_scores(id,owner_id,published,score_snapshot) values(gen_random_uuid(),'$NOB',true,'{}')")"
expect "no-role account cannot write league state" "row-level security" "$(as authenticated $NOB "insert into public.phccl_league_state(user_id,payload) values('$NOB','{}')")"
expect "no-role account cannot list teams" "league account" "$(as authenticated $NOB "select * from public.phccl_list_teams()")"
expect "no-role account cannot self-grant (table closed)" "permission denied" "$(as authenticated $NOB "insert into public.phccl_roles(user_id,role) values('$NOB','scorer')")"
expect "no-role account cannot self-grant (RPC)" "Admins only" "$(as authenticated $NOB "select public.phccl_grant_role('nobody@test.example','scorer')")"
expect "no-role account cannot call admin RPCs" "Super admins only" "$(as authenticated $NOB "select public.phccl_admin_create_user('evil@x.com','longpassword1',array['super_admin'])")"
expect "no-role account cannot list registrations" "Admins only" "$(as authenticated $NOB "select * from public.phccl_list_registrations()")"
expect "player-only account cannot publish" "row-level security" "$(as authenticated $PLY "insert into public.phccl_public_scores(id,owner_id,published,score_snapshot) values(gen_random_uuid(),'$PLY',true,'{}')")"
expect "no role gained after calling claim_my_teams" "^\{\}$" "$(asc authenticated $NOB "select public.phccl_claim_my_teams(); select public.phccl_my_roles()" | tail -1)"

echo "=== C. privilege escalation attempts by a scorer / admin ==="
expect "scorer cannot grant roles" "Admins only" "$(as authenticated $SCR "select public.phccl_grant_role('nobody@test.example','scorer')")"
expect "admin cannot grant admin" "Only super admins" "$(as authenticated $ADM "select public.phccl_grant_role('nobody@test.example','admin')")"
expect "admin cannot grant super_admin" "Only super admins" "$(as authenticated $ADM "select public.phccl_grant_role('nobody@test.example','super_admin')")"
expect "admin cannot reset a password" "Super admins only" "$(as authenticated $ADM "select public.phccl_admin_set_password('vikash@phccl.example','hacked12345')")"
expect "admin cannot delete users" "Super admins only" "$(as authenticated $ADM "select public.phccl_admin_delete_user('nobody@test.example')")"
expect "admin cannot list all users" "Super admins only" "$(as authenticated $ADM "select * from public.phccl_list_all_users()")"
expect "admin cannot revoke super_admin" "Only super admins" "$(as authenticated $ADM "select public.phccl_revoke_role('vikash@phccl.example','super_admin')")"
expect "unknown role rejected" "Unknown role" "$(as authenticated $ADM "select public.phccl_grant_role('nobody@test.example','owner')")"
expect "NULL role rejected" "Unknown role" "$(as authenticated $ADM "select public.phccl_grant_role('nobody@test.example',null)")"
expect "signed-in user cannot forge audit rows (phccl_log)" "permission denied" "$(as authenticated $NOB "select public.phccl_log('fake','x','y')")"
expect "signed-in user cannot call phccl_check_password" "permission denied" "$(as authenticated $NOB "select public.phccl_check_password('abc')")"
expect "scorer cannot read admin log" "permission denied" "$(as authenticated $SCR "select * from public.phccl_admin_log")"
expect "scorer cannot update own role row" "permission denied" "$(as authenticated $SCR "update public.phccl_roles set role='super_admin' where user_id='$SCR'")"

echo "=== D. e-mail impersonation (open sign-ups) ==="
expect "unconfirmed e-mail cannot claim a team" "^0$" "$(asc authenticated $OWN "select public.phccl_claim_my_teams()" | tail -1)"
expect "…and receives no role" "^\{\}$" "$(as authenticated $OWN "select public.phccl_my_roles()")"
expect "admin cannot grant a role to an unconfirmed account" "not confirmed" "$(as authenticated $ADM "select public.phccl_grant_role('owner@test.example','scorer')")"
$DB -c "update auth.users set email_confirmed_at=now() where id='$OWN'" >/dev/null
expect "after confirming, the real owner claims the team" "^1$" "$(asc authenticated $OWN "select public.phccl_claim_my_teams()" | tail -1)"
expect "…and gets team_admin + scorer" "scorer" "$(as authenticated $OWN "select public.phccl_my_roles()")"
expect "automatic grant is written to the audit log" "auto_grant_team_owner" "$($DB -c "select action from public.phccl_admin_log")"
expect "manual grant works for confirmed account and is logged" "grant_role" "$(asc authenticated $ADM "select public.phccl_grant_role('victim@test.example','player')" >/dev/null; $DB -c "select action from public.phccl_admin_log where action='grant_role'")"

echo "=== E. shared schedule row ==="
SCHED=00000000-0000-0000-0000-000000000002
expect "plain scorer cannot publish the schedule row" "row-level security" "$(as authenticated $SCR "insert into public.phccl_public_scores(id,owner_id,published,score_snapshot) values('$SCHED','$SCR',true,'{}')")"
expect "scorer can NO LONGER write scores directly (010: only phccl_publish_score)" "row-level security" "$(as authenticated $SCR "insert into public.phccl_public_scores(id,owner_id,published,score_snapshot) values(gen_random_uuid(),'$SCR',true,'{}')")"
expect "admin CAN publish the schedule row" "INSERT 0 1|^$" "$(as authenticated $ADM "insert into public.phccl_public_scores(id,owner_id,published,score_snapshot) values('$SCHED','$ADM',true,'{\"type\":\"schedule\"}') on conflict(id) do update set score_snapshot=excluded.score_snapshot")"
$DB -c "delete from public.phccl_public_scores" >/dev/null
echo; echo "RESULT: $pass passed, $fail failed"; [ $fail -eq 0 ]
