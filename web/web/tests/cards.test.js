import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {fixtureCard,whenParts,dayDistance} from '../fixture-card.js';
import {matchCard,assignedSection,queueCard} from '../qm-ui.js';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const NOW=new Date(2026,10,18,10,0).getTime();
const nm=x=>({t1:'Patna <Kings>',t2:'Gaya & Co'}[x]||x),av=(id)=>`<span class="av">${id}</span>`;
const fx=(o={})=>({id:'f1',home:'t1',away:'t2',status:'scheduled',startsAt:'2026-11-18 16:30',venue:'Gandhi Maidan',label:'Group A · Round 2',...o});

test('whenParts parses the stored "YYYY-MM-DD HH:mm" form without Date-string quirks',()=>{
 const p=whenParts('2026-11-18 16:30');assert.equal(p.d,18);assert.equal(p.m,'Nov');assert.equal(p.time,'4:30 pm');
 assert.equal(whenParts('2026-11-18 00:05').time,'12:05 am');assert.equal(whenParts('2026-11-18').time,'');
 assert.equal(whenParts(''),null);assert.equal(whenParts('garbage'),null);
});
test('dayDistance counts calendar days',()=>{
 assert.equal(dayDistance(whenParts('2026-11-18 23:00'),NOW).text,'Today');assert.equal(dayDistance(whenParts('2026-11-19 09:00'),NOW).text,'Tomorrow');
 assert.equal(dayDistance(whenParts('2026-11-22 09:00'),NOW).text,'In 4 days');assert.equal(dayDistance(whenParts('2026-11-10 09:00'),NOW).tone,'danger');assert.equal(dayDistance(null,NOW).text,'Date TBD');
});
test('fixture card: both crests, date block, venue, XI state and the declare action',()=>{
 const h=fixtureCard(fx(),{teamId:'t1',now:NOW,ok:false,can:true,name:nm,av});
 assert.match(h,/class="fxc-date"[^>]*><b>18<\/b><span>Nov<\/span>/);assert.match(h,/Today/);assert.match(h,/4:30 pm/);assert.match(h,/Gandhi Maidan/);
 assert.match(h,/Playing XI pending/);assert.match(h,/data-act="declarexi" data-id="f1" data-team="t1"/);assert.match(h,/Declare Playing XI/);
 assert.equal((h.match(/class="av"/g)||[]).length,2);assert.match(h,/data-tone="warn"/,'today and no XI = needs attention');
});
test('fixture card: XI ready reads as done; read-only users get a status, not a button',()=>{
 const h=fixtureCard(fx({startsAt:'2026-11-25 09:00'}),{teamId:'t1',now:NOW,ok:true,can:false,name:nm,av});
 assert.match(h,/data-tone="ok"/);assert.match(h,/Playing XI ready/);assert.doesNotMatch(h,/data-act=/);
});
test('fixture card: postponed + TBD are explicit, opponent is the other side',()=>{
 const h=fixtureCard(fx({status:'postponed',startsAt:''}),{teamId:'t2',now:NOW,name:nm,av});
 assert.match(h,/Postponed/);assert.match(h,/TBD/);assert.match(h,/data-tone="danger"/);assert.match(h,/Gaya &amp; Co versus Patna &lt;Kings&gt;/);
});
test('fixture card escapes hostile names, venue and label',()=>{
 const h=fixtureCard(fx({venue:'<img src=x onerror=1>',label:'"><script>1</script>'}),{teamId:'t1',now:NOW,name:()=>'<b onmouseover=1>x</b>',av});
 assert.doesNotMatch(h,/<img src=x|<script>|<b onmouseover/);
});
test('no Home / Away wording in the fixture card',()=>assert.doesNotMatch(read('fixture-card.js').split('\n').filter(l=>!/^\s*(\/\/|\/\*)/.test(l)).join('\n'),/Home team|Away team|>Home<|>Away<|Visitor/));

