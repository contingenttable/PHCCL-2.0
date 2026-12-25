import test from 'node:test';
import assert from 'node:assert/strict';
import {demoDb} from '../demo.js';
import {project} from '../engine.js';
import {buildSnapshot, normalizeRow, aggregate, ballFace, isLive, isDone} from '../snapshot.js';
import {buildScheduleSnapshot,scheduleOf,SCHEDULE_ID} from '../cloud.js';
import {S} from '../state.js';
import {live} from '../viewer.js';

const db = demoDb();
const snapOf = m => buildSnapshot(m, db, project);
const rows = () => db.matches.map(m => normalizeRow({
  id: m.id,
  updated_at: '2026-10-30T00:00:00Z',
  score_snapshot: snapOf(m)
}));

test('snapshot reconciles with the engine and exposes no internal ids', () => {
  for (const m of db.matches) {
    const s = snapOf(m);
    m.innings.forEach((inn, i) => {
      const p = project(inn, m.rules);
      if (s.innings[i]) {
        assert.equal(s.innings[i].runs, p.runs);
        assert.equal(s.innings[i].wickets, p.wickets);
      }
    });
  }
  const json = JSON.stringify(snapOf(db.matches[0]));
  for (const p of db.players) assert.ok(!json.includes(p.id), 'player id leaked');
});

test('normalizeRow neutralises hostile / malformed public rows', () => {
  const r = normalizeRow({id: 'x', score_snapshot: {
    teamA: '<img src=x onerror=1>'.repeat(20), overs: 'abc', status: 'weird',
    innings: [{runs: '9e9x', wickets: null, batters: 'nope', recent: [{bat: '6'}]}, null]
  }});
  assert.equal(r.snap.status, 'live');
  assert.equal(r.snap.overs, 0);
  assert.ok(r.snap.teamA.length <= 80);
  assert.equal(r.snap.innings[0].runs, 0);
  assert.deepEqual(r.snap.innings[0].batters, []);
  assert.equal(r.snap.innings[0].recent[0].bat, 6);
  assert.equal(r.snap.innings.length, 2);
  assert.doesNotThrow(() => normalizeRow({}));
  assert.doesNotThrow(() => normalizeRow(null));
});

test('public team logos survive snapshot normalization while unsafe image data is discarded', () => {
  const copy = structuredClone(db);
  const m = copy.matches[0];
  const a = copy.teams.find(t => t.id === m.teamA);
  const b = copy.teams.find(t => t.id === m.teamB);
  a.logo = 'data:image/jpeg;base64,AA==';
  b.logo = 'data:image/png;base64,AQ==';
  const built = buildSnapshot(m, copy, project);
  const row = normalizeRow({id: m.id, score_snapshot: built});
  assert.equal(row.snap.teamALogo, a.logo);
  assert.equal(row.snap.teamBLogo, b.logo);
  assert.equal(normalizeRow({score_snapshot: {teamALogo: 'data:image/svg+xml;base64,PHN2Zz4='}}).snap.teamALogo, '');
  assert.equal(normalizeRow({score_snapshot: {teamALogo: `data:image/png;base64,${'A'.repeat(120001)}`}}).snap.teamALogo, '');
});

test('public upcoming fixtures include only safe team logos', () => {
  const copy = structuredClone(db);
  const m = copy.matches[0];
  const a = copy.teams.find(t => t.id === m.teamA);
  const b = copy.teams.find(t => t.id === m.teamB);
  a.logo = 'data:image/jpeg;base64,AA==';
  b.logo = 'data:image/png;base64,AQ==';
  copy.fixtures = [{id: 'fixture-1', home: a.id, away: b.id, status: 'scheduled', tournamentId: null}];
  const pub = d => { const s = buildScheduleSnapshot(d); return scheduleOf([{id: SCHEDULE_ID, score_snapshot: s, updated_at: s.updatedAt}]).items.find(x => x.kind === 'fixture'); };
  const item = pub(copy);
  assert.equal(item.homeLogo, a.logo);
  assert.equal(item.awayLogo, b.logo);
  b.logo = 'data:image/svg+xml;base64,PHN2Zz4=';
  assert.equal(pub(copy).awayLogo, '');
});

