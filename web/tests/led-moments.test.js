/* The LED board's own movement, its sound, and the rule that the scorer's screen stays calm. Events: led-events.test.js, animations: led-gfx.test.js. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {readFileSync} from 'node:fs';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
const dom=new JSDOM('<!doctype html><body></body>');
for(const k of['window','document','navigator'])try{Object.defineProperty(globalThis,k,{value:dom.window[k]??dom.window,configurable:true})}catch{}
const {rollDigits}=await import('../led-motion.js');
const {demoDb}=await import('../demo.js');
const {project}=await import('../engine.js');
const {buildSnapshot,normalizeRow}=await import('../snapshot.js');
const {read}=await import('./_css.js');
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('sound is off until asked for, and the scorer\'s screens never load it',async()=>{
 const {soundOn,play,schedule}=await import('../led-sound.js');assert.equal(soundOn(),false);assert.equal(play('six'),false);
 const log=[],node=()=>({gain:{value:1},connect:x=>x,start:t=>log.push(t)}),c={currentTime:10,createBufferSource:node,createGain:node},buf=new Map([['a',{}],['b',{}]]);
 assert.equal(schedule(c,{},[{s:'a',at:.5,g:1},{s:'b',at:2,g:1},{s:'missing',at:1,g:1}],0,buf).length,2);assert.deepEqual(log,[10.5,12]);
 log.length=0;schedule(c,{},[{s:'a',at:.5,g:1},{s:'b',at:2,g:1}],1,buf);assert.deepEqual(log,[11],'a sound whose moment has passed is left out');
 for(const f of['app.js','sheets.js','views.js'])assert.doesNotMatch(src(f),/led-sound|led-show/);
});
test('score roll: only the digits that changed get a drum, and the number read out stays right',()=>{
 dom.window.Element.prototype.animate=()=>({});
 const el=document.createElement('b');el.innerHTML='103<i>/</i>4';rollDigits(el,'99/4','103/4',0);
 assert.equal(el.querySelectorAll('.led-d').length,3);assert.equal(el.lastChild.textContent,'4');
 el.innerHTML='27<i>/</i>3';rollDigits(el,'27/2','27/3',0);assert.equal(el.querySelectorAll('.led-d').length,1);
});
test('scoring screen: no celebration on a four, six, wicket or win',()=>{
 const app=src('app.js');assert.match(app,/ run\(el\)\{return addBall\(\{bat:\+el\.dataset\.v\}\)\},/);
 const score=app.slice(app.indexOf('async function addBall'),app.indexOf('function askSO'));assert.doesNotMatch(score,/FX\./);
 assert.doesNotMatch(app.slice(app.indexOf(' async wicket(){'),app.indexOf(' swap(){')),/FX\./);
 const lux=src('lux-pro.js');assert.doesNotMatch(lux.slice(lux.indexOf('function scoreBoard'),lux.indexOf('Viewer: one hidden')),/react\(/);
});
test('a moment leaves by a timer, not by an animation event, and scenes cover the board',()=>{
 assert.match(read('styles/led.css'),/\.led-scene\{[^}]*background:var\(--sb-bg\)/);assert.doesNotMatch(src('led-show.js'),/animationend|requestAnimationFrame/);
});
test('the public snapshot says when the next ball is a free hit, and drops anything that is not true',()=>{
 const db=demoDb(11),m=db.matches.find(x=>x.status==='live');m.rules.freeHit=true;const inn=m.innings.at(-1),add=e=>{const p=project(inn,m.rules);inn.events.push({id:'f'+Math.random(),type:'ball',strikerId:p.striker,nonStrikerId:p.nonStriker,bowlerId:p.bowler||Object.keys(p.bowlers)[0],bat:0,...e})};
 const fh=()=>normalizeRow({id:'x',score_snapshot:JSON.parse(JSON.stringify(buildSnapshot(m,db,project)))}).snap.innings.at(-1).fh;
 assert.equal(fh(),undefined);add({noBall:1});assert.equal(fh(),true);add({wide:1});assert.equal(fh(),true);add({});assert.equal(fh(),undefined);
 assert.equal(normalizeRow({id:'x',score_snapshot:{innings:[{fh:'<b>'}]}}).snap.innings[0].fh,undefined);
});
