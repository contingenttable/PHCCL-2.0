/* Step 2: configurable tie-breakers, groups, knockout brackets, auto-scheduling and clash detection. Pure logic. */
import test from 'node:test';import assert from 'node:assert/strict';
import {standings,normalizeTieBreakers,DEFAULT_TIEBREAKERS} from '../engine.js';
import {roundRobin,makeGroups,groupFixtures,seedOrder,buildKnockout,newFixture,qualifiers,resolveBracket,fixtureResult,pendingTies,setKnockoutWinner,champion,sideLabel,
 parseWhen,fmtWhen,matchMinutes,findClashes,scheduleFixtures,applySchedule} from '../tournament.js';

const rules={ballsPerOver:6,maxWickets:10};
/* a finished 1-over match: team A batted first for ra runs (one ball), B replied with rb */
const mk=(id,A,B,ra,rb,extra={})=>{const inn=(t,o,r)=>({id:id+t,batting:t,bowling:o,events:r?[{id:id+t+'e',type:'ball',bat:r,wide:0,noBall:0,bye:0,legBye:0,completed:r,strikerId:'s',nonStrikerId:'n',bowlerId:'b'}]:[],striker:'',nonStriker:'',bowler:'',status:'completed',target:null});
 return {id,tournamentId:'T',teamA:A,teamB:B,overs:1,rules,status:'completed',innings:[inn(A,B,ra),inn(B,A,rb)],...extra}};
const order=r=>r.map(x=>x.id).join('');
const mkdb=(ids,ms,extra={})=>({teams:[],players:[],audit:[],fixtures:[],tournaments:[{id:'T',name:'Cup',teamIds:ids,...extra}],matches:ms});

/* ───────── tie-breakers ───────── */
test('tie-breaker list is validated and defaults to wins, NRR, head-to-head',()=>{
 assert.deepEqual(normalizeTieBreakers(undefined),DEFAULT_TIEBREAKERS);assert.deepEqual(normalizeTieBreakers([]),['wins','nrr','h2h']);
 assert.deepEqual(normalizeTieBreakers(['nrr','nrr','wins']),['nrr','wins']);
 assert.throws(()=>normalizeTieBreakers(['coin']),/Unknown tie-breaker/);assert.throws(()=>normalizeTieBreakers('wins'),/list/);
});
test('the tournament chooses which tie-breaker comes first',()=>{
 // P and Q both win once (2 pts). P has the better NRR, Q has scored more runs.
 const ms=[mk('1','P','R',6,1),mk('2','Q','S',20,18)];
 const ids=['P','Q','R','S'];
 assert.equal(order(standings(mkdb(ids,ms),'T')).slice(0,2),'PQ');                                  // default: NRR
 assert.equal(order(standings(mkdb(ids,ms,{tieBreakers:['runsFor']}),'T')).slice(0,2),'QP');
 assert.equal(order(standings(mkdb(ids,ms,{tieBreakers:['wins','runsAgainst']}),'T')).slice(0,2),'PQ');
 assert.equal(order(standings(mkdb(ids,ms,{tieBreakers:['lessLosses','runsFor']}),'T')).slice(0,2),'QP');
});
test('head-to-head between the tied teams can be put before NRR',()=>{
 // A and B both 2 wins; B has far the better NRR but lost to A.
 const ms=[mk('1','A','B',5,4),mk('2','A','C',5,4),mk('3','B','C',50,1),mk('4','B','D',50,1)];
 const ids=['A','B','C','D'];
 assert.equal(order(standings(mkdb(ids,ms),'T')).slice(0,2),'BA');
 assert.equal(order(standings(mkdb(ids,ms,{tieBreakers:['h2h','nrr']}),'T')).slice(0,2),'AB');
});
test('points always come before any tie-breaker',()=>{
 const ms=[mk('1','A','B',6,1),mk('2','C','D',2,1)];
 const r=standings(mkdb(['A','B','C','D'],ms,{tieBreakers:['lessLosses','runsAgainst']}),'T');
 assert.deepEqual(r.slice(0,2).map(x=>x.pts),[2,2]);assert.ok(r[2].pts===0);
});

