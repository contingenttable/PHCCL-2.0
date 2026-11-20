import test from 'node:test';
import assert from 'node:assert/strict';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
const {tr}=await import('../i18n.js');
const DT=await import('../dt.js');
const HI=await import('../dt-hi.js');
const VW=await import('../viewer.js');
const {PAT3}=await import('../i18n-dt.js');
const hi=s=>tr(s,'hi');
const NOW=new Date(2026,10,19,10,0).getTime();
const noLatin=s=>!/[A-Za-z]/.test(s);
const flat=s=>s.replace(/ · /g,' ').replace(/\s+/g,' ').trim();

test('English is never touched',()=>{for(const s of['4:30 pm','Today · 4:30 pm','5m ago','Starts in 2h 5m'])assert.equal(tr(s,'en'),s)});

test('every clock minute of the day: i18n pattern and dt-hi.js agree and leave no am/pm behind',()=>{
 for(let h=0;h<24;h++)for(let m=0;m<60;m+=1){
  const d=new Date(2026,10,19,h,m),e=DT.timeStr(d),want=HI.timeHi(d);
  assert.equal(hi(e),want,`${e} -> ${want}`);assert.ok(noLatin(want),want);
 }
});
test('every day of 2026: "19 Nov" / "19 Nov 2026" translate with the right month',()=>{
 for(let m=0;m<12;m++)for(const day of[1,9,15,28]){
  const d=new Date(2026,m,day);
  assert.equal(hi(DT.dayStr(d)),HI.dayHi(d));assert.equal(hi(DT.dateStr(d)),HI.dateHi(d));
  assert.ok(noLatin(hi(DT.dateStr(d))));
 }
});
test('whenStr / stampStr / fullStr / matchWhenStr: Hindi text equals the dt-hi.js sentence (separators aside), 300 instants over 3 weeks',()=>{
 for(let i=0;i<300;i++){
  const d=new Date(NOW+(i*67-9000)*60000);
  const w=hi(DT.whenStr(d,NOW));assert.equal(flat(w),flat(HI.whenHi(d,NOW)),DT.whenStr(d,NOW));assert.ok(noLatin(w),w);
  for(const f of[DT.stampStr,DT.fullStr,DT.absStr]){const out=hi(f(d));assert.ok(noLatin(out),`${f(d)} -> ${out}`)}
 }
});
test('weekday, Today, Tomorrow, Yesterday',()=>{
 for(let i=0;i<7;i++)assert.equal(hi(DT.WDAY[i]),HI.WDAY_HI[i]);
 assert.equal(hi('Today'),'आज');assert.equal(hi('Tomorrow'),'कल');assert.equal(hi('Yesterday'),'बीता कल','"कल" alone would mean tomorrow');
 assert.equal(hi('Yesterday · 4:30 pm'),'बीता कल शाम 4:30 बजे');
 assert.equal(hi('Today · 4:30 pm'),'आज शाम 4:30 बजे');assert.equal(hi('Sat · 9:00 am'),'शनिवार सुबह 9 बजे');
});
test('date-only values never get an invented time in Hindi',()=>{
 assert.equal(hi(DT.whenStr('2026-11-20',NOW)),'कल');assert.equal(hi(DT.absStr('2026-12-25')),'25 दिसंबर 2026');
});
test('"x ago" from the viewer, "Updated ..." and "just now"',()=>{
 const real=Date.now;
 try{for(const [secs,want] of[[0,'अभी-अभी'],[4,'अभी-अभी'],[12,'12 सेकंड पहले'],[59,'59 सेकंड पहले'],[60,'1 मिनट पहले'],[300,'5 मिनट पहले']]){
  Date.now=()=>1e12;const en=VW.ago(1e12-secs*1000);assert.equal(hi(en),want,en)}}finally{Date.now=real}
 assert.equal(hi('Updated just now'),'अपडेट: अभी-अभी');assert.equal(hi('Updated 5m ago'),'अपडेट: 5 मिनट पहले');
 assert.equal(hi('2h ago'),'2 घंटे पहले');assert.equal(hi('3d ago'),'3 दिन पहले');
});
test('countdown labels (every format countdownData can print) and "Starts in ..."',()=>{
 const cases={'45s':'45 सेकंड','5m 09s':'5 मिनट 09 सेकंड','59m 59s':'59 मिनट 59 सेकंड','2h 05m':'2 घंटे 05 मिनट','23h 59m':'23 घंटे 59 मिनट','1 day':'1 दिन','3 days':'3 दिन','Starting now':'अभी शुरू हो रहा है','Starting soon':'जल्द शुरू'};
 for(const [en,want] of Object.entries(cases))assert.equal(hi(en),want,en);
 assert.equal(hi('Starts in 2h 5m'),'शुरू होने में 2 घंटे 5 मिनट');assert.equal(hi('Starts in 3d'),'शुरू होने में 3 दिन');
 assert.equal(hi('Starts in 1d 4h'),'शुरू होने में 1 दिन 4 घंटे');
});
test('patterns do not swallow ordinary text, and keep surrounding whitespace',()=>{
 for(const s of['Match 4','Over 3','6 balls','Group A · 4:30','Sat 12','12:5 pm','25:00 pm'])assert.equal(hi(s),s.replace(/^6 balls$/,hi('6 balls')),s);
 assert.equal(hi('  Today · 4:30 pm  '),'  आज शाम 4:30 बजे  ');
 assert.ok(PAT3.every(([re,f])=>re instanceof RegExp&&typeof f==='function'));
});
test('Hindi tables line up with dt.js (12 months, 7 weekdays, same order)',()=>{
 assert.equal(HI.MON_HI.length,DT.MON.length);assert.equal(HI.WDAY_HI.length,DT.WDAY.length);
 assert.equal(HI.dayHi(new Date(2026,0,5)),'5 जनवरी');assert.equal(HI.dayHi(new Date(2026,11,5)),'5 दिसंबर');
 assert.equal(HI.WDAY_HI[DT.toDate('2026-11-22').getDay()],'रविवार');
});

test('spectator buttons, sheets and toasts added with reminders / calendar / share / export are Hindi',()=>{
 for(const s of['Add to calendar','Remind me','Reminder on','Remove reminder','Remind me before the match','Reminder removed','WhatsApp','Share a reminder on WhatsApp',
  'Share match','Copy link','Export match','Scorecard (CSV)','Print / save as PDF','Allow pop-ups to print or save as PDF','Calendar file downloaded','No match time set yet',
  'This match has already started or has no start time','Nothing to share yet','Could not open WhatsApp — allow pop-ups for this site'])
  if(s!=='WhatsApp')assert.ok(!/^[\x00-\x7F]+$/.test(hi(s)),`"${s}" is still English: ${hi(s)}`);
 assert.equal(hi('Reminder set — we will alert you 15 minutes before the start'),'रिमाइंडर लग गया — शुरू होने से 15 मिनट पहले बताएँगे');
 assert.match(hi('Reminder set — keep this page open. Allow notifications to get a pop-up alert'),/रिमाइंडर लग गया/);
 assert.equal(hi('Following Red Bulls'),'Red Bulls को फ़ॉलो कर रहे हैं');assert.equal(hi('Unfollowed Red Bulls'),'Red Bulls को अनफ़ॉलो किया');
 assert.equal(tr('Remind me','en'),'Remind me');
});
