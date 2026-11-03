import test from 'node:test';
import assert from 'node:assert/strict';

// Regression: "Scorer role is automatically given to any user".
// Old behaviour: in cloud mode gate.isScorer() === loggedIn(), so EVERY signed-in account (even one with no
// role at all) was shown as "Scorer", could open the studio and pressed Go live / league sync.
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
globalThis.PHCCL_PUBLIC_CLOUD={url:'https://abc.supabase.co',key:'x'.repeat(40),userDomain:'phccl.example'};
let roles=[],calls=[];
globalThis.fetch=async(url,o={})=>{const p=new URL(url).pathname;calls.push(p);
 const ans={'/auth/v1/token':{access_token:'t',refresh_token:'r',expires_in:3600,user:{id:'u1',email:'newuser@gmail.com'}},
  '/rest/v1/rpc/phccl_claim_my_teams':0,'/rest/v1/rpc/phccl_my_roles':roles}[p];
 return ans===undefined?{ok:true,status:200,text:async()=>'[]'}:{ok:true,status:200,text:async()=>JSON.stringify(ans)}};
const C=await import('../cloud.js');
const G=await import('../gate.js');
const as=async r=>{roles=r;calls=[];await C.login('newuser@gmail.com','pw');calls=[]};

test('signed-in account with NO role is signed in but NOT a scorer',async()=>{await as([]);
 assert.ok(G.isSignedIn());assert.equal(G.isScorer(),false);assert.ok(!/scorer/i.test(G.who()))});
test('player-only account is NOT a scorer',async()=>{await as(['player']);assert.ok(G.isSignedIn());assert.equal(G.isScorer(),false)});
test('scorer / team_admin / admin / super_admin are scorers',async()=>{for(const r of['scorer','team_admin','admin','super_admin']){await as([r]);assert.ok(G.isScorer(),r)}});
test('who() lists the real roles',async()=>{await as(['player','scorer']);assert.match(G.who(),/Player \+ Scorer|Scorer \+ Player/)});
test('logged out is neither signed in nor scorer',async()=>{await as(['scorer']);C.logout();assert.equal(G.isSignedIn(),false);assert.equal(G.isScorer(),false)});

test('no-role / player accounts never reach publish, schedule or league endpoints',async()=>{
 for(const r of[[],['player']]){await as(r);
  await assert.rejects(()=>C.publish({id:'11111111-1111-1111-1111-111111111111'},{players:[],teams:[],tournaments:[]},()=>({})),/scorer/i);
  assert.equal(await C.publishSchedule({teams:[],fixtures:[],tournaments:[],matches:[]}),undefined);
  assert.deepEqual(await C.pushLeague({teams:[]}),{skipped:true});
  assert.equal(await C.pullLeague(),null);
  assert.ok(!calls.some(p=>p.startsWith('/rest/v1/phccl_')),'unexpected table call '+calls.join(','))}});
