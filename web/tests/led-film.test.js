/* The filmed moments of the LED board: the same opening for everyone, with the names and colours of the two teams that play. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync,readdirSync} from 'node:fs';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
const {FILMS,EVENTS,HIT,cuesOf}=await import('../led3d/manifest.js');
const {kits,rgb,strap,openingHtml,wordHtml,fileOf,ORDER}=await import('../led-film.js');
const at=f=>new URL('../'+f,import.meta.url),src=f=>readFileSync(at(f),'utf8');

/* the length in seconds that an mp4 file states about itself */
const secs=f=>{const b=readFileSync(at(f)),i=b.indexOf('mvhd');return b.readUInt32BE(i+20)/b.readUInt32BE(i+16)};
test('every film is there in both formats, small, as long as the list says, and shorter than its moment',()=>{
 for(const [id,f] of Object.entries(FILMS)){const n=fileOf(id);assert.ok(EVENTS[id],id);
  for(const x of['mp4','webm']){const s=statSync(at(`led3d/film/${n}.${x}`)).size;assert.ok(s>20e3&&s<6e6,`${n}.${x} ${s}`)}
  assert.ok(Math.abs(secs(`led3d/film/${n}.mp4`)-f.len)<.09,`${id} ${secs(`led3d/film/${n}.mp4`)}`);assert.ok(f.len*1000<EVENTS[id].ms);assert.ok(f.word*1000<EVENTS[id].ms-1200,id);
  assert.ok(id==='face'||ORDER.includes(n),id+' is fetched')}
 const files=new Set(Object.keys(FILMS).map(fileOf));assert.deepEqual(readdirSync(at('led3d/film')).map(f=>f.replace(/(-end)?\.\w+$/,'')).filter(f=>!files.has(f)),[]);
 assert.ok(readdirSync(at('led3d/film')).filter(f=>f.endsWith('.mp4')).reduce((n,f)=>n+statSync(at('led3d/film/'+f)).size,0)<12e6,'a board fetches less than 12 MB');
});
test('the opening is one film for every match, screen and turn; nothing else can stand in for it',()=>{
 const s=src('led-show.js'),rest=s.slice(s.indexOf('function rest()'),s.indexOf('/* ---------- called after'));
 assert.match(rest,/ctx\.face\?\[\{key:'face',id:'face'/);assert.ok(rest.indexOf("id:'face'")<rest.indexOf('tossEvent(s)')&&rest.indexOf('tossEvent(s)')<rest.indexOf('xiEvents(s)'),'opening, toss, teams, in that order every time');
 assert.doesNotMatch(rest,/lite|level\(|step/i);assert.match(s,/e\.id==='face'\|\|!still\(\)&&filmReady/,'the opening does not ask what the machine can carry');
 assert.doesNotMatch(src('led3d/scenes.js'),/\bface\b\s*[,(]/,'there is no second version of it');
});
test('both teams are in the opening with logo or initials, name and colour, escaped',()=>{
 const t=(name,o)=>({name,initials:'XY',strap:'hsl(10, 60%, 26%)',src:'',...o}),h=openingHtml(t('Al<b>pha'),t('Bravo',{src:'data:image/png;base64,AA=="'}));
 assert.match(h,/Al&lt;b&gt;pha/);assert.doesNotMatch(h,/<b>pha/);assert.equal(h.match(/Bravo/g).length,2);assert.match(h,/VS/);assert.match(h,/fm-crest ini">XY/);assert.match(h,/<img src="data:image\/png;base64,AA==&quot;"/);
 assert.match(wordHtml('Hit <i>',t('A'),1.5),/--at:1\.5s.*Hit &lt;i&gt;/);
});
test('the two team colours can always be told apart, and white letters can be read on both straps',()=>{
 const lum=c=>{const [r,g,b]=c.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
 for(let a=0;a<360;a+=15)for(let b=0;b<360;b+=15){const [A,B]=kits(a,b),p=rgb(A),q=rgb(B);assert.ok(Math.hypot(...p.map((v,i)=>v-q[i]))>.16,`${a} ${b}`);
  for(const k of[A,B]){const [h,s,l]=strap(k).match(/[\d.]+/g).map(Number);assert.ok(1.05/(lum(rgb({h,s,l}))+.05)>4.5,`${strap(k)}`)}}
});
test('sound falls on the strike of the film and on its word',()=>{
 const t=(id,s)=>cuesOf(id,false,true).find(c=>c.s===s).at;assert.equal(t('bowled','stumps'),FILMS.bowled.hit/1000);assert.equal(t('fh','batbig'),2.1);assert.equal(t('six','batbig'),HIT.strike/1000);assert.equal(t('face','batbig'),HIT.open.bat/1000);
 for(const [id] of Object.entries(FILMS))for(const c of cuesOf(id,false,true))assert.ok(c.at*1000<EVENTS[id].ms,id);
});
test('films are fetched by a board only, never ahead by a phone, and the page may play them',()=>{
 assert.match(src('vite.config.js'),/\(js\|css\|woff2\|png\|webmanifest\)/);assert.match(src('index.html'),/media-src 'self' blob:/);for(const f of['app.js','sheets.js','views.js','viewer.js'])assert.doesNotMatch(src(f),/led-film/);
});
