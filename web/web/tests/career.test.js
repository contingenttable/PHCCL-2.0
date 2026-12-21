import test from 'node:test';import assert from 'node:assert/strict';import {careerOf} from '../career.js';
const mk=(id,bat,bowl)=>({id,snap:{bp:6,status:'completed',innings:[{batting:'A',bowling:'B',balls:30,batters:bat,bowlers:[]},{batting:'B',bowling:'A',balls:30,batters:[],bowlers:bowl}]}});
const rows=[mk('1',[{name:'X',runs:52,balls:30,fours:4,sixes:2,out:'bowled'}],[{name:'X',balls:12,runs:10,wickets:3}]),mk('2',[{name:'X',runs:10,balls:8,fours:1,sixes:0,out:null}],[{name:'X',balls:6,runs:12,wickets:0}])];
test('batting and bowling totals',()=>{const c=careerOf(rows,'X');assert.equal(c.matches,2);assert.equal(c.bat.runs,62);assert.equal(c.bat.notOut,1);assert.equal(c.bat.avg,62);assert.equal(c.bat.hs,52);assert.equal(c.bat.fifties,1);
 assert.equal(c.bowl.wkts,3);assert.deepEqual(c.bowl.best,{w:3,r:10});assert.equal(c.bowl.econ,7.33);assert.equal(c.log[0].id,'2')});
test('unknown player is null',()=>assert.equal(careerOf(rows,'Nobody'),null));
