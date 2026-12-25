/* First script on the page. Spectator links get the small viewer bundle; scorer / sign-in / admin links get the full app.
   If the small bundle fails to load for any reason the full app is the fallback, so a spectator is never left with a blank page. */
import {isViewerHash,startHash} from './route-mode.js';
const full=()=>import('./app.js');
{const c=globalThis.PHCCL_PUBLIC_CLOUD||{},get=k=>{try{return sessionStorage.getItem(k)??localStorage.getItem(k)}catch{return null}};
 const h=startHash(location.hash,get,!!(c.url&&c.key||get('phccl-v3-cloud-settings')));if(h)history.replaceState(null,'',h)}
if(isViewerHash(location.hash))import('./viewer-app.js').catch(err=>{console.error('lite viewer failed, loading full app',err);return full()});
else full();
