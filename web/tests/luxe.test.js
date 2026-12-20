import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('luxe.css is linked after every other stylesheet and the SW cache was bumped',()=>{
  const html=read('index.html'),i=html.indexOf('href="luxe.css"');
  assert.ok(i>-1);
  for(const f of ['styles','premium','broadcast','pro','ux','qm','viewer-pro','release','presence'])assert.ok(html.indexOf(`href="${f}.css"`)<i,f);
  assert.match(read('sw.js'),/phccl2-v\d+/);
  assert.match(read('app.js'),/import '\.\/luxe\.js'/);
});

test('keypad no longer shares a class with the .pad padding utility',()=>{
  const css=read('styles.css');
  assert.doesNotMatch(css,/\.pad\{display:grid/);
  assert.match(css,/\.keypad\{display:grid/);
  assert.match(read('views.js'),/class="keypad/);
});

test('new Home components do not reuse existing class names',()=>{
  const css=['styles','premium','broadcast','pro','ux','qm','viewer-pro','release','presence'].map(f=>read(f+'.css')).join('\n');
  for(const c of ['pulse','brow','bname','leaders','tc-rec','setup-guide'])
    assert.doesNotMatch(css,new RegExp('\\.'+c+'[^a-zA-Z0-9_-]'),c);
});

test('viewer uses the single brand accent; reduced motion respected',()=>{
  const css=read('luxe.css');
  assert.match(css,/body\[data-mode=viewer\]\{--acc:var\(--g-d9b76a,#d9b76a\)/);
  assert.match(css,/prefers-reduced-motion/);
  assert.match(css,/data-theme=light/);
});

test('settings setup guide is a disclosure and shows no file names or code to the user',()=>{
  const js=read('views2.js');
  assert.match(js,/<details class="setup-guide">/);
  assert.doesNotMatch(js,/<code>/);
  assert.doesNotMatch(js,/\d{3}_[a-z_]+\.sql/);
});

test('Luxe Ultimate: stylesheet is last, skeletons + busy buttons are wired',()=>{
  const html=read('index.html'),css=read('luxe-late.css');   // luxe-max + luxe-ultra + luxe-ultimate, merged in cascade order
  assert.ok(html.indexOf('luxe-late.css')>html.indexOf('polish.css'));
  assert.ok(css.indexOf('===== from luxe-ultimate.css')>css.indexOf('===== from luxe-ultra.css'),'ultimate rules stay after ultra rules');
  for(const k of ['.sk::after','[data-busy]','content-visibility','scrollbar-gutter','prefers-reduced-motion','.btn[disabled]',':has(.chip.live)'])assert.ok(css.includes(k),k);
  assert.match(read('viewer.js'),/skelLive[\s\S]*skelBoard[\s\S]*skelSquad/);
  assert.match(read('app.js'),/dataset\.busy='1'/);
  assert.match(read('views2.js'),/skelSquad/);
});
