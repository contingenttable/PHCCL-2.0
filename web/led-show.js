/* The show on top of the LED board: takes the moments that led-events.js finds, plays them one after another with picture and sound, and gets out of the way.
   It lives in its own layer outside #view, so the board underneath is redrawn with every ball as usual and the running animation never restarts.
   Three ways to draw a moment. The opening, fours, sixes, wickets, extras and fifties are films (led-film.js), the same on every machine and in every match, in the colours of
   the two teams. The rest is the 3D stage (led3d/, only when the machine can carry it). The light version (led-moments.js) covers for both: reduced motion, no 3D,
   or a film that has not arrived yet. The opening is never replaced by another one; at worst its last frame stands still. Nothing here writes to a match. */
import {EVENTS,FILMS} from './led3d/manifest.js';
import {LedQueue} from './led-queue.js';
import {takeFeed,tossEvent,xiEvents} from './led-events.js';
import {liteHtml,MOMENT_MS} from './led-moments.js';
import {Film,filmReady,fetchFilm,fetchAll,kits,strap,openingHtml,wordHtml} from './led-film.js';
import {led} from './led-settings.js';
import {logoOf,cleanLogos} from './led-logo.js';
import {play,hush,wake,setSound} from './led-sound.js';
import {esc,hue,initials} from './util.js';

const WIPE=840,COVER=400,LEVELS=['high','medium','low','lite'];
const still=()=>!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const q=new LedQueue();
let layer=null,ctx=null,cur=null,raf=0,film=null,stage=null,loading=null,worst=0,why='',log=[],idle=0,ambient=0,busy=false;

/* ---------- which picture this machine can carry ---------- */
export function levelFor({setting='auto',reduced=false,gl=true,gpu='',mem=8,cores=8}={}){
 if(reduced||!gl)return'lite';
 if(setting!=='auto')return setting;
 if(/swiftshader|llvmpipe|software|basic render/i.test(gpu)||mem<=2)return'lite';
 if(/mali-[4gt][0-9]{2}\b(?!0)|adreno.*[345]\d\d|powervr|videocore|sgx/i.test(gpu)||cores<=2)return'low';
 return mem<=4||cores<=4||/intel|iris|uhd graphics|mali|adreno/i.test(gpu)?'medium':'high';
}
let probe=null;
function machine(){
 if(probe)return probe;probe={gl:false,gpu:'',mem:navigator.deviceMemory||8,cores:navigator.hardwareConcurrency||8};
 try{const g=document.createElement('canvas').getContext('webgl2');if(g){const x=g.getExtension('WEBGL_debug_renderer_info');probe.gl=true;probe.gpu=String(g.getParameter(x?x.UNMASKED_RENDERER_WEBGL:g.RENDERER)||'');g.getExtension('WEBGL_lose_context')?.loseContext()}}catch{}
 return probe;
}
export function level(){const set=led().quality,l=levelFor({...machine(),setting:set,reduced:still()});return LEVELS[Math.min(3,Math.max(LEVELS.indexOf(l),set==='auto'?worst:0))]}

