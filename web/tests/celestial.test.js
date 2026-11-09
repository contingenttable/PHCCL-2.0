import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const rd=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('celestial layer loads last and is wired in',()=>{
 const html=rd('index.html');
 assert.ok(html.indexOf('celestial.css')>html.indexOf('ultimate-card.css'));
 assert.match(rd('app.js'),/import '\.\/celestial\.js'/);
 assert.match(rd('sw.js'),/phccl2-v25-celestial/);
});
test('motion is gated on reduced-motion and the lite tier',()=>{
 const css=rd('celestial.css'),js=rd('celestial.js');
 assert.match(css,/prefers-reduced-motion:no-preference/);
 assert.match(css,/data-fx=lite/);
 assert.match(js,/prefers-reduced-motion: reduce/);
 assert.match(js,/dataset\.fx==='lite'/);
});
test('CSP-safe: no remote URLs, display font is bundled locally',()=>{
 assert.doesNotMatch(rd('celestial.css')+rd('celestial.js'),/https?:\/\//);
 assert.match(rd('fonts.css'),/Fraunces/);
});
