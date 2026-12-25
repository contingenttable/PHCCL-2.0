/* The live score feed on Cloudflare Workers (free plan: 100,000 requests a day). Spectators' pages ask it instead of the main site, so an audience does not
   use up the main site's monthly limit. If it stops, the pages go back to /api/live by themselves (cloud.js).
     GET  /live   the same answer as /api/live
     POST /ping   the anonymous "who is watching" heartbeat
   It holds only the public key and can do nothing else. Build one pasteable file with `npm run worker`. Setup: docs/LIVE-FEED.md. */
import {makeRead} from './api/_feed.js';
const MEMO_MS=1500,STALE_MS=6000,BUSY_MS=3000;
const CORS={'access-control-allow-origin':'*','cache-control':'no-store'},reply=(status,body)=>new Response(body,{status,headers:{...CORS,'content-type':'application/json; charset=utf-8'}});
/* A Worker may not wait for a request that another visitor's call started, so only finished answers are shared: one call refreshes, the others get the last answer. */
let source=null,read=null,last={at:0,text:''},busy=0;
async function refresh(){busy=Date.now();try{const text=await read();last={at:Date.now(),text};return text}finally{busy=0}}
async function live(ctx){
 const age=Date.now()-last.at;if(last.text&&age<MEMO_MS)return last.text;
 if(last.text&&age<STALE_MS&&Date.now()-busy<BUSY_MS)return last.text;
 const p=refresh();ctx?.waitUntil?.(p.catch(()=>{}));return p;
}
async function ping(req){
 const t=await req.text(),b=t.length<300?JSON.parse(t):{};
 if(!/^[a-f0-9]{8,64}$/.test(b.sid)||!/^(live|recent|stats|other|match:[0-9A-Za-z-]{8,64})$/.test(b.page))return reply(400,'{"message":"Bad request"}');
 const r=await fetch(source.base+'/rest/v1/rpc/phccl_presence_ping',{method:'POST',headers:{apikey:source.key,authorization:'Bearer '+source.key,'content-type':'application/json'},body:JSON.stringify({p_session:b.sid,p_page:b.page}),signal:AbortSignal.timeout(8000)});
 return r.ok?reply(200,await r.text()):reply(503,'{"message":"Service unavailable"}');
}
export default {async fetch(req,env,ctx){
 if(!read){source={base:String(env.SUPABASE_URL||'').trim().replace(/\/+$/,''),key:String(env.SUPABASE_ANON_KEY||'').trim()};read=makeRead(()=>source)}
 const p=new URL(req.url).pathname;
 try{
  if(p==='/live'&&req.method==='GET')return reply(200,await live(ctx));
  if(p==='/ping'&&req.method==='POST')return await ping(req);
 }catch(e){return e instanceof SyntaxError?reply(400,'{"message":"Bad request"}'):reply(503,'{"message":"Service unavailable"}')}
 return reply(404,'{"message":"Not found"}');
}};
