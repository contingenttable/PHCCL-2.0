/* A small in-memory stand-in for the cloud database, for tests only. It serves dist/ and answers the /_c calls the app makes while scoring,
   with the same rules as the real functions in supabase/migrations: one device at a time, an append-only ball log keyed by number,
   compare-and-set on the league copy, delete that must be confirmed. The real SQL is tested separately in supabase/tests. */
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const DIST=join(dirname(fileURLToPath(import.meta.url)),'..','dist');
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.txt':'text/plain'};
export const USER={id:'11111111-1111-4111-8111-111111111111',email:'scorer@example.test'};

export async function startSim({ttl=90,roles=['scorer','admin']}={}){
 const db={league:null,scores:new Map(),log:new Map(),assign:new Map(),reports:new Map(),archives:[],ttl,failDelete:false,refresh:'r',renewals:0,authDown:false,calls:0,errors:[]};
 const fail=m=>{throw Error(m)},stamp=()=>new Date().toISOString();
 const mine=id=>db.assign.get(id)||fail('Match is not registered');
 const lock=(a,s)=>{if(a.session&&s&&a.session!==s&&a.at>Date.now()-db.ttl*1000)fail(`Another device is scoring this match right now. Take over on this device, or wait up to ${db.ttl} seconds`)};
 const RPC={
  phccl_my_roles:()=>roles,phccl_presence_ping:()=>null,phccl_online_stats:()=>({online:3,today:12,total:120}),phccl_claim_my_teams:()=>null,phccl_my_teams:()=>[],phccl_my_profile:()=>[],phccl_get_settings:()=>({session_ttl_seconds:db.ttl}),
  phccl_my_assigned_matches:()=>[],phccl_list_open_matches:()=>[],phccl_release_scoring:()=>null,phccl_league_directory:()=>[],phccl_list_teams:()=>[],phccl_sync_teams:()=>null,
  phccl_register_match:b=>{db.assign.set(b.p_match_id,{session:null,at:0});return{ok:true}},
  phccl_claim_scoring:b=>{const a=mine(b.p_match_id);if(!b.p_takeover)lock(a,b.p_session);a.session=b.p_session;a.at=Date.now();return{ok:true,ttl:db.ttl}},
  phccl_publish_score:b=>{const a=mine(b.p_match_id);lock(a,b.p_session);a.session=b.p_session;a.at=Date.now();db.scores.set(b.p_match_id,{id:b.p_match_id,published:true,score_snapshot:b.p_snapshot,updated_at:stamp()});return{ok:true}},
  phccl_push_events:b=>{const a=mine(b.p_match_id);lock(a,b.p_session);const L=db.log.get(b.p_match_id)||new Map();db.log.set(b.p_match_id,L);let n=0,top=Math.max(0,...L.keys());
   for(const o of b.p_ops){if(o.seq>top+1)fail(`Event ${o.seq} arrived before event ${top+1} — send them in order`);if(!L.has(o.seq)){L.set(o.seq,o.op);n++;top=Math.max(top,o.seq)}}
   a.session=b.p_session;a.at=Date.now();return{ok:true,stored:n,last_seq:top}},
  phccl_pull_events:b=>[...(db.log.get(b.p_match_id)||new Map())].filter(([s])=>s>(b.p_since||0)).sort((x,y)=>x[0]-y[0]).map(([seq,op])=>({seq,op})),
  phccl_delete_match:b=>{if(db.failDelete)fail('Permission denied');db.scores.delete(b.p_match_id);db.log.delete(b.p_match_id);return{ok:true}},
  phccl_cancel_match:()=>null,phccl_list_match_assignments:()=>[],
  phccl_list_reports:()=>[...db.reports.values()],
  phccl_save_report:b=>{db.reports.set(b.p_match_id,{match_id:b.p_match_id,title:b.p_title,body:b.p_body,status:'draft',updated_at:stamp()});return{ok:true}},
  phccl_approve_report:b=>{const r=db.reports.get(b.p_match_id);if(r.updated_at!==b.p_seen)fail('This report was changed after you opened it');r.status=b.p_approve?'approved':'draft';r.updated_at=stamp();return{ok:true}},
  phccl_archive_season:b=>{db.archives.unshift({id:crypto.randomUUID(),name:b.p_name,payload:b.p_payload,created_at:stamp()});return{ok:true}},
  phccl_set_broadcast:b=>{if(b.p_overlay?.liveMode)db.mode=b.p_overlay.liveMode;return{ok:true,overlay:b.p_overlay}},
  phccl_delete_archive:b=>{db.archives=db.archives.filter(a=>a.id!==b.p_id)},
 };
 const eq=(u,k)=>{const v=u.searchParams.get(k);return v?.startsWith('eq.')?v.slice(3):v?.startsWith('in.(')?v.slice(4,-1).split(','):null};
 const rest=(req,u,body)=>{const t=u.pathname.split('/').pop(),hit=(x,f)=>f==null||(Array.isArray(f)?f.includes(x):x===f);
  if(t==='phccl_public_scores'){
   if(req.method==='POST'){db.scores.set(body.id,{published:true,...body});return[]}
   return[...db.scores.values()].filter(r=>hit(r.id,eq(u,'id'))).sort((a,b)=>b.updated_at.localeCompare(a.updated_at));
  }
  if(t==='phccl_league_state'){
   if(req.method==='GET')return db.league?[db.league]:[];
   if(req.method==='PATCH'&&(!db.league||eq(u,'updated_at')!==db.league.updated_at))return[];
   db.league={payload:body.payload,updated_at:body.updated_at};return[db.league];
  }
  if(t==='phccl_match_reports')return[...db.reports.values()].filter(r=>r.status==='approved'&&hit(r.match_id,eq(u,'match_id')));
  if(t==='phccl_season_archives')return db.archives.filter(r=>hit(r.id,eq(u,'id')));
  return[];
 };
 const server=createServer(async(req,res)=>{
  const u=new URL(req.url,'http://sim'),send=(s,x)=>{res.writeHead(s,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(x??null))};
  if(u.pathname==='/api/live'){const rows=[...db.scores.values()].sort((a,b)=>b.updated_at.localeCompare(a.updated_at)),{mode='auto'}=db;db.feeds=(db.feeds||0)+1;return send(200,{mode,rows:rows.map(({id,updated_at})=>({id,updated_at})),live:rows.filter(r=>r.score_snapshot?.type!=='schedule').slice(0,4)})}
  if(u.pathname.startsWith('/_c/')){
   db.calls++;let t='';for await(const c of req)t+=c;const body=t?JSON.parse(t):{},signed=/^Bearer (?!proxy)/.test(req.headers.authorization||'');
   try{
    const fn=u.pathname.match(/\/rpc\/(\w+)$/)?.[1];
    if(u.searchParams.get('grant_type')==='refresh_token'){              // like the real one: a refresh key works once, then a new one replaces it
     if(db.authDown)return send(503,{message:'Service unavailable'});
     if(body.refresh_token!==db.refresh)return send(400,{error_code:'refresh_token_already_used',msg:'Invalid Refresh Token: Already Used'});
     db.refresh='r'+(++db.renewals);return send(200,{access_token:'t'+db.renewals,refresh_token:db.refresh,expires_in:3600,user:USER});
    }
    if(u.pathname.includes('/auth/v1/'))return send(200,{access_token:'t',refresh_token:'r',expires_in:36000,user:USER,...USER});
    if((fn&&!/^phccl_(online_stats|presence_ping)$/.test(fn)||!fn&&req.method!=='GET')&&!signed)return send(401,{message:'Sign in required'});
    if(fn)return RPC[fn]?send(200,RPC[fn](body)):send(404,{code:'PGRST202',message:`Could not find the function public.${fn} in the schema cache`});
    return send(200,rest(req,u,body));
   }catch(e){db.errors.push(e.message);return send(400,{message:e.message})}
  }
  try{let p=decodeURIComponent(u.pathname);if(p.endsWith('/'))p+='index.html';const f=await readFile(join(DIST,p));res.writeHead(200,{'content-type':MIME[extname(p)]||'application/octet-stream'});res.end(f)}
  catch{res.writeHead(404);res.end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 return{db,url:`http://localhost:${server.address().port}/`,close:()=>server.close()};
}
export const session=(more={})=>JSON.stringify({token:'t',refresh:'r',exp:Date.now()+36e6,user:USER.email,userId:USER.id,role:'admin',roles:['admin','scorer'],...more});
