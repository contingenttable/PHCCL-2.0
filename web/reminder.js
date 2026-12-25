/* "Match starting soon" reminders for viewers. Pure logic (no DOM, no network) so it can be unit-tested.
   Two channels, both honest about what they can do without a push server:
   1. WhatsApp share - a ready-made message (English or Hindi) opened through wa.me; works everywhere, even when the app is closed afterwards.
   2. In-app alert - the viewer taps the bell; while the page is open we raise a notification (or a toast) LEAD_MIN minutes before the start.
      This is NOT background push: a closed tab cannot be woken without a push service (VAPID keys + server), which this project does not have.
      Add to calendar (ics.js) stays the way to be reminded with the app closed. */
import {toDate,relDay,timeStr} from './dt.js';
import {whenHi} from './dt-hi.js';

export const KEY='phccl-reminders';
export const LEAD_MIN=15;           // alert this many minutes before the start
const KEEP_AFTER_MS=3*3600*1000;    // forget a reminder 3 h after its start
const MAX=20;

/* ---------- message ---------- */
export function whenText(startsAt,lang='en',now=Date.now()){
 const d=toDate(startsAt);if(!d)return '';
 if(lang==='hi')return whenHi(startsAt,now);
 const hasTime=typeof startsAt!=='string'||/[T ]\d{2}:\d{2}/.test(startsAt);
 const day=relDay(d,now);
 return hasTime?`${day} · ${timeStr(d)}`:day;
}
/** { home, away, startsAt, venue?, tournament?, url? , lang? } -> plain text for WhatsApp / clipboard */
export function reminderMessage({home,away,startsAt,venue='',tournament='',url='',lang='en'}={},now=Date.now()){
 if(!home||!away)return '';
 const when=whenText(startsAt,lang,now),hi=lang==='hi';
 const far=startsAt&&toDate(startsAt)?.getTime()-now>36*3600e3;
 const head=far?`🏏 ${hi?`आने वाला मैच: ${home} बनाम ${away}`:`Upcoming match: ${home} vs ${away}`}`:hi?`🏏 मैच शुरू होने वाला है: ${home} बनाम ${away}`:`🏏 Match starting soon: ${home} vs ${away}`;
 const lines=[head];
 if(when)lines.push(`🕒 ${when}`);
 if(venue)lines.push(`📍 ${venue}`);
 if(tournament)lines.push(`🏆 ${tournament}`);
 if(url)lines.push(hi?`लाइव स्कोर: ${url}`:`Live score: ${url}`);
 return lines.join('\n');
}
export const waLink=text=>`https://wa.me/?text=${encodeURIComponent(text)}`;

/* ---------- saved reminders (localStorage, tiny) ---------- */
const clean=r=>{
 const at=toDate(r?.at)?.getTime();if(!Number.isFinite(at)||!r?.id)return null;
 return {id:String(r.id).slice(0,80),home:String(r.home||'').slice(0,60),away:String(r.away||'').slice(0,60),venue:String(r.venue||'').slice(0,80),at,fired:!!r.fired};
};
export function load(store=globalThis.localStorage,now=Date.now()){
 try{const a=JSON.parse(store.getItem(KEY)||'[]');
  return (Array.isArray(a)?a:[]).map(clean).filter(r=>r&&r.at>now-KEEP_AFTER_MS).slice(0,MAX)}catch{return[]}
}
const save=(list,store)=>{try{store.setItem(KEY,JSON.stringify(list.slice(0,MAX)))}catch{}};
/** stable id for a fixture: its own id when it has one, else teams + start time */
export const idOf=({id,home,away,startsAt})=>String(id||`${home}|${away}|${toDate(startsAt)?.getTime()||''}`).slice(0,80);
export const has=(id,store=globalThis.localStorage,now=Date.now())=>load(store,now).some(r=>r.id===id);
/** toggle: returns true when the reminder is now ON, false when it was turned off. Throws nothing; past start times are refused (returns null). */
export function toggle(fx,store=globalThis.localStorage,now=Date.now()){
 const at=toDate(fx?.startsAt)?.getTime();if(!Number.isFinite(at)||at<=now||!fx.home||!fx.away)return null;
 const id=idOf(fx),list=load(store,now),i=list.findIndex(r=>r.id===id);
 if(i>=0){list.splice(i,1);save(list,store);return false}
 list.push({id,home:fx.home,away:fx.away,venue:fx.venue||'',at,fired:false});
 save(list,store);return true;
}
/** reminders whose alert time has arrived and that have not fired yet (start still ahead of now) */
export function due(list,now=Date.now(),lead=LEAD_MIN){
 return list.filter(r=>!r.fired&&r.at>now&&r.at-now<=lead*60000);
}
/** returns the reminders that were due and marks them fired so each one alerts exactly once */
export function takeDue(store=globalThis.localStorage,now=Date.now(),lead=LEAD_MIN){
 const list=load(store,now),hit=due(list,now,lead);
 if(!hit.length)return [];
 const ids=new Set(hit.map(r=>r.id));
 save(list.map(r=>ids.has(r.id)?{...r,fired:true}:r),store);
 return hit;
}
export function alertText(r,lang='en',now=Date.now()){
 const mins=Math.max(1,Math.round((r.at-now)/60000));
 return lang==='hi'?`${r.home} बनाम ${r.away} — ${mins} मिनट में शुरू`:`${r.home} vs ${r.away} starts in ${mins} min`;
}
/* ---------- in-app watcher: call once; safe to call again ---------- */
let timer=0;
export function watch({notify,lang=()=> 'en',store=()=>globalThis.localStorage,every=30000,now=()=>Date.now()}={}){
 clearInterval(timer);
 const tick=()=>{for(const r of takeDue(store(),now()))notify(alertText(r,lang(),now()),r)};
 timer=setInterval(tick,every);tick();
 return ()=>clearInterval(timer);
}
/** Browser Notification when permitted; otherwise the caller's toast. Returns true when a system notification was shown. */
export function systemNotify(text,N=globalThis.Notification){
 try{if(N&&N.permission==='granted'){new N('PHCCL Live',{body:text,icon:'icon-192.png',tag:'phccl-reminder'});return true}}catch{}
 return false;
}
export async function askPermission(N=globalThis.Notification){
 try{if(!N)return 'unsupported';if(N.permission!=='default')return N.permission;return await N.requestPermission()}catch{return 'denied'}
}
