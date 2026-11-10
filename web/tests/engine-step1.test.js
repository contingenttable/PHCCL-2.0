/* Step 1: retirements, timed out, penalty runs, substitutes, manual revised target, undo/redo. Pure logic, no DOM. */
import test from 'node:test';import assert from 'node:assert/strict';
import {blank,team,player,match,setPosition,record,project,emptyInnings,standings,
 retire,timedOut,awardPenalty,carryPenalties,substitute,cantPlay,
 reviseTarget,clearRevisedTarget,oversFor,ballsFor,inningsState,chaseResult,undoBall,redoBall,canRedo} from '../engine.js';
import {outcome,resultText,chase} from '../insights.js';
import {winProbability} from '../winprob.js';
import {overlayModel} from '../overlay-model.js';
import {buildSnapshot} from '../snapshot.js';

function setup(overs=5,rules={maxWickets:3}){
 const db=blank(),a=team(db,'Alpha',['A1','A2','A3','A4']),b=team(db,'Bravo',['B1','B2','B3','B4']);
 const m=match(db,a.id,b.id,overs,rules),i=m.innings[0];
 setPosition(i,'striker',a.roster[0]);setPosition(i,'nonStriker',a.roster[1]);setPosition(i,'bowler',b.roster[0]);
 return {db,a,b,m,i};
}
const runsOf=(inn,m,n)=>{for(let left=n;left>0;left-=6)record(inn,{bat:Math.min(6,left)},m.rules)};
/* Alpha made 30 in 5 balls; Bravo are chasing 31 */
function chaseSetup(){
 const s=setup(5,{maxWickets:3});const {m,a,b,i}=s;
 runsOf(i,m,30);i.status='completed';
 const j=emptyInnings(b.id,a.id);j.target=project(i,m.rules).runs+1;m.innings.push(j);
 setPosition(j,'striker',b.roster[0]);setPosition(j,'nonStriker',b.roster[1]);setPosition(j,'bowler',a.roster[0]);
 return {...s,j};
}
const finish=(s,runs,revise)=>{if(revise)reviseTarget(s.db,s.m,revise);runsOf(s.j,s.m,runs);s.j.status='completed';s.m.status='completed';return s};

/* ───────── retirements and timed out ───────── */
test('retired hurt: not a wicket, the batter leaves the crease and may return',()=>{
 const {m,i,a}=setup();record(i,{bat:2},m.rules);
 retire(i,{playerId:a.roster[0],kind:'hurt'},m.rules);
 let p=project(i,m.rules);
 assert.equal(p.wickets,0);assert.equal(p.striker,'');
 assert.equal(p.batters[a.roster[0]].retired,true);assert.equal(p.batters[a.roster[0]].out,null);assert.equal(p.batters[a.roster[0]].runs,2);
 setPosition(i,'striker',a.roster[0]);          // he comes back
 p=project(i,m.rules);assert.equal(p.striker,a.roster[0]);assert.equal(p.batters[a.roster[0]].retired,undefined);assert.equal(p.batters[a.roster[0]].runs,2);
});
test('retired out is a wicket with no bowler credit',()=>{
 const {m,i,a,b}=setup();
 retire(i,{playerId:a.roster[1],kind:'out'},m.rules);
 const p=project(i,m.rules);
 assert.equal(p.wickets,1);assert.equal(p.batters[a.roster[1]].out.kind,'retired_out');assert.equal(p.nonStriker,'');
 assert.equal(p.bowlers[b.roster[0]]?.wickets||0,0);assert.equal(p.fow.length,1);
});
test('timed out is a wicket between balls, credited to nobody',()=>{
 const {m,i,a,b}=setup();
 record(i,{wicket:{kind:'caught',playerId:a.roster[0],fielderId:b.roster[1]}},m.rules);
 setPosition(i,'striker',a.roster[2]);
 timedOut(i,{playerId:a.roster[2]},m.rules);
 const p=project(i,m.rules);
 assert.equal(p.wickets,2);assert.equal(p.batters[a.roster[2]].out.kind,'timed_out');assert.equal(p.bowlers[b.roster[0]].wickets,1);assert.equal(p.balls,1);
});
test('retire / timed out guards',()=>{
 const {m,i,a}=setup(5,{maxWickets:1});
 assert.throws(()=>retire(i,{playerId:a.roster[2],kind:'hurt'},m.rules),/crease/);
 assert.throws(()=>retire(i,{playerId:a.roster[0],kind:'sick'},m.rules),/hurt/);
 retire(i,{playerId:a.roster[0],kind:'out'},m.rules);
 setPosition(i,'striker',a.roster[2]);
 assert.throws(()=>timedOut(i,{playerId:a.roster[2]},m.rules),/All out/);
 i.status='completed';assert.throws(()=>retire(i,{playerId:a.roster[1],kind:'hurt'},m.rules),/ended/);
});
test('a ball cannot carry a timed-out wicket, and a dismissed batter cannot come back in',()=>{
 const {m,i,a,b}=setup();
 assert.throws(()=>record(i,{wicket:{kind:'timed_out',playerId:a.roster[0]}},m.rules),/between balls/);
 record(i,{wicket:{kind:'caught',playerId:a.roster[0],fielderId:b.roster[1]}},m.rules);
 assert.throws(()=>setPosition(i,'striker',a.roster[0]),/already out/);
});

