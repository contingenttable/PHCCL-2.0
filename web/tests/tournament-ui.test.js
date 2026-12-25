/* Step 2 in the real views: tournament screen with groups + knockouts, public schedule labels, presets, shared-ground clashes. */
import test from 'node:test';import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();globalThis.PHCCL_PUBLIC_CLOUD={};
const dom=new JSDOM('<!doctype html><body></body>');
for(const k of['window','document','navigator'])if(!(k in globalThis)||k==='window'||k==='document')try{Object.defineProperty(globalThis,k,{value:dom.window[k]??dom.window,configurable:true})}catch{}
const E=await import('../engine.js'),T=await import('../tournament.js'),{S}=await import('../state.js'),V2=await import('../views2.js'),{buildScheduleSnapshot}=await import('../cloud.js');

const PAY='"><img src=x onerror=alert(1)><script>alert(2)</script>';
function danger(html){const d=new JSDOM('<!doctype html><body>'+html+'</body>').window.document,bad=[];
 for(const el of d.body.querySelectorAll('*')){if(['SCRIPT','IFRAME','OBJECT','EMBED'].includes(el.tagName))bad.push(el.tagName);for(const a of el.getAttributeNames())if(/^on/i.test(a))bad.push(a);if(el.tagName==='IMG'&&el.getAttribute('src')==='x')bad.push('img src=x')}return bad}

function world(){
 const db=E.blank(),ids=['Red','Blue','Gold','Green'].map(n=>E.team(db,n,[n+'1',n+'2']).id);
 const t={id:'T',name:'Cup',teamIds:ids,format:'round-robin',defaultRules:{overs:10,players:11},tieBreakers:[...E.TIEBREAK_PRESETS.h2h.order]};
 t.groups=T.makeGroups(ids,{count:2});t.knockout={size:4,perGroup:2,thirdPlace:false};
 db.tournaments.push(t);db.fixtures.push(...T.groupFixtures(t),...T.buildKnockout(t,{size:4}));
 return {db,t,ids};
}

test('presets: every preset is a valid order and presetOf finds it again',()=>{
 for(const [k,p] of Object.entries(E.TIEBREAK_PRESETS)){assert.deepEqual(E.normalizeTieBreakers(p.order),p.order);assert.equal(E.presetOf({tieBreakers:p.order}),k)}
 assert.equal(E.presetOf({}),'default');assert.equal(E.presetOf({tieBreakers:['runsFor']}),'default');
});

