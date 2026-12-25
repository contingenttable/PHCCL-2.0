/* Live score for spectators: the one-request feed (api/live.js), how often a page asks (live-pace.js), and what the browser does with the answer. */
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
process.env.SUPABASE_URL='https://upstream.test';process.env.SUPABASE_ANON_KEY='SERVER-KEY';
globalThis.window=globalThis;globalThis.PHCCL_PUBLIC_CLOUD={url:'/_c',key:'proxy'};globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
const {paceMs,stepFor,cleanMode,perHour,OFF_MS,SLOW_MS,IDLE_MS}=await import('../live-pace.js'),{WATCH_MS}=await import('../presence.js');
const {default:feed,CONTROL}=await import('../api/live.js'),{syncPublic,SCHEDULE_ID,hasFeed}=await import('../cloud.js');
const W=(await import('../feed-worker.js')).default,ENV={SUPABASE_URL:'https://upstream.test/',SUPABASE_ANON_KEY:'PUBLIC-KEY'},hit=(p,o)=>W.fetch(new Request('https://f.test'+p,o),ENV,{waitUntil(){}});
const M1='aaaaaaaa-1111-4111-8111-111111111111',M2='aaaaaaaa-2222-4222-8222-222222222222',ago=ms=>new Date(Date.now()-ms).toISOString();
let real=Date.now,skew=0;Date.now=()=>real()+skew;
let rows=[],overlay=null,calls=[],down=false;
const upstream=async(url,o)=>{calls.push({url:decodeURIComponent(url),h:o?.headers});if(down)return new Response('x',{status:500});const u=new URL(url);
 if(u.pathname.endsWith('phccl_broadcasts'))return Response.json(overlay?[{overlay}]:[]);
 const ids=u.searchParams.get('id')?.slice(4,-1).split(','),slim=u.searchParams.get('select')==='id,updated_at';
 return Response.json(rows.filter(r=>!ids||ids.includes(r.id)).map(r=>slim?{id:r.id,updated_at:r.updated_at}:r))};
const ask=async(m='GET')=>{const r=await feed(new Request('https://s.test/api/live',{method:m}));return{r,b:m==='GET'&&r.ok?await r.json():null}};

