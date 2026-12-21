import test from 'node:test';import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';import {readFileSync} from 'node:fs';
import {showUpdate,watchUpdates} from '../update.js';
const doc=()=>new JSDOM('<body></body>').window.document;
test('update bar is accessible, single, dismissible and reloads only on tap',()=>{
 const d=doc();let n=0;const b=showUpdate(d,()=>n++);
 assert.equal(b.getAttribute('role'),'status');assert.equal(showUpdate(d,()=>n++),null,'never stacks');
 assert.equal(n,0,'no automatic reload');b.querySelector('.btn').click();assert.equal(n,1);
 b.querySelector('.upd-x').click();assert.equal(d.getElementById('updBar'),null);
});
test('prompt appears on an upgrade, not on first install',()=>{
 const mk=c=>{const l={};return {serviceWorker:{controller:c,addEventListener:(e,f)=>{l[e]=f},fire:()=>l.controllerchange()}}};
 let d=doc(),nav=mk(null);watchUpdates(nav,d);nav.serviceWorker.fire();assert.equal(d.getElementById('updBar'),null,'first install');
 nav.serviceWorker.fire();assert.ok(d.getElementById('updBar'),'second takeover = upgrade');
 d=doc();nav=mk({});watchUpdates(nav,d);nav.serviceWorker.fire();assert.ok(d.getElementById('updBar'));
 assert.equal(watchUpdates({},d),false);
});
test('index.html paints a skeleton and declares color-scheme before JS boots',()=>{
 const h=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(h,/class="boot"/);assert.match(h,/name="color-scheme"/);assert.doesNotMatch(h,/>Loading…<\/div><\/main>/);
});
test('app clears aria-busy once the first real view renders',()=>{
 assert.match(readFileSync(new URL('../app.js',import.meta.url),'utf8'),/removeAttribute\('aria-busy'\)/);
});