/* ───────── round robin and groups ───────── */
test('round robin: everyone plays everyone once, never twice in a round, home/away balanced',()=>{
 const ids=['a','b','c','d'],fx=roundRobin(ids);
 assert.equal(fx.length,6);
 const pairs=new Set(fx.map(x=>[x.home,x.away].sort().join('-')));assert.equal(pairs.size,6);
 for(const r of new Set(fx.map(x=>x.round))){const t=fx.filter(x=>x.round===r).flatMap(x=>[x.home,x.away]);assert.equal(new Set(t).size,t.length)}
 for(const id of ids){const h=fx.filter(x=>x.home===id).length;assert.ok(h>=1&&h<=2,`${id} home ${h}`)}
 assert.equal(roundRobin(['a','b','c','d','e']).length,10);assert.equal(roundRobin(ids,{double:true}).length,12);assert.deepEqual(roundRobin(['a']),[]);
 const d=roundRobin(ids,{double:true});for(const x of d.slice(0,6))assert.ok(d.slice(6).some(y=>y.home===x.away&&y.away===x.home));
});
test('groups: snake distribution by seed, validated',()=>{
 const g=makeGroups([1,2,3,4,5,6,7,8].map(n=>'t'+n),{count:2});
 assert.deepEqual(g.map(x=>x.teamIds),[['t1','t4','t5','t8'],['t2','t3','t6','t7']]);assert.deepEqual(g.map(x=>x.name),['Group A','Group B']);
 assert.throws(()=>makeGroups(['a','b','c'],{count:2}),/at least 4/);assert.throws(()=>makeGroups(['a','b'],{count:9}),/1 to 8/);assert.throws(()=>makeGroups(['a','a','b','b'],{count:2}),/twice/);
 const t={id:'T',groups:g},fx=groupFixtures(t);
 assert.equal(fx.length,12);assert.ok(fx.every(f=>f.stage==='group'&&f.groupId&&f.status==='scheduled'&&f.matchId===null));
 assert.ok(fx.filter(f=>f.groupId===g[0].id).every(f=>g[0].teamIds.includes(f.home)&&g[0].teamIds.includes(f.away)));
});
test('group tables only count their own group, and knockout matches never count',()=>{
 const g=makeGroups(['T1','T2','T3','T4'],{count:2}),t={id:'T',name:'Cup',teamIds:['T1','T2','T3','T4'],groups:g};
 const db={tournaments:[t],matches:[mk('1',g[0].teamIds[0],g[0].teamIds[1],6,1,{stage:'group'}),mk('2',g[1].teamIds[0],g[1].teamIds[1],6,1),mk('3',g[0].teamIds[1],g[0].teamIds[0],9,1,{stage:'sf'})]};
 const a=standings(db,'T',g[0].id);assert.equal(a.length,2);assert.equal(a[0].id,g[0].teamIds[0]);assert.equal(a[0].p,1);assert.equal(a[0].pts,2);
 assert.equal(standings(db,'T',g[1].id).length,2);assert.deepEqual(standings(db,'T','nope'),[]);
 assert.equal(standings(db,'T').reduce((n,r)=>n+r.p,0),4);   // overall table: 2 group matches, the semi-final is ignored
});

