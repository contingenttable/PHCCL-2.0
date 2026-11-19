import test from 'node:test';
import assert from 'node:assert/strict';
import {toDate, timeStr, dayStr, dateStr, stampStr, fullStr, relDay, whenStr, localDay} from '../dt.js';

const at = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi);
test('one format everywhere: 12-hour lower-case am/pm, fixed month names', () => {
  assert.equal(timeStr(at(2026, 11, 19, 15, 30)), '3:30 pm'); assert.equal(timeStr(at(2026, 11, 19, 0, 5)), '12:05 am'); assert.equal(timeStr(at(2026, 11, 19, 12, 0)), '12:00 pm');
  assert.equal(timeStr(at(2026, 11, 19, 9, 7), true).slice(0, 4), '9:07');
  assert.equal(dayStr(at(2026, 9, 3)), '3 Sep'); assert.equal(dateStr(at(2026, 9, 3)), '3 Sep 2026');
  assert.equal(stampStr(at(2026, 11, 19, 15, 30)), '3:30 pm · 19 Nov'); assert.equal(fullStr(at(2026, 11, 19, 15, 30)), '19 Nov 2026 · 3:30 pm');
});
test('plain dates are local; Z / offset strings are absolute instants shown on the viewer clock', () => {
  assert.equal(dayStr('2026-11-04'), '4 Nov'); assert.equal(timeStr('2026-11-04 16:30'), '4:30 pm');
  const z = new Date('2026-11-04T07:00:00Z'); assert.equal(timeStr('2026-11-04T07:00:00Z'), timeStr(z)); assert.equal(timeStr('2026-11-04T12:30:00+05:30'), timeStr(z));
  assert.equal(toDate(''), null); assert.equal(toDate('garbage'), null); assert.equal(timeStr('garbage'), '');
});
test('Today / Tomorrow are whole calendar days (11 pm tonight is still Today; 1 am tomorrow is Tomorrow)', () => {
  const now = at(2026, 11, 19, 1, 0);
  assert.equal(relDay(at(2026, 11, 19, 23, 0), now), 'Today'); assert.equal(relDay(at(2026, 11, 20, 23, 30), now), 'Tomorrow');
  assert.equal(relDay(at(2026, 11, 22, 9, 0), now), 'Sun'); assert.equal(relDay(at(2026, 11, 30, 9, 0), now), '30 Nov');
  assert.equal(whenStr(at(2026, 11, 19, 16, 0), now), 'Today · 4:00 pm'); assert.equal(whenStr('2026-11-20', now), 'Tomorrow');
});
test('localDay is the local calendar day, not the UTC day', () => { assert.equal(localDay(at(2026, 11, 19, 0, 30)), '2026-11-19'); assert.equal(localDay(at(2026, 1, 5, 23, 59)), '2026-01-05'); });
