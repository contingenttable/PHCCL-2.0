/* Qualification simulation, match reports, season archives, player comparison. */
import test from 'node:test';import assert from 'node:assert/strict';
import {qualify,rng} from '../qualify.js';import {draftReport} from '../match-report.js';import {buildArchive} from '../season-archive.js';import {compareRows} from '../compare.js';
import {demoDb} from '../demo.js';import {project,standings} from '../engine.js';import {buildSnapshot,normalizeRow} from '../snapshot.js';
const Z=(id,p,w,l,t=0,nr=0,f=0,a=0)=>({id,name:id,p,w,l,t,nr,pts:2*w+t+nr,for:f||p*60,against:a||p*60,ballsFor:p*36,ballsAgainst:p*36,bp:6,nrr:0});
const by=r=>Object.fromEntries(r.map(x=>[x.id,x]));

test('finished league: exactly the top places are in',()=>{const r=by(qualify({rows:[Z('A',3,3,0),Z('B',3,2,1),Z('C',3,1,2),Z('D',3,0,3)],spots:2}));assert.deepEqual([r.A.pct,r.B.pct,r.C.pct,r.D.pct],[100,100,0,0])});
test('certain in and certain out are claimed only when points prove it',()=>{
 const r=by(qualify({rows:[Z('A',3,3,0),Z('B',2,1,1),Z('C',2,1,1),Z('D',3,0,3)],left:[['B','C']],spots:2}));
 assert.equal(r.A.state,'in');assert.equal(r.D.state,'out');assert.equal(r.B.state,'open');assert.ok(r.B.pct>20&&r.B.pct<80);assert.ok(Math.abs(r.B.pct+r.C.pct-100)<=1);
 /* B and C could share points: A on 2 with two rivals who can both reach 2 is not safe */
 const s=by(qualify({rows:[Z('A',2,1,1),Z('B',1,0,0,1),Z('C',1,0,0,1),Z('D',2,0,2)],left:[['B','C']],spots:2}));assert.notEqual(s.A.state,'in');
});
test('probabilities add up to the number of places, and the same table gives the same answer',()=>{
 const o={rows:[Z('A',2,2,0),Z('B',2,1,1),Z('C',2,1,1),Z('D',2,0,2)],left:[['A','B'],['C','D'],['A','C'],['B','D']],spots:2},a=qualify(o),b=qualify(o);assert.deepEqual(a,b);
 assert.ok(Math.abs(a.reduce((s,x)=>s+x.pct,0)-200)<=4);assert.ok(by(a).A.pct>by(a).D.pct);
 const w=by(qualify({...o,fixed:{0:'B',2:'C',3:'B'}}));assert.equal(w.B.state,'in');
});
test('simulation starts from the engine table and leaves it untouched',()=>{
 const db=demoDb(11),t=db.tournaments[0],rows=standings(db,t.id).map(z=>({...z,name:z.id})),copy=JSON.stringify(rows);
 const r=qualify({rows,left:[[rows[0].id,rows[1].id]],spots:2,runs:500});assert.equal(JSON.stringify(rows),copy);assert.equal(r.length,rows.length);
 const x=rng(5),y=rng(5);assert.equal(x(),y());
});
const db=demoDb(11),rows=db.matches.map((m,i)=>normalizeRow({id:'m'+i,updated_at:'2026-11-1'+i%9,score_snapshot:JSON.parse(JSON.stringify(buildSnapshot(m,db,project)))}));
test('report draft states only facts from the score; an unfinished match has none',()=>{
 const f=rows.find(r=>r.snap.status==='completed').snap,d=draftReport(f);assert.ok(d.body.includes(f.result));for(const i of f.innings)assert.ok(d.body.includes(`${i.runs}/${i.wickets}`));assert.doesNotMatch(d.title+d.body,/undefined|NaN|null/);
 assert.equal(draftReport(rows.find(r=>r.snap.status!=='completed').snap),null);
 assert.match(draftReport({...f,innings:[],winner:'',tie:false,result:'No result'}).title,/no result/);
});
test('archive: totals match, live matches stay out, size is safe',()=>{
 const a=buildArchive(rows,null),done=rows.filter(r=>r.snap.status==='completed');assert.equal(a.totals.matches,done.length);assert.equal(a.totals.runs,done.flatMap(r=>r.snap.innings).reduce((s,i)=>s+i.runs,0));
 assert.equal(a.matches.length,done.length);assert.ok(a.tournaments[0].groups.length);assert.ok(a.leaders.batting[0].runs>=a.leaders.batting[1].runs);
 assert.ok(JSON.stringify(a.matches[0]).length*2000<1.2e6);assert.doesNotMatch(JSON.stringify(a),/logo|nick|undefined/);
 assert.throws(()=>buildArchive(rows,null,{from:'2030-01-01'}),/no finished/);
});
test('comparison marks the better value, and lower is better for bowlers',()=>{
 const c=(o)=>({matches:5,bat:{inns:5,runs:0,hs:0,avg:null,sr:null,fours:0,sixes:0,fifties:0,hundreds:0,...o.bat},bowl:{inns:0,wkts:0,econ:null,avg:null,best:null,balls:0,bp:6,...o.bowl}});
 const r=Object.fromEntries(compareRows(c({bat:{runs:100,avg:20},bowl:{inns:1,wkts:3,econ:6,balls:6}}),c({bat:{runs:80,avg:40},bowl:{inns:1,wkts:3,econ:9,balls:6}})).map(x=>[x.label,x]));
 assert.equal(r.Runs.best,'a');assert.equal(r['Batting average'].best,'b');assert.equal(r.Economy.best,'a');assert.equal(r.Wickets.best,'');assert.equal(r['Strike rate'].a,'–');
});
