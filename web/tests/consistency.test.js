import {flatCss} from './_css.js';
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,readdirSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const tok=read('styles/tokens.css'),con=flatCss();
test('token scale defines radius, spacing, motion, elevation and z-layers',()=>{
 for(const t of ['--r-xs','--r-sm','--r-md','--r-lg','--r-xl','--r-pill','--sp-4','--t-base','--e-out','--el-2','--z-toast','--hit'])assert.ok(tok.includes(t+':'),t);
});
test('legacy motion/radius namespaces are re-pointed to the one scale',()=>{
 for(const [a,b] of [['--lx-ease','--e-out'],['--vp-ease','--e-out'],['--dur-3','--t-slow'],['--lx-r-m','--r-md'],['--lx-sh-2','--el-2']])assert.match(con,new RegExp(a+':var\\('+b+'\\)'));
});
test('every var(--x) without a fallback is defined somewhere',()=>{
 const inline=['--h','--i','--w','--s','--n','--c','--p'];
 const js=readdirSync(new URL('../',import.meta.url)).filter(f=>f.endsWith('.js')).map(read).join('');
 for(const m of con.matchAll(/var\((--[a-z0-9-]+)\)/g))assert.ok(con.includes(m[1]+':')||inline.includes(m[1])||js.includes(m[1]),m[1]+' undefined');
});
test('accessibility guarantees: focus ring, reduced motion, forced colors, touch target, print',()=>{
 for(const s of [':focus-visible','prefers-reduced-motion','forced-colors','prefers-contrast','@media print','min-height:var(--hit)','tabular-nums'])assert.ok(con.includes(s),s);
});
test('service worker cache name was bumped for the design system release',()=>assert.match(read('sw.js'),/phccl2-v\d+-studio/));
