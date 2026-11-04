#!/bin/bash
# Team Admin / Owner who is also a Player — database checks for migration 008.
# Needs a scratch PostgreSQL with stub-supabase.sql + 001…008 applied (see ../../FIXES.md "How the SQL was tested").
DB="psql -h ${PGHOST_DIR:-/tmp} -p ${PGPORT_T:-54329} -U pgtest -X -q -t -A ${DBN:-t}"
pass=0; fail=0
as(){ local role=$1 uid=$2 sql=$3; $DB -c "begin; set local role $role; select set_config('request.jwt.claim.sub','$uid',true); $sql; rollback;" 2>&1 | grep -v "^set_config\|^$" | { [ -n "$uid" ] && grep -vx "$uid" || cat; }; }
asc(){ local role=$1 uid=$2 sql=$3; $DB -c "begin; set local role $role; select set_config('request.jwt.claim.sub','$uid',true); $sql; commit;" 2>&1 | grep -v "^set_config\|^$" | { [ -n "$uid" ] && grep -vx "$uid" || cat; }; }
expect(){ local name=$1 want=$2 got=$3; if echo "$got" | grep -qiE "$want"; then pass=$((pass+1)); echo "PASS  $name"; else fail=$((fail+1)); echo "FAIL  $name  (wanted /$want/, got: $(echo $got | cut -c1-200))"; fi; }
id(){ $DB -c "select id from auth.users where email='$1'"; }

$DB <<SQL >/dev/null
delete from public.phccl_admin_log; delete from public.phccl_team_registrations; delete from public.phccl_teams; delete from public.phccl_team_scorers;
delete from public.phccl_player_links; delete from public.phccl_player_email_links;
delete from public.phccl_roles where user_id in (select id from auth.users where email like '%@test.example');
delete from auth.users where email like '%@test.example';
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at)
select gen_random_uuid(),'authenticated','authenticated',e,'x',case when c then now() end,now(),now()
from (values ('adm@test.example',true),('own@test.example',true),('late@test.example',false),('other@test.example',true),
             ('scorer@test.example',true),('mate@test.example',true),('plyr@test.example',true),('stranger@test.example',true)) v(e,c);
SQL
ADM=$(id adm@test.example); OWN=$(id own@test.example); LATE=$(id late@test.example); OTH=$(id other@test.example)
SCR=$(id scorer@test.example); MATE=$(id mate@test.example); PLY=$(id plyr@test.example); STR=$(id stranger@test.example)
$DB -c "insert into public.phccl_roles(user_id,role) values('$ADM','admin'),('$PLY','player')" >/dev/null
reg(){ asc anon '' "select public.phccl_submit_registration('$1','$2','$3','City','$4'::jsonb,'')" | tail -1; }

echo "=== A. approving a team whose owner also plays ==="
R1=$(reg 'Alpha XI' Ravi own@test.example '["Ravi","Sam"]')
T1=$(asc authenticated $ADM "select public.phccl_approve_registration('$R1','','','','Ravi')" | tail -1)
expect "approve returns a team id" "^[0-9a-f-]{36}$" "$T1"
expect "confirmed owner gets team_admin + scorer immediately" "team_admin" "$(as authenticated $OWN "select public.phccl_my_roles()")"
expect "…and the Player role (owner also plays)" "player" "$(as authenticated $OWN "select public.phccl_my_roles()")"
expect "…linked to the chosen squad player on the new team" "^Ravi\|$T1\|Alpha XI$" "$(as authenticated $OWN "select * from public.phccl_my_profile()")"
expect "…and is Team Admin of that team (typed membership)" "^$T1\|team_admin$" "$(as authenticated $OWN "select * from public.phccl_my_teams()")"
R2=$(reg 'Beta XI' Omar late@test.example '[{"name":"Omar"},{"name":"Kabir"}]')
T2=$(asc authenticated $ADM "select public.phccl_approve_registration('$R2','','','','Omar')" | tail -1)
expect "UNCONFIRMED owner account gets NO role at approval (old: handed Team Admin to an unconfirmed account)" "^\{\}$" "$(as authenticated $LATE "select public.phccl_my_roles()")"
expect "…and no player link yet" "^$" "$(as authenticated $LATE "select * from public.phccl_my_profile()")"
expect "…claim before confirming still gives nothing" "^0$" "$(asc authenticated $LATE "select public.phccl_claim_my_teams()" | tail -1)"
$DB -c "update auth.users set email_confirmed_at=now() where id='$LATE'" >/dev/null
asc authenticated $LATE "select public.phccl_claim_my_teams()" >/dev/null
expect "after confirming + first sign-in: team_admin, scorer AND player" "team_admin.*player|player.*team_admin" "$(as authenticated $LATE "select public.phccl_my_roles()")"
expect "…player link claimed" "^Omar\|" "$(as authenticated $LATE "select * from public.phccl_my_profile()")"
expect "owner-player name missing from the registration list is added to the squad" "Zed" "$(R3=$(reg 'Gamma XI' Cap stranger@test.example '["A","B"]'); asc authenticated $ADM "select public.phccl_approve_registration('$R3','','','','Zed')" >/dev/null; $DB -c "select players::text from public.phccl_teams where name='Gamma XI'")"
expect "owner-player without an owner e-mail is refused" "owner's e-mail" "$(R4=$(reg 'Delta XI' Cap 'phone-only' '[]'); asc authenticated $ADM "select public.phccl_approve_registration('$R4','','','','Cap')")"
$DB -c "delete from public.phccl_teams where name='Gamma XI'; delete from public.phccl_player_email_links where email='stranger@test.example'; delete from public.phccl_roles where user_id='$STR'" >/dev/null

