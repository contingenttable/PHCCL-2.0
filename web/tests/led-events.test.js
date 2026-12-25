/* What the LED board celebrates, and when: led-events.js (what happened), led-queue.js (what plays next), manifest.js (the list), led-settings.js (loudness). */
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync,statSync} from 'node:fs';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
const {ledEvents,forgetLed,putFeed,takeFeed}=await import('../led-events.js');
const {LedQueue}=await import('../led-queue.js');
const {EVENTS,GROUPS,SOUNDS,cuesOf,HIT}=await import('../led3d/manifest.js');
const {Sim,SCRIPT,SAMPLE}=await import('../led-sim.js');
const {led,setLed,volumeOf,clean}=await import('../led-settings.js');
const {liteHtml,MOMENT_MS}=await import('../led-moments.js');
const {normalizeRow,buildSnapshot}=await import('../snapshot.js');
const {demoDb}=await import('../demo.js');
const {project,createMatch}=await import('../engine.js');
const at=f=>new URL('../'+f,import.meta.url);

let n=0;
/* a match on the board. go(...balls): play each and return the ids the board shows for it */
function board(){
 const id='t'+(++n),sim=new Sim(),look=()=>{const r=ledEvents(id,sim.snap());return Object.assign(r.events.map(e=>e.id),{full:r.events,cancel:r.cancel})};
 sim.ball({b:1});look();
 return{id,sim,look,go:(...b)=>{for(const x of b)sim.ball(x);return look()},reload:()=>{forgetLed(id);return look()}};
}
const ids=x=>[...x];

