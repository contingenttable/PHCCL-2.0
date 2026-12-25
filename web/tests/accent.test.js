import {styleFiles} from './_css.js';
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const store={};globalThis.localStorage={getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]}};
globalThis.document={documentElement:{dataset:{}}};
const A=await import('../accent.js');

test('five choices, Champagne Gold first and the default',()=>{
 assert.deepEqual(A.ACCENTS.map(a=>a.id),['gold','royal','emerald','crimson','lime']);
 assert.equal(A.getAccent(),'gold');
 A.applyAccent();assert.equal(document.documentElement.dataset.accent,undefined);
});
test('choice is remembered on this device; gold clears it; junk falls back to gold',()=>{
 A.setAccent('royal');assert.equal(store['phccl-accent'],'royal');assert.equal(A.getAccent(),'royal');assert.equal(document.documentElement.dataset.accent,'royal');
 A.setAccent('nope');assert.equal(A.getAccent(),'royal','unknown ids are ignored');
 store['phccl-accent']='hacked';assert.equal(A.getAccent(),'gold');
 A.setAccent('gold');assert.equal('phccl-accent' in store,false);assert.equal(document.documentElement.dataset.accent,undefined);
});
test('themes.css defines every gold slot for every non-default colour, and no accent for gold',()=>{
 const css=read('styles/themes.css'),slots=new Set();
 for(const f of styleFiles().filter(f=>!f.endsWith('themes.css')))for(const m of read(f).matchAll(/var\((--g-[a-z0-9-]+)/g))slots.add(m[1]);
 assert.ok(slots.size>=15,'slots in use: '+slots.size);
 for(const id of A.ACCENTS.map(a=>a.id).filter(i=>i!=='gold')){
  const m=css.match(new RegExp('html\\[data-accent='+id+'\\]\\{([^}]*)\\}'));assert.ok(m,id+' block');
  for(const s of slots)assert.ok(m[1].includes(s+':'),id+' is missing '+s);
 }
 assert.doesNotMatch(css,/data-accent=gold/);
});
test('boot script applies a saved accent before first paint, validated',()=>{
 const b=read('theme-boot.js');assert.match(b,/phccl-accent/);assert.match(b,/\^\[a-z\]\+\$/);
 const h=read('index.html');assert.ok(h.includes('href="styles/themes.css"'),'themes.css is linked');assert.ok(h.indexOf('styles/themes.css')<h.indexOf('styles/core.css'),'defined before the layers that read it');
});
test('Settings shows the picker and the app handles the click',()=>{
 assert.match(read('views2.js'),/title:'Theme colour'/);assert.match(read('app.js'),/accent\(el\)\{setAccent\(el\.dataset\.v\)/);
 assert.match(read('settings-ui.js'),/data-act="accent"/);
});
