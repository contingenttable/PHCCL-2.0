import test from 'node:test';import assert from 'node:assert/strict';
import {storyOf} from '../story.js';
const inn=(o)=>({balls:12,wickets:0,overs:'2.0',batters:[],bowlers:[],ovr:[],...o});
test('story reads the match: scores, top bat, powerplay, turning point, bowler',()=>{
 const s={overs:2,bp:6,innings:[
  inn({batting:'A',runs:30,ovr:[[10,0],[20,0]],batters:[{name:'Raj',runs:22,balls:9,fours:2,sixes:2}],bowlers:[]}),
  inn({batting:'B',runs:25,wickets:3,ovr:[[5,0],[20,3]],batters:[{name:'Sam',runs:12,balls:8,fours:1,sixes:1}],bowlers:[]})]};
 s.innings[0].bowlers=[{name:'Zed',wickets:3,runs:9,balls:12}];
 const t=storyOf(s).map(x=>x.text).join('\n');
 assert.match(t,/A posted 30\/0 in 2.0 overs, led by Raj \(22 off 9\)/);
 assert.match(t,/B replied with 25\/3/);assert.match(t,/first 2 overs: 30\/0/);
 assert.match(t,/Turning point: over 2 of B's innings went for 20 runs and 3 wickets/);
 assert.match(t,/Best bowling: Zed took 3\/9/);
});
test('empty match gives no story',()=>assert.deepEqual(storyOf({innings:[]}),[]));
test('Hindi story keeps names and numbers',()=>{
 const s={overs:2,bp:6,innings:[{batting:'A',runs:30,wickets:0,balls:12,overs:'2.0',ovr:[[10,0],[20,0]],batters:[{name:'Raj',runs:22,balls:9,fours:2,sixes:2}],bowlers:[]}]};
 const t=storyOf(s,'hi').map(x=>x.text).join('\n');assert.match(t,/A ने 2.0 ओवर में 30\/0/);assert.match(t,/Raj ने 9 गेंद में 22 रन/);
});