test('each kind of delivery gives its own event, named after the ball',()=>{
 const b=board();
 assert.deepEqual(ids(b.go({b:4})),['four']);assert.deepEqual(ids(b.go({b:6})),['six']);assert.deepEqual(ids(b.go({b:3})),[]);assert.deepEqual(ids(b.go({})),[]);
 assert.deepEqual(ids(b.go({wd:1})),['wide']);const nb=b.go({nb:1,b:2});assert.deepEqual(ids(nb),['nb','fh']);assert.equal(nb.full[0].name,'+3');assert.equal(nb.full[0].key,'0:7:nb');
 assert.deepEqual(ids(b.go({b:4,ot:2})),[],'four with overthrows is not a boundary');assert.deepEqual(ids(b.go({by:4})),[],'four byes are not a boundary');
});
test('a wicket is shown the way it fell, and only bowled, run out, stumped and hit wicket break the stumps',()=>{
 for(const k of ['bowled','caught','lbw','run_out','stumped','hit_wicket']){const b=board(),e=b.go({k}).full[0];assert.equal(e.id,k);assert.ok(e.name);const s=cuesOf(k).map(c=>c.s);
  assert.equal(s.includes('stumps')||s.includes('bails'),!['caught','lbw'].includes(k),k)}
 assert.equal(board().go({k:'obstructing'}).full[0].id,'other');
 const b=board();const c=b.go({k:'caught'}).full[0];assert.match(c.note,/^c .+ b .+/);
});
test('golden duck, and a hat-trick in place of it',()=>{
 const b=board();b.go({b:2});assert.deepEqual(ids(b.go({k:'bowled'})),['bowled']);
 assert.deepEqual(ids(b.go({k:'lbw'})),['lbw','duck']);assert.deepEqual(ids(b.go({k:'caught'})),['caught','hattrick']);
 const c=board();c.go({b:1});c.go({k:'bowled'},{k:'run_out'});assert.ok(!ids(c.go({k:'bowled'})).includes('hattrick'),'a run out is not the bowler\'s');
});
test('sixes in a row become MAXIMUM; every one is its own event',()=>{
 const b=board(),one=b.go({b:6}).full[0],two=b.go({b:6}).full[0],three=b.go({b:6}).full[0];
 assert.equal(one.word,'Six');assert.equal(two.word,'Maximum');assert.equal(three.note,'3 in a row');assert.equal(new Set([one,two,three].map(e=>e.key)).size,3);
});
test('fifty and hundred come after the boundary that brought them up; partnership too',()=>{
 const b=board();b.sim.near(48);b.look();const f=ids(b.go({b:6}));assert.deepEqual(f.slice(0,2),['six','fifty']);assert.ok(f.includes('partnership'));
 b.sim.near(98);b.look();assert.ok(ids(b.go({b:4})).includes('hundred'));
});
test('a maiden is six legal balls with nothing off the bat',()=>{
 const b=board();b.go({},{},{});b.go({},{});let got=[];for(let i=0;i<6;i++)got.push(...b.go({}));assert.deepEqual(got,['maiden']);
 got=[];got.push(...b.go({wd:1}));for(let i=0;i<6;i++)got.push(...b.go({}));assert.ok(!got.includes('maiden'));
});
test('the same data twice, a refresh and a reconnect replay nothing',()=>{
 const b=board();assert.equal(b.go({b:6}).length,1);assert.equal(b.look().length,0);assert.equal(b.look().length,0);assert.equal(b.reload().length,0);assert.deepEqual(ids(b.go({b:4})),['four']);
});
test('late data: up to three balls are caught up in order, a longer gap is taken over silently',()=>{
 const b=board();assert.deepEqual(ids(b.go({b:6},{k:'caught'},{b:4})),['six','caught','four']);
 assert.deepEqual(ids(b.go({b:6},{b:6},{b:6},{b:6})),[]);assert.deepEqual(ids(b.go({b:6})),['six']);
});
test('undo cancels the moment; the same ball put back is not celebrated again, a corrected one is',()=>{
 const b=board();b.go({b:6});b.sim.undo();const u=b.look();assert.equal(u.length,0);assert.deepEqual(u.cancel,['0:2:six']);
 assert.equal(b.go({b:6}).length,0);b.sim.undo();b.look();assert.deepEqual(ids(b.go({b:4})),['four']);
});
test('correcting an earlier ball without a new delivery plays nothing',()=>{
 const b=board();b.go({b:4});b.go({});b.sim.s.inns[0].log[1].ev={b:6};b.sim.s.inns[0].runs+=2;const r=b.look();assert.equal(r.length,0);assert.deepEqual(r.cancel,['0:2:four']);
});
test('last over, innings break, chase, super over, tie, victory, final and player of the match, each once',()=>{
 const b=board();b.go({b:6});b.sim.lateOver();b.look();assert.deepEqual(ids(b.go({b:1})),['lastover']);
 b.sim.close();const br=b.look();assert.deepEqual(ids(br),['innings']);assert.equal(br.full[0].count,b.sim.s.inns[0].runs+1);
 assert.deepEqual(ids(b.go({b:4})),['four'],'first ball of the chase');b.sim.superOver();assert.deepEqual(ids(b.look()),['superover']);b.sim.superOver();assert.deepEqual(ids(b.look()),['superover'],'a second super over');
 b.sim.win();assert.deepEqual(ids(b.look()),['victory','potm']);assert.equal(b.look().length,0);
 b.sim.undo();assert.deepEqual(b.look().cancel,['result','potm']);b.sim.win();assert.equal(b.look().length,0,'the result is not played a second time');
 const f=board();f.sim.win(true);assert.deepEqual(ids(f.look()),['champion','potm']);const t=board();t.sim.tied();assert.deepEqual(ids(t.look()),['tie']);
});
test('toss and playing XI before the first ball',()=>{
 const sim=new Sim(),look=()=>ledEvents('pre',sim.snap()).events.map(e=>e.id);look();sim.toss();assert.deepEqual(look(),['toss']);sim.xi();assert.deepEqual(look(),['lineup','lineup']);sim.ball({b:6});assert.deepEqual(look(),['six']);
});
test('it reads the snapshot that a real scorer publishes, and never changes it',()=>{
 const db=demoDb(),m=db.matches.find(x=>x.innings?.[0]?.events?.length>12&&x.status!=='completed')||db.matches.find(x=>x.innings?.[0]?.events?.length>12),inn=m.innings.at(-1);
 const snap=()=>normalizeRow({id:'real',score_snapshot:JSON.parse(JSON.stringify(buildSnapshot(m,db,project)))}).snap;
 const s0=snap(),before=JSON.stringify(s0);ledEvents('real',s0);assert.equal(JSON.stringify(s0),before);
 const last=inn.events.findLast(e=>e.type==='ball');inn.events.push({...last,id:'zz',bat:6,wide:0,noBall:0,bye:0,legBye:0,overthrow:0,wicket:null,completed:0});
 const r=ledEvents('real',snap()).events;assert.ok(r.some(e=>e.id==='six'),r.map(e=>e.id).join());assert.equal(r.filter(e=>e.id==='six').length,1);
});
test('the snapshot says when a match is the final, and only then',()=>{
 const db=demoDb(),m=db.matches[0];assert.equal(JSON.stringify(buildSnapshot({...m,stage:'group'},db,project)).includes('"fin"'),false);
 assert.equal(buildSnapshot({...m,stage:'final'},db,project).fin,true);assert.equal(normalizeRow({id:'x',score_snapshot:{fin:'yes'}}).snap.fin,undefined);
});
test('the feed keeps moments of two quick redraws together and hands them over once',()=>{
 putFeed({id:'a',events:[{key:'1'}],cancel:[]});putFeed({id:'a',events:[{key:'2'}],cancel:['1']});const f=takeFeed();assert.deepEqual(f.events.map(e=>e.key),['1','2']);assert.deepEqual(f.cancel,['1']);assert.equal(takeFeed(),null);
});