echo "=== B. a global role must not become a global team right ==="
asc authenticated $ADM "select public.phccl_assign_scorer_team('own@test.example','$T2')" >/dev/null
expect "owner of Alpha assigned as scorer to Beta: Beta membership is scorer, Alpha stays team_admin" "$T1\|team_admin" "$(as authenticated $OWN "select * from public.phccl_my_teams()")"
expect "…Beta is typed scorer" "$T2\|scorer" "$(as authenticated $OWN "select * from public.phccl_my_teams()")"
expect "…owns_team(Alpha)=t" "^t$" "$(as authenticated $OWN "select public.phccl_owns_team('$T1')")"
expect "…owns_team(Beta)=f" "^f$" "$(as authenticated $OWN "select public.phccl_owns_team('$T2')")"
asc authenticated $ADM "select public.phccl_assign_scorer_team('own@test.example','$T1')" >/dev/null
expect "assigning scorer never downgrades an existing Team Admin" "$T1\|team_admin" "$(as authenticated $OWN "select * from public.phccl_my_teams()")"
expect "admin cannot assign a scorer who has not confirmed their e-mail" "not confirmed" "$(as authenticated $ADM "select public.phccl_assign_scorer_team('stranger@test.example','$T1')" ; $DB -c "update auth.users set email_confirmed_at=null where id='$STR'" >/dev/null; as authenticated $ADM "select public.phccl_assign_scorer_team('stranger@test.example','$T1')")"
$DB -c "update auth.users set email_confirmed_at=now() where id='$STR'" >/dev/null
asc authenticated $ADM "select public.phccl_assign_team_admin('mate@test.example','$T1')" >/dev/null
expect "admin can add a second Team Admin to a team" "$T1\|team_admin" "$(as authenticated $MATE "select * from public.phccl_my_teams()")"
expect "…who gets the role too" "team_admin" "$(as authenticated $MATE "select public.phccl_my_roles()")"
expect "non-admin cannot assign_team_admin" "Admins only" "$(as authenticated $OWN "select public.phccl_assign_team_admin('stranger@test.example','$T1')")"
expect "scorer cannot assign_team_admin" "Admins only" "$(asc authenticated $ADM "select public.phccl_grant_role('scorer@test.example','scorer')" >/dev/null; as authenticated $SCR "select public.phccl_assign_team_admin('stranger@test.example','$T1')")"

echo "=== C. who may link / unlink a player account ==="
expect "Team Admin links THEMSELVES as a player of their own team" "^linked$" "$(asc authenticated $MATE "select public.phccl_link_player('mate@test.example','Sam','$T1','Alpha XI')" | tail -1)"
expect "…and now holds team_admin + scorer + player" "player" "$(as authenticated $MATE "select public.phccl_my_roles()")"
expect "Team Admin links a squad-mate by e-mail (account exists)" "^linked$" "$(asc authenticated $OWN "select public.phccl_link_player('stranger@test.example','Kid','$T1','Alpha XI')" | tail -1)"
expect "Team Admin links a squad-mate with NO account yet → pending" "^pending$" "$(asc authenticated $OWN "select public.phccl_link_player('new@x.com','Neo','$T1','Alpha XI')" | tail -1)"
expect "Team Admin of Alpha CANNOT link into Beta" "Only a league admin" "$(as authenticated $OWN "select public.phccl_link_player('x@y.com','Hack','$T2','Beta XI')")"
expect "Team Admin cannot link with an empty team id" "Only a league admin" "$(as authenticated $OWN "select public.phccl_link_player('x@y.com','Hack','','')")"
expect "Team Admin cannot take over another team's link" "already linked to a player in another team" "$(asc authenticated $ADM "select public.phccl_link_player('plyr@test.example','Pete','$T2','Beta XI')" >/dev/null; as authenticated $OWN "select public.phccl_link_player('plyr@test.example','Pete','$T1','Alpha XI')")"
expect "scorer-only membership cannot link (role is not enough)" "Only a league admin" "$(asc authenticated $ADM "select public.phccl_assign_scorer_team('scorer@test.example','$T1')" >/dev/null; as authenticated $SCR "select public.phccl_link_player('x@y.com','Hack','$T1','Alpha XI')")"
expect "player-only account cannot link" "Only a league admin" "$(as authenticated $PLY "select public.phccl_link_player('x@y.com','Hack','$T1','Alpha XI')")"
expect "anonymous cannot link" "permission denied" "$(as anon '' "select public.phccl_link_player('x@y.com','Hack','$T1','Alpha XI')")"
expect "Team Admin of Alpha cannot unlink a Beta player" "Only a league admin" "$(as authenticated $OWN "select public.phccl_unlink_player('plyr@test.example')")"
asc authenticated $OWN "select public.phccl_unlink_player('stranger@test.example')" >/dev/null
expect "Team Admin can unlink a player of their own team (link row gone)" "^0$" "$($DB -c "select count(*) from public.phccl_player_links where user_id='$STR'")"
expect "…and that removed the Player role" "^\{\}$" "$(as authenticated $STR "select public.phccl_my_roles()")"
expect "plain scorer cannot call unlink" "Only a league admin" "$(as authenticated $SCR "select public.phccl_unlink_player('mate@test.example')")"
expect "link/unlink are audited" "link_player" "$($DB -c "select action from public.phccl_admin_log")"

