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
  assert.match(sc, /text:card\.text/); assert.match(v, /cardArgs\(m/); assert.match(sc, /teams:m\.sides\.map\(t=>\(\{name:t\.name/); assert.ok(!/innings\.filter\(i=>i\.balls>0\)\.map\(i=>\(\{name:i\.batting/.test(v));
});

test('share image: a side that batted is never "Yet to bat" because of a name mismatch', () => {
  const c = cardModel({score_snapshot: {teamA: 'Khaata  Warriors', teamB: 'Panthers XI', status: 'completed', winner: 'Panthers XI', result: 'Panthers XI won by 3 wickets',
    innings: [{batting: 'khaata warriors', runs: 101, wickets: 6, overs: '12.0', balls: 72}, {batting: 'Panthers XI', runs: 102, wickets: 7, overs: '11.2', balls: 68}]}});
  assert.equal(c.state, 'RESULT'); assert.equal(c.sides[0].score, '101/6'); assert.equal(c.sides[1].score, '102/7'); assert.ok(c.sides[1].win && !c.sides[0].win);
  const r = cardModel({score_snapshot: {teamA: 'Old Name', teamB: 'Panthers XI', status: 'live', innings: [{batting: 'Renamed FC', runs: 50, wickets: 2, overs: '5.0', balls: 30}, {batting: 'Panthers XI', runs: 10, wickets: 0, overs: '1.0', balls: 6, live: true}]}});
  assert.equal(r.sides[0].score, '50/2'); assert.equal(r.sides[1].score, '10/0'); assert.ok(r.sides[1].batting);
});
test('a recorded winner means RESULT even if the status field lags', () => {
  const c = cardModel({score_snapshot: {teamA: 'A', teamB: 'B', status: 'live', winner: 'A', result: 'A won by 5 runs', innings: [{batting: 'A', runs: 90, wickets: 3, overs: '10.0', balls: 60}, {batting: 'B', runs: 85, wickets: 8, overs: '10.0', balls: 60}]}});
  assert.equal(c.state, 'RESULT');
});
test('rivalry VS card model: record, form, today line; the shared match is not double counted', async () => {
  const {vsModel} = await import('../vscard.js'), {normalizeRow} = await import('../snapshot.js');
  const mk = (id, w, res) => normalizeRow({id, score_snapshot: {teamA: 'A', teamB: 'B', status: 'completed', winner: w, result: res, overs: 10, innings: [{batting: 'A', runs: 90, wickets: 3, overs: '10.0', balls: 60, batters: [{name: 'Ravi', runs: 55, balls: 30}], bowlers: []}, {batting: 'B', runs: 80, wickets: 8, overs: '10.0', balls: 60, bowlers: [{name: 'Sam', balls: 24, runs: 20, wickets: 3}]}]}});
  const rows = [mk('m3', 'A', 'A won by 10 runs'), mk('m2', 'B', 'B won'), mk('m1', 'A', 'A won')];
  const v = vsModel(rows, rows[0].snap, {id: 'm3', url: 'x.app/m/m3'});
  assert.equal(v.played, 2); assert.equal(v.a.wins, 1); assert.equal(v.b.wins, 1); assert.equal(v.state, 'RESULT'); assert.equal(v.a.score, '90/3');
  assert.equal(v.topBat.name, 'Ravi'); assert.equal(v.topBowl.name, 'Sam'); assert.deepEqual(v.a.form, ['L', 'W']);
  const live = vsModel(rows, normalizeRow({id: 'n', score_snapshot: {teamA: 'A', teamB: 'B', status: 'live', innings: [{batting: 'A', runs: 20, wickets: 1, overs: '2.0', balls: 12, live: true}]}}).snap, {id: 'n'});
  assert.equal(live.state, 'LIVE'); assert.equal(live.b.score, ''); assert.equal(live.played, 3);
});
test('share stamp shows the share-time clock', async () => {
  const {stampText} = await import('../sharecard.js');
  assert.equal(stampText(new Date(2026, 10, 19, 15, 30)), '3:30 pm · 19 Nov');
});

test('scorer-side share uses the same card as the viewer (both teams, state, time stamp)', async () => {
  const fs = await import('node:fs'), r = fs.readFileSync(new URL('../resultcard.js', import.meta.url), 'utf8');
  assert.match(r, /cardModel\(\{score_snapshot:snap\}\)/); assert.match(r, /cardArgs\(model/); assert.ok(!/drawResultPng\(d\)\s*,\s*f=/.test(r.split('export async function shareResultCard')[1]));
<<<<<<< HEAD
});
test('caption that travels with a shared image: same facts as the image + time + tappable link', async () => {
  const {captionOf} = await import('../sharecard.js');
  const c = cardModel({score_snapshot: {teamA: 'A', teamB: 'B', status: 'live', innings: [{batting: 'A', runs: 30, wickets: 1, overs: '3.0', balls: 18, live: true}]}});
  const t = captionOf(c, {url: 'https://x.app/m/abc', asOf: new Date(2026, 10, 19, 15, 30)});
  assert.match(t, /A vs B · 🔴 LIVE/); assert.match(t, /A 30\/1 \(3\.0\)/); assert.match(t, /⏱ As of 3:30 pm · 19 Nov/); assert.match(t, /🔗 Open live match: https:\/\/x\.app\/m\/abc$/);
  assert.ok(!/🔗/.test(captionOf(c, {asOf: new Date()})));   // no cloud → no dead link
=======
>>>>>>> 50d9bd538dbe4d6b52e0b11b594e3288ac22d0a5
});
