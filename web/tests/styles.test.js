/* One design system: tokens first, a base layer, then the system layer. */
import test from 'node:test';import assert from 'node:assert/strict';import {readdirSync} from 'node:fs';
import {read,styleFiles,linked,allCss} from './_css.js';
const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
const ratio=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05)};

test('all stylesheets live in styles/ and each is linked once',()=>{
 assert.deepEqual(readdirSync(new URL('../',import.meta.url)).filter(f=>f.endsWith('.css')),[],'no loose stylesheet in the web root');
 const l=linked();assert.deepEqual([...l].sort(),styleFiles().filter(f=>f!=='styles/overlay.css').sort());assert.match(read('overlay.html'),/href="styles\/overlay\.css"/);assert.equal(new Set(l).size,l.length);
});
test('order: fonts, tokens, themes first; system last',()=>{
 const l=linked();assert.deepEqual(l.slice(0,3),['styles/fonts.css','styles/tokens.css','styles/themes.css']);assert.equal(l.at(-1),'styles/system.css');
});
test('cascade layers replace specificity tricks',()=>{
 assert.match(read('styles/tokens.css'),/^@layer base,system;/);
 for(const f of linked().slice(3)){const want=f.endsWith('system.css')?'system':'base';assert.match(read(f),new RegExp('@layer '+want+'\\{'),f)}
 assert.doesNotMatch(allCss(),/:not\(#ds\)/);
});
test('flat by design: no glass, and gradients only where they draw a control or a fade',()=>{
 const c=allCss();
 assert.ok((c.match(/[^-]backdrop-filter:blur/g)||[]).length<=2,'blur is reserved for the sticky header');
 assert.ok((c.match(/gradient\(/g)||[]).length<=40,'gradients: '+(c.match(/gradient\(/g)||[]).length);
});
test('secondary text meets WCAG AA on every surface in both themes',()=>{
 const s=read('styles/system.css'),v=n=>s.match(new RegExp('--ds-'+n+':(#[0-9A-Fa-f]{6})'))[1];
 const block=k=>s.slice(s.indexOf(k)).match(/\{([^}]*)\}/)[1],hex=(b,n)=>b.match(new RegExp('--'+n+':(#[0-9A-Fa-f]{6})'))?.[1];
 const dark=block(':root:root,:root:root[data-theme=dark]'),light=block(':root:root[data-theme=light]');
 for(const t of ['text','muted','dim'])for(const bg of [v('navy'),v('charcoal'),hex(dark,'surface-2'),hex(dark,'surface-3')])assert.ok(ratio(hex(dark,t),bg)>=4.5,`dark --${t} on ${bg}: ${ratio(hex(dark,t),bg).toFixed(2)}`);
 for(const t of ['text','muted','dim'])for(const bg of [v('ivory'),v('white'),hex(light,'surface-3')])assert.ok(ratio(hex(light,t),bg)>=4.5,`light --${t} on ${bg}: ${ratio(hex(light,t),bg).toFixed(2)}`);
});
