/* The service worker on a bad connection: hashed files come from the cache, a hanging page load falls back to the saved copy, API answers are never kept. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../sw.js',import.meta.url),'utf8').replace('WAIT_MS=3500','WAIT_MS=30');
function boot(net){
 const store=new Map(),on={},puts=[];
 const cache={put:async(r,res)=>{puts.push(r.url);store.set(r.url,res)},add:async()=>{}};
 const caches={open:async()=>cache,match:async r=>{const m=store.get(r.url||new URL(r,'https://a.test/').href);return m&&m.clone()},keys:async()=>[],delete:async()=>true};
 vm.runInNewContext(src,{self:{addEventListener:(n,f)=>on[n]=f,location:{origin:'https://a.test'},skipWaiting(){},clients:{claim(){}}},caches,fetch:net,URL,Promise,setTimeout,clearTimeout});
 const go=async(url,mode='no-cors')=>{let out;on.fetch({request:{url,method:'GET',mode},respondWith:p=>{out=p},waitUntil(){}});return out};
 return {store,puts,go};
}
const ok=t=>new Response(t);
test('hashed files are served from the cache without waiting for the network',async()=>{
 let n=0;const w=boot(async()=>{n++;return ok('net')});w.store.set('https://a.test/assets/a-1.js',ok('saved'));
 assert.equal(await (await w.go('https://a.test/assets/a-1.js')).text(),'saved');assert.equal(n,0);
 assert.equal(await (await w.go('https://a.test/assets/b-2.js')).text(),'net');assert.equal(n,1);
});
test('a page load that hangs shows the saved copy; an offline one falls back to the shell',async()=>{
 const w=boot(()=>new Promise(()=>{}));w.store.set('https://a.test/',ok('saved home'));
 assert.equal(await (await w.go('https://a.test/','navigate')).text(),'saved home');
 const x=boot(async()=>{throw Error('offline')});x.store.set('https://a.test/index.html',ok('shell'));
 assert.equal(await (await x.go('https://a.test/anything','navigate')).text(),'shell');
});
test('a good connection still gets the newest page',async()=>{
 const w=boot(async()=>ok('fresh'));w.store.set('https://a.test/',ok('old'));assert.equal(await (await w.go('https://a.test/','navigate')).text(),'fresh');
});
test('answers from the API are never intercepted or kept',async()=>{
 const w=boot(async()=>ok('x'));for(const p of ['_c/rest/v1/phccl_public_scores','api/v1/matches','m/abc'])assert.equal(await w.go('https://a.test/'+p),undefined);assert.deepEqual(w.puts,[]);
});
test('a spectator fetches the short list; a device that scores keeps everything, also after an update',async()=>{
 const run=async old=>{const got=[],own=new Map(),on={},cache={match:async u=>own.get(u),add:async u=>{got.push(u);own.set(u,1)},put:async(u,r)=>{own.set(u,r)}};
  vm.runInNewContext(src,{self:{addEventListener:(n,f)=>on[n]=f,location:{origin:'https://a.test'},skipWaiting(){},clients:{claim(){}}},caches:{open:async()=>cache,match:async u=>old&&/studio-kept/.test(u)?1:undefined,keys:async()=>[]},fetch:async()=>ok('x'),Response,URL,Promise,setTimeout,clearTimeout});
  const fire=async(n,e={})=>{let p;on[n]({...e,waitUntil:x=>{p=x}});await p};await fire('install');return{got,fire}};
 const v=await run(false);assert.ok(v.got.includes('./')&&!v.got.includes('./icon-512.png'));const n=v.got.length;
 await v.fire('message',{data:'studio'});assert.ok(v.got.includes('./icon-512.png'));const m=v.got.length;assert.ok(m>n);await v.fire('message',{data:'studio'});assert.equal(v.got.length,m,'asked once');
 assert.ok((await run(true)).got.includes('./icon-512.png'),'an update on a scoring device is complete before it takes over');
});
