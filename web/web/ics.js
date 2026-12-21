/* ics.js — "Add to calendar" for upcoming fixtures. Pure: builds an RFC 5545 .ics string (unit-tested in tests/ics.test.js). */
const pad=n=>String(n).padStart(2,'0');
const stamp=d=>`${d.getUTCFullYear()}${pad(d.getUTCMonth()+1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
const text=s=>String(s??'').replace(/\\/g,'\\\\').replace(/;/g,'\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
/* Match length guess for the calendar block: ~3 min per over per side, at least 1h. */
export const durationMin=overs=>Math.max(60,Math.round((Number(overs)||10)*2*3+30));
export function fixtureIcs({home,away,startsAt,venue='',tournament='',overs=0,id=''}={},now=new Date()){
 const s=new Date(startsAt);if(!home||!away||isNaN(s))return '';
 const e=new Date(s.getTime()+durationMin(overs)*60000);
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//PHCCL//Live//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT',
  `UID:${text(id||home+away+s.getTime())}@phccl`,`DTSTAMP:${stamp(now)}`,`DTSTART:${stamp(s)}`,`DTEND:${stamp(e)}`,
  `SUMMARY:${text(`${home} vs ${away}`)}`,venue?`LOCATION:${text(venue)}`:'',
  `DESCRIPTION:${text([tournament||'PHCCL',overs?`${overs} overs`:''].filter(Boolean).join(' · '))}`,
  'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:Match starts in 30 minutes','END:VALARM','END:VEVENT','END:VCALENDAR'].filter(Boolean).join('\r\n')+'\r\n';
}