test('live scoreboard markup renders team logos instead of initials when available', () => {
  const copy = structuredClone(db);
  const m = copy.matches.find(x => x.innings.some(i => i.events.some(e => e.type === 'ball')));
  const a = copy.teams.find(t => t.id === m.teamA);
  const b = copy.teams.find(t => t.id === m.teamB);
  a.logo = 'data:image/jpeg;base64,AA==';
  b.logo = 'data:image/png;base64,AQ==';
  S.db = copy;
  S.pub.rows = null;
  S.pub.err = '';
  S.pub.viewerTab = 'live';
  let markup = live();
  S.pub.viewerTab = 'recent';
  markup += live();
  S.pub.viewerTab = 'live';
  assert.ok(markup.includes(a.logo));
  assert.ok(markup.includes(b.logo));
});

test('team logos from published snapshot render on viewer (cloud path — no local S.db fallback)', async () => {
  // Simulate what a remote viewer (empty S.db, no local team data) sees when
  // Supabase returns a row whose score_snapshot includes teamALogo / teamBLogo.
  const copy = structuredClone(db);
  const m = copy.matches.find(x => x.innings.some(i => i.events.some(e => e.type === 'ball')));
  const a = copy.teams.find(t => t.id === m.teamA);
  const b = copy.teams.find(t => t.id === m.teamB);
  const logoA = 'data:image/jpeg;base64,AA==';
  const logoB = 'data:image/png;base64,AQ==';
  a.logo = logoA;
  b.logo = logoB;

  const snap = buildSnapshot(m, copy, project);
  assert.equal(snap.teamALogo, logoA, 'buildSnapshot must embed teamALogo');
  assert.equal(snap.teamBLogo, logoB, 'buildSnapshot must embed teamBLogo');

  const row = normalizeRow({ id: m.id, updated_at: '2026-10-30T00:00:00Z', score_snapshot: snap });
  assert.equal(row.snap.teamALogo, logoA, 'normalizeRow must preserve teamALogo');
  assert.equal(row.snap.teamBLogo, logoB, 'normalizeRow must preserve teamBLogo');

  // Remote viewer: S.db has NO teams
  S.db = { teams: [], matches: [], players: [], fixtures: [], tournaments: [], audit: [] };
  S.myTeamIds = [];

  const { avatar } = await import('../util.js');
  const matchTeamAvatar = (s, name, size = 'sm') => {
    const logo = s.teamA === name ? s.teamALogo : s.teamB === name ? s.teamBLogo : '';
    return avatar(name, `${size} team-mark`, logo || S.db.teams.find(t => t.name === name)?.logo || '');
  };

  const htmlA = matchTeamAvatar(row.snap, row.snap.teamA, 'lg');
  const htmlB = matchTeamAvatar(row.snap, row.snap.teamB, 'lg');

  assert.ok(htmlA.includes('class="av photo'), `team A must render as photo on remote viewer, got: ${htmlA}`);
  assert.ok(htmlA.includes(logoA), 'team A logo data URI must be in the img src');
  assert.ok(htmlB.includes('class="av photo'), `team B must render as photo on remote viewer, got: ${htmlB}`);
  assert.ok(htmlB.includes(logoB), 'team B logo data URI must be in the img src');
});

test('live vs completed classification', () => {
  const all = rows();
  assert.ok(all.some(x => isLive(x.snap)));
  assert.ok(all.some(x => isDone(x.snap)));
});

test('aggregate totals equal the sum of published innings', () => {
  const all = rows();
  const a = aggregate(all);
  let runs = 0, wk = 0;
  for (const {snap: s} of all) {
    for (const i of s.innings) {
      runs += i.runs;
      wk += i.wickets;
    }
  }
  assert.equal(a.totals.runs, runs);
  assert.equal(a.totals.wickets, wk);
  const bat = a.batters.reduce((t, x) => t + x.runs, 0);
  assert.ok(bat <= runs);
  assert.ok(a.batters.every((x, i, arr) => !i || arr[i - 1].runs >= x.runs));
  for (const t of a.teams) assert.equal(t.won + t.lost + t.tied, t.played);
});

test('ball faces', () => {
  assert.deepEqual(ballFace({wicket: 'bowled'}), {t: 'W', c: 'w'});
  assert.equal(ballFace({bat: 6}).c, 'six');
  assert.equal(ballFace({bat: 4}).c, 'four');
  assert.equal(ballFace({bat: 0}).c, 'dot');
  assert.equal(ballFace({wide: 3}).t, 'Wd2');
  assert.equal(ballFace({noBall: 1, bat: 2}).t, 'Nb+2');
});
