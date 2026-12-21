import test from 'node:test';
import assert from 'node:assert/strict';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
globalThis.PHCCL_PUBLIC_CLOUD={url:'https://abc.supabase.co',key:'x'.repeat(40),userDomain:'phccl.example'};
let roles=[];globalThis.fetch=async(url)=>{const p=new URL(url).pathname;
 const ans={'/auth/v1/token':{access_token:'t',refresh_token:'r',expires_in:3600,user:{id:'u1',email:'a@phccl.example'}},'/rest/v1/rpc/phccl_claim_my_teams':0,'/rest/v1/rpc/phccl_my_roles':roles}[p];
 return ans===undefined?{ok:false,status:404,text:async()=>'{}'}:{ok:true,status:200,text:async()=>JSON.stringify(ans)}};
const C=await import('../cloud.js');const {S}=await import('../state.js');const P=await import('../perms.js');
const E=await import('../engine.js');const R=await import('../release.js');

const mk=()=>{const db=E.blank();const a=E.team(db,'Alpha',['Amit','Bhanu','Chirag']);const b=E.team(db,'Beta',['Dev']);db.teams.forEach(t=>t.cloudId='srv-'+t.name);return {db,a,b,id:n=>db.players.find(p=>p.name===n).id}};
const as=async(r,ids=[])=>{roles=r;await C.login('a','pw');S.myTeamIds=ids;S.myAdminTeamIds=ids};

test('release removes ONLY the roster entry; profile and stats survive; history row written',()=>{
 const {db,a,id}=mk();const row=R.releasePlayer(db,a.id,id('Amit'),{reason:'transfer',note:'moved',by:'x',byRole:'team_admin'});
 assert.ok(!a.roster.includes(id('Amit')));assert.ok(db.players.some(p=>p.id===id('Amit')));
 assert.equal(db.releases.length,1);assert.equal(row.reason,'transfer');assert.equal(row.teamName,'Alpha');assert.equal(db.audit.at(-1).action,'release_player');
 assert.ok(R.freeAgents(db).some(p=>p.id===id('Amit')));
});
test('cannot release someone who is not in the team; bad reason falls back to other',()=>{
 const {db,a,b,id}=mk();assert.throws(()=>R.releasePlayer(db,a.id,id('Dev')),/not in Alpha/);
 assert.equal(R.releasePlayer(db,a.id,id('Amit'),{reason:'<script>'}).reason,'other');
});
test('live-match lock blocks Team Admin path, force overrides and is flagged',()=>{
 const {db,a,b,id}=mk();const m=E.match(db,a.id,b.id,5);const inn=m.innings[0];inn.striker=id('Amit');inn.nonStriker=id('Bhanu');inn.bowler=id('Dev');
 E.record(inn,{bat:1},m.rules);
 const im=R.releaseImpact(db,a.id,id('Amit'));assert.equal(im.locked.length,1);
 assert.throws(()=>R.releasePlayer(db,a.id,id('Amit')),/live match/);assert.ok(a.roster.includes(id('Amit')));
 const row=R.releasePlayer(db,a.id,id('Amit'),{force:true});assert.equal(row.forced,true);
 assert.equal(R.releaseImpact(db,a.id,id('Chirag')).locked.length,0);   // bench player is free to go
});
test('upcoming (unstarted) match only warns',()=>{
 const {db,a,b,id}=mk();E.match(db,a.id,b.id,5);const im=R.releaseImpact(db,a.id,id('Chirag'));
 assert.equal(im.locked.length,0);assert.equal(im.upcoming.length,1);R.releasePlayer(db,a.id,id('Chirag'));
});
test('bulk release is all-or-nothing',()=>{
 const {db,a,b,id}=mk();const m=E.match(db,a.id,b.id,5);const inn=m.innings[0];inn.striker=id('Amit');inn.nonStriker=id('Bhanu');inn.bowler=id('Dev');E.record(inn,{bat:0},m.rules);
 assert.throws(()=>R.releaseMany(db,a.id,[id('Chirag'),id('Amit')]),/nothing was released/);assert.equal(a.roster.length,3);assert.equal(db.releases.length,0);
 const rows=R.releaseMany(db,a.id,[id('Chirag'),id('Chirag')]);assert.equal(rows.length,1);   // de-duplicated
});
test('captain tag removed when player becomes team-less, restored with undo',()=>{
 const {db,a,id}=mk();E.updatePlayer(db,id('Amit'),{designation:'Captain'});
 R.releasePlayer(db,a.id,id('Amit'));assert.equal(db.players.find(p=>p.id===id('Amit')).designation,'');
 R.restoreRelease(db,db.releases[0].id);assert.ok(a.roster.includes(id('Amit')));assert.equal(db.players.find(p=>p.id===id('Amit')).designation,'Captain');
 assert.throws(()=>R.restoreRelease(db,db.releases[0].id),/Already restored/);
});
test('restore is refused when player joined another team (unless forced)',()=>{
 const {db,a,b,id}=mk();R.releasePlayer(db,a.id,id('Amit'));b.roster.push(id('Amit'));
 const rid=db.releases[0].id;assert.throws(()=>R.restoreRelease(db,rid),/now plays for Beta/);R.restoreRelease(db,rid,{force:true});assert.ok(a.roster.includes(id('Amit')));
});
test('a player shared by two teams keeps designation and stays in the other team',()=>{
 const {db,a,b,id}=mk();b.roster.push(id('Amit'));E.updatePlayer(db,id('Amit'),{designation:'Vice-Captain'});
 R.releasePlayer(db,a.id,id('Amit'));assert.ok(b.roster.includes(id('Amit')));assert.equal(db.players.find(p=>p.id===id('Amit')).designation,'Vice-Captain');
});
test('history is newest-first and filterable per team',()=>{
 const {db,a,b,id}=mk();R.releasePlayer(db,a.id,id('Amit'));R.releasePlayer(db,b.id,id('Dev'));
 db.releases[0].at='2026-01-01T00:00:00.000Z';
 assert.equal(R.releaseHistory(db,'').length,2);assert.equal(R.releaseHistory(db,'').at(-1).playerName,'Amit');assert.equal(R.releaseHistory(db,b.id).length,1);
});
test('permissions: Team Admin only own team; Super Admin/Admin all; force is Super Admin only; others none',async()=>{
 const A={id:'ta',cloudId:'srv-a',roster:['p1']},B={id:'tb',cloudId:'srv-b',roster:['p2']};
 await as(['team_admin','scorer'],['srv-a']);assert.ok(P.canReleasePlayer(A));assert.ok(!P.canReleasePlayer(B));assert.ok(!P.canForceRelease());
 await as(['admin']);assert.ok(P.canReleasePlayer(A)&&P.canReleasePlayer(B));assert.ok(!P.canForceRelease());
 await as(['super_admin']);assert.ok(P.canReleasePlayer(A)&&P.canReleasePlayer(B));assert.ok(P.canForceRelease());
 for(const r of[['scorer'],['player'],[]]){await as(r,['srv-a']);assert.ok(!P.canReleasePlayer(A)&&!P.canForceRelease())}
 await as(['team_admin'],[]);assert.ok(!P.canReleasePlayer(A));
});
