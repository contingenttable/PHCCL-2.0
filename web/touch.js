/* local — touch layer. Progressive enhancement; scoring works without it.
   1 · instant press state (no waiting for :active / click)   2 · haptics per control type
   3 · double-tap guard on scoring buttons (a bounced tap can never score two balls)
   4 · swipe-down to dismiss bottom sheets   5 · swipe left/right between viewer tabs
   6 · pull-to-refresh in the viewer arena. */
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz=p=>{try{navigator.vibrate?.(p)}catch{}};

/* ---- pure decision helpers (unit-tested) ---- */
export const TABS=['live','stats'];
export const SUBTABS=['live','recent','upcoming']; // sub-tabs inside the Live page
export function swipeIntent(dx,dy,ms,{min=72,ratio=1.8,maxMs=1200}={}){
 if(ms>maxMs||Math.abs(dx)<min||Math.abs(dx)<Math.abs(dy)*ratio)return 0;return dx<0?1:-1; // 1 = next tab, -1 = previous
}
export const nextTab=(page,dir)=>{const i=TABS.indexOf(page);if(i<0)return null;const j=i+dir;return j<0||j>=TABS.length?null:TABS[j]};
/* Swipe on the Live page walks Live → Recent → Upcoming, then on to Stats (and back). Returns {sub} to switch a sub-tab, {page} to change page, or null. */
export function nextView(page,sub,dir){
 if(page==='live'){const j=Math.max(0,SUBTABS.indexOf(sub))+dir;return j<0?null:j>=SUBTABS.length?{page:'stats'}:{sub:SUBTABS[j]}}
 if(page==='stats'&&dir<0)return{page:'live'};
 return null;
}
export const sheetShouldClose=(dy,ms)=>dy>110||(dy>40&&dy/Math.max(ms,1)>.6);
export const pullProgress=dy=>Math.min(1,Math.max(0,dy)/90);

/* ---- 1 + 2 · press feedback + haptics ---- */
const PRESS='.btn,.pk,.padb,.opt,.pick,.icon-btn,.ni,.vn,.vrow,.lcard,.ccard,.seg button,.vseg button';
let held=null;
const hap=el=>el.classList.contains('wk')?[18,40,18]:(el.classList.contains('six')||el.classList.contains('four'))?[12,30,12]:el.classList.contains('padb')?10:6;
function down(e){
 if(e.pointerType==='mouse'&&e.button!==0)return;
 const el=e.target.closest?.(PRESS);if(!el||el.disabled||el.classList.contains('locked'))return;
 held=el;el.classList.add('pressed');if(e.pointerType!=='mouse')buzz(hap(el));
}
function up(){if(held){held.classList.remove('pressed');held=null}}

/* ---- 3 · double-tap guard ---- */
const SCORE='[data-act="run"],[data-act="extra"],[data-act="wicket"],[data-act="overthrow"],[data-act="undo"],[data-act="swap"]';
let lastScore=0;
function guard(e){
 const b=e.target.closest?.(SCORE);if(!b)return;
 const n=performance.now();
 if(n-lastScore<320){e.stopImmediatePropagation();e.preventDefault();return} // second tap of a bounce: swallow
 lastScore=n;
}

/* ---- 4 · bottom sheet drag ---- */
let drag=null;
function sheetDown(e){
 if(e.pointerType==='mouse')return;
 const h=e.target.closest?.('.sheet .grab,.sheet .sheet-head');if(!h||e.target.closest('button'))return;
 const sh=h.closest('.sheet'),wrap=h.closest('.sheet-wrap');if(!sh||!wrap)return;
 drag={sh,wrap,y:e.clientY,t:performance.now(),dy:0,id:e.pointerId,h};
 try{h.setPointerCapture(e.pointerId)}catch{}sh.style.transition='none';
}
function sheetMove(e){
 if(!drag||e.pointerId!==drag.id)return;
 drag.dy=Math.max(0,e.clientY-drag.y);
 drag.sh.style.transform=`translateY(${drag.dy}px)`;
 const bg=drag.wrap.querySelector('.sheet-bg');if(bg)bg.style.opacity=String(Math.max(.15,1-drag.dy/380));
}
function sheetUp(e){
 if(!drag||e.pointerId!==drag.id)return;
 const{sh,wrap,dy,t}=drag;drag=null;
 if(sheetShouldClose(dy,performance.now()-t)){
  sh.style.transition='transform .17s ease-out';sh.style.transform='translateY(110%)';buzz(8);
  wrap.querySelector('[data-close]')?.click();
 }else{
  sh.style.transition=reduced()?'none':'transform .32s cubic-bezier(.34,1.56,.64,1)';sh.style.transform='';
  const bg=wrap.querySelector('.sheet-bg');if(bg)bg.style.opacity='';
 }
}

