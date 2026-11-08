/* lux-pro.js — behaviour for the scoring console + live viewer finish (see lux-pro.css). Pure progressive enhancement:
   nothing here is needed to score or follow a match, nothing is inline (CSP-safe), and motion respects prefers-reduced-motion. */
import {fx as FX} from './fx.js';
import {eventOf,EVENT_TEXT} from './lux-math.js';

const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const view=()=>document.getElementById('view');
const buzz=p=>{try{navigator.vibrate?.(p)}catch{}};

/* Banner + colour wash + shake/pop on a board / live card / match hero. */
export function react(el,ev){
 if(!el||!ev||ev==='run')return;
 el.classList.remove('ev-four','ev-six','ev-wicket');el.querySelectorAll(':scope>.px-ev,:scope>.px-wash').forEach(n=>n.remove());
 void el.offsetWidth;el.classList.add('ev-'+ev);
 if(!reduced()){
  const w=document.createElement('i');w.className='px-wash '+ev;w.setAttribute('aria-hidden','true');
  const b=document.createElement('b');b.className='px-ev '+ev;b.setAttribute('aria-hidden','true');b.textContent=EVENT_TEXT[ev];
  el.append(w,b);
 }
 clearTimeout(el._pxT);el._pxT=setTimeout(()=>{el.classList.remove('ev-four','ev-six','ev-wicket');el.querySelectorAll(':scope>.px-ev,:scope>.px-wash').forEach(n=>n.remove())},1700);
}

/* ── Scorer: compare the board's score with the previous render of the same innings ── */
const lastScore=new Map();
function scoreBoard(){
 const b=view()?.querySelector('.board[data-mid]');if(!b)return;
 const t=b.querySelector('#scoreTotal');if(!t)return;
 const m=/(\d+)\D+(\d+)/.exec(t.textContent||'');if(!m)return;
 const key=b.dataset.mid+':'+b.dataset.ri,now={r:+m[1],w:+m[2]},ev=eventOf(lastScore.get(key),now);
 lastScore.set(key,now);
 if(ev==='run'){t.classList.add('px-tick')}
 else if(ev){react(b,ev);if(ev==='six')buzz([30,40,30]);if(ev==='wicket')buzz([70,40,70])}
}

/* ── Viewer: floating balls on live cards + score deltas from the rolling digits ── */
function orbs(){
 view()?.querySelectorAll('.lcard,.vt-hero[data-live]').forEach(c=>{
  if(c.querySelector(':scope>.px-orbs')||reduced())return;
  const o=document.createElement('span');o.className='px-orbs';o.setAttribute('aria-hidden','true');
  o.innerHTML=Array.from({length:4},(_,k)=>`<i style="left:${12+k*24}%;--s:${12+(k%3)*5}px;--t:${8+k*1.7}s;--d:-${k*2.1}s;--dx:${k%2?-26:26}px"></i>`).join('');
  c.prepend(o);
 });
}
const pend=new Map();let pendT=0;
function rollChange(el,old){
 const k=el.dataset.k||'',m=/^(.+):(\d+):([rw])$/.exec(k);if(!m||old==null)return;
 const d=(+el.dataset.roll)-(+old);if(!(d>0))return;
 const p=pend.get(m[1])||{r:0,w:0};m[3]==='r'?p.r+=d:p.w+=d;pend.set(m[1],p);
 clearTimeout(pendT);pendT=setTimeout(flush,60);
}
function flush(){
 for(const [id,p] of pend){
  const ev=eventOf({r:0,w:0},{r:p.r,w:p.w});if(!ev)continue;
  document.querySelectorAll(`[data-live="${CSS.escape(id)}"]`).forEach(el=>{react(el,ev);if(ev==='six'&&el.classList.contains('lcard'))FX.burstAt?.(el)});
 }
 pend.clear();
}

/* ── Keypad: physical press + haptics ── */
function pressDown(e){
 const k=e.target.closest?.('.padb');if(!k||k.closest('.locked'))return;
 k.classList.add('px-hit');buzz(k.classList.contains('wk')?[40,30,40]:k.classList.contains('six')?[25,20,25]:10);
 const off=()=>k.classList.remove('px-hit');k.addEventListener('pointerup',off,{once:true});k.addEventListener('pointercancel',off,{once:true});k.addEventListener('pointerleave',off,{once:true});setTimeout(off,260);
}

let started=false;
export function initLuxPro(){
 if(started||typeof document==='undefined')return;started=true;
 document.addEventListener('pointerdown',pressDown,{passive:true});
 const mo=new MutationObserver(recs=>{
  let dom=false;
  for(const r of recs){
   if(r.type==='attributes'&&r.attributeName==='data-roll')rollChange(r.target,r.oldValue);
   else if(r.type==='childList'&&![...r.addedNodes].every(n=>n.classList?.contains('px-ev')||n.classList?.contains('px-wash')||n.classList?.contains('px-orbs')))dom=true;
  }
  if(dom){scoreBoard();orbs()}
 });
 const go=()=>{const v=view();if(v){mo.observe(v,{childList:true,subtree:true,attributes:true,attributeFilter:['data-roll'],attributeOldValue:true});scoreBoard();orbs()}};
 document.readyState==='loading'?document.addEventListener('DOMContentLoaded',go):go();
}
initLuxPro();
