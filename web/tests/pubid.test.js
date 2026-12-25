import test from 'node:test';import assert from 'node:assert/strict';
import {pubId,parseRef} from '../pubid.js';import {aggregate} from '../snapshot.js';import {careerOf} from '../career.js';
const A=pubId('id-a'),B=pubId('id-b');
const snap=(id,rows)=>({id,snap:{teamA:'T1',teamB:'T2',status:'completed',bp:6,innings:[{batting:'T1',bowling:'T2',runs:0,wickets:0,balls:6,batters:rows.map(([name,runs,pid])=>({name,runs,pid,balls:6,fours:0,sixes:0,out:null})),bowlers:[]}]}});
test('codes are stable, 14 characters, and do not contain the id',()=>{assert.equal(pubId('id-a'),A);assert.match(A,/^[a-z0-9]{14}$/);assert.notEqual(A,B);assert.equal(pubId(''),undefined);
 const s=new Set();for(let i=0;i<20000;i++)s.add(pubId('p'+i));assert.equal(s.size,20000)});
test('a renamed player keeps one record; matches from before codes join by name',()=>{
 const rows=[snap('3',[['Ravi K. Singh',30,A]]),snap('2',[['Ravi Singh',20,A]]),snap('1',[['Ravi Singh',10]])];
 const g=aggregate(rows);assert.equal(g.batters.length,1);assert.equal(g.batters[0].runs,60);assert.equal(g.batters[0].name,'Ravi K. Singh');
 const c=careerOf(rows,'Ravi Singh');assert.equal(c.bat.runs,60);assert.equal(c.name,'Ravi K. Singh');
});
test('two players who share a name stay apart and each link opens the right one',()=>{
 const rows=[snap('1',[['Vikash',30,A]]),snap('2',[['Vikash',5,B]])];const g=aggregate(rows);assert.deepEqual(g.batters.map(x=>x.runs),[30,5]);
 assert.equal(parseRef(g.batters[1].ref).pid,B);assert.equal(careerOf(rows,g.batters[0].ref).bat.runs,30);assert.equal(careerOf(rows,g.batters[1].ref).bat.runs,5);
});
