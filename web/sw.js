const CACHE='phccl2-v60-studio';
/* The stable shell plus every hashed build file (vite.config.js adds those to the list) is kept, so the app opens with no signal at all. */
const SHELL=['./','./index.html','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png'];
/* On a ground with one bar of signal a request can hang for a minute. After this long the saved copy is shown and the network answer is kept for next time. */
const WAIT_MS=3500;
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.allSettled(SHELL.map(u=>c.add(u)))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(Promise.all([caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))),self.clients.claim()]))});
const saved=r=>caches.match(r,{ignoreVary:true}).then(m=>m||(r.mode==='navigate'?caches.match('./index.html'):undefined));
const keep=(r,res)=>{if(res.ok&&res.status===200){const copy=res.clone();return caches.open(CACHE).then(c=>c.put(r,copy)).catch(()=>{})}};
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin)return;
 /* never keep API answers (they can hold signed-in data) in the offline cache; the app keeps its own copy of the league */
 if(u.pathname.startsWith('/_c/')||u.pathname.startsWith('/api/')||u.pathname.startsWith('/m/')||u.pathname.startsWith('/b/'))return;
 /* a hashed file never changes under the same name: the saved copy is always right, and instant */
 if(u.pathname.includes('/assets/')){e.respondWith(saved(r).then(m=>m||fetch(r).then(res=>{keep(r,res);return res})));return}
 e.respondWith((async()=>{
  const net=fetch(r).then(res=>{const k=keep(r,res);if(k)e.waitUntil(k);return res});net.catch(()=>{});
  let t;const slow=new Promise(ok=>{t=setTimeout(ok,WAIT_MS)});
  const first=await Promise.race([net.catch(()=>null),slow]);clearTimeout(t);
  if(first)return first;
  return await saved(r)||net;
 })());
});