test('tournament screen shows groups, placeholders for unknown knockout teams, and only offers Start when both teams are known',()=>{
 const {db,t}=world();S.db=db;
 S.ui.tourTab={[t.id]:'table'};
 assert.match(V2.tournaments(),/Group A/);assert.match(V2.tournaments(),/Points table/);assert.match(V2.tournaments(),/data-act="tourtab"/);
 S.ui.tourTab={[t.id]:'matches'};
 const html=V2.tournaments();
 assert.match(html,/Group A/);assert.match(html,/Group B/);assert.match(html,/2 groups/);
 assert.match(html,/Winner of Semi-final 1/);assert.match(html,/Winner of Group A/);assert.match(html,/Semi-final 2/);
 assert.match(html,/data-act="autosched"/);assert.match(html,/data-act="clashes"/);assert.match(html,/data-act="makeko"|data-act="updatebracket"/);
 const doc=new JSDOM('<body>'+html+'</body>').window.document,rows=[...doc.querySelectorAll('.fxrow')];
 const ko=rows.filter(r=>/Semi-final|Final/.test(r.textContent)),grp=rows.filter(r=>/Group [AB] · Round/.test(r.textContent));
 assert.equal(ko.length,3);assert.equal(grp.length,2);
 assert.ok(ko.every(r=>!r.querySelector('[data-act="startfix"]')),'no Start for undecided knockout fixtures');
 assert.ok(grp.every(r=>r.querySelector('[data-act="startfix"]')));
 assert.ok(grp.every(r=>/#\/v\/fixture\//.test(r.querySelector('.fx-menu a')?.getAttribute('href'))),'Preview stays reachable from the three-dot menu');
});

test('a level knockout match offers Set winner; the champion is shown after the final',()=>{
 const {db,t}=world();S.db=db;
 const mk=(f,ra,rb)=>{const inn=(b,o,r)=>({id:f.id+b,batting:b,bowling:o,events:r?[{id:f.id+b+'e',type:'ball',bat:r,wide:0,noBall:0,bye:0,legBye:0,completed:r,strikerId:'s',nonStrikerId:'n',bowlerId:'b'}]:[],striker:'',nonStriker:'',bowler:'',status:'completed',target:null});
  const m={id:'m'+f.id,tournamentId:'T',stage:f.stage,teamA:f.home,teamB:f.away,overs:1,rules:{ballsPerOver:6,maxWickets:10},status:'completed',innings:[inn(f.home,f.away,ra),inn(f.away,f.home,rb)]};db.matches.push(m);f.matchId=m.id;f.status='played'};
 for(const f of db.fixtures.filter(f=>f.stage==='group'))mk(f,6,1);
 T.resolveBracket(db,t);
 const [s1,s2,fin]=db.fixtures.filter(f=>f.stage&&f.stage!=='group');
 mk(s1,5,5);S.ui.tourTab={[t.id]:'matches'};
 let html=V2.tournaments();assert.match(html,new RegExp(`data-act="kowinner" data-id="${s1.id}"`));assert.doesNotMatch(html,/Champion:/);
 T.setKnockoutWinner(db,s1.id,s1.home,'Super over');mk(s2,9,1);T.resolveBracket(db,t);mk(fin,9,1);
 html=V2.tournaments();assert.match(html,/Champion:/);assert.doesNotMatch(html,/data-act="kowinner"/);
});

test('tournament screen stays safe with hostile group names, labels and venues',()=>{
 const {db,t}=world();S.db=db;
 t.name=PAY;t.groups.forEach(g=>g.name=PAY);db.fixtures.forEach(f=>{f.label=PAY;f.venue=PAY;f.startsAt='2026-11-14 09:00'});
 assert.deepEqual(danger(V2.tournaments()),[]);
});

test('public schedule names unresolved knockout sides instead of leaving them blank',()=>{
 const {db}=world(),items=buildScheduleSnapshot(db).items,ko=items.filter(i=>/Semi-final|Final/.test(i.tournament));
 assert.equal(ko.length,3);
 const sf1=ko.find(i=>/Semi-final 1/.test(i.tournament));assert.equal(sf1.home,'Winner of Group A');assert.equal(sf1.away,'Runner-up of Group B');
 const fin=ko.find(i=>/Final$/.test(i.tournament));assert.equal(fin.home,'Winner of Semi-final 1');
 assert.ok(items.every(i=>i.home&&i.away));
});

test('a ground shared by two tournaments is clash-checked across both',()=>{
 const {db,t,ids}=world(),other={id:'T2',name:'Plate',teamIds:ids,defaultRules:{overs:10}};db.tournaments.push(other);
 const a=db.fixtures.find(f=>f.tournamentId==='T'&&f.stage==='group'),b=T.newFixture(other,{home:ids[0],away:ids[1],startsAt:'2026-11-14 10:00',venue:'sector 21 ground'});
 a.startsAt='2026-11-14 09:00';a.venue='Sector 21 Ground';db.fixtures.push(b);
 const c=T.tourClashes(db,t);assert.ok(c.some(x=>x.type==='ground'));assert.ok(T.tourClashes(db,other).some(x=>x.type==='ground'));
 b.startsAt='2026-11-15 10:00';assert.equal(T.tourClashes(db,t).filter(x=>x.type==='ground').length,0);
});
