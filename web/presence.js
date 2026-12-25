/* Live audience — engine (no DOM). Keeps one anonymous heartbeat going and exposes the latest counts.
   mode 'watch' : viewer tab → heartbeat every 40 s (counts as one watcher; the server forgets a tab after 45 s) and returns the counts
   mode 'read'  : signed-in staff → read-only snapshot every 30 s (does NOT count as a watcher)
   mode 'off'   : nothing runs (no Supabase, scorer offline, toss / invite / broadcast screens)
   Heartbeats pause while the tab is hidden, so a backgrounded phone drops off after ~45 s — that is the honest number. */
import {cloudReady,presencePing,onlineStats} from './cloud.js';

export const WATCH_MS=40000,READ_MS=30000,STALE_MS=90000,MAX_POINTS=30;
export const P={online:null,peak:0,by:{},history:[],at:0,err:false,mode:'off',prev:null};
const subs=new Set();let timer=0,touchT=0,sidMem='';

export const subscribe=fn=>{subs.add(fn);return()=>subs.delete(fn)};
const notify=()=>subs.forEach(f=>{try{f(P)}catch{}});

/* random per-tab id: lives in sessionStorage only, never linked to an account */
export function sid(){
 try{let v=sessionStorage.getItem('phccl-sid');if(!v){v=newId();sessionStorage.setItem('phccl-sid',v)}return v}catch{return sidMem||(sidMem=newId())}
}
const newId=()=>{const a=new Uint8Array(12);(globalThis.crypto||{getRandomValues:x=>x.map(()=>Math.random()*256)}).getRandomValues(a);return [...a].map(b=>b.toString(16).padStart(2,'0')).join('')};

/* which page is this tab on? only a fixed vocabulary (+ a match id) ever leaves the device */
export function pageKey(hash=globalThis.location?.hash||''){
 const m=/^#\/v\/match\/([0-9A-Za-z-]{8,64})/.exec(hash);if(m)return 'match:'+m[1];
 const v=/^#\/v\/(live|recent|stats)(?:[/?]|$)/.exec(hash);return v?v[1]:'other';
}

/* never trust the wire: clamp numbers, keep only known page keys */
export function normalize(r){
 const num=x=>Number.isFinite(+x)?Math.max(0,Math.min(1e6,Math.floor(+x))):0;
 if(!r||typeof r!=='object'||r.online===undefined)throw Error('Bad presence reply');
 const by={};for(const[k,v]of Object.entries(r.by_page&&typeof r.by_page==='object'?r.by_page:{})){if(/^(live|recent|stats|other|match:[0-9A-Za-z-]{8,64})$/.test(k))by[k]=num(v)}
 return {online:num(r.online),by,peak:num(r.peak_today)};
}
function apply(r){
 const n=normalize(r);P.prev=P.online;P.online=Math.max(n.online,P.mode==='watch'?1:0);P.by=n.by;P.peak=Math.max(n.peak,P.online);P.at=Date.now();P.err=false;
 P.history.push({t:P.at,n:P.online});if(P.history.length>MAX_POINTS)P.history.shift();
}
export const stale=()=>!P.at||Date.now()-P.at>STALE_MS;
export const matchWatchers=(id)=>P.by['match:'+id]||0;

let inflight=null;
/* One request at a time: a second caller simply waits for the one already in flight. */
export function tick(){
 if(inflight)return inflight;
 if(P.mode==='off'||!cloudReady())return Promise.resolve();
 if(globalThis.document?.hidden&&P.mode==='watch')return Promise.resolve();   // a hidden tab is not watching
 inflight=(async()=>{
  try{const mode=P.mode,r=mode==='watch'?await presencePing(sid(),pageKey()):await onlineStats();if(P.mode===mode)apply(r)}catch{P.err=true}
  inflight=null;notify();
 })();
 return inflight;
}
/* route changed → tell the server soon (debounced) so the per-page counts follow the viewer */
export function touch(){if(P.mode!=='watch')return;clearTimeout(touchT);touchT=setTimeout(tick,500);touchT?.unref?.()}

export function setMode(mode){
 if(!cloudReady())mode='off';
 if(mode===P.mode){if(mode!=='off')touch();return}
 clearInterval(timer);timer=0;P.mode=mode;
 if(mode==='off'){P.online=null;P.history=[];P.at=0;P.err=false;notify();return}
 P.history=[];tick();timer=setInterval(tick,mode==='watch'?WATCH_MS:READ_MS);timer?.unref?.();
}
export const stop=()=>{clearTimeout(touchT);setMode('off')};
if(globalThis.document)document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});