/* ---- 5 + 6 · viewer gestures (touch events keep firing while the browser scrolls) ---- */
const NOSWIPE='.car,.tscroll,input,textarea,select,[data-noswipe],.sheet-wrap';
let g=null,ptr=null;
const viewerPage=()=>{if(document.body.dataset.mode!=='viewer')return null;const p=(location.hash.replace(/^#\/?/,'')||'v/live').split('/');if(p[0]==='v'&&['recent','upcoming'].includes(p[1]))return'live';return p[0]==='v'&&TABS.includes(p[1]||'live')?(p[1]||'live'):p[0]==='live'?'live':null};
function indicator(){
 if(ptr)return ptr;
 ptr=document.createElement('div');ptr.className='ptr';ptr.setAttribute('aria-hidden','true');
 ptr.innerHTML='<svg viewBox="0 0 64 64"><use href="#tball"/></svg>';document.body.appendChild(ptr);return ptr;
}
function ts(e){
 if(e.touches.length!==1){g=null;return}
 const t=e.touches[0];
 g={x:t.clientX,y:t.clientY,t:performance.now(),dx:0,dy:0,mode:'',top:scrollY<=0,free:!e.target.closest(NOSWIPE),pull:false};
}
function tm(e){
 if(!g)return;const t=e.touches[0];g.dx=t.clientX-g.x;g.dy=t.clientY-g.y;
 if(!g.mode&&(Math.abs(g.dx)>10||Math.abs(g.dy)>10))g.mode=Math.abs(g.dx)>Math.abs(g.dy)*1.4?'h':'v';
 if(g.mode==='v'&&g.free&&g.top&&scrollY<=0&&g.dy>0&&viewerPage()&&!reduced()){
  g.pull=true;const el=indicator(),p=pullProgress(g.dy);
  el.classList.add('on','drag');el.style.transform=`translateY(${Math.min(g.dy*.5,64)}px) scale(${.6+p*.4}) rotate(${g.dy*3}deg)`;
  if(p>=1&&!g.armed){g.armed=true;buzz(10)}if(p<1)g.armed=false;
 }
}
function te(){
 if(!g)return;const s=g;g=null;
 if(s.pull&&ptr){
  ptr.classList.remove('drag');
  if(pullProgress(s.dy)>=1){ptr.style.transform='translateY(48px) scale(1)';ptr.classList.add('spin');dispatchEvent(new CustomEvent('phccl:refresh'));
   setTimeout(()=>{ptr.classList.remove('spin','on');ptr.style.transform=''},900)}
  else{ptr.classList.remove('on');ptr.style.transform=''}
  return;
 }
 if(s.mode!=='h'||!s.free)return;
 const page=viewerPage();if(!page)return;
 const d=swipeIntent(s.dx,s.dy,performance.now()-s.t);if(!d)return;
 const cur=document.querySelector('#view .seg [data-act="vtab"][aria-selected="true"]')?.dataset.v,nv=nextView(page,cur,d);
 if(!nv)return;buzz(8);
 if(nv.sub)document.querySelector(`#view .seg [data-act="vtab"][data-v="${nv.sub}"]`)?.click();else location.hash='#/v/'+nv.page;
}

export function init(){
 addEventListener('pointerdown',down,{passive:true});
 addEventListener('pointerup',up,{passive:true});addEventListener('pointercancel',up,{passive:true});
 addEventListener('scroll',up,{passive:true,capture:true});
 document.addEventListener('click',guard,true);
 document.addEventListener('pointerdown',sheetDown,{passive:true});
 document.addEventListener('pointermove',sheetMove,{passive:true});
 document.addEventListener('pointerup',sheetUp,{passive:true});document.addEventListener('pointercancel',sheetUp,{passive:true});
 document.addEventListener('touchstart',ts,{passive:true});document.addEventListener('touchmove',tm,{passive:true});
 document.addEventListener('touchend',te,{passive:true});document.addEventListener('touchcancel',()=>{g=null;if(ptr){ptr.classList.remove('on','drag','spin');ptr.style.transform=''}},{passive:true});
}