test('the pace: quick for a few people, slower for many, idle off the match, minimal when paused',()=>{
 assert.equal(paceMs({hot:true,online:5}),5000);assert.ok(paceMs({hot:true,online:5000})>paceMs({hot:true,online:200}));assert.equal(paceMs({hot:false,online:5}),IDLE_MS);
 assert.equal(paceMs({hot:true,online:5,mode:'slow'}),SLOW_MS);assert.equal(paceMs({hot:true,online:5,mode:'off'}),OFF_MS);
 assert.equal(paceMs({hot:true,online:5,since:0}),10000,'right after a ball there is nothing to ask');assert.equal(paceMs({hot:true,online:5,since:9000}),5000);
 assert.equal(paceMs({hot:true,online:5,since:600000}),20000,'a break');assert.equal(paceMs({hot:true,led:true,online:80}),10000);assert.equal(paceMs({hot:true,led:true,ground:true,since:36e5}),IDLE_MS,'a board left open overnight');assert.equal(paceMs({loaded:false}),3000);
 assert.equal(paceMs({hot:true,led:true,online:3,since:0}),2000,'a board does not wait after a ball');assert.equal(paceMs({hot:true,led:true,ground:true,online:900,mode:'slow'}),2000,'the board at the ground is never slowed');
 assert.equal(paceMs({hot:true,led:true,online:3,mode:'off'}),OFF_MS);assert.equal(paceMs({hot:true,led:true,online:3,mode:'slow'}),SLOW_MS);assert.equal(paceMs({led:true,online:3}),10000,'the first ball');
 assert.equal(stepFor(null),5000);assert.equal(cleanMode('x'),'auto');assert.ok(perHour(10)>perHour(500)&&perHour(500)>perHour(500,'off'));
 assert.ok(WATCH_MS<45000,'the database forgets a spectator after 45 seconds');assert.match(readFileSync(new URL('../live-pace.js',import.meta.url),'utf8'),new RegExp('HEARTBEAT_MS='+WATCH_MS));
});
test('one answer holds the list, the full live score and the setting; only the public key is used',async()=>{
 rows=[{id:M1,updated_at:ago(5000),score_snapshot:{r:1}},{id:M2,updated_at:ago(864e5),score_snapshot:{r:9}},{id:CONTROL,updated_at:ago(1000),score_snapshot:{type:'schedule'}}];
 const {r,b}=await ask();assert.equal(b.mode,'auto');assert.deepEqual(b.rows.map(x=>x.id),[M1,M2,CONTROL]);assert.deepEqual(b.live.map(x=>x.id),[M1],'old matches and the schedule are not sent again and again');
 assert.equal(r.headers.get('cache-control'),'public, max-age=0, s-maxage=1, stale-while-revalidate=1');assert.ok(calls.every(c=>c.h.apikey==='SERVER-KEY'));assert.equal((await ask('POST')).r.status,405);
});
test('many requests share one read, and an unchanged score is not read again',async()=>{
 skew+=60000;calls=[];rows[0].updated_at=ago(60000);await Promise.all(Array.from({length:50},()=>ask()));const n=calls.length;assert.ok(n<=3,n+' reads for 50 requests');
 skew+=2000;calls=[];await ask();assert.equal(calls.length,1,'nothing changed: the short list only');
 skew+=2000;calls=[];rows[0]={...rows[0],updated_at:ago(0),score_snapshot:{r:2}};assert.equal((await ask()).b.live[0].score_snapshot.r,2);assert.equal(calls.length,2);
});
test('the setting is followed, junk is ignored, and a failed read is not kept by the CDN',async()=>{
 skew+=20000;overlay={liveMode:'off'};assert.equal((await ask()).b.mode,'off');skew+=20000;overlay={liveMode:'<b>'};assert.equal((await ask()).b.mode,'auto');
 skew+=20000;down=true;const {r}=await ask();down=false;assert.equal(r.status,503);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal((await ask()).r.status,200,'the next request tries again');
 assert.equal(CONTROL,SCHEDULE_ID);
});
test('the browser: one request for a new ball, never an older score, nothing while paused, no Authorization',async()=>{
 const seen=[];let answer;globalThis.fetch=async(u,o)=>{if(String(u).startsWith('https://upstream'))return upstream(u,o);seen.push([String(u),o]);return String(u)==='/api/live'?Response.json(answer):Response.json(rows)};
 const old={id:M1,updated_at:ago(9000),score_snapshot:{r:5}},prev=new Map([[M1,old]]),now={id:M1,updated_at:ago(0),score_snapshot:{r:6}},of=r=>({mode:'auto',rows:[{id:r.id,updated_at:r.updated_at}],live:[r]});
 answer=of(now);assert.equal((await syncPublic(prev,{quick:true}))[0].score_snapshot.r,6);assert.equal(seen.length,1);
 answer=of({...old,updated_at:ago(60000),score_snapshot:{r:4}});assert.equal((await syncPublic(prev,{quick:true}))[0].score_snapshot.r,5,'an older shared copy never takes a score back');
 answer={...of(now),mode:'off'};let mode;const r=await syncPublic(prev,{quick:true,onMode:m=>{mode=m},heeds:m=>m==='off'});assert.equal(mode,'off');assert.equal(r[0].score_snapshot.r,5);
 seen.length=0;await syncPublic(new Map());assert.ok(seen.length&&seen.every(([,o])=>!o?.headers?.Authorization),'an Authorization header would switch the CDN off');assert.ok(hasFeed());
});
test('the Cloudflare feed gives the same answer as this site, shares it, and does nothing else',async()=>{
 globalThis.fetch=upstream;skew+=20000;overlay=null;rows=[{id:M1,updated_at:ago(5000),score_snapshot:{r:7}}];
 const r=await hit('/live');assert.deepEqual(await r.json(),(await ask()).b);assert.equal(r.headers.get('access-control-allow-origin'),'*');
 calls=[];for(let i=0;i<20;i++)await hit('/live');assert.equal(calls.length,0,'one read serves everybody for a moment');
 for(const [p,o] of[['/'],['/rest/v1/phccl_roles'],['/live',{method:'POST'}],['/ping']])assert.equal((await hit(p,o)).status,404,p);
 const post=b=>hit('/ping',{method:'POST',body:JSON.stringify(b)});assert.equal((await post({sid:'x',page:'live'})).status,400);assert.equal((await post({sid:'a'.repeat(24),page:'<x>'})).status,400);
 calls=[];assert.equal((await post({sid:'a'.repeat(24),page:'live'})).status,200);assert.match(calls[0].url,/rpc\/phccl_presence_ping$/);assert.equal(calls[0].h.apikey,'PUBLIC-KEY');
 skew+=20000;down=true;assert.equal((await hit('/live')).status,503);down=false;assert.equal((await hit('/live')).status,200);
});
test('the page uses the Cloudflare feed when there is one, and this site takes over when it stops',async()=>{
 const {feedBackup,presencePing}=await import('../cloud.js'),seen=[];let up=true;const ans={mode:'auto',rows:[{id:M1,updated_at:ago(0)}],live:[{id:M1,updated_at:ago(0),score_snapshot:{r:8}}]};ans.live[0].updated_at=ans.rows[0].updated_at;
 PHCCL_PUBLIC_CLOUD.feed='https://f.test';globalThis.fetch=async(u,o)=>{u=String(u);seen.push(u);if(u.startsWith('https://f.test')){if(!up)return new Response('error code: 1027',{status:429});assert.ok(!o?.headers,'extra headers would double the requests');return Response.json(u.endsWith('/ping')?{online:1}:ans)}return Response.json(u==='/api/live'?ans:{online:2})};
 const prev=new Map([[M1,{id:M1,updated_at:ago(9000),score_snapshot:{r:7}}]]);
 assert.equal((await syncPublic(prev,{quick:true}))[0].score_snapshot.r,8);assert.equal((await presencePing('a'.repeat(24),'live')).online,1);assert.deepEqual(seen,['https://f.test/live','https://f.test/ping']);assert.equal(feedBackup(),false);
 up=false;seen.length=0;assert.equal((await syncPublic(prev,{quick:true}))[0].score_snapshot.r,8);assert.deepEqual(seen,['https://f.test/live','/api/live']);assert.ok(feedBackup());
 seen.length=0;await syncPublic(prev,{quick:true});assert.deepEqual(seen,['/api/live'],'not asked again for a while');up=true;skew+=301000;assert.equal(feedBackup(),false);delete PHCCL_PUBLIC_CLOUD.feed;
});
test.before(()=>{globalThis.fetch=upstream});
