/* lux-pro.js — behaviour for the scoring console + live viewer finish (see lux-pro.css). Pure progressive enhancement:
   nothing here is needed to score or follow a match, nothing is inline (CSP-safe), motion respects prefers-reduced-motion. */
import {fx as FX} from './fx.js';
import {eventOf,decideEvent,EVENT_TEXT} from './lux-math.js';

const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const view=()=>document.getElementById('view');
const buzz=p=>{try{navigator.vibrate?.(p)}catch{}};
const SAY={six:'Six!',four:'Four!',wicket:'Wicket!'};

/* polite screen-reader announcement (the visual banner is aria-hidden) */
function announce(text){
 let r=document.getElementById('pxLive');
 if(!r){r=document.createElement('div');r.id='pxLive';r.className='px-sr';r.setAttribute('aria-live','polite');r.setAttribute('role','status');document.body.append(r)}
 r.textContent='';setTimeout(()=>{r.textContent=text},40);
}

/* Banner + colour wash + shake/pop on a board / live card / match hero. */
export function react(el,ev){
 if(!el||!ev||ev==='run')return;
 const clear=()=>{el.classList.remove('ev-four','ev-six','ev-wicket');el.querySelectorAll(':scope>.px-ev,:scope>.px-wash').forEach(n=>n.remove())};
 clear();void el.offsetWidth;el.classList.add('ev-'+ev);
 if(!reduced()){
  const w=document.createElement('i');w.className='px-wash '+ev;w.setAttribute('aria-hidden','true');
  const b=document.createElement('b');b.className='px-ev '+ev;b.setAttribute('aria-hidden','true');b.textContent=EVENT_TEXT[ev];
  el.append(w,b);
 }
 clearTimeout(el._pxT);el._pxT=setTimeout(clear,3200);
}

/* A banner is only for what the person in front of this screen just did (or, on the viewer, for one fresh delivery):
   anything that arrives without a recent tap — cloud sync from another device, a re-opened page — updates silently. */
let lastTouch=0;
const touched=()=>Date.now()-lastTouch<5000;

/* ── Scorer ── */
const lastScore=new Map();
function scoreBoard(){
 const b=view()?.querySelector('.board[data-mid]');if(!b)return;
 const t=b.querySelector('#scoreTotal');if(!t)return;
 const m=/(\d+)\D+(\d+)/.exec(t.textContent||'');if(!m)return;
 const key=b.dataset.mid+':'+b.dataset.ri,now={r:+m[1],w:+m[2]},ev=eventOf(lastScore.get(key),now,b.dataset.lev);
 lastScore.set(key,now);
 if(!ev||!touched())return;
 if(ev==='run'){t.classList.add('px-tick');return}
 react(b,ev);announce(`${SAY[ev]} ${now.r} for ${now.w}`);
 if(ev==='six')buzz([30,40,30]);if(ev==='wicket')buzz([70,40,70]);
}

/* ── Viewer: one hidden delivery marker per live innings ── */
const seenNb=new Map();
function viewerBalls(){
 view()?.querySelectorAll('[data-k$=":nb"]').forEach(el=>{
  const b=el.firstElementChild;if(!b)return;
  const id=el.dataset.k.slice(0,-3),nb=+b.dataset.nb,ev=decideEvent(seenNb.get(id),nb,b.dataset.ev);
  seenNb.set(id,nb);
  if(!ev)return;
  const card=el.closest('[data-live]');if(!card)return;
  react(card,ev);if(ev==='six'&&card.classList.contains('lcard'))FX.burstAt?.(card);
  announce(`${card.querySelector('.lc-team.cur .lc-name,.vm-t b')?.textContent||'Live match'}: ${SAY[ev]}`);
 });
}
function orbs(){
 if(reduced())return;
 view()?.querySelectorAll('.lcard,.vt-hero[data-live]').forEach(c=>{
  if(c.querySelector(':scope>.px-orbs'))return;
  const o=document.createElement('span');o.className='px-orbs';o.setAttribute('aria-hidden','true');
  o.innerHTML=Array.from({length:3},(_,k)=>`<i style="left:${16+k*32}%;--s:${12+(k%3)*5}px;--t:${8+k*1.7}s;--d:-${k*2.1}s;--dx:${k%2?-26:26}px"></i>`).join('');
  c.prepend(o);
 });
}

/* ── Keypad: physical press + haptics ── */
function pressDown(e){
 lastTouch=Date.now();
 const k=e.target.closest?.('.padb');if(!k||k.closest('.locked'))return;
 k.classList.add('px-hit');buzz(k.classList.contains('wk')?[40,30,40]:k.classList.contains('six')?[25,20,25]:10);
 const off=()=>k.classList.remove('px-hit');k.addEventListener('pointerup',off,{once:true});k.addEventListener('pointercancel',off,{once:true});k.addEventListener('pointerleave',off,{once:true});setTimeout(off,260);
}

let started=false;
export function initLuxPro(){
 if(started||typeof document==='undefined')return;started=true;
 document.addEventListener('pointerdown',pressDown,{passive:true,capture:true});
 document.addEventListener('keydown',()=>{lastTouch=Date.now()},{passive:true,capture:true});
 addEventListener('hashchange',()=>{lastScore.clear();seenNb.clear()});
 const own=n=>n.classList?.contains('px-ev')||n.classList?.contains('px-wash')||n.classList?.contains('px-orbs');
 const mo=new MutationObserver(recs=>{
  if(recs.some(r=>[...r.addedNodes].some(n=>!own(n)))){scoreBoard();viewerBalls();orbs()}
 });
 const go=()=>{const v=view();if(v){mo.observe(v,{childList:true,subtree:true});scoreBoard();viewerBalls();orbs()}};
 document.readyState==='loading'?document.addEventListener('DOMContentLoaded',go):go();
}
initLuxPro();
