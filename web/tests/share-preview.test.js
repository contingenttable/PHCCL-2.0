import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {demoDb} from '../demo.js';
import {buildSnapshot} from '../snapshot.js';
import {project} from '../engine.js';
import {validId,cardModel,cardTree,describe,escHtml} from '../api/_card.js';

const db = demoDb(), row = m => ({id: m.id, score_snapshot: buildSnapshot(m, db, project)});
const flat = n => JSON.stringify(n);

test('card model + description carry teams, scores and result', () => {
  const m = db.matches.find(x => x.innings.some(i => i.events.some(e => e.type === 'ball')));
  const c = cardModel(row(m)), d = describe(c);
  assert.equal(c.sides.length, 2); assert.ok(d.title.includes(c.sides[0].name)); assert.match(d.description, /\d+\/\d+/);
  assert.ok(flat(cardTree(c)).includes(c.sides[0].name));
});
test('unstarted match → UPCOMING card, no fake scores', () => {
  const c = cardModel({score_snapshot: {teamA: 'A', teamB: 'B', overs: 12, innings: [], status: 'live'}});
  assert.equal(c.state, 'UPCOMING'); assert.equal(c.line, 'Match not started yet'); assert.ok(c.sides.every(s => s.score === '—'));
});
test('ids are validated; hostile text is escaped; only png/jpeg logos are embedded', () => {
  assert.ok(validId('abc_123-X')); for (const bad of ['', '../x', 'a b', 'x'.repeat(41), '"><script>']) assert.ok(!validId(bad), bad);
  assert.equal(escHtml('"><img onerror=x>'), '&quot;&gt;&lt;img onerror=x&gt;');
  const c = cardModel({score_snapshot: {teamA: 'A', teamB: 'B', teamALogo: 'data:image/svg+xml;base64,PHN2Zz4=', teamBLogo: 'data:image/png;base64,AQ==', innings: []}});
  assert.equal(c.sides[0].logo, ''); assert.ok(c.sides[1].logo);
});
test('vercel.json routes /m/:id to the share page, and viewer shares that link', () => {
  const v = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(v.rewrites.some(r => r.source === '/m/:id' && r.destination === '/api/share?id=:id'));
  assert.match(readFileSync(new URL('../viewer.js', import.meta.url), 'utf8'), /\/m\/\$\{encodeURIComponent\(id\)\}/);
});

test('a match with no ball bowled is never shown as completed (card + status line)', () => {
  const c = cardModel({score_snapshot: {teamA: 'A', teamB: 'B', overs: 12, status: 'completed', result: '', innings: [{batting: 'A', runs: 0, wickets: 0, overs: '0.0', balls: 0}]}});
  assert.equal(c.state, 'UPCOMING'); assert.equal(c.line, 'Match not started yet');
  const ab = cardModel({score_snapshot: {teamA: 'A', teamB: 'B', status: 'completed', result: 'No result', innings: []}});
  assert.equal(ab.state, 'RESULT'); assert.equal(ab.line, 'No result');   // a real abandoned match still shows its result
});
test('both teams are always on the card, even when only one has batted', () => {
  const c = cardModel({score_snapshot: {teamA: 'A', teamB: 'B', status: 'live', innings: [{batting: 'A', runs: 30, wickets: 1, overs: '3.0', balls: 18, live: true}]}});
  assert.equal(c.sides.length, 2); assert.equal(c.sides[0].score, '30/1'); assert.equal(c.sides[1].score, '—'); assert.equal(c.state, 'LIVE');
});
test('Share image carries both teams + link to the share sheet', async () => {
  const fs = await import('node:fs'), sc = fs.readFileSync(new URL('../sharecard.js', import.meta.url), 'utf8'), v = fs.readFileSync(new URL('../viewer.js', import.meta.url), 'utf8');
  assert.match(sc, /text:card\.text/); assert.match(v, /teams:m\.sides\.map/); assert.ok(!/innings\.filter\(i=>i\.balls>0\)\.map\(i=>\(\{name:i\.batting/.test(v));
});
