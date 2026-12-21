import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {demoDb} from '../demo.js';
import {S} from '../state.js';
import {live,upcoming,recent} from '../viewer.js';

const css = readFileSync(new URL('../consistency.css', import.meta.url), 'utf8');
const setup = tab => { S.db = demoDb(); S.pub.rows = null; S.pub.err = ''; S.pub.viewerTab = tab; };

test('viewer has the same All / Live & Upcoming / Completed filter as the scorer Matches page', () => {
  setup('all');
  const h = live();
  for (const l of ['>All<', '>Live &amp; Upcoming<', '>Completed<']) assert.ok(h.includes(l), l);
  assert.match(h, /data-v="all"/); assert.match(h, /data-v="live"/); assert.match(h, /data-v="recent"/);
});

test('upcoming route and tab fold into "Live & Upcoming"', () => {
  setup('live'); const a = upcoming(); assert.equal(S.pub.viewerTab, 'live'); assert.match(a, /aria-selected="true" class="on"[^>]*data-v="live"|data-v="live"[^>]*aria-selected="true"|class="on"[^>]*data-v="live"/);
  setup('live'); recent(); assert.equal(S.pub.viewerTab, 'recent');
});

test('upcoming card matches the scorer card: chip, "Yet to bat", "Match not started", no clipped button', () => {
  setup('live');
  const m = S.db.matches.find(x => !x.innings.some(i => i.events.some(e => e.type === 'ball')));
  if (!m) return;
  m.scheduledAt = '2099-01-03T12:30';
  const h = live();
  assert.match(h, /mc-upcoming/); assert.match(h, /Yet to bat/); assert.match(h, /Match not started/);
  assert.ok(!/<a[^>]*class="vcard mc[^"]*mc-upcoming[^>]*>[\s\S]*?<button/.test(h), 'button must not live inside an <a>');
});

test('Start button is never forced into the 36px circle (label was clipped)', () => {
  assert.match(css, /\.mc-start\{width:auto/);
});

test('upcoming list is no longer capped at 8', () => {
  assert.ok(!/slice\(0,8\)/.test(readFileSync(new URL('../viewer.js', import.meta.url), 'utf8')));
});
import {whenParts, whenLabel} from '../fixture-card.js';
test('timezone-aware startsAt: chip time equals the date-strip time (no UTC/IST mismatch)', () => {
  const iso = '2099-01-03T07:00:00.000Z', d = new Date(iso), h = d.getHours();
  const p = whenParts(iso);
  assert.equal(p.time, `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`);
  assert.equal(whenParts('2099-01-03 12:30').time, '12:30 pm');   // naive local strings unchanged
  assert.match(whenLabel(iso).text, new RegExp(p.time));
});
