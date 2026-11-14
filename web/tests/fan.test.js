import test from 'node:test';import assert from 'node:assert/strict';
const store={};globalThis.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]}};
globalThis.PHCCL_PUBLIC_CLOUD={url:'/_c',key:'proxy'};
const {record,voter,get,KINDS}=await import('../fan.js');
test('device id is stable and well-formed',()=>{const a=voter();assert.match(a,/^[A-Za-z0-9_-]{8,64}$/);assert.equal(voter(),a)});
test('record counts only finished matches with a result',()=>{
 store['phccl-picks']=JSON.stringify({m1:{pick:'a'},m2:{pick:'b'},m3:{pick:'a'}});
 const rows=[{id:'m1',snap:{status:'completed',winner:'X',teamA:'X',teamB:'Y'}},{id:'m2',snap:{status:'completed',winner:'X',teamA:'X',teamB:'Y'}},{id:'m3',snap:{status:'live',teamA:'X',teamB:'Y'}}];
 assert.deepEqual(record(rows),{right:1,total:2})});
test('unknown match has empty stats',()=>{const g=get('nope');assert.equal(g.a,0);assert.deepEqual(Object.keys(g.react),[]);assert.equal(KINDS.length,5)});
