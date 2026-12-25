/* Two devices scoring one match, against a stand-in for phccl_push_events that keeps the first operation per number, like the database. */
import test from 'node:test';import assert from 'node:assert/strict';
import {diffOps,ackOps,toWire,reconcile,takeServer} from '../qm-events.js';
import {stable} from '../league-merge.js';
import {blank,team,match,setPosition,record,project,emptyInnings} from '../engine.js';
const copy=x=>JSON.parse(JSON.stringify(x));
const server=()=>{const log=new Map();return{log,push(ops){let stored=0;for(const {seq,op} of toWire(ops))if(!log.has(seq)){log.set(seq,JSON.parse(stable(op)));stored++}return{stored,last_seq:Math.max(0,...log.keys())}},pull:()=>[...log].map(([seq,op])=>({seq,op}))}};
const mk=()=>{const db=blank(),a=team(db,'A',['p1','p2']),b=team(db,'B',['q1','q2']),m=match(db,a.id,b.id,5),i=m.innings[0],r=t=>db.teams.find(x=>x.id===t).roster;
 setPosition(i,'striker',r(i.batting)[0]);setPosition(i,'nonStriker',r(i.batting)[1]);setPosition(i,'bowler',r(i.bowling)[0]);return m};
const ball=(m,n=1)=>record(m.innings[0],{bat:n},m.rules);
const send=(s,m)=>{const ops=diffOps(m,m.qmAck||{},m.qmSeq||0);const r=s.push(ops);if(r.stored===ops.length){m.qmAck=ackOps(m.qmAck||{},ops);m.qmSeq=ops.at(-1).seq;return true}return false};
const runs=m=>project(m.innings[0],m.rules).runs;

test('a lost answer (balls stored, reply never arrived) settles as "same"',()=>{const s=server(),m=mk();ball(m);s.push(diffOps(m,{},0));const r=reconcile(m,s.pull());assert.equal(r.state,'same')});
test('the other device moved on, this one did nothing: take its balls',()=>{
 const s=server(),a=mk();ball(a);send(s,a);const b=copy(a);ball(b,4);send(s,b);
 const r=reconcile(a,s.pull());assert.equal(r.state,'behind');assert.equal(r.onlyThere,1);takeServer(a,r);assert.equal(runs(a),5);assert.equal(diffOps(a,a.qmAck,a.qmSeq).length,0);
});
test('both scored: the clash is detected instead of losing balls, and either choice ends with both sides equal',()=>{
 for(const keep of ['here','there']){
  const s=server(),a=mk();ball(a);send(s,a);const b=copy(a);
  ball(b,4);send(s,b);ball(a,6);assert.equal(send(s,a),false,'the server stored nothing: the old client would have called this saved');
  const r=reconcile(a,s.pull());assert.equal(r.state,'diverged');assert.deepEqual([r.onlyHere,r.onlyThere],[1,1]);
  if(keep==='there')takeServer(a,r);else{a.qmAck=r.ack;a.qmSeq=r.seq;assert.equal(send(s,a),true)}
  assert.equal(runs(a),keep==='there'?5:7);const again=reconcile(a,s.pull());assert.equal(again.state,'same');
 }
});
test('an undo here and nothing new there is sent, not reverted',()=>{
 const s=server(),a=mk();ball(a);ball(a,2);send(s,a);a.innings[0].events.pop();const r=reconcile(a,s.pull());assert.equal(r.state,'ahead');a.qmAck=r.ack;a.qmSeq=r.seq;assert.equal(send(s,a),true);assert.equal(reconcile(a,s.pull()).state,'same');
});
test('the chase started on the other device is opened here with the right target',()=>{
 const s=server(),a=mk();ball(a,3);send(s,a);const b=copy(a),i=b.innings[0];i.status='completed';const n=emptyInnings(i.bowling,i.batting);n.target=4;b.innings.push(n);
 setPosition(n,'striker',i.events.find(e=>e.bowlerId)?.bowlerId||'x');send(s,b);
 const r=reconcile(a,s.pull());takeServer(a,r);assert.equal(a.innings.length,2);assert.equal(a.innings[1].target,4);assert.equal(a.innings[0].status,'completed');
});
