import test from 'node:test';
import assert from 'node:assert/strict';
import {headToHead,partnershipRuns} from '../viewstats.js';
const row=(id,teamA,teamB,winner,extra={})=>({id,snap:{teamA,teamB,winner,status:'completed',tie:false,result:'r',...extra}});
test('headToHead counts meetings in either order, skips current / unfinished / no result',()=>{
 const rows=[row('1','A','B','A'),row('2','B','A','B'),row('3','B','A','A'),row('4','A','B','',{tie:true}),row('5','A','C','A'),row('cur','A','B','A'),{id:'6',snap:{teamA:'A',teamB:'B',status:'live',winner:''}},row('7','A','B','')];
 const h=headToHead(rows,{teamA:'A',teamB:'B'},'cur');
 assert.deepEqual([h.played,h.aWins,h.bWins,h.ties],[4,2,1,1]);assert.equal(h.last.length,4);
 assert.equal(headToHead([],{teamA:'A',teamB:'B'},'x').played,0);
});
test('partnershipRuns derives stands from fall of wickets',()=>{
 const inn={balls:30,runs:80,wickets:2,fow:[{r:24,w:1},{r:55,w:2}]};
 assert.deepEqual(partnershipRuns(inn).map(p=>p.runs),[24,31,25]);
 assert.equal(partnershipRuns(inn).at(-1).unbroken,true);
 assert.equal(partnershipRuns({balls:60,runs:50,wickets:10,fow:Array.from({length:10},(_,i)=>({r:5*(i+1),w:i+1}))}).length,10); // all out: no unbroken stand
 assert.deepEqual(partnershipRuns({balls:0,runs:0,wickets:0,fow:[]}),[]);
 assert.equal(partnershipRuns({balls:6,runs:9,wickets:0,fow:[]})[0].runs,9);
});
