/* luxe-max.js — pointer aura + card border-glow + performance tier. Presentation only; no data, nothing inline (CSP-safe).
   Tier: 'lite' on reduced-motion, data-saver, <=2 GB RAM or <=2 cores (override: localStorage 'phccl-fx' = 'lite' | 'full'). */
const mq=q=>matchMedia(q).matches;
let pref=null;try{pref=localStorage.getItem('phccl-fx')}catch{}
const weak=(navigator.deviceMemory&&navigator.deviceMemory<=2)||(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=2)||navigator.connection?.saveData;
const lite=pref==='lite'||(pref!=='full'&&(mq('(prefers-reduced-motion: reduce)')||weak));
document.documentElement.dataset.fx=lite?'lite':'full';

if(!lite&&mq('(hover:hover) and (pointer:fine)')){
 const aura=document.createElement('div');aura.className='lm-aura';aura.setAttribute('aria-hidden','true');document.body.appendChild(aura);
 let tx=innerWidth/2,ty=innerHeight/3,x=tx,y=ty,raf=0,card=null,cx=0,cy=0;
 const loop=()=>{x+=(tx-x)*.14;y+=(ty-y)*.14;aura.style.transform=`translate3d(${x}px,${y}px,0)`;
  raf=(Math.abs(tx-x)>.4||Math.abs(ty-y)>.4)?requestAnimationFrame(loop):0};
 const spot=()=>{if(card){const r=card.getBoundingClientRect();card.style.setProperty('--mx',cx-r.left+'px');card.style.setProperty('--my',cy-r.top+'px')}};
 addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;tx=e.clientX;ty=e.clientY;aura.classList.add('on');if(!raf)raf=requestAnimationFrame(loop);
  card=e.target.closest?.('.card')||null;cx=e.clientX;cy=e.clientY;spot()},{passive:true});
 document.addEventListener('pointerleave',()=>aura.classList.remove('on'));
}