/* ---------- the layer ---------- */
function build(){
 if(layer?.isConnected)return layer;
 layer=document.createElement('div');layer.className='led-show';layer.dataset.design=led().design;
 layer.innerHTML='<div class="ls-box" hidden><canvas class="ls-gl" aria-hidden="true"></canvas><canvas class="ls-film" aria-hidden="true" hidden></canvas><div class="fm-over" hidden></div><div class="ls-xi" hidden></div><div class="ls-bar"><div class="ls-cap" role="status"></div><div class="ls-bug" aria-hidden="true"></div></div></div><div class="ls-lite"></div><div class="ls-clip"><i class="ls-wipe" hidden></i></div>';
 document.body.append(layer);return layer;
}
const el=c=>layer.querySelector(c);
async function ready3d(){
 const want=level();if(want==='lite'){drop3d();return}
 if(stage&&stage.level===want||loading)return loading;
 return loading=(async()=>{
  try{const {Stage}=await import('./led3d/stage.js');if(!layer)return;drop3d();
   const old=el('.ls-gl'),c=old.cloneNode();old.replaceWith(c);
   c.addEventListener('webglcontextlost',e=>{e.preventDefault();why='The graphics chip dropped the picture';worst=3;drop3d();if(cur&&!cur.lite)over()},{once:true});
   const s=new Stage(c,want);s.level=want;await document.fonts?.ready;await s.warm();if(!layer){s.dispose();return}stage=s;why='';
  }catch(e){console.warn('LED 3D is not available, using the light version',e);why=String(e?.message||e);worst=3}
 })().finally(()=>{loading=null;dispatchEvent(new CustomEvent('phccl:led3d'))});
}
function drop3d(){const s=stage;stage=null;cancelAnimationFrame(raf);try{s?.dispose()}catch{}}
function fit(){if(!cur||cur.lite)return;const d=Math.min(devicePixelRatio||1,2);if(cur.film){const c=el('.ls-film'),k=Math.min(d,1920/c.clientWidth);c.width=Math.round(c.clientWidth*k);c.height=Math.round(c.clientHeight*k);cur.drawn=-1;return}if(!stage)return;const c=el('.ls-gl');stage.resize(c.clientWidth*d,c.clientHeight*d)}

/* ---------- one moment ---------- */
const badge=n=>{const t=ctx?.teams?.find(x=>x.name===n)||{name:n};const l=logoOf(t.logo);return{name:t.name||'',hue:l?.hue??hue(t.name||''),img:l?.img||null,round:!!l?.round,initials:initials(t.name),color:`hsl(${l?.hue??hue(t.name||'')}, 45%, 24%)`}};
const dataOf=e=>{const [a,b]=(ctx?.teams||[]).map(t=>t.name),side=e.side||a;return{a:badge(side),b:badge(side===a?b:a),count:e.count,word:e.word==='Maximum'?'MAXIMUM':''}};
/* the two sides of a film: a bats, b bowls. The opening keeps the order of the board */
const sides=e=>{const T=(ctx?.teams||[]).map(t=>badge(t.name)),n=e.id==='face'?'':e.total?.[0]||ctx?.bug?.name;let [a,b]=T;if(b&&n===b.name)[a,b]=[b,a];a||=badge('');b||=badge('');
 const [ka,kb]=kits(a.hue,b.hue),pic=t=>{const l=logoOf(ctx?.teams?.find(x=>x.name===t.name)?.logo);return{src:l?.src||'',round:!!l?.round}};return[{...a,...pic(a),kit:ka,strap:strap(ka)},{...b,...pic(b),kit:kb,strap:strap(kb)}]};
