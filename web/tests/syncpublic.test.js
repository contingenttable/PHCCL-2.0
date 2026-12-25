import test from 'node:test';import assert from 'node:assert/strict';
const calls=[];let db=[];
globalThis.window=globalThis;globalThis.PHCCL_PUBLIC_CLOUD={url:'/_c',key:'proxy'};globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
globalThis.fetch=async u=>{u=String(u);calls.push(u);
 const idx=u.includes('select=id,updated_at');
 const body=idx?db.map(({id,updated_at})=>({id,updated_at})):(()=>{const ids=decodeURIComponent(u.match(/id=in\.\(([^)]*)\)/)[1]).split(',');return db.filter(r=>ids.includes(r.id))})();
 return new Response(JSON.stringify(body),{status:200,headers:{'content-type':'application/json'}})};
const {syncPublic,scheduleOf,SCHEDULE_ID}=await import('../cloud.js');
test('downloads full rows only for changed matches',async()=>{
 db=[{id:'a',updated_at:'1',score_snapshot:{x:1}},{id:'b',updated_at:'1',score_snapshot:{x:2}}];
 let rows=await syncPublic(new Map());assert.equal(rows.length,2);
 const prev=new Map(rows.map(r=>[r.id,r]));calls.length=0;
 rows=await syncPublic(prev);assert.equal(calls.length,1,'nothing changed -> index only');
 db[0]={...db[0],updated_at:'2',score_snapshot:{x:9}};calls.length=0;
 rows=await syncPublic(prev);assert.equal(calls.length,2);assert.match(calls[1],/id=in\.\(a\)/);
 assert.equal(rows.find(r=>r.id==='a').score_snapshot.x,9);assert.equal(rows.find(r=>r.id==='b').score_snapshot.x,2);
});
test('removed rows disappear and schedule is read from the list',async()=>{
 db=[{id:SCHEDULE_ID,updated_at:'1',score_snapshot:{type:'schedule',items:[1]}}];
 const rows=await syncPublic(new Map([['gone',{id:'gone',updated_at:'0'}]]));
 assert.deepEqual(rows.map(r=>r.id),[SCHEDULE_ID]);assert.equal(scheduleOf(rows).items.length,1);
});
test('a season longer than one page is listed in full',async()=>{
 const real=globalThis.fetch,all=Array.from({length:1203},(_,i)=>({id:'m'+String(i).padStart(4,'0'),updated_at:String(9999-i),score_snapshot:{i}}));let parts=0;
 globalThis.fetch=async u=>{u=decodeURIComponent(String(u));if(u==='/api/live')return new Response('',{status:404});let b;if(u.includes('select=id,updated_at')){const l=+u.match(/limit=(\d+)/)[1],o=+(u.match(/offset=(\d+)/)?.[1]||0);b=all.slice(o,o+l).map(({id,updated_at})=>({id,updated_at}))}else{const ids=u.match(/in\.\(([^)]*)\)/)[1].split(',');assert.ok(ids.length<=40);b=all.filter(r=>ids.includes(r.id))}return new Response(JSON.stringify(b),{status:200})};
 const rows=await syncPublic(new Map(),{onPart:()=>parts++});assert.equal(rows.length,1203);assert.ok(parts>10);
 const prev=new Map(rows.map(r=>[r.id,r]));all.splice(5,1);assert.equal((await syncPublic(prev,{quick:true})).length,1202,'a deleted recent match also leaves the quick list');
 globalThis.fetch=real;
});
