import test from 'node:test';
import assert from 'node:assert/strict';
// A Team Admin / owner who is ALSO a player — roles ≠ team membership ≠ player identity.
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
globalThis.PHCCL_PUBLIC_CLOUD={url:'https://abc.supabase.co',key:'x'.repeat(40),userDomain:'phccl.example'};
let roles=[];globalThis.fetch=async(url)=>{const p=new URL(url).pathname;
 const ans={'/auth/v1/token':{access_token:'t',refresh_token:'r',expires_in:3600,user:{id:'u1',email:'a@phccl.example'}},'/rest/v1/rpc/phccl_claim_my_teams':0,'/rest/v1/rpc/phccl_my_roles':roles}[p];
 return ans===undefined?{ok:false,status:404,text:async()=>'{}'}:{ok:true,status:200,text:async()=>JSON.stringify(ans)}};
const C=await import('../cloud.js');const {S}=await import('../state.js');const P=await import('../perms.js');const I=await import('../identity.js');
const {blank,team}=await import('../engine.js');

const db=blank();const A=team(db,'Alpha XI',['Vikash','Sam']),B=team(db,'Beta XI',['Vikash','Omar']);   // two different people called Vikash
A.cloudId='srv-a';B.cloudId='srv-b';
const vA=A.roster[0],vB=B.roster[0],omar=B.roster[1];

test('parseTeamRows: typed rows split Team Admin teams from scorer-only teams',()=>{
 const t=I.parseTeamRows([{team_id:'srv-a',team_role:'team_admin'},{team_id:'srv-b',team_role:'scorer'}]);
 assert.deepEqual(t.ids,['srv-a','srv-b']);assert.deepEqual(t.adminIds,['srv-a'])});
test('parseTeamRows: old database (no team_role, or bare ids) → adminIds null = old behaviour',()=>{
 assert.equal(I.parseTeamRows([{team_id:'srv-a'}]).adminIds,null);assert.deepEqual(I.parseTeamRows(['srv-a','srv-b']).ids,['srv-a','srv-b']);assert.deepEqual(I.parseTeamRows(null).ids,[])});

const as=async(r,rows)=>{roles=r;await C.login('a','pw');S.db=db;const t=I.parseTeamRows(rows);S.myTeamIds=t.ids;S.myAdminTeamIds=t.adminIds;S.myTeamRows=t.rows};

test('GAP: Team Admin of A who is only a SCORER for B cannot edit B or its players',async()=>{
 await as(['team_admin','scorer'],[{team_id:'srv-a',team_role:'team_admin'},{team_id:'srv-b',team_role:'scorer'}]);
 assert.ok(P.canEditTeam(A));assert.ok(!P.canEditTeam(B));assert.ok(P.canEditPlayer(vA));assert.ok(!P.canEditPlayer(omar));
 assert.ok(P.canLinkPlayer(vA));assert.ok(!P.canLinkPlayer(omar),'must not link a player of a team they merely score for')});
test('before migration 008 (untyped) the old rule still applies — nobody loses access on upgrade',async()=>{
 await as(['team_admin'],[{team_id:'srv-a'},{team_id:'srv-b'}]);assert.ok(P.canEditTeam(A)&&P.canEditTeam(B))});
test('Team Admin can link a login to a player of their own team (themselves included) — admin used to be required',async()=>{
 await as(['team_admin','scorer','player'],[{team_id:'srv-a',team_role:'team_admin'}]);
 assert.equal(P.linkTeamOf(vA).id,A.id);assert.ok(P.canLinkPlayer(vA))});
test('Scorer-only, Player-only and role-less accounts cannot link',async()=>{
 for(const r of[['scorer'],['player'],[]]){await as(r,[{team_id:'srv-a',team_role:'scorer'}]);assert.ok(!P.canLinkPlayer(vA),r.join())}});
test('Admins can link any player, even one in no team',async()=>{
 await as(['admin'],[]);assert.ok(P.canLinkPlayer(vA)&&P.canLinkPlayer(vB));assert.deepEqual(P.linkTeamOf('free-player'),{})});
test('team_admin ROLE without a Team-Admin membership edits nothing (e.g. after being un-assigned)',async()=>{
 await as(['team_admin'],[{team_id:'srv-a',team_role:'scorer'}]);assert.ok(!P.canEditTeam(A)&&!P.canLinkPlayer(vA))});

test('resolveLinkedPlayer picks the right "Vikash" by team (old code took the first one by name)',()=>{
 const pB=I.resolveLinkedPlayer(db,{player_name:'Vikash',team_id:'srv-b',team_name:'Beta XI'});assert.equal(pB.id,vB);
 const pA=I.resolveLinkedPlayer(db,{player_name:' vikash ',team_id:A.id,team_name:''});assert.equal(pA.id,vA)});
test('resolveLinkedPlayer does not guess between two same-name players when the team does not match',()=>{
 assert.equal(I.resolveLinkedPlayer(db,{player_name:'Vikash',team_id:'srv-zzz-known',team_name:'Alpha XI'})?.id,vA); // team name still identifies it
 db.teams.push({id:'tz',cloudId:'srv-c',name:'Gamma',roster:[]});
 assert.equal(I.resolveLinkedPlayer(db,{player_name:'Vikash',team_id:'srv-c',team_name:'Gamma'}),null);db.teams.pop()});
test('resolveLinkedPlayer: unique name + team not on this device yet → that player; nothing found → null',()=>{
 assert.equal(I.resolveLinkedPlayer(db,{player_name:'Omar',team_id:'srv-unknown',team_name:'Elsewhere'}).id,omar);
 assert.equal(I.resolveLinkedPlayer(db,{player_name:'Nobody',team_id:'srv-a'}),null);assert.equal(I.resolveLinkedPlayer(db,null),null)});

test('teamCapacities: one account, two hats — Team Admin of A, Scorer for B',()=>{
 const c=I.teamCapacities(db,I.parseTeamRows([{team_id:'srv-a',team_role:'team_admin'},{team_id:'srv-b',team_role:'scorer'}]).rows,['team_admin','scorer','player']);
 assert.deepEqual(c.map(x=>[x.team.name,x.capacity]),[['Alpha XI','team_admin'],['Beta XI','scorer']])});
test('teamCapacities: the team_admin ROLE alone does not make someone Team Admin of a scorer-only team',()=>{
 const c=I.teamCapacities(db,[{id:'srv-a',role:'scorer'},{id:'srv-b',role:'team_admin'}],['team_admin']);
 assert.deepEqual(c.map(x=>x.capacity),['scorer','team_admin'])});
test('selfLinkChoices lists the squads of the teams the account manages, and only those',()=>{
 const ch=I.selfLinkChoices(db,['srv-a']);assert.deepEqual(ch.map(c=>c.player.name).sort(),['Sam','Vikash']);assert.ok(ch.every(c=>c.team.name==='Alpha XI'));
 assert.deepEqual(I.selfLinkChoices(db,[]),[])});
