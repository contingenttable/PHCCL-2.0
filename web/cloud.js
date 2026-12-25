// local public score publishing through Supabase REST (PostgREST + GoTrue). Only the publishable/anon key is ever used.
import {sideLabel} from './side-label.js';
import {buildSnapshot} from './snapshot.js';
import {cleanMode} from './live-pace.js';
import {playerPid,cleanPid} from './pubid.js';
import {passwordIssue,canEmailReset,NO_MAILBOX_MSG} from './account.js';

/* Username login: "vikash" is turned into vikash@<userDomain>. The matching Supabase Auth user is created by supabase/migrations/001_complete.sql (section 5).
   Passwords are NEVER stored in this code — change them in the Supabase dashboard (Authentication → Users). */
/* A value that is not a plain mail domain (a web address was once entered in the hosting settings) would make every username sign-in fail, so it is ignored. */
export const userDomain=()=>{const d=String((globalThis.PHCCL_PUBLIC_CLOUD||{}).userDomain||'').trim().replace(/^@/,'').toLowerCase();return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)?d:'phccl.example'};
export const toEmail=v=>{v=String(v||'').trim().toLowerCase();return v.includes('@')?v:`${v}@${userDomain()}`};
export const shortName=e=>{e=String(e||'');return e.endsWith('@'+userDomain())?e.slice(0,-(userDomain().length+1)):e};
const cfgKey='phccl-v3-cloud-settings',SESSION='phccl-scorer-session';
export const getCloud=()=>{const configured=globalThis.PHCCL_PUBLIC_CLOUD||{};if(configured.url==='/_c')return configured;try{return {...configured,...JSON.parse(localStorage.getItem(cfgKey)||'{}')}}catch{return configured}};
export const viaGateway=()=>getCloud().url==='/_c';
export const cloudReady=()=>{const c=getCloud();return !!(c.url&&c.key)};
export function putCloud({url,key}){url=url.trim().replace(/\/+$/,'');key=key.trim();
 if(!new RegExp('^https://[a-z0-9-]+\\.'+['supa','base'].join('')+'\\.co$','i').test(url))throw Error('Enter the project web address given by your administrator');
 if(key.length<25)throw Error('Enter the public access key');
 let claims='';try{claims=atob((key.split('.')[1]||'').replace(/-/g,'+').replace(/_/g,'/'))}catch{}
 if(/service_role/i.test(claims)||/^sb_secret_/i.test(key))throw Error('That looks like a secret key. Never put it in the app — use the public access key');
 localStorage.setItem(cfgKey,JSON.stringify({url,key}))}

/* ---- scorer session -------------------------------------------------------
   "Keep me signed in" keeps it in localStorage, shared by every tab; without it, in sessionStorage (this tab only, gone when it closes). */
const NOBODY={token:null,refresh:null,exp:0,user:null,userId:null,remember:false,role:'',roles:[]};
let S_={...NOBODY};
const store=r=>{try{return r?localStorage:sessionStorage}catch{return null}};
const stored=r=>{try{const v=JSON.parse(store(r)?.getItem(SESSION)||'null');return v?.token?{...NOBODY,...v,remember:r}:null}catch{return null}};
/* replace: a new sign-in or a sign-out also clears the other store. A renewal or a role check must not: another tab's sign-in may live there. */
const persistSession=({replace=false}={})=>{try{const v=!replace&&S_.token&&S_.remember&&stored(true);if(v&&v.user===S_.user&&v.exp>S_.exp)S_={...S_,token:v.token,refresh:v.refresh,exp:v.exp};   // never write an older key over one another tab renewed
 if(S_.token)store(S_.remember)?.setItem(SESSION,JSON.stringify(S_));for(const r of[true,false])if(!S_.token||r!==S_.remember&&(replace||!r))store(r)?.removeItem(SESSION)}catch{}};
export function restoreSession(){const v=stored(false)||stored(true);if(v)S_=v;return !!v}
export const loggedIn=()=>!!S_.token;
export const loginUser=()=>shortName(S_.user);
/* true when an admin created / reset this account with a temporary password (migration 014) and the person has not chosen their own yet. */
export const mustChangePassword=()=>!!S_.mustChange;
/* An account can hold SEVERAL roles at once (player + scorer + admin + super_admin …). */
export const myRoles=()=>Array.isArray(S_.roles)&&S_.roles.length?S_.roles:(S_.role&&S_.role!=='none'?[S_.role]:[]);
export const hasRole=(...r)=>myRoles().some(x=>r.includes(x));
export const isAdmin=()=>hasRole('admin','super_admin');

/* ═══ PRIVACY HELPERS (migration 012) ═══ */
/** Get the current user's own email address */
export const myEmail=()=>S_.user||'';
const adopt=(r,email,remember,{renewal=false}={})=>{const keep=S_.user&&S_.user===(r.user?.email||email)?{role:S_.role,roles:S_.roles}:{role:'',roles:[]};
S_={token:r.access_token,refresh:r.refresh_token||null,exp:Date.now()+(+r.expires_in||3600)*1000,user:r.user?.email||email,userId:r.user?.id||null,remember:!!remember,mustChange:!!r.user?.user_metadata?.must_change_password,...keep};persistSession({replace:!renewal});return S_.user};

