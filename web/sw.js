const CACHE='phccl2-v47-offline-hindi';
/* Hashed build assets are cached at runtime (network-first), so only the stable shell is pre-cached. */
const SHELL=['./','./index.html','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.allSettled(SHELL.map(u=>c.add(u)))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(Promise.all([caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))),self.clients.claim()]))});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin)return;
 /* never keep API answers (they can hold signed-in data) in the offline cache; the app keeps its own copy of the league */
 if(u.pathname.startsWith('/_c/')||u.pathname.startsWith('/api/')||u.pathname.startsWith('/m/'))return;
 e.respondWith(fetch(r).then(res=>{if(res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(r,copy))}return res}).catch(()=>caches.match(r,{ignoreVary:true}).then(m=>m||caches.match('./index.html'))))});