const factHtml=e=>[...(e.facts||[]),...(e.pips&&e.id!=='maiden'?[['4','fours'],['6','sixes']].map(([p,l])=>[e.pips.filter(x=>x===p).length,l]).filter(([n])=>n):[])].map(([v,l])=>`<span class="ls-fact"><b>${esc(v)}</b>${l?` <span class="ls-s">${esc(l)}</span>`:''}</span>`).join('');
const capHtml=e=>`<div class="ls-who"><strong>${esc(e.name||e.word)}</strong>${e.note?`<span class="ls-s">${esc(e.note)}</span>`:''}</div>${factHtml(e)}`;
const bugHtml=b=>b?`${b.score?`<span class="ls-t">${esc(b.name)}</span><b>${esc(b.score)}</b><span class="ls-s">${esc(b.sub||'')}</span>`:`<span class="ls-t">${esc(b.name||'PHCCL')}</span>`}`:'';
const xiHtml=x=>`<ol>${x.names.map((n,i)=>`<li style="--i:${i}"><b>${i+1}</b><span>${esc(n)}</span>${n===x.captain?'<em>C</em>':''}${n===x.keeper?'<em>WK</em>':''}</li>`).join('')}</ol>`;
let shown='';
function bug(now){const b=layer&&el('.ls-bug'),h=bugHtml(ctx?.bug);if(!b||h===shown)return;if(!now&&cur&&!cur.lite&&!cur.told)return;shown=h;b.innerHTML=h;b.querySelector('b')?.animate?.([{opacity:0,transform:'translateY(45%)'},{opacity:1,transform:'none'}],{duration:420,easing:'cubic-bezier(.16,1,.3,1)'})}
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
 const filmed=!!FILMS[e.id]&&!e.noFilm&&!!layer.animate&&(e.id==='face'||!still()&&filmReady(e.id)),lite=!filmed&&(!stage||level()==='lite'||!layer.animate);
 cur={e,def,lite,film:filmed,timers:[],began:Date.now(),told:false};note(e.id,filmed?'film':lite?'light':stage.level);
 if(filmed)return showFilm(e,def);
 if(lite){
  el('.ls-box').hidden=true;
  const pair=e.id==='nb'&&e.free&&q.list[0]?.id==='fh';if(pair)q.next(Date.now()),cur.e=q.now,cur.def=EVENTS.fh;
  const h=liteHtml(cur.e,{crest:cur.e.side?(ctx?.teams?.find(t=>t.name===cur.e.side)?.crest||''):''});
  if(!h){cur=null;q.now=null;return pump()}
  cur.ms=MOMENT_MS[h.kind];el('.ls-lite').innerHTML=h.html;cleanLogos(el('.ls-lite'));play(cur.e.id,0,true);later(cur.ms,()=>{el('.ls-lite').innerHTML='';finish()});return;
 }
 cur.ms=e.id==='countdown'?e.count*1000:def.ms;
 {const b=el('.ls-box');cur.strip=def.band&&(b.hidden||b.classList.contains('band'))}
 wipe(cur.strip,()=>{
  if(!cur||cur.e!==e)return;endFilm();const box=el('.ls-box'),cap=el('.ls-cap'),xi=el('.ls-xi');box.hidden=false;box.classList.toggle('band',def.band);box.classList.toggle('full',!!def.full);box.classList.remove('told');cap.innerHTML='';xi.hidden=!e.xi;if(e.xi)xi.innerHTML=xiHtml(e.xi);
  if(!shown)bug(true);
  fit();
  try{stage.load(e.id,dataOf(e));stage.at(0)}catch(x){console.warn(x);why=String(x.message);worst=3;drop3d();box.hidden=true;finish();return}
  const t0=cur.t0=performance.now();cur.marks=[];play(e.id);
  later(def.cap,()=>{cur.told=true;box.classList.add('told');cap.innerHTML=capHtml(e);bug(true)});
  later(cur.ms,over);
  const loop=n=>{if(!stage||cur?.e!==e)return;cur.marks.push(n);if(cur.marks.length===45&&pace(cur.marks)>30&&led().quality==='auto'){stage.scale=.66;fit()}
   if(!cur.left&&!held)stage.at(Math.min((n-t0)/1000,cur.ms/1000));raf=requestAnimationFrame(loop)};raf=requestAnimationFrame(loop);
 });
}
/* a filmed moment. Its lettering is ordinary page text moved by CSS, started together with the film */
function showFilm(e,def){
 cur.ms=def.ms;{const b=el('.ls-box');cur.strip=def.band&&(b.hidden||b.classList.contains('band'))}
 film||=new Film(el('.ls-film'));const c=cur,ready=still()?film.still():film.load(e.id);for(const t of ctx?.teams||[])logoOf(t.logo);
 wipe(cur.strip,async()=>{
  const ok=await ready;if(cur!==c||!layer)return;
  if(!ok){done(c);if(e.id==='face'){pump();return}q.list.unshift({...e,noFilm:true});pump();return}
  const [a,b]=sides(e),box=el('.ls-box'),cap=el('.ls-cap'),over_=el('.fm-over');box.hidden=false;box.classList.toggle('band',def.band);box.classList.toggle('full',!!def.full);box.classList.remove('told');box.classList.add('film');cap.innerHTML='';el('.ls-xi').hidden=true;el('.ls-film').hidden=false;
  const w=FILMS[e.id].word,by=def.group==='wicket'||def.band&&e.id!=='fh'?b:a;
  over_.hidden=false;over_.innerHTML=e.id==='face'?openingHtml(a,b):w?wordHtml(e.word||String(e.count||def.label),by,w):'';
  if(!shown)bug(true);fit();film.tint(a.kit,b.kit);film.play();
  const t0=c.t0=performance.now();c.began=Date.now()-COVER*2;play(e.id,0,false,true);
  later(def.cap,()=>{c.told=true;box.classList.add('told');cap.innerHTML=capHtml(e);bug(true)});later(c.ms,over);
  const loop=n=>{if(!film||cur!==c)return;if(!held)film.draw((n-t0)/1000);raf=requestAnimationFrame(loop)};film.draw(0);raf=requestAnimationFrame(loop);
 });
}
function endFilm(){film?.stop();if(layer){el('.ls-film').hidden=true;el('.fm-over').hidden=true;el('.fm-over').innerHTML='';el('.ls-box').classList.remove('film')}}
/* the middle frame time, in ms; the first few frames of a scene do not count */
export const pace=m=>{const d=m.slice(8).map((x,i)=>x-m[i+7]).sort((a,b)=>a-b);return d[d.length>>1]||0};
/* leave the screen: straight into the next moment if one waits, else back to the board */
function over(){
 if(!cur)return;if(cur.lite){el('.ls-lite').innerHTML='';finish();return}
 if(cur.leaving)return;cur.leaving=true;const c=cur;
 if(c.marks?.length>60){const p=pace(c.marks);log[0]&&(log[0].fps=Math.round(1000/p));if(led().quality==='auto'&&p>27)worst=Math.min(3,LEVELS.indexOf(stage?.level||'low')+1+(p>60?1:0))}
 if(q.size){c.left=true;done(c);pump();return}
 wipe(c.def.band,()=>{if(cur!==c)return;c.left=true;endFilm();if(layer)el('.ls-box').hidden=true;done(c);if(stage&&level()!==stage.level)ready3d();pump()});
}
const done=c=>{c.timers.forEach(clearTimeout);if(cur===c){cur=null;q.now=null}};
function finish(){const c=cur;if(c)done(c);pump()}
function note(id,how){log.unshift({id,how,at:Date.now()});log.length=Math.min(log.length,30);dispatchEvent(new CustomEvent('phccl:ledlog'))}

