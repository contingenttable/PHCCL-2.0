/* celestial.js (rev 3.0) — presentation-only delight layer. No data access, no business logic.
   1  Intro "gates of heaven" (once per session)   2  Stardust canvas with pointer parallax + glow
   3  Tap sparkles                                 4  Confetti for SIX / FOUR, ruby flash for a wicket
   Off for prefers-reduced-motion and data-fx=lite; pauses when the tab is hidden. */
const mq=matchMedia('(prefers-reduced-motion: reduce)');
const off=()=>mq.matches||document.documentElement.dataset.fx==='lite';
const fine=matchMedia('(hover:hover) and (pointer:fine)');
const isLight=()=>document.documentElement.dataset.theme==='light';
const $=(t,c,h)=>{const e=document.createElement(t);if(c)e.className=c;if(h)e.innerHTML=h;return e};

/* 1 · intro */
function gate(){
 try{if(off()||sessionStorage.getItem('cel-seen'))return;sessionStorage.setItem('cel-seen','1')}catch{return}
 const g=$('div','', '<div class="rays"></div><div class="orb"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#tball"/></svg><b>PHCCL</b><i>Premier Hindi Cricket Club League</i></div>');
 g.id='celGate';g.setAttribute('aria-hidden','true');document.body.appendChild(g);setTimeout(()=>g.remove(),2400);
}

/* 2 + 4 · one canvas for ambient dust, a second for celebration pieces */
let dust,dctx,fxc,fctx,W=0,H=0,dpr=1,parts=[],bits=[],mx=.5,my=.3,raf=0,last=0,sprite;
function mkSprite(rgb){const s=document.createElement('canvas');s.width=s.height=48;const c=s.getContext('2d'),g=c.createRadialGradient(24,24,0,24,24,24);
 g.addColorStop(0,`rgba(${rgb},1)`);g.addColorStop(.25,`rgba(${rgb},.55)`);g.addColorStop(1,`rgba(${rgb},0)`);c.fillStyle=g;c.fillRect(0,0,48,48);return s}
const SPR={dark:null,light:null};
function size(){dpr=Math.min(1.5,devicePixelRatio||1);W=innerWidth;H=innerHeight;for(const c of [dust,fxc]){c.width=W*dpr;c.height=H*dpr}dctx.setTransform(dpr,0,0,dpr,0,0);fctx.setTransform(dpr,0,0,dpr,0,0);
 const n=Math.round(Math.min(48,Math.max(16,W*H/26000)));while(parts.length<n)parts.push(seed());parts.length=n}
