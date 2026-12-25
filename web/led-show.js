/* The show on top of the LED board: takes the moments that led-events.js finds, plays them one after another with picture and sound, and gets out of the way.
   It lives in its own layer outside #view, so the board underneath is redrawn with every ball as usual and the running animation never restarts.
   The pictures are led-gfx.js: finished pieces that CSS moves, the same on every machine and in every match, in the colours of the two teams. Nothing here writes to a match. */
import {EVENTS} from './ledfx/manifest.js';
import {LedQueue} from './led-queue.js';
import {takeFeed,tossEvent,xiEvents} from './led-events.js';
import {gfxHtml,pair,warmGfx} from './led-gfx.js';
import {led} from './led-settings.js';
import {logoOf,cleanLogos} from './led-logo.js';
import {play,hush,wake,setSound} from './led-sound.js';
import {esc,hue,initials} from './util.js';

const WIPE=840,COVER=400;
const still=()=>!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const q=new LedQueue();
let layer=null,ctx=null,cur=null,log=[],idle=0,ambient=0,busy=false;

/* ---------- the layer ---------- */
function build(){
 if(layer?.isConnected)return layer;
 layer=document.createElement('div');layer.className='led-show';layer.dataset.design=led().design;
 layer.innerHTML='<div class="ls-box" hidden><div class="ls-gfx" aria-hidden="true"></div><div class="ls-xi" hidden></div><div class="ls-bar"><div class="ls-cap" role="status"></div><div class="ls-bug" aria-hidden="true"></div></div></div><div class="ls-clip"><i class="ls-wipe" hidden></i></div>';
 document.body.append(layer);return layer;
}
const el=c=>layer.querySelector(c);

/* ---------- one moment ---------- */
/* the two sides: a did it with the bat (or won), b bowls. The opening keeps the order of the board */
const side=t=>{const l=logoOf(t.logo),name=t.name||'';return{name,initials:initials(name),src:l?.src||'',round:!!l?.round,hue:l?.hue??hue(name)}};
const sides=e=>{let [a,b]=(ctx?.teams||[]).map(side);const n=e.id==='face'?'':e.side||e.total?.[0]||ctx?.bug?.name;if(b&&n===b.name)[a,b]=[b,a];a||=side({});b||=side({});[a.c,b.c]=pair(a.hue,b.hue);return[a,b]};
const factHtml=e=>[...(e.facts||[]),...(e.pips&&e.id!=='maiden'?[['4','fours'],['6','sixes']].map(([p,l])=>[e.pips.filter(x=>x===p).length,l]).filter(([n])=>n):[])].map(([v,l])=>`<span class="ls-fact"><b>${esc(v)}</b>${l?` <span class="ls-s">${esc(l)}</span>`:''}</span>`).join('');
const capHtml=e=>`<div class="ls-who"><strong>${esc(e.name||e.word)}</strong>${e.note?`<span class="ls-s">${esc(e.note)}</span>`:''}</div>${factHtml(e)}`;
const bugHtml=b=>b?`${b.score?`<span class="ls-t">${esc(b.name)}</span><b>${esc(b.score)}</b><span class="ls-s">${esc(b.sub||'')}</span>`:`<span class="ls-t">${esc(b.name||'PHCCL')}</span>`}`:'';
const xiHtml=x=>`<ol>${x.names.map((n,i)=>`<li style="--i:${i}"><b>${i+1}</b><span>${esc(n)}</span>${n===x.captain?'<em>C</em>':''}${n===x.keeper?'<em>WK</em>':''}</li>`).join('')}</ol>`;
let shown='';
function bug(now){const b=layer&&el('.ls-bug'),h=bugHtml(ctx?.bug);if(!b||h===shown)return;if(!now&&cur&&!cur.told)return;shown=h;b.innerHTML=h;b.querySelector('b')?.animate?.([{opacity:0,transform:'translateY(45%)'},{opacity:1,transform:'none'}],{duration:420,easing:'cubic-bezier(.16,1,.3,1)'})}
const later=(ms,f)=>{const c=cur;c.timers.push(setTimeout(()=>{if(cur===c)f()},ms))};
function wipe(band,then){
 busy=true;const w=el('.ls-wipe');layer.classList.toggle('band',band);w.hidden=false;
 w.animate([{transform:'translateX(-101%)',easing:'cubic-bezier(.5,0,.3,1)'},{transform:'none',offset:.46},{transform:'none',offset:.52,easing:'cubic-bezier(.6,0,.4,1)'},{transform:'translateX(101%)'}],{duration:WIPE,fill:'both'}).finished.then(()=>{w.hidden=true}).catch(()=>{});
 setTimeout(()=>{busy=false;if(layer)then()},COVER);
}
function pump(){
 if(cur||busy||!layer||!led().anim)return;
 const e=q.next(Date.now());if(!e){rest();return}
 const def=EVENTS[e.id];if(!def)return pump();
 const c=cur={e,def,timers:[],began:Date.now(),told:false,ms:e.id==='countdown'?e.count*1000:def.ms},b=el('.ls-box');note(e.id);
 wipe(def.band&&(b.hidden||b.classList.contains('band')),()=>{
  if(cur!==c)return;const cap=el('.ls-cap'),xi=el('.ls-xi');b.hidden=false;b.classList.toggle('band',def.band);b.classList.toggle('full',!!def.full);b.classList.remove('told');cap.innerHTML='';xi.hidden=!e.xi;xi.innerHTML=e.xi?xiHtml(e.xi):'';
  if(!shown)bug(true);
  el('.ls-gfx').innerHTML=gfxHtml(e,...sides(e));c.t0=performance.now();play(e.id);
  later(def.cap,()=>{c.told=true;b.classList.add('told');cap.innerHTML=capHtml(e);bug(true)});later(c.ms,over);
 });
}
function clear(){if(layer){el('.ls-box').hidden=true;el('.ls-gfx').innerHTML=''}}
/* leave the screen: straight into the next moment if one waits, else back to the board */
function over(){
 if(!cur||cur.leaving)return;cur.leaving=true;const c=cur;
 if(q.size){done(c);pump();return}
 wipe(c.def.band,()=>{if(cur!==c)return;clear();done(c);pump()});
}
const done=c=>{c.timers.forEach(clearTimeout);if(cur===c){cur=null;q.now=null}};
function note(id){log.unshift({id,at:Date.now()});log.length=Math.min(log.length,30);dispatchEvent(new CustomEvent('phccl:ledlog'))}

