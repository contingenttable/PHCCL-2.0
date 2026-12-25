import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {readFileSync} from 'node:fs';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
const dom=new JSDOM('<!doctype html><body></body>');
for(const k of['window','document','navigator'])try{Object.defineProperty(globalThis,k,{value:dom.window[k]??dom.window,configurable:true})}catch{}
const {ledMoment,MOMENT_MS}=await import('../led-moments.js');
const {rollDigits}=await import('../led-motion.js');
const {wicketArt}=await import('../led-art.js');
const {faceHtml}=await import('../led-face.js');
const {demoDb}=await import('../demo.js');
const {project}=await import('../engine.js');
const {buildSnapshot,normalizeRow}=await import('../snapshot.js');
const {read}=await import('./_css.js');
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

const E={bat:0,wide:0,noBall:0,bye:0,legBye:0,ot:0,wicket:null};
/* a tiny match: play(ball) changes the score and returns the moment the board shows */
let nth=0;
function game({runs=0,balls=0}={}){
 const id='g'+(++nth);let at=1000;
 const cur={batting:'Alpha',bowling:'Bravo',runs,wickets:0,balls,live:true,striker:'Ravi',nonStriker:'Amit',bowler:'Zed',batters:[{name:'Ravi',runs,balls,fours:0,sixes:0,out:null},{name:'Amit',runs:0,balls:0,fours:0,sixes:0,out:null}],bowlers:[{name:'Zed',balls,runs,wickets:0}],thisOver:[],recent:[],commentary:[]};
 const s={bp:6,winner:'',result:'',innings:[cur]};
 const show=(done=false)=>ledMoment(id,s,cur,done,{at});
 show();
 return{s,cur,show,wait:ms=>{at+=ms;return show()},play:(e,who='Ravi')=>{at+=20000;const b={...E,...e},r=b.bat+b.wide+b.noBall+b.bye+b.legBye,p=cur.batters.find(x=>x.name===who);
  if(cur.balls%6===0&&cur.thisOver.length&&!b.wide)cur.thisOver=[];
  cur.runs+=r;if(!b.wide){cur.balls++;p.balls++}p.runs+=b.bat;if(!b.ot){if(b.bat===4)p.fours++;if(b.bat===6)p.sixes++}
  const ev={};if(b.wicket){p.out=b.wicket;cur.wickets++;cur.bowlers[0].wickets++;ev.k=b.wicket;ev.bw='Zed';if(b.f)ev.f=b.f}
  cur.thisOver.push(b);cur.commentary.push({ev});return show()}};
}
test('four and six: who hit it and their score, even when the batters have changed ends',()=>{
 const g=game({runs:10,balls:4});
 let m=g.play({bat:4});assert.equal(m.kind,'four');assert.match(m.html,/<strong>Ravi<\/strong>/);assert.match(m.html,/14/);
 m=(g.cur.striker='Amit',g.cur.nonStriker='Ravi',g.play({bat:6}));assert.equal(m.kind,'six');assert.match(m.html,/<strong>Ravi<\/strong>/);
 assert.match(m.html,/aria-label="Six\. Ravi"/);
});
test('runs that add up to four or six without a boundary are not celebrated',()=>{
 const g=game();assert.equal(g.play({bye:4}).kind,'');assert.equal(g.play({bat:6,ot:2}).kind,'');assert.equal(g.play({wide:5}).kind,'wide');assert.equal(g.play({bat:3}).kind,'');
});
test('wicket names the batter who is out, how, and the bowler',()=>{
 const g=game({runs:8,balls:3}),m=g.play({wicket:'bowled'});
 assert.equal(m.kind,'wkt');assert.match(m.html,/<strong>Ravi<\/strong><small>b Zed<\/small>/);assert.match(m.html,/aria-label="Bowled\. Ravi/);
 const r=game({runs:8,balls:3}),n=r.play({wicket:'run_out'});assert.match(n.html,/aria-label="Run out\. Ravi/);
 const d=game();assert.match(d.play({wicket:'lbw'}).html,/Golden duck/);
});
test('hat-trick only for three wickets in three balls',()=>{
 const names=['Ravi','Amit','Sunil'];
 const run=gap=>{const g=game({runs:1,balls:0});g.cur.batters.push({name:'Sunil',runs:3,balls:5,fours:0,sixes:0,out:null},{name:'Dev',runs:0,balls:0,fours:0,sixes:0,out:null});
  let m;names.forEach((n,i)=>{if(gap&&i===2)g.play({bat:0},'Dev');m=g.play({wicket:'bowled'},n)});return m.html};
 assert.match(run(false),/aria-label="Hat-trick\. Zed/);assert.doesNotMatch(run(true),/Hat-trick/);
});
test('fifty and hundred come before the boundary that brought them up; a maiden is six dots',()=>{
 let m=game({runs:46,balls:20}).play({bat:6});assert.equal(m.kind,'mile');assert.match(m.html,/aria-label="50\. Ravi/);assert.match(m.html,/class="p6"/);
 m=game({runs:98,balls:50}).play({bat:4});assert.match(m.html,/aria-label="100\. Ravi/);
 const g=game({balls:0});for(let i=0;i<5;i++)assert.equal(g.play({}).kind,'');m=g.play({});assert.match(m.html,/aria-label="Maiden\. Zed/);
});
test('a moment is carried on by a redraw, ends on time, and never plays twice',()=>{
 const g=game(),m=g.play({bat:6});assert.equal(m.left,MOMENT_MS.six);assert.match(m.html,/--age:-0ms/);
 const again=g.wait(900);assert.match(again.html,/--age:-900ms/);assert.equal(again.left,MOMENT_MS.six-900);
 assert.equal(g.wait(MOMENT_MS.six).html,'');
 const p=g.cur.batters[0];Object.assign(g.cur,{runs:0,balls:0});Object.assign(p,{runs:0,balls:0});g.cur.thisOver=[];assert.equal(g.show().html,'');   // undo
 g.cur.runs=6;g.cur.balls=1;Object.assign(p,{runs:6,balls:1});g.cur.thisOver=[{...E,bat:6}];assert.equal(g.show().html,'','the same ball put back is not celebrated again');
});
test('opening the board on a match in progress or already won plays nothing',()=>{
 const g=game({runs:40});assert.equal(g.show().html,'');
 const s={...g.s,winner:'Alpha',result:'Alpha won'};assert.equal(ledMoment('fresh',s,g.cur,true).html,'');
});
test('victory shows the winner; a tie says full time',()=>{
 const g=game();Object.assign(g.s,{winner:'Al<b>pha',result:'Al<b>pha won by 5 runs'});const m=g.show(true);assert.equal(m.kind,'win');assert.match(m.html,/Al&lt;b&gt;pha won by 5 runs/);assert.doesNotMatch(m.html,/<b>pha/);
 const t=game();t.s.result='Match tied';assert.match(t.show(true).html,/aria-label="Full time\. Match tied"/);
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
 assert.match(read('styles/led.css'),/\.led-scene\{[^}]*background:#0B1120/);
 assert.match(src('led-motion.js'),/timer=setTimeout\(\(\)=>m\.remove\(\),left\)/);
});
test('correcting an earlier ball changes the score without a celebration',()=>{
 const g=game({runs:20,balls:9}),p=g.cur.batters[0];g.cur.nb=9;g.show();
 g.cur.thisOver=[{...E,bat:4}];g.cur.runs+=4;p.runs+=4;p.fours=1;assert.equal(g.show().html,'');            // a dot became a four
 g.cur.runs-=1;p.runs-=1;p.out='bowled';g.cur.wickets=1;assert.equal(g.show().html,'');                       // a single became a wicket
 p.out=null;g.cur.wickets=0;g.show();g.cur.nb=10;assert.equal(g.play({bat:6}).kind,'six');
});

test('a wicket is drawn the way it fell, and credits the fielder',()=>{
 const pics=new Set();
 for(const [k,note] of [['bowled','b Zed'],['caught','c Dev b Zed'],['lbw','b Zed'],['run_out','by Dev'],['stumped','st Dev b Zed'],['hit_wicket','b Zed']]){
  const m=game({runs:8,balls:3}).play({wicket:k,f:['caught','run_out','stumped'].includes(k)?'Dev':''});
  assert.match(m.html,new RegExp(`class="led-moment wkt k-${k}"`));assert.match(m.html,new RegExp(`<small>${note}</small>`));pics.add(wicketArt(k))}
 assert.equal(pics.size,6);
 assert.match(game({runs:8,balls:3}).play({wicket:'caught',f:'Zed'}).html,/<small>c &amp; b Zed<\/small>/);
 const o=game({runs:8,balls:3}).play({wicket:'obstructing'}).html;assert.match(o,/k-other/);assert.match(o,/aria-label="Wicket\. Ravi\. Obstructing the field"/);
});
test('wide, no ball and free hit take a strip and leave the score in sight',()=>{
 let g=game({runs:8,balls:3}),m=g.play({wide:1});assert.equal(m.kind,'wide');assert.match(m.html,/led-moment band/);assert.match(m.html,/\+1/);
 m=game({runs:8,balls:3}).play({noBall:1});assert.equal(m.kind,'nb');assert.doesNotMatch(m.html,/Free hit/i);
 g=game({runs:8,balls:3});g.cur.fh=true;m=g.play({noBall:1,bat:1});assert.equal(m.kind,'fh');assert.match(m.html,/aria-label="No ball\. \+2\. 1 run off the bat\. Free hit"/);
 g=game({runs:8,balls:3});g.cur.fh=true;m=g.play({noBall:1,bat:6});assert.equal(m.kind,'six');assert.match(m.html,/Off a no ball\. Free hit next/);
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
test('sound: every moment has one, it is off until asked for, and only the LED board plays it',async()=>{
 const {cue,soundOn,play}=await import('../led-sound.js');assert.equal(soundOn(),false);assert.equal(play('six'),false);
 const log=[],param=()=>({value:0,setValueAtTime(v,t){assert.ok(Number.isFinite(v)&&Number.isFinite(t))},exponentialRampToValueAtTime(v,t){assert.ok(v>0&&Number.isFinite(t))},linearRampToValueAtTime(){}});
 const node=()=>({gain:param(),frequency:param(),detune:param(),Q:param(),connect(x){return x},start(t){log.push(t)},stop(){}});
 const ctx={sampleRate:8000,createBuffer:(c,n)=>({sampleRate:8000,getChannelData:()=>new Float32Array(n)}),createGain:node,createConvolver:node,createOscillator:node,createBufferSource:node,createBiquadFilter:node};
 for(const k of['six','four','mile','win','wide','nb','fh','face','on','bowled','caught','lbw','run_out','stumped','hit_wicket','other']){log.length=0;assert.equal(cue(ctx,node(),k,1),true,k);assert.ok(log.length>2&&Math.min(...log)>=.99,k)}
 assert.equal(cue(ctx,node(),'nope',1),false);
 for(const f of['app.js','sheets.js','views.js'])assert.doesNotMatch(src(f),/led-sound/);
});