const seed=(top)=>({x:Math.random()*W,y:top?H+10:Math.random()*H,z:.3+Math.random()*.9,vy:.12+Math.random()*.3,dx:(Math.random()-.5)*.12,ph:Math.random()*6.28,tw:.6+Math.random()*1.6});
function frame(t){
 raf=requestAnimationFrame(frame);if(document.hidden||off())return;if(t-last<24)return;const dt=Math.min(50,t-last||16);last=t;
 const dk=!isLight(),sp=SPR[dk?'dark':'light']||(SPR[dk?'dark':'light']=mkSprite(dk?'255,226,150':'196,146,40'));
 dctx.clearRect(0,0,W,H);
 if(fine.matches){const g=dctx.createRadialGradient(mx*W,my*H,0,mx*W,my*H,260);g.addColorStop(0,dk?'rgba(243,210,122,.09)':'rgba(215,165,59,.12)');g.addColorStop(1,'rgba(243,210,122,0)');dctx.fillStyle=g;dctx.fillRect(0,0,W,H)}
 for(const p of parts){p.y-=p.vy*p.z*dt*.06;p.x+=p.dx*dt*.06;if(p.y<-12){Object.assign(p,seed(true))}if(p.x<-10)p.x=W+10;if(p.x>W+10)p.x=-10;
  const a=(.3+.7*Math.abs(Math.sin(t/1000*p.tw+p.ph)))*(dk?1:.7),r=6+p.z*13,ox=(mx-.5)*p.z*26,oy=(my-.5)*p.z*18;
  dctx.globalAlpha=a*p.z;dctx.drawImage(sp,p.x+ox-r/2,p.y+oy-r/2,r,r)}
 dctx.globalAlpha=1;
 fctx.clearRect(0,0,W,H);
 if(bits.length){for(const b of bits){b.vy+=b.g*dt*.06;b.x+=b.vx*dt*.06;b.y+=b.vy*dt*.06;b.vx*=.995;b.r+=b.vr*dt*.06;b.life-=dt/1000}
  bits=bits.filter(b=>b.life>0&&b.y<H+30);
  for(const b of bits){fctx.save();fctx.globalAlpha=Math.min(1,b.life*1.6);fctx.translate(b.x,b.y);fctx.rotate(b.r);fctx.scale(1,Math.abs(Math.cos(b.r*1.7))*.8+.2);fctx.fillStyle=b.c;
   if(b.s)fctx.fillRect(-b.w/2,-b.h/2,b.w,b.h);else{fctx.beginPath();fctx.arc(0,0,b.w/2,0,6.28);fctx.fill()}fctx.restore()}}
}
const GOLD=['#fff4cf','#f3d27a','#d7a53b','#ffe9a0','#c8f169'],BLUE=['#ffffff','#7aa8ff','#b9d0ff','#c8f169'];
const GOLD_L=['#d7a53b','#b7861f','#f0c865','#8fd02a','#e0a020'],BLUE_L=['#3f7be0','#7aa8ff','#8fd02a','#b7861f'];
export function celebrate(kind='six',x=W/2,y=H*.42){
 if(off()||!fctx)return;const six=kind==='six',n=six?90:44,pal=isLight()?(six?GOLD_L:BLUE_L):(six?GOLD:BLUE);
 for(let i=0;i<n;i++){const a=Math.random()*6.28,v=(six?5:3.4)*(.35+Math.random());
  bits.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-(six?4:2),g:.16,r:Math.random()*6,vr:(Math.random()-.5)*.3,w:4+Math.random()*(six?7:4),h:3+Math.random()*5,s:Math.random()<.65,c:pal[i%pal.length],life:1.4+Math.random()*1.3})}
 if(bits.length>260)bits.splice(0,bits.length-260);
}

/* 3 · tap sparkles */
const SP_SEL='.btn,.ni,.vn,.pk,.padb,.icon-btn,.seg button,.vseg button,.chip[role=button]';
function sparkle(e){
 if(off()||!e.target.closest?.(SP_SEL)||document.querySelectorAll('.cel-sp').length>18)return;
 const pal=['#f3d27a','#fff4cf','#c8f169'];
 for(let i=0;i<6;i++){const s=$('i','cel-sp'),a=i/6*6.28+Math.random()*.6,d=22+Math.random()*26;
  s.style.cssText=`left:${e.clientX}px;top:${e.clientY}px;--dx:${Math.cos(a)*d}px;--dy:${Math.sin(a)*d}px;--c:${pal[i%3]};width:${8+Math.random()*6}px;height:${8+Math.random()*6}px`;
  document.body.appendChild(s);setTimeout(()=>s.remove(),800)}
}

/* 4 · reactions to the live event banners the scorer / viewer already render */
function watchEvents(){
 const root=document.getElementById('view');if(!root)return;
 new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes){
  if(n.nodeType!==1||!n.classList.contains('px-ev'))continue;
  const r=n.getBoundingClientRect(),x=r.left+r.width/2||innerWidth/2,y=r.top+r.height/2||innerHeight*.4;
  if(n.classList.contains('six'))celebrate('six',x,y);
  else if(n.classList.contains('four'))celebrate('four',x,y);
  else if(n.classList.contains('wicket')){const h=document.documentElement;h.classList.remove('cel-wicket');void h.offsetWidth;h.classList.add('cel-wicket');setTimeout(()=>h.classList.remove('cel-wicket'),750)}}
 }).observe(root,{childList:true,subtree:true});
}

function init(){
 gate();
 dust=$('canvas');dust.id='stardust';fxc=$('canvas');fxc.id='celFx';[dust,fxc].forEach(c=>c.setAttribute('aria-hidden','true'));
 const au=document.querySelector('.aurora');au?.after(dust)||document.body.prepend(dust);document.body.appendChild(fxc);
 dctx=dust.getContext('2d');fctx=fxc.getContext('2d');size();
 addEventListener('resize',()=>{clearTimeout(init.t);init.t=setTimeout(size,150)},{passive:true});
 addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;mx=e.clientX/W;my=e.clientY/H},{passive:true});
 addEventListener('pointerdown',sparkle,{passive:true});
 raf=requestAnimationFrame(frame);watchEvents();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