/* ---------- before the match: the opening, always the same one and always first, then the toss and both teams once they are known; the last ten seconds are counted ---------- */
const TURN=75000;let counted=0;
function rest(){
 clearTimeout(idle);if(!layer||ctx?.state!=='soon')return;
 const s=ctx.snap||{},left=(ctx.startsAt||0)-Date.now();
 const wait=ambient?Math.max(400,ambient+TURN-Date.now()):1200;
 if(!still()&&counted!==ctx.startsAt&&left>500&&left<wait+31000){idle=setTimeout(()=>{if(!layer||!ctx.startsAt)return;counted=ctx.startsAt;const n=Math.min(10,Math.round((ctx.startsAt-Date.now()-COVER)/1000));if(n>1)q.push([{key:`count:${ctx.startsAt}`,id:'countdown',count:n,word:'',name:`${ctx.teams[0].name} v ${ctx.teams[1].name}`,note:'Match starts now',facts:[]}],Date.now());ambient=Date.now();pump()},Math.max(0,left-10400));return}
 idle=setTimeout(()=>{if(!layer||cur||!led().anim)return rest();const n=ambient=Date.now();
  q.push([...(ctx.face?[{key:'face',id:'face',word:'',name:ctx.record||'',note:'',facts:[]}]:[]),...(s.toss?[tossEvent(s)]:[]),...(s.xi?xiEvents(s):[])].map(e=>({...e,key:`${e.key}:${n}`})),n);if(q.size)pump()},wait);
}

/* ---------- called after every redraw of the board (led-motion.js) ---------- */
/* returns how long the board stays covered, so its own numbers turn when they can be seen */
export function showLed(on){
 if(!on){if(layer)close();return{left:0,strip:false}}
 const f=takeFeed();build();
 if(f){
  if(ctx&&ctx.id!==f.id){stop();shown='';ambient=0}
  ctx=f;for(const t of f.teams||[])logoOf(t.logo);
  if(f.cancel?.length&&q.cancel(f.cancel)&&cur)over();
  if(led().anim)q.push(f.events||[],Date.now());
  if(f.state!=='soon')clearTimeout(idle);
  if(cur||!q.size)bug(false);                                                       /* a new moment brings its own score in, once the ball has done its work */
 }
 warmGfx();
 if(cur&&q.cut(Date.now()))over();
 if(!cur&&!busy)pump();
 if(!cur)return{left:0,strip:false};
 const band=cur.def.band;
 return{left:Math.max(0,cur.began+COVER*2+cur.ms-Date.now())+q.list.reduce((n,e)=>n+EVENTS[e.id].ms,0),strip:band&&!q.size};
}
function stop(){hush();cur?.timers.forEach(clearTimeout);cur=null;q.clear();q.now=null;clearTimeout(idle);clear()}
function close(){stop();layer.remove();layer=null;ctx=null;shown='';busy=false;ambient=0}

/* ---------- operator ---------- */
export const director={
 skip(){hush(120);over()},
 clear(){q.clear();this.skip()},
 /* play something by hand: the gallery and the test screen. It joins the queue like any other moment. */
 test(e,context){build();layer.classList.add('test');if(context)ctx={...context,state:context.state||'test'};layer.onclick=()=>director.skip();q.clear();q.push([{facts:[],...e,key:`test:${Date.now()}`}],Date.now());if(cur)over();else pump()},
 open(context){build();ctx=context;for(const t of ctx.teams||[])logoOf(t.logo);return warmGfx()},close,
 state:()=>({now:cur?.e.id||'',queue:q.list.map(e=>e.id),log}),
};
if(globalThis.document&&globalThis.addEventListener){
 document.addEventListener('pointerdown',e=>{if(layer&&!e.target.closest?.('.led-snd,.lp,.ldp'))wake()},{capture:true,passive:true});
 document.addEventListener('keydown',e=>{
  if(!layer||e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,select,textarea'))return;const k=e.key.toLowerCase();
  if(k==='m')setSound(!(led().sound&&!led().mute));else if(k==='s'||k==='escape'&&cur)director.skip();else if(k==='c')director.clear();else if(k==='d')import('./led-designs.js').then(m=>m.toggleDesigns());else if(k==='o')import('./led-panel.js').then(m=>m.togglePanel());else{wake();return}e.preventDefault()});
 addEventListener('phccl:led',()=>{if(!layer)return;if(!led().anim)stop()});
}
/* for the tests: how far the animation is, and a way to look at one instant of it */
if(globalThis.PHCCL_LED_DEBUG)globalThis.phcclLed=Object.assign(director,{clock:()=>cur?.t0?performance.now()-cur.t0:-1,draw(t){for(const a of el('.ls-gfx').getAnimations({subtree:true}))a.pause(),a.currentTime=t*1000}});
globalThis.addEventListener?.('phccl:ledlogo',()=>{cleanLogos(document.querySelector('.led-root'));if(layer)cleanLogos(layer)});
