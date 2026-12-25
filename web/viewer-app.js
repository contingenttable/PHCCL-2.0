/* LITE VIEWER SHELL - what a spectator downloads. It renders the public arena (#/v/live, recent, stats, match, player, rivalry) and nothing
   else: no scorer studio, no sign-in screens, no scoring engine UI, and the Hindi tables only when Hindi is chosen.
   Anything that is not a spectator page hands over to the full app with a reload (boot.js then picks app.js), so the two are never mixed.
   The spectator-only logic is copied in compact form from app.js (route / paint / swapTab / refreshPub); the TAP handlers are NOT copied, they come
   from viewer-actions.js, which app.js uses too. tests/lite-viewer.test.js guards the parts that must not drift. */
import * as VW from './viewer.js';
import {ledMotion} from './led-motion.js';
import * as TOUCH from './touch.js';
import {fx as FX} from './fx.js';
import {S,load,rememberPlace} from './state.js';
import {$,esc,icon,friendlyErr} from './util.js';
import {getLang,setLang,HOOKS} from './lang.js';
import {watchUpdates} from './update.js';
import {initInstall} from './install.js';
import {fixHeadings} from './a11y.js';
import {momentsBetween,showMoments} from './moments.js';
import {presenceRoute} from './presence-ui.js';
import {P} from './presence.js';
import {paceMs} from './live-pace.js';
import {cloudReady,loggedIn,isScorerRole,hasFeed,feedBackup,syncPublic,scheduleOf,restoreSession,SCHEDULE_ID} from './cloud.js';
import {isSignedIn,who} from './gate.js';
import {makeViewerActions,startReminders} from './viewer-actions.js';
import {isViewerHash} from './route-mode.js';
import './luxe.js';
import './lux-pro.js';
import './luxe-max.js';

/* ---------- theme / toast ---------- */
const mq=matchMedia('(prefers-color-scheme: dark)');
function applyTheme(){const pref=localStorage.getItem('phccl-theme')||'auto',t=pref==='auto'?(mq.matches?'dark':'light'):pref;document.documentElement.dataset.theme=t;
 document.querySelector('meta[name=theme-color]')?.setAttribute('content',t==='dark'?'#060b16':'#f4f0e6');document.querySelectorAll('[data-act=themetoggle]').forEach(b=>{b.innerHTML=icon(t==='dark'?'sun':'moon');b.setAttribute('aria-label',t==='dark'?'Switch to light theme':'Switch to dark theme')})}
mq.addEventListener?.('change',applyTheme);
let toastT;const notice=(msg,kind='',ms=3600)=>{const t=$('#toast');if(!t)return;t.textContent=friendlyErr(msg);t.className='toast show '+kind;clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('show'),ms)};

