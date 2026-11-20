import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../reminder.js';
import * as D from '../dt-hi.js';

const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v))}};
const NOW=new Date(2026,10,19,10,0).getTime();           // Thu 19 Nov 2026, 10:00 local
const at=(d,h,mi=0)=>new Date(2026,10,d,h,mi).getTime();
const fx={id:'m1',home:'Alpha',away:'Bravo',startsAt:at(19,16,30),venue:'Patna'};

test('Hindi part of day and clock',()=>{
 const t=(h,m=0)=>D.timeHi(new Date(2026,10,19,h,m));
 assert.equal(t(0,15),'रात 12:15 बजे');assert.equal(t(3,59),'रात 3:59 बजे');assert.equal(t(4),'सुबह 4 बजे');
 assert.equal(t(9),'सुबह 9 बजे');assert.equal(t(11,59),'सुबह 11:59 बजे');assert.equal(t(12),'दोपहर 12 बजे');
 assert.equal(t(15,59),'दोपहर 3:59 बजे');assert.equal(t(16,30),'शाम 4:30 बजे');assert.equal(t(19,59),'शाम 7:59 बजे');
 assert.equal(t(20),'रात 8 बजे');assert.equal(t(23,5),'रात 11:05 बजे');
 assert.equal(D.timeHi('garbage'),'');
});
test('Hindi day words: today, tomorrow, weekday, far date',()=>{
 assert.equal(D.relDayHi(at(19,23),NOW),'आज');assert.equal(D.relDayHi(at(20,0),NOW),'कल');
 assert.equal(D.relDayHi(at(22,9),NOW),'रविवार');           // 22 Nov 2026 is a Sunday
 assert.equal(D.relDayHi(at(30,9),NOW),'30 नवंबर');
 assert.equal(D.dateHi(new Date(2026,11,25)),'25 दिसंबर 2026');
 assert.equal(D.whenHi('2026-11-20',NOW),'कल','date-only value never gets an invented time');
 assert.equal(D.whenHi(at(19,16,30),NOW),'आज शाम 4:30 बजे');
 assert.equal(D.whenHi(null,NOW),'');assert.ok(D._aligned);
 assert.equal(D.MON_HI.length,12);assert.equal(D.WDAY_HI.length,7);
});
test('Hindi and English tables agree month by month (guards against a shifted list)',()=>{
 for(let m=0;m<12;m++)assert.equal(D.dayHi(new Date(2026,m,5)),`5 ${D.MON_HI[m]}`);
 for(let d=0;d<7;d++)assert.equal(D.relDayHi(new Date(2026,10,22+d,9),NOW).length>0,true);
});

test('reminder message: English and Hindi, optional lines skipped',()=>{
 const en=R.reminderMessage({...fx,url:'https://x/m1',tournament:'Cup'},NOW);
 assert.equal(en,'🏏 Match starting soon: Alpha vs Bravo\n🕒 Today · 4:30 pm\n📍 Patna\n🏆 Cup\nLive score: https://x/m1');
 const hi=R.reminderMessage({...fx,lang:'hi'},NOW);
 assert.equal(hi,'🏏 मैच शुरू होने वाला है: Alpha बनाम Bravo\n🕒 आज शाम 4:30 बजे\n📍 Patna');
 assert.equal(R.reminderMessage({home:'A'},NOW),'');
 assert.equal(R.reminderMessage({home:'A',away:'B'},NOW),'🏏 Match starting soon: A vs B');
});
test('WhatsApp link encodes the whole message',()=>{
 const u=R.waLink('A & B\n🏏');assert.ok(u.startsWith('https://wa.me/?text='));
 assert.equal(decodeURIComponent(u.split('text=')[1]),'A & B\n🏏');assert.ok(!u.includes(' ')&&!u.includes('\n'));
});

