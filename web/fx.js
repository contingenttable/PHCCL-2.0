/* local rev 8 — effects layer. Pure progressive enhancement: nothing here is needed to score or watch a match,
   and every effect switches itself off for prefers-reduced-motion. No external assets (CSP-safe). */
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine=matchMedia('(hover:hover) and (pointer:fine)');

/* 1 · Ripple: a soft circle grows from the exact touch point of any button / key. */
function ripple(e){
 if(reduced())return;const t=e.target.closest?.('.btn,.pk,.padb,.opt,.pick,.icon-btn,.ni,.vn');if(!t||t.disabled)return;
 const r=t.getBoundingClientRect(),d=Math.max(r.width,r.height)*2.2,s=document.createElement('span');
 s.className='rip';s.style.cssText=`width:${d}px;height:${d}px;left:${e.clientX-r.left-d/2}px;top:${e.clientY-r.top-d/2}px`;
 if(getComputedStyle(t).position==='static')t.style.position='relative';
 t.classList.add('has-rip');t.appendChild(s);setTimeout(()=>s.remove(),700);
}

/* 2 · Tilt + glare on the sign-in card and match cards (mouse / trackpad only). */
let tiltEl=null;
function tilt(e){
 if(reduced()||!fine.matches)return;
 const c=e.target.closest?.('.gate-card,.lcard,.mc');
 if(tiltEl&&tiltEl!==c){tiltEl.style.removeProperty('--rx');tiltEl.style.removeProperty('--ry');tiltEl=null}
 if(!c)return;tiltEl=c;const r=c.getBoundingClientRect(),px=(e.clientX-r.left)/r.width-.5,py=(e.clientY-r.top)/r.height-.5,k=c.classList.contains('gate-card')?5:3;
 c.style.setProperty('--ry',(px*k).toFixed(2)+'deg');c.style.setProperty('--rx',(-py*k).toFixed(2)+'deg');
}

/* 3 · Magnetic primary buttons: they lean toward the pointer. */
function magnet(e){
 if(reduced()||!fine.matches)return;const b=e.target.closest?.('.btn.primary.lg,.btn.primary.pin-go');
 document.querySelectorAll('.btn.mag').forEach(x=>{if(x!==b){x.style.transform='';x.classList.remove('mag')}});
 if(!b)return;const r=b.getBoundingClientRect();b.classList.add('mag');
 b.style.transform=`translate(${((e.clientX-r.left)/r.width-.5)*8}px,${((e.clientY-r.top)/r.height-.5)*6}px)`;
}

/* 4 · Route progress line at the very top of the page. */
let bar,barT;
function progress(){
 if(reduced())return;bar??=Object.assign(document.createElement('i'),{className:'route-bar',ariaHidden:'true'});
 if(!bar.isConnected)document.body.appendChild(bar);
 bar.classList.remove('go');void bar.offsetWidth;bar.classList.add('go');clearTimeout(barT);barT=setTimeout(()=>bar.classList.remove('go'),900);
}

/* 5 · Tennis-ball confetti (canvas, ~2 s). big=true for match results, small for a six. */
let cv,ctx,parts=[],raf=0;
const COLORS=['#d6f23c','#f9ffbd','#34e5a0','#4d7cff','#a77bff','#ffd166','#ff5d7a'];
function loop(){
 ctx.clearRect(0,0,innerWidth,innerHeight);
 parts=parts.filter(p=>p.life>0&&p.y<innerHeight+40);
 for(const p of parts){
  p.vy+=p.g;p.vx*=.992;p.x+=p.vx;p.y+=p.vy;p.rot+=p.vr;p.life--;
  ctx.save();ctx.globalAlpha=Math.min(1,p.life/30);ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.fillStyle=p.c;
  if(p.ball){ctx.beginPath();ctx.arc(0,0,p.s,0,7);ctx.fill();ctx.strokeStyle='rgba(255,255,255,.85)';ctx.lineWidth=Math.max(1,p.s/5);
   ctx.beginPath();ctx.arc(-p.s*.9,0,p.s*.9,-1,1);ctx.stroke()}
  else ctx.fillRect(-p.s,-p.s/2.4,p.s*2,p.s/1.2);
  ctx.restore();
 }
 raf=parts.length?requestAnimationFrame(loop):0;if(!raf)ctx.clearRect(0,0,innerWidth,innerHeight);
}
export function burst({x=innerWidth/2,y=innerHeight*.42,big=false}={}){
 if(reduced())return;
 if(!cv){cv=document.createElement('canvas');cv.className='fx-canvas';cv.setAttribute('aria-hidden','true');document.body.appendChild(cv);ctx=cv.getContext('2d')}
 const dpr=Math.min(2,devicePixelRatio||1);cv.width=innerWidth*dpr;cv.height=innerHeight*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
 const n=big?110:34;
 for(let i=0;i<n;i++){const a=(big?Math.random()*Math.PI*2:-Math.PI/2+(Math.random()-.5)*1.8),v=(big?5+Math.random()*9:4+Math.random()*7);
  parts.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-(big?3:2),g:.22,s:3+Math.random()*(big?5:4),c:COLORS[i%COLORS.length],rot:Math.random()*6,vr:(Math.random()-.5)*.35,life:90+Math.random()*60,ball:i%4===0})}
 if(!raf)raf=requestAnimationFrame(loop);
}
export const burstAt=el=>{const r=el?.getBoundingClientRect?.();burst(r?{x:r.left+r.width/2,y:r.top+r.height/2}:{})};

/* 6 · Live numbers: a short flash when a value changes (viewer arena + scorer hero). */
export function pulse(el){if(!el||reduced())return;el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash')}

/* 7 · Floating score: "+4" rises from the tapped key and fades. */
const FLOAT={'0':'#9aa7bd','4':'#52a9ff','6':'#d6f23c',W:'#ff5d7a'};
export function floatAt(el,text,color){
 if(reduced()||!el?.getBoundingClientRect)return;
 const r=el.getBoundingClientRect(),n=document.createElement('span');
 n.className='fx-float';n.textContent=text;n.setAttribute('aria-hidden','true');
 n.style.cssText=`left:${r.left+r.width/2}px;top:${r.top+4}px;color:${color||FLOAT[String(text).replace('+','')]||'#34e5a0'}`;
 document.body.appendChild(n);setTimeout(()=>n.remove(),950);
}

/* 8 · Edge flash + micro-shake for the big moments (six / four / wicket). */
export function flash(kind){
 if(reduced())return;
 const n=document.createElement('div');n.className='fx-flash '+kind;n.setAttribute('aria-hidden','true');
 document.body.appendChild(n);setTimeout(()=>n.remove(),700);
 if(kind==='wicket'||kind==='six'){document.body.classList.remove('fx-shake');void document.body.offsetWidth;document.body.classList.add('fx-shake');setTimeout(()=>document.body.classList.remove('fx-shake'),420)}
}

export function init(){
 addEventListener('pointerdown',ripple,{passive:true});
 addEventListener('pointermove',e=>{tilt(e);magnet(e)},{passive:true});
 document.addEventListener('pointerleave',()=>{if(tiltEl){tiltEl.style.removeProperty('--rx');tiltEl.style.removeProperty('--ry')}},true);
}
export const fx={init,burst,burstAt,progress,pulse,floatAt,flash};