/* ───────── knockout brackets ───────── */
test('standard seeding',()=>{assert.deepEqual(seedOrder(4),[1,4,2,3]);assert.deepEqual(seedOrder(8),[1,8,4,5,2,7,3,6]);assert.deepEqual(seedOrder(2),[1,2])});
test('semi-final bracket: 1v4, 2v3, then the final',()=>{
 const fx=buildKnockout({id:'T'},{size:4}),[s1,s2,f]=fx;
 assert.deepEqual(fx.map(x=>x.stage),['sf','sf','final']);assert.deepEqual(fx.map(x=>x.label),['Semi-final 1','Semi-final 2','Final']);
 assert.deepEqual([s1.homeFrom,s1.awayFrom],[{type:'seed',seed:1},{type:'seed',seed:4}]);assert.deepEqual([s2.homeFrom,s2.awayFrom],[{type:'seed',seed:2},{type:'seed',seed:3}]);
 assert.deepEqual([f.homeFrom,f.awayFrom],[{type:'winner',fixtureId:s1.id},{type:'winner',fixtureId:s2.id}]);
 assert.ok(fx.every(x=>x.home===''&&x.away===''&&x.status==='scheduled'));
 assert.equal(sideLabel(f,'home',fx),'Winner of Semi-final 1');assert.equal(sideLabel(s1,'away',fx),'Qualifier 4');
});
test('byes go to the top seeds when the field is not a power of two',()=>{
 const fx=buildKnockout({id:'T'},{size:6}),qf=fx.filter(f=>f.stage==='qf'),sf=fx.filter(f=>f.stage==='sf');
 assert.equal(qf.length,2);assert.deepEqual(qf.map(f=>[f.homeFrom.seed,f.awayFrom.seed]),[[4,5],[3,6]]);
 assert.deepEqual(sf[0].homeFrom,{type:'seed',seed:1});assert.deepEqual(sf[0].awayFrom,{type:'winner',fixtureId:qf[0].id});assert.deepEqual(sf[1].homeFrom,{type:'seed',seed:2});
 assert.equal(buildKnockout({id:'T'},{size:2}).length,1);assert.equal(buildKnockout({id:'T'},{size:8}).length,7);
 assert.throws(()=>buildKnockout({id:'T'},{size:1}),/2 to 16/);assert.throws(()=>buildKnockout({id:'T'},{size:17}),/2 to 16/);
});
test('third-place match takes the two semi-final losers',()=>{
 const fx=buildKnockout({id:'T'},{size:4,thirdPlace:true}),th=fx.find(f=>f.stage==='third'),sf=fx.filter(f=>f.stage==='sf');
 assert.deepEqual([th.homeFrom,th.awayFrom],[{type:'loser',fixtureId:sf[0].id},{type:'loser',fixtureId:sf[1].id}]);
 assert.equal(buildKnockout({id:'T'},{size:2,thirdPlace:true}).some(f=>f.stage==='third'),false);
});