/* ───────── penalty runs ───────── */
test('penalty runs go to the side total, not to a batter or bowler, and are not a ball',()=>{
 const {m,i,a,b}=setup();record(i,{bat:1},m.rules);
 awardPenalty(m,{teamId:a.id,runs:5,reason:'Fielding side misconduct'});
 const p=project(i,m.rules);
 assert.equal(p.runs,6);assert.equal(p.extras.penalty,5);assert.equal(p.balls,1);
 assert.equal(p.batters[a.roster[0]].runs,1);assert.equal(p.bowlers[b.roster[0]].runs,1);
});
test('penalty to the fielding side waits and is carried into their innings once, never counted in the other innings',()=>{
 const {m,i,a,b}=setup();
 awardPenalty(m,{teamId:b.id,runs:5});
 assert.equal(project(i,m.rules).runs,0);
 const nx=emptyInnings(b.id,a.id);carryPenalties(m,nx);carryPenalties(m,nx);
 assert.equal(project(nx,m.rules).runs,5);assert.equal(nx.events.filter(e=>e.type==='penalty').length,1);
});
test('penalty to the first-innings side during the chase raises the target (unless it was revised)',()=>{
 const s=chaseSetup(),{m,a,j}=s;
 awardPenalty(m,{teamId:a.id,runs:5});
 assert.equal(project(m.innings[0],m.rules).runs,35);assert.equal(j.target,36);
 reviseTarget(s.db,m,{target:20,overs:3,reason:'Rain'});
 awardPenalty(m,{teamId:a.id,runs:5});
 assert.equal(j.target,20);
});
test('penalty validation',()=>{
 const {m,a}=setup();
 for(const r of [0,21,2.5,'x'])assert.throws(()=>awardPenalty(m,{teamId:a.id,runs:r}),/whole number/);
 assert.throws(()=>awardPenalty(m,{teamId:'nope',runs:5}),/two teams/);
 m.status='completed';assert.throws(()=>awardPenalty(m,{teamId:a.id,runs:5}),/complete/);
});

/* ───────── substitutes ───────── */
test('a fielding substitute can catch but cannot bat, bowl or stump',()=>{
 const {db,m,i,a,b}=setup(),guest=player(db,'Guest');
 substitute(db,m,{teamId:b.id,inId:guest,kind:'fielding'});
 assert.match(cantPlay(m,guest,'bat'),/cannot bat or bowl/);assert.match(cantPlay(m,guest,'bowl'),/cannot bat or bowl/);assert.equal(cantPlay(m,guest,'field'),'');
 assert.throws(()=>setPosition(i,'bowler',guest,m),/cannot bat or bowl/);
 assert.throws(()=>record(i,{wicket:{kind:'stumped',playerId:a.roster[0],fielderId:guest}},m.rules),/keep wicket/);
 record(i,{wicket:{kind:'caught',playerId:a.roster[0],fielderId:guest}},m.rules);
 assert.equal(project(i,m.rules).fielders[guest].catches,1);
});
test('a concussion replacement can bat and bowl; the player taken off cannot play again',()=>{
 const {db,m,i,a}=setup(),guest=player(db,'Guest2');
 substitute(db,m,{teamId:a.id,inId:guest,outId:a.roster[1],kind:'concussion'});
 assert.equal(cantPlay(m,guest,'bat'),'');assert.equal(cantPlay(m,guest,'bowl'),'');
 assert.match(cantPlay(m,a.roster[1],'bat'),/cannot play again/);
 assert.throws(()=>setPosition(i,'nonStriker',a.roster[1],m),/cannot play again/);
 setPosition(i,'nonStriker',guest,m);assert.equal(project(i,m.rules).nonStriker,guest);
});
test('substitute validation',()=>{
 const {db,m,a,b}=setup(),guest=player(db,'Guest3');
 assert.throws(()=>substitute(db,m,{teamId:a.id,inId:b.roster[1],kind:'fielding'}),/other team/);
 assert.throws(()=>substitute(db,m,{teamId:a.id,inId:guest,kind:'concussion'}),/who is being replaced/i);
 assert.throws(()=>substitute(db,m,{teamId:a.id,inId:guest,kind:'magic'}),/fielding.*concussion/);
 substitute(db,m,{teamId:a.id,inId:guest,kind:'fielding'});
 assert.throws(()=>substitute(db,m,{teamId:a.id,inId:guest,kind:'fielding'}),/already a substitute/);
 m.status='completed';assert.throws(()=>substitute(db,m,{teamId:a.id,inId:guest,kind:'fielding'}),/complete/);
});

