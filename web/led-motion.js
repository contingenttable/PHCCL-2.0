/* Small movements on the LED scoreboard after each ball: the score rolls, the new ball drops in, batters change ends, the message turns over.
   The board is drawn afresh each time the score changes, so this compares the new board with what the last one showed and animates the difference.
   Nothing here is needed to read the board. Only transform and opacity move, so a TV stick can keep up. */
import {showLed} from './led-show.js';
import {cleanLogos} from './led-logo.js';
import {paint} from './led-sound.js';
const OUT='cubic-bezier(.16,1,.3,1)',BACK='cubic-bezier(.3,1.5,.5,1)';
const still=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const txt=el=>el?.textContent.trim()||'';
const read=root=>({key:root.dataset.id+'/'+root.dataset.state,scene:root.querySelector('.led-scene')?.dataset.k||'',status:txt(root.querySelector('.led-status')),
 teams:new Map([...root.querySelectorAll('.led-team')].map(t=>[txt(t.querySelector('.led-tn')),{score:txt(t.querySelector('.led-sc')),on:t.classList.contains('on'),pct:t.querySelector('.led-bar i')?.style.width||''}])),
 rows:new Map([...root.querySelectorAll('.led-p')].map(p=>[txt(p.querySelector('.led-n')),{top:p.offsetTop,score:txt(p.querySelector('b'))}])),
 stats:new Map([...root.querySelectorAll('.led-stats div')].map(d=>[txt(d.querySelector('small')),txt(d.querySelector('b'))])),
 balls:[...root.querySelectorAll('.led-b')].map(txt).join(' '),nb:root.querySelectorAll('.led-b').length});

/* Turn only the digits that changed. The old digit stays until `delay`, so after a full-screen moment the score is seen changing. */
export function rollDigits(el,from,to,delay,ms=700){
 const walk=[...el.childNodes].flatMap(n=>n.nodeType===3?[n]:n.nodeName==='I'?[n]:[]);let at=0;
 const [r0,w0]=from.split('/'),[r1,w1]=to.split('/');
 const old=[r0.padStart(r1.length,' ').slice(-r1.length),'/',(w0??'').padStart((w1??'').length,' ')].join('');
 for(const n of walk){const s=n.textContent;if(n.nodeType!==3){at+=s.length;continue}
  const f=document.createDocumentFragment();
  for(const c of s){const o=old[at++]??' ';if(c===o){f.append(c);continue}
   const d=document.createElement('span');d.className='led-d';const a=document.createElement('span'),b=document.createElement('span');a.textContent=o;a.setAttribute('aria-hidden','true');b.textContent=c;d.append(a,b);f.append(d);
   const t={duration:ms,delay,easing:OUT,fill:'both'};a.animate([{transform:'none'},{transform:'translateY(-105%)'}],t);b.animate([{transform:'translateY(105%)'},{transform:'none'}],t)}
  n.replaceWith(f)}
}
const pop=(el,delay,from='translateY(-60%) scale(.6)')=>el.animate([{opacity:0,transform:from},{opacity:1,transform:'none'}],{duration:520,delay,easing:BACK});

let last=null;
export function ledMotion(view){
 if(view?.querySelector('[data-ledlab]')){last=null;import('./led-lab.js').then(m=>m.mountLab(view)).catch(console.error);return}
 if(view?.querySelector('[data-sim]')){last=null;import('./led-panel.js').then(m=>{m.startSim();m.openPanel()}).catch(console.error);return}
 const root=view?.querySelector('.led-root[data-id]');if(!root){if(last||view)showLed(null);last=null;return}
 paint(root);cleanLogos(root);
 const now=read(root),was=last;last=now;
 const {left,strip}=showLed(root),m=left>0;
 if(still()||!root.animate)return;
 /* Under a moment the rest of the board changes at the instant the gold edge starts to leave (nothing is blanked before the moment covers it);
    the score itself turns a little later, in full view. */
 const wait=Math.max(0,left-700),turn=strip?500:Math.max(0,left-450);   /* a strip leaves the score in sight, so the score turns at once */
 if(!was||was.key!==now.key||was.scene!==now.scene){root.classList.add(m?'enter-scene':'enter');const sc=root.querySelector('.led-scene');if(m&&sc)sc.style.animation=`ledlate .01s ${wait}ms both`;root.style.setProperty('--wait',wait+'ms');return}
 for(const t of root.querySelectorAll('.led-team')){const n=now.teams.get(txt(t.querySelector('.led-tn'))),o=was.teams.get(txt(t.querySelector('.led-tn')));if(!o)continue;
  const sc=t.querySelector('.led-sc');
  if(o.on!==n.on)t.animate([{opacity:0,transform:`translateX(${n.on?30:-30}%)`},{opacity:1,transform:'none'}],{duration:900,delay:wait,easing:OUT});
  else if(o.score!==n.score&&/\//.test(o.score)&&/\//.test(n.score)){rollDigits(sc,o.score,n.score,turn);
   const add=parseInt(n.score)-parseInt(o.score);
   if(n.on&&add>0&&now.balls!==was.balls){const p=document.createElement('span');p.className='led-plus';p.textContent='+'+add;p.setAttribute('aria-hidden','true');t.append(p);
    p.animate([{opacity:0,transform:'translateY(60%)'},{opacity:1,transform:'none',offset:.18},{opacity:1,transform:'none',offset:.8},{opacity:0,transform:'translateY(-40%)'}],{duration:2400,delay:turn,easing:OUT,fill:'both'}).onfinish=()=>p.remove()}}
  const bar=t.querySelector('.led-bar i');if(bar&&o.pct&&o.pct!==n.pct&&parseFloat(n.pct))bar.animate([{transform:`scaleX(${parseFloat(o.pct)/parseFloat(n.pct)})`},{transform:'none'}],{duration:900,delay:wait,easing:OUT})}
 for(const p of root.querySelectorAll('.led-p')){const k=txt(p.querySelector('.led-n')),o=was.rows.get(k),n=now.rows.get(k);
  if(!o)p.animate([{opacity:0,transform:'translateX(-6%)'},{opacity:1,transform:'none'}],{duration:700,delay:wait,easing:OUT});
  else if(o.top!==n.top&&Math.abs(o.top-n.top)<innerHeight/4)p.animate([{transform:`translateY(${o.top-n.top}px)`},{transform:'none'}],{duration:800,delay:wait,easing:OUT})}
 for(const d of root.querySelectorAll('.led-stats div'))if(was.stats.has(txt(d.querySelector('small')))&&was.stats.get(txt(d.querySelector('small')))!==txt(d.querySelector('b')))d.querySelector('b').animate([{opacity:0,transform:'translateY(50%)'},{opacity:1,transform:'none'}],{duration:500,delay:wait,easing:OUT});
 if(now.balls!==was.balls){const b=[...root.querySelectorAll('.led-b')];if(now.nb>was.nb)b.slice(was.nb).forEach((x,i)=>pop(x,wait+i*90));else if(b.length)pop(b.at(-1),wait)}
 if(now.status!==was.status){const s=root.querySelector('.led-status span');s?.animate([{opacity:0,transform:'translateY(70%)'},{opacity:1,transform:'none'}],{duration:600,delay:wait,easing:OUT})}
}
