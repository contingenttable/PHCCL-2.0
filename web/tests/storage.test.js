import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
let full=false;const m=new Map();
globalThis.localStorage={getItem:k=>m.has(k)?m.get(k):null,removeItem:k=>m.delete(k),
 setItem:(k,v)=>{if(full&&k==='phccl2-data'){const e=new Error('quota');e.name='QuotaExceededError';throw e}m.set(k,String(v))}};
globalThis.sessionStorage=globalThis.localStorage;
const {S,load,persist,hydrateOverflow,hooks,KEY}=await import('../state.js');
const {idbGet}=await import('../idb.js');
const wait=ms=>new Promise(r=>setTimeout(r,ms));

test('normal save goes to localStorage only',async()=>{
 load();S.db.teams.push({id:'t1',name:'Alpha'});assert.equal(persist(),true);
 assert.ok(JSON.parse(m.get(KEY)).teams.length===1);await wait(20);assert.equal(await idbGet(KEY),null);
});
test('when localStorage is FULL the league is saved to IndexedDB (no data loss) and the user is told once',async()=>{
 let told=[];hooks.fallback=f=>told.push(f||'warn');full=true;
 S.db.teams.push({id:'t2',name:'Beta'});assert.equal(persist(),true);assert.equal(persist(),true);await wait(30);
 assert.deepEqual(told,['warn']);
 const saved=JSON.parse(await idbGet(KEY));assert.equal(saved.teams.length,2);
 assert.equal(JSON.parse(m.get(KEY)).teams.length,1,'stale localStorage copy untouched');
});
test('start-up picks the NEWER copy (IndexedDB) over the stale localStorage one',async()=>{
 load();assert.equal(S.db.teams.length,1);
 assert.equal(await hydrateOverflow(),true);assert.equal(S.db.teams.length,2);assert.equal(S.storage,'idb');
});
test('when space is available again the overflow copy is dropped',async()=>{
 full=false;assert.equal(persist(),true);await wait(30);
 assert.equal(await idbGet(KEY),null);assert.equal(JSON.parse(m.get(KEY)).teams.length,2);
 load();assert.equal(await hydrateOverflow(),false);
});
test('corrupt localStorage JSON is kept aside, not silently replaced by an empty league',()=>{
 m.set(KEY,'{"teams":[ broken');S.loadError='';load();
 assert.equal(S.db.teams.length,0);assert.match(S.loadError,/could not be read/);
 assert.ok([...m.keys()].some(k=>k.startsWith(KEY+'-corrupt-')),'raw copy preserved');
});
test('without IndexedDB a full localStorage still reports failure (caller shows the warning)',()=>{
 const idb=globalThis.indexedDB;delete globalThis.indexedDB;full=true;
 try{assert.equal(persist(),false)}finally{globalThis.indexedDB=idb;full=false}
});