/* ───────── manual revised target ───────── */
test('revised target shortens the chase and is audited',()=>{
 const s=chaseSetup(),{db,m,i,j}=s;
 const rev=reviseTarget(db,m,{target:20,overs:3,reason:'Rain'});
 assert.equal(j.target,20);assert.equal(oversFor(m,j),3);assert.equal(ballsFor(m,j),18);assert.equal(oversFor(m,i),5);assert.equal(rev.from,31);
 assert.equal(db.audit.at(-1).action,'revised_target');
 const c=chase(m,j);assert.equal(c.need,20);assert.equal(c.left,18);
 reviseTarget(db,m,{target:18,overs:3,reason:'More rain'});assert.equal(j.revisions.length,2);assert.equal(j.revised.from,31);assert.equal(j.revisions[0].target,20);assert.equal(j.target,18);
});
test('revised target guards',()=>{
 const s=chaseSetup(),{db,m,j}=s;
 assert.throws(()=>reviseTarget(db,m,{target:20,overs:3,reason:' '}),/Reason/);
 assert.throws(()=>reviseTarget(db,m,{target:0,overs:3,reason:'Rain'}),/Revised target/);
 assert.throws(()=>reviseTarget(db,m,{target:20,overs:6,reason:'Rain'}),/Revised overs/);
 runsOf(j,m,12);runsOf(j,m,0);for(let k=0;k<12;k++)record(j,{bat:0},m.rules);         // 14 balls = 2.2 overs faced
 assert.throws(()=>reviseTarget(db,m,{target:20,overs:2,reason:'Rain'}),/already faced/);
 j.status='completed';assert.throws(()=>reviseTarget(db,m,{target:20,overs:3,reason:'Rain'}),/live/);
});
test('innings ends by revised overs, wickets or target',()=>{
 const s=chaseSetup(),{db,m,j}=s;
 reviseTarget(db,m,{target:25,overs:3,reason:'Rain'});
 for(let k=0;k<17;k++)record(j,{bat:1},m.rules);
 assert.deepEqual(inningsState(m,j),{over:false,reason:''});
 record(j,{bat:1},m.rules);assert.equal(inningsState(m,j).reason,'overs');
});
test('result with a revised target: tie at target-1, chase win, defended margin',()=>{
 let s=finish(chaseSetup(),19,{target:20,overs:3,reason:'Rain'});
 assert.equal(chaseResult(s.m,project(s.i,s.m.rules),project(s.j,s.m.rules)),'tie');
 assert.equal(outcome(s.m).tie,true);assert.equal(resultText(s.m,x=>x),'Match tied');
 s=finish(chaseSetup(),20,{target:20,overs:3,reason:'Rain'});
 let o=outcome(s.m);assert.equal(o.winner,s.b.id);assert.equal(o.by,'wickets');assert.equal(o.margin,3);assert.match(o.text,/revised target/);
 s=finish(chaseSetup(),10,{target:20,overs:3,reason:'Rain'});
 o=outcome(s.m);assert.equal(o.winner,s.a.id);assert.equal(o.by,'runs');assert.equal(o.margin,9);assert.match(o.text,/revised target/);
});
test('matches without a revised target are decided exactly as before',()=>{
 let s=finish(chaseSetup(),30);assert.equal(outcome(s.m).tie,true);
 s=finish(chaseSetup(),31);assert.equal(outcome(s.m).by,'wickets');assert.doesNotMatch(outcome(s.m).text,/revised/);
 s=finish(chaseSetup(),25);assert.equal(outcome(s.m).margin,5);
});
test('standings follow the revised target',()=>{
 for(const [runs,winner] of [[20,'b'],[10,'a'],[19,null]]){
  const s=finish(chaseSetup(),runs,{target:20,overs:3,reason:'Rain'});
  s.db.tournaments.push({id:'t1',name:'T',teamIds:[s.a.id,s.b.id]});s.m.tournamentId='t1';
  const t=standings(s.db,'t1');
  if(winner){assert.equal(t[0].id,s[winner].id);assert.equal(t[0].pts,2);assert.equal(t[1].pts,0)}
  else{assert.equal(t[0].pts,1);assert.equal(t[1].pts,1);assert.equal(t[0].t,1)}
 }
});
test('clearing a revised target restores the original',()=>{
 const {db,m,j}=chaseSetup();reviseTarget(db,m,{target:20,overs:3,reason:'Rain'});
 assert.equal(clearRevisedTarget(db,m),31);assert.equal(j.target,31);assert.equal(j.revised,undefined);assert.equal(oversFor(m,j),5);
 assert.throws(()=>clearRevisedTarget(db,m),/No revised/);
});

