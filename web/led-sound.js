/* Sound for the LED board: plays the files of led3d/audio on the time line that manifest.js gives for each event. The files are our own
   (scripts/make-led-sounds.py). Off until someone presses the speaker button on the board; browsers ask for that press too.
   Only the LED board plays these, so the scorer's screen stays silent. One event sounds at a time: a new one fades the last. */
import {cuesOf,SOUNDS} from './led3d/manifest.js';
import {led,setLed,volumeOf} from './led-settings.js';

const FILE={
 bat:new URL('./led3d/audio/bat.mp3',import.meta.url),batbig:new URL('./led3d/audio/batbig.mp3',import.meta.url),bounce:new URL('./led3d/audio/bounce.mp3',import.meta.url),grass:new URL('./led3d/audio/grass.mp3',import.meta.url),
 stumps:new URL('./led3d/audio/stumps.mp3',import.meta.url),bails:new URL('./led3d/audio/bails.mp3',import.meta.url),pad:new URL('./led3d/audio/pad.mp3',import.meta.url),catch:new URL('./led3d/audio/catch.mp3',import.meta.url),
 step:new URL('./led3d/audio/step.mp3',import.meta.url),coin:new URL('./led3d/audio/coin.mp3',import.meta.url),whoosh:new URL('./led3d/audio/whoosh.mp3',import.meta.url),rise:new URL('./led3d/audio/rise.mp3',import.meta.url),
 boom:new URL('./led3d/audio/boom.mp3',import.meta.url),metal:new URL('./led3d/audio/metal.mp3',import.meta.url),clash:new URL('./led3d/audio/clash.mp3',import.meta.url),gleam:new URL('./led3d/audio/gleam.mp3',import.meta.url),
 tick:new URL('./led3d/audio/tick.mp3',import.meta.url),tension:new URL('./led3d/audio/tension.mp3',import.meta.url),roll:new URL('./led3d/audio/roll.mp3',import.meta.url),roar:new URL('./led3d/audio/roar.mp3',import.meta.url),
 cheer:new URL('./led3d/audio/cheer.mp3',import.meta.url),ooh:new URL('./led3d/audio/ooh.mp3',import.meta.url),applause:new URL('./led3d/audio/applause.mp3',import.meta.url),achieve:new URL('./led3d/audio/achieve.mp3',import.meta.url),
 triumph:new URL('./led3d/audio/triumph.mp3',import.meta.url),duel:new URL('./led3d/audio/duel.mp3',import.meta.url),
 opening:new URL('./led3d/audio/opening.mp3',import.meta.url),lamp:new URL('./led3d/audio/lamp.mp3',import.meta.url),flame:new URL('./led3d/audio/flame.mp3',import.meta.url)};
export const fileOf=n=>FILE[n];
const TRIM={roar:.8,cheer:.75,ooh:.8,achieve:.8,triumph:.85,duel:.75,opening:.8,flame:.8,tension:.8,boom:.85,metal:.8,clash:.8};   // steady sounds feel louder than knocks

let ctx=null,out=null,bus=null,buffers=new Map(),loading=null;
const ready=()=>{if(ctx)return ctx;const A=globalThis.AudioContext||globalThis.webkitAudioContext;if(!A)return null;ctx=new A({latencyHint:'interactive'});
 const c=ctx.createDynamicsCompressor();c.threshold.value=-9;c.knee.value=8;c.ratio.value=8;c.attack.value=.004;c.release.value=.22;out=ctx.createGain();out.connect(c).connect(ctx.destination);return ctx};
/* fetch and unpack every file once, as soon as sound is on; a file that fails is simply not heard */
function loadAll(){if(loading||!ready())return loading;return loading=Promise.all(Object.entries(FILE).map(async([n,u])=>{try{const r=await fetch(u);if(!r.ok)throw 0;buffers.set(n,await ctx.decodeAudioData(await r.arrayBuffer()))}catch{}})).then(()=>{if(buffers.size<Object.keys(FILE).length)loading=null})}
export const soundOn=()=>led().sound&&!led().mute;
/* on, but the browser is waiting for a tap or a key before it lets a page make noise */
export const soundBlocked=()=>led().sound&&(!ready()||ctx.state!=='running');
export function hush(ms=180){if(!bus)return;const b=bus;bus=null;try{b.g.gain.setTargetAtTime(0,ctx.currentTime,ms/3000)}catch{}setTimeout(()=>{for(const n of b.nodes)try{n.stop()}catch{}b.g.disconnect()},ms*2)}
/* list: [{s,at,g}] in seconds; late: how far the picture already is. A sound whose start has passed by more than a blink is left out, never bunched up. */
export function schedule(c,to,list,late=0,buf=buffers){
 const nodes=[];for(const q of list){const b=buf.get(q.s);if(!b||q.at-late<-.12)continue;const n=c.createBufferSource(),g=c.createGain();n.buffer=b;g.gain.value=q.g*(TRIM[q.s]??1);n.connect(g).connect(to);n.start(c.currentTime+Math.max(0,q.at-late));nodes.push(n)}return nodes;
}
function go(list,vol,late){hush();if(vol<=0||!ready()||ctx.state!=='running')return false;const g=ctx.createGain();g.gain.value=vol;g.connect(out);bus={g,nodes:schedule(ctx,g,list,late)};return bus.nodes.length>0}
export const play=(id,late=0,lite=false)=>go(cuesOf(id,lite),volumeOf(id),late/1000);
/* one file alone, for the audio test */
export const playOne=name=>SOUNDS[name]?go([{s:name,at:.02,g:1}],led().sound&&!led().mute?led().master**2:0,0):false;
export async function wake(){if(!led().sound||!ready())return false;try{if(ctx.state!=='running')await ctx.resume()}catch{}loadAll();paint();return ctx.state==='running'}
export async function setSound(on){
 if(on){setLed({sound:true,mute:false});await wake();await loadAll()}else{hush();setLed({sound:false})}paint();
}
export async function toggleSound(){
 if(led().sound&&!led().mute&&!soundBlocked())return setSound(false);
 await setSound(true);go([{s:'metal',at:.02,g:.6},{s:'gleam',at:.2,g:.5}],led().master**2,0);
}
/* a slider moved while something plays */
globalThis.addEventListener?.('phccl:led',()=>{if(led().mute||!led().sound)hush();paint()});
/* the button says what a press will do */
export function paint(root=globalThis.document){
 const b=root?.querySelector?.('.led-snd');if(!b)return;const on=soundOn(),stuck=on&&soundBlocked();
 b.classList.toggle('on',on&&!stuck);b.classList.toggle('ask',stuck);b.setAttribute('aria-label',on&&!stuck?'Turn sound off':'Turn sound on');b.title=b.getAttribute('aria-label');
}
export const audioState=()=>({ctx:ctx?.state||'none',loaded:buffers.size,files:Object.keys(FILE).length,playing:bus?.nodes.length||0});
