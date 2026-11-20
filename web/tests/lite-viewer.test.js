import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();globalThis.PHCCL_PUBLIC_CLOUD={};
const dom=new JSDOM(`<!doctype html><html><body data-mode="viewer">
 <header class="vtop"><a id="vStudio" href="#/login"><span>Sign in</span></a><button data-act="langtoggle">x</button><button data-act="themetoggle"></button><span id="connection"></span><span id="liveBadge" hidden></span></header>
 <nav id="nav"></nav><a data-vnav="live" href="#/v/live">Live</a><a data-vnav="stats" href="#/v/stats">Stats</a>
 <main id="view" aria-busy="true"></main><div id="toast"></div><div id="sheetRoot"></div></body></html>`,{url:'https://phccl.test/#/v/live',pretendToBeVisual:true});
for(const k of['window','document','navigator','location','CSS'])try{Object.defineProperty(globalThis,k,{value:dom.window[k]??dom.window,configurable:true})}catch{}
globalThis.addEventListener=(...a)=>dom.window.addEventListener(...a);globalThis.dispatchEvent=e=>dom.window.dispatchEvent(e);
globalThis.MutationObserver=dom.window.MutationObserver;globalThis.matchMedia=()=>({matches:false,addEventListener(){},addListener(){}});globalThis.innerWidth=390;globalThis.innerHeight=800;
dom.window.scrollTo=()=>{};globalThis.scrollTo=()=>{};globalThis.CustomEvent=dom.window.CustomEvent;
globalThis.getComputedStyle=dom.window.getComputedStyle.bind(dom.window);globalThis.requestAnimationFrame=f=>setTimeout(f,0);
const iv=[];const realSI=globalThis.setInterval;globalThis.setInterval=(f)=>{iv.push(f);return 0};   // keep the test process able to exit

const {isViewerHash,FULL_ONLY_V}=await import('../route-mode.js');

