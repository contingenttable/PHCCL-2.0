/* What a real season throws at the tournament: a side that does not turn up, a rained-off knockout, a side short of players, and points that are the same
   on the scorer's table and the public one. */
import test from 'node:test';import assert from 'node:assert/strict';
import {blank,team,player,match,project,standings,setPosition,record,emptyInnings,undoBall} from '../engine.js';
import {buildKnockout,resolveBracket,fixtureResult,pendingTies,setKnockoutWinner,setWalkover,undoWalkover,changingResult,newFixture,sideLabel} from '../tournament.js';
import {buildSnapshot,normalizeRow} from '../snapshot.js';
import {pointsTable} from '../public-table.js';
import {buildScheduleSnapshot,scheduleOf,SCHEDULE_ID} from '../cloud.js';
import {standings as apiStandings} from '../api/_shape.js';

const RULES={ballsPerOver:6,maxWickets:10};
function world(n,groups=1,points={win:2,tie:1,noResult:1}){
 const db=blank();for(let i=0;i<n;i++){const t=team(db,'Team '+(i+1));for(let k=0;k<11;k++){const p=player(db,`P${i}-${k}`,t.id);t.roster=[...new Set([...t.roster,p.id||p])]}}
 const ids=db.teams.map(t=>t.id),t={id:'T',name:'Cup',teamIds:ids,points,groups:[]};
 if(groups>1)t.groups=Array.from({length:groups},(_,g)=>({id:'g'+g,name:'Group '+'ABCD'[g],teamIds:ids.filter((_,i)=>i%groups===g)}));
 db.tournaments.push(t);return {db,t,ids};
}
/* runs off the first ball of each side */
function play(db,f,ra,rb,extra={}){
 const m=match(db,f.home,f.away,2,RULES);m.tournamentId='T';m.stage=f.stage;f.matchId=m.id;f.status='played';
 [ra,rb].forEach((r,i)=>{const inn=i?emptyInnings(f.away,f.home):m.innings[0];if(i){inn.target=ra+1;m.innings.push(inn)}
  const sq=id=>db.teams.find(x=>x.id===id).roster;setPosition(inn,'striker',sq(inn.batting)[0],m);setPosition(inn,'nonStriker',sq(inn.batting)[1],m);setPosition(inn,'bowler',sq(inn.bowling)[0],m);
  record(inn,{bat:r},{...RULES,maxBalls:12});inn.status='completed'});
 m.status='completed';Object.assign(m,extra);return m;
}
const fx=(home,away,x={})=>{const f=newFixture({id:'T'},{home,away,stage:'group'});return Object.assign(f,x)};
const rowsOf=db=>db.matches.map(m=>normalizeRow({id:m.id,updated_at:'2027-01-10T00:00:00Z',score_snapshot:JSON.parse(JSON.stringify(buildSnapshot(m,db,project)))}));
const plan=db=>scheduleOf([{id:SCHEDULE_ID,score_snapshot:JSON.parse(JSON.stringify(buildScheduleSnapshot(db)))}]);
const brief=t=>t.map(r=>[r.name||r.id,r.p,r.w,r.l,r.pts,+r.nrr.toFixed(3)]);
const same=(db,names)=>{const p=plan(db).tournaments.find(x=>x.name==='Cup')||{};
 assert.deepEqual(brief(pointsTable(rowsOf(db),names,{points:p.points,walkovers:p.wo})),brief(standings(db,'T').map(r=>({...r,name:db.teams.find(t=>t.id===r.id).name}))))};

