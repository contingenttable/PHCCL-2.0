import test from 'node:test';import assert from 'node:assert/strict';
import {awardsOf} from '../awards.js';
const b=(name,team,runs,balls,sixes=0,best=runs)=>({name,team,runs,balls,sixes,best});
const w=(name,team,wickets,runs,balls)=>({name,team,wickets,runs,balls});
test('awards pick the right people and XI has no duplicates',()=>{
 const a={allBat:[b('A','X',80,50,5),b('B','Y',40,12,1),b('C','X',10,4,0)],allBowl:[w('D','Y',5,20,36),w('A','X',2,30,12),w('E','Y',1,6,12)]};
 const r=awardsOf(a),k=Object.fromEntries(r.list.map(x=>[x.key,x.name]));
 assert.equal(k.orange,'A');assert.equal(k.purple,'D');assert.equal(k.sixer,'A');assert.equal(k.blaster,'B');assert.equal(k.miser,'E');
 const names=r.xi.map(x=>x.name);assert.equal(new Set(names).size,names.length);
 assert.equal(awardsOf({allBat:[],allBowl:[]}),null);
});
