import test from 'node:test';
import assert from 'node:assert/strict';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
globalThis.PHCCL_PUBLIC_CLOUD={url:'https://abc.supabase.co',key:'x'.repeat(40),userDomain:'phccl.example'};
const calls=[];let reply={online:7,by_page:{live:4,'match:abcdef12-0000':3},peak_today:12},fail=false;
globalThis.fetch=async(url,o={})=>{const p=new URL(url).pathname;calls.push({p,body:o.body?JSON.parse(o.body):null});
 if(fail)return{ok:false,status:500,text:async()=>'{"message":"boom"}'};
 return/presence_ping|online_stats/.test(p)?{ok:true,status:200,text:async()=>JSON.stringify(reply)}:{ok:false,status:404,text:async()=>'{}'}};
const PR=await import('../presence.js');

test('pageKey only ever yields the fixed vocabulary or a match id',()=>{
 assert.equal(PR.pageKey('#/v/live'),'live');assert.equal(PR.pageKey('#/v/recent'),'recent');assert.equal(PR.pageKey('#/v/stats'),'stats');
 assert.equal(PR.pageKey('#/v/match/abcdef12-3456'),'match:abcdef12-3456');
 for(const h of['','#/home','#/v/register','#/v/match/<script>','#/v/live-evil','#/login?x=a@b.c'])assert.equal(PR.pageKey(h),'other',h);
});
test('normalize clamps numbers and drops unknown page keys',()=>{
 const n=PR.normalize({online:'9',by_page:{live:2,'../etc':5,other:-4,'match:abcdef12-3456':1e12},peak_today:3.9});
 assert.equal(n.online,9);assert.equal(n.peak,3);assert.deepEqual(n.by,{live:2,other:0,'match:abcdef12-3456':1000000});
 assert.throws(()=>PR.normalize(null),/Bad presence/);assert.throws(()=>PR.normalize({}),/Bad presence/);
});
test('session id is random hex, stable within the tab, valid for the server regex',()=>{
 const a=PR.sid(),b=PR.sid();assert.equal(a,b);assert.match(a,/^[A-Za-z0-9_-]{8,64}$/);
});
test('watch mode sends the heartbeat (session + page only) and exposes counts + history',async()=>{
 calls.length=0;PR.setMode('watch');await PR.tick();
 const c=calls.find(x=>/presence_ping/.test(x.p));assert.ok(c);assert.deepEqual(Object.keys(c.body).sort(),['p_page','p_session']);
 assert.equal(PR.P.online,7);assert.equal(PR.P.peak,12);assert.equal(PR.matchWatchers('abcdef12-0000'),3);assert.ok(PR.P.history.length>=1);
 PR.stop();
});
test('a watcher always counts itself, even if the reply is stale/zero',async()=>{
 reply={online:0,by_page:{},peak_today:0};PR.setMode('watch');await PR.tick();assert.equal(PR.P.online,1);PR.stop();
});
test('read mode (staff) uses the read-only snapshot and never heartbeats',async()=>{
 reply={online:5,by_page:{},peak_today:5};calls.length=0;PR.setMode('read');await PR.tick();
 assert.ok(calls.some(x=>/online_stats/.test(x.p)));assert.ok(!calls.some(x=>/presence_ping/.test(x.p)));assert.equal(PR.P.online,5);PR.stop();
});
test('a failed request keeps the last good number and flags the error; history is capped',async()=>{
 reply={online:3,by_page:{},peak_today:3};PR.setMode('read');await PR.tick();fail=true;await PR.tick();
 assert.equal(PR.P.online,3);assert.equal(PR.P.err,true);fail=false;
 for(let i=0;i<40;i++)await PR.tick();assert.ok(PR.P.history.length<=PR.MAX_POINTS);PR.stop();
});
test('off mode clears state and sends nothing',async()=>{
 PR.setMode('read');await PR.tick();calls.length=0;PR.stop();await PR.tick();assert.equal(calls.length,0);assert.equal(PR.P.online,null);
});
