import test from 'node:test';
import assert from 'node:assert/strict';
import {eventOf,chaseMeter,boundaries,currentPartnership,EVENT_TEXT} from '../lux-math.js';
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