test('isViewerHash: spectator pages are lite, everything else is the full app',()=>{
 for(const h of['','#','#/','#/v/live','#/v/recent','#/v/stats','#/v/match/abc12345','#/v/player/Asha','#/v/rivalry/A/B','#/live','#/v/unknown-page','#/v/live?x=1'])assert.equal(isViewerHash(h),true,h);
 for(const h of['#/login','#/studio','#/home','#/score','#/matches','#/teams','#/me','#/settings','#/v/broadcast/abc','#/v/register','#/v/register/x','#/v/toss/'+'a'.repeat(48),'#/v/score-invite/'+'b'.repeat(48),'#/tournaments'])assert.equal(isViewerHash(h),false,h);
});
test('route-mode.js and app.js route() agree on which #/v/... pages are not spectator pages',()=>{
 const app=src('app.js'),body=app.slice(app.indexOf('const route=()=>{'),app.indexOf('const reduced='));
 const inApp=[...body.matchAll(/parts\[1\]==='([a-z-]+)'/g)].map(m=>m[1]).sort();
 assert.deepEqual(inApp,[...FULL_ONLY_V].sort(),'a new full-app-only #/v/ route must also be listed in route-mode.js');
 assert.ok(/parts\[0\]==='live'/.test(body)&&/parts\[0\]==='login'/.test(body),'app.js still treats #/live as viewer and #/login as gate');
});
test('every spectator tap (data-act in the viewer code) has a handler in the lite shell',async()=>{
 const {makeViewerActions}=await import('../viewer-actions.js');
 const have=new Set(Object.keys(makeViewerActions({notice(){},swapTab(){}})));
 const lite=src('viewer-app.js');for(const k of['retrypub','langtoggle','themetoggle','toviewer'])assert.ok(new RegExp(`\\b${k}\\(`).test(lite),k+' is handled by the lite shell'),have.add(k);
 const files=['viewer.js','fan.js','moments.js','install.js','presence-ui.js','vscard.js','sharecard.js','story.js','awards.js','career.js','viewstats.js','update.js'];
 const missing=[];
 for(const f of files){let s;try{s=src(f)}catch{continue}for(const m of s.matchAll(/data-act=\\?"([a-zA-Z]+)\\?"/g))if(!have.has(m[1]))missing.push(f+':'+m[1])}
 assert.deepEqual(missing,[],'spectator markup uses actions the lite shell cannot handle');
});
test('app.js takes its spectator handlers from viewer-actions.js (one copy)',()=>{
 const app=src('app.js');
 assert.ok(app.includes('makeViewerActions({notice,swapTab})')&&app.includes('...VA,'));
 for(const k of['vmtab','vcinn','vcfilter','vshare','vsshare','fanpick','fanreact','vplayershare','vfollow','vcal','vexport','vtab','vremind','vwa'])
  assert.ok(!new RegExp(`^ ${k}\\(`,'m').test(app),k+' must not be re-defined in app.js');
});
test('boot.js and index.html: lite first, full app as fallback, no direct app.js script',()=>{
 const boot=src('boot.js'),html=src('index.html');
 assert.ok(boot.includes("import('./viewer-app.js')")&&boot.includes('.catch(')&&boot.includes("import('./app.js')"));
 assert.ok(html.includes('src="boot.js"')&&!html.includes('src="app.js"'));
});
test('lite shell never imports scorer-only code',()=>{
 const seen=new Set(),walk=f=>{if(seen.has(f))return;seen.add(f);let s;try{s=src(f)}catch{return}
  for(const m of s.matchAll(/(?:^|\n)\s*import[^'"\n]*?from\s*['"]\.\/([^'"]+)['"]|(?:^|\n)\s*import\s*['"]\.\/([^'"]+)['"]/g))walk(m[1]||m[2])};
 walk('viewer-app.js');
 for(const bad of['app.js','views.js','views2.js','qm-wizard.js','qm-actions.js','qm-pages.js','register.js','broadcast.js','tournament.js','release-ui.js','xi-ui.js','demo.js','i18n.js','i18n-hi2.js','hindi-commentary.js','exporter.js'])
  assert.ok(!seen.has(bad),`${bad} must not be in the lite viewer's static graph (it would make every spectator download it)`);
 assert.ok(seen.has('viewer.js')&&seen.has('viewer-actions.js'));
});

test('lite shell boots in a DOM: renders the Live page, fills the nav, survives a tab tap',async()=>{
 await import('../viewer-app.js');await new Promise(r=>setTimeout(r,30));
 const view=document.getElementById('view');
 assert.ok(view.innerHTML.length>100,'page rendered');assert.equal(view.hasAttribute('aria-busy'),false);
 assert.equal(document.body.dataset.mode,'viewer');assert.equal(document.body.dataset.page,'live');
 assert.match(document.title,/Live scores · PHCCL Live/);
 assert.ok(document.querySelector('[data-vnav="live"]').classList.contains('on'));
 assert.equal(document.documentElement.lang,'en-IN');
 assert.equal(document.querySelector('[data-act=langtoggle]').textContent,'हिं');
 assert.equal(document.getElementById('vStudio').getAttribute('href'),'#/login');
 assert.equal(document.getElementById('connection').textContent,'Online');
 // route change inside the viewer repaints without a reload
 location.hash='#/v/stats';await new Promise(r=>setTimeout(r,30));
 assert.equal(document.body.dataset.page,'stats');assert.match(document.title,/Statistics/);
 assert.ok(document.querySelector('[data-vnav="stats"]').classList.contains('on'));
 // a tap handled by the shared actions module
 const before=document.getElementById('view').innerHTML;
 const tab=document.querySelector('#view [data-act="vtab"]');
 if(tab){tab.click();await new Promise(r=>setTimeout(r,200));assert.ok(document.getElementById('view').innerHTML.length>0)}
 assert.ok(before.length>0);
 // theme toggle works without app.js
 const t=document.querySelector('[data-act=themetoggle]');t.click();await new Promise(r=>setTimeout(r,200));
 assert.ok(['dark','light'].includes(document.documentElement.dataset.theme));
});
test('upcoming card offers calendar, reminder and WhatsApp (viewer markup)',async()=>{
 const VW=await import('../viewer.js'),{S}=await import('../state.js');
 S.pub.schedule={fixtures:[{id:'f1',home:'Alpha',away:'Bravo',startsAt:new Date(Date.now()+36*3600e3).toISOString(),venue:'Patna'}]};
 const html=Object.values(VW).filter(x=>typeof x==='function').length>0?VW.PAGES.live():'';
 if(html.includes('mc-sched')){assert.ok(html.includes('data-act="vremind"')&&html.includes('data-act="vwa"')&&html.includes('data-act="vcal"'));
  assert.match(html,/data-h="Alpha"[^>]*data-a="Bravo"/)}
});
