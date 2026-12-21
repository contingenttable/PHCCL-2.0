import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();globalThis.PHCCL_PUBLIC_CLOUD={};
const dom=new JSDOM('<!doctype html><body></body>');
for(const k of['window','document','navigator'])try{Object.defineProperty(globalThis,k,{value:dom.window[k]??dom.window,configurable:true})}catch{}
const H=await import('../hindi-commentary.js');
const {HOOKS,setLang}=await import('../lang.js');
const {S}=await import('../state.js');
const {blank,team,match,record,setPosition,project}=await import('../engine.js');
const {buildSnapshot,normalizeRow,cleanEv,evOf}=await import('../snapshot.js');
const VW=await import('../viewer.js');

test('numbers: 0-10 are Hindi words (6 is छह, not छक्का), bigger stay digits',()=>{
  assert.equal(H.toHindi(0),'शून्य');assert.equal(H.toHindi(6),'छह');assert.equal(H.toHindi(10),'दस');
  assert.equal(H.toHindi(11),'11');assert.equal(H.toHindi(-1),'-1');
});

test('ball lines: boundaries, dots, singles, extras',()=>{
  assert.match(H.ballCommentary({bat:6},{striker:'राहुल'}),/^छक्का!.*राहुल/);
  assert.match(H.ballCommentary({bat:4},{striker:'राहुल'}),/^चौका!.*राहुल/);
  assert.equal(H.ballCommentary({}),'डॉट बॉल');
  assert.equal(H.ballCommentary({bat:1}),'एक रन');
  assert.equal(H.ballCommentary({bat:3}),'तीन रन');
  assert.equal(H.ballCommentary({bat:5}),'पाँच रन');
  assert.equal(H.ballCommentary({bye:2}),'दो रन (बाई)');
  assert.equal(H.ballCommentary({legBye:1}),'एक रन (लेग बाई)');
  assert.equal(H.ballCommentary({bat:4,overthrow:4}),'चार रन (ओवरथ्रो)','an overthrow boundary is runs, not a shot');
});

test('a wide or no-ball with no runs is NOT also called a dot ball (old bug)',()=>{
  assert.equal(H.ballCommentary({wide:1}),'वाइड बॉल!');
  assert.equal(H.ballCommentary({wide:3}),'वाइड बॉल! तीन रन!');
  assert.equal(H.ballCommentary({noBall:1}),'नो बॉल!');
  assert.equal(H.ballCommentary({noBall:1,bat:2}),'नो बॉल! दो रन','runs are spoken once');
  assert.match(H.ballCommentary({noBall:1,bat:6},{striker:'X'}),/^नो बॉल! छक्का!/);
});

test('every wicket kind the engine can produce has a Hindi line naming the batter',()=>{
  for(const kind of['bowled','caught','lbw','stumped','run_out','hit_wicket','retired_out','obstructing','handled_ball','hit_twice','timed_out']){
    const t=H.ballCommentary({wicket:{kind}},{out:'अमित',bowler:'विकास',fielder:'सुमित'});
    assert.ok(t.includes('अमित'),kind+' must name the batter: '+t);
    assert.ok(!/[A-Za-z]/.test(t),kind+' must be fully Hindi: '+t);
  }
  assert.match(H.ballCommentary({wicket:{kind:'caught'}},{out:'अमित',bowler:'विकास',fielder:'सुमित'}),/सुमित/);
  assert.match(H.ballCommentary({wicket:{kind:'bowled'}},{out:'अमित',bowler:'विकास'}),/विकास/);
  assert.match(H.ballCommentary({wicket:{kind:'something_new'}},{out:'अमित'}),/अमित आउट!/,'unknown kind still gives a sane line');
  assert.match(H.ballCommentary({wicket:{kind:'stumped'},wide:1},{out:'अमित'}),/^वाइड बॉल! स्टंप!/);
});

