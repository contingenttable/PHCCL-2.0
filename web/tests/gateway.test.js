/* The gateway must never forward a leaked path key (e.g. ?rest/v1/x) to the database. */
import test from 'node:test';
import assert from 'node:assert/strict';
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
test('gateway rejects paths outside rest/auth/storage/functions',async()=>{
  const res=await handler(new Request('https://x.test/api/c?p=admin/secret'));
  assert.equal(res.status,404);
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