/* a whole tournament: 2 groups -> semi-finals -> final */
function league(){
 const ids=['T1','T2','T3','T4'],g=makeGroups(ids,{count:2});                         // A: T1,T4   B: T2,T3
 const t={id:'T',name:'Cup',teamIds:ids,groups:g,knockout:{size:4,perGroup:2,thirdPlace:false}};
 const db={teams:[],players:[],audit:[],tournaments:[t],matches:[],fixtures:[]};
 db.fixtures.push(...groupFixtures(t),...buildKnockout(t,{size:4}));
 return {db,t,g};
}
const play=(db,f,ra,rb,stage)=>{const m=mk('m'+f.id,f.home,f.away,ra,rb,{stage});db.matches.push(m);f.matchId=m.id;f.status='played';return m};
test('knockout fills itself in as the league and the rounds finish',()=>{
 const {db,t}=league(),gf=db.fixtures.filter(f=>f.stage==='group'),ko=db.fixtures.filter(f=>f.stage!=='group'&&f.stage);
 assert.equal(qualifiers(db,t).ready,false);assert.deepEqual(resolveBracket(db,t),[]);
 for(const f of gf)play(db,f,6,1,'group');                                           // home side wins each group match
 const q=qualifiers(db,t);assert.equal(q.ready,true);assert.equal(q.seeds.length,4);
 const w=resolveBracket(db,t);assert.equal(w.length,4);
 const [s1,s2,fin]=ko;
 // A1 v B2 and B1 v A2
 const wa=t.groups[0],wb=t.groups[1];
 const top=g=>standings(db,'T',g.id).map(x=>x.id);
 assert.deepEqual([s1.home,s1.away],[top(wa)[0],top(wb)[1]]);assert.deepEqual([s2.home,s2.away],[top(wb)[0],top(wa)[1]]);
 assert.equal(fin.home,'');assert.deepEqual(resolveBracket(db,t),[]);                 // idempotent
 play(db,s1,9,3,'sf');assert.equal(fixtureResult(db,s1).winner,s1.home);
 resolveBracket(db,t);assert.equal(fin.home,s1.home);assert.equal(fin.away,'');
 play(db,s2,3,9,'sf');resolveBracket(db,t);assert.equal(fin.away,s2.away);
 assert.equal(champion(db,t),null);play(db,fin,8,2,'final');assert.equal(champion(db,t),fin.home);
});
test('a tied knockout match needs a named winner before the bracket moves on',()=>{
 const {db,t}=league();for(const f of db.fixtures.filter(f=>f.stage==='group'))play(db,f,6,1,'group');
 resolveBracket(db,t);const [s1,s2,fin]=db.fixtures.filter(f=>f.stage&&f.stage!=='group');
 play(db,s1,5,5,'sf');
 assert.equal(fixtureResult(db,s1),null);assert.deepEqual(pendingTies(db,t).map(f=>f.id),[s1.id]);resolveBracket(db,t);assert.equal(fin.home,'');
 assert.throws(()=>setKnockoutWinner(db,s1.id,s1.home,' '),/Reason/);assert.throws(()=>setKnockoutWinner(db,s1.id,'T9','Super over'),/one of the two/);assert.throws(()=>setKnockoutWinner(db,'x',s1.home,'Super over'),/not found/);
 setKnockoutWinner(db,s1.id,s1.away,'Won the super over');
 assert.equal(fixtureResult(db,s1).decided,'manual');assert.deepEqual(pendingTies(db,t),[]);assert.equal(db.audit.at(-1).action,'knockout_winner');
 resolveBracket(db,t);assert.equal(fin.home,s1.away);
 assert.throws(()=>setKnockoutWinner(db,fin.id,'T1','x'),/Both teams/);
});
test('a fixture whose match already started is never rewritten',()=>{
 const {db,t}=league();for(const f of db.fixtures.filter(f=>f.stage==='group'))play(db,f,6,1,'group');
 const s1=db.fixtures.find(f=>f.stage==='sf');s1.matchId='started';resolveBracket(db,t);assert.equal(s1.home,'');
});
test('league without groups: top of the table qualifies',()=>{
 const ids=['A','B','C','D'],t={id:'T',name:'L',teamIds:ids,knockout:{size:2}};
 const db={teams:[],audit:[],tournaments:[t],matches:[mk('1','A','B',6,1),mk('2','C','D',6,1),mk('3','A','C',6,1),mk('4','B','D',6,1),mk('5','A','D',6,1),mk('6','B','C',6,1)],
  fixtures:[...roundRobin(ids).map(x=>newFixture(t,{...x,status:'played'})),...buildKnockout(t,{size:2})]};
 const fin=db.fixtures.find(f=>f.stage==='final');resolveBracket(db,t);
 assert.deepEqual([fin.home,fin.away],['A','B']);
});

/* ───────── date helpers ───────── */
test('parseWhen / fmtWhen',()=>{
 assert.equal(fmtWhen(parseWhen('2026-11-14 09:05')),'2026-11-14 09:05');assert.equal(parseWhen('2026-11-14T9:05')-parseWhen('2026-11-14 09:00'),5);
 for(const bad of ['2026-02-31 10:00','2026-11-14 25:00','tomorrow','','2026-11-14',null])assert.equal(parseWhen(bad),null,String(bad));
 assert.equal(matchMinutes(10),115);assert.equal(matchMinutes(20),205);
});

