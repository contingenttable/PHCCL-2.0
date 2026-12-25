/* The looks a viewer can give the LED board on their own screen (led-looks.js, led-designs.css) and logos without a ring (led-logo.js). */
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
const {DESIGNS}=await import('../led-looks.js');
const {led,setLed,resetLed,clean}=await import('../led-settings.js');
const {cutOut}=await import('../led-logo.js');
const {cuesOf,EVENTS,HIT}=await import('../led3d/manifest.js');
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),css=read('styles/led-designs.css');

test('every look is offered by name and has its own colours; anything else falls back to Midnight',()=>{
 assert.ok(Object.keys(DESIGNS).length>=5);
 for(const id of Object.keys(DESIGNS))if(id!=='midnight')assert.match(css,new RegExp(`\\[data-design=${id}\\]\\{--sb-bg:`),id);
 for(const x of['','constructor','"><b>',7,null])assert.equal(clean({design:x}).design,'midnight');
});
test('a look is kept on the device, leaves the other settings alone and survives a reset of the sound sliders',()=>{
 setLed({master:.3});setLed({design:'plaque'});assert.equal(led().design,'plaque');assert.equal(led().master,.3);
 assert.equal(JSON.parse(localStorage.getItem('phccl.led')).design,'plaque');resetLed();assert.equal(led().design,'plaque');
 const src=read('led-designs.js');assert.doesNotMatch(src,/cloud|fetch\(|supabase|store\.js/i,'a viewer cannot reach the board at the ground');
});
test('body text of every look can be read on its panel',()=>{
 const lum=h=>{const n=h.length===4?[...h.slice(1)].map(c=>c+c):h.slice(1).match(/../g);const [r,g,b]=n.map(x=>{const v=parseInt(x,16)/255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b},ratio=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return(x+.05)/(y+.05)};
 for(const id of Object.keys(DESIGNS).slice(1)){const b=css.match(new RegExp(`\\[data-design=${id}\\]\\{([^}]*)`))[1],v=k=>b.match(new RegExp(`--sb-${k}:(#\\w+)`))?.[1];
  for(const [t,g,min] of[['ink','panel',7],['soft','panel',7],['mut','panel',4.5],['on','acc',4.5]]){const x=v(t),y=v(g);if(x&&y)assert.ok(ratio(x,y)>=min,`${id} ${t} on ${g}: ${ratio(x,y).toFixed(1)}`)}}
});
test('no ring round a logo anywhere on the board, and none in the animations',()=>{
 const all=readdirSync(new URL('../styles/',import.meta.url)).filter(f=>/^led/.test(f)).map(f=>read('styles/'+f)).join('');
 assert.match(all,/\.av\.team-mark\{border:0!important;outline:0!important;box-shadow:none!important;padding:0!important\}/);
 for(const c of['lf-crest','lm-crest'])assert.doesNotMatch(all,new RegExp(`\\.${c}[^{]*\\{[^}]*(border:|background:|box-shadow:0)`),c);
});
test('a logo on a plain background is cut free; a full picture is left alone; a see-through one keeps its shape',()=>{
 const W=40,pic=f=>{const p=new Uint8ClampedArray(W*W*4);for(let y=0;y<W;y++)for(let x=0;x<W;x++)p.set(f(x,y),(y*W+x)*4);return p},disc=(x,y)=>Math.hypot(x-20,y-20)<10;
 const a=pic((x,y)=>disc(x,y)?(Math.hypot(x-20,y-20)<3?[26,26,28,255]:[200,40,40,255]):[24+(x%3),25,26,255]),r=cutOut(a,W,W);
 assert.ok(r);assert.equal(a[3],0,'the corner is gone');assert.equal(a[(20*W+20)*4+3],255,'the same colour inside the logo stays');assert.ok(r.box[2]>=18&&r.box[2]<=21);assert.ok(r.hue<20||r.hue>340,'red');
 assert.equal(cutOut(pic((x,y)=>[x*6,y*6,120,255]),W,W),null);
 assert.ok(cutOut(pic((x,y)=>disc(x,y)?[20,90,200,255]:[0,0,0,0]),W,W).box[0]>=9);
});
test('the match opening keeps the beat of its music, and its light version has a sound track of its own',()=>{
 const o=HIT.open,at=cuesOf('face');for(const k of['stumps','bat','a','b','clash'])assert.ok(at.some(c=>Math.abs(c.at-o[k]/1000)<.03),k);
 for(const t of[...o.lamps,o.run,o.stumps,o.bat,o.a,o.b,o.clash])assert.equal(t%300,0);assert.ok(EVENTS.face.cap>o.clash&&EVENTS.face.ms>EVENTS.face.cap);
 assert.ok(!cuesOf('face',true).some(c=>c.s==='opening'));for(const f of['opening','lamp','flame'])assert.ok(existsSync(new URL(`../led3d/audio/${f}.mp3`,import.meta.url)));
});