test('a walkover gives a win and its points, never run rate, on the scorer and the public table alike',()=>{
 const {db,ids}=world(3);db.fixtures.push(fx(ids[0],ids[1]),fx(ids[1],ids[2]),fx(ids[0],ids[2]));
 play(db,db.fixtures[0],4,2);
 assert.throws(()=>setWalkover(db,db.fixtures[0].id,ids[0],'x'),/before the match starts/);
 assert.throws(()=>setWalkover(db,db.fixtures[1].id,ids[0],'x'),/one of the two/);assert.throws(()=>setWalkover(db,db.fixtures[1].id,ids[2],' '),/Reason/);
 const before=standings(db,'T').find(r=>r.id===ids[1]).nrr;
 setWalkover(db,db.fixtures[1].id,ids[2],'Did not turn up');
 const s=Object.fromEntries(standings(db,'T').map(r=>[r.id,r]));
 assert.deepEqual([s[ids[2]].p,s[ids[2]].w,s[ids[2]].pts,s[ids[2]].nrr],[1,1,2,0]);assert.deepEqual([s[ids[1]].p,s[ids[1]].l,s[ids[1]].pts,s[ids[1]].nrr],[2,2,0,before]);
 same(db,db.teams.map(t=>t.name));
 undoWalkover(db,db.fixtures[1].id);assert.equal(db.fixtures[1].status,'scheduled');assert.equal(standings(db,'T').find(r=>r.id===ids[2]).p,0);
});
test('a knockout walkover sends the team on, and can be removed until the next match starts',()=>{
 const {db,t,ids}=world(4);const ko=buildKnockout(t,{size:4});db.fixtures.push(...ko);
 const [a,b,f]=[...ko.filter(x=>x.stage==='sf'),ko.find(x=>x.stage==='final')];Object.assign(a,{home:ids[0],away:ids[3],homeFrom:null,awayFrom:null});Object.assign(b,{home:ids[1],away:ids[2],homeFrom:null,awayFrom:null});
 setWalkover(db,a.id,ids[3],'No show');resolveBracket(db,t);assert.equal(f.home,ids[3]);
 undoWalkover(db,a.id);assert.ok(!f.home);assert.equal(fixtureResult(db,a),null);
 setWalkover(db,a.id,ids[0],'No show');play(db,b,4,2);resolveBracket(db,t);play(db,f,1,2);
 assert.throws(()=>undoWalkover(db,a.id),/already started/);
});
test('a rained-off knockout asks who goes through; reopening it takes that back',()=>{
 const {db,t,ids}=world(4);const ko=buildKnockout(t,{size:4});db.fixtures.push(...ko);const a=ko.find(x=>x.stage==='sf'),f=ko.find(x=>x.stage==='final');Object.assign(a,{home:ids[0],away:ids[3]});
 const m=play(db,a,4,2,{status:'no_result',result:'No result · rain'});
 assert.deepEqual(pendingTies(db,t).map(x=>x.id),[a.id]);setKnockoutWinner(db,a.id,ids[0],'Higher in the league');resolveBracket(db,t);assert.equal(f.home,ids[0]);assert.equal(pendingTies(db,t).length,0);
 changingResult(db,()=>{m.status='live';a.status='live';delete a.winner});assert.ok(!f.home);
});
test('no two teams of one group meet in the first knockout round, and both can only meet again in the final',()=>{
 for(const [n,g,size] of [[8,2,4],[8,2,8],[17,4,8]]){
  const {t}=world(n,g),ko=buildKnockout(t,{size}),first=ko.filter(f=>f.homeFrom.type==='rank');
  assert.equal(first.length,size/2);assert.equal(new Set(first.flatMap(f=>[f.homeFrom,f.awayFrom]).map(x=>x.groupId+x.rank)).size,size);
  for(const f of first){assert.notEqual(f.homeFrom.groupId,f.awayFrom.groupId);assert.ok(f.homeFrom.rank<f.awayFrom.rank)}
 }
 assert.ok(buildKnockout(world(6).t,{size:4}).some(f=>f.homeFrom.type==='seed'));                      // no groups: overall seeding, as before
 assert.ok(buildKnockout(world(9,3).t,{size:8}).some(f=>f.homeFrom.type==='seed'));                    // a shape without a cross table
});
test('a side with no batters left is all out: its full overs count for net run rate, until a ball is taken back',()=>{
 const {db,ids}=world(2);db.fixtures.push(fx(ids[0],ids[1]));const m=play(db,db.fixtures[0],2,3);
 const free=standings(db,'T').find(r=>r.id===ids[0]).nrr;m.innings[0].allOut=true;
 const out=standings(db,'T').find(r=>r.id===ids[0]).nrr;assert.ok(out<free);assert.equal(out,2/2-3/(1/6));
 same(db,db.teams.map(t=>t.name));
 m.innings[1].events=m.innings[1].events.filter(e=>e.type!=='ball');undoBall(db,m,'wrong');assert.ok(!m.innings[0].allOut);
});
test('the public table follows the tournament: its own points, no result after some balls, no knockout matches',()=>{
 const {db,ids}=world(3,1,{win:3,tie:2,noResult:0});db.fixtures.push(fx(ids[0],ids[1]),fx(ids[1],ids[2]),fx(ids[0],ids[2]),{...fx(ids[0],ids[1]),stage:'final'});
 play(db,db.fixtures[0],4,2);play(db,db.fixtures[1],3,3);play(db,db.fixtures[2],6,1,{status:'no_result',result:'No result · rain'});play(db,db.fixtures[3],1,6);
 same(db,db.teams.map(t=>t.name));
 const api=apiStandings(rowsOf(db),'Cup',plan(db));assert.match(JSON.stringify(api),/Win 3, tie 2, no result 0/);
});
test('season 2: quarter-finals, semi-finals, third place and final pair up as the organisers published them',()=>{
 const {t}=world(17,4),ko=buildKnockout(t,{size:8,thirdPlace:true}),n=(f,s)=>sideLabel(f,s,ko);
 assert.deepEqual(ko.map(f=>[f.label,n(f,'home'),n(f,'away')]).sort((a,b)=>a[0]<b[0]?-1:1),[
  ['Final','Winner of Semi-final 1','Winner of Semi-final 2'],
  ['Quarter-final 1','Winner of Group A','Runner-up of Group C'],['Quarter-final 2','Winner of Group B','Runner-up of Group D'],
  ['Quarter-final 3','Winner of Group C','Runner-up of Group A'],['Quarter-final 4','Winner of Group D','Runner-up of Group B'],
  ['Semi-final 1','Winner of Quarter-final 1','Winner of Quarter-final 2'],['Semi-final 2','Winner of Quarter-final 3','Winner of Quarter-final 4'],
  ['Third place','Loser of Semi-final 1','Loser of Semi-final 2']]);
});
