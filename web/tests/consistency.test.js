import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const html=read('index.html'),tok=read('tokens.css'),con=read('consistency.css');
test('tokens.css loads before every layer, consistency.css then design-system.css after every layer',()=>{
 const links=[...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(links[0],'fonts.css');assert.equal(links[1],'tokens.css');assert.equal(links.at(-1),'design-system.css');assert.equal(links.at(-2),'consistency.css');
});
test('token scale defines radius, spacing, motion, elevation and z-layers',()=>{
 for(const t of ['--r-xs','--r-sm','--r-md','--r-lg','--r-xl','--r-pill','--sp-4','--t-base','--e-out','--el-2','--z-toast','--hit'])assert.ok(tok.includes(t+':'),t);
});
test('legacy motion/radius namespaces are re-pointed to the one scale',()=>{
 for(const [a,b] of [['--lx-ease','--e-out'],['--vp-ease','--e-out'],['--dur-3','--t-slow'],['--lx-r-m','--r-md'],['--lx-sh-2','--el-2']])assert.match(con,new RegExp(a+':var\\('+b+'\\)'));
});
test('every var(--x) used by the consistency layer is defined somewhere',()=>{
 const all=['styles','premium','tokens','luxe','viewer-pro'].map(f=>read(f+'.css')).join('');
 for(const m of con.matchAll(/var\((--[a-z0-9-]+)/g))assert.ok(all.includes(m[1]+':'),m[1]+' undefined');
});
test('accessibility guarantees: focus ring, reduced motion, forced colors, touch target, print',()=>{
 for(const s of [':focus-visible','prefers-reduced-motion','forced-colors','prefers-contrast','@media print','min-height:var(--hit)','tabular-nums'])assert.ok(con.includes(s),s);
});
test('service worker cache name was bumped for the lite viewer / reminders release',()=>assert.match(read('sw.js'),/phccl2-v47-offline-hindi/));
