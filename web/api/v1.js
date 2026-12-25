/* PHCCL public score API, version 1: read-only, no key, JSON. vercel.json rewrites /api/v1/<path> to /api/v1?p=<path>. Guide: docs/API.md.
   Safety: GET and HEAD only; the caller's headers and query are never forwarded; it reads with the public key, so the database's own row rules apply
   on top; answers are built from the field list in _shape.js. */
import {upstream} from './_upstream.js';
import {limiter} from './_limit.js';
import {spec} from './_openapi.js';
import * as F from './_shape.js';
import {normalizeRow} from '../snapshot.js';
export const config={runtime:'edge'};

const SCHEDULE='00000000-0000-0000-0000-000000000002',UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/* logos (up to 120 KB each) stay in the database: only these parts of a published score are read */
const KEYS=['teamA','teamB','overs','bp','mw','status','result','nr','ko','so','venue','scheduledAt','startedAt','tournament','winner','tie','toss','pom','innings'];
const COLS='id,updated_at,'+KEYS.map(k=>`${k}:score_snapshot->${k}`).join(',');
const limit=limiter();
class Problem extends Error{constructor(status,code,message){super(message);this.status=status;this.code=code}}
const bad=m=>new Problem(400,'bad_request',m),none=(m='Not found')=>new Problem(404,'not_found',m);

