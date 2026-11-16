import test from 'node:test';import assert from 'node:assert/strict';
import {momentsBetween} from '../moments.js';
const inn=(o={})=>({batting:'A',runs:0,wickets:0,balls:0,extras:{wide:0,noBall:0},batters:[],recent:[],...o});
const row=(i,x={})=>({id:'m',snap:{teamA:'A',teamB:'B',status:'live',result:'',innings:[i],...x}});
test('wicket, six, fifty and result are detected',()=>{
 const a=[row(inn({runs:40,balls:30,batters:[{name:'Raj',runs:48,balls:30,out:null}]}))];
 const b=[row(inn({runs:46,balls:31,batters:[{name:'Raj',runs:54,balls:31,out:null}],recent:[{bat:6,ot:0}]}))];
 const k=momentsBetween(a,b).map(x=>x.kind);assert.ok(k.includes('fifty')&&k.includes('six'));
 const w=momentsBetween(b,[row(inn({runs:46,wickets:1,balls:32,batters:[{name:'Raj',runs:54,balls:32,out:'bowled'}]}))]);
 assert.equal(w[0].kind,'wicket');assert.match(w[0].text,/Raj out for 54/);
 const r=momentsBetween(b,[row(inn({runs:46,balls:31}),{status:'completed',result:'A won by 5 runs'})]);assert.equal(r[0].kind,'result');
});
test('new match or no change gives nothing',()=>{
 assert.deepEqual(momentsBetween([],[row(inn())]),[]);const a=[row(inn({runs:5,balls:6}))];assert.deepEqual(momentsBetween(a,a),[]);
});
