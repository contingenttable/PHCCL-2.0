/* The gateway must never forward a leaked path key (e.g. ?rest/v1/x) to the database. */
import test from 'node:test';
import assert from 'node:assert/strict';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();
import handler from '../api/c.js';
import {friendlyErr} from '../util.js';

test('gateway strips leaked path keys and keeps real filters',async()=>{
  let seen='';const real=globalThis.fetch;
  globalThis.fetch=async u=>{seen=String(u);return new Response('[]',{status:200,headers:{'content-type':'application/json'}})};
  try{
    const res=await handler(new Request('https://x.test/api/c?p=rest/v1/phccl_league_state&rest/v1/phccl_league_state&select=payload&user_id=eq.1'));
    assert.equal(res.status,200);
    assert.match(seen,/\/rest\/v1\/phccl_league_state\?select=payload&user_id=eq\.1$/);
    assert.doesNotMatch(seen,/rest%2Fv1/);
  }finally{globalThis.fetch=real}
});
test('gateway forwards only what the app uses',async()=>{
  const real=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;return new Response('[]')};
  try{
    for(const p of ['admin/secret','rest/v1/','rest/v1/other_table','rest/v1/rpc/version','storage/v1/object/x','functions/v1/x','auth/v1/admin/users','auth/v1/settings','rest/v1/phccl_x/../y','rest/v1/phccl_x%2f..'])
      assert.equal((await handler(new Request('https://x.test/api/c?p='+encodeURIComponent(p)))).status,404,p);
    assert.equal(calls,0);
    for(const p of ['rest/v1/phccl_public_scores','rest/v1/rpc/phccl_my_role','auth/v1/token','auth/v1/user','auth/v1/otp','auth/v1/verify','auth/v1/recover'])
      assert.equal((await handler(new Request('https://x.test/api/c?p='+p))).status,200,p);
  }finally{globalThis.fetch=real}
});
test('parse-filter fault shows a plain message',()=>{
  assert.match(friendlyErr('"failed to parse filter (rest/v1/x)" (line 1, column 1)'),/not responding/);
});
test('gateway answers 504 when the database hangs',async()=>{
  const real=globalThis.fetch;
  globalThis.fetch=async()=>{const e=new Error('t');e.name='TimeoutError';throw e};
  try{const res=await handler(new Request('https://x.test/api/c?p=rest/v1/phccl_public_scores'));assert.equal(res.status,504)}
  finally{globalThis.fetch=real}
});

test('every friendlyErr message has a Hindi translation',async()=>{
  const {setLang,tr}=await import('../i18n.js');setLang('hi');
  for(const raw of ['Failed to fetch','Server HTTP 404','failed to parse filter (x)','jwt expired','row-level security','PGRST202']){
    const m=friendlyErr(raw);assert.notEqual(tr(m),m,'missing Hindi for: '+m);
  }
  assert.notEqual(tr('Retry'),'Retry');setLang('en');
});
