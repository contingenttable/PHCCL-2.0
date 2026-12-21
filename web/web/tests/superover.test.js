import test from 'node:test';import assert from 'node:assert/strict';
import {blank,team,player,match,delivery,record,setPosition,project,standings,needsSO,startSO,soWinner,emptyInnings} from '../engine.js';
import {outcome,resultText} from '../insights.js';
function mkdb(){const db=blank();const ps=[...'abcdefghijklmnopqrstuv'].map(c=>player(db,'P'+c).id);const A=team(db,'Alpha',ps.slice(0,11)),B=team(db,'Bravo',ps.slice(11));db.teams.push?.(A);return db}
/* helper: build a finished tied match by hand (both sides 10 runs) */
function tied(){const db={players:[],teams:[{id:'A',name:'A',roster:[]},{id:'B',name:'B',roster:[]}],tournaments:[{id:'t',teamIds:['A','B'],points:{win:2,tie:1,noResult:1}}],fixtures:[],matches:[]};
 const rules={maxWickets:10,ballsPerOver:6};const i1=emptyInnings('A','B'),i2=emptyInnings('B','A');
 const mk=(inn,runs)=>{inn.events=[{id:'e'+inn.id,type:'ball',bat:runs,wide:0,noBall:0,bye:0,legBye:0,striker:'s',bowler:'b',nonStriker:'n'}];inn.status='completed'};
 mk(i1,10);mk(i2,10);i2.target=11;
 const m={id:'m1',teamA:'A',teamB:'B',overs:1,rules,innings:[i1,i2],status:'completed',tournamentId:'t',stage:'group'};db.matches.push(m);return {db,m}}
test('tie needs a super over; not before it is finished',()=>{const {m}=tied();assert.equal(needsSO(m),true);assert.equal(outcome(m).tie,true)});
test('super over is separate from the real innings',()=>{const {m}=tied();const so=startSO(m);assert.equal(m.innings.length,2);assert.equal(so.overs,1);assert.equal(so.rules.maxWickets,2);assert.equal(so.innings[0].batting,'B','the chasing side bats first');assert.throws(()=>startSO(m),/already in progress/)});
test('winner flows into result, standings and keeps NRR numbers',()=>{const {db,m}=tied();const before=standings(db,'t');startSO(m);m.so.innings.push(emptyInnings('A','B'));
 const [a,b]=[m.so.innings[0],m.so.innings[1]];a.events=[{id:'1',type:'ball',bat:6,wide:0,noBall:0,bye:0,legBye:0,striker:'s',bowler:'b',nonStriker:'n'}];a.status='completed';
 b.events=[{id:'2',type:'ball',bat:2,wide:0,noBall:0,bye:0,legBye:0,striker:'s',bowler:'b',nonStriker:'n'}];b.target=7;b.status='completed';m.so.status='completed';
 assert.equal(soWinner(m),'B');const o=outcome(m);assert.equal(o.winner,'B');assert.equal(o.tie,false);assert.match(resultText(m,id=>id),/B won the Super Over/);
 const t=standings(db,'t');const rb=t.find(r=>r.id==='B'),ra=t.find(r=>r.id==='A');assert.equal(rb.w,1);assert.equal(rb.pts,2);assert.equal(ra.l,1);assert.equal(ra.pts,0);assert.equal(rb.for,before.find(r=>r.id==='B').for);assert.equal(needsSO(m),false)});
test('a tied super over allows another one',()=>{const {m}=tied();startSO(m);for(const i of m.so.innings.length<2?[]:[])void i;
 m.so.innings.push(emptyInnings('A','B'));for(const inn of m.so.innings){inn.events=[{id:inn.id,type:'ball',bat:4,wide:0,noBall:0,bye:0,legBye:0,striker:'s',bowler:'b',nonStriker:'n'}];inn.status='completed'}m.so.innings[1].target=5;m.so.status='completed';
 assert.equal(soWinner(m),null);assert.equal(needsSO(m),true);const n=startSO(m);assert.equal(m.soHistory.length,1);assert.equal(n.round,2)});
test('not tied -> no super over',()=>{const {m}=tied();m.innings[1].events[0].bat=11;assert.equal(needsSO(m),false);assert.throws(()=>startSO(m),/only for a tied/)});
test('super over settings are clamped to sane limits (1-5 overs, 1-10 wickets)',()=>{
 const a=tied().m;const x=startSO(a,{overs:99,maxWickets:0});assert.equal(x.overs,5);assert.equal(x.rules.maxWickets,2,'0 / invalid wickets fall back to the default');assert.equal(x.rules.maxOversPerBowler,5);
 const b=tied().m;const y=startSO(b,{overs:-3,maxWickets:50});assert.equal(y.overs,1);assert.equal(y.rules.maxWickets,10)});
test('there is exactly one Super Over implementation (the engine one); the old duplicate module must not return',async()=>{
 const {existsSync}=await import('node:fs');
 assert.equal(existsSync(new URL('../super-over.js',import.meta.url)),false);
 const eng=await import('../engine.js');for(const k of ['needsSO','startSO','soWinner','SO_DEFAULTS'])assert.ok(k in eng,k+' lives in engine.js')});