/* ---------- before the match: the opening, always the same one and always first, then the toss and both teams once they are known; the last ten seconds are counted ---------- */
const TURN=75000;let counted=0;
function rest(){
 clearTimeout(idle);if(!layer||ctx?.state!=='soon')return;
 const s=ctx.snap||{},left=(ctx.startsAt||0)-Date.now();
 const wait=ambient?Math.max(400,ambient+TURN-Date.now()):1200;
 if(stage&&counted!==ctx.startsAt&&left>500&&left<wait+31000){idle=setTimeout(()=>{if(!layer||!ctx.startsAt)return;counted=ctx.startsAt;const n=Math.min(10,Math.round((ctx.startsAt-Date.now()-COVER)/1000));if(n>1)q.push([{key:`count:${ctx.startsAt}`,id:'countdown',count:n,word:'',name:`${ctx.teams[0].name} v ${ctx.teams[1].name}`,note:'Match starts now',facts:[]}],Date.now());ambient=Date.now();pump()},Math.max(0,left-10400));return}
 idle=setTimeout(()=>{if(!layer||cur||loading||!led().anim)return rest();const n=ambient=Date.now();
  q.push([...(ctx.face?[{key:'face',id:'face',word:'',name:ctx.teams.map(x=>x.name).join(' v '),note:ctx.record||'',facts:[]}]:[]),...(s.toss?[tossEvent(s)]:[]),...(s.xi?xiEvents(s):[])].map(e=>({...e,key:`${e.key}:${n}`})),n);if(q.size)pump()},wait);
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
 ready3d();if(led().anim&&!still())fetchAll(ctx?.state==='soon');
 if(cur&&q.cut(Date.now()))over();
 if(!cur&&!busy)pump();
 if(!cur)return{left:0,strip:false};
 const band=cur.lite?/band/.test(el('.led-moment')?.className||''):cur.def.band;
 return{left:Math.max(0,cur.began+(cur.lite?0:COVER*2)+cur.ms-Date.now())+q.list.reduce((n,e)=>n+EVENTS[e.id].ms,0),strip:band&&!q.size};
}
function stop(){hush();cur?.timers.forEach(clearTimeout);cur=null;q.clear();q.now=null;clearTimeout(idle);endFilm();if(layer){el('.ls-lite').innerHTML='';el('.ls-box').hidden=true}}
function close(){stop();film?.dispose();film=null;drop3d();layer.remove();layer=null;ctx=null;shown='';busy=false;ambient=0}

