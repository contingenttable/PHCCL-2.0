import test from 'node:test';import assert from 'node:assert/strict';
import {validateXi,setXi,xiLocked,copyXiToMatch,squadFor,sizeFor,xiStatus,clearXi} from '../xi.js';
const ids=n=>Array.from({length:n},(_,i)=>'p'+i);
const db={tournaments:[{id:'t',defaultRules:{players:11}}],teams:[{id:'A',roster:ids(15)},{id:'B',roster:ids(12).map(x=>'b'+x)}]};
const f={id:'f',tournamentId:'t',home:'A',away:'B',status:'scheduled'};
test('exactly the required number of players',()=>{assert.throws(()=>validateXi(ids(15),{ids:ids(10),captain:'p0'}),/exactly 11/);assert.ok(validateXi(ids(15),{ids:ids(11),captain:'p0'}))});
test('players must belong to the team, captain required and in XI',()=>{
 assert.throws(()=>validateXi(ids(15),{ids:[...ids(10),'zz'],captain:'p0'}),/Only players of this team/);
 assert.throws(()=>validateXi(ids(15),{ids:ids(11)}),/captain/);
 assert.throws(()=>validateXi(ids(15),{ids:ids(11),captain:'p12'}),/captain must be in/);
 assert.throws(()=>validateXi(ids(15),{ids:ids(11),captain:'p0',keeper:'p13'}),/keeper must be in/)});
test('duplicates are ignored, so a duplicate-padded list is too short',()=>assert.throws(()=>validateXi(ids(15),{ids:[...ids(10),'p0'],captain:'p0'}),/exactly 11/));
test('declare, status, lock and copy to match',()=>{
 setXi(db,f,'A',{ids:ids(11),captain:'p1',keeper:'p2'},'Raj');assert.deepEqual(xiStatus(f),{home:true,away:false});assert.equal(f.xi.A.by,'Raj');
 assert.throws(()=>setXi(db,f,'Z',{ids:ids(11),captain:'p1'}),/not in the fixture/);
 assert.equal(xiLocked(f),false);const m={teamA:'A',teamB:'B'};copyXiToMatch(m,f);assert.equal(m.xi.A.ids.length,11);assert.equal(m.xi.B,undefined);
 assert.equal(squadFor(db,m,'A').length,11);assert.equal(squadFor(db,m,'B').length,12);
 f.matchId='m1';assert.equal(xiLocked(f),true);clearXi(f,'A');assert.equal(xiStatus(f).home,false)});
test('squad size follows tournament rule',()=>{assert.equal(sizeFor({tournaments:[{id:'t',defaultRules:{players:9}}]},f),9);assert.equal(sizeFor(db,{}),11)});
import {mayDeclareXi} from '../perms.js';
test('who may declare',()=>{const t={id:'A'};
 assert.equal(mayDeclareXi(['team_admin'],['A'],t,false),true);
 assert.equal(mayDeclareXi(['team_admin'],['A'],t,true),false,'locked after start');
 assert.equal(mayDeclareXi(['team_admin'],['B'],t,false),false,'not their team');
 assert.equal(mayDeclareXi(['admin'],[],t,true),true,'admin may override');
 assert.equal(mayDeclareXi(['scorer'],['A'],t,false),false)});
