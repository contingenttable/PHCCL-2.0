import test from 'node:test';
import assert from 'node:assert/strict';
// The permission table from the league rules, checked for every role AND for combined roles.
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
globalThis.PHCCL_PUBLIC_CLOUD={url:'https://abc.supabase.co',key:'x'.repeat(40),userDomain:'phccl.example'};
const P=await import('../perms.js');
const own={id:'a',cloudId:'srv-a'},other={id:'b',cloudId:'srv-b'},ids=['srv-a'];
// [roles, newTeam, editOwnTeam, editOtherTeam, editOwnPlayer, editOtherPlayer, wipe/demo/restore]
const T=[
 [['super_admin'],1,1,1,1,1,1],
 [['admin'],1,1,1,1,1,0],
 [['team_admin'],0,1,0,1,0,0],
 [['team_admin','scorer'],0,1,0,1,0,0],
 [['player','team_admin'],0,1,0,1,0,0],
 [['scorer'],0,0,0,0,0,0],
 [['player'],0,0,0,0,0,0],
 [['scorer','player'],0,0,0,0,0,0],
 [[],0,0,0,0,0,0]];
for(const [r,nt,eo,ex,po,px,wp] of T)test(`matrix: ${r.join('+')||'no role'}`,()=>{
 assert.equal(P.mayCreateTeam(r),!!nt,'new team');
 assert.equal(P.mayEditTeam(r,ids,own),!!eo,'edit own team');assert.equal(P.mayEditTeam(r,ids,other),!!ex,'edit other team');
 assert.equal(P.mayEditPlayer(r,ids,[own]),!!po,'own player');assert.equal(P.mayEditPlayer(r,ids,[other]),!!px,'other player');
 assert.equal(P.mayWipeData(r),!!wp,'wipe/demo/restore')});
test('split: team admin only when EVERY team of the player is theirs',()=>{
 assert.equal(P.maySplitPlayer(['team_admin'],ids,[own]),true);
 assert.equal(P.maySplitPlayer(['team_admin'],ids,[own,other]),false);   // would rewrite another team's records
 assert.equal(P.maySplitPlayer(['admin'],ids,[own,other]),true);
 assert.equal(P.maySplitPlayer(['super_admin'],ids,[own,other]),true);
 for(const r of[['scorer'],['player'],[]])assert.equal(P.maySplitPlayer(r,ids,[own]),false)});