test('result / chase / over / innings helpers',()=>{
  assert.equal(H.matchResult('Blue won by 5 wickets'),'Blue ने पाँच विकेट से जीत हासिल की! 🏆');
  assert.equal(H.matchResult('Red won by 12 runs'),'Red ने 12 रन से जीत हासिल की! 🏆');
  assert.equal(H.matchResult('Red won by 1 run','लाल टीम'),'लाल टीम ने एक रन से जीत हासिल की! 🏆');
  assert.match(H.matchResult('Match tied'),/टाई/);
  assert.equal(H.matchResult('No result'),'No result');
  assert.match(H.chaseCommentary(12,6,5),/12 रन चाहिए छह गेंदों में \(आवश्यक रन रेट: 12\.0\)/);
  assert.match(H.chaseCommentary(8,6,2),/दो विकेट बाकी/);
  assert.match(H.chaseCommentary(0,6,5),/जीत/);
  assert.match(H.chaseCommentary(3,0,5),/हार/);
  assert.equal(H.overSummary(3,9,1),'तीन ओवर पूरा: नौ रन, एक विकेट');
  assert.equal(H.inningsSummary('Blue',45,10,'3.2'),'Blue: 45/10 (ऑल आउट) (3.2 ओवर)');
  assert.equal(H.inningsSummary('Blue',45,2,'3.2',2),'Blue: 45/2 (ऑल आउट) (3.2 ओवर)','all out uses the match wicket limit, not a fixed 10');
});

test('phrase picker is deterministic (same input, same phrase) and never throws',()=>{
  assert.equal(H.phraseFor('excitement',2),H.phraseFor('excitement',2));
  assert.equal(H.phraseFor('excitement',0),H.PHRASES.excitement[0]);
  assert.equal(H.phraseFor('excitement',6),H.PHRASES.excitement[0],'wraps around');
  assert.equal(H.phraseFor('nope',1),'');assert.equal(H.phraseFor('excitement',NaN),H.PHRASES.excitement[0]);
});

test('snapLineHi: translates auto lines, leaves scorer-typed comments and old snapshots alone',()=>{
  assert.match(H.snapLineHi({ball:'0.1',text:'4 runs',ev:{b:4,s:'राहुल'}}),/^चौका!.*राहुल/);
  assert.equal(H.snapLineHi({ball:'0.1',text:'What a shot!',ev:{b:4,cu:1}}),'','custom comment kept as typed');
  assert.equal(H.snapLineHi({ball:'0.1',text:'4 runs'}),'','snapshot published before this feature has no ev -> keep English');
  assert.equal(H.snapLineHi(null),'');
});

test('snapshot: ev is compact, names resolved, scorer comments flagged, and survives normalizeRow',()=>{
  const db=blank();
  const A=team(db,'Alpha',['Asha','Binod','Chetan']),B=team(db,'Bravo',['Deepak','Esha','Farhan']);
  const m=match(db,A.id,B.id,2,{maxWickets:3});
  const inn=m.innings[0];
  setPosition(inn,'striker',A.roster[0],m);setPosition(inn,'nonStriker',A.roster[1],m);setPosition(inn,'bowler',B.roster[0],m);
  record(inn,{bat:6},m.rules);
  record(inn,{bat:1,comment:'Cheeky single'},m.rules);
  record(inn,{wide:1},m.rules);
  record(inn,{bat:0,wicket:{kind:'caught',playerId:inn.striker||A.roster[1],fielderId:B.roster[1]}},m.rules);
  const snap=buildSnapshot(m,db,project),c=snap.innings[0].commentary;
  assert.equal(c.length,4);
  assert.equal(c[0].ev.b,6);assert.equal(c[0].ev.s,'Asha');assert.ok(!('bw' in c[0].ev),'bowler only on wickets');
  assert.equal(c[1].ev.cu,1);assert.equal(c[1].text,'Cheeky single');
  assert.deepEqual(c[2].ev,{wd:1});
  assert.equal(c[3].ev.k,'caught');assert.equal(c[3].ev.f,'Esha');assert.equal(c[3].ev.bw,'Deepak');assert.ok(c[3].ev.p);
  assert.ok(JSON.stringify(snap).length<20000,'a 4-ball innings stays tiny');
  const back=normalizeRow({id:'x',score_snapshot:JSON.parse(JSON.stringify(snap))}).snap.innings[0].commentary;
  assert.deepEqual(back.map(x=>x.ev),c.map(x=>x.ev),'ev survives the publish -> read round trip');
});