const ev=(id,key=id)=>({id,key});
test('queue: in order, no doubles, small moments give way when play runs ahead',()=>{
 const q=new LedQueue();q.push([ev('six'),ev('six'),ev('fifty')],0);assert.equal(q.size,2);assert.equal(q.next(0).id,'six');assert.equal(q.next(0).id,'fifty');assert.equal(q.next(0),null);
 q.push([ev('wide'),ev('bowled'),ev('hattrick'),ev('nb'),ev('fifty')],0);assert.deepEqual(q.list.map(e=>e.id),['bowled','hattrick','fifty']);
 q.push([ev('four','x')],0);assert.equal(q.next(30000).id,'bowled','a wicket may wait');assert.ok(!q.list.some(e=>e.id==='four'),'a four from half a minute ago is dropped');
});
test('queue: cancel, clear, and only something much bigger cuts in, never before the payoff',()=>{
 const q=new LedQueue();q.push([ev('four','a')],0);q.next(0);q.push([ev('six','b'),ev('victory','c')],100);assert.equal(q.cut(500),false);assert.equal(q.cut(HIT.four+1300),true);
 assert.equal(q.cancel(['b']),false);assert.deepEqual(q.list.map(e=>e.key),['c']);assert.equal(q.cancel(['a']),true);q.clear();assert.equal(q.size,0);
});
test('manifest: every event has a picture, a still, an example, a light version or a reason, and cues inside its length',()=>{
 const scenes=readFileSync(at('led3d/scenes.js'),'utf8');
 for(const e of Object.values(EVENTS)){assert.ok(GROUPS[e.group],e.id);if(e.id!=='face')assert.ok(new RegExp(`\\b${e.id}\\b`).test(scenes),e.id+' has a scene');assert.ok(statSync(at(`led3d/stills/${e.id}.webp`)).size>1500,e.id+' still');assert.ok(SAMPLE[e.id],e.id+' example');assert.ok(e.cap<e.ms);
  assert.ok(e.cues.length>0);for(const c of cuesOf(e.id)){assert.ok(SOUNDS[c.s],c.s);assert.ok(c.at*1000<e.ms,`${e.id} ${c.s}`);assert.ok(c.g>0&&c.g<=1)}
  const l=liteHtml(SAMPLE[e.id]);if(l)assert.ok(MOMENT_MS[l.kind]);else assert.ok(['face','lineup','countdown'].includes(e.id))}
});
test('sound files: every name has a file and no file is unused; cues follow the hit in both pictures',()=>{
 const src=readFileSync(at('led-sound.js'),'utf8');for(const k of Object.keys(SOUNDS)){assert.ok(existsSync(at(`led3d/audio/${k}.mp3`)),k);assert.ok(src.includes(`${k}:new URL('./led3d/audio/${k}.mp3'`),k)}
 assert.deepEqual(readdirSync(at('led3d/audio')).map(f=>f.replace('.mp3','')).sort(),Object.keys(SOUNDS).sort());
 const t=(id,s,lite)=>cuesOf(id,lite).find(c=>c.s===s).at;assert.equal(t('bowled','stumps'),1.45);assert.equal(t('bowled','stumps',true),1.35);
});
test('settings: safe values only, loudness multiplies, mute and off are silent',()=>{
 assert.equal(clean({quality:'x',master:9}).quality,'auto');assert.equal(clean({master:9}).master,1);assert.equal(clean(null).sound,false);
 setLed({sound:true,mute:false,master:1,group:{},event:{}});assert.equal(volumeOf('six'),1);setLed({group:{boundary:.5}});assert.equal(volumeOf('six'),.25);assert.equal(volumeOf('bowled'),1);setLed({event:{six:0}});assert.equal(volumeOf('six'),0);
 setLed({mute:true});assert.equal(volumeOf('bowled'),0);setLed({mute:false,sound:false});assert.equal(volumeOf('bowled'),0);assert.equal(led().master,1);
});
test('the test match meets every event and touches no storage or network',()=>{
 const src=readFileSync(at('led-sim.js'),'utf8');assert.doesNotMatch(src,/^import/m);assert.doesNotMatch(src,/fetch|localStorage|indexedDB/);
 const sim=new Sim(),seen=new Set();ledEvents('script',sim.snap());for(const f of SCRIPT){f(sim);for(const e of ledEvents('script',sim.snap()).events)seen.add(e.id)}
 for(const e of Object.keys(EVENTS))if(!['other','superover','tie','victory','countdown','face'].includes(e))assert.ok(seen.has(e),e);
});
