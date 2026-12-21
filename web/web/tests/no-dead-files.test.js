import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,existsSync} from 'node:fs';
const root=new URL('../',import.meta.url),rd=f=>readFileSync(new URL(f,root),'utf8');

test('every web/*.js is reachable from a page or the service worker (no dead modules)',()=>{
 const files=readdirSync(root).filter(f=>f.endsWith('.js')&&f!=='vite.config.js');
 const imports=f=>[...rd(f).matchAll(/(?:from|import)\s*\(?\s*['"]\.\/([^'"]+\.js)['"]/g)].map(m=>m[1]);
 const html=readdirSync(root).filter(f=>f.endsWith('.html')).map(rd).join('\n');
 const entries=new Set(['sw.js','public-config.js',...[...html.matchAll(/src="([\w.-]+\.js)"/g)].map(m=>m[1])]);
 const seen=new Set(),walk=f=>{if(seen.has(f)||!files.includes(f))return;seen.add(f);imports(f).forEach(walk)};
 entries.forEach(walk);
 const dead=files.filter(f=>!seen.has(f));
 assert.deepEqual(dead,[],'modules nothing loads (delete them, or wire them in): '+dead.join(', '));
});
test('every stylesheet file is linked from a page',()=>{
 const html=readdirSync(root).filter(f=>f.endsWith('.html')).map(rd).join('\n'),css=readdirSync(root).filter(f=>f.endsWith('.css'));
 assert.deepEqual(css.filter(f=>!html.includes(`href="${f}"`)),[]);
});
test('the three modules that were removed as dead stay removed',()=>{
 for(const f of['fixtures.js','match-extras.js','wagon-wheel.js','super-over.js','privacy.css'])assert.equal(existsSync(new URL(f,root)),false,f);
});
