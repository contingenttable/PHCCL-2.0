/* The premium card layer must load LAST (it refines earlier layers) and keep both themes + reduced-motion covered. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../prestige.css',import.meta.url),'utf8');
test('prestige.css is the last visual layer; only consistency.css (the unifier) and design-system.css follow it',()=>{
 const links=[...html.matchAll(/<link rel="stylesheet" href="([^"]+\.css)"/g)].map(m=>m[1]);
 assert.equal(links.at(-1),'design-system.css');assert.equal(links.at(-2),'consistency.css');assert.equal(links.at(-3),'prestige.css');
});
test('uses theme tokens only (no hard-coded surface colours) so dark and light both work',()=>{
 assert.match(css,/var\(--surface/);assert.match(css,/var\(--acc/);
 assert.doesNotMatch(css,/#0[0-9a-f]{5}\b|#1[0-9a-f]{5}\b/i);
});
test('honours reduced motion and leaves the match-centre hero (.vmh) alone',()=>{
 assert.match(css,/prefers-reduced-motion/);assert.match(css,/:not\(\.vmh\)/);
});