test('cleanEv rejects junk from the open database',()=>{
  assert.equal(cleanEv(null),undefined);assert.equal(cleanEv('x'),undefined);
  assert.deepEqual(cleanEv({b:'4',wd:-2,nb:'x',k:'Caught<script>',s:'<img onerror=1>',zzz:'drop',cu:1,ot:9999}),{b:4,ot:99,k:'aughtscript',s:'<img onerror=1>',cu:1},'numbers clamped, kind limited to [a-z_], unknown keys dropped');
  assert.ok(evOf({},()=>'')===undefined);
});

test('viewer Commentary tab: Hindi on -> auto lines in Hindi, typed comment untouched; English -> unchanged',()=>{
  const db=blank();
  const A=team(db,'Alpha',['Asha','Binod','Chetan']),B=team(db,'Bravo',['Deepak','Esha','Farhan']);
  const m=match(db,A.id,B.id,2,{maxWickets:3});const inn=m.innings[0];
  setPosition(inn,'striker',A.roster[0],m);setPosition(inn,'nonStriker',A.roster[1],m);setPosition(inn,'bowler',B.roster[0],m);
  record(inn,{bat:4},m.rules);record(inn,{bat:2,comment:'Cheeky single'},m.rules);
  S.db=db;S.pub.err='';S.pub.at=Date.now();S.pub.mtab='commentary';   /* no cloud configured -> the viewer builds snapshots from S.db, same code path as a published row */
  const html=()=>VW.match(m.id);
  HOOKS.commentary=H.snapLineHi;
  setLang('en');assert.ok(html().includes('<p>4 runs</p>'));assert.ok(!html().includes('चौका'));
  setLang('hi');const hi=html();
  assert.match(hi,/<p>चौका! 🏏 Asha ने सुंदर शॉट खेला!<\/p>/);
  assert.ok(hi.includes('<p>Cheeky single</p>'),'scorer-typed comment is shown exactly as typed');
  HOOKS.commentary=null;assert.ok(html().includes('<p>4 runs</p>'),'without the Hindi module loaded the viewer safely falls back to English');
  setLang('en');
});

test('worst-case snapshot stays far below the 300 KB database limit (migration 001: snapshot_size_limit)',()=>{
 const db=blank();const long=n=>'Ä'.repeat(n);   // multi-byte letters: octet_length counts bytes, not characters
 const A=team(db,'Alpha',Array.from({length:11},(_,i)=>long(40)+i)),B=team(db,'Bravo',Array.from({length:11},(_,i)=>long(40)+i));
 const m=match(db,A.id,B.id,20,{maxWickets:10});
 for(const inn of m.innings.slice(0,2)){
  setPosition(inn,'striker',inn.batting===A.id?A.roster[0]:B.roster[0],m);setPosition(inn,'nonStriker',inn.batting===A.id?A.roster[1]:B.roster[1],m);setPosition(inn,'bowler',inn.bowling===A.id?A.roster[10]:B.roster[10],m);
  for(let i=0;i<40;i++)try{record(inn,{bat:i%2?6:4,comment:i%3?undefined:long(190)},m.rules)}catch{}
 }
 const snap=buildSnapshot(m,db,project),bytes=Buffer.byteLength(JSON.stringify(snap));
 const without=Buffer.byteLength(JSON.stringify(snap,(k,v)=>k==='ev'?undefined:v));
 assert.ok(bytes<300000/4,`snapshot is ${bytes} bytes`);
 assert.ok(bytes-without<20000,`the ev field adds ${bytes-without} bytes`);
});
