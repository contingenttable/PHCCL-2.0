/* The page OBS shows. Add it as a Browser Source (1920x1080 or 1280x720):  https://YOUR-SITE/overlay.html?m=<match id>   (m=live = newest live match)
   Without further options it shows whatever the Broadcast Studio puts on air. A source can be pinned with
     preset=bug|strip|batters|bowler|partnership|target|card|versus|result|lower|clear   pos=bl|bc|br|tl|tr   scale=.4-3   delay=0-60   wp=0   events=0
   It reads only the public score and the public broadcast settings: no sign-in, no write access. The background is transparent. */
import {normalizeRow,isLive} from './snapshot.js';
import {pinned,merge,panel,delayLine,eventGraphic,eventMs} from './overlay-presets.js';
import {draw,drawEvent,isFull} from './overlay-view.js';
import {EVENT} from './obs-client.js';
const q=new URLSearchParams(location.search),want=(q.get('m')||'live').trim(),pins=pinned(q),preview=q.get('preview')==='1';
const wrap=document.getElementById('wrap'),slot=document.getElementById('panel'),evSlot=document.getElementById('event');
const line=delayLine();
let cloudCfg={},cfg=merge({},pins),onAir=null,lastSig='',directAt=0,noStudio=0,evTimer=0,seenPlay=null;

const conn=()=>globalThis.PHCCL_PUBLIC_CLOUD||{};
async function get(path){
 const {url,key}=conn();if(!url||!key)throw Error('not configured');
 const r=await fetch(url+'/rest/v1/'+path,{headers:{apikey:key,Authorization:'Bearer '+key},cache:'no-store',signal:AbortSignal.timeout?.(8000)});
 if(!r.ok)throw Object.assign(Error('HTTP '+r.status),{status:r.status});return r.json();
}
async function fetchRow(){
 const base='phccl_public_scores?select=id,score_snapshot,updated_at&published=eq.true';
 const rows=(await get(want==='live'?base+'&order=updated_at.desc&limit=12':`${base}&id=eq.${encodeURIComponent(want)}`)).filter(r=>r.score_snapshot?.type!=='schedule').map(normalizeRow);
 return want==='live'?(rows.find(x=>isLive(x.snap))||rows[0]):rows[0];
}
async function fetchStudio(id){
 if(Date.now()<noStudio)return;
 try{const r=(await get(`phccl_broadcasts?select=overlay&match_id=eq.${encodeURIComponent(id)}`))[0];applyCfg(r?.overlay||{})}
 catch(e){if([400,404].includes(e.status))noStudio=Date.now()+60000}          // database without update 018: keep the defaults and the link's own options
}
function applyCfg(c){
 cloudCfg=c||{};cfg=merge(cloudCfg,pins);
 const n=cfg.play?.n||0;
 if(seenPlay===null)seenPlay=n;else if(n&&n!==seenPlay){seenPlay=n;playEvent(cfg.play)}
 paint();
}
function playEvent(e){
 clearTimeout(evTimer);evSlot.replaceChildren(drawEvent(e));evSlot.classList.add('on');
 evTimer=setTimeout(()=>{evSlot.classList.remove('on');evTimer=setTimeout(()=>evSlot.replaceChildren(),400)},eventMs(e.kind));
}
function paint(){
 const now=line.read(Date.now(),cfg.delay);
 if(now&&now!==onAir){const e=eventGraphic(onAir,now,cfg.events);onAir=now;if(e&&cfg.preset!=='clear')playEvent(e)}
 const p=panel(cfg,onAir?.snap),full=isFull(p),sig=JSON.stringify([p,cfg.pos,cfg.scale]);
 if(sig===lastSig)return;lastSig=sig;
 wrap.className=full?'mid':p?.kind==='strip'?(cfg.pos[0]==='t'?'wide t':'wide'):cfg.pos;wrap.style.setProperty('--s',cfg.scale);
 const node=draw(p);if(node&&slot.firstElementChild?.className===node.className)node.classList.add('still');slot.replaceChildren(...(node?[node]:[]));
}
/* Score handed over directly: by the studio's preview window, or by OBS itself (works with no internet). */
function direct(d){
 if(!d||typeof d!=='object')return;const row=d.row&&normalizeRow(d.row);
 if(!row||(want!=='live'&&row.id!==want))return;
 directAt=Date.now();if(JSON.stringify(row.snap)!==direct.sig){direct.sig=JSON.stringify(row.snap);line.push(row,Date.now())}
 applyCfg(d.cfg);
}
if(preview)try{const c=new BroadcastChannel('phccl-overlay');c.onmessage=e=>direct(e.data);c.postMessage({hello:1})}catch{}
else addEventListener(EVENT,e=>direct(typeof e.detail==='string'?JSON.parse(e.detail):e.detail));

let fails=0,sigSeen='';
async function tick(){
 if(!preview&&Date.now()-directAt>15000)try{
  const row=await fetchRow();
  if(row){const s=row.updatedAt+row.id;if(s!==sigSeen){sigSeen=s;line.push(row,Date.now())}await fetchStudio(row.id)}
  else{line.reset();onAir=null;applyCfg({})}
  fails=0;
 }catch{fails++}                                                             // a short drop keeps the last score on screen
 setTimeout(tick,Math.min(15000,3000+fails*2000));
}
setInterval(paint,250);tick();
