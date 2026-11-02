import test from 'node:test';
import assert from 'node:assert/strict';
import {swipeIntent, nextTab, sheetShouldClose, pullProgress} from '../touch.js';
import {demoDb} from '../demo.js';
import {project} from '../engine.js';
import {buildSnapshot, normalizeRow, dcOf} from '../snapshot.js';

test('swipeIntent: needs distance, speed and a mostly-horizontal path', () => {
  assert.equal(swipeIntent(-120, 10, 200), 1);
  assert.equal(swipeIntent(120, 10, 200), -1);
  assert.equal(swipeIntent(-40, 0, 100), 0);      // too short
  assert.equal(swipeIntent(-120, 100, 200), 0);   // diagonal = scrolling
  assert.equal(swipeIntent(-120, 5, 1500), 0);    // too slow
});
test('nextTab clamps at the ends and ignores non-tab pages', () => {
  assert.equal(nextTab('live', 1), 'recent');
  assert.equal(nextTab('stats', 1), null);
  assert.equal(nextTab('live', -1), null);
  assert.equal(nextTab('match', 1), null);
});
test('sheet closes on a long drag or a fast flick, springs back otherwise', () => {
  assert.equal(sheetShouldClose(150, 600), true);
  assert.equal(sheetShouldClose(60, 60), true);
  assert.equal(sheetShouldClose(60, 600), false);
  assert.equal(sheetShouldClose(10, 20), false);
});
test('pull progress is clamped 0..1', () => {
  assert.equal(pullProgress(-5), 0); assert.equal(pullProgress(45), .5); assert.equal(pullProgress(500), 1);
});
test('dcOf keeps increasing after recent[] is capped at 8 (broadcast effects regression)', () => {
  const db = demoDb(), m = db.matches.find(x => x.innings[0].events.filter(e => e.type === 'ball').length > 12);
  const snap = buildSnapshot(m, db, project).innings[0];
  assert.ok(snap.recent.length <= 8);
  const a = dcOf({...snap}), b = dcOf({...snap, balls: snap.balls + 1});
  assert.ok(b > a);
});
test('snapshot carries thisOver and normalizeRow preserves it', () => {
  const db = demoDb(), m = db.matches[0];
  const s = buildSnapshot(m, db, project);
  const i = s.innings[0];
  assert.ok(Array.isArray(i.thisOver) && i.thisOver.length <= 12);
  const row = normalizeRow({id: m.id, updated_at: '2026-10-30T00:00:00Z', score_snapshot: s});
  assert.equal(row.snap.innings[0].thisOver.length, i.thisOver.length);
});
