import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();globalThis.PHCCL_PUBLIC_CLOUD={url:'https://x.supabase.co',key:'k'};
const dom=new JSDOM('<!doctype html><body></body>');
for(const k of['window','document','navigator'])try{Object.defineProperty(globalThis,k,{value:dom.window[k]??dom.window,configurable:true})}catch{}
globalThis.location=new URL('https://site.test/');
const {S}=await import('../state.js');
const VW=await import('../viewer.js');
const {buildScheduleSnapshot,scheduleOf,SCHEDULE_ID,cloudReady}=await import('../cloud.js');

const db=()=>({players:[],teams:[{id:'t1',name:'Alpha',roster:[]},{id:'t2',name:'Bravo',roster:[]}],tournaments:[{id:'u1',name:'Cup'}],
 fixtures:[{id:'fx9',tournamentId:'u1',home:'t1',away:'t2',status:'scheduled',startsAt:'2099-01-01 10:00',venue:'Gandhi Maidan',matchId:null}],matches:[]});
const publish=d=>{const snap=buildScheduleSnapshot(d);S.pub.rows=[];S.pub.err='';S.pub.at=Date.now();S.pub.fTab='info';
 S.pub.schedule=scheduleOf([{id:SCHEDULE_ID,score_snapshot:snap,updated_at:snap.updatedAt}])};

test('cloud mode is really on for these tests',()=>assert.ok(cloudReady()));

test('published schedule rows carry an id, so cloud viewers can open the card',()=>{
 const items=buildScheduleSnapshot(db()).items;
 assert.equal(items[0].id,'fx9');
 const d=db();d.matches=[{id:'m7',teamA:'t1',teamB:'t2',overs:10,innings:[],scheduledAt:'2099-01-01 10:00'}];d.fixtures=[];
 assert.equal(buildScheduleSnapshot(d).items[0].matchId,'m7');
});

test('cloud viewer: upcoming card links and the pre-match page opens',()=>{
 S.db=db();publish(db());
 assert.match(VW.upcoming(),/#\/v\/fixture\/fx9/);
 const h=VW.PAGES.fixture('fx9');assert.match(h,/MATCH NOT STARTED/);assert.match(h,/Alpha/);assert.doesNotMatch(h,/Match not found/);
 assert.match(h,/#\/v\/led\/fx9/);
});

test('old schedule rows without ids still open (stable generated key)',()=>{
 S.db={...db(),fixtures:[]};const snap=buildScheduleSnapshot(db());for(const i of snap.items){delete i.id;delete i.matchId}
 S.pub.rows=[];S.pub.err='';S.pub.schedule=scheduleOf([{id:SCHEDULE_ID,score_snapshot:snap,updated_at:snap.updatedAt}]);
 const m=VW.upcoming().match(/#\/v\/fixture\/([^"]+)"/);assert.ok(m,'card has a link');
 assert.match(VW.PAGES.fixture(decodeURIComponent(m[1])),/Alpha/);
});

test("admin device: a fixture not yet in the published schedule still opens",()=>{
 S.db=db();publish({...db(),fixtures:[]});
 assert.match(VW.PAGES.fixture('fx9'),/MATCH NOT STARTED/);
});

test('LED for a match that is not live yet shows the board and says it has not started',()=>{
 S.db=db();publish(db());
 const h=VW.PAGES.led('fx9');
 assert.match(h,/Match not started yet/);assert.match(h,/Alpha/);assert.match(h,/Bravo/);assert.doesNotMatch(h,/not found/i);assert.match(h,/data-state="soon"/);
 assert.match(VW.PAGES.led('nope'),/Match not found/);
});

test('LED for a published match with no ball yet also says not started',()=>{
 S.db={...db(),fixtures:[]};publish({...db(),fixtures:[]});
 S.pub.rows=[{id:'m1',updated_at:new Date().toISOString(),score_snapshot:{v:1,teamA:'Alpha',teamB:'Bravo',overs:10,bp:6,status:'live',innings:[{batting:'Alpha',bowling:'Bravo',runs:0,wickets:0,balls:0,overs:'0.0',batters:[],bowlers:[],runRate:0}]}}];
 const h=VW.PAGES.led('m1');assert.match(h,/Match not started yet/);
});

test('head to head tab: finished meetings, form and edge line',()=>{
 S.db=db();publish(db());
 const fin=(id,w)=>({id,updated_at:'2026-01-0'+id.slice(1)+'T10:00:00Z',score_snapshot:{v:1,teamA:'Alpha',teamB:'Bravo',overs:10,bp:6,status:'completed',winner:w,result:w+' won by 5 runs',
  innings:[{batting:'Alpha',bowling:'Bravo',runs:80,wickets:3,balls:60,overs:'10.0',runRate:8,batters:[{name:'Ace',runs:40,balls:20,out:null}],bowlers:[]},{batting:'Bravo',bowling:'Alpha',runs:75,wickets:5,balls:60,overs:'10.0',runRate:7.5,batters:[],bowlers:[{name:'Zed',balls:24,runs:20,wickets:3}]}]}});
 S.pub.rows=[fin('m1','Alpha'),fin('m2','Alpha'),fin('m3','Bravo')];S.pub.fTab='h2h';
 const h=VW.PAGES.fixture('fx9');
 assert.match(h,/Alpha lead 2–1 in 3/);assert.match(h,/Recent form/);assert.match(h,/Best in this rivalry/);assert.match(h,/Ace/);assert.match(h,/#\/v\/match\/m1/);
 S.pub.fTab='info';assert.match(VW.PAGES.fixture('fx9'),/Alpha 2 – 1 Bravo/);
});

test('pre-match hero matches the live hero and carries a QR for the match page',()=>{
 S.db=db();publish(db());
 const h=VW.PAGES.fixture('fx9');
 assert.match(h,/class="mhero card"/);assert.match(h,/data-act="qrshow" data-k="fixture" data-v="fx9"/);
 assert.match(h,/Scoreboard/);assert.doesNotMatch(h,/LED/);
 const b=VW.PAGES.led('fx9');assert.match(b,/#\/v\/fixture\/fx9/);assert.match(b,/<svg viewBox/);   // QR drawn on the board
});
test('the QR on the board shows no share button, but a press on it opens the ways to share that scoreboard',async()=>{
 S.db=db();publish(db());
 const d=document.createElement('div');d.innerHTML=VW.PAGES.led('fx9');const b=d.querySelector('.led-qr .led-qrb');
 assert.equal(b.dataset.act,'qrshow');assert.equal(b.dataset.k,'board');assert.equal(b.dataset.v,'fx9');assert.equal(b.dataset.l,'Alpha v Bravo');assert.equal(b.textContent,'','nothing to see');assert.equal(b.getAttribute('aria-label'),'Share this scoreboard');
 const {read}=await import('./_css.js');assert.match(read('styles/led.css'),/\.led-qrb\{[^}]*background:none/);
});