/* ───────── clash detection ───────── */
const fxAt=(id,home,away,startsAt,venue,extra={})=>({id,tournamentId:'T',home,away,startsAt,venue,status:'scheduled',matchId:null,history:[],...extra});
test('finds a ground booked twice, case and spacing ignored',()=>{
 const c=findClashes([fxAt('1','A','B','2026-11-14 09:00','Sector 21 Ground'),fxAt('2','C','D','2026-11-14 10:00','sector  21 ground'),fxAt('3','E','F','2026-11-14 12:00','Sector 21 Ground')],{durationMin:120});
 assert.equal(c.length,1);assert.deepEqual([c[0].type,c[0].fixtureIds,c[0].minutes],['ground',['1','2'],60]);
 assert.equal(findClashes([fxAt('1','A','B','2026-11-14 09:00','G1'),fxAt('2','C','D','2026-11-14 11:00','G1')],{durationMin:120}).length,0);   // back to back is fine
});
test('finds a team playing too close together or at the same time',()=>{
 const f=[fxAt('1','A','B','2026-11-14 09:00','G1'),fxAt('2','A','C','2026-11-14 09:30','G2'),fxAt('3','B','D','2026-11-14 12:00','G3')];
 const c=findClashes(f,{durationMin:120,restMin:0});assert.deepEqual(c.map(x=>[x.type,x.teamId]),[['team','A']]);
 assert.deepEqual(findClashes(f,{durationMin:120,restMin:60}).map(x=>x.teamId),['A']);                                         // exactly 60 minutes of rest is enough
 const c2=findClashes(f,{durationMin:120,restMin:90});assert.deepEqual(c2.map(x=>x.teamId).sort(),['A','B']);                  // B has only 60 min between 1 and 3
});
test('cancelled, postponed, played and unreadable fixtures never clash',()=>{
 const base=fxAt('1','A','B','2026-11-14 09:00','G1');
 for(const x of [fxAt('2','A','B','2026-11-14 09:00','G1',{status:'cancelled'}),fxAt('2','A','B','2026-11-14 09:00','G1',{status:'postponed'}),fxAt('2','A','B','2026-11-14 09:00','G1',{status:'played'}),fxAt('2','A','B','soon','G1'),fxAt('2','A','B','','')])
  assert.deepEqual(findClashes([base,x]),[]);
 assert.deepEqual(findClashes([base,fxAt('2','','','2026-11-14 09:00','')]),[]);                                               // unknown teams and no venue: nothing to compare
});

