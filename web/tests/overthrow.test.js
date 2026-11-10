import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../engine.js';
import {overthrowEvent} from '../qm-config.js';
import {ballFace} from '../snapshot.js';

const rules={ballsPerOver:6,freeHit:true,maxWickets:10,wideRuns:1,noBallRuns:1};
const mk=()=>({id:'i',batting:'A',bowling:'B',events:[],striker:'s',nonStriker:'n',bowler:'b',status:'live'});
const play=(d,r=rules)=>{const inn=mk();E.record(inn,d,r);return E.project(inn,r)};

test('overthrow: runs ran -> strike changes only by physically-run runs',()=>{
 // 1 run + 1 overthrow RUN = 2 physical runs -> strike stays
 let p=play(overthrowEvent({ran:1,ot:1,boundary:false}));
 assert.equal(p.runs,2);assert.equal(p.striker,'s');
 // 1 run + 1 overthrow RUN... but 3 physical -> changes
 p=play(overthrowEvent({ran:1,ot:2,boundary:false}));assert.equal(p.runs,3);assert.equal(p.striker,'n');
});
test('overthrow: boundary overthrow is awarded, not run',()=>{
 // ran 1 then boundary 4 -> 5 runs, 1 physical -> strike changes
 const p=play(overthrowEvent({ran:1,ot:4,boundary:true}));
 assert.equal(p.runs,5);assert.equal(p.striker,'n');
 // ran 0 + boundary 4 -> stays
 assert.equal(play(overthrowEvent({ran:0,ot:4,boundary:true})).striker,'s');
});
test('overthrow runs never count as a FOUR or SIX for the batter',()=>{
 let p=play(overthrowEvent({ran:2,ot:2,boundary:false}));assert.equal(p.runs,4);assert.equal(p.batters.s.fours,0);
 p=play(overthrowEvent({ran:0,ot:4,boundary:true}));assert.equal(p.batters.s.fours,0);assert.equal(p.batters.s.runs,4);
 p=play({bat:4});assert.equal(p.batters.s.fours,1);                // a normal boundary still is a four
 p=play({bat:6});assert.equal(p.batters.s.sixes,1);
});
test('overthrow runs on bat are charged to the bowler; byes are not',()=>{
 let p=play(overthrowEvent({ran:1,ot:1}));assert.equal(p.bowlers.b.runs,2);
 p=play(overthrowEvent({delivery:'bye',ran:1,ot:1}));assert.equal(p.bowlers.b.runs,0);assert.equal(p.extras.bye,2);assert.equal(p.balls,1);
});
test('wide / no-ball overthrows use the MATCH RULES penalty and do not count the ball',()=>{
 const r2={...rules,wideRuns:2,noBallRuns:2};
 let p=play(overthrowEvent({delivery:'wide',ran:0,ot:4,boundary:true},r2),r2);
 assert.equal(p.runs,6);assert.equal(p.extras.wide,6);assert.equal(p.balls,0);
 p=play(overthrowEvent({delivery:'noBall',ran:1,ot:1},r2),r2);
 assert.equal(p.runs,4);assert.equal(p.extras.noBall,2);assert.equal(p.batters.s.runs,2);assert.equal(p.balls,0);assert.equal(p.freeHit,true);
 p=play(overthrowEvent({delivery:'noBall',src:'legBye',ran:1,ot:1},r2),r2);assert.equal(p.extras.legBye,2);assert.equal(p.batters.s.runs,0);
});
test('overthrowEvent validates input',()=>{
 assert.throws(()=>overthrowEvent({ot:0}),/at least 1/);
 assert.throws(()=>overthrowEvent({ot:1.5}),/at least 1/);
 assert.throws(()=>overthrowEvent({ran:-1,ot:1}),/Runs ran/);
});
test('engine rejects bad overthrow data',()=>{
 const inn=mk();
 assert.throws(()=>E.record(inn,{bat:1,overthrow:3},rules),/cannot exceed/);
 assert.throws(()=>E.record(inn,{bat:1,overthrow:-1},rules),/Overthrow/);
 assert.throws(()=>E.record(inn,{bat:1,completed:101},rules),/Completed/);
});
test('ballFace: an overthrow 4 is a plain run chip, a real 4 is a four',()=>{
 assert.equal(ballFace({bat:4,ot:2}).c,'r');assert.equal(ballFace({bat:4,ot:2}).t,'4ot');
 assert.equal(ballFace({bat:4}).c,'four');assert.equal(ballFace({bat:6}).c,'six');
});

test('law guards: no-ball / wide dismissals',()=>{
 const t=(d)=>E.record(mk(),d,rules);
 assert.throws(()=>t({noBall:1,wicket:{playerId:'s',kind:'bowled'}}),/no-ball/);
 assert.throws(()=>t({noBall:1,wicket:{playerId:'s',kind:'caught',fielderId:'f'}}),/no-ball/);
 assert.throws(()=>t({noBall:1,wicket:{playerId:'s',kind:'stumped'}}),/no-ball/);
 assert.doesNotThrow(()=>t({noBall:1,wicket:{playerId:'s',kind:'run_out',fielderId:'f'}}));
 assert.throws(()=>t({wide:1,wicket:{playerId:'s',kind:'bowled'}}),/wide/);
 assert.throws(()=>t({wide:1,wicket:{playerId:'s',kind:'lbw'}}),/wide/);
 assert.doesNotThrow(()=>t({wide:1,wicket:{playerId:'s',kind:'stumped'}}));
 assert.doesNotThrow(()=>t({wide:1,wicket:{playerId:'s',kind:'hit_wicket'}}));
});
test('new dismissal kinds count as wickets but never to the bowler',()=>{
 for(const kind of ['obstructing','handled_ball','hit_twice']){
  const p=play({wicket:{playerId:'s',kind}});assert.equal(p.wickets,1);assert.equal(p.bowlers.b.wickets,0);assert.equal(p.batters.s.out.kind,kind);
 }
});
test('free hit allows the new non-bowler dismissals only',()=>{
 const inn=mk();E.record(inn,{noBall:1},rules);
 assert.throws(()=>E.record(inn,{wicket:{playerId:'s',kind:'bowled'}},rules),/free hit/);
 assert.doesNotThrow(()=>E.record(inn,{wicket:{playerId:'s',kind:'hit_twice'}},rules));
});
test('engine enforces wickets and overs caps',()=>{
 const inn=mk();let ok=0;
 try{for(let i=0;i<15;i++){inn.striker='s'+i;E.record(inn,{wicket:{playerId:'s'+i,kind:'bowled'}},rules);ok++}}catch(e){assert.match(e.message,/All out/)}
 assert.equal(ok,10);
 const i2=mk(),r={...rules,maxBalls:12};let n=0;
 try{for(let i=0;i<20;i++){E.record(i2,{bat:1},r);n++}}catch(e){assert.match(e.message,/Overs are complete/)}
 assert.equal(n,12);
 // wides do not use up the overs cap
 const i3=mk();for(let i=0;i<5;i++)E.record(i3,{wide:1},{...rules,maxBalls:2});assert.equal(E.project(i3,rules).balls,0);
});
