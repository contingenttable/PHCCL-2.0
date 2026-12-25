/* league-merge.js: join two copies of the same league (this device and the cloud, or two devices of one account) without losing a ball.
   Pure: no network, no DOM.

   Before this, the newer copy simply replaced the older one, so a match scored offline on one phone vanished when another phone had saved later.
     - lists are joined by id; a deleted record stays deleted (db.deleted keeps a small tombstone per id)
     - a match that left this device can come back when it changes later (given up, then claimed again); one a person DELETED is also listed in
       db.deleted.removed and never comes back, even if another phone scored in it afterwards. Restoring a backup still brings it back (new epoch)
     - the same record on both sides: the newer league copy wins, except matches, which carry their own change stamp (m.mt)
     - a match whose balls differ on both sides is reported in `conflicts`; the copy with the later stamp is used, the caller keeps the other in a backup
     - a deliberate replacement (erase, restore a backup) starts a new `epoch`: the higher epoch wins whole, nothing is joined back in */
import {normalized} from './engine.js';

export const LISTS=['players','teams','tournaments','fixtures','matches','releases','audit'];
const TOMB_KEEP=400,TRACKED=['players','teams','tournaments','fixtures','matches'];
const ts=v=>Date.parse(v)||0;
const uidsOf=m=>[...(m?.innings||[]),...(m?.so?.innings||[])].flatMap(i=>(i.events||[]).map(e=>e.id).filter(Boolean));
const sigOf=m=>{const ids=uidsOf(m);return [ids.length,ids.at(-1)||'',m.status,m.result||'',(m.innings||[]).length,m.scheduledAt||'',m.so?.status||'',m.deletePending||'',m.editedAt||''].join('|')};

/* Called before every save. Stamps each match that changed since the last save (m.mt) and writes a tombstone for every record that is gone,
   whichever screen removed it. `st` is kept by the caller for the life of the page; a replaced league (restore, join) starts it afresh. */
export function track(db,st,now=new Date().toISOString()){
 const fresh=st.db!==db;if(fresh){st.db=db;st.sig=new Map();st.ids={}}
 for(const m of db.matches||[]){const s=sigOf(m),old=st.sig.get(m.id);if(old!==undefined?old!==s:!fresh)m.mt=now;st.sig.set(m.id,s)}
 for(const l of TRACKED){
  const ids=new Set((db[l]||[]).map(x=>x.id).filter(Boolean));
  if(!fresh)for(const id of st.ids[l]||[])if(!ids.has(id)){tombstone(db,l,id,now);if(l==='matches')st.sig.delete(id)}
  st.ids[l]=ids;
 }
}
/* Remember a deletion so that another copy of the league cannot bring the record back. */
export function tombstone(db,list,id,at=new Date().toISOString()){
 if(!id)return db;const d=db.deleted??={};(d[list]??={})[id]=at;
 const e=Object.entries(d[list]);if(e.length>TOMB_KEEP)d[list]=Object.fromEntries(e.sort((a,b)=>ts(b[1])-ts(a[1])).slice(0,TOMB_KEEP));
 return db;
}
/* A person deleted this match: final, on every device. */
export const removeForGood=(db,id,at)=>tombstone(db,'removed',id,at);
/* Matches of `db` that its own list of deletions says are gone are taken out, and their fixtures are free again. */
function dropDeleted(db){
 const gone=m=>isDeleted(db,'removed',m.id)||isDeleted(db,'matches',m.id)&&ts(m.mt)<=ts(db.deleted.matches[m.id]);
 const out=new Set(db.matches.filter(gone).map(m=>m.id));if(!out.size)return false;
 db.matches=db.matches.filter(m=>!out.has(m.id));
 for(const f of db.fixtures||[])if(out.has(f.matchId)){f.matchId=null;f.status='scheduled';delete f.winner}
 return true;
}
/* Two tabs share one saved copy. Before this tab writes over what another tab saved, it takes over the deletions made there, and
   whether a match is waiting to be deleted. Changes `db` in place, because a match may be open on screen. → true when something changed. */
export function takeDeletions(db,saved){
 if(!saved||(+saved.epoch||0)!==(+db.epoch||0))return false;
 for(const l of['matches','removed'])for(const [id,at] of Object.entries(saved.deleted?.[l]||{}))if(ts(at)>ts(db.deleted?.[l]?.[id]))tombstone(db,l,id,at);
 let changed=dropDeleted(db);
 for(const s of saved.matches||[]){
  const m=db.matches.find(x=>x.id===s.id);
  if(!m||!s.deletePending===!m.deletePending||ts(s.mt)<=ts(m.mt)||String(uidsOf(s))!==String(uidsOf(m)))continue;
  if(s.deletePending)m.deletePending=s.deletePending;else delete m.deletePending;m.mt=s.mt;changed=true;
 }
 return changed;
}
export const isDeleted=(db,list,id)=>!!db?.deleted?.[list]?.[id];

