import test from 'node:test';import assert from 'node:assert/strict';
import {mergeLeague,track,isDeleted,stable,removeForGood,takeDeletions} from '../league-merge.js';
import {blank,team,match,setPosition,record,updatePlayer} from '../engine.js';
const copy=x=>JSON.parse(JSON.stringify(x));
const mk=()=>{const db=blank();const a=team(db,'A',['p1','p2','p3']),b=team(db,'B',['q1','q2','q3']);const m=match(db,a.id,b.id,5);
 const i=m.innings[0];const roster=t=>db.teams.find(x=>x.id===t).roster;setPosition(i,'striker',roster(i.batting)[0]);setPosition(i,'nonStriker',roster(i.batting)[1]);setPosition(i,'bowler',roster(i.bowling)[0]);
 db.updatedAt='2026-01-01T10:00:00Z';return db};
const ball=(db,r=1)=>record(db.matches[0].innings[0],{bat:r},db.matches[0].rules);
const balls=db=>db.matches[0].innings[0].events.filter(e=>e.type==='ball').length;

test('a match scored offline survives a newer save from another device',()=>{
 const base=mk(),here=copy(base),there=copy(base);
 ball(here);ball(here,4);here.updatedAt='2026-01-01T10:05:00Z';
 team(there,'C',['r1']);there.updatedAt='2026-01-01T11:00:00Z';
 const j=mergeLeague(here,there);
 assert.equal(balls(j.db),2);assert.equal(j.db.teams.length,3);assert.equal(j.changed,true);assert.equal(j.ahead,true);assert.equal(j.conflicts.length,0);
 assert.ok(j.db.updatedAt>there.updatedAt);
});
test('identical copies need neither a change nor a save, whatever the key order',()=>{
 const a=mk(),b=JSON.parse(stable(a));const j=mergeLeague(a,b);assert.equal(j.changed,false);assert.equal(j.ahead,false);
});
test('a deleted match does not come back from the other copy',()=>{
 const base=mk(),here=copy(base),there=copy(base),st={};
 track(here,st);here.matches=[];track(here,st,'2026-01-01T10:06:00Z');here.updatedAt='2026-01-01T10:06:00Z';there.updatedAt='2026-01-02T00:00:00Z';
 assert.ok(isDeleted(here,'matches',base.matches[0].id));
 const j=mergeLeague(here,there);assert.equal(j.db.matches.length,0);assert.equal(j.ahead,true);
});
test('a match opened again after it was removed is kept',()=>{
 const db=mk(),st={};track(db,st);const m=db.matches[0];db.matches=[];track(db,st,'2026-01-01T10:06:00Z');db.matches=[m];track(db,st,'2026-01-01T10:07:00Z');
 const other=copy(db);other.matches=[];assert.equal(mergeLeague(db,other).db.matches.length,1);
});
test('an undo made later wins over the longer, older copy',()=>{
 const base=mk(),st={};ball(base);ball(base);const there=copy(base),here=copy(base);there.matches[0].mt='2026-01-01T10:01:00Z';here.matches[0].mt='2026-01-01T10:01:00Z';
 track(here,st);here.matches[0].innings[0].events.pop();track(here,st,'2026-01-01T10:02:00Z');
 assert.equal(balls(mergeLeague(here,there).db),1);assert.equal(balls(mergeLeague(there,here).db),1);
});
test('different balls on both sides are reported, never silently mixed',()=>{
 const base=mk(),here=copy(base),there=copy(base);ball(here);ball(there,6);ball(there,6);
 const j=mergeLeague(here,there);assert.equal(j.conflicts.length,1);assert.equal(j.conflicts[0].here,j.conflicts[0].there-1);assert.ok(j.conflicts[0].other);
});
test('erasing or restoring a league replaces the other copy whole',()=>{
 const old=mk(),erased={...blank(),epoch:5};assert.equal(mergeLeague(erased,old).db.teams.length,0);assert.equal(mergeLeague(old,erased).db.teams.length,0);
});
test('the same team created on two devices becomes one, and its matches follow',()=>{
 const a=mk(),b=mk();ball(b);const j=mergeLeague(a,b);
 assert.equal(j.db.teams.length,2);assert.equal(j.db.players.length,6);assert.equal(j.db.matches.length,2);
 const ids=new Set(j.db.players.map(p=>p.id));for(const m of j.db.matches)for(const e of m.innings[0].events)if(e.strikerId)assert.ok(ids.has(e.strikerId));
});
test('a match a person deleted stays deleted even when another phone scored in it afterwards',()=>{
 const base=mk(),st={},here=copy(base),there=copy(base),id=base.matches[0].id;
 track(here,st);here.matches=[];removeForGood(here,id,'2026-01-01T10:06:00Z');track(here,st,'2026-01-01T10:06:00Z');
 ball(there);there.matches[0].mt='2026-01-01T11:00:00Z';there.updatedAt='2026-01-01T11:00:00Z';
 for(const j of[mergeLeague(here,there),mergeLeague(there,here)]){assert.equal(j.db.matches.length,0);assert.ok(isDeleted(j.db,'removed',id))}
 const backup={...copy(base),epoch:9};assert.equal(mergeLeague(here,backup).db.matches.length,1,'a restored backup still brings it back');
});
test('a tab left open takes over what another tab deleted, and frees the fixture',()=>{
 const base=mk(),id=base.matches[0].id;base.fixtures=[{id:'f1',matchId:id,status:'live'}];const tab=copy(base),saved=copy(base);
 saved.matches=[];removeForGood(saved,id);assert.equal(takeDeletions(tab,saved),true);
 assert.equal(tab.matches.length,0);assert.deepEqual(tab.fixtures[0],{id:'f1',matchId:null,status:'scheduled'});assert.equal(takeDeletions(tab,saved),false);
 const restored={...copy(base),epoch:9};takeDeletions(restored,saved);assert.equal(restored.matches.length,1,'a league restored from a backup is left alone');
});
test('waiting to be deleted, and keeping the match after all, both travel to the other copy',()=>{
 const db=mk(),st={};track(db,st);const other=copy(db);other.updatedAt='2026-01-03T00:00:00Z';
 db.matches[0].deletePending='x';track(db,st,'2026-01-01T10:06:00Z');
 assert.ok(mergeLeague(db,other).db.matches[0].deletePending,'a later save elsewhere does not cancel the deletion');
 const tab=copy(other);assert.equal(takeDeletions(tab,db),true);assert.ok(tab.matches[0].deletePending);
 delete db.matches[0].deletePending;track(db,st,'2026-01-01T10:07:00Z');assert.equal(takeDeletions(tab,db),true);assert.ok(!tab.matches[0].deletePending);
});