/* ───────── undo / redo ───────── */
test('undo then redo restores the same ball in the same place and keeps the audit trail',()=>{
 const {db,m,i}=setup();[1,2,4].forEach(n=>record(i,{bat:n},m.rules));
 const before=i.events.map(e=>e.id);
 undoBall(db,m,'Mis-tap');assert.equal(project(i,m.rules).runs,3);assert.equal(canRedo(m),true);
 redoBall(db,m);assert.equal(project(i,m.rules).runs,7);assert.deepEqual(i.events.map(e=>e.id),before);
 assert.deepEqual(db.audit.map(x=>x.action),['correction','redo']);assert.equal(canRedo(m),false);
 assert.throws(()=>redoBall(db,m),/Nothing to redo/);
});
test('redo is withdrawn as soon as anything else happens',()=>{
 const {db,m,i}=setup();record(i,{bat:1},m.rules);record(i,{bat:2},m.rules);
 undoBall(db,m,'Mis-tap');record(i,{bat:6},m.rules);
 assert.equal(canRedo(m),false);assert.throws(()=>redoBall(db,m),/Nothing to redo/);
 undoBall(db,m,'Mis-tap');i.events.push({id:'x',type:'swap'});assert.equal(canRedo(m),false);
});
test('undoing across an innings break or a finished match reopens it, and redo still works',()=>{
 const s=chaseSetup(),{db,m,i}=s;
 const r=undoBall(db,m,'Wrong runs entered');
 assert.equal(r.innNo,0);assert.equal(m.innings.length,1);assert.equal(i.status,'live');assert.equal(canRedo(m),true);
 redoBall(db,m);assert.equal(project(i,m.rules).runs,30);assert.equal(m.innings.length,1);
 const t=chaseSetup();t.m.status='completed';
 runsOf(t.j,t.m,6);const r2=undoBall(t.db,t.m,'Umpire changed the decision');
 assert.equal(r2.reopened,true);assert.equal(t.m.status,'live');assert.equal(canRedo(t.m),true);
 const u=setup();assert.throws(()=>undoBall(u.db,u.m,'x'),/No delivery/);
});

/* ───────── public snapshot, win probability and overlay honour the revised overs ───────── */
test('snapshot carries the revised overs and penalty extras; win probability and overlay use them',()=>{
 const s=chaseSetup(),{db,m,j,a,b}=s;
 reviseTarget(db,m,{target:20,overs:3,reason:'Rain'});record(j,{bat:1},m.rules);awardPenalty(m,{teamId:b.id,runs:5});
 const snap=buildSnapshot(m,db,project),innings=snap.innings||snap.snap?.innings;
 assert.equal(innings[1].ovs,3);assert.equal(innings[0].ovs,undefined);assert.equal(innings[1].extras.penalty,5);assert.equal(innings[1].runs,6);
 const mk=ovs=>({status:'live',overs:10,bp:6,mw:10,teamA:'A',teamB:'B',innings:[
  {batting:'A',bowling:'B',runs:60,wickets:2,balls:30,runRate:12,target:null,batters:[],bowlers:[],live:false},
  {batting:'B',bowling:'A',runs:30,wickets:1,balls:30,runRate:6,target:61,ovs,batters:[],bowlers:[],live:true}]});
 const full=winProbability(mk(undefined)),short=winProbability(mk(6));
 assert.equal(short.left,6);assert.equal(full.left,30);assert.ok(short.batPct<full.batPct);
 assert.match(overlayModel(mk(6)).sub,/need 31 from 6 balls/);
});