test('toggle on / off, past matches refused, nothing stored for them',()=>{
 const s=mem();
 assert.equal(R.toggle({...fx,startsAt:at(19,9)},s,NOW),null,'already started');
 assert.equal(R.toggle({...fx,startsAt:'nope'},s,NOW),null);assert.equal(R.toggle({id:'x'},s,NOW),null);
 assert.deepEqual(R.load(s,NOW),[]);
 assert.equal(R.toggle(fx,s,NOW),true);assert.equal(R.has('m1',s,NOW),true);assert.equal(R.load(s,NOW).length,1);
 assert.equal(R.toggle(fx,s,NOW),false);assert.equal(R.has('m1',s,NOW),false);
});
test('idOf falls back to teams+time when a fixture has no id',()=>{
 const a=R.idOf({home:'A',away:'B',startsAt:at(20,9)});assert.ok(a.includes('A|B|'));
 assert.equal(a,R.idOf({home:'A',away:'B',startsAt:new Date(at(20,9))}));
 assert.equal(R.idOf({id:'z',home:'A',away:'B'}),'z');
});
test('alert fires once, only inside the lead window, never after the start',()=>{
 const s=mem();R.toggle(fx,s,NOW);
 assert.deepEqual(R.takeDue(s,at(19,15,0)),[],'30 min before: too early');
 const hit=R.takeDue(s,at(19,16,15));assert.equal(hit.length,1);assert.equal(hit[0].id,'m1');
 assert.deepEqual(R.takeDue(s,at(19,16,20)),[],'second tick: already fired');
 const s2=mem();R.toggle(fx,s2,NOW);assert.deepEqual(R.takeDue(s2,at(19,16,31)),[],'match already started');
 assert.equal(R.due([{id:'a',at:NOW+R.LEAD_MIN*60000,fired:false}],NOW).length,1,'exactly at the edge counts');
 assert.equal(R.due([{id:'a',at:NOW+R.LEAD_MIN*60000+1,fired:false}],NOW).length,0);
});
test('old reminders are forgotten, corrupt storage is survivable, list is capped',()=>{
 const s=mem();s.setItem(R.KEY,JSON.stringify([{id:'old',home:'A',away:'B',at:NOW-4*3600e3},{id:'ok',home:'A',away:'B',at:NOW+1e6},{id:'',at:NOW+1e6},{id:'bad',at:'zz'},null,7]));
 assert.deepEqual(R.load(s,NOW).map(r=>r.id),['ok']);
 s.setItem(R.KEY,'{not json');assert.deepEqual(R.load(s,NOW),[]);
 s.setItem(R.KEY,'{"a":1}');assert.deepEqual(R.load(s,NOW),[]);
 const big=mem();for(let i=0;i<30;i++)R.toggle({id:'f'+i,home:'A',away:'B',startsAt:NOW+(i+1)*3600e3},big,NOW);
 assert.equal(R.load(big,NOW).length,20);
 assert.deepEqual(R.load({getItem(){throw Error('blocked')}},NOW),[],'storage blocked (private mode)');
});
test('alert text in both languages',()=>{
 assert.equal(R.alertText({home:'A',away:'B',at:NOW+14*60000},'en',NOW),'A vs B starts in 14 min');
 assert.equal(R.alertText({home:'A',away:'B',at:NOW+14*60000},'hi',NOW),'A बनाम B — 14 मिनट में शुरू');
 assert.match(R.alertText({home:'A',away:'B',at:NOW+1000},'en',NOW),/in 1 min/);
});
test('watch(): notifies once through the callback and can be stopped',()=>{
 const s=mem();R.toggle(fx,s,NOW);
 const got=[];let t=at(19,15,0);                                   // 90 min before: nothing yet
 const stop=R.watch({notify:(x,r)=>got.push([x,r.id]),lang:()=>'en',store:()=>s,every:1e9,now:()=>t});
 assert.deepEqual(got,[]);stop();
 t=at(19,16,20);const stop2=R.watch({notify:(x,r)=>got.push([x,r.id]),lang:()=>'en',store:()=>s,every:1e9,now:()=>t});
 assert.deepEqual(got,[['Alpha vs Bravo starts in 10 min','m1']],'first tick after the window opens alerts');
 stop2();R.watch({notify:(x)=>got.push(x),store:()=>s,every:1e9,now:()=>t})();
 assert.equal(got.length,1,'a restarted watcher does not alert twice for the same match');
});
test('systemNotify / askPermission never throw and report honestly',async()=>{
 assert.equal(R.systemNotify('x',undefined),false);
 assert.equal(R.systemNotify('x',{permission:'denied'}),false);
 let shown;class N{constructor(t,o){shown=[t,o.body]}}N.permission='granted';
 assert.equal(R.systemNotify('hello',N),true);assert.deepEqual(shown,['PHCCL Live','hello']);
 assert.equal(R.systemNotify('x',class{constructor(){throw Error('no')}}),false);
 assert.equal(await R.askPermission(undefined),'unsupported');
 assert.equal(await R.askPermission({permission:'granted'}),'granted');
 assert.equal(await R.askPermission({permission:'default',requestPermission:async()=>'denied'}),'denied');
 assert.equal(await R.askPermission({permission:'default',requestPermission:async()=>{throw Error('x')}}),'denied');
});