/* ---------- routing ---------- */
const route=()=>{
 const parts=(location.hash.replace(/^#\/?/,'')||'v/live').split('/');
 if(parts[0]==='v'){const page=VW.PAGES[parts[1]]?parts[1]:'live';return{mode:'viewer',page,arg:decodeURIComponent(parts.slice(2).join('/'))}}
 return{mode:'viewer',page:'live',arg:''};
};
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
{const toph=()=>{const h=document.querySelector('.vtop');document.documentElement.style.setProperty('--toph',(h?h.offsetHeight:0)+'px')};toph();addEventListener('resize',toph,{passive:true});
 const nav=document.getElementById('nav'),set=()=>{const bar=nav&&getComputedStyle(nav).position==='fixed'&&nav.offsetWidth>=innerWidth-1;document.documentElement.style.setProperty('--navh',(bar?nav.offsetHeight:0)+'px')};set();addEventListener('resize',set,{passive:true})}

let lastKey='',lastRoute=null;
function transition(fn,r){
 const key=`${r.mode}/${r.page}/${r.arg}`,first=lastRoute===null,same=key===lastRoute,from=lastRoute||'';lastRoute=key;
 if(first||same||!document.startViewTransition||reduced()){fn();return}
 const root=document.documentElement,kind=(r.page==='match'||from.includes('/match/'))?'shared':'slide';
 root.dataset.vt=kind;
 const ORD=['viewer/live','viewer/recent','viewer/teams','viewer/tournaments','viewer/stats'],ix=k=>ORD.indexOf(k.split('/').slice(0,2).join('/')),a0=ix(from),a1=ix(key);
 root.dataset.dir=(a0>-1&&a1>-1&&a1<a0)?'back':'fwd';
 const t=document.startViewTransition(()=>{fn()});t.ready.catch(()=>{});t.updateCallbackDone?.catch(()=>{});
 t.finished.catch(()=>{}).finally(()=>{delete root.dataset.vt;delete root.dataset.dir;document.querySelectorAll('[data-vt]').forEach(el=>{el.style.viewTransitionName=''})});
}

/* In-place tab switch: only the content area (.mt) is swapped so the hero, scroll position and tab bar stay put. (same rules as app.js) */
function swapTab(el){
 const r=route(),view=$('#view'),mt=view?.querySelector('.mt');
 const page=VW.PAGES[(r.page==='recent'||r.page==='upcoming')?'live':r.page];
 if(!mt||!page||!el?.isConnected){render();return}
 let tmp,nmt;
 try{tmp=document.createElement('div');tmp.innerHTML=page(r.arg);nmt=tmp.querySelector('.mt')}catch(err){console.error(err);render();return}
 if(!nmt){render();return}
 const barsOld=[...view.querySelectorAll('.seg,.vseg')].filter(b=>!mt.contains(b)),barsNew=[...tmp.querySelectorAll('.seg,.vseg')].filter(b=>!nmt.contains(b));
 if(barsOld.length!==barsNew.length){render();return}
 view.setAttribute('data-stable','');
 const sy=window.scrollY;
 mt.replaceWith(nmt);
 {const oh=view.querySelector('.mhero'),nh=tmp.querySelector('.mhero');if(oh&&nh&&oh.className!==nh.className)oh.className=nh.className}   /* hero shrinks once you leave Summary */
 barsOld.forEach((b,i)=>{const nb=barsNew[i],ob=[...b.children],nn=[...nb.children];
  if(ob.length!==nn.length){b.innerHTML=nb.innerHTML;return}
  ob.forEach((x,k)=>{x.className=nn[k].className;x.setAttribute('aria-selected',nn[k].getAttribute('aria-selected'))})});
 const bar=el.closest('.seg,.vseg'),on=bar?.querySelector('[aria-selected="true"]');
 if(on&&bar.scrollWidth>bar.clientWidth+2){const left=Math.max(0,Math.min(bar.scrollWidth-bar.clientWidth,on.offsetLeft-(bar.clientWidth-on.offsetWidth)/2));bar.scrollTo?.({left,behavior:'smooth'})}
 VW.initRolls(view);
 const gap=(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--toph'))||0)+8;
 if(bar&&bar.matches('.stick')&&bar.getBoundingClientRect().top<=gap+1){
  const start=nmt.getBoundingClientRect().top+window.scrollY-bar.offsetHeight-gap-14;
  window.scrollTo({top:Math.max(0,Math.min(sy,start)),behavior:'instant'});
 }else window.scrollTo({top:sy,behavior:'instant'});
 fixHeadings();
}

function render(){transition(()=>paint(route()),route())}
function paint(r){
 const{page,arg}=r,view=$('#view'),key=r.mode+'/'+page+'/'+arg,keep=key===lastKey?window.scrollY:0;view?.removeAttribute('aria-busy');
 if(page==='live'&&key!==lastKey)S.pub.viewerTab='live';   // opening #/v/live must show Live, not whichever tab was open last
 const ae=document.activeElement,refocus=ae?.dataset?.input?{k:ae.dataset.input,s:ae.selectionStart}:null;
 view.toggleAttribute('data-stable',key===lastKey);document.body.dataset.mode='viewer';document.body.dataset.page=page;document.body.classList.remove('is-gate');
 try{view.innerHTML=VW.PAGES[page](arg)}
 catch(err){console.error(err);view.innerHTML=`<div class="card pad"><h3>Something went wrong</h3><p class="muted">${esc(friendlyErr(err.message))}</p><a class="btn" href="#/v/live">Go home</a></div>`}
 document.querySelectorAll('[data-vnav]').forEach(a=>{const on=a.dataset.vnav===({recent:'live',upcoming:'live',team:'teams',tournament:'tournaments'}[page]||page);a.classList.toggle('on',on);on?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')});
 document.title=`${VW.TITLES[page]} · PHCCL Live`;
 if(key!==lastKey){FX.progress();window.scrollTo({top:0,behavior:'instant'})}else window.scrollTo({top:keep,behavior:'instant'});lastKey=key;fixHeadings();
 if(refocus){const el=document.querySelector(`[data-input="${refocus.k}"]`);if(el){el.focus();try{el.setSelectionRange(refocus.s,refocus.s)}catch{}}}
 paintConn();VW.initRolls(view);ledMotion(view);badge();
 if(S.vtId)view.querySelector(`[data-vt="${CSS.escape(S.vtId)}"]`)?.style.setProperty('view-transition-name','vt-card');
 if(cloudReady()&&S.pub.rows===null&&!S.pub.err)refreshPub();
 presenceRoute('viewer');paintAccount();
}
function paintConn(){const c=$('#connection');if(!c)return;const on=navigator.onLine;
 const txt=on?(isSignedIn()?(cloudReady()?'Online':`Scorer · ${who()||'online'}`):'Online'):'Offline';
 if(c.textContent!==txt)c.textContent=txt;c.classList.toggle('off',!on);c.classList.remove('sync');c.setAttribute('role','status')}
setInterval(paintConn,1500);
function paintAccount(){
 const vs=document.getElementById('vStudio');if(vs){const on=isSignedIn();vs.href=on?'#/home':'#/login';vs.setAttribute('aria-label',on?'Open studio':'Sign in');const sp=vs.querySelector('span');if(sp)sp.textContent=on?'Studio':'Sign in'}
}
const badge=()=>{const n=VW.liveCount(),b=$('#liveBadge');if(b){b.hidden=!n;b.textContent=n||''}};

/* ---------- viewer data (public, read-only): same polling rules as app.js ---------- */
let pubFull=0,pubBusy=false,pubCache=new Map();
/* A pause is for spectators. Signed-in scorers and Admins, and a ground screen they are signed in on, keep getting every ball. */
const heeds=mode=>mode==='off'&&!(loggedIn()&&isScorerRole());
async function refreshPub(){
 if(!cloudReady()||pubBusy)return;pubBusy=true;lastPoll=Date.now();
 const prev=VW.marks(),oldSig=VW.sigOf(),oldErr=S.pub.err,oldMode=S.pub.mode,first=S.pub.rows===null,oldRows=first?null:VW.snaps();
 try{
  const full=!pubFull||!heeds(S.pub.mode)&&Date.now()-pubFull>(hasFeed()?300000:60000);   // the whole season now and then, the live feed in between
  const all=await syncPublic(pubCache,{quick:!full,heeds,onMode:m=>{S.pub.mode=m;S.pub.paused=heeds(m)},onPart:first?part=>{S.pub.rows=part.filter(r=>r.id!==SCHEDULE_ID);S.pub.schedule=scheduleOf(part);S.pub.at=Date.now();const r=route();if(r.mode==='viewer')paint(r)}:null});
  if(full)pubFull=Date.now();
  if(all.some(r=>pubCache.get(r.id)?.updated_at!==r.updated_at))S.pub.changedAt=Date.now();
  pubCache=new Map(all.map(r=>[r.id,r]));
  S.pub.rows=all.filter(r=>r.id!==SCHEDULE_ID);
  S.pub.schedule=scheduleOf(all);
  S.pub.err='';if(!heeds(S.pub.mode))S.pub.okAt=Date.now();
 }catch(err){S.pub.err=err.message;S.pub.rows??=[];S.pub.schedule??=null}
 if(!S.pub.paused)S.pub.at=Date.now();pubBusy=false;
 const r=route();
 if(oldRows&&!S.pub.err){try{showMoments(momentsBetween(oldRows,VW.snaps()))}catch{}}
 const sync=$('#vsync');if(sync)sync.dataset.state=S.pub.err?'error':S.pub.paused?'idle':'live';
 if(first||oldErr!==S.pub.err||heeds(oldMode)!==heeds(S.pub.mode)){paint(r);return}
 if(VW.sigOf()===oldSig)return;
 badge();
 if(!VW.patch(r.page,r.arg,prev))paint(r);
}
setInterval(()=>{const a=$('#vago');if(a)a.textContent=VW.ago(S.pub.at);VW.tickCountdowns()},1000);
/* Ask for the score as often as the page and the audience call for (live-pace.js). */
let lastPoll=0;
const hot=r=>r.page==='live'||r.page==='led'||r.page==='match'&&VW.isLiveId(r.arg);
setInterval(()=>{if(document.hidden||!navigator.onLine)return;const r=route();
 const want=paceMs({loaded:S.pub.rows!==null,mode:heeds(S.pub.mode)||S.pub.mode==='slow'?S.pub.mode:feedBackup()?'slow':'auto',hot:VW.liveCount()>0&&hot(r),led:r.page==='led',ground:loggedIn()&&isScorerRole(),online:P.online,since:Date.now()-(S.pub.changedAt||0)});
 if(Date.now()-lastPoll<want-400)return;refreshPub()},1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshPub()});
addEventListener('phccl:refresh',refreshPub);
addEventListener('phccl:repaint',()=>render());
addEventListener('pagehide',rememberPlace);

/* ---------- taps ---------- */
const A={
 ...makeViewerActions({notice,swapTab}),
 retrypub(){dispatchEvent(new CustomEvent('phccl:refresh'))},
 langtoggle(){setLang(getLang()==='hi'?'en':'hi');location.reload()},
 themetoggle(){const cur=document.documentElement.dataset.theme;localStorage.setItem('phccl-theme',cur==='dark'?'light':'dark');applyTheme()},
 toviewer(){location.hash='#/v/live'},
};
document.addEventListener('input',e=>{if(e.target.dataset?.input==='vq'){S.pub.q=e.target.value;render()}});
document.addEventListener('click',e=>{const c=e.target.closest('[data-vt]');if(c){S.vtId=c.dataset.vt;c.style.viewTransitionName='vt-card'}},true);
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el||el.disabled||el.dataset.busy)return;const fn=A[el.dataset.act];if(!fn)return;
 const fail=err=>{console.error(err);notice(err.message||'Something went wrong','bad')};
 const p=Promise.resolve(fn(el));
 const t=setTimeout(()=>{el.dataset.busy='1';el.setAttribute('aria-busy','true')},140);
 p.catch(fail).finally(()=>{clearTimeout(t);if(el.isConnected){delete el.dataset.busy;el.removeAttribute('aria-busy')}})});
addEventListener('pointermove',e=>{const c=e.target.closest?.('.vcard,.card,.mc');if(!c)return;const r=c.getBoundingClientRect();c.style.setProperty('--mx',(e.clientX-r.left)+'px');c.style.setProperty('--my',(e.clientY-r.top)+'px')},{passive:true});
addEventListener('hashchange',()=>{
 if(!isViewerHash(location.hash)){location.reload();return}   // leaving the spectator pages: reload so boot.js loads the full app
 render()});
addEventListener('online',render);addEventListener('offline',render);
initInstall(()=>true);

/* ---------- start ---------- */
async function start(){
 if(getLang()==='hi'){   // Hindi is opt-in: its phrase tables and commentary writer are only fetched now
  const [i18n,hc]=await Promise.all([import('./i18n.js'),import('./hindi-commentary.js')]);
  HOOKS.commentary=hc.snapLineHi;i18n.initI18n();
 }else{document.documentElement.lang='en-IN';document.querySelectorAll('[data-act=langtoggle]').forEach(b=>{b.textContent='हिं';b.setAttribute('aria-label','हिंदी में देखें')})}
 startReminders({notice});FX.init();TOUCH.init();restoreSession();load();applyTheme();render();
 if('serviceWorker'in navigator&&location.protocol!=='file:'){watchUpdates();navigator.serviceWorker.register('./sw.js').catch(()=>{})}
}
start();
