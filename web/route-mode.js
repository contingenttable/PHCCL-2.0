/* Which half of the app does a URL belong to? Decided before any app code downloads (boot.js), and again on every hashchange.
   Spectator pages  -> the small viewer bundle (viewer-app.js).      Everything else (scorer studio, sign-in, toss / invite / broadcast) -> full app.
   Keep in step with route() in app.js; tests/lite-viewer.test.js checks that the two agree for every kind of URL. */
/* The bare address (typed in, a bookmark, the home-screen icon) opens the public pages, unless this device is signed in: then it opens the studio page
   that was open last. An address that names a page is never changed. */
export const LAST_PAGE='phccl-last-page';
export function startHash(hash='',get=k=>null,cloud=true){
 if(String(hash).replace(/^#\/?/,''))return '';
 let on=false;try{on=cloud?!!JSON.parse(get('phccl-scorer-session')||'null')?.token:get('phccl-studio-open')==='1'}catch{}
 const last=get(LAST_PAGE)||'';return on?(/^#\/[a-z]+(\/[^\s]*)?$/.test(last)&&!/^#\/(v|live|login|studio)(\/|$)/.test(last)?last:'#/home'):'';
}
export const FULL_ONLY_V=['broadcast','toss','score-invite'];
export function isViewerHash(hash=''){
 const parts=(String(hash).replace(/^#\/?/,'')||'v/live').split('/');
 if(parts[0]==='v')return !FULL_ONLY_V.includes(parts[1]);
 return parts[0]==='live';
}
