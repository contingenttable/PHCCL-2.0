/* The animations of the LED board (led-gfx.js, styles/led-gfx.css): light enough for a TV stick, right for any two teams, and never a video or 3D again. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync,statSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const {gfxHtml,pair,tones,IMG}=await import('../led-gfx.js');
const {EVENTS}=await import('../ledfx/manifest.js');
const {SAMPLE}=await import('../led-sim.js');
const at=f=>new URL('../'+f,import.meta.url),read=f=>readFileSync(at(f),'utf8');
const side=(name,c,x={})=>({name,src:'',round:false,initials:name.slice(0,2).toUpperCase(),c,...x}),[ca,cb]=pair(20,150);
const show=(e,a=side('River <b>Eagles',ca),b=side('Falcons',cb))=>gfxHtml({facts:[],...e},a,b);

test('every moment has its own picture, with everything from outside escaped',()=>{
 const seen=new Set();
 for(const id of Object.keys(EVENTS)){const h=show({...SAMPLE[id],id,name:'Ra<img src=x>vi',note:'<script>'});assert.match(h,new RegExp(`^<div class="gx x-${id}"`),id);
  assert.doesNotMatch(h,/<b>Eagles|<img src=x|<script|undefined|NaN/,id);seen.add(h.replace(/x-\w+/,''));
  const d=new JSDOM(h).window.document;assert.equal(d.querySelectorAll('video,canvas,iframe').length,0);assert.ok(d.querySelectorAll('*').length<420,`${id}: ${d.querySelectorAll('*').length} pieces`)}
 assert.equal(seen.size,Object.keys(EVENTS).length,'no two look the same');
});
test('only transform and opacity ever move, so nothing is painted or laid out again while a moment plays',()=>{
 const c=read('styles/led-gfx.css').replace(/\/\*[\s\S]*?\*\//g,'');let n=0;
 for(const m of c.matchAll(/@keyframes [\w-]+\{((?:[^{}]+\{[^}]*\})+)\}/g)){n++;for(const b of m[1].matchAll(/\{([^}]*)\}/g))for(const p of b[1].split(';').filter(Boolean))assert.match(p.trim(),/^(transform|opacity|animation-timing-function):/,m[0].slice(0,40))}
 assert.equal(n,c.split('@keyframes').length-1,'every movement was read');assert.ok(n>10);
 assert.doesNotMatch(c,/filter:|backdrop-|mix-blend|will-change/);
 assert.match(c,/prefers-reduced-motion/);
});
test('no video, no 3D and no picture that is slow to load',()=>{
 let sum=0;for(const u of Object.values(IMG)){const f=new URL(u);assert.ok(existsSync(f),u);sum+=statSync(f).size}assert.ok(sum<260000,`${sum} bytes`);
 for(const f of readdirSync(at('.')).filter(f=>/^led.*\.js$/.test(f)))assert.doesNotMatch(read(f),/from ['"]three|import\(['"]three|createElement\(['"]video|<video|\.mp4|getContext\(['"]webgl/,f);
 const p=JSON.parse(read('package.json'));assert.ok(!p.dependencies?.three&&!p.dependencies?.gsap);
});
test('any two teams: white letters can be read on both colours, and the two sides are not the same',()=>{
 const lum=({h,s,l})=>{s/=100;l/=100;const f=n=>{const k=(n+h/30)%12,v=l-s*Math.min(l,1-l)*Math.max(-1,Math.min(k-3,9-k,1));return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(0)+.7152*f(8)+.0722*f(4)};
 for(let a=0;a<360;a+=15)for(let b=0;b<360;b+=15){const p=pair(a,b);for(const c of p)assert.ok(1.05/(lum({...c,l:c.l+6})+.05)>=4.5,`${a} ${b}`);assert.notEqual(tones(p[0]),tones(p[1]),`${a} ${b}`)}
});
test('the opening is one and the same, whoever plays: only names, logos and colours differ',()=>{
 const bare=h=>h.replace(/--em:[^;]+|--k:[^;]+|--w:[^;]+|hsl\([^)]*\)/g,'').replace(/>[^<]+</g,'><'),x=show({id:'face'},side('Alpha',pair(200,20)[0]),side('Bravo',pair(200,20)[1])),y=show({id:'face'},side('Delta',ca),side('Gamma',cb));
 assert.equal(bare(x),bare(y));for(const t of['Alpha','Bravo','VS'])assert.ok(x.includes(t));
 assert.match(show({id:'face'},side('Alpha',ca,{src:'https://a.b/"x.png'}),side('Bravo',cb)),/src="https:\/\/a\.b\/&quot;x\.png"/);
});