/* ───────── auto-scheduling ───────── */
const rr=ids=>roundRobin(ids).map(x=>newFixture({id:'T'},{...x}));
test('auto-schedule fills grounds, dates and slots without a single clash',()=>{
 const fx=rr(['A','B','C','D']),r=scheduleFixtures(fx,{grounds:['G1','G2'],dates:['2026-11-14','2026-11-15','2026-11-16'],slots:['09:00','13:00'],durationMin:100});
 assert.equal(r.assigned.length,6);assert.equal(r.unscheduled.length,0);
 applySchedule(fx,r.assigned);
 assert.deepEqual(findClashes(fx,{durationMin:100,restMin:60}),[]);
 for(const id of ['A','B','C','D'])for(const d of ['2026-11-14','2026-11-15','2026-11-16'])assert.ok(fx.filter(f=>[f.home,f.away].includes(id)&&f.startsAt.startsWith(d)).length<=1,`${id} ${d}`);
 assert.ok(fx.every(f=>['G1','G2'].includes(f.venue)&&parseWhen(f.startsAt)!==null));assert.equal(fx[0].history.at(-1).reason,'Auto-scheduled');
});
test('auto-schedule reports what does not fit instead of double-booking',()=>{
 const fx=rr(['A','B','C','D']),r=scheduleFixtures(fx,{grounds:['G1','G2'],dates:['2026-11-14','2026-11-15'],slots:['09:00','13:00'],durationMin:100});
 assert.equal(r.assigned.length,4);assert.equal(r.unscheduled.length,2);assert.match(r.unscheduled[0].reason,/No free ground/);
 applySchedule(fx,r.assigned);assert.deepEqual(findClashes(fx,{durationMin:100,restMin:60}),[]);
 const r2=scheduleFixtures(fx,{grounds:['G1','G2'],dates:['2026-11-14','2026-11-15'],slots:['09:00','13:00'],durationMin:100,maxPerDay:2,restMin:60});   // only the two left over are placed
 assert.equal(r2.assigned.length+r2.unscheduled.length,2);
});
test('auto-schedule respects bookings that already exist and leaves timed fixtures alone',()=>{
 const fx=rr(['A','B']),other=[fxAt('x','P','Q','2026-11-14 09:00','G1')];
 const r=scheduleFixtures(fx,{grounds:['G1'],dates:['2026-11-14'],slots:['09:00','13:00'],durationMin:100,existing:other});
 assert.equal(r.assigned[0].startsAt,'2026-11-14 13:00');
 const timed=[fxAt('t','A','B','2026-11-20 10:00','G9')];assert.equal(scheduleFixtures(timed,{grounds:['G1'],dates:['2026-11-14'],slots:['09:00']}).assigned.length,0);
 assert.equal(scheduleFixtures(timed,{grounds:['G1'],dates:['2026-11-14'],slots:['09:00'],reschedule:true}).assigned.length,1);
});
test('auto-schedule puts knockout rounds after the matches they depend on',()=>{
 const t={id:'T'},ko=buildKnockout(t,{size:4}),r=scheduleFixtures(ko,{grounds:['G1','G2'],dates:['2026-11-20','2026-11-21'],slots:['09:00','13:00'],durationMin:100,restMin:60});
 assert.equal(r.assigned.length,3);const at=id=>parseWhen(r.assigned.find(a=>a.fixtureId===id).startsAt);
 const [s1,s2,fin]=ko;assert.ok(at(fin.id)>=Math.max(at(s1.id),at(s2.id))+100+60);
 const tight=scheduleFixtures(ko,{grounds:['G1'],dates:['2026-11-20'],slots:['09:00'],durationMin:100});
 assert.equal(tight.assigned.length,1);assert.equal(tight.unscheduled.length,2);assert.match(tight.unscheduled.at(-1).reason,/could not be scheduled|No free/);
});
test('auto-schedule input is validated',()=>{
 const fx=rr(['A','B']);
 assert.throws(()=>scheduleFixtures(fx,{grounds:[],dates:['2026-11-14'],slots:['09:00']}),/ground/);
 assert.throws(()=>scheduleFixtures(fx,{grounds:['G'],dates:[],slots:['09:00']}),/date/);
 assert.throws(()=>scheduleFixtures(fx,{grounds:['G'],dates:['2026-11-14'],slots:[]}),/slot/);
 assert.throws(()=>scheduleFixtures(fx,{grounds:['G'],dates:['2026-13-14'],slots:['09:00']}),/not a valid/);
 assert.throws(()=>scheduleFixtures(fx,{grounds:['G'],dates:['2026-11-14'],slots:['9am']}),/not a valid/);
});

test('knockouts are scheduled only after every league match, even when the league fills several days',()=>{
 const ids=Array.from({length:8},(_,i)=>'t'+(i+1)),t={id:'X',teamIds:ids,defaultRules:{overs:10}};
 t.groups=makeGroups(ids,{count:2});t.knockout={size:4,perGroup:2};
 const fx=[...groupFixtures(t),...buildKnockout(t,{size:4})],dur=matchMinutes(10);
 const r=scheduleFixtures(fx,{grounds:['Ground 1','Ground 2'],dates:['2026-11-14','2026-11-15','2026-11-16','2026-11-17','2026-11-18'],slots:['09:00','14:00'],durationMin:dur,restMin:60});
 assert.equal(r.unscheduled.length,0);applySchedule(fx,r.assigned);
 assert.deepEqual(findClashes(fx,{durationMin:dur,restMin:60}),[]);
 const lastLeague=Math.max(...fx.filter(f=>f.stage==='group').map(f=>parseWhen(f.startsAt)+dur));
 for(const f of fx.filter(f=>f.stage!=='group'))assert.ok(parseWhen(f.startsAt)>=lastLeague+60,`${f.label} starts ${f.startsAt}`);
 // if a league match cannot be placed, the knockouts are held back rather than put in front of it
 const fresh=[...groupFixtures(t),...buildKnockout(t,{size:4})],tight=scheduleFixtures(fresh,{grounds:['Ground 1'],dates:['2026-11-14'],slots:['09:00'],durationMin:dur});
 assert.equal(tight.assigned.length,1);assert.ok(tight.unscheduled.some(u=>/league matches could not all be scheduled/.test(u.reason)));
});
