/* Correcting a ball that is not the last one. The strongest check: a scorecard with one mistake, corrected, must equal the scorecard of the same match scored right the first time. */
import test from 'node:test';import assert from 'node:assert/strict';
import {blank,team,match,setPosition,record,project,emptyInnings,inningsState,standings,retire,undoBall,canRedo,ballsFor} from '../engine.js';
import {planEdit,applyPlan,editBlock,needsIncoming,incomingBlock,prevOverBowlers,ballsThisOver} from '../ball-edit.js';
import {diffOps,ackOps,applyOps,takeServer,reconcile,toWire} from '../qm-events.js';
import {mergeLeague,track} from '../league-merge.js';
const copy=x=>JSON.parse(JSON.stringify(x));
const mk=(overs=5,rules={})=>{const db=blank(),A=['a1','a2','a3','a4','a5','a6','a7','a8','a9','a10','a11'],a=team(db,'A',A),b=team(db,'B',A.map(x=>x.replace('a','b'))),m=match(db,a.id,b.id,overs,rules);return{db,m,a:a.roster,b:b.roster}};
/* Scores like app.js addBall: a list of balls; strike follows the engine, new batters come in order, a new bowler every over. `swapBefore` = manual swap */
function play(w,balls,ix=0){
 const {m,a,b}=w,inn=m.innings[ix],bat=ix?b:a,bowl=ix?a:b;let next=2;
 if(!inn.events.length){setPosition(inn,'striker',bat[0]);setPosition(inn,'nonStriker',bat[1]);setPosition(inn,'bowler',bowl[10])}
 else next=new Set(inn.events.filter(e=>e.type==='set_batter').map(e=>e.playerId)).size;
 for(const d of balls){
  if(d==='swap'){inn.events.push({id:Math.random()+'',type:'swap'});continue}
  const p0=project(inn,m.rules),x=typeof d==='number'?{bat:d}:{...d};
  if(x.out){const who=x.out==='non'?p0.nonStriker:p0.striker;x.wicket={kind:x.kind||(x.out==='non'?'run_out':'bowled'),playerId:who,fielderId:['caught','run_out'].includes(x.kind)||x.out==='non'?bowl[5]:null};delete x.out;delete x.kind}
  record(inn,x,{...m.rules,maxBalls:ballsFor(m,inn)});
  const p=project(inn,m.rules);if(inningsState(m,inn).over)break;
  const over=!x.wide&&!x.noBall&&p.balls%6===0;
  if(over)inn.events.push({id:Math.random()+'',type:'set_bowler',position:'bowler',playerId:''});
  if(x.wicket)setPosition(inn,!p.striker?'striker':'nonStriker',bat[next++]);
  if(over)setPosition(inn,'bowler',bowl[10-(p.balls/6)%5]);
 }
 return w;
}
const ballsOf=(m,i=0)=>m.innings[i].events.filter(e=>e.type==='ball');
const card=(m,i=0)=>{const p=project(m.innings[i],m.rules);return{runs:p.runs,wickets:p.wickets,overs:p.overs,batters:p.batters,bowlers:p.bowlers,extras:p.extras,fielders:p.fielders,fow:p.fow,s:p.striker,n:p.nonStriker,b:p.bowler}};
/* same players in both worlds */
const twin=(w,balls)=>{const t={db:copy(w.db),a:w.a,b:w.b};t.m=t.db.matches[0];t.m.innings=[emptyInnings(t.m.teamA,t.m.teamB)];return play(t,balls)};
const fix=(w,n,req)=>{const plan=planEdit(w.m,{inn:0,id:ballsOf(w.m)[n].id,...req});applyPlan(w.db,w.m,plan,{reason:'Wrong runs entered',by:'me'});return plan};