async function db(path){
 const {base,key}=upstream();let r;
 try{r=await fetch(`${base}/rest/v1/${path}`,{headers:{apikey:key,authorization:'Bearer '+key},signal:AbortSignal.timeout(10000)})}catch{throw new Problem(503,'unavailable','Scores are not reachable right now. Try again in a minute')}
 if(r.status===404)throw new Problem(503,'not_ready','This part of the API is not switched on yet');
 if(!r.ok)throw new Problem(503,'unavailable','Scores are not reachable right now. Try again in a minute');
 return r.json();
}
const row=({id,updated_at,...snap})=>normalizeRow({id,updated_at,score_snapshot:snap});
const e=encodeURIComponent,quoted=v=>e('"'+String(v).replace(/[\\"]/g,'\\$&')+'"');

/* cursor = the last item's place in the order, not a page number, so a new match never shifts the pages */
const enc=o=>btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const dec=(t,ok)=>{try{const o=JSON.parse(decodeURIComponent(escape(atob(t.replace(/-/g,'+').replace(/_/g,'/')))));if(ok(o))return o}catch{}throw bad('cursor is not valid. Use next_cursor from the previous page')};
const isTime=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:\d\d)$/.test(v);
function paging(q){const n=q.get('limit')??'20';if(!/^\d{1,3}$/.test(n)||+n<1||+n>100)throw bad('limit must be a number from 1 to 100');return +n}
const text=(q,k,max=120)=>{const v=(q.get(k)||'').trim();if(v.length>max)throw bad(`${k} is too long`);return v};
const listOf=(data,next=null)=>({data,next_cursor:next});
function slice(all,q,keyOf){
 const n=paging(q);let at=0;if(q.get('cursor')){const c=dec(q.get('cursor'),o=>typeof o?.k==='string');at=all.findIndex(x=>keyOf(x)===c.k)+1;if(!at)throw bad('cursor is no longer valid. Start again from the first page')}
 const part=all.slice(at,at+n);return listOf(part,at+n<all.length?enc({k:keyOf(part.at(-1))}):null);
}

/* season-wide answers need every match; one read is kept for a minute per instance */
let season={at:0,p:null};
function wholeSeason(){
 if(season.p&&Date.now()-season.at<60000)return season.p;
 const p=(async()=>{const out=[];let c=null;for(let i=0;i<20;i++){
  const part=await db(`phccl_public_scores?select=${e(COLS)}&published=eq.true&id=neq.${SCHEDULE}&order=updated_at.desc,id.asc&limit=200${c?`&or=${e(`(updated_at.lt."${c.updated_at}",and(updated_at.eq."${c.updated_at}",id.gt.${c.id}))`)}`:''}`);
  out.push(...part);if(part.length<200)break;c=part.at(-1)}
  return out.map(row)})();
 season={at:Date.now(),p};p.catch(()=>{season={at:0,p:null}});return p;
}
async function schedule(){const r=(await db(`phccl_public_scores?select=score_snapshot&published=eq.true&id=eq.${SCHEDULE}`))[0]?.score_snapshot;return r?.type==='schedule'?{items:Array.isArray(r.items)?r.items:[],tournaments:(Array.isArray(r.tournaments)?r.tournaments:[]).map(t=>({name:String(t?.name||''),groups:(Array.isArray(t?.groups)?t.groups:[]).map(g=>({name:String(g?.name||''),teams:(Array.isArray(g?.teams)?g.teams:[]).map(String)}))}))}:{items:[],tournaments:[]}}
async function one(id){if(!UUID.test(id)||id===SCHEDULE)throw none('No published match with that id');const r=(await db(`phccl_public_scores?select=${e(COLS)}&published=eq.true&id=eq.${id}`))[0];if(!r)throw none('No published match with that id');return row(r)}

async function matches(q){
 const n=paging(q),st=q.get('status')||'',f=[`published=eq.true`,`id=neq.${SCHEDULE}`];
 if(st&&!['live','completed','upcoming'].includes(st))throw bad('status must be live, completed or upcoming');
 if(st)f.push(st==='completed'?'score_snapshot->>status=eq.completed':'score_snapshot->>status=neq.completed');
 if(st==='live')f.push('score_snapshot->innings->0->balls=gt.0');if(st==='upcoming')f.push(`or=${e('(score_snapshot->innings->0.is.null,score_snapshot->innings->0->balls.eq.0)')}`);
 const t=text(q,'tournament'),team=text(q,'team'),and=[];
 if(t)f.push(`score_snapshot->>tournament=eq.${e(t===F.FRIENDLY?'':t)}`);
 if(team)and.push(`or(score_snapshot->>teamA.eq.${quoted(team)},score_snapshot->>teamB.eq.${quoted(team)})`);
 if(q.get('cursor')){const c=dec(q.get('cursor'),o=>isTime(o?.u)&&UUID.test(o?.i));and.push(e(`or(updated_at.lt."${c.u}",and(updated_at.eq."${c.u}",id.gt.${c.i}))`))}
 if(and.length)f.push(`and=(${and.join(',')})`);
 const rows=await db(`phccl_public_scores?select=${e(COLS)}&${f.join('&')}&order=updated_at.desc,id.asc&limit=${n+1}`),last=rows.length>n?rows[n-1]:null;
 return listOf(rows.slice(0,n).map(r=>F.matchSummary(row(r))),last?enc({u:last.updated_at,i:last.id}):null);
}
const REP='match_id,title,body,approved_at';
async function reports(q){
 const n=paging(q);let c='';if(q.get('cursor')){const o=dec(q.get('cursor'),x=>isTime(x?.u)&&UUID.test(x?.i));c=`&or=${e(`(approved_at.lt."${o.u}",and(approved_at.eq."${o.u}",match_id.gt.${o.i}))`)}`}
 const rows=await db(`phccl_match_reports?select=${REP}&status=eq.approved${c}&order=approved_at.desc,match_id.asc&limit=${n+1}`),last=rows.length>n?rows[n-1]:null;
 return listOf(rows.slice(0,n).map(F.report),last?enc({u:last.approved_at,i:last.match_id}):null);
}
/* [pattern, handler, seconds the CDN may keep the answer] */
export const ROUTES=[
 ['matches',(p,q)=>matches(q),10],
 ['matches/{id}',async p=>({data:F.matchDetail(await one(p.id))}),5],
 ['matches/{id}/commentary',async p=>({data:F.commentary(await one(p.id))}),5],
 ['schedule',async(p,q)=>slice((await schedule()).items.map(F.fixture),q,x=>x.id||`${x.home}|${x.away}|${x.starts_at}`),60],
 ['tournaments',async()=>{const [r,s]=await Promise.all([wholeSeason(),schedule()]);return{data:F.tournaments(r,s)}},60],
 ['tournaments/{name}/standings',async p=>{const [r,s]=await Promise.all([wholeSeason(),schedule()]),t=F.standings(r,p.name,s);if(!t)throw none('No tournament with that name');return{data:t}},60],
 ['players',async(p,q)=>{const n=text(q,'q',60).toLowerCase(),t=text(q,'team');return slice(F.players(await wholeSeason()).filter(x=>(!n||x.name.toLowerCase().includes(n))&&(!t||x.team===t)),q,x=>x.ref)},60],
 ['reports',(p,q)=>reports(q),60],
 ['reports/{id}',async p=>{if(!UUID.test(p.id))throw none('No approved report for that match');const r=(await db(`phccl_match_reports?select=${REP}&status=eq.approved&match_id=eq.${p.id}`))[0];if(!r)throw none('No approved report for that match');return{data:F.report(r)}},60],
 ['archives',async()=>({data:(await db('phccl_season_archives?select=id,name,created_at&order=created_at.desc&limit=100')).map(a=>({id:a.id,name:a.name,archived_at:a.created_at}))}),300],
 ['archives/{id}',async p=>{if(!UUID.test(p.id))throw none('No archive with that id');const a=(await db(`phccl_season_archives?select=id,name,payload,created_at&id=eq.${p.id}`))[0];if(!a)throw none('No archive with that id');const {tournaments=[],leaders={},totals={}}=a.payload||{};return{data:{id:a.id,name:a.name,archived_at:a.created_at,totals,tournaments,leaders}}},3600],
];
function find(path){
 const s=path.split('/');for(const [pat,fn,ttl] of ROUTES){const a=pat.split('/');if(a.length!==s.length)continue;const p={};if(a.every((x,k)=>x[0]==='{'?(p[x.slice(1,-1)]=s[k],s[k]!==''):x===s[k]))return{p,fn,ttl}}
 return null;
}
const BASE={'content-type':'application/json; charset=utf-8','access-control-allow-origin':'*','access-control-expose-headers':'ETag, Retry-After, RateLimit-Limit, RateLimit-Remaining','x-content-type-options':'nosniff'};
const tag=async t=>'W/"'+[...new Uint8Array(await crypto.subtle.digest('SHA-1',new TextEncoder().encode(t)))].slice(0,10).map(b=>b.toString(16).padStart(2,'0')).join('')+'"';

export default async function handler(req){
 const u=new URL(req.url),head=req.method==='HEAD';
 const err=(status,code,message,h={})=>new Response(head?null:JSON.stringify({error:{code,message}}),{status,headers:{...BASE,'cache-control':'no-store',...h}});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...BASE,'access-control-allow-methods':'GET, HEAD, OPTIONS','access-control-allow-headers':'If-None-Match','access-control-max-age':'86400'}});
 if(req.method!=='GET'&&!head)return err(405,'read_only','This API is read-only',{allow:'GET, HEAD, OPTIONS'});
 const who=(req.headers.get('x-real-ip')||req.headers.get('x-forwarded-for')||'?').split(',')[0].trim(),r=limit(who),rl={'ratelimit-limit':String(r.limit),'ratelimit-remaining':String(r.remaining)};
 if(!r.ok)return err(429,'too_many_requests','Too many requests. Wait a moment and try again',{...rl,'retry-after':String(r.retry)});
 let path;try{path=(u.searchParams.get('p')??decodeURI(u.pathname).replace(/^\/api\/v1/,'')).replace(/^\/+|\/+$/g,'').split('/').map(x=>decodeURIComponent(x)).join('/')}catch{return err(400,'bad_request','The address is not valid',rl)}
 try{
  let body,ttl=3600;
  if(path==='')body={name:'PHCCL public score API',version:'1',documentation:u.origin+'/api/v1/openapi.json',endpoints:ROUTES.map(x=>'/api/v1/'+x[0])};
  else if(path==='openapi.json')body=spec(u.origin);
  else{const m=find(path);if(!m)throw none('No such endpoint. See /api/v1');body=await m.fn(m.p,u.searchParams);ttl=m.ttl}
  const t=JSON.stringify(body),et=await tag(t),h={...BASE,...rl,etag:et,'cache-control':`public, max-age=0, s-maxage=${ttl}, stale-while-revalidate=${ttl*4}`};
  if((req.headers.get('if-none-match')||'').split(/,\s*/).includes(et))return new Response(null,{status:304,headers:h});
  return new Response(head?null:t,{status:200,headers:h});
 }catch(x){return x instanceof Problem?err(x.status,x.code,x.message,x.status===503?{...rl,'retry-after':'30'}:rl):(console.error(x),err(500,'error','Something went wrong',rl))}
}
