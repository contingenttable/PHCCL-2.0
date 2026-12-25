import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {S} from '../state.js';
import {demoDb} from '../demo.js';
import * as V from '../views.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const fresh = () => { S.db = demoDb(); S.selected = S.db.matches.at(-1).id; };

test('scorer console: keypad, extras and undo share one dock column next to the scoreboard', () => {
  fresh();
  const out = V.score();
  const main = out.indexOf('col main'), dock = out.indexOf('col dock');
  assert.ok(main > -1 && dock > main, 'main column precedes the dock column');
  const board = out.indexOf('class="board card"'), pad = out.indexOf('class="pad');
  assert.ok(board > main && board < dock, 'scoreboard lives in the main column');
  assert.ok(pad > dock, 'run keypad lives in the dock');
  for (const act of ['run', 'wicket', 'extra', 'undo', 'swap', 'endinn']) assert.ok(out.indexOf(`data-act="${act}"`) > dock, `${act} control is inside the dock`);
  assert.equal((out.match(/<div/g) || []).length, (out.match(/<\/div>/g) || []).length, 'balanced <div> tags');
  assert.ok(!out.includes('Scorer console'), 'no redundant eyebrow above the page title');
});

test('scorer console still renders every run key 0-6 and wicket', () => {
  fresh();
  const out = V.score();
  for (let n = 0; n <= 6; n++) assert.ok(out.includes(`data-act="run" data-v="${n}"`), `key ${n}`);
  assert.ok(out.includes('data-act="wicket"'));
});

test('home: a live match gets a continue-scoring card instead of the marketing hero', () => {
  fresh();
  const out = V.home();
  assert.ok(out.includes('class="resume card"'));
  assert.ok(out.includes('data-act="resume"'));
  assert.ok(!out.includes('class="hero"'), 'hero is first-run only');
  const liveId = S.db.matches.find(m => m.status === 'live').id;
  assert.ok(out.includes(`data-id="${liveId}"`));
});

test('home: empty league keeps the welcome hero and onboarding card', () => {
  S.db = demoDb(); S.db.matches = []; S.db.teams = []; S.db.players = []; S.db.tournaments = []; S.db.fixtures = []; S.selected = '';
  const out = V.home();
  assert.ok(out.includes('class="hero"'));
  assert.ok(!out.includes('class="resume'));
});

test('home: league with only finished matches shows the idle strip, not a stale live card', () => {
  fresh();
  S.db.matches.forEach(m => { m.status = 'completed'; });
  const out = V.home();
  assert.ok(out.includes('resume card idle'));
  assert.ok(!out.includes('data-act="resume"'));
});

test('a live match is not listed twice on home', () => {
  fresh();
  const out = V.home();
  assert.ok(!out.includes('<h2>Live now</h2>'));
});

test('fonts are self-hosted: no third-party font origins in the shell, CSP allows only self', () => {
  assert.ok(!/googleapis|gstatic/.test(html));
  assert.match(html, /font-src 'self'/);
  assert.match(html, /href="styles\/fonts\.css"/);
  const fonts = readFileSync(new URL('../styles/fonts.css', import.meta.url), 'utf8');
  assert.ok(/Manrope/.test(fonts) && /DM Sans/.test(fonts) && /font-display:swap/.test(fonts));
});

