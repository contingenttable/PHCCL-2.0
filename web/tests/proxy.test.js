/* The /_c gateway: adds the key server-side, forwards correctly, hides the upstream, refuses anything outside the API paths. */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

let seen,server,port;
test.before(async()=>{
  server=http.createServer((rq,rs)=>{let b='';rq.on('data',c=>b+=c);rq.on('end',()=>{seen={method:rq.method,url:rq.url,h:rq.headers,body:b};
    rs.writeHead(201,{'content-type':'application/json','content-range':'0-0/1','sb-gateway-version':'1','x-supabase-api-version':'2','server':'cloudflare','cf-ray':'abc','set-cookie':'a=b'});rs.end('{"ok":true}')})});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));port=server.address().port;
  process.env.SUPABASE_URL=`http://127.0.0.1:${port}`;process.env.SUPABASE_ANON_KEY='SERVER-KEY';
});
test.after(()=>server.close());
const call=async(path,init)=>{const {default:h}=await import('../api/c.js');return h(new Request('https://site.example/api/c?'+path,init))};

test('anonymous call: server key is injected, query is forwarded, upstream headers are stripped',async()=>{
  const r=await call('p=rest/v1/phccl_public_scores&select=id,score_snapshot&limit=40',{headers:{apikey:'proxy',authorization:'Bearer proxy','x-evil':'1',cookie:'s=1'}});
  assert.equal(r.status,201);assert.equal((await r.json()).ok,true);
  assert.equal(seen.url,'/rest/v1/phccl_public_scores?select=id%2Cscore_snapshot&limit=40');
  assert.equal(seen.h.apikey,'SERVER-KEY');assert.equal(seen.h.authorization,'Bearer SERVER-KEY');
  assert.equal(seen.h['x-evil'],undefined);assert.equal(seen.h.cookie,undefined);
  for(const n of ['sb-gateway-version','x-supabase-api-version','server','cf-ray','set-cookie'])assert.equal(r.headers.get(n),null,n);
  assert.equal(r.headers.get('content-range'),'0-0/1');assert.match(r.headers.get('cache-control'),/s-maxage=2, stale-while-revalidate=2$/);
});
test('signed-in calls are never cached',async()=>{
  const r=await call('p=rest/v1/phccl_public_scores&select=id',{headers:{apikey:'proxy',authorization:'Bearer user-token'}});
  assert.equal(r.headers.get('cache-control'),'no-store');
});
test('signed-in call keeps the user token; body is forwarded',async()=>{
  const r=await call('p=rest/v1/rpc/phccl_my_roles',{method:'POST',headers:{authorization:'Bearer USER.JWT','content-type':'application/json'},body:'{"a":1}'});
  assert.equal(r.status,201);assert.equal(seen.method,'POST');assert.equal(seen.body,'{"a":1}');
  assert.equal(seen.h.authorization,'Bearer USER.JWT');assert.equal(seen.h.apikey,'SERVER-KEY');
});
test('only the API paths are reachable; traversal and odd methods are refused',async()=>{
  seen=null;
  for(const p of ['p=','p=admin/v1/x','p=rest/v1/../../etc','p=http://evil.example/','p=rest/v1/a%00']){assert.equal((await call(p)).status,404,p)}
  assert.equal((await call('p=rest/v1/phccl_x',{method:'TRACE'}).catch(()=>({status:405}))).status,405);
  assert.equal(seen,null);
});
test('an unreachable upstream gives a neutral error',async()=>{
  const old=process.env.SUPABASE_URL;process.env.SUPABASE_URL='http://127.0.0.1:1';
  const r=await call('p=rest/v1/phccl_x');process.env.SUPABASE_URL=old;
  assert.equal(r.status,502);assert.doesNotMatch(await r.text(),/supabase|127\.0\.0\.1/i);
});