async function raw(path,{method='GET',body,bearer,headers={}}={}){
 const {url,key}=getCloud();if(!url||!key)throw Error('Save the cloud connection details first');
 /* Through the gateway a visitor's request carries no Authorization: the CDN never keeps an answer to a request that has one, and then every spectator reaches the database. */
 const auth=bearer||viaGateway()?bearer:key;
 const res=await fetch(url+path,{method,headers:{apikey:key,...(auth?{Authorization:'Bearer '+auth}:{}),'Content-Type':'application/json',...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 let data=await res.text();try{data=JSON.parse(data)}catch{}
 if(!res.ok)throw Object.assign(Error((typeof data==='object'&&data&&(data.msg||data.message||data.error_description||data.error))||`Server HTTP ${res.status}`),{status:res.status});return data;
}
/* Renew a sign-in that is about to run out. A refresh key works only ONCE, so all calls in this tab share one renewal, tabs take turns, and a key
   another tab already renewed is picked up from storage. Only a clear "no" from the server ends the sign-in: no signal, a timeout or a busy server
   must never sign out a scorer in the middle of a match. */
let renewing=null;
function fresh(){
 if(!S_.token||!S_.refresh||Date.now()<S_.exp-60000)return;
 return renewing??=Promise.resolve(globalThis.navigator?.locks?navigator.locks.request('phccl-session',renew):renew()).finally(()=>{renewing=null});
}
const takeNewer=()=>{const v=S_.remember&&stored(true);if(v&&v.user===S_.user&&v.refresh!==S_.refresh&&v.exp>S_.exp){S_=v;return true}return false};
async function renew(){
 takeNewer();if(!S_.token||Date.now()<S_.exp-60000)return;            // renewed by another tab while this one waited its turn
 const key=S_.refresh;if(!key)return;let r;
 try{r=await raw('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:key}})}
 catch(e){
  if(S_.refresh!==key||takeNewer()||Date.now()<S_.exp)return;             // signed out or renewed meanwhile, or the present one still works
  if(![400,401,403].includes(e.status))throw e;                             // could not ask: stay signed in and try again later
  logout();sessionChanged('expired');throw Error('Session expired — sign in again')}
 if(S_.refresh===key)adopt(r,S_.user,S_.remember,{renewal:true});
}
/* cb('in' | 'out' | 'expired'): this tab's sign-in changed without the person doing anything here. */
let sessionChanged=()=>{};
export function onSessionChange(cb){
 sessionChanged=cb;
 globalThis.addEventListener?.('storage',e=>{
  if(e.key!==SESSION&&e.key!==null||S_.token&&!S_.remember)return;          // a sign-in for this tab only does not follow the others
  const was=S_,v=stored(true);
  if(!v){if(was.token){S_={...NOBODY};cb('out')}return}
  if(v.user===was.user&&v.exp<was.exp)return;
  S_=v;if(v.user!==was.user||String(v.roles)!==String(was.roles))cb('in')});
}
async function api(path,opts={}){if(opts.authenticated){if(!S_.token)throw Error('Scorer sign-in required');await fresh();return raw(path,{...opts,bearer:S_.token})}return raw(path,opts)}

export async function login(who,password,remember=false){const email=toEmail(who);const u=adopt(await raw('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}}),email,remember);await loadRole();return u}
/* role: 'admin' | 'scorer' | 'none'. Comes from the database (RLS-enforced), the UI only reflects it. */
export async function loadRole(){
 try{await api('/rest/v1/rpc/phccl_claim_my_teams',{method:'POST',authenticated:true,body:{}}).catch(()=>{})} // owner who signed up AFTER approval claims the team + roles
 catch{}
 try{const r=await api('/rest/v1/rpc/phccl_my_roles',{method:'POST',authenticated:true,body:{}});
  const list=(Array.isArray(r)?r:typeof r==='string'?r.replace(/[{}"]/g,'').split(','):[]).map(x=>String(x).trim()).filter(Boolean);
  S_.roles=list;S_.role=list[0]||'';persistSession()}
 catch(e){ // old database without 002 → fall back to the single-role function
  try{const r=await api('/rest/v1/rpc/phccl_my_role',{method:'POST',authenticated:true,body:{}});S_.role=typeof r==='string'&&r!=='none'?r.replace(/"/g,''):'';S_.roles=S_.role?[S_.role]:[];persistSession()}catch{}}
 return S_.role}
/* Password grant sometimes omits user.id on restore; Go live / league sync need it. */
export async function ensureAuthUser(){
 if(!S_.token)return null;
 await fresh();
 if(!S_.userId){
  try{const u=await api('/auth/v1/user',{authenticated:true});S_.userId=u.id||S_.userId;S_.user=u.email||S_.user;persistSession()}catch{return S_.userId||null}
 }
 if(!S_.role)await loadRole();
 return S_.userId||null;
}
export const grantScorer=(email,role='scorer')=>api('/rest/v1/rpc/phccl_grant_scorer',{method:'POST',authenticated:true,body:{p_email:toEmail(email),p_role:role}});
export const revokeScorer=email=>api('/rest/v1/rpc/phccl_revoke_scorer',{method:'POST',authenticated:true,body:{p_email:toEmail(email)}});
export const listScorers=()=>api('/rest/v1/rpc/phccl_list_scorers',{method:'POST',authenticated:true,body:{}});
export const sendCode=email=>raw('/auth/v1/otp',{method:'POST',body:{email,create_user:false}});
export async function verifyCode(email,token,remember=false){const u=adopt(await raw('/auth/v1/verify',{method:'POST',body:{type:'email',email,token:token.trim()}}),email,remember);await loadRole();return u}
export function logout(){S_={...NOBODY};persistSession()}

/* ---- this device's id: lets the server allow only ONE phone/tablet to score a match at a time ---- */
let DEV='';
export const deviceId=()=>{if(DEV)return DEV;try{DEV=localStorage.getItem('phccl-device')||'';if(DEV.length<8){DEV='dev-'+(globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2)+Date.now().toString(36));localStorage.setItem('phccl-device',DEV)}}catch{DEV=DEV||'dev-'+Math.random().toString(36).slice(2,12)+Date.now().toString(36)}return DEV};
const missingFn=e=>/Could not find the function|schema cache|PGRST202/i.test(String(e?.message||e));

export async function publish(m,db,project){
 if(!m)throw Error('Match required');
 if(!/^[0-9a-f-]{36}$/i.test(m.id))throw Error('Match identifier incompatible with online publishing');
 if(!await ensureAuthUser())throw Error('Scorer sign-in required');
 if(!isScorerRole())throw Error('Your account is not a scorer — ask an admin to grant the Scorer role');
 // Only the public snapshot is uploaded: no internal ids, tokens or audit data.
 const snapshot=buildSnapshot(m,db,project);
 // 010: the server checks this account is THE assigned scorer of THIS match, on ONE device, and that the result is not locked.
 try{return await api('/rest/v1/rpc/phccl_publish_score',{method:'POST',authenticated:true,body:{p_match_id:m.id,p_snapshot:snapshot,p_session:deviceId()}})}
 catch(err){if(!missingFn(err))throw err}
 // database without 010 → the old direct upsert (first publisher owns the row)
 return api('/rest/v1/phccl_public_scores?on_conflict=id',{method:'POST',authenticated:true,headers:{Prefer:'resolution=merge-duplicates,return=minimal'},
  body:{id:m.id,owner_id:S_.userId,published:true,score_snapshot:snapshot,updated_at:new Date().toISOString()}});
}
/* One match, fetched right now (used when sharing, so the image shows the score at that moment, not the last list refresh). */
/* fresh: ask the database itself (signed-in staff), not the shared copy that can be a few seconds old. */
export const fetchPublicOne=(id,{fresh:now=false}={})=>api(`/rest/v1/phccl_public_scores?select=id,score_snapshot,updated_at&published=eq.true&id=eq.${encodeURIComponent(id)}&limit=1`,{authenticated:now}).then(a=>Array.isArray(a)?a[0]||null:null);
export const listPublic=()=>api('/rest/v1/phccl_public_scores?select=id,score_snapshot,updated_at&published=eq.true&order=updated_at.desc&limit=40');
const unpublishLegacy=id=>api(`/rest/v1/phccl_public_scores?id=eq.${encodeURIComponent(id)}`,{method:'PATCH',authenticated:true,headers:{Prefer:'return=minimal'},body:{published:false,updated_at:new Date().toISOString()}});
export async function unpublish(id){
 try{return await api('/rest/v1/rpc/phccl_withdraw_score',{method:'POST',authenticated:true,body:{p_match_id:id,p_delete:false}})}
 catch(err){if(!missingFn(err))throw err}
 return unpublishLegacy(id);
}
/* Delete a match from the server and PROVE it is gone. Resolves only when a fresh public read no longer returns the row;
   every other outcome throws, so the caller never has to guess. */
export async function deletePublished(id){
 if(!cloudReady())return {local:true};
 if(!loggedIn()||!await ensureAuthUser()||!isScorerRole())throw Error('Sign in as a scorer to delete this match from the server');
 try{
  try{await api('/rest/v1/rpc/phccl_delete_match',{method:'POST',authenticated:true,body:{p_match_id:id}})}                 // 018
  catch(err){if(!missingFn(err))throw err;
   try{await api('/rest/v1/rpc/phccl_withdraw_score',{method:'POST',authenticated:true,body:{p_match_id:id,p_delete:true}})}   // 010
   catch(e2){if(!missingFn(e2))throw e2;await api(`/rest/v1/phccl_public_scores?id=eq.${encodeURIComponent(id)}`,{method:'DELETE',authenticated:true,headers:{Prefer:'return=minimal'}})}}
 }catch(err){if(!/^Not your match/i.test(String(err?.message))||await stillPublic(id))throw err}   // never sent to the server: nothing to remove there
 if(await stillPublic(id))throw Error('The server still shows this match');
 return {ok:true};
}

/* ---- Schedule publishing -----------------------------------------------
   Pushes fixtures + unstarted matches as a special sentinel row so viewers
   on other devices can see upcoming matches without any extra DB table.
   Row ID is a fixed UUID that the viewer filters out of the scores list. */
/* Broadcast settings of a match: overlay, public YouTube id, and when that video started (migration 018). */
export const fetchBroadcast=(id,{fresh:now=false}={})=>api(`/rest/v1/phccl_broadcasts?select=overlay,video_id,video_zero_at&match_id=eq.${encodeURIComponent(id)}`,{authenticated:now}).then(a=>Array.isArray(a)?a[0]||null:null);
export const setBroadcast=(id,{overlay=null,video=null,zero=null})=>api('/rest/v1/rpc/phccl_set_broadcast',{method:'POST',authenticated:true,body:{p_match_id:id,p_overlay:overlay,p_video_id:video,p_video_zero_at:zero}});
/* How spectators get live updates: auto, slow or off. Kept in the broadcast settings under the schedule row's id. No match has that id, so the database
   lets only an Admin write it; api/live.js reads it for everybody. */
export const getLiveMode=()=>fetchBroadcast(SCHEDULE_ID,{fresh:true}).then(r=>cleanMode(r?.overlay?.liveMode));
export const setLiveMode=mode=>setBroadcast(SCHEDULE_ID,{overlay:{liveMode:cleanMode(mode)}}).then(r=>cleanMode(r?.overlay?.liveMode));
/* Match reports and season archives (migration 018). Drafts come only through phccl_list_reports; the public reads approved rows. */
const post=(fn,body)=>api('/rest/v1/rpc/'+fn,{method:'POST',authenticated:true,body});
export const fetchReport=id=>api(`/rest/v1/phccl_match_reports?select=title,body,approved_at&status=eq.approved&match_id=eq.${encodeURIComponent(id)}`).then(a=>Array.isArray(a)?a[0]||null:null);
export const listReports=()=>post('phccl_list_reports',{p_limit:200}).then(a=>Array.isArray(a)?a:[]);
export const saveReport=(id,title,body)=>post('phccl_save_report',{p_match_id:id,p_title:title,p_body:body});
export const approveReport=(id,yes,seen)=>post('phccl_approve_report',{p_match_id:id,p_approve:!!yes,p_seen:seen});
export const listArchives=()=>api('/rest/v1/phccl_season_archives?select=id,name,created_at&order=created_at.desc&limit=100').then(a=>Array.isArray(a)?a:[]);
export const fetchArchive=id=>api(`/rest/v1/phccl_season_archives?select=id,name,payload,created_at&id=eq.${encodeURIComponent(id)}`).then(a=>Array.isArray(a)?a[0]||null:null);
export const archiveSeason=(name,payload)=>post('phccl_archive_season',{p_name:name,p_payload:payload});
export const deleteArchive=id=>post('phccl_delete_archive',{p_id:id});
export const SCHEDULE_ID='00000000-0000-0000-0000-000000000002';
/* Read-only history for a linked player account; the schedule sentinel is not a match. */
export const listPlayerPublic=()=>api(`/rest/v1/phccl_public_scores?select=id,score_snapshot,updated_at&published=eq.true&id=neq.${SCHEDULE_ID}&order=updated_at.desc&limit=1000`);

/* The database refuses a public row over 300,000 bytes. Every fixture is listed; team logos are sent once per team and only while they fit,
   smallest first, so a league with many logos can never stop its own fixture list from being published. */
const SCHEDULE_MAX=200,SCHEDULE_BYTES=240000;
const bytesOf=x=>new TextEncoder().encode(JSON.stringify(x)).length;
const okRole=v=>['Batter','Bowler','All-rounder','Wicket-keeper'].includes(v)?v:'',okTag=v=>['Captain','Vice-Captain','Wicket-keeper'].includes(v)?v:'';
export function buildScheduleSnapshot(db){
 const nm=id=>db.teams.find(t=>t.id===id)?.name||'';
 const logo=id=>{const v=String(db.teams.find(t=>t.id===id)?.logo||'');return v.length<=120000&&/^data:image\/(?:jpe?g|png|gif|webp|bmp|avif|heif|heic);base64,[a-z0-9+/]+=*$/i.test(v)?v:''};
 const upcoming=[];
 // A — tournament fixtures not yet started
 for(const f of db.fixtures){
  if(f.status!=='scheduled'&&f.status!=='postponed')continue;
  if(f.matchId)continue; // already has a live match
  const tour=db.tournaments.find(t=>t.id===f.tournamentId);
  upcoming.push({kind:'fixture',id:String(f.id||''),matchId:'',home:f.home?nm(f.home):sideLabel(f,'home',db.fixtures),away:f.away?nm(f.away):sideLabel(f,'away',db.fixtures),tournament:[tour?.name||'',f.stage&&f.stage!=='group'?f.label:''].filter(Boolean).join(' · '),venue:f.venue||'',startsAt:f.startsAt||'',postponed:f.status==='postponed'});
 }
 // B — matches with no ball bowled yet (quick matches + unstarted tournament matches)
 const fixMatchIds=new Set(db.fixtures.map(f=>f.matchId).filter(Boolean));
 for(const m of db.matches){
  if(m.innings.some(inn=>inn.events.some(e=>e.type==='ball')))continue; // started
  if(m.status==='no_result'||m.status==='abandoned')continue; // finished without a ball
  const tour=db.tournaments.find(t=>t.id===m.tournamentId);
  upcoming.push({kind:'match',id:String(m.id||''),matchId:String(m.id||''),home:nm(m.teamA),away:nm(m.teamB),tournament:tour?.name||'',venue:m.venue||'',startsAt:m.scheduledAt||'',overs:m.overs,fromFixture:fixMatchIds.has(m.id),postponed:false});
 }
 // Sort: dated first (soonest), undated last
 upcoming.sort((a,b)=>{if(!a.startsAt&&!b.startsAt)return 0;if(!a.startsAt)return 1;if(!b.startsAt)return -1;return new Date(a.startsAt)-new Date(b.startsAt)});
 /* Squads and groups ride along so spectators see every team with its players and a group-wise points table, even before a match is published. */
 /* roles, tags and codes (the one-way public player code, pubid.js) follow the order of players. Only the choices the player form offers are ever sent: anything else a player record holds stays private. */
 const byId=new Map(db.players.map(p=>[p.id,p]));
 const teams=db.teams.slice(0,40).map(t=>{const squad=[...new Map((t.roster||[]).map(id=>byId.get(id)).filter(p=>p?.name).map(p=>[p.name,p])).values()].slice(0,30);
  return{name:t.name,players:squad.map(p=>p.name),roles:squad.map(p=>okRole(p.role)),tags:squad.map(p=>okTag(p.designation)),codes:squad.map(p=>playerPid(p)||'')}});
 /* left = league matches still to play: the public page needs all of them to work out who can still qualify (knockout places without teams are left out). */
 const leftOf=t=>db.fixtures.filter(f=>f.tournamentId===t.id&&(!f.stage||f.stage==='group')&&f.home&&f.away&&['scheduled','postponed','live'].includes(f.status)).slice(0,200).map(f=>[nm(f.home),nm(f.away)]).filter(x=>x[0]&&x[1]);
 const woOf=t=>db.fixtures.filter(f=>f.tournamentId===t.id&&f.walkover&&f.winner&&(!f.stage||f.stage==='group')).slice(0,60).map(f=>[nm(f.winner),nm(f.winner===f.home?f.away:f.home)]).filter(x=>x[0]&&x[1]);
 const ownPoints=p=>!!p&&((p.win??2)!==2||(p.tie??1)!==1||(p.noResult??1)!==1);
 const tournaments=db.tournaments.map(t=>({t,left:leftOf(t),wo:woOf(t)})).filter(({t,left,wo})=>(t.groups||[]).length||left.length||wo.length||ownPoints(t.points)).slice(0,10).map(({t,left,wo})=>({name:t.name,left,wo:wo.length?wo:undefined,points:t.points||undefined,order:t.tieBreakers||undefined,spots:t.knockout?.perGroup||t.knockout?.size||undefined,groups:(t.groups||[]).map(g=>({name:g.name,teams:(g.teamIds||[]).map(nm).filter(Boolean)}))}));
 /* A link to a fixture is shared before the match exists. Once a match is made from it, this says which one, so the old link still opens the score. */
 const moved=Object.fromEntries(db.fixtures.filter(f=>f.id&&f.matchId).slice(-SCHEDULE_MAX).map(f=>[f.id,f.matchId]));
 const snap={type:'schedule',items:upcoming.slice(0,SCHEDULE_MAX),teams,tournaments,moved,updatedAt:new Date().toISOString()};
 let room=SCHEDULE_BYTES-bytesOf(snap);
 for(const [k,l] of db.teams.slice(0,40).map((t,k)=>[k,logo(t.id)]).filter(x=>x[1]).sort((a,b)=>a[1].length-b[1].length)){
  if(l.length>room)break;teams[k].logo=l;room-=l.length+12;
 }
 return snap;
}

let lastSchedule='',lastScheduleAt=0;
/* quiet: called after every ball. The list is sent again only when it changed (or after five minutes), or every viewer would download it again on every ball. */
export async function publishSchedule(db,{quiet=false}={}){
 if(!cloudReady()||!loggedIn())return;
 const uid=await ensureAuthUser();if(!uid||!isScorerRole())return;
 const snap=buildScheduleSnapshot(db),sig=uid+JSON.stringify({...snap,updatedAt:''});
 if(quiet&&sig===lastSchedule&&Date.now()-lastScheduleAt<300000)return;
 const r=await api('/rest/v1/phccl_public_scores?on_conflict=id',{method:'POST',authenticated:true,
  headers:{Prefer:'resolution=merge-duplicates,return=minimal'},
  body:{id:SCHEDULE_ID,owner_id:uid,published:true,score_snapshot:snap,updated_at:snap.updatedAt}});
 lastSchedule=sig;lastScheduleAt=Date.now();return r;
}

/* ---- Private league backup (teams, players, matches — not public) -------- */
/* Is the row gone? The public read above may be answered by the shared cache for a few seconds, and would still show a row that was just deleted.
   A second, made-up id gives this question an address nobody asked before, so the database itself answers. */
const stillPublic=id=>api(`/rest/v1/phccl_public_scores?select=id&published=eq.true&id=in.(${encodeURIComponent(id)},${crypto.randomUUID()})`,{authenticated:true}).then(a=>Array.isArray(a)&&a.length>0);
const hint404=err=>{
 const m=String(err?.message||err||'');
 if(/schema cache|does not exist|Could not find the table|PGRST205|404/i.test(m))
  return Error('League table missing — the database setup has not been completed yet');
 return err instanceof Error?err:Error(m);
};
export async function pullLeague(){
 if(!cloudReady()||!loggedIn())return null;
 const uid=await ensureAuthUser();if(!uid||!isScorerRole())return null;
 try{
  const rows=await api(`/rest/v1/phccl_league_state?select=payload,updated_at&user_id=eq.${encodeURIComponent(uid)}`,{authenticated:true});
  const row=Array.isArray(rows)?rows[0]:null;
  if(!row||!row.payload||typeof row.payload!=='object')return null;
  return {payload:row.payload,updatedAt:row.updated_at||row.payload.updatedAt||''};
 }catch(err){throw hint404(err)}
}
export const LEAGUE_MAX_BYTES=10e6;
/* `seen` is the cloud copy's stamp this device last read or wrote. The save only goes through if the cloud still has that copy; otherwise another
   phone saved in between and the caller must join the two first ({conflict:true}). */
export async function pushLeague(db,{seen=''}={}){
 if(!cloudReady()||!loggedIn())return {skipped:true};
 const uid=await ensureAuthUser();if(!uid||!isScorerRole())return {skipped:true};
 const updated_at=db.updatedAt||new Date().toISOString();
 // Pre-flight size check (the database column is capped; see migration 017).
 // Warn early with a clear message rather than a cryptic constraint violation.
 // The database refuses a row of 12 MB or more, measured in BYTES of jsonb text (about 10 % more than this JSON; Hindi letters are 3 bytes each). Stop at 10 MB so the server never has to say no.
 const bytes=new Blob([JSON.stringify(db)]).size;
 if(bytes>LEAGUE_MAX_BYTES)throw Error(`League data is too large to sync (${(bytes/1e6).toFixed(1)} MB — limit is ~10 MB). Remove some player photos or export a backup and wipe old matches.`);
 const row=`/rest/v1/phccl_league_state?user_id=eq.${encodeURIComponent(uid)}`;
 try{
  if(seen){
   const r=await api(`${row}&updated_at=eq.${encodeURIComponent(seen)}&select=updated_at`,{method:'PATCH',authenticated:true,headers:{Prefer:'return=representation'},body:{payload:db,updated_at}});
   if(Array.isArray(r)&&r.length)return {ok:true,at:r[0].updated_at||updated_at};
   return {conflict:true};
  }
  const cur=await api(`${row}&select=updated_at`,{authenticated:true});
  if(Array.isArray(cur)&&cur.length)return {conflict:true};
  const r=await api('/rest/v1/phccl_league_state?on_conflict=user_id',{method:'POST',authenticated:true,
   headers:{Prefer:'resolution=merge-duplicates,return=representation'},
   body:{user_id:uid,payload:db,updated_at}});
  return {ok:true,at:(Array.isArray(r)&&r[0]?.updated_at)||updated_at};
 }catch(err){throw hint404(err)}
}

export const fetchSchedule=()=>api(`/rest/v1/phccl_public_scores?select=score_snapshot,updated_at&id=eq.${SCHEDULE_ID}&published=eq.true`).then(rows=>{
 const row=Array.isArray(rows)?rows[0]:null;
 if(!row)return null;
 const s=row.score_snapshot||{};
 if(s.type!=='schedule'||!Array.isArray(s.items))return null;
 return{items:s.items,updatedAt:row.updated_at||s.updatedAt};
}).catch(()=>null);

/* Light-weight viewer sync: ask only for ids + timestamps (tiny), then download full snapshots only for rows that changed.
   Keeps data use small even with many viewers on a free plan. prev = Map(id -> row) from the last sync.
   The whole season is listed, page by page; there is no "newest 150" cut-off. onPart(rows) is called while a long first download is still running.
   With quick:true only the newest rows are listed (a cheap poll during a live match); older rows are kept as they were. */
/* The live feed (api/live.js): the newest rows, the full score of the matches being played, and the Admin's setting, in one request.
   null = this site has no such endpoint (direct connection, local development): the caller lists the rows itself. */
let noFeed=false;
export const hasFeed=()=>viaGateway()&&!noFeed;
/* The feed can live on a free Cloudflare address (feed-worker.js), so that watching does not use up this site's hosting limit. If that address does not
   answer, or its daily limit is used up, this site's own /api/live takes over for five minutes and the pages ask less often (feedBackup). */
let feedDown=0;
const outside=()=>{const f=getCloud().feed;return f&&Date.now()>feedDown?f:''};
export const feedBackup=()=>!!getCloud().feed&&!outside();
async function fromOutside(path,opts,{must=false}={}){
 const f=outside();if(!f)return null;
 try{const r=await fetch(f+path,{...opts,signal:AbortSignal.timeout?.(6000)});if(r.ok)return await r.json()}catch{}
 if(must&&globalThis.navigator?.onLine!==false)feedDown=Date.now()+300000;return null;
}
async function liveFeed(){
 if(!hasFeed())return null;
 let f=await fromOutside('/live',{},{must:true});
 if(!Array.isArray(f?.rows)){
  const res=await fetch('/api/live');f=await res.json().catch(()=>null);
  if(res.status===404||res.ok&&!Array.isArray(f?.rows)){noFeed=true;return null}
  if(!res.ok)throw Object.assign(Error(f?.message||`Server HTTP ${res.status}`),{status:res.status})}
 return{mode:cleanMode(f.mode),rows:f.rows,live:Array.isArray(f.live)?f.live:[]};
}
const older=(a,b)=>Date.parse(a.updated_at)<Date.parse(b.updated_at);
const PAGE=500,CHUNK=40,QUICK=40;
export async function syncPublic(prev=new Map(),{quick=false,onPart=null,onMode=null,heeds=null}={}){
 const list=(limit,offset)=>api(`/rest/v1/phccl_public_scores?select=id,updated_at&published=eq.true&order=updated_at.desc,id.asc&limit=${limit}${offset?`&offset=${offset}`:''}`);
 let idx=[];const fm=new Map();
 if(quick&&prev.size){
  const f=await liveFeed();
  if(f){onMode?.(f.mode);if(heeds?.(f.mode))return [...prev.values()];for(const r of f.live)fm.set(r.id,r)}      // paused: keep what is on screen
  idx=f?f.rows:await list(QUICK,0);if(!Array.isArray(idx))throw Error('Unexpected response');
  if(idx.length===QUICK){const have=new Set(idx.map(r=>r.id)),oldest=idx.at(-1).updated_at;for(const r of prev.values())if(!have.has(r.id)&&r.updated_at<=oldest)idx.push({id:r.id,updated_at:r.updated_at})}
 }else for(let off=0;off<20000;off+=PAGE){
  const p=await list(PAGE,off);if(!Array.isArray(p))throw Error('Unexpected response');
  idx.push(...p);if(p.length<PAGE)break;
 }
 {const seen=new Set();idx=idx.filter(r=>!seen.has(r.id)&&seen.add(r.id))}      // a row can move between pages while we read
 /* shared copies can differ in age by a few seconds: a score on screen is never replaced by an older one */
 idx=idx.map(r=>{const o=prev.get(r.id);return o&&older(r,o)?{id:o.id,updated_at:o.updated_at}:r});
 const need=idx.filter(r=>{const o=prev.get(r.id);return (!o||o.updated_at!==r.updated_at)&&fm.get(r.id)?.updated_at!==r.updated_at}).map(r=>r.id);
 for(const [id,r] of fm)if(prev.has(id)&&older(r,prev.get(id)))fm.delete(id);
 const out=()=>idx.map(r=>fm.get(r.id)||prev.get(r.id)).filter(Boolean);
 for(let i=0;i<need.length;i+=CHUNK){
  const ids=need.slice(i,i+CHUNK).sort();
  for(const r of await api(`/rest/v1/phccl_public_scores?select=id,score_snapshot,updated_at&published=eq.true&id=in.(${ids.join(',')})`)||[])if(!prev.has(r.id)||!older(r,prev.get(r.id)))fm.set(r.id,r);
  if(onPart&&i+CHUNK<need.length)onPart(out());
 }
 return out();
}
export const scheduleOf=rows=>{const row=(rows||[]).find(r=>r.id===SCHEDULE_ID);if(!row)return null;const s=row.score_snapshot||{};if(s.type!=='schedule'||!Array.isArray(s.items))return null;const sn=(v,n=60)=>String(v==null?'':v).slice(0,n),arr=v=>Array.isArray(v)?v:[];
 const okLogo=v=>typeof v==='string'&&v.length<=120000&&/^data:image\/(?:jpe?g|png|gif|webp|bmp|avif|heif|heic);base64,[a-z0-9+/]+=*$/i.test(v)?v:'';
 const logos=new Map(arr(s.teams).slice(0,60).map(t=>[sn(t?.name),okLogo(t?.logo)]));
 return{items:s.items.map(i=>i&&typeof i==='object'?{...i,homeLogo:i.homeLogo||logos.get(i.home)||'',awayLogo:i.awayLogo||logos.get(i.away)||''}:i),updatedAt:row.updated_at||s.updatedAt,
  moved:Object.fromEntries(Object.entries(s.moved&&typeof s.moved==='object'?s.moved:{}).slice(0,400).map(([k,v])=>[k,sn(v,40)])),
  teams:arr(s.teams).slice(0,60).map(t=>({name:sn(t?.name),logo:logos.get(sn(t?.name))||'',players:arr(t?.players).slice(0,40).map(p=>sn(p)),roles:arr(t?.roles).slice(0,40).map(okRole),tags:arr(t?.tags).slice(0,40).map(okTag),codes:arr(t?.codes).slice(0,40).map(c=>cleanPid(c)||'')})).filter(t=>t.name),
  tournaments:arr(s.tournaments).slice(0,20).map(t=>({name:sn(t?.name,120),groups:arr(t?.groups).slice(0,12).map(g=>({name:sn(g?.name,40),teams:arr(g?.teams).slice(0,40).map(x=>sn(x))})),left:arr(t?.left).slice(0,200).filter(Array.isArray).map(x=>[sn(x[0]),sn(x[1])]),wo:arr(t?.wo).slice(0,60).filter(Array.isArray).map(x=>[sn(x[0]),sn(x[1])]),spots:Math.min(16,Math.max(0,Math.floor(+t?.spots||0))),points:t?.points&&typeof t.points==='object'?Object.fromEntries(['win','tie','noResult'].filter(k=>Number.isFinite(+t.points[k])).map(k=>[k,+t.points[k]])):{},order:arr(t?.order).filter(k=>['wins','nrr','h2h','lessLosses','runsFor','runsAgainst'].includes(k))})).filter(t=>t.name)}};

/* ═══════════════ TEAMS (server side) ═══════════════ */
/* Server-side teams (visible to every admin / assigned scorer) */
export const listTeams=()=>api('/rest/v1/rpc/phccl_list_teams',{method:'POST',authenticated:true,body:{}});
/* Every signed-in account (Player included) — all teams + squad names, read-only (migration 015). */
export const leagueDirectory=()=>api('/rest/v1/rpc/phccl_league_directory',{method:'POST',authenticated:true,body:{}});
/* Admin: copy teams that only live in the private league backup into the shared table so players can see them (migration 015). */
export const syncTeams=teams=>api('/rest/v1/rpc/phccl_sync_teams',{method:'POST',authenticated:true,body:{p_teams:teams}});
/* Admin: remove a team from the shared league (migration 018). Returns only after the server list no longer has it. */
export async function deleteTeamRecord(teamId){
 await api('/rest/v1/rpc/phccl_delete_team',{method:'POST',authenticated:true,body:{p_team_id:teamId}});
 const left=await listTeams();if((left||[]).some(t=>t.id===teamId))throw Error('The server still lists this team');
 return {ok:true};
}
export const createTeamRecord=(teamId,name,players)=>api('/rest/v1/rpc/phccl_create_team',{method:'POST',authenticated:true,body:{p_team_id:teamId,p_name:name,p_players:players}});
export const updateTeamRecord=(teamId,name,players)=>api('/rest/v1/rpc/phccl_update_team',{method:'POST',authenticated:true,body:{p_team_id:teamId,p_name:name,p_players:players}});
/* Admin: make an account Team Admin of one team (it can already be Scorer elsewhere — rights are per team) */
export const assignTeamAdmin=(email,teamId)=>
 api('/rest/v1/rpc/phccl_assign_team_admin',{method:'POST',authenticated:true,
  body:{p_email:toEmail(email),p_team_id:teamId}});

/* Admin: assign / unassign scorer to a client team id */
export const assignScorerTeam=(email,teamId)=>
 api('/rest/v1/rpc/phccl_assign_scorer_team',{method:'POST',authenticated:true,
  body:{p_email:toEmail(email),p_team_id:teamId}});
export const unassignScorerTeam=(email,teamId)=>
 api('/rest/v1/rpc/phccl_unassign_scorer_team',{method:'POST',authenticated:true,
  body:{p_email:toEmail(email),p_team_id:teamId}});

/* Scorer: read own assigned team ids */
export const myTeams=()=>
 api('/rest/v1/rpc/phccl_my_teams',{method:'POST',authenticated:true,body:{}});

/* ═══════════════ ROLE SYSTEM v2 (rev 10) ═══════════════════════════════════ */

export const isSuperAdmin=()=>hasRole('super_admin');
export const isTeamAdmin=()=>hasRole('super_admin','admin','team_admin');
export const isScorerRole=()=>hasRole('super_admin','admin','team_admin','scorer');
export const isPlayerRole=()=>hasRole('super_admin','admin','team_admin','scorer','player');

/* Grant any role (super_admin can grant admin; admin can grant scorer/team_admin/player) */
export const grantRole=(email,role)=>
 api('/rest/v1/rpc/phccl_grant_role',{method:'POST',authenticated:true,body:{p_email:toEmail(email),p_role:role}});

/* Link a player account to their engine player name + team */
export const linkPlayer=(email,playerName,teamId,teamName)=>
 api('/rest/v1/rpc/phccl_link_player',{method:'POST',authenticated:true,
  body:{p_email:toEmail(email),p_player_name:playerName,p_team_id:teamId,p_team_name:teamName}});

/* Player reads own linked profile */
export const unlinkPlayer=email=>api('/rest/v1/rpc/phccl_unlink_player',{method:'POST',authenticated:true,body:{p_email:toEmail(email)}});
export const myProfile=()=>
 api('/rest/v1/rpc/phccl_my_profile',{method:'POST',authenticated:true,body:{}});

/* Super admin: list all users */
export const listAllUsers=()=>
 api('/rest/v1/rpc/phccl_list_all_users',{method:'POST',authenticated:true,body:{}});

/* ═══════════════ SUPER ADMIN PORTAL (rev 11) — passwords + user management ═══════════════
   Everything here is enforced by supabase/migrations/005_superadmin_users.sql (super admin only);
   these wrappers just call it. Passwords are sent over HTTPS to Supabase and hashed there. */
/* true (default since rev 2.6) = EVERY signed-in account can change its own password from "My account" or the account menu.
   Set false to go back to "only a Super Admin changes passwords" (kill-switch; the UI then hides the self-service forms). */
export const ALLOW_SELF_PASSWORD=true;
const pwOk=p=>{p=String(p||'');const why=passwordIssue(p);if(why)throw Error(why.startsWith('Use at least')?'Password must be at least 8 characters':why.startsWith('Use at most')?'Password must be at most 72 bytes':why);return p};

/* Change MY OWN password: re-checks the current one first, then updates it through Supabase Auth. */
export async function changeMyPassword(current,next,{recovery=false}={}){
 if(!S_.token)throw Error('Sign in first');
 if(!(ALLOW_SELF_PASSWORD||isSuperAdmin()))throw Error('Password changes are turned off — ask your Super Admin to reset yours');
 pwOk(next);
 const email=S_.user;
 if(!recovery){ // normal change: the current password is re-checked first (a stolen, unlocked phone cannot silently lock the owner out)
  if(next===current)throw Error('The new password must be different from the current one');
  let r;try{r=await raw('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password:String(current||'')}})}catch{throw Error('Current password is wrong')}
  adopt(r,email,S_.remember);
 }
 // the flag clears the "temporary password" nudge; it is a convenience marker, not a security control (the user can edit their own metadata)
 await api('/auth/v1/user',{method:'PUT',authenticated:true,body:{password:next,data:{must_change_password:false}}});
 S_.mustChange=false;persistSession();
}
/* Forgot password. Real mailboxes get a one-time code (needs {{ .Token }} in Supabase → Auth → Email templates → Reset Password).
   Username accounts (…@phccl.example) have no mailbox, so they are told to ask a Super Admin instead of silently waiting for mail. */
export async function requestPasswordReset(who){
 const v=String(who||'').trim(),chk=canEmailReset(v,userDomain());
 if(!chk.ok)throw Error(chk.reason==='username'?NO_MAILBOX_MSG:chk.reason);
 await raw('/auth/v1/recover',{method:'POST',body:{email:chk.email}});
 return chk.email;
}
/* Exchange the e-mailed recovery code for a short session; the caller must then ask for a new password (changeMyPassword(..,{recovery:true})). */
export async function verifyRecovery(email,token,remember=false){
 const e=String(email||'').trim().toLowerCase();
 const u=adopt(await raw('/auth/v1/verify',{method:'POST',body:{type:'recovery',email:e,token:String(token||'').trim()}}),e,remember);
 await loadRole();return u;
}
/* Super admin: set/reset anybody's password (signs that user out everywhere). */
export const adminSetPassword=async(who,password)=>api('/rest/v1/rpc/phccl_admin_set_password',{method:'POST',authenticated:true,body:{p_email:toEmail(who),p_password:pwOk(password)}});
/* Super admin: create an account (e-mail confirmed) with a temporary password and one or more roles. */
export const adminCreateUser=async(who,password,roles=['player'])=>api('/rest/v1/rpc/phccl_admin_create_user',{method:'POST',authenticated:true,body:{p_email:toEmail(who),p_password:pwOk(password),p_roles:roles}});
/* Super admin: delete an account (never yourself, never the last super admin). */
export const adminDeleteUser=who=>api('/rest/v1/rpc/phccl_admin_delete_user',{method:'POST',authenticated:true,body:{p_email:toEmail(who)}});
/* Remove ONE role (admins may remove scorer/team_admin/player; only super admins may remove admin/super_admin). */
export const revokeRole=(who,role)=>api('/rest/v1/rpc/phccl_revoke_role',{method:'POST',authenticated:true,body:{p_email:toEmail(who),p_role:role}});

/* ═══════════════ MATCH ASSIGNMENT + SETTINGS + HEALTH (migration 010) ═══════════════
   One match → ONE assigned scorer → ONE device. Every rule is enforced by the database; these are thin wrappers. */
const rpc=(fn,body={})=>api('/rest/v1/rpc/'+fn,{method:'POST',authenticated:true,body});
/* Register a match and name its scorer (default: yourself). Admin / Team Admin of a playing team may name anyone. */
export const registerMatch=(matchId,scorerEmail,setup,{title='',teamA='',teamB='',overs=null}={})=>rpc('phccl_register_match',{p_match_id:matchId,p_scorer_email:toEmail(scorerEmail),p_setup:setup||{},p_title:title,p_team_a:teamA,p_team_b:teamB,p_overs:overs});
export const reassignMatch=(matchId,scorerEmail,reason)=>rpc('phccl_reassign_match',{p_match_id:matchId,p_scorer_email:toEmail(scorerEmail),p_reason:reason});
export const cancelMatch=(matchId,reason)=>rpc('phccl_cancel_match',{p_match_id:matchId,p_reason:reason});
export const reopenMatch=(matchId,reason)=>rpc('phccl_reopen_match',{p_match_id:matchId,p_reason:reason});
export const myAssignedMatches=()=>rpc('phccl_my_assigned_matches');
export const listMatchAssignments=(status='open',limit=100)=>rpc('phccl_list_match_assignments',{p_status:status,p_limit:limit});
export const claimScoring=(matchId,takeover=false)=>rpc('phccl_claim_scoring',{p_match_id:matchId,p_session:deviceId(),p_takeover:!!takeover});
export const releaseScoring=matchId=>rpc('phccl_release_scoring',{p_match_id:matchId,p_session:deviceId()});
export const getSettings=()=>rpc('phccl_get_settings');
export const setSetting=(key,value)=>rpc('phccl_set_setting',{p_key:key,p_value:value});
export const systemHealth=()=>rpc('phccl_system_health');
export const listAdminLog=(limit=60,action='')=>rpc('phccl_list_admin_log',{p_limit:limit,p_action:action||null});

/* ═══════════════ QWICK MATCH 2.0 (migration 011) ═══════════════
   Smart Toss, open-scorer queue, invites, per-match rules, backup scorer, event log. Thin wrappers: the database decides. */
const pub=(fn,body={})=>api('/rest/v1/rpc/'+fn,{method:'POST',body});          // anon: only the two public toss-link functions
/* Live audience (migration 013) — anonymous: a heartbeat that also returns the counts, and a read-only snapshot for staff. */
/* sent as plain text: a JSON type would make the browser ask permission first, which is a second request */
export const presencePing=async(sid,page)=>await fromOutside('/ping',{method:'POST',body:JSON.stringify({sid,page})})||pub('phccl_presence_ping',{p_session:sid,p_page:page});
export const onlineStats=()=>pub('phccl_online_stats');
export const registerMatchV2=(matchId,scorerEmail,setup,o={})=>rpc('phccl_register_match',{p_match_id:matchId,p_scorer_email:scorerEmail?toEmail(scorerEmail):'',p_setup:setup||{},p_title:o.title||'',p_team_a:o.teamA||'',p_team_b:o.teamB||'',p_overs:o.overs??null,p_scheduled_at:o.scheduledAt||null,p_tournament_id:o.tournamentId||'',p_tournament_name:o.tournamentName||'',p_open:!!o.open});
export const repairMatchSetup=(matchId,setup)=>rpc('phccl_repair_match_setup',{p_match_id:matchId,p_setup:setup});
export const listOpenMatches=(limit=60)=>rpc('phccl_list_open_matches',{p_limit:limit});
export const claimMatch=matchId=>rpc('phccl_claim_match',{p_match_id:matchId});
export const listClaimRequests=()=>rpc('phccl_list_claim_requests');
export const approveClaim=(matchId,approve,reason='')=>rpc('phccl_approve_claim',{p_match_id:matchId,p_approve:!!approve,p_reason:reason});
export const releaseMatch=(matchId,reason='')=>rpc('phccl_release_match',{p_match_id:matchId,p_reason:reason});
export const myTrust=()=>rpc('phccl_my_trust');
export const createInvite=(matchId,slot='primary',hours=48)=>rpc('phccl_create_invite',{p_match_id:matchId,p_slot:slot,p_hours:hours});
export const acceptInvite=token=>rpc('phccl_accept_invite',{p_token:token});
export const teamNominees=teamIds=>rpc('phccl_team_nominees_get',{p_team_ids:teamIds});
/* toss */
export const setTossRules=(matchId,o={})=>rpc('phccl_set_toss_rules',{p_match_id:matchId,p_open_min:o.openMin??null,p_grace_min:o.graceMin??null,p_caller:o.caller??null,p_policy:o.policy??null,p_elect_min:o.electMin??null,p_in_person:o.inPerson??null});
export const getToss=matchId=>rpc('phccl_match_toss_get',{p_match_id:matchId});
export const recordToss=(matchId,winnerSide,elected)=>rpc('phccl_record_toss',{p_match_id:matchId,p_winner_side:winnerSide,p_elected:elected});
export const doToss=(matchId,side,call)=>rpc('phccl_do_toss',{p_match_id:matchId,p_side:side,p_call:call});
export const tossChoose=(matchId,side,elect)=>rpc('phccl_toss_choose',{p_match_id:matchId,p_side:side,p_elect:elect});
export const voidToss=(matchId,redo,reason)=>rpc('phccl_void_toss',{p_match_id:matchId,p_redo:!!redo,p_reason:reason});
export const tossLink=(matchId,side)=>rpc('phccl_toss_link',{p_match_id:matchId,p_side:side});
export const tossStatusByToken=token=>pub('phccl_toss_status_by_token',{p_token:token});
export const tossByToken=(token,action,value=null)=>pub('phccl_toss_by_token',{p_token:token,p_action:action,p_value:value});
/* rules, permissions, backup scorer, event log */
export const setMatchConfig=(matchId,rules=null,permissions=null)=>rpc('phccl_set_match_config',{p_match_id:matchId,p_rules:rules,p_permissions:permissions});
export const setBackupScorer=(matchId,email)=>rpc('phccl_set_backup_scorer',{p_match_id:matchId,p_email:email?toEmail(email):''});
export const requestControl=matchId=>rpc('phccl_request_control',{p_match_id:matchId});
export const handControl=matchId=>rpc('phccl_hand_control',{p_match_id:matchId,p_session:deviceId()});
export const backupTakeover=matchId=>rpc('phccl_backup_takeover',{p_match_id:matchId,p_session:deviceId()});
export const pushEvents=(matchId,ops)=>rpc('phccl_push_events',{p_match_id:matchId,p_ops:ops,p_session:deviceId()});
export const pullEvents=(matchId,since=0)=>rpc('phccl_pull_events',{p_match_id:matchId,p_since:since});
export const resolveDueTosses=()=>rpc('phccl_resolve_due_tosses');

/* Older cloud copies of the league (migration 017): list them and roll one back. Needs a scoring role. */
export const listLeagueHistory=()=>api('/rest/v1/rpc/phccl_league_history_list',{method:'POST',authenticated:true,body:{}});
export const restoreLeagueHistory=id=>api('/rest/v1/rpc/phccl_league_history_restore',{method:'POST',authenticated:true,body:{p_id:id}});
