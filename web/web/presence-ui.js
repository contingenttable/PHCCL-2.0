/* Live audience — UI. A glass "watching now" pill in the header (count rolls, dot pulses) that opens a popover with the
   big number, a sparkline of the last few minutes, a per-page breakdown, this-match watchers and today's peak.
   Every dynamic value is escaped / clamped; nothing here can run user content. */
import {esc,icon} from './util.js';
import {P,subscribe,setMode,touch,stale,pageKey} from './presence.js';
import {cloudReady,loggedIn} from './cloud.js';

let pill,pop,open=false,shown=0,raf=0,mounted=false,staffView=false;
const reduce=()=>matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const fmt=n=>n>=10000?(n/1000).toFixed(n>=100000?0:1).replace(/\.0$/,'')+'k':String(n);
const ago=at=>{const s=Math.max(0,Math.round((Date.now()-at)/1000));return s<5?'just now':s<60?`${s}s ago`:`${Math.round(s/60)}m ago`};

const ROWS=[['live','Live scores','radio'],['recent','Recent matches','list'],['stats','Statistics','chart']];
function spark(h){
 const pts=h.length>1?h:[{n:h[0]?.n||0},{n:h[0]?.n||0}],max=Math.max(1,...pts.map(p=>p.n)),W=252,H=54,px=i=>(i/(pts.length-1))*W,py=n=>H-4-(n/max)*(H-12);
 const d=pts.map((p,i)=>`${i?'L':'M'}${px(i).toFixed(1)} ${py(p.n).toFixed(1)}`).join(' ');
 return `<svg class="pp-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Audience over the last few minutes"><defs><linearGradient id="ppg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".38"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="${d} L${W} ${H} L0 ${H} Z" fill="url(#ppg)"/><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><circle cx="${px(pts.length-1).toFixed(1)}" cy="${py(pts.at(-1).n).toFixed(1)}" r="3.6" fill="currentColor"/></svg>`;
}
function popHtml(){
 const n=P.online||0,by=P.by,matches=Object.entries(by).filter(([k])=>k.startsWith('match:')).reduce((a,[,v])=>a+v,0);
 const rows=[...ROWS.map(([k,l,ic])=>[l,by[k]||0,ic]),['Match pages',matches,'ball'],['Other',by.other||0,'users']];
 const cur=pageKey(),here=cur.startsWith('match:')?by[cur]||0:0;
 const delta=P.prev==null?0:n-P.prev;
 return `<header class="pp-h"><span class="eyebrow">Live audience</span><span class="chip live chip-xs">LIVE</span></header>
  <div class="pp-big"><b>${fmt(n)}</b><span>watching right now${delta?` <em class="${delta>0?'up':'dn'}">${delta>0?'▲':'▼'} ${Math.abs(delta)}</em>`:''}</span></div>
  ${spark(P.history)}
  ${here?`<div class="pp-here">${icon('eye')}<span><b>${here}</b> watching this match</span></div>`:''}
  <ul class="pp-rows">${rows.map(([l,v,ic])=>`<li><span class="pp-rl">${icon(ic)}${esc(l)}</span><span class="pp-bar"><i style="width:${n?Math.round(v/n*100):0}%"></i></span><b>${v}</b></li>`).join('')}</ul>
  <footer class="pp-f"><span>${icon('star')}Peak today <b>${fmt(P.peak)}</b></span><span>${stale()?'Reconnecting…':'Updated '+esc(ago(P.at))}</span></footer>
  <p class="pp-priv">${icon('lock')}Anonymous count — no names, no IP addresses stored.</p>`;
}
function tween(to){
 cancelAnimationFrame(raf);const from=shown,t0=performance.now(),el=pill.querySelector('.pres-n');
 if(reduce()||from===to){shown=to;el.textContent=fmt(to);return}
 const step=t=>{const k=Math.min(1,(t-t0)/450),e=1-Math.pow(1-k,3);shown=Math.round(from+(to-from)*e);el.textContent=fmt(shown);if(k<1)raf=requestAnimationFrame(step);else shown=to};
 raf=requestAnimationFrame(step);
}
function paint(){
 if(!pill)return;
 const ok=P.mode!=='off'&&P.online!=null;
 pill.hidden=!ok;if(!ok){close();return}
 const n=P.online;pill.dataset.stale=stale()?'1':'0';
 pill.setAttribute('aria-label',`${n} ${n===1?'person':'people'} watching now`);
 if(n!==shown){tween(n);if(!reduce()){pill.classList.remove('bump');void pill.offsetWidth;pill.classList.add('bump')}}
 if(open)pop.innerHTML=popHtml();
}
function place(){const host=document.querySelector(staffView?'.top-r':'.vtop-r');if(host&&pill.parentElement!==host)host.prepend(pill)}
function close(){if(!open)return;open=false;pop.hidden=true;pill.setAttribute('aria-expanded','false')}
function toggle(){
 if(open)return close();
 open=true;pop.innerHTML=popHtml();pop.hidden=false;pill.setAttribute('aria-expanded','true');
 const r=pill.getBoundingClientRect();pop.style.setProperty('--py',Math.round(r.bottom+8)+'px');
}
export function mountPresence(){
 if(mounted)return;mounted=true;
 pill=document.createElement('button');pill.type='button';pill.className='pres-pill';pill.hidden=true;pill.setAttribute('aria-haspopup','dialog');pill.setAttribute('aria-expanded','false');
 pill.innerHTML=`<i class="pres-dot" aria-hidden="true"></i><b class="pres-n">0</b><span class="pres-l">watching</span>`;
 pop=document.createElement('div');pop.className='pres-pop';pop.hidden=true;pop.setAttribute('role','dialog');pop.setAttribute('aria-label','Live audience');
 document.body.appendChild(pop);
 pill.onclick=e=>{e.stopPropagation();toggle()};
 document.addEventListener('click',e=>{if(open&&!pop.contains(e.target)&&!pill.contains(e.target))close()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&open){close();pill.focus()}});
 addEventListener('resize',close);
 subscribe(paint);setInterval(()=>{if(open&&!document.hidden)pop.innerHTML=popHtml()},5000);
}
/* called after every render(): decide which mode this screen needs and move the pill into the right header */
export function presenceRoute(mode){
 mountPresence();
 staffView=mode==='scorer';
 const want=!cloudReady()?'off':mode==='viewer'?'watch':(mode==='scorer'&&loggedIn())?'read':'off';
 setMode(want);if(want!=='off'){place();touch()}
 paint();
}
