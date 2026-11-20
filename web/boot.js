/* First script on the page. Spectator links get the small viewer bundle; scorer / sign-in / admin links get the full app.
   If the small bundle fails to load for any reason the full app is the fallback, so a spectator is never left with a blank page. */
import {isViewerHash} from './route-mode.js';
const full=()=>import('./app.js');
if(isViewerHash(location.hash))import('./viewer-app.js').catch(err=>{console.error('lite viewer failed, loading full app',err);return full()});
else full();
