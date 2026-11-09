import test from 'node:test';
import assert from 'node:assert/strict';
import {eventOf,decideEvent,chaseMeter,boundaries,currentPartnership,EVENT_TEXT} from '../lux-math.js';
import {readFileSync} from 'node:fs';
import {buildSnapshot,normalizeRow} from '../snapshot.js';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
import {playerCard,playerRow,playerMini,cardRow} from '../playercard.js';

test('eventOf: wicket beats runs, boundaries named, no change is null',()=>{
 assert.equal(eventOf({r:10,w:1},{r:14,w:2}),'wicket');
 assert.equal(eventOf({r:10,w:1},{r:16,w:1}),'six');
 assert.equal(eventOf({r:10,w:1},{r:14,w:1}),'four');
 assert.equal(eventOf({r:10,w:1},{r:11,w:1}),'run');
 assert.equal(eventOf({r:10,w:1},{r:10,w:1}),null);
 assert.equal(eventOf(undefined,{r:1,w:0}),null);
 assert.equal(EVENT_TEXT.six,'SIX!');
});
test('chaseMeter: bounded, monotonic in runs needed, handles done/over',()=>{
 const base={target:100,runs:40,balls:60,total:120,wickets:2,maxWickets:10,bp:6};
 const a=chaseMeter(base),b=chaseMeter({...base,runs:20});
 assert.ok(a.pct>b.pct&&a.pct>=3&&a.pct<=97);
 assert.equal(chaseMeter({...base,runs:100}).pct,100);
 assert.equal(chaseMeter({...base,balls:120}).pct,0);
 assert.equal(chaseMeter({...base,target:0}),null);
 assert.ok(chaseMeter({...base,wickets:8}).pct<a.pct);
});
test('boundaries and partnership helpers',()=>{
 assert.deepEqual(boundaries({a:{fours:2,sixes:1},b:{fours:1}}),{fours:3,sixes:1});
 assert.equal(currentPartnership([{ended:true},{runs:9,balls:4,ended:false}]).runs,9);
 assert.equal(currentPartnership([{ended:true}]),null);
});
const db={players:[{id:'p1',name:'Aman <b>'}],teams:[{id:'t1',name:'Rockets',roster:['p1']}]};
test('squad card hides the repeated team line; directory card keeps it; one link target everywhere',()=>{
 const x=cardRow(db,db.players[0],{});
 const sq=playerCard(x,{team:false}),dir=playerCard(x,{});
 assert.ok(!sq.includes('>Rockets<')&&sq.includes('In the squad'));
 assert.ok(dir.includes('Rockets'));
 for(const h of [sq,dir,playerRow(x,{}),playerMini(x,{tag:'Squad'})])assert.ok(h.includes('href="#/player/p1"'));
 assert.ok(!playerMini(x,{}).includes('<b>Aman <b>'),'escaped');
});

test('decideEvent: only ONE fresh delivery can raise a banner (1+3 must never read as FOUR)',()=>{
 assert.equal(decideEvent(10,11,'six'),'six');
 assert.equal(decideEvent(10,11,'wicket'),'wicket');
 assert.equal(decideEvent(10,12,'six'),null,'two balls hidden in one poll');
 assert.equal(decideEvent(10,11,'run'),null);
 assert.equal(decideEvent(undefined,11,'four'),null,'first sight of a match is silent');
 assert.equal(decideEvent(11,11,'four'),null,'repaint with no new ball');
});
test('old snapshots without mw/nb are tolerated: no chase meter guesses, no banners',()=>{
 const n=normalizeRow({id:'x',score_snapshot:{teamA:'A',teamB:'B',overs:6,status:'live',innings:[{batting:'A',bowling:'B',runs:5,wickets:1,balls:6,target:30,live:true}]}});
 assert.equal(n.snap.mw,0);assert.equal(n.snap.innings[0].nb,0);
 const v=read('viewer.js');
 assert.match(v,/!s\.mw\|\|!isLive\(s\)/,'meter needs a known wickets limit');
 assert.match(v,/if\(!i\|\|!i\.nb\)return ''/,'no delivery marker without nb');
});
test('lux-pro is wired last, cached, and gated on a recent tap (no phantom banners from sync)',()=>{
 const html=read('index.html');
 assert.ok(html.indexOf('href="lux-pro.css"')>html.indexOf('href="luxe.css"'));
 assert.match(read('app.js'),/import '\.\/lux-pro\.js'/);
 const j=read('lux-pro.js');
 assert.match(j,/touched\(\)/);assert.match(j,/aria-live/);assert.match(j,/hashchange/);
 const c=read('lux-pro.css');
 assert.ok(!/pxSpin 6s linear infinite/.test(c),'ring must not spin forever');
 assert.match(c,/prefers-reduced-motion:reduce/);
});
test('brand: no stray lowercase "local" product name in the shell',()=>{
 for(const f of ['index.html','app.js','demo.js','views.js','views2.js','ui.js'])assert.ok(!/(>|'|`| )local( Live| Premier| ·|<\/b>|\b needs| home)/.test(read(f).replace(/\/\*[^]*?\*\//g,'')),f);
 assert.match(read('index.html'),/<b>PHCCL<\/b>/);
});
