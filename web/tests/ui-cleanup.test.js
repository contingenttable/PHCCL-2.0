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
