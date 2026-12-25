/* How this board behaves on this screen: animations, picture quality and loudness. Kept on the device only; nothing here touches a match. */
import {EVENTS} from './led3d/manifest.js';
import {DESIGNS} from './led-looks.js';
const KEY='phccl.led',OLD='phccl.ledsound';
const BASE={design:'midnight',anim:true,quality:'auto',sound:false,mute:false,master:.8,group:{},event:{}};
const num=(v,d)=>Number.isFinite(+v)&&v!==null&&v!==''?Math.min(1,Math.max(0,+v)):d;
const vols=o=>Object.fromEntries(Object.entries(o||{}).slice(0,60).map(([k,v])=>[k,num(v,1)]));
export const QUALITIES={auto:'Automatic',high:'High',medium:'Medium',low:'Low',lite:'Light (no 3D)'};
export function clean(x){x=x&&typeof x==='object'?x:{};return{design:Object.hasOwn(DESIGNS,x.design)?x.design:'midnight',anim:x.anim!==false,quality:QUALITIES[x.quality]?x.quality:'auto',sound:x.sound===true,mute:x.mute===true,master:num(x.master,BASE.master),group:vols(x.group),event:vols(x.event)}}
let now=null;
export function led(){if(now)return now;let x=null;try{x=JSON.parse(localStorage.getItem(KEY)||'null')||{sound:localStorage.getItem(OLD)==='1'}}catch{}return now=clean(x)}
export function setLed(part){now=clean({...led(),...part});try{localStorage.setItem(KEY,JSON.stringify(now))}catch{}globalThis.dispatchEvent?.(new CustomEvent('phccl:led'));return now}
export const resetLed=()=>setLed({...BASE,sound:led().sound,design:led().design});
/* loudness of one event, 0 to 1: master × its group × itself. Squared, because ears hear that as even steps */
export const volumeOf=id=>{const s=led();return s.sound&&!s.mute?(s.master*(s.group[EVENTS[id]?.group]??1)*(s.event[id]??1))**2:0};