const row=(o={})=>({match_id:'m1',team_a:'Patna <Kings>',team_b:'Gaya',overs:10,status:'scheduled',my_slot:'primary',other_scorer_email:'b@x.in',scheduled_at:new Date(NOW+36e5).toISOString(),setup_ok:true,...o});
test('QM card: crests, readiness meter, accessible name, buttons unchanged',()=>{
 const h=matchCard(row(),{now:NOW});
 assert.match(h,/class="av sm qm-av"/);assert.match(h,/role="group" aria-label="Match readiness: 2 of 3 ready"/);assert.match(h,/aria-label="Patna &lt;Kings&gt; versus Gaya"/);
 for(const a of ['startassigned','matchsettings'])assert.ok(h.includes(`data-act="${a}"`),a);assert.match(h,/data-live="0"/);
});
test('QM card: readiness counts time, toss and backup; live cards flag it; broken cards hide it',()=>{
 assert.match(matchCard(row({other_scorer_email:null,scheduled_at:null}),{now:NOW}),/0 of 3 ready/);
 assert.match(matchCard(row({status:'live'}),{now:NOW}),/data-live="1"/);
 const b=matchCard(row({setup_ok:false}),{now:NOW});assert.doesNotMatch(b,/qm-ready/);assert.match(b,/repairsetup/);
});
test('QM card: team logo lookup is used when given, initials otherwise',()=>{
 assert.match(matchCard(row(),{now:NOW,logoFor:n=>n==='Gaya'?'data:image/png;base64,AAAA':''}),/<img src="data:image\/png;base64,AAAA"/);
 assert.doesNotMatch(matchCard(row(),{now:NOW}),/<img/);
 assert.match(assignedSection([row()],{now:NOW,logoFor:()=>'data:image/png;base64,BBBB'}),/BBBB/);
 assert.match(queueCard(row(),{kind:'claim',label:'Score'},NOW),/qm-av/);
});
test('cards.css is token-only, linked between match-tabs and prestige',()=>{
 const css=read('cards.css'),h=read('index.html');assert.doesNotMatch(css,/#[0-9a-f]{3,8}\b/i);
 const l=[...h.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m=>m[1]);assert.ok(l.indexOf('cards.css')>l.indexOf('match-tabs.css')&&l.indexOf('cards.css')<l.indexOf('prestige.css'));
});

import {dateBlock,whenLabel} from '../fixture-card.js';
import {tr} from '../i18n.js';
test('dateBlock + whenLabel: shared tile and compact label',()=>{
 assert.match(dateBlock('2026-11-18 16:30','sm'),/class="fxc-date sm"[^>]*><b>18<\/b><span>Nov<\/span>/);assert.match(dateBlock(''),/TBD/);
 assert.deepEqual(whenLabel('2026-11-18 16:30',NOW),{text:'Today · 4:30 pm',tone:'warn'});
 assert.equal(whenLabel('',NOW).text,'Date TBD');assert.equal(whenLabel('2026-11-23 09:00',NOW).text,'In 5 days · 9:00 am');
});
test('every new card label has Hindi',()=>{
 for(const k of ['Today','Tomorrow','Past due','Playing XI pending','Playing XI ready','Declare Playing XI','Edit Playing XI','Upcoming matches · Playing XI','Time','Toss','Backup','Not scheduled','Start scoring','Set winner','Start','Match not started','TBD','no date'])assert.notEqual(tr(k,'hi'),k,k);
 assert.equal(tr('In 4 days','hi'),'4 दिन में');
});
test('source wiring: result card, tournament rows, home rows use the new pieces',()=>{
 const ui=read('ui.js'),v2=read('views2.js'),v1=read('views.js');
 assert.match(ui,/mc-chase/);assert.match(ui,/mc-tro/);assert.match(ui,/data-state=/);assert.match(ui,/role="progressbar"/);
 assert.match(v2,/fxrow fxp/);assert.match(v2,/dateBlock\(f\.startsAt/);assert.match(v2,/fx-res/);assert.match(v1,/whenLabel\(f\.startsAt\)/);
});
test('tournament fixture icon buttons have accessible names, in English and Hindi',()=>{
 const v2=read('views2.js');
 for(const [a,l] of [['editfix','Edit fixture'],['swapfix','Swap teams'],['delfix','Delete fixture']]){assert.match(v2,new RegExp(`data-act="${a}"[^>]*aria-label="${l}"`));assert.notEqual(tr(l,'hi'),l,l)}
});
test('public viewer cards carry the same data-state hooks and a when-chip on upcoming',()=>{
 const v=read('viewer.js');
 assert.match(v,/lcard vcard vfx vfx-live" data-state="live"/);assert.match(v,/vcard vfx vfx-done" data-state="done"/);assert.match(v,/vfx vfx-up[^\n]*data-state=/);assert.match(v,/class="vfx-pill"/);
});
