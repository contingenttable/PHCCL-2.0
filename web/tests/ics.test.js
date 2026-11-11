import test from 'node:test';
import assert from 'node:assert/strict';
import {fixtureIcs,durationMin} from '../ics.js';
test('fixtureIcs builds a valid event with escaping and an alarm',()=>{
 const s=fixtureIcs({home:'A, B',away:'C',startsAt:'2026-11-15T04:30:00Z',venue:'Ground; 1',overs:10,id:'x1'},new Date('2026-11-11T00:00:00Z'));
 assert.match(s,/^BEGIN:VCALENDAR\r\n/);assert.match(s,/DTSTART:20261115T043000Z/);assert.match(s,/SUMMARY:A\\, B vs C/);assert.match(s,/LOCATION:Ground\; 1/);assert.match(s,/TRIGGER:-PT30M/);assert.match(s,/END:VCALENDAR\r\n$/);
});
test('fixtureIcs rejects a missing/invalid date and duration has a floor',()=>{
 assert.equal(fixtureIcs({home:'A',away:'B',startsAt:'nope'}),'');assert.equal(fixtureIcs({home:'A',startsAt:'2026-11-15T04:30:00Z'}),'');
 assert.equal(durationMin(2),60);assert.ok(durationMin(20)>=150);
});
import {buildSnapshot,normalizeRow} from '../snapshot.js';
import * as E from '../engine.js';
test('snapshot carries fall of wickets (and old snapshots without it still normalise)',()=>{
 const db={teams:[{id:'A',name:'Alpha',roster:['a1','a2']},{id:'B',name:'Beta',roster:['b1']}],players:[{id:'a1',name:'Ann'},{id:'a2',name:'Amy'},{id:'b1',name:'Bob'}],matches:[],fixtures:[],tournaments:[],audit:[]};
 const m=E.match(db,'A','B',5);const inn=m.innings[0];inn.striker='a1';inn.nonStriker='a2';inn.bowler='b1';
 E.record(inn,{bat:2},m.rules);E.record(inn,{bat:0,wicket:{playerId:'a1',kind:'bowled'}},m.rules);
 const snap=buildSnapshot(m,db,E.project);const row=normalizeRow({id:'x',updated_at:new Date().toISOString(),score_snapshot:snap});
 assert.deepEqual(row.snap.innings[0].fow,[{r:2,w:1,n:'Ann',b:2}]);
 delete snap.innings[0].fow;assert.deepEqual(normalizeRow({id:'y',updated_at:new Date().toISOString(),score_snapshot:snap}).snap.innings[0].fow,[]);
});
