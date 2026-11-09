import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('luxe.css is linked after every other stylesheet and the SW cache was bumped',()=>{
  const html=read('index.html'),i=html.indexOf('href="luxe.css"');
  assert.ok(i>-1);
  for(const f of ['styles','premium','broadcast','pro','ux','qm','viewer-pro','release','presence'])assert.ok(html.indexOf(`href="${f}.css"`)<i,f);
  assert.match(read('sw.js'),/phccl2-v22-player-squads/);
  assert.match(read('app.js'),/import '\.\/luxe\.js'/);
});

test('keypad no longer shares a class with the .pad padding utility',()=>{
  const css=read('styles.css');
  assert.doesNotMatch(css,/\.pad\{display:grid/);
  assert.match(css,/\.keypad\{display:grid/);
  assert.match(read('views.js'),/class="keypad/);
});

test('new Home components do not reuse existing class names',()=>{
  const css=['styles','premium','broadcast','pro','ux','qm','viewer-pro','release','presence','privacy'].map(f=>read(f+'.css')).join('\n');
  for(const c of ['pulse','brow','bname','leaders','tc-rec','setup-guide'])
    assert.doesNotMatch(css,new RegExp('\\.'+c+'[^a-zA-Z0-9_-]'),c);
});

test('viewer uses the single brand accent; reduced motion respected',()=>{
  const css=read('luxe.css');
  assert.match(css,/body\[data-mode=viewer\]\{--acc:#c8f169/);
  assert.match(css,/prefers-reduced-motion/);
  assert.match(css,/data-theme=light/);
});

test('settings setup guide is a disclosure and lists migrations through 013',()=>{
  const js=read('views2.js');
  assert.match(js,/<details class="setup-guide">/);
  assert.match(js,/013_presence\.sql/);
});
