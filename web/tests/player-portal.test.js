import test from 'node:test';
import assert from 'node:assert/strict';
import {playerPortal} from '../player-portal.js';

const row=(id,teamA,teamB,innings)=>({id,updated_at:'2026-11-01T10:00:00Z',score_snapshot:{teamA,teamB,status:'completed',result:'won',innings}});
const inn=(batting,bowling,batters=[],bowlers=[])=>({batting,bowling,runs:100,wickets:4,overs:'10.0',balls:60,batters,bowlers});

test('linked player sees published batting/bowling stats for their team only',()=>{
 const rows=[
  row('match-1','Alpha XI','Beta XI',[
   inn('Alpha XI','Beta XI',[{name:'Mira',runs:20,balls:10,fours:2,sixes:1,out:'caught'}],[{name:'Nora',balls:12,runs:18,wickets:2}]),
   inn('Beta XI','Alpha XI',[{name:'Mira',runs:90,balls:50,fours:9,sixes:4,out:null}],[{name:'Mira',balls:6,runs:5,wickets:1}])
  ]),
  row('match-2','Gamma','Delta',[inn('Gamma','Delta',[{name:'Mira',runs:99,balls:40,fours:8,sixes:4,out:null}],[])])
 ];
 const result=playerPortal(rows,{player_name:' Mira ',team_name:'Alpha XI'});
 assert.equal(result.linked,true);
 assert.equal(result.stats.matches,1);
 assert.equal(result.stats.runs,20);
 assert.equal(result.stats.innings,1);
 assert.equal(result.stats.outs,1);
 assert.equal(result.stats.wickets,1);
 assert.equal(result.history[0].opponent,'Beta XI');
});

test('unlinked players do not get a guessed personal record',()=>{
 const result=playerPortal([row('m','Alpha','Beta',[inn('Alpha','Beta',[{name:'Mira',runs:10,balls:8}],[])])],null);
 assert.equal(result.linked,false);
 assert.equal(result.history.length,0);
});

test('schedule sentinel is never counted as a match',()=>{
 const result=playerPortal([row('00000000-0000-0000-0000-000000000002','Alpha','Beta',[inn('Alpha','Beta',[{name:'Mira',runs:10,balls:8}],[])])],{player_name:'Mira',team_name:'Alpha'});
 assert.equal(result.stats.matches,0);
});
