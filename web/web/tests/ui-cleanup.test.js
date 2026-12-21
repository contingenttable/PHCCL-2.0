import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,readdirSync} from 'node:fs';
const root=new URL('../',import.meta.url),read=f=>readFileSync(new URL(f,root),'utf8');
test('no cursor-following decoration (aura, spotlight, tilt, magnetic buttons) is left in JS or CSS',()=>{
 const files=readdirSync(root).filter(f=>/\.(js|css)$/.test(f)&&f!=='vite.config.js');
 for(const f of files){const t=read(f);for(const w of ['lm-aura','lx-tilt','data-lx-spot','btn.mag','has-rip'])assert.ok(!t.includes(w),f+' still has '+w)}
});
test('exactly one ripple implementation remains (luxe.js)',()=>{assert.ok(read('luxe.js').includes('lx-rip'));assert.ok(!read('fx.js').includes("className='rip'"))});
test('the last CSS layer enforces 44px touch targets on coarse pointers',()=>{
 const c=read('consistency.css');assert.match(c,/@media\(pointer:coarse\)\{[\s\S]*mc-start\{height:44px\}/);assert.match(c,/vtop-r \.icon-btn\{width:44px;height:44px/);
});
test('match card sections are flat (no boxed cards inside the card) and rows share one treatment',()=>{
 const c=read('consistency.css');assert.match(c,/mc-row:is\(\.cur,\.win\)\{background:none/);assert.match(c,/:is\(\.lc-meter,\.lc-over,\.lc-crease,\.mc-sched\)\{background:none/);
});
test('match centre keeps only the everyday actions visible; the rest sit behind "More actions"',()=>{
 const v=read('views.js'),i=v.indexOf('mh-act'),j=v.indexOf('mh-more');assert.ok(i>0&&j>i);
 const prim=v.slice(i,j);for(const a of ['openscorer','"share"','resultcard'])assert.ok(prim.includes(a),a+' stays visible');
 const rest=v.slice(j,v.indexOf('</details>',j));for(const a of ['matchexport','overlaylink','postponematch','noresult','reopenmatch','delmatch'])assert.ok(rest.includes(a),a+' moved into More actions');
 assert.ok(read('i18n-hi2.js').includes("'More actions'"));
});
test('header icon controls are ghost buttons in both the studio and the public arena',()=>{
 const c=read('consistency.css');assert.match(c,/header\.top \.top-r \.icon-btn\{background:none/);assert.match(c,/vtop-r \.icon-btn\{background:none/);
});
test('leaderboard rows use one avatar size so names align',()=>{assert.ok(!/av\(r\.id,k===0\?'md':'sm'\)/.test(read('views2.js')))});
test('scorecard fits a phone and profile stats are flat cells',()=>{
 const c=read('consistency.css');assert.match(c,/\.card\.inn \.tbl :is\(th,td\)\{padding-inline:5px\}/);assert.match(c,/\.bp-stats \.bp-stat\{grid-column:span 2;background:none/);assert.match(c,/\.card\.disc\.dim \.disc-big\{display:none\}/);
});
test('match-centre hero shrinks off the Summary tab in studio and public viewer, and stays in sync on tab swaps',()=>{
 assert.match(read('views.js'),/mhero card\$\{tab==='summary'\?'':' mh-compact'\}/);assert.match(read('viewer.js'),/mhero card\$\{tab==='summary'\?'':' mh-compact'\}/);
 for(const f of ['app.js','viewer-app.js'])assert.match(read(f),/oh\.className=nh\.className/,f+' swapTab syncs the hero class');
 assert.match(read('consistency.css'),/mh-compact \.mh-t>b\{/,'name rule must not reach the rolling-digit <b>');
});
test('chart axis labels stay readable on phones',()=>{assert.match(read('consistency.css'),/\.chart \.gt\{font-size:19px\}/)});
