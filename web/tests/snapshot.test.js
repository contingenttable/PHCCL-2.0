import test from 'node:test';import assert from 'node:assert/strict';
import {demoDb} from '../demo.js';import {project} from '../engine.js';
import {buildSnapshot,normalizeRow,aggregate,ballFace,isLive,isDone} from '../snapshot.js';

const db=demoDb(),snapOf=m=>buildSnapshot(m,db,project);
const rows=()=>db.matches.map(m=>normalizeRow({id:m.id,updated_at:'2026-10-30T00:00:00Z',score_snapshot:snapOf(m)}));

test('snapshot reconciles with the engine and exposes no internal ids',()=>{
 for(const m of db.matches){const s=snapOf(m);m.innings.forEach((inn,i)=>{const p=project(inn,m.rules);if(s.innings[i]){assert.equal(s.innings[i].runs,p.runs);assert.equal(s.innings[i].wickets,p.wickets)}})}
 const json=JSON.stringify(snapOf(db.matches[0]));for(const p of db.players)assert.ok(!json.includes(p.id),'player id leaked');
});
test('normalizeRow neutralises hostile / malformed public rows',()=>{
 const r=normalizeRow({id:'x',score_snapshot:{teamA:'<img src=x onerror=1>'.repeat(20),overs:'abc',status:'weird',innings:[{runs:'9e9x',wickets:null,batters:'nope',recent:[{bat:'6'}]},null]}});
 assert.equal(r.snap.status,'live');assert.equal(r.snap.overs,0);assert.ok(r.snap.teamA.length<=80);assert.equal(r.snap.innings[0].runs,0);assert.deepEqual(r.snap.innings[0].batters,[]);assert.equal(r.snap.innings[0].recent[0].bat,6);assert.equal(r.snap.innings.length,2);
 assert.doesNotThrow(()=>normalizeRow({}));assert.doesNotThrow(()=>normalizeRow(null));
});
test('live vs completed classification',()=>{const all=rows();assert.ok(all.some(x=>isLive(x.snap)));assert.ok(all.some(x=>isDone(x.snap)))});
test('aggregate totals equal the sum of published innings',()=>{
 const all=rows(),a=aggregate(all);let runs=0,wk=0;for(const {snap:s} of all)for(const i of s.innings){runs+=i.runs;wk+=i.wickets}
 assert.equal(a.totals.runs,runs);assert.equal(a.totals.wickets,wk);
 const bat=a.batters.reduce((t,x)=>t+x.runs,0);assert.ok(bat<=runs);assert.ok(a.batters.every((x,i,arr)=>!i||arr[i-1].runs>=x.runs));
 for(const t of a.teams)assert.equal(t.won+t.lost+t.tied,t.played);
});
test('ball faces',()=>{assert.deepEqual(ballFace({wicket:'bowled'}),{t:'W',c:'w'});assert.equal(ballFace({bat:6}).c,'six');assert.equal(ballFace({bat:4}).c,'four');assert.equal(ballFace({bat:0}).c,'dot');assert.equal(ballFace({wide:3}).t,'Wd2');assert.equal(ballFace({noBall:1,bat:2}).t,'Nb+2')});
