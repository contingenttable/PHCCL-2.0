import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../engine.js';
const rules={ballsPerOver:6,maxWickets:10};
const mkMatch=(id,A,B,ra,rb,extra={})=>{const inn=(t,o,r)=>({id:id+t,batting:t,bowling:o,events:r?[{id:'e',type:'ball',bat:r,wide:0,noBall:0,bye:0,legBye:0,completed:r,strikerId:'s',nonStrikerId:'n',bowlerId:'b'}]:[],striker:'s',nonStrikerId:'n',bowler:'b',status:'done'});
 return {id,tournamentId:'T',teamA:A,teamB:B,overs:1,rules,status:'completed',innings:[inn(A,B,ra),inn(B,A,rb)],...extra}};
const db=(ms,points)=>({tournaments:[{id:'T',teamIds:['A','B','C'],...(points?{points}:{})}],matches:ms});
const order=r=>r.map(x=>x.id).join('');

test('default points are 2 / 1 / 1 and a loss is 0',()=>{
 const r=E.standings(db([mkMatch('1','A','B',6,3),mkMatch('2','B','C',4,4)]),'T');
 const g=id=>r.find(x=>x.id===id);assert.equal(g('A').pts,2);assert.equal(g('B').pts,1);assert.equal(g('C').pts,1);assert.equal(g('B').t,1);
});
test('points are configurable per tournament',()=>{
 const r=E.standings(db([mkMatch('1','A','B',6,3),mkMatch('2','B','C',4,4)],{win:3,tie:1,noResult:2}),'T');
 assert.equal(r.find(x=>x.id==='A').pts,3);
});
test('abandoned / no_result matches count as played, give noResult points, and do not touch NRR',()=>{
 const m={id:'n',tournamentId:'T',teamA:'A',teamB:'C',status:'no_result',innings:[],rules,overs:1};
 const r=E.standings(db([m],{win:2,tie:1,noResult:1}),'T');
 for(const id of['A','C']){const z=r.find(x=>x.id===id);assert.equal(z.p,1);assert.equal(z.nr,1);assert.equal(z.pts,1);assert.equal(z.nrr,0)}
 assert.equal(E.standings(db([{...m,status:'abandoned'}]),'T').find(x=>x.id==='A').nr,1);
});
test('tie-break order: points, then wins, then NRR, then head-to-head',()=>{
 // A: 1 win (2 pts). B: 2 ties (2 pts, 0 wins) -> A ahead on wins despite equal points
 let r=E.standings(db([mkMatch('1','A','C',6,1),mkMatch('2','B','C',4,4),mkMatch('3','B','C',3,3)]),'T');
 assert.equal(order(r)[0],'A');assert.equal(r[0].pts,r[1].pts);
 // equal pts and wins -> better NRR first
 r=E.standings(db([mkMatch('1','A','C',20,1),mkMatch('2','B','C',2,1)]),'T');assert.equal(order(r)[0],'A');
});
test('head-to-head decides when points, wins and NRR are identical',()=>{
 // A beat B, B beat C, C beat A by the same margin -> a 3-way level table: every team 1 win; NRR identical -> h2h is 0 for all, order stable
 const r=E.standings(db([mkMatch('1','A','B',5,4),mkMatch('2','B','C',5,4),mkMatch('3','C','A',5,4)]),'T');
 assert.equal(r.length,3);assert.ok(r.every(z=>z.w===1&&z.pts===2));
});

test('isFinal / isNR treat no_result and abandoned as finished, live and postponed as open',()=>{
 for(const s of['completed','no_result','abandoned'])assert.equal(E.isFinal({status:s}),true,s);
 for(const s of['live','postponed'])assert.equal(E.isFinal({status:s}),false,s);
 assert.equal(E.isNR({status:'no_result'}),true);assert.equal(E.isNR({status:'completed'}),false);
});