/* The same team or player may have been created on both devices under different ids. Point the other copy at our ids first. */
function alignIds(base,other){
 const map=new Map();
 for(const t of other.teams||[]){
  if((base.teams||[]).some(x=>x.id===t.id))continue;
  const same=(base.teams||[]).find(x=>(t.cloudId&&x.cloudId===t.cloudId)||normalized(x.name)===normalized(t.name));
  if(same&&!(other.teams||[]).some(x=>x.id===same.id))map.set(t.id,same.id);
 }
 const nameIn=(db,id)=>(db.players||[]).find(p=>p.id===id);
 for(const t of other.teams||[]){
  const mine=(base.teams||[]).find(x=>x.id===(map.get(t.id)||t.id));if(!mine)continue;
  for(const pid of t.roster||[]){
   if((base.players||[]).some(p=>p.id===pid)||map.has(pid))continue;
   const p=nameIn(other,pid);if(!p)continue;
   const twin=(mine.roster||[]).map(id=>nameIn(base,id)).find(q=>q&&((p.cid&&q.cid===p.cid)||normalized(q.name)===normalized(p.name)));
   if(twin&&!(other.players||[]).some(q=>q.id===twin.id)&&![...map.values()].includes(twin.id))map.set(pid,twin.id);
  }
 }
 if(!map.size)return other;
 let json=JSON.stringify(other);for(const [from,to] of map)json=json.split(JSON.stringify(from)).join(JSON.stringify(to));
 return JSON.parse(json);
}

function pickMatch(a,b,aNewer){
 const A=new Set(uidsOf(a)),B=new Set(uidsOf(b)),onlyA=[...A].filter(x=>!B.has(x)).length,onlyB=[...B].filter(x=>!A.has(x)).length;
 const sa=ts(a.mt),sb=ts(b.mt),conflict=onlyA>0&&onlyB>0;
 let useA;
 if(sa!==sb&&(sa&&sb||conflict))useA=sa>sb;                 // both sides know when they last changed the match
 else if(onlyA!==onlyB)useA=onlyA>onlyB;                     // no stamps: keep the copy with more balls
 else if(sa!==sb)useA=sa>sb;                                 // same balls: the copy that was changed (postponed, waiting to be deleted …)
 else useA=aNewer;
 return{use:useA?a:b,other:useA?b:a,conflict,onlyA,onlyB};
}

/* → {db, changed, added, conflicts}. `changed`: the result differs from `local`. `ahead`: it differs from `remote`, so it must be pushed. */
export function mergeLeague(local,remote){
 const le=+local?.epoch||0,re=+remote?.epoch||0;
 if(le!==re){const win=le>re?local:remote;return{db:win,changed:win!==local,ahead:win!==remote,added:0,conflicts:[]}}
 const localNewer=ts(local.updatedAt)>=ts(remote.updatedAt);
 remote=alignIds(local,remote);
 const out={...(localNewer?remote:local),...(localNewer?local:remote)},conflicts=[];let added=0;
 out.deleted={};
 for(const k of new Set([...Object.keys(local.deleted||{}),...Object.keys(remote.deleted||{})])){
  out.deleted[k]={...remote.deleted?.[k]};for(const [id,at] of Object.entries(local.deleted?.[k]||{}))if(ts(at)>=ts(out.deleted[k][id]))out.deleted[k][id]=at}
 for(const list of LISTS){
  const L=local[list]||[],R=remote[list]||[],key=x=>x?.id??JSON.stringify(x),lm=new Map(L.map(x=>[key(x),x])),rm=new Map(R.map(x=>[key(x),x]));
  const first=localNewer?L:R,second=localNewer?R:L,seen=new Set(),res=[];
  for(const x of [...first,...second]){
   const id=key(x);if(seen.has(id))continue;seen.add(id);
   const a=lm.get(id),b=rm.get(id),gone=out.deleted[list]?.[id];
   if(list==='matches'&&out.deleted.removed?.[id])continue;
   if(gone){if(Math.max(ts(a?.mt),ts(b?.mt))<=ts(gone))continue;delete out.deleted[list][id]}      // opened again after it was removed
   if(a&&b){
    if(list==='matches'){const p=pickMatch(a,b,localNewer);res.push(p.use);if(p.conflict)conflicts.push({id,here:uidsOf(a).length,there:uidsOf(b).length,used:p.use===a?'here':'there',other:p.other})}
    else res.push(localNewer?a:b);
   }else{if(!a)added++;res.push(x)}
  }
  out[list]=res;
 }
 if(!Object.keys(out.deleted).length)delete out.deleted;
 /* squads and tournaments must not point at records that no longer exist */
 const has=l=>new Set((out[l]||[]).map(x=>x.id)),P=has('players'),T=has('teams'),M=has('matches');
 out.teams=out.teams.map(t=>(t.roster||[]).every(id=>P.has(id))?t:{...t,roster:t.roster.filter(id=>P.has(id))});
 out.fixtures=out.fixtures.map(f=>f.matchId&&!M.has(f.matchId)?{...f,matchId:null,status:f.status==='played'||f.status==='live'?'scheduled':f.status}:f);
 out.tournaments=out.tournaments.map(t=>(t.teamIds||[]).every(id=>T.has(id))?t:{...t,teamIds:t.teamIds.filter(id=>T.has(id))});
 const strip=d=>stable({...d,updatedAt:''}),so=strip(out);
 const changed=so!==strip(local),ahead=so!==strip(remote);
 out.updatedAt=changed&&ahead?new Date(Math.max(Date.now(),ts(local.updatedAt),ts(remote.updatedAt))+1).toISOString():(localNewer?local:remote).updatedAt;
 return{db:out,changed,ahead,added,conflicts};
}
/* JSON with sorted keys: Postgres (jsonb) returns keys in a different order than they were sent. */
export function stable(v){
 if(Array.isArray(v))return '['+v.map(x=>stable(x===undefined?null:x)).join(',')+']';
 if(v&&typeof v==='object')return '{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
 return JSON.stringify(v)??'null';
}
