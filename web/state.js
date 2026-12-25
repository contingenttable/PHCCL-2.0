import {blank} from './engine.js';
import {track,takeDeletions} from './league-merge.js';
import {idbAvailable,idbGet,idbSet,idbDel} from './idb.js';
export const KEY='phccl2-data';
export const S={db:blank(),selected:'',ui:{matchTab:'summary',teamTab:'overview',playerTab:'overview',statsTab:'leaders',statsT:'',matchFilter:'all',playerQ:'',playerTeam:'all',playerSort:'name',playerRole:'all',playerView:(()=>{try{return localStorage.getItem('phccl-pview')==='list'?'list':'grid'}catch{return'grid'}})()},
 pub:{rows:null,err:'',at:0,src:'cloud',tab:'bat',schedule:null,viewerTab:'live'}, // viewer arena data (published snapshots + schedule)
 sync:{state:'off',at:0,err:''},                   // scorer broadcast: off | live | syncing | error
 league:{state:'off',at:0,err:''},                 // private Supabase backup of the full league
 myTeamIds:[],myAdminTeamIds:null,myTeamRows:[],profile:null,playerPortal:null,dirErr:'',dirState:''}; // account identity + published player stats

/* Strip removed fields from every player so old backups import cleanly.
   Expand this list whenever a field is deprecated. */
export function migrateDb(db){
 if(Array.isArray(db?.players))db.players.forEach(p=>{delete p.jersey});
 return db;
}
/* What was open before a refresh: the match being scored and the open tabs. sessionStorage first, so two tabs can score two matches. */
const PICK='phccl-selected',UI='phccl-ui';
const read=k=>{try{return sessionStorage.getItem(k)??localStorage.getItem(k)}catch{return null}};
const wanted=read(PICK);
const pick=()=>wanted&&matchById(wanted)?wanted:S.db.matches.at(-1)?.id||'';
export function rememberPlace(){
 try{if(S.selected){sessionStorage.setItem(PICK,S.selected);localStorage.setItem(PICK,S.selected)}const{playerQ,...ui}=S.ui;sessionStorage.setItem(UI,JSON.stringify(ui))}catch{}
}
export function load(){
 try{const u=JSON.parse(sessionStorage.getItem(UI)||'null');if(u&&typeof u==='object')Object.assign(S.ui,u)}catch{}
 let raw=null;
 try{raw=onDisk=localStorage.getItem(KEY);S.db=migrateDb(JSON.parse(raw||'null')||blank())}
 catch{
  /* Corrupt JSON must NOT be silently replaced by an empty league (the next save would destroy it). Keep the raw text aside and tell the user. */
  S.db=blank();
  if(raw){try{localStorage.setItem(KEY+'-corrupt-'+Date.now(),raw)}catch{}S.loadError='Saved league data on this device could not be read. A copy was kept aside - restore a backup file if the league looks empty.'}
 }
 S.db.audit??=[];S.db.releases??=[];S.db.fixtures??=[];S.db.tournaments??=[];S.db.updatedAt??='' ;S.selected=pick();track(S.db,tracker)}
/* Overflow store: when localStorage is full the league is saved to IndexedDB instead. On start-up the newer of the two copies wins. */
export async function hydrateOverflow(){
 const raw=await idbGet(KEY);if(!raw)return false;
 let db;try{db=migrateDb(JSON.parse(raw))}catch{return false}
 if(!db||typeof db!=='object'||!Array.isArray(db.matches))return false;
 if(String(db.updatedAt||'')<=String(S.db.updatedAt||''))return false;
 db.audit??=[];db.releases??=[];db.fixtures??=[];db.tournaments??=[];db.updatedAt??='';
 S.db=db;track(db,tracker);S.selected=pick();S.storage='idb';return true}
export const hooks={persist:[],fallback:null}; // listeners run after every successful save (used for live broadcasting)
export const leagueEmpty=db=>!(db?.teams?.length||db?.matches?.length||db?.players?.length||db?.tournaments?.length);
const tracker={};
/* The saved text as this tab last read or wrote it. Anything else on the disk was saved by another tab. */
let onDisk=null;
export const diskIsOurs=()=>{try{return localStorage.getItem(KEY)===onDisk}catch{return true}};
/* Another tab saved: take over the matches it deleted, or this tab would bring them back with its next save. */
export function followOtherTab(){
 if(diskIsOurs())return false;
 try{const raw=localStorage.getItem(KEY);if(!takeDeletions(S.db,JSON.parse(raw||'null')))return false}catch{return false}
 if(S.selected&&!matchById(S.selected))S.selected=S.db.matches.at(-1)?.id||'';
 return true;
}
export function persist({touch=true}={}){
 let json;
 try{
  followOtherTab();track(S.db,tracker);
  if(touch)S.db.updatedAt=new Date().toISOString();
  json=JSON.stringify(S.db);
  try{
   localStorage.setItem(KEY,json);onDisk=json;
   if(S.storage==='idb'){S.storage='ls';idbDel(KEY)}        // it fits again (data shrank / space freed) - drop the overflow copy
  }catch(err){
   if(!idbAvailable())return false;                          // nowhere else to save: caller shows "Storage full"
   if(S.storage!=='idb'){S.storage='idb';try{hooks.fallback?.()}catch{}}
   idbSet(KEY,json).then(ok=>{if(!ok){S.storage='fail';try{hooks.fallback?.('fail')}catch{}}});
  }
  hooks.persist.forEach(f=>{try{f()}catch{}});
  return true;
 }catch{return false}}
export const name=id=>S.db.players.find(x=>x.id===id)?.name||S.db.teams.find(x=>x.id===id)?.name||'—';
export const teamById=id=>S.db.teams.find(t=>t.id===id);
/* A Super Over lives inside its parent match (m.so) but can be opened by its own id for scoring. */
export const matchById=id=>S.db.matches.find(m=>m.id===id)||S.db.matches.find(m=>m.so?.id===id)?.so;
export const current=()=>{const m=matchById(S.selected);return m?{m,inn:m.innings.at(-1),idx:m.innings.length-1}:null};