echo "=== D. the private helper cannot be called around the checks ==="
expect "signed-in user cannot call the private link helper" "permission denied" "$(as authenticated $OWN "select phccl_private.link_player('x@y.com','Hack','$T2','Beta XI','$OWN')")"
$DB -f "$(dirname "$0")/../migrations/006_security_hardening.sql" >/dev/null 2>&1
expect "…even after 006 is re-run (its grant loop must not reach it)" "permission denied" "$(as authenticated $OWN "select phccl_private.link_player('x@y.com','Hack','$T2','Beta XI','$OWN')")"
expect "anon cannot reach the private schema" "permission denied" "$(as anon '' "select phccl_private.link_player('x@y.com','Hack','$T2','Beta XI','$OWN')")"
expect "anon cannot call phccl_owns_team / my_teams" "permission denied" "$(as anon '' "select public.phccl_my_teams()")"

echo "=== E. a demotion must stick ==="
asc authenticated $OWN "select public.phccl_claim_my_teams()" >/dev/null
asc authenticated $ADM "select public.phccl_revoke_role('own@test.example','team_admin')" >/dev/null
expect "admin removes Team Admin from the owner → role gone" "^\{(scorer,)?player\}$|^\{player,scorer\}$|^\{scorer\}$" "$(as authenticated $OWN "select public.phccl_my_roles()")"
asc authenticated $OWN "select public.phccl_claim_my_teams()" >/dev/null
expect "…owner signs in again: Team Admin is NOT handed back" "^none$" "$(as authenticated $OWN "select public.phccl_my_roles()" | grep -q team_admin && echo HAS || echo none)"
expect "…membership downgraded to scorer, not left as team_admin" "$T1\|scorer" "$(as authenticated $OWN "select * from public.phccl_my_teams()")"
expect "…and can no longer link players" "Only a league admin" "$(as authenticated $OWN "select public.phccl_link_player('a@b.co','Q','$T1','Alpha XI')")"
asc authenticated $ADM "select public.phccl_unassign_scorer_team('late@test.example','$T2')" >/dev/null
asc authenticated $LATE "select public.phccl_claim_my_teams()" >/dev/null
expect "un-assigning an owner clears ownership: next sign-in does not re-add the team" "^$" "$(as authenticated $LATE "select * from public.phccl_my_teams()")"
expect "revoke is audited" "revoke_role" "$($DB -c "select action from public.phccl_admin_log")"

echo "=== F. one account, many hats ==="
$DB -c "delete from public.phccl_team_scorers where user_id='$MATE'" >/dev/null
asc authenticated $ADM "select public.phccl_assign_team_admin('mate@test.example','$T1')" >/dev/null
ROLES=$(as authenticated $MATE "select public.phccl_my_roles()")
expect "Team Admin + Scorer + Player on one account, highest role first" "^\{team_admin,scorer,player\}$|^\{team_admin,player,scorer\}$|^\{team_admin,player\}$" "$ROLES"
expect "my_role (legacy single role) is still the highest" "team_admin" "$(as authenticated $MATE "select public.phccl_my_role()")"
expect "my_profile gives the player identity of the same account" "^Sam\|$T1\|Alpha XI$" "$(as authenticated $MATE "select * from public.phccl_my_profile()")"
expect "list_teams still shows the team the account manages" "Alpha XI" "$(as authenticated $MATE "select name from public.phccl_list_teams()")"
echo; echo "RESULT: $pass passed, $fail failed"; [ $fail -eq 0 ]
