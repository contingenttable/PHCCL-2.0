/* The light version of the LED moments, the board's own movement, the face-off, and the rule that the scorer's screen stays calm. Events: led-events.test.js. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {readFileSync} from 'node:fs';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
const dom=new JSDOM('<!doctype html><body></body>');
for(const k of['window','document','navigator'])try{Object.defineProperty(globalThis,k,{value:dom.window[k]??dom.window,configurable:true})}catch{}
const {liteHtml,momentHtml,MOMENT_MS}=await import('../led-moments.js');
const {rollDigits}=await import('../led-motion.js');
const {wicketArt}=await import('../led-art.js');
const {faceHtml}=await import('../led-face.js');
const {demoDb}=await import('../demo.js');
const {project}=await import('../engine.js');
const {buildSnapshot,normalizeRow}=await import('../snapshot.js');
const {read}=await import('./_css.js');
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('light moments: who, how and the figures, escaped, starting at the right age',()=>{
 let m=liteHtml({id:'six',word:'Six',name:'Ra<b>vi',note:'',facts:[['12','(5)']],total:['Alpha','20/1']});assert.equal(m.kind,'six');assert.match(m.html,/Ra&lt;b&gt;vi/);assert.match(m.html,/aria-label="Six\. Ra/);assert.match(m.html,/--age:-0ms/);
 m=liteHtml({id:'four',word:'Four',name:'Ravi',facts:[]},{age:900});assert.match(m.html,/--age:-900ms/);assert.match(m.html,new RegExp(`data-left="${MOMENT_MS.four-900}"`));
 assert.match(liteHtml({id:'fifty',count:50,word:'',name:'Ravi',facts:[],pips:['4','6']}).html,/class="p6"/);
 assert.match(liteHtml({id:'tie',word:'Match tied',name:'',note:'Match tied',facts:[]}).html,/aria-label="Full time\. Match tied"/);
 assert.match(liteHtml({id:'victory',word:'',name:'Alpha',note:'Alpha won',facts:[]}).html,/Alpha won/);
 for(const id of['lineup','countdown','face'])assert.equal(liteHtml({id}),null);
});
test('a wicket is drawn the way it fell; extras take a strip and leave the score in sight',()=>{
 const pics=new Set();for(const id of['bowled','caught','lbw','run_out','stumped','hit_wicket']){const m=liteHtml({id,word:id,name:'Ravi',note:'b Zed',facts:[]});assert.match(m.html,new RegExp(`class="led-moment wkt k-${id}"`));pics.add(wicketArt(id))}assert.equal(pics.size,6);
 for(const id of['wide','nb','fh'])assert.match(liteHtml({id,word:'x',name:'+1',facts:[]}).html,/led-moment band/);
 assert.match(liteHtml({id:'fh',word:'Free hit',name:'Ravi',note:'on strike',facts:[]}).html,/Free hit/);
});
test('sound is off until asked for, and the scorer\'s screens never load it',async()=>{
 const {soundOn,play,schedule}=await import('../led-sound.js');assert.equal(soundOn(),false);assert.equal(play('six'),false);
 const log=[],node=()=>({gain:{value:1},connect:x=>x,start:t=>log.push(t)}),c={currentTime:10,createBufferSource:node,createGain:node},buf=new Map([['a',{}],['b',{}]]);
 assert.equal(schedule(c,{},[{s:'a',at:.5,g:1},{s:'b',at:2,g:1},{s:'missing',at:1,g:1}],0,buf).length,2);assert.deepEqual(log,[10.5,12]);
 log.length=0;schedule(c,{},[{s:'a',at:.5,g:1},{s:'b',at:2,g:1}],1,buf);assert.deepEqual(log,[11],'a sound whose moment has passed is left out');
 for(const f of['app.js','sheets.js','views.js'])assert.doesNotMatch(src(f),/led-sound|led-show/);
});
test('which picture a machine gets: 3D only where it can be carried',async()=>{
 const {levelFor,pace}=await import('../led-show.js');
 assert.equal(levelFor({}),'high');assert.equal(levelFor({reduced:true,setting:'high'}),'lite');assert.equal(levelFor({gl:false}),'lite');assert.equal(levelFor({gpu:'SwiftShader'}),'lite');assert.equal(levelFor({mem:2}),'lite');
 assert.equal(levelFor({mem:4}),'medium');assert.equal(levelFor({gpu:'ANGLE (Intel, UHD Graphics 620)'}),'medium');assert.equal(levelFor({gpu:'Mali-G52'}),'low');assert.equal(levelFor({gpu:'Mali-G710'}),'medium');assert.equal(levelFor({setting:'low'}),'low');
 assert.equal(pace(Array.from({length:60},(_,i)=>i*16)),16);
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
test('LED styles: with animations off every moment is a finished still card, and scenes cover the board',()=>{
 const c=['moments','wicket','extras'].map(f=>read(`styles/led-${f}.css`)).join('');for(const k of['six','four','wkt','band'])assert.match(c,new RegExp('\\.led-moment\\.'+k+'\\{[^}]*--field'));
 assert.match(read('styles/led.css'),/\.led-scene\{[^}]*background:var\(--sb-bg\)/);
 assert.match(src('led-show.js'),/later\(cur\.ms,\(\)=>\{el\('\.ls-lite'\)\.innerHTML='';finish\(\)\}\)/,'a light moment leaves by a timer, not by an animation event');
});
test('the public snapshot says when the next ball is a free hit, and drops anything that is not true',()=>{
 const db=demoDb(11),m=db.matches.find(x=>x.status==='live');m.rules.freeHit=true;const inn=m.innings.at(-1),add=e=>{const p=project(inn,m.rules);inn.events.push({id:'f'+Math.random(),type:'ball',strikerId:p.striker,nonStrikerId:p.nonStriker,bowlerId:p.bowler||Object.keys(p.bowlers)[0],bat:0,...e})};
 const fh=()=>normalizeRow({id:'x',score_snapshot:JSON.parse(JSON.stringify(buildSnapshot(m,db,project)))}).snap.innings.at(-1).fh;
 assert.equal(fh(),undefined);add({noBall:1});assert.equal(fh(),true);add({wide:1});assert.equal(fh(),true);add({});assert.equal(fh(),undefined);
 assert.equal(normalizeRow({id:'x',score_snapshot:{innings:[{fh:'<b>'}]}}).snap.innings[0].fh,undefined);
});
test('face-off: both names and their record, escaped; teams that never met say so',()=>{
 const t=(name,wins)=>({name,wins,crest:''});
 const h=faceHtml({a:t('Al<b>pha',2),b:t('Bravo',1),played:3});assert.match(h,/Al&lt;b&gt;pha/);assert.match(h,/<strong>2<\/strong> wins/);assert.match(h,/<strong>1<\/strong> win</);assert.match(h,/Met 3 times/);
 assert.match(faceHtml({a:t('A',0),b:t('B',0)}),/First meeting/);
});
