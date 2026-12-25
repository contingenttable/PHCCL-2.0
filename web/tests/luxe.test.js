import {allCss,flatCss} from './_css.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('keypad no longer shares a class with the .pad padding utility',()=>{
  const css=flatCss();
  assert.doesNotMatch(css,/\.pad\{display:grid/);
  assert.match(css,/\.keypad\{display:grid/);
  assert.match(read('views.js'),/class="keypad/);
});

test('viewer uses the single brand accent; reduced motion respected',()=>{
  const css=flatCss();
  for(const m of css.matchAll(/([^{}]*body\[data-mode=viewer\])\{([^}]*)\}/g))assert.doesNotMatch(m[2],/(^|;)--(bg|surface|text|acc):/,'the public pages share the one palette');
  assert.match(css,/prefers-reduced-motion/);
  assert.match(css,/data-theme=light/);
});

test('settings setup guide is a disclosure and shows no file names or code to the user',()=>{
  const js=read('views2.js');
  assert.match(js,/<details class="setup-guide">/);
  assert.doesNotMatch(js,/<code>/);
  assert.doesNotMatch(js,/\d{3}_[a-z_]+\.sql/);
});

test('skeletons + busy buttons are wired',()=>{
  const css=allCss();
  for(const k of ['.sk::after','[data-busy]','content-visibility','scrollbar-gutter','prefers-reduced-motion','.btn[disabled]',':has(.chip.live)'])assert.ok(css.includes(k),k);
  assert.match(read('viewer.js'),/skelLive[\s\S]*skelBoard[\s\S]*skelSquad/);
  assert.match(read('app.js'),/dataset\.busy='1'/);
  assert.match(read('views2.js'),/skelSquad/);
});
