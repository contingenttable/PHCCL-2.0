/* Which half of the app does a URL belong to? Decided before any app code downloads (boot.js), and again on every hashchange.
   Spectator pages  -> the small viewer bundle (viewer-app.js).      Everything else (scorer studio, sign-in, toss / invite / register / broadcast) -> full app.
   Keep in step with route() in app.js; tests/lite-viewer.test.js checks that the two agree for every kind of URL. */
export const FULL_ONLY_V=['broadcast','register','toss','score-invite'];
export function isViewerHash(hash=''){
 const parts=(String(hash).replace(/^#\/?/,'')||'v/live').split('/');
 if(parts[0]==='v')return !FULL_ONLY_V.includes(parts[1]);
 return parts[0]==='live';
}
