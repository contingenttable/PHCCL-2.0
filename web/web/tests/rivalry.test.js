import test from 'node:test';import assert from 'node:assert/strict';
import {rivalryOf} from '../viewstats.js';
const row=(id,a,b,winner,runsA,runsB)=>({id,snap:{status:'completed',teamA:a,teamB:b,winner,tie:!winner,result:`${winner||'Tied'}`,innings:[{batting:a,bowling:b,batters:[{name:'P'+a,runs:runsA}],bowlers:[]},{batting:b,bowling:a,batters:[{name:'P'+b,runs:runsB}],bowlers:[{name:'Bw'+a,wickets:2,runs:10}]}]}});
test('rivalry counts record, form and standouts',()=>{
 const rows=[row('1','A','B','A',30,20),row('2','B','A','B',40,10),row('3','A','C','C',5,6),row('4','A','B','A',25,24)];
 const r=rivalryOf(rows,'A','B');
 assert.equal(r.played,3);assert.equal(r.aWins,2);assert.equal(r.bWins,1);assert.equal(r.formA.join(''),'WLLW');
 assert.equal(r.topBat.name,'PB');assert.equal(r.topBowl.name,'BwA');
 assert.equal(rivalryOf(rows,'A','Z').played,0);
});
