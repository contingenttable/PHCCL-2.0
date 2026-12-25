/* Public API v1: read-only, whitelisted, paged, cached, limited. The database is a stub here; supabase/tests cover the row rules. */
import test,{after} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {demoDb} from '../demo.js';import {project} from '../engine.js';import {buildSnapshot} from '../snapshot.js';
process.env.SUPABASE_URL='https://db.test';process.env.SUPABASE_ANON_KEY='k';
const {default:handler,ROUTES}=await import('../api/v1.js');const {limiter}=await import('../api/_limit.js');const {spec}=await import('../api/_openapi.js');
const db=demoDb(11);db.players[0].nickName='SecretNick';db.players[0].mobile='9999999999';db.teams[0].logo='data:image/png;base64,AAAA';
const id=n=>`aaaaaaaa-0000-4000-8000-${String(n).padStart(12,'0')}`;
const ROWS=db.matches.slice(0,5).map((m,i)=>({id:id(i),updated_at:`2026-12-0${5-i}T00:00:00+00:00`,...JSON.parse(JSON.stringify(buildSnapshot(m,db,project))),owner_id:'leak-owner',scorerEmail:'leak@x'}));
const calls=[],real=globalThis.fetch;after(()=>{globalThis.fetch=real});
globalThis.fetch=async(u,o)=>{calls.push({u:String(u),o});const p=new URL(u);
 if(p.pathname.endsWith('phccl_match_reports'))return new Response('{}',{status:404});
 if(p.searchParams.get('select')==='score_snapshot')return Response.json([]);
 const eq=(p.searchParams.getAll('id').find(x=>x.startsWith('eq.'))||'').slice(3),n=+(p.searchParams.get('limit')||1000);
 return Response.json(ROWS.filter(r=>!eq||r.id===eq).slice(0,n))};
let ip=0;const get=async(p,{method='GET',headers={}}={})=>{const r=await handler(new Request('https://s.test/api/v1?p='+p,{method,headers:{'x-real-ip':'ip'+(ip++>>3),...headers}}));const t=await r.text();return{status:r.status,body:t&&JSON.parse(t),h:r.headers}};

test('only GET and HEAD; nothing the caller sends reaches the database',async()=>{
 for(const method of ['POST','PUT','PATCH','DELETE'])assert.equal((await get('matches',{method})).status,405);
 calls.length=0;await get('matches&select=owner_id&apikey=x',{headers:{authorization:'Bearer stolen',prefer:'return=representation'}});
 assert.equal(calls.length,1);assert.equal(calls[0].o.method,undefined);assert.equal(calls[0].o.headers.authorization,'Bearer k');assert.doesNotMatch(calls[0].u,/owner_id|apikey/);assert.match(calls[0].u,/published=eq\.true/);
});
test('private fields can never appear, even if the database returned them',async()=>{
 for(const p of ['matches','matches/'+id(0),'matches/'+id(0)+'/commentary','players','tournaments']){const r=await get(p);assert.equal(r.status,200,p);assert.doesNotMatch(JSON.stringify(r.body),/leak|SecretNick|9999999999|data:image|"nick"/,p)}
});
test('pages: limit + 1 look-ahead, opaque cursor, bad input refused',async()=>{
 const a=await get('matches&limit=2');assert.equal(a.body.data.length,2);assert.ok(a.body.next_cursor);calls.length=0;
 await get('matches&limit=2&cursor='+a.body.next_cursor);assert.match(decodeURIComponent(calls[0].u),new RegExp(`updated_at\\.lt\\."2026-12-04T00:00:00\\+00:00".*id\\.gt\\.${id(1)}`));
 assert.equal((await get('matches&limit=100')).body.next_cursor,null);
 const forged=Buffer.from(JSON.stringify({u:'2026-12-04T00:00:00Z",published.eq.false',i:id(1)})).toString('base64url');
 for(const p of ['matches&limit=0','matches&limit=101','matches&limit=x','matches&cursor=%%','matches&cursor=abc','matches&cursor='+forged,'matches&status=all'])assert.equal((await get(p)).status,400,p);
 const n=(await get('players&limit=100')).body.data.length;let c='',seen=0;do{const r=await get('players&limit=7'+(c?'&cursor='+c:''));seen+=r.body.data.length;c=r.body.next_cursor&&encodeURIComponent(r.body.next_cursor)}while(c);assert.equal(seen,n);
});
test('team filter cannot break out of its quotes',async()=>{calls.length=0;await get('matches&team='+encodeURIComponent('a"),published.eq.false,(b'));assert.ok(calls[0].u.includes(encodeURIComponent('"a\\"),published.eq.false,(b"')))});
test('ids are checked before the database is asked; missing parts say so',async()=>{calls.length=0;for(const p of ['matches/1;drop','matches/00000000-0000-0000-0000-000000000002','archives/x','zzz'])assert.equal((await get(p)).status,404,p);assert.equal(calls.length,0);
 const r=await get('reports');assert.equal(r.status,503);assert.equal(r.body.error.code,'not_ready')});
test('cache headers, ETag and CORS',async()=>{const a=await get('matches/'+id(0));assert.match(a.h.get('cache-control'),/s-maxage=5/);assert.equal(a.h.get('access-control-allow-origin'),'*');
 assert.equal((await get('matches/'+id(0),{headers:{'if-none-match':a.h.get('etag')}})).status,304);assert.match((await get('zzz')).h.get('cache-control'),/no-store/);
 const o=await handler(new Request('https://s.test/api/v1?p=matches',{method:'OPTIONS'}));assert.equal(o.status,204);assert.equal(o.headers.get('access-control-allow-methods'),'GET, HEAD, OPTIONS')});
test('rate limit: burst, then a steady refill, with bounded memory',()=>{const l=limiter({perMinute:60,burst:3,max:2});assert.deepEqual([1,2,3,4].map(()=>l('a',0).ok),[true,true,true,false]);assert.equal(l('a',0).retry,1);assert.equal(l('a',1000).ok,true);assert.equal(l('a',1000).ok,false);l('b',1000);l('c',1000);assert.equal(l('a',1000).ok,true,'oldest caller was forgotten')});
test('the caller gets 429 with Retry-After',async()=>{let last;for(let i=0;i<32;i++)last=await get('',{headers:{'x-real-ip':'greedy'}});assert.equal(last.status,429);assert.ok(+last.h.get('retry-after')>0)});
test('OpenAPI, guide and routes agree',async()=>{const want=ROUTES.map(r=>'/'+r[0]).sort();assert.deepEqual(Object.keys(spec('x').paths).sort(),want);const doc=readFileSync(new URL('../../docs/API.md',import.meta.url),'utf8');for(const r of want)assert.ok(doc.includes('`'+r+'`'),r)});
