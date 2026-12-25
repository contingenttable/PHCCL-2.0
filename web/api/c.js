/* Same-origin gateway to the cloud database.
   The browser only ever talks to  /_c/...  on this site. This function adds the access key on the server and forwards the call, so the
   database address and key are not shipped to, or visible from, the browser. Responses are stripped of headers that identify the host.
   vercel.json rewrites  /_c/:path*  ->  /api/c?p=:path*  */
import {upstream} from './_upstream.js';
export const config={runtime:'edge'};

/* Only what the app itself calls: PHCCL tables and functions, and the sign-in endpoints. Anything else in the database project (storage, edge functions,
   other schemas, the auth admin API, the REST root that lists every table) is not reachable through this site. */
const ALLOWED_PATH=/^(rest\/v1\/(rpc\/)?phccl_[a-z0-9_]+|auth\/v1\/(token|user|otp|verify|recover|logout))$/;
const PASS_REQ=['accept','content-type','prefer','range','range-unit','accept-profile','content-profile','x-upsert','if-match','if-none-match'];
const PASS_RES=['content-type','content-range','range-unit','etag','retry-after','preference-applied','content-location'];

export default async function handler(req){
  const {base,key}=upstream();
  const u=new URL(req.url);
  const p=(u.searchParams.get('p')||'').replace(/^\/+/,'');
  u.searchParams.delete('p');
  // Vercel's rewrite can also leak the matched path into the query as a bare key (e.g. ?rest/v1/phccl_league_state).
  // PostgREST then reads it as a filter -> "failed to parse filter (rest/v1/...)". Strip those keys.
  for(const k of [...u.searchParams.keys()]){if(k===p||k==='path'||/^(rest|auth|storage|functions)\/v1\//.test(k))u.searchParams.delete(k)}
  if(!ALLOWED_PATH.test(p)||p.split('/').some(s=>s==='..'||s==='.'))return json(404,{message:'Not found'});
  if(!['GET','HEAD','POST','PATCH','PUT','DELETE'].includes(req.method))return json(405,{message:'Method not allowed'});

  const h=new Headers();
  for(const n of PASS_REQ){const v=req.headers.get(n);if(v)h.set(n,v)}
  h.set('apikey',key);
  const auth=req.headers.get('authorization');
  h.set('authorization',auth&&auth!=='Bearer proxy'?auth:'Bearer '+key);

  const q=u.searchParams.toString();
  const target=base+'/'+p+(q?'?'+q:'');
  let res;
  try{
    res=await fetch(target,{method:req.method,headers:h,body:['GET','HEAD'].includes(req.method)?undefined:await req.arrayBuffer(),redirect:'manual',signal:AbortSignal.timeout(15000)});
  }catch(e){return e?.name==='TimeoutError'?json(504,{message:'Service timed out'}):json(502,{message:'Service unavailable'})}

  // Public, read-only scoreboard reads are identical for every viewer, so let the CDN answer most of them:
  // many viewers -> one upstream call every few seconds (keeps free-plan quotas safe). Kept short: an old copy would show an old score.
  // The CDN only does this for requests without an Authorization header, so the app leaves it out for visitors (cloud.js).
  const anon=!auth||auth==='Bearer proxy';
  const shared=req.method==='GET'&&anon&&res.ok&&/^rest\/v1\/phccl_(public_scores|broadcasts|match_reports|season_archives)$/.test(p);
  const out=new Headers({'cache-control':shared?'public, max-age=0, s-maxage=2, stale-while-revalidate=2':'no-store'});
  for(const n of PASS_RES){const v=res.headers.get(n);if(v)out.set(n,v)}
  return new Response(req.method==='HEAD'?null:res.body,{status:res.status,headers:out});
}
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
