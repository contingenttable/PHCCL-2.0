#!/usr/bin/env node
/* Simulated spectators. Runs the real live feed (api/live.js) at the real pace (live-pace.js) and the real public API (api/v1.js) behind a small shared cache that follows their
   Cache-Control headers the way a CDN does, on a virtual clock. It answers one question: when many people watch a live match, how many requests
   reach the database? The rest of the numbers (CDN speed, database speed) belong to the hosting plan and cannot be measured here.
     node scripts/load.mjs [--viewers=5000] [--minutes=5] */
import assert from 'node:assert/strict';
const opt=(k,d)=>+(process.argv.find(a=>a.startsWith(`--${k}=`))||'').split('=')[1]||d,VIEWERS=opt('viewers',5000),MIN=opt('minutes',5);
process.env.SUPABASE_URL='https://upstream.test';process.env.SUPABASE_ANON_KEY='k'.repeat(40);
const {demoDb}=await import('../demo.js'),{buildSnapshot}=await import('../snapshot.js'),{project}=await import('../engine.js');
const db=demoDb(11);let now=Date.UTC(2026,0,10,8);const T0=now;Date.now=()=>now;
const rows=db.matches.map(m=>({id:m.id,updated_at:new Date(T0-6e4).toISOString(),score_snapshot:JSON.parse(JSON.stringify(buildSnapshot(m,db,project)))}));
const live=rows.find(r=>r.score_snapshot.status!=='completed');let hits=0,bytes=0;
globalThis.fetch=async url=>{hits++;const u=new URL(url),id=u.searchParams.get('id'),slim=!u.searchParams.get('select')?.includes('score_snapshot');
 if(u.pathname.endsWith('broadcasts'))return Response.json([]);const out=rows.filter(r=>!id||id.includes(r.id)).sort((a,b)=>b.updated_at.localeCompare(a.updated_at)).map(r=>slim?{id:r.id,updated_at:r.updated_at}:r),t=JSON.stringify(out);bytes+=t.length;return new Response(t,{status:200,headers:{'content-type':'application/json','content-range':`0-${out.length-1}/${out.length}`}})};
const {paceMs}=await import('../live-pace.js'),gate=(await import('../api/live.js')).default,v1=(await import('../api/v1.js')).default;
/* shared cache: fresh for s-maxage, then served stale for stale-while-revalidate while one refresh runs behind it, then asked again */
const cache=new Map();let edge=0,misses=0,limited=0;
async function get(h,path,ip){edge++;const c=cache.get(path);if(c&&now<c.fresh)return c;
 const load=async()=>{misses++;const r=await h(new Request('https://site.test'+path,{headers:{'x-forwarded-for':ip}})),cc=r.headers.get('cache-control')||'',n=k=>+(cc.match(new RegExp(k+'=(\\d+)'))||[])[1]||0,s=n('s-maxage'),x={status:r.status,body:await r.text(),fresh:now+s*1000,stale:now+(s+n('stale-while-revalidate'))*1000};
  if(r.status===429)limited++;if(s&&r.ok)cache.set(path,x);return x};
 if(c&&now<c.stale){await load();return c}
 return load()}
const viewers=Array.from({length:VIEWERS},(_,i)=>({next:T0+Math.random()*10000,seen:'',seenAt:T0,ip:`10.${i>>16&255}.${i>>8&255}.${i&255}`}));
const BALL=35000;let late=0,sum=0,shown=0;const cpu=process.cpuUsage();
for(;now<T0+MIN*6e4;now+=250){
 if((now-T0)%BALL===0)live.updated_at=new Date(now).toISOString();                    // a ball every 35 seconds
 for(const v of viewers)if(v.next<=now){
  const l=await get(gate,'/api/live',v.ip);assert.equal(l.status,200);const f=l.at??=JSON.parse(l.body),at=f.live.find(r=>r.id===live.id).updated_at;
  if(at!==v.seen){if(v.seen){const d=now-Date.parse(at);late=Math.max(late,d);sum+=d;shown++}v.seen=at;v.seenAt=now}
  v.next=now+paceMs({hot:true,online:VIEWERS,since:now-v.seenAt})}
}
const site={edge,misses,hits,bytes};
/* one greedy API client that varies its address so the cache cannot help: it must be slowed down */
edge=misses=hits=0;let ok=0;for(let i=0;i<400;i++){const r=await get(v1,`/api/v1?p=matches&page=${i%50+1}&x=${i}`,'203.0.113.9');if(r.status===200)ok++}
const used=process.cpuUsage(cpu),perMin=site.hits/MIN;
console.log(`${VIEWERS} spectators, ${MIN} minutes of a live match
  page requests answered       ${site.edge}
  requests that reach the DB   ${site.hits} (${perMin.toFixed(0)} a minute, ${(site.hits/site.edge*100).toFixed(2)} %)
  data read from the DB        ${(site.bytes/1e6).toFixed(1)} MB
  requests per spectator hour  ${(site.edge/VIEWERS/MIN*60).toFixed(0)}
  delay to a new ball          ${(sum/shown/1000).toFixed(1)} s on average, ${(late/1000).toFixed(0)} s at most
  greedy API client            ${ok} of 400 requests answered, ${limited} refused with 429
  processor time here          ${((used.user+used.system)/1e6).toFixed(1)} s`);
assert.ok(perMin<=75,'database load must not grow with the audience');assert.ok(late<=paceMs({hot:true,online:VIEWERS})+5000,'a new ball reaches everyone within one poll and one cache period');
assert.ok(limited>0&&ok<=130,'the public API slows down a greedy client');
