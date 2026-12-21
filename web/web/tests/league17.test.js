/* 17-team custom format: 4 groups (4+4+4+5), crossover quarter-finals, SF, third place, Final — and no home / visitor wording. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();
const {buildCustomFormat,resolveBracket,sideLabel,CUSTOM_FORMATS}=await import('../tournament.js');
const {tr,setLang}=await import('../i18n.js');
const ids=Array.from({length:17},(_,i)=>'T'+(i+1));
const build=()=>{const t={id:'T',name:'Cup',teamIds:ids};const c=buildCustomFormat('league17',t,ids);t.knockout=c.knockout;return {t,c}};

test('groups are 4+4+4+5 in the order the teams were picked',()=>{
 const {t}=build();assert.deepEqual(t.groups.map(g=>g.teamIds.length),[4,4,4,5]);
 assert.deepEqual(t.groups[0].teamIds,['T1','T2','T3','T4']);assert.deepEqual(t.groups[3].teamIds,['T13','T14','T15','T16','T17']);
});
test('match counts: 28 league + 4 QF + 2 SF + 3rd place + Final = 36',()=>{
 const {c}=build(),n=s=>c.fixtures.filter(f=>f.stage===s).length;
 assert.deepEqual([n('group'),n('qf'),n('sf'),n('third'),n('final'),c.fixtures.length],[28,4,2,1,1,36]);
});
test('quarter-finals cross the groups exactly as in the fixture sheet',()=>{
 const {c}=build(),q=c.fixtures.filter(f=>f.stage==='qf').map(f=>sideLabel(f,'home',c.fixtures)+' v '+sideLabel(f,'away',c.fixtures));
 assert.deepEqual(q,['Winner of Group A v Runner-up of Group C','Winner of Group B v Runner-up of Group D','Winner of Group C v Runner-up of Group A','Winner of Group D v Runner-up of Group B']);
});
test('semi-finals, third place and final are wired to earlier matches',()=>{
 const {c}=build(),f=s=>c.fixtures.filter(x=>x.stage===s),qf=f('qf'),sf=f('sf'),[third]=f('third'),[fin]=f('final');
 assert.equal(sf[0].homeFrom.fixtureId,qf[0].id);assert.equal(sf[0].awayFrom.fixtureId,qf[1].id);
 assert.equal(sf[1].homeFrom.fixtureId,qf[2].id);assert.equal(sf[1].awayFrom.fixtureId,qf[3].id);
 assert.deepEqual([third.homeFrom.type,third.awayFrom.type],['loser','loser']);assert.deepEqual([fin.homeFrom.type,fin.awayFrom.type],['winner','winner']);
});
test('a group winner / runner-up is placed as soon as THAT group is finished',()=>{
 const {t,c}=build();
 const mk=(id,A,B,ra,rb)=>{const inn=(x,o,r)=>({id:id+x,batting:x,bowling:o,events:r?[{id:id+x+'e',type:'ball',bat:r,wide:0,noBall:0,bye:0,legBye:0,completed:r,strikerId:'s',nonStrikerId:'n',bowlerId:'b'}]:[],striker:'',nonStriker:'',bowler:'',status:'completed'});
  return {id,tournamentId:'T',teamA:A,teamB:B,overs:1,rules:{ballsPerOver:6,maxWickets:10},status:'completed',innings:[inn(A,B,ra),inn(B,A,rb)]}};
 const db={teams:[],players:[],audit:[],tournaments:[t],fixtures:c.fixtures,matches:[]};
 for(const f of db.fixtures.filter(x=>x.groupId===t.groups[0].id)){ // Group A: lower-numbered team always wins
  const [a,b]=[f.home,f.away].sort((x,y)=>+x.slice(1)-+y.slice(1));const m=mk('m'+f.id,a,b,6,1);db.matches.push(m);f.matchId=m.id;f.status='played'}
 resolveBracket(db,t);
 const q1=db.fixtures.find(x=>x.stage==='qf'&&x.slot===1),q3=db.fixtures.find(x=>x.stage==='qf'&&x.slot===3);
 assert.equal(q1.home,'T1');assert.equal(q1.away,'');      // Winner of A is known; Runner-up of C is not yet
 assert.equal(q3.away,'T2');assert.equal(q3.home,'');      // Runner-up of A is known; Winner of C is not yet
});
test('wrong team count is refused',()=>assert.throws(()=>buildCustomFormat('league17',{id:'T'},ids.slice(0,16)),/exactly 17/));
test('no Home / Visitor wording is left in the match screens',()=>{
 for(const f of ['app.js','qm-actions.js','qm-pages.js','qm-ui.js','qm-wizard.js','qm-toss.js']){
  const code=fs.readFileSync(new URL('../'+f,import.meta.url),'utf8').split('\n').filter(l=>!/^\s*(\/\/|\/\*)/.test(l)&&!/\/\/.*(home|visitor)/i.test(l)).join('\n');
  assert.doesNotMatch(code,/\(home\)|\(visitor\)|Home team|Away team|Visiting team|Visiting captain|Home captain|<small>(Home|Visitor)<\/small>/,f);
 }
});
test('new labels have Hindi',()=>{setLang('hi');for(const k of ['Team A','Team B','Team A bats first','Team B bats first','Team A captain calls','Team B captain calls',CUSTOM_FORMATS.league17.label])assert.notEqual(tr(k),k,k);setLang('en')});
