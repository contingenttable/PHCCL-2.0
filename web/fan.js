/* Fan zone engine (no DOM): "who will win" picks and tap reactions for one match at a time.
   Everything is anonymous: a random device id lives in this browser only. If the optional database script has not
   been run, calls fail once and the whole feature quietly switches itself off. */
import {cloudReady,fanStats,fanPredict,fanReact} from './cloud.js';

export const KINDS=['four','six','wicket','clap','fire'];
export const F={by:{},off:false,focus:'',onChange:()=>{}};
let timer=0,flushT=0;const pend={};

const rid=()=>{const a=new Uint8Array(12);(globalThis.crypto||{getRandomValues:x=>x}).getRandomValues(a);return[...a].map(b=>b.toString(16).padStart(2,'0')).join('')};
export function voter(){try{let v=localStorage.getItem('phccl-vid');if(!/^[A-Za-z0-9_-]{8,64}$/.test(v||'')){v=rid();localStorage.setItem('phccl-vid',v)}return v}catch{return F._v||(F._v=rid())}}
const picksGet=()=>{try{return JSON.parse(localStorage.getItem('phccl-picks')||'{}')||{}}catch{return{}}};
const picksSet=o=>{try{const k=Object.keys(o);if(k.length>200)k.slice(0,k.length-200).forEach(x=>delete o[x]);localStorage.setItem('phccl-picks',JSON.stringify(o))}catch{}};
export const myPick=id=>F.by[id]?.mine||picksGet()[id]?.pick||null;
export const get=id=>F.by[id]||{a:0,b:0,mine:null,react:{}};
const clean=r=>({a:Math.max(0,+r?.a||0),b:Math.max(0,+r?.b||0),mine:r?.mine==='a'||r?.mine==='b'?r.mine:null,react:Object.fromEntries(KINDS.map(k=>[k,Math.max(0,+r?.react?.[k]||0)]))});
const dead=e=>/schema cache|could not find the function|not find the function|PGRST202|404/i.test(String(e?.message||e));
const fail=e=>{if(dead(e)){F.off=true;stop()}};
export const enabled=()=>!F.off&&cloudReady();

export async function load(id){
 if(!enabled()||!id)return;
 try{const r=clean(await fanStats(id,voter()));const old=F.by[id];
  // keep taps that are still waiting to be sent so the counter never jumps backwards
  for(const k of KINDS)r.react[k]+=pend[id]?.[k]||0;
  F.by[id]=r;if(JSON.stringify(old)!==JSON.stringify(r))F.onChange(id)}catch(e){fail(e)}
}
export async function predict(id,pick,teams){
 if(!enabled()||(pick!=='a'&&pick!=='b'))return false;
 const prev=F.by[id]?clone(F.by[id]):null;
 const cur=get(id);const n={...cur,react:{...cur.react}};if(cur.mine)n[cur.mine]=Math.max(0,n[cur.mine]-1);n[pick]++;n.mine=pick;F.by[id]=n;F.onChange(id);
 try{F.by[id]=clean(await fanPredict(id,voter(),pick));const p=picksGet();p[id]={pick,a:teams?.a||'',b:teams?.b||'',at:Date.now()};picksSet(p);F.onChange(id);return true}
 catch(e){if(prev)F.by[id]=prev;else delete F.by[id];F.onChange(id);fail(e);throw e}
}
const clone=o=>JSON.parse(JSON.stringify(o));
/** Tap reaction: counted instantly on screen, sent in small batches. */
export function react(id,kind){
 if(!enabled()||!KINDS.includes(kind))return;
 const cur=get(id);F.by[id]={...cur,react:{...cur.react,[kind]:cur.react[kind]+1}};
 pend[id]??={};pend[id][kind]=Math.min(10,(pend[id][kind]||0)+1);
 F.onChange(id,kind);clearTimeout(flushT);flushT=setTimeout(flush,1200);
}
async function flush(){
 const ids=Object.keys(pend);
 for(const id of ids){const kinds=pend[id];delete pend[id];
  for(const [k,n] of Object.entries(kinds)){try{const r=clean(await fanReact(id,voter(),k,n));F.by[id]=r;F.onChange(id)}catch(e){fail(e)}}}
}
/** Which match is on screen? Poll only that one, only while the tab is visible. */
export function focus(id){
 if(F.focus===id)return;F.focus=id||'';stop();
 if(!id||!enabled())return;
 load(id);timer=setInterval(()=>{if(!document.hidden&&navigator.onLine)load(id)},30000);
}
function stop(){clearInterval(timer);timer=0}
export const focusFromHash=(h=globalThis.location?.hash||'')=>{const m=/^#\/v\/match\/([0-9A-Za-z-]{8,64})/.exec(h);focus(m?decodeURIComponent(m[1]):'')};

/** "My predictions" record, judged only on matches whose result is published. rows = [{id,snap}] */
export function record(rows){
 const picks=picksGet();let right=0,total=0;
 for(const r of rows||[]){const p=picks[r.id];if(!p||r.snap.status!=='completed'||(!r.snap.winner&&!r.snap.tie))continue;total++;
  const mine=p.pick==='a'?r.snap.teamA:r.snap.teamB;if(r.snap.winner&&r.snap.winner===mine)right++}
 return{right,total};
}
