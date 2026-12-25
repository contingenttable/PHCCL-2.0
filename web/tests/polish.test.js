import {allCss,flatCss} from './_css.js';
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {project,delivery,emptyInnings} from '../engine.js';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
test('wide as first ball of an over is labelled 1.1, not 1.6',()=>{
 const inn=emptyInnings('A','B');inn.striker='s';inn.nonStriker='n';inn.bowler='b';
 for(let i=0;i<6;i++)inn.events.push(delivery({bat:0}));
 inn.events.push(delivery({wide:1}));inn.events.push(delivery({bat:1}));
 const c=project(inn,{ballsPerOver:6}).commentary.map(x=>x.ball);
 assert.deepEqual(c.slice(5),['0.6','1.1','1.1']);
});
test('screen-reader-only text is really hidden',()=>{
 assert.match(flatCss(),/\.sr\{position:absolute/);
});
test('icon-only controls have accessible names',()=>{
 assert.match(read('ui.js'),/aria-label="Open match centre"/);
 assert.match(read('views2.js'),/aria-label="Delete tournament"/);
});
test('hidden h1 on viewer match, player and studio home',()=>{
 assert.match(read('viewer.js'),/<h1>\$\{esc\(title\)\}<\/h1>/);   // public match centre now has a visible h1 in its header
 assert.match(read('ui.js'),/<h1 class="sr">\$\{esc\(h1\)\}/);assert.match(read('views2.js'),/backBar\('Player','#\/teams',\{h1:p\.name\}\)/);assert.match(read('views.js'),/<h1 class="sr">Studio home/);
});
test('search sheet: grouped results, safe highlight, keyboard nav',()=>{
 const s=read('sheets.js');
 assert.match(s,/export function searchSheet/);assert.match(s,/gs-tabs/);assert.match(s,/ArrowDown/);
 assert.match(s,/<mark>\$\{esc\(p\)\}<\/mark>/);            // highlight escapes every fragment
 assert.match(flatCss(),/\.gs-item\{/);
});
test('scoring strip sizes columns to labels and wraps venue/team text',()=>{
 const c=flatCss();
 assert.match(c,/\.sc-strip\{grid-template-columns:minmax\(0,\.8fr\) minmax\(0,\.8fr\) minmax\(0,1\.55fr\)/);
 assert.match(c,/\.board \.bd-top small\{[^}]*white-space:normal/);
 assert.match(c,/\.board \.bd-team b\{[^}]*white-space:normal/);
});
test('luxe-max: imported, gated for lite/reduced-motion, CSP-safe',()=>{
 assert.match(read('app.js'),/import '\.\/luxe-max\.js'/);
 const c=allCss();
 assert.match(c,/data-fx=lite/);assert.match(c,/prefers-reduced-motion:no-preference/);
 assert.match(c,/@supports \(animation-timeline:view\(\)\)/);
 const j=read('luxe-max.js');
 assert.match(j,/deviceMemory/);assert.match(j,/saveData/);assert.match(j,/phccl-fx/);
 assert.doesNotMatch(j,/innerHTML|eval\(|new Function|fetch\(/);   // no injection / network surface
});