/* ---------- operator ---------- */
export const director={
 skip(){hush(120);over()},
 clear(){q.clear();this.skip()},
 /* play something by hand: the gallery and the test screen. It joins the queue like any other moment. */
 test(e,context){build();if(FILMS[e.id]&&!filmReady(e.id)&&!still()&&!e.tried){fetchFilm(e.id).then(()=>director.test({...e,tried:true},context));return}layer.classList.add('test');if(context)ctx={...context,state:context.state||'test'};layer.onclick=()=>director.skip();q.clear();q.push([{facts:[],...e,key:`test:${Date.now()}`}],Date.now());if(cur)over();else pump()},
 open(context){build();ctx=context;for(const t of ctx.teams||[])logoOf(t.logo);return ready3d()},close,
 redo(){worst=0;return ready3d()},
 state:()=>({level:level(),stage:stage?.level||'',loading:!!loading,why,worst,gpu:machine().gpu,now:cur?.e.id||'',queue:q.list.map(e=>e.id),log,size:stage?`${stage.w} × ${stage.h}`:''}),
};
if(globalThis.document&&globalThis.addEventListener){
 addEventListener('resize',()=>fit(),{passive:true});
 document.addEventListener('pointerdown',e=>{if(layer&&!e.target.closest?.('.led-snd,.lp,.ldp'))wake()},{capture:true,passive:true});
 document.addEventListener('keydown',e=>{
  if(!layer||e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,select,textarea'))return;const k=e.key.toLowerCase();
  if(k==='m')setSound(!(led().sound&&!led().mute));else if(k==='s'||k==='escape'&&cur)director.skip();else if(k==='c')director.clear();else if(k==='d')import('./led-designs.js').then(m=>m.toggleDesigns());else if(k==='o')import('./led-panel.js').then(m=>m.togglePanel());else{wake();return}e.preventDefault()});
 addEventListener('phccl:led',()=>{if(!layer)return;if(!led().anim){stop();return}ready3d()});
}
/* for the tests: how far the scene is, and a way to stand still */
let held=false;if(globalThis.PHCCL_LED_DEBUG)globalThis.phcclLed=Object.assign(director,{clock:()=>cur?.t0?performance.now()-cur.t0:-1,hold(v){held=v},draw:async t=>{if(!cur?.film)return stage?.at(t);await film.seek(t);film.last=-1;film.draw(t);for(const a of layer.getAnimations({subtree:true}))if(a.effect?.target?.closest?.('.fm-over'))a.pause(),a.currentTime=t*1000}});
globalThis.addEventListener?.('phccl:ledlogo',()=>{cleanLogos(document.querySelector('.led-root'));if(layer)cleanLogos(layer)});
