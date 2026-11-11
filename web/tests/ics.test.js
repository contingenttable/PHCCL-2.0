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
