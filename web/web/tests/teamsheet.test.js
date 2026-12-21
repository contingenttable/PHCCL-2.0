import test from 'node:test';import assert from 'node:assert/strict';
import {teamSheetHtml} from '../exporter.js';
test('team sheet lists XI with captain and keeper, escapes names',()=>{
 const db={players:[{id:'p1',name:'A<b>'},{id:'p2',name:'Bob'}],teams:[{id:'T1',name:'One'},{id:'T2',name:'Two'}],tournaments:[],fixtures:[]};
 const f={home:'T1',away:'T2',xi:{T1:{ids:['p1','p2'],captain:'p1',keeper:'p2'}}};
 const h=teamSheetHtml(db,f,id=>id);
 assert.match(h,/A&lt;b&gt; \(C\)/);assert.match(h,/Bob \(WK\)/);assert.match(h,/Not declared yet/);
});
