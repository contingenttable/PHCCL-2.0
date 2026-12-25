/* Automatic on-device snapshots: one per day (plus one tagged copy before a sync joins two leagues), newest 7 kept, stored in the browser (IndexedDB). */
const DB='phccl2-snapshots',ST='snaps',KEEP=7;
const open=()=>new Promise((res,rej)=>{if(!('indexedDB' in window))return rej(Error('unsupported'));const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(ST,{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const run=(mode,fn)=>open().then(db=>new Promise((res,rej)=>{const tx=db.transaction(ST,mode),st=tx.objectStore(ST);let out;try{out=fn(st)}catch(e){return rej(e)}tx.oncomplete=()=>{db.close();res(out&&'result' in out?out.result:undefined)};tx.onerror=()=>{db.close();rej(tx.error)}}));
const day=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export const listSnaps=()=>run('readonly',st=>st.getAll()).then(r=>(r||[]).sort((a,b)=>b.id<a.id?-1:1).map(({id,at,teams,matches})=>({id,at,teams,matches}))).catch(()=>[]);
export const getSnap=id=>run('readonly',st=>st.get(id)).catch(()=>null);
export async function autoSnapshot(data,{force=false,tag=''}={}){
 try{
  if(!data||!(data.teams?.length||data.matches?.length))return false;
  const id=day()+(tag?'-'+tag:''),all=await listSnaps();
  const today=all.find(s=>s.id===id);
  const rec={id,at:Date.now(),teams:data.teams.length,matches:data.matches.length,data:JSON.parse(JSON.stringify(data))};
  if(!force&&today&&Date.now()-today.at<30*60*1000)return false; // refresh today's copy at most every 30 min
  await run('readwrite',st=>{st.put(rec);all.filter(s=>s.id!==id).slice(KEEP-1).forEach(s=>st.delete(s.id))});
  return true;
 }catch{return false}
}

/* Gentle nudge: a copy that lives only in this browser is not a real backup. Remind when no file was downloaded for 3 days. */
export const REMIND_MS=3*24*3600*1000;
export const needsDownloadReminder=(lastExportAt,matches,now=Date.now())=>!!matches&&(!lastExportAt||now-lastExportAt>REMIND_MS);
export const lastExport=()=>{try{return +localStorage.getItem('phccl-last-export')||0}catch{return 0}};
export const markExported=()=>{try{localStorage.setItem('phccl-last-export',String(Date.now()))}catch{}};
