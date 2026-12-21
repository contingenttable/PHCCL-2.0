/* "New version ready" prompt. The service worker takes over immediately (skipWaiting), so without this a
   long-open scorer tab would keep running old JavaScript against new files. We never reload on our own —
   a scorer mid-over must not lose the screen — we offer a one-tap refresh instead. */
export function showUpdate(doc=document,reload=()=>location.reload()){
 if(doc.getElementById('updBar'))return null;
 const b=doc.createElement('div');b.id='updBar';b.className='upd';b.setAttribute('role','status');b.setAttribute('aria-live','polite');
 const t=doc.createElement('span');t.textContent='A new version of PHCCL is ready.';
 const go=doc.createElement('button');go.type='button';go.className='btn primary sm';go.textContent='Refresh';go.addEventListener('click',()=>reload());
 const x=doc.createElement('button');x.type='button';x.className='icon-btn upd-x';x.setAttribute('aria-label','Dismiss');x.textContent='×';x.addEventListener('click',()=>b.remove());
 b.append(t,go,x);doc.body.append(b);return b;
}
/* Register the worker and prompt only on a real upgrade (not on the very first install). */
export function watchUpdates(nav=navigator,doc=document,reload){
 if(!nav?.serviceWorker)return false;
 let had=!!nav.serviceWorker.controller;
 nav.serviceWorker.addEventListener('controllerchange',()=>{if(had)showUpdate(doc,reload);had=true});
 return true;
}
