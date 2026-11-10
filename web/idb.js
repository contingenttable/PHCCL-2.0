/* idb.js - minimal promise wrapper over IndexedDB. Used as the overflow store when localStorage (~5 MB) is full.
   Every call resolves to null / false instead of throwing when IndexedDB is unavailable (private mode, old WebView). */
const DB='phccl-store',STORE='kv';
const open=()=>new Promise((res,rej)=>{const idb=globalThis.indexedDB;if(!idb)return rej(Error('IndexedDB unavailable'));
 const r=idb.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error||Error('IndexedDB open failed'))});
const run=async(mode,fn)=>{const db=await open();try{return await new Promise((res,rej)=>{const tx=db.transaction(STORE,mode),req=fn(tx.objectStore(STORE));tx.oncomplete=()=>res(req?.result??null);tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error||Error('aborted'))})}finally{db.close()}};
export const idbAvailable=()=>!!globalThis.indexedDB;
export const idbGet=async key=>{try{return await run('readonly',s=>s.get(key))}catch{return null}};
export const idbSet=async(key,val)=>{try{await run('readwrite',s=>s.put(val,key));return true}catch{return false}};
export const idbDel=async key=>{try{await run('readwrite',s=>s.delete(key));return true}catch{return false}};