test('one run corrected to two: later balls follow, and the scorecard equals the match scored right',()=>{
 for(const [was,now,n] of [[1,2,3],[2,1,0],[0,3,5],[4,1,11],[1,0,8]]){
  const seq=[0,1,2,0,4,1,0,1,1,0,2,6,1,0,3],bad=[...seq],good=[...seq];bad[n]=was;good[n]=now;
  const w=play(mk(),bad),t=twin(w,good);const plan=fix(w,n,{op:'outcome',details:{bat:now}});
  assert.deepEqual(card(w.m),card(t.m),`${was} → ${now} at ${n}`);assert.equal(plan.choice,(was+now)%2===1);
 }
});
test('the same, with wickets, run-outs and new batters after the corrected ball',()=>{
 const tail=[1,{out:'st'},2,1,{out:'non'},0,1,3,{out:'st',kind:'caught'},1,0,2];
 for(const n of [0,1,2]){const bad=[0,1,2,...tail],good=[...bad];good[n]=bad[n]+1;const w=play(mk(),bad),t=twin(w,good);
  /* the run-out names a batter; in the corrected match it is the one standing at that end */
  fix(w,n,{op:'outcome',details:{bat:good[n]}});assert.deepEqual(card(w.m),card(t.m))}
});
test('"keep the batters" changes one ball only: every later credit and the strike now stay',()=>{
 const w=play(mk(),[0,1,2,0,4,1,0,1]),was=card(w.m),ids=ballsOf(w.m).map(e=>[e.strikerId,e.nonStrikerId]);
 const plan=fix(w,1,{op:'outcome',details:{bat:2},follow:false}),now=card(w.m);
 assert.equal(plan.moved,0);assert.deepEqual(ballsOf(w.m).map(e=>[e.strikerId,e.nonStrikerId]),ids);assert.equal(now.runs,was.runs+1);assert.deepEqual([now.s,now.n,now.b],[was.s,was.n,was.b]);
});
test('the scorer had already swapped the strike by hand: only the balls before that move',()=>{
 const w=play(mk(),[1,0,2,'swap',4,1,0]),t=twin(w,[2,0,2,4,1,0]);fix(w,0,{op:'outcome',details:{bat:2}});assert.deepEqual(card(w.m),card(t.m));
 const u=play(mk(),[0,1,'swap']),v=twin(u,[0,2]);fix(u,1,{op:'outcome',details:{bat:2}});assert.deepEqual(card(u.m),card(v.m),'swap after the last ball');
});
test('correcting forth and back leaves the same scorecard and no pile of hidden swaps',()=>{
 const w=play(mk(),[0,1,2,0,4,1,0,1,1]),was=card(w.m),n=w.m.innings[0].events.length;
 for(let i=0;i<4;i++){fix(w,1,{op:'outcome',details:{bat:i%2?1:2}})}
 assert.deepEqual(card(w.m),was);assert.equal(w.m.innings[0].events.length,n);
});
test('extras: a run that was a leg bye, a dot that was a no ball in the over in progress',()=>{
 const w=play(mk(),[0,1,2,0]),t=twin(w,[0,{legBye:1},2,0]);fix(w,1,{op:'outcome',details:{legBye:1}});assert.deepEqual(card(w.m),card(t.m));
 const u=play(mk(),[1,0,2,0,1,0]),p0=project(u.m.innings[0],u.m.rules);assert.equal(p0.balls,6);
 fix(u,3,{op:'outcome',details:{noBall:1}});const p=project(u.m.innings[0],u.m.rules);
 assert.equal(p.balls,5);assert.equal(p.bowler,u.b[10],'the over is not complete any more: the same bowler goes on');const v=twin(u,[1,0,2,{noBall:1},1,0]);assert.deepEqual(card(u.m),card(v.m));
});
test('a wide that was a legal ball completes the over: strike changes and a new bowler is asked for',()=>{
 const w=play(mk(),[0,0,0,0,0,{wide:1}]);fix(w,5,{op:'outcome',details:{bat:0}});const p=project(w.m.innings[0],w.m.rules);
 assert.equal(p.overs,'1.0');assert.equal(p.bowler,'');assert.equal(p.striker,w.a[1]);
});
test('a wicket added later: the next batter gets the balls that were scored after it',()=>{
 const good=[0,{out:'st'},1,2,4,0,1],w=play(mk(),[0,0,1,2,4,0,1]),t=twin(w,good),id=ballsOf(w.m)[1].id,det={wicket:{kind:'bowled',playerId:w.a[0]}};
 assert.equal(needsIncoming(w.m,{op:'outcome',inn:0,id,details:det}),true);
 assert.throws(()=>planEdit(w.m,{op:'outcome',inn:0,id,details:det}),/came in after/);
 assert.equal(incomingBlock(w.m,0,id,w.a[1]),'At the crease');assert.equal(incomingBlock(w.m,0,id,w.a[2]),'');
 fix(w,1,{op:'outcome',details:det,incoming:w.a[2]});assert.deepEqual(card(w.m),card(t.m));
});
test('a wicket on the last ball leaves the place open, as in normal scoring',()=>{
 const w=play(mk(),[0,1,0]),s=project(w.m.innings[0],w.m.rules).striker;fix(w,2,{op:'outcome',details:{wicket:{kind:'bowled',playerId:s}}});assert.equal(project(w.m.innings[0],w.m.rules).striker,'');
});
test('a wicket taken away: the batter carries on, whoever came in did not bat',()=>{
 const w=play(mk(),[0,{out:'st'},1,2,4,0,1]),t=twin(w,[0,0,1,2,4,0,1]);fix(w,1,{op:'outcome',details:{bat:0}});assert.deepEqual(card(w.m),card(t.m));assert.ok(!card(w.m).batters[w.a[2]]);
});
test('the other batter was run out: later balls and places follow',()=>{
 const w=play(mk(),[0,{out:'st',kind:'run_out'},1,2,4,0,1]);const e=ballsOf(w.m)[1];e.wicket.fielderId=w.b[3];
 fix(w,1,{op:'outcome',details:{wicket:{kind:'run_out',playerId:w.a[1],fielderId:w.b[3]}}});const c=card(w.m);
 assert.equal(c.batters[w.a[1]].out.kind,'run_out');assert.equal(c.batters[w.a[0]].out,null);assert.equal(c.runs,8);assert.equal(c.batters[w.a[0]].runs+c.batters[w.a[2]].runs,8);assert.ok(![c.s,c.n].includes(w.a[1]));
});
test('a missed ball put in and a double tap taken out give the match scored right',()=>{
 const good=[0,1,2,1,4,0,1,3];
 for(const n of [1,3]){const miss=good.filter((_,i)=>i!==n),w=play(mk(),miss.slice(0,4)),t=twin(w,[...good.slice(0,5)]);fix(w,n,{op:'add',where:'before',details:{bat:good[n]}});assert.deepEqual(card(w.m),card(t.m),'before '+n);
  const w2=play(mk(),miss.slice(0,4)),t2=twin(w2,good.slice(0,5));fix(w2,n-1,{op:'add',where:'after',details:{bat:good[n]}});assert.deepEqual(card(w2.m),card(t2.m),'after '+n);
  const x=play(mk(),[...good.slice(0,n+1),good[n],...good.slice(n+1,4)]),y=twin(x,good.slice(0,4));fix(x,n+1,{op:'remove'});assert.deepEqual(card(x.m),card(y.m),'double tap '+n)}
});
test('removing the last ball of an over goes back to that over and its bowler',()=>{
 const w=play(mk(),[0,1,2,0,4,1]),t=twin(w,[0,1,2,0,4]);fix(w,5,{op:'remove'});assert.deepEqual(card(w.m),card(t.m));
});
test('a ball taken out of an earlier over: players on the field stay, the renumbering is announced',()=>{
 const w=play(mk(),[0,1,2,0,4,1,0,1,1]),was=card(w.m),plan=planEdit(w.m,{op:'remove',inn:0,id:ballsOf(w.m)[0].id});assert.ok(plan.warnings.some(x=>/new number/.test(x)));
 applyPlan(w.db,w.m,plan,{reason:'x'});const c=card(w.m);assert.deepEqual([c.s,c.n,c.b,c.overs],[was.s,was.n,was.b,'1.2']);
});
test('batters the wrong way round: this ball only, or from here on',()=>{
 const w=play(mk(),[0,2,4,2]),t=copy(w),id=ballsOf(w.m)[1].id;fix(w,1,{op:'ends',scope:'ball'});let c=card(w.m);assert.equal(c.batters[w.a[0]].runs,6);assert.equal(c.batters[w.a[1]].runs,2);assert.equal(c.s,w.a[0]);
 const plan=planEdit(t.m,{op:'ends',inn:0,id,scope:'on'});applyPlan(t.db,t.m,plan,{reason:'x'});c=card(t.m);assert.equal(c.batters[w.a[1]].runs,8);assert.equal(c.s,w.a[1]);assert.equal(plan.moved,2);
});
test('wrong player chosen: the whole innings moves; a player who has batted is refused',()=>{
 const w=play(mk(),[0,1,{out:'st'},2,1,4]),c0=card(w.m);applyPlan(w.db,w.m,planEdit(w.m,{op:'batter',inn:0,from:w.a[2],to:w.a[7]}),{reason:'x'});const c=card(w.m);
 assert.deepEqual(c.batters[w.a[7]],c0.batters[w.a[2]]);assert.ok(!c.batters[w.a[2]]);assert.equal(c.runs,c0.runs);assert.throws(()=>planEdit(w.m,{op:'batter',inn:0,from:w.a[7],to:w.a[0]}),/already batted/);
});
test('wrong bowler: whole over with its wicket, and he is the one who goes on',()=>{
 const w=play(mk(),[0,1,2,0,4,1,0,{out:'st'},2]),X=project(w.m.innings[0],w.m.rules).bowler,Y=w.b[4],z=card(w.m).bowlers[X];fix(w,8,{op:'bowler',to:Y,scope:'over'});const c=card(w.m);
 assert.deepEqual(c.bowlers[Y],z);assert.ok(!c.bowlers[X]);assert.equal(c.b,Y);assert.equal(c.batters[ballsOf(w.m)[7].wicket.playerId].out.bowlerId,Y);
 const p=planEdit(w.m,{op:'bowler',inn:0,id:ballsOf(w.m)[8].id,to:w.b[10],scope:'over'});assert.ok(p.warnings.some(x=>/one after the other/.test(x)));
});
test('a bowler replaced in mid-over: both are kept out of the next over, both keep their figures',()=>{
 const w=play(mk(),[0,1,2]),inn=w.m.innings[0];assert.equal(ballsThisOver(inn,w.b[10],w.m.rules).length,3);setPosition(inn,'bowler',w.b[2],w.m);play(w,[0,0,0]);
 assert.deepEqual([...prevOverBowlers(inn,w.m.rules)].sort(),[w.b[10],w.b[2]].sort());const c=card(w.m);assert.equal(c.bowlers[w.b[10]].balls,3);assert.equal(c.bowlers[w.b[2]].balls,3);
 record(inn,{wide:1},w.m.rules);assert.ok(prevOverBowlers(inn,w.m.rules).has(w.b[2])&&!prevOverBowlers(inn,w.m.rules).has(project(inn,w.m.rules).bowler),'a wide first ball does not bar the bowler who is bowling');
});
test('impossible scorecards are refused and nothing changes',()=>{
 const w=play(mk(1),[0,0,0,0,{wide:1},0,0]),was=copy(w.m);assert.throws(()=>fix(w,4,{op:'outcome',details:{bat:0}}),/longer than 1 overs/);assert.deepEqual(copy(w.m),was);
 const u=play(mk(5,{maxWickets:2}),[0,{out:'st'},0,0]);assert.throws(()=>fix(u,2,{op:'outcome',details:{wicket:{kind:'bowled',playerId:ballsOf(u.m)[2].strikerId}},incoming:u.a[5]}),/all out/);
 assert.throws(()=>fix(w,0,{op:'outcome',details:{bat:0}}),/Nothing has changed/);
 const v=play(mk(),[{noBall:1},0]);assert.throws(()=>fix(v,1,{op:'outcome',details:{wicket:{kind:'bowled',playerId:ballsOf(v.m)[1].strikerId}}}),/free hit/);
 const f=play(mk(),[0,{out:'st'},0]);assert.ok(planEdit(f.m,{op:'outcome',inn:0,id:ballsOf(f.m)[0].id,details:{noBall:1}}).warnings.some(x=>/free hit/.test(x)));
});
const full=(first,second)=>{const w=play(mk(1),first),{m}=w,i=m.innings[0];i.status='completed';const n=emptyInnings(i.bowling,i.batting);n.target=project(i,m.rules).runs+1;m.innings.push(n);play(w,second,1);if(inningsState(m,n).over){n.status='completed';m.status='completed';m.result='x'}return w};
test('first innings corrected: the target follows; the points table follows the result',()=>{
 const w=full([1,1,1,1,1,1],[1,1,0,0,1,2]);w.db.tournaments.push({id:'t',teamIds:[w.m.teamA,w.m.teamB]});w.m.tournamentId='t';
 assert.equal(standings(w.db,'t')[0].id,w.m.teamA);const p=planEdit(w.m,{op:'outcome',inn:0,id:ballsOf(w.m)[0].id,details:{wide:1}}).before;assert.equal(p.runs,6);
 const plan=planEdit(w.m,{op:'outcome',inn:0,id:ballsOf(w.m)[0].id,details:{bat:0}});assert.deepEqual(plan.target,{before:7,after:6});applyPlan(w.db,w.m,plan,{reason:'x'});assert.equal(standings(w.db,'t')[0].t,1,'5 and 5 is a tie');
 applyPlan(w.db,w.m,planEdit(w.m,{op:'outcome',inn:1,id:ballsOf(w.m,1)[2].id,details:{bat:4}}),{reason:'x'});assert.equal(standings(w.db,'t')[0].id,w.m.teamB);assert.equal(w.m.status,'completed');
});
test('a chase that is no longer won with balls left goes on; a live chase can be won by a correction',()=>{
 const w=full([1,1,1,1,1,1],[6,1]);assert.equal(w.m.status,'completed');const plan=planEdit(w.m,{op:'outcome',inn:1,id:ballsOf(w.m,1)[0].id,details:{bat:4}});assert.equal(plan.reopen,true);applyPlan(w.db,w.m,plan,{reason:'x'});assert.equal(w.m.status,'live');assert.equal(w.m.innings[1].status,'live');
 const u=full([1,1,1,1,1,1],[4,1]);assert.equal(planEdit(u.m,{op:'outcome',inn:1,id:ballsOf(u.m,1)[0].id,details:{bat:6}}).ends,true);
});
test('who may edit: the match setting, and Admins only once there is a result',()=>{
 const w=play(mk(),[0,1,2,0,4,1,0,1]),id=n=>ballsOf(w.m)[n].id;
 assert.equal(editBlock(w.m,0,id(0)),'');assert.match(editBlock(w.m,0,id(7),{perm:'off'}),/switched off/);assert.match(editBlock(w.m,0,id(0),{perm:'over'}),/current over/);assert.equal(editBlock(w.m,0,id(6),{perm:'over'}),'');
 w.m.status='completed';assert.match(editBlock(w.m,0,id(7)),/Only an Admin/);assert.equal(editBlock(w.m,0,id(0),{admin:true}),'');assert.match(editBlock({...w.m,conflict:{}},0,id(0),{admin:true}),/Settle/);
});
test('the original, the reason and the person are kept; a changed score in between is noticed; no stale redo',()=>{
 const w=play(mk(),[0,1,2]);undoBall(w.db,w.m,'x');assert.ok(canRedo(w.m));const plan=planEdit(w.m,{op:'outcome',inn:0,id:ballsOf(w.m)[0].id,details:{bat:4}});
 assert.throws(()=>applyPlan(w.db,w.m,plan,{reason:' '}),/reason/);const row=applyPlan(w.db,w.m,plan,{reason:'Mis-tap',by:'s@x'});assert.equal(canRedo(w.m),false);
 assert.deepEqual([row.original.bat,row.revised.bat,row.reason,row.by,row.score.before,row.score.after],[0,4,'Mis-tap','s@x','1/0 (0.2)','5/0 (0.2)']);assert.equal(w.db.audit.at(-1),row);
 const p2=planEdit(w.m,{op:'remove',inn:0,id:ballsOf(w.m)[0].id});play(w,[1]);assert.throws(()=>applyPlan(w.db,w.m,p2,{reason:'x'}),/changed while/);
});
test('retired hurt and back again survive a correction before it',()=>{
 const w=play(mk(),[0,1,2]),inn=w.m.innings[0];retire(inn,{playerId:project(inn,w.m.rules).striker},w.m.rules);setPosition(inn,'striker',w.a[2]);play(w,[1,0,2]);
 fix(w,1,{op:'outcome',details:{bat:2}});const c=card(w.m);assert.equal(c.runs,7);assert.ok(c.batters[w.a[0]].retired);assert.ok(!c.batters[w.a[1]].retired);assert.deepEqual(new Set([c.s,c.n]),new Set([w.a[1],w.a[2]]));
});
test('sync: a ball put in the middle, a removed one and an undo + redo arrive in the right place on the other phone',()=>{
 const w=play(mk(),[0,1,2,0,4,1,0,1]),log=[];let ack={},seq=0;const send=()=>{const o=copy(diffOps(w.m,ack,seq));log.push(...o);ack=ackOps(ack,o);if(o.length)seq=o.at(-1).seq};send();
 const same=()=>assert.deepEqual(applyOps(log).innings[0],copy(w.m.innings[0].events));same();
 fix(w,2,{op:'add',where:'before',details:{bat:1}});send();same();fix(w,0,{op:'add',where:'before',details:{wide:1}});send();same();fix(w,4,{op:'remove'});send();same();fix(w,3,{op:'outcome',details:{bat:6}});send();same();
 const ev=w.m.innings[0].events,i=ev.findLastIndex(e=>e.type==='ball'),[gone]=ev.splice(i,1);send();same();ev.splice(i,0,gone);send();same();
});
test('sync: the other phone gets the new target when the first innings was corrected',()=>{
 const w=full([1,1,1,1,1,1],[1,0]),ops=diffOps(w.m,{},0);w.m.qmAck=ackOps({},ops);w.m.qmSeq=ops.at(-1).seq;const b=copy(w.m);
 applyPlan(w.db,w.m,planEdit(w.m,{op:'outcome',inn:0,id:ballsOf(w.m)[0].id,details:{bat:4}}),{reason:'x'});const all=[...ops,...diffOps(w.m,w.m.qmAck,w.m.qmSeq)],r=reconcile(b,toWire(all).map(x=>({seq:x.seq,op:x.op})));assert.equal(r.state,'behind');takeServer(b,r);assert.equal(b.innings[1].target,10);
});
test('league copy: a corrected ball (same number of balls) wins over the older copy',()=>{
 const w=play(mk(),[0,1,2]),st={};track(w.db,st,'2026-01-01T00:00:00Z');w.m.mt='2026-01-01T00:00:00Z';const old=copy(w.db);old.updatedAt='2026-01-03T00:00:00Z';fix(w,0,{op:'outcome',details:{bat:4}});track(w.db,st,'2026-01-02T00:00:00Z');w.db.updatedAt='2026-01-02T00:00:00Z';
 const j=mergeLeague(old,copy(w.db));assert.equal(project(j.db.matches[0].innings[0],w.m.rules).runs,7);assert.equal(j.conflicts.length,0);
});
test('random matches: any correction either is refused or gives a scorecard that adds up',()=>{
 let s=7,done=0;const rnd=n=>(s=(s*1103515245+12345)%2147483648)%n;
 for(let g=0;g<60;g++){
  const seq=Array.from({length:8+rnd(20)},()=>{const x=rnd(14);return x<8?x%5:x===8?{wide:1}:x===9?{noBall:1,bat:rnd(3)}:x===10?{out:'st'}:x===11?{out:'non'}:x===12?{legBye:1}:'swap'}),w=mk();
  try{play(w,seq)}catch{continue}
  for(let c=0;c<4;c++){const b=ballsOf(w.m);if(!b.length)break;const e=b[rnd(b.length)],op=['outcome','add','remove','ends'][rnd(4)],sc=[{bat:rnd(5)},{wide:1},{noBall:1,bat:1},{legBye:1},{wicket:{kind:'bowled',playerId:e.strikerId}}][rnd(5)],free=w.a.find(id=>!incomingBlock(w.m,0,e.id,id));
   const was=copy(w.m);let plan;try{plan=planEdit(w.m,{op,inn:0,id:e.id,details:sc,where:'before',incoming:free,scope:rnd(2)?'on':'ball',follow:!!rnd(3)})}catch{assert.deepEqual(copy(w.m),was);continue}
   assert.deepEqual(copy(w.m),was,'planning changes nothing');applyPlan(w.db,w.m,plan,{reason:'x'});done++;
   const p=project(w.m.innings[0],w.m.rules),sum=(o,f)=>Object.values(o).reduce((a,z)=>a+z[f],0),x=p.extras;assert.equal(sum(p.batters,'runs')+x.wide+x.noBall+x.bye+x.legBye+x.overthrow,p.runs);
   assert.equal(Object.values(p.batters).filter(z=>z.out).length,p.wickets,'one batter per wicket');if(p.striker)assert.notEqual(p.striker,p.nonStriker);
   let run=[];const evs=w.m.innings[0].events;evs.forEach((q,i)=>{if(q.type==='ball'){const r=project({...w.m.innings[0],events:evs.slice(0,i)},w.m.rules);assert.deepEqual([r.striker,r.nonStriker],[q.strikerId,q.nonStrikerId],`game ${g}: the two at the crease are the two on the ball`)}});
  }}
 assert.ok(done>80,String(done));
});
