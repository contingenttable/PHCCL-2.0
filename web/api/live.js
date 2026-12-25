/* GET /api/live  ->  {mode, rows:[{id,updated_at}], live:[{id,updated_at,score_snapshot}]}
   What every spectator page asks for while a match is on, in ONE request: which published matches changed, the full score of those that changed in the
   last minutes, and whether an Admin slowed or paused live updates. The answer is the same for everybody, so the CDN gives it to all of them and the
   database is asked about about once a second however many people watch. Read-only: it uses the public key and takes nothing from the caller. */
import {upstream} from './_upstream.js';
import {makeRead} from './_feed.js';
export {CONTROL} from './_feed.js';
export const config={runtime:'edge'};
const MEMO_MS=900,read=makeRead(upstream);
let memo={at:0,p:null};
/* Requests that arrive together share one read. */
function answer(){
 if(memo.p&&Date.now()-memo.at<MEMO_MS)return memo.p;
 const p=read();memo={at:Date.now(),p};p.catch(()=>{if(memo.p===p)memo={at:0,p:null}});return p;
}
const reply=(status,body,cache)=>new Response(body,{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':cache}});
export default async function handler(req){
 if(!['GET','HEAD'].includes(req.method))return reply(405,'{"message":"Method not allowed"}','no-store');
 try{const t=await answer();return reply(200,req.method==='HEAD'?null:t,'public, max-age=0, s-maxage=1, stale-while-revalidate=1')}
 catch{return reply(503,'{"message":"Service unavailable"}','no-store')}
}
