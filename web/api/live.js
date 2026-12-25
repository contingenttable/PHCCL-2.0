/* GET /api/live  ->  {mode, rows:[{id,updated_at}], live:[{id,updated_at,score_snapshot}]}
   What every spectator page asks for while a match is on, in ONE request: which published matches changed, the full score of those that changed in the
   last minutes, and whether an Admin slowed or paused live updates. The answer is the same for everybody, so the CDN gives it to all of them and the
   database is asked about once every two seconds however many people watch. Read-only: it uses the public key and takes nothing from the caller. */
import {upstream} from './_upstream.js';
import {cleanMode} from '../live-pace.js';
export const config={runtime:'edge'};
export const CONTROL='00000000-0000-0000-0000-000000000002';               // the schedule row's id: phccl_broadcasts keeps the Admin's switch under it
const RECENT_MS=15*60000,MAX_LIVE=4,MEMO_MS=1500,MODE_MS=8000;
const base='phccl_public_scores?published=eq.true';

async function db(path){
 const {base:b,key}=upstream(),r=await fetch(`${b}/rest/v1/${path}`,{headers:{apikey:key,authorization:'Bearer '+key},signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('HTTP '+r.status);return r.json();
}
let mode={at:0,v:'auto'},full=new Map(),memo={at:0,p:null};
async function readMode(){
 if(Date.now()-mode.at<MODE_MS)return mode.v;
 try{mode={at:Date.now(),v:cleanMode((await db(`phccl_broadcasts?select=overlay&match_id=eq.${CONTROL}`))[0]?.overlay?.liveMode)}}
 catch{mode={at:Date.now(),v:mode.v}}                                      // a failed read keeps the last known setting
 return mode.v;
}
async function read(){
 const [m,rows]=await Promise.all([readMode(),db(`${base}&select=id,updated_at&order=updated_at.desc,id.asc&limit=40`)]);
 const now=Date.now(),recent=rows.filter(r=>r.id!==CONTROL&&now-Date.parse(r.updated_at)<RECENT_MS).slice(0,MAX_LIVE);
 const need=recent.filter(r=>full.get(r.id)?.updated_at!==r.updated_at).map(r=>r.id).sort();
 const next=new Map(recent.map(r=>[r.id,full.get(r.id)]));
 if(need.length)for(const r of await db(`${base}&select=id,score_snapshot,updated_at&id=in.(${need.join(',')})`))next.set(r.id,r);
 const live=recent.map(r=>next.get(r.id)).filter(Boolean),at=new Map(live.map(r=>[r.id,r.updated_at]));
 full=new Map(live.map(r=>[r.id,r]));
 return JSON.stringify({mode:m,rows:rows.map(r=>({id:r.id,updated_at:at.get(r.id)||r.updated_at})),live});
}
/* Requests that arrive together share one read. */
function answer(){
 if(memo.p&&Date.now()-memo.at<MEMO_MS)return memo.p;
 const p=read();memo={at:Date.now(),p};p.catch(()=>{if(memo.p===p)memo={at:0,p:null}});return p;
}
const reply=(status,body,cache)=>new Response(body,{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':cache}});
export default async function handler(req){
 if(!['GET','HEAD'].includes(req.method))return reply(405,'{"message":"Method not allowed"}','no-store');
 try{const t=await answer();return reply(200,req.method==='HEAD'?null:t,'public, max-age=0, s-maxage=2, stale-while-revalidate=2')}
 catch{return reply(503,'{"message":"Service unavailable"}','no-store')}
}
