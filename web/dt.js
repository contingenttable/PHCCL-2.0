/* One place for every date / time shown in the app, so the same moment always reads the same way:
     time   "4:30 pm"            day    "19 Nov"            date  "19 Nov 2026"
     stamp  "4:30 pm · 19 Nov"   when   "Today · 4:30 pm"    full  "19 Nov 2026 · 4:30 pm"
   Rules: always the device's own clock / time zone (so a viewer in IST sees IST); 12-hour with lower-case am/pm;
   month names come from a fixed table (Intl gives "Sept" in some browsers and "Sep" in others); "Today / Tomorrow" are whole calendar days.
   Pure (no DOM) so it is unit-tested. */
export const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
export const WDAY=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const p2=n=>String(n).padStart(2,'0');

/** Date | ISO string | 'YYYY-MM-DD[ HH:mm]' | ms  ->  Date or null.
    A string with Z / +05:30 is an absolute instant (shown on the viewer's clock); a plain 'YYYY-MM-DD[ HH:mm]' is read as LOCAL time
    (new Date('2026-11-04') would be UTC midnight and show the previous day west of UTC). */
export function toDate(v){
 if(v instanceof Date)return isNaN(v)?null:v;
 if(typeof v==='number')return isNaN(v)?null:new Date(v);
 const s=String(v??'').trim();if(!s)return null;
 if(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/i.test(s)){const d=new Date(s.replace(' ','T'));return isNaN(d)?null:d}
 const m=/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
 if(m){const d=new Date(+m[1],+m[2]-1,+m[3],+(m[4]||0),+(m[5]||0),+(m[6]||0));return isNaN(d)?null:d}
 const d=new Date(s);return isNaN(d)?null:d;
}
export const timeStr=(v,secs=false)=>{const d=toDate(v);if(!d)return '';const h=d.getHours();return `${h%12||12}:${p2(d.getMinutes())}${secs?':'+p2(d.getSeconds()):''} ${h<12?'am':'pm'}`};
export const dayStr=v=>{const d=toDate(v);return d?`${d.getDate()} ${MON[d.getMonth()]}`:''};
export const dateStr=v=>{const d=toDate(v);return d?`${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`:''};
/** "4:30 pm · 19 Nov" — the moment something was made / last updated */
export const stampStr=v=>{const d=toDate(v);return d?`${timeStr(d)} · ${dayStr(d)}`:''};
/** "19 Nov 2026 · 4:30 pm" — audit logs, sign-in times */
export const fullStr=v=>{const d=toDate(v);return d?`${dateStr(d)} · ${timeStr(d)}`:''};
const sod=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime();
/** "Today" / "Tomorrow" / "Sat" (within the week) / "19 Nov" — by calendar day, so 11 pm tonight is still "Today" */
export function relDay(v,now=Date.now()){
 const d=toDate(v);if(!d)return '';const diff=Math.round((sod(d)-sod(new Date(now)))/864e5);
 return diff===0?'Today':diff===1?'Tomorrow':diff>1&&diff<7?WDAY[d.getDay()]:dayStr(d);
}
/** "Today · 4:30 pm" (date-only values give just the day) */
export function whenStr(v,now=Date.now()){
 const d=toDate(v);if(!d)return '';
 const hasTime=typeof v!=='string'||/[T ]\d{2}:\d{2}/.test(v);
 return hasTime?`${relDay(d,now)} · ${timeStr(d)}`:relDay(d,now);
}
/** local calendar day "2026-11-19" (toISOString().slice(0,10) is the UTC day: before 5:30 am IST it is yesterday) */
export const localDay=(v=new Date())=>{const d=toDate(v);return d?`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`:''};

/* ---- match date / time (one rule for every card, hero, caption and image) ----
   matchAt     the moment a match is / was due to start: the fixture time when there is one, otherwise when the match was created
   matchWhenStr  in-app label. Not started yet: "Today · 4:30 pm".  Started / finished: "19 Nov 2026 · 4:30 pm"
   absStr      always absolute ("19 Nov 2026 · 4:30 pm"): shared captions and images live on in chats, so they must never say "Today"
   A date-only value ("2026-11-19") gives just the date, never an invented 12:00 am. */
const hasTime=v=>v instanceof Date||typeof v==='number'||/[T ]\d{2}:\d{2}/.test(String(v??''));
export const absStr=v=>{const d=toDate(v);return d?(hasTime(v)?fullStr(d):dateStr(d)):''};
export const matchAt=x=>x?.scheduledAt||x?.startedAt||x?.createdAt||'';
export const matchWhenStr=(v,{started=false,now=Date.now()}={})=>!toDate(v)?'':started?absStr(v):(whenStr(v,now)||absStr(v));
