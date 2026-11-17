/* GET /api/health  ->  {ok, gateway, database, ms}. Open it in a browser to see whether the site AND the database are reachable. */
import {upstream} from './_upstream.js';
const envSet=()=>{const e=(globalThis.process&&process.env)||{};return !!(e.SUPABASE_URL&&(e.SUPABASE_ANON_KEY||e.SUPABASE_PUBLISHABLE_KEY))};
export const config={runtime:'edge'};
export default async function handler(){
  const {base,key}=upstream();const t=Date.now();let database='down',status=0;
  try{
    const r=await fetch(base+'/rest/v1/phccl_public_scores?select=id&limit=1',{headers:{apikey:key,authorization:'Bearer '+key},signal:AbortSignal.timeout(6000)});
    status=r.status;database=r.ok?'up':'error';
  }catch{database='unreachable'}
  /* the "watching now" counter needs migration 013 — report whether its function answers */
  let presence='unknown';
  try{
    const r=await fetch(base+'/rest/v1/rpc/phccl_online_stats',{method:'POST',headers:{apikey:key,authorization:'Bearer '+key,'content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(6000)});
    presence=r.ok?'ready':(r.status===404?'missing: run supabase/migrations/013_presence.sql':'error '+r.status);
  }catch{presence='unreachable'}
  const ok=database==='up';
  return new Response(JSON.stringify({ok,checkedAt:new Date().toISOString(),gateway:'up',database,presence,env:envSet()?'set':'using built-in fallback',status,ms:Date.now()-t}),{status:ok?200:503,headers:{'content-type':'application/json','cache-control':'no-store'}});
}
