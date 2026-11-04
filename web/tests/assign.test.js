import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,team,match,project,record,setPosition} from '../engine.js';
import {classify,stopsBroadcast,mayAssignOthers,buildSetup,applyAssignment,scoringBlock,matchTitle} from '../assign.js';

const mk=()=>{const db=blank();const a=team(db,'Alpha XI',['Ravi','Sam','Omar']),b=team(db,'Beta XI',['Kabir','Zed']);const m=match(db,a.id,b.id,6,{maxWickets:2});m.venue='Sector 21';m.toss={winner:b.id,elected:'bowl'};return {db,a,b,m}};
const ID='11111111-1111-1111-1111-111111111111';

test('classify maps every server message to an action',()=>{
 assert.equal(classify(Error('Another device is scoring this match right now. Take over…')).kind,'other-device');
 assert.equal(classify(Error('This match has no assigned scorer. Ask an Admin…')).kind,'unassigned');
 assert.equal(classify(Error('You are not the assigned scorer for this match')).kind,'not-assigned');
 assert.equal(classify(Error('The result is final and locked. Ask…')).kind,'final');
 assert.equal(classify(Error('This match was cancelled by an Admin')).kind,'cancelled');
 assert.equal(classify(Error('Your account is not a scorer')).kind,'no-role');
 assert.equal(classify(Error('Could not find the function public.phccl_publish_score')).kind,'missing-migration');
 assert.equal(classify(Error('boom')).kind,'other');
 assert.equal(classify(null).kind,'other');
});
test('which errors stop the broadcast',()=>{
 for(const k of ['other-device','not-assigned','final','cancelled','no-role','unassigned'])assert.ok(stopsBroadcast(k),k);
 for(const k of ['other','missing-migration','already'])assert.ok(!stopsBroadcast(k),k);
});
test('only Admin / Super Admin / Team Admin may name another scorer',()=>{
 assert.ok(mayAssignOthers(['admin']));assert.ok(mayAssignOthers(['player','team_admin']));assert.ok(mayAssignOthers(['super_admin']));
 assert.ok(!mayAssignOthers(['scorer']));assert.ok(!mayAssignOthers(['player']));assert.ok(!mayAssignOthers([]));assert.ok(!mayAssignOthers(undefined));
});
test('buildSetup carries teams, squads, overs, rules, toss and both id forms',()=>{
 const {db,a,b,m}=mk();a.cloudId='srv-a';
 const s=buildSetup(db,m);
 assert.equal(s.battingFirst.name,'Alpha XI');assert.deepEqual(s.battingFirst.players,['Ravi','Sam','Omar']);
 assert.equal(s.bowlingFirst.name,'Beta XI');assert.equal(s.overs,6);assert.equal(s.rules.maxWickets,2);assert.equal(s.venue,'Sector 21');
 assert.ok(s.teamIds.includes(a.id)&&s.teamIds.includes('srv-a')&&s.teamIds.includes(b.id));
 assert.equal(s.toss.winner,'second');assert.equal(s.toss.elected,'bowl');
 assert.equal(matchTitle(db,m),'Alpha XI v Beta XI');
 assert.ok(JSON.stringify(s).length<100000);
});
test('buildSetup refuses a match whose teams are gone',()=>{const {db,m}=mk();db.teams=[];assert.throws(()=>buildSetup(db,m),/teams are missing/)});
test('applyAssignment opens the match on a fresh device with the SERVER id and the same squads',()=>{
 const {db,m}=mk();const setup=buildSetup(db,m);
 const other=blank();
 const lm=applyAssignment(other,{match_id:ID,setup,overs:6},'s1@x.com');
 assert.equal(lm.id,ID);assert.equal(other.matches.length,1);assert.equal(lm.overs,6);assert.equal(lm.rules.maxWickets,2);assert.equal(lm.venue,'Sector 21');
 assert.equal(lm.scorerEmail,'s1@x.com');
 assert.equal(other.teams.map(t=>t.name).sort().join('|'),'Alpha XI|Beta XI');
 assert.equal(other.players.length,5);
 assert.equal(other.teams.find(t=>t.id===lm.innings[0].batting).name,'Alpha XI');
});
test('applied match can really be scored',()=>{
 const {db,m}=mk();const other=blank();const lm=applyAssignment(other,{match_id:ID,setup:buildSetup(db,m)},'s1@x.com');
 const inn=lm.innings[0],bat=other.teams.find(t=>t.id===inn.batting).roster,bowl=other.teams.find(t=>t.id===inn.bowling).roster;
 setPosition(inn,'striker',bat[0]);setPosition(inn,'nonStriker',bat[1]);setPosition(inn,'bowler',bowl[0]);
 record(inn,{bat:4},lm.rules);assert.equal(project(inn,lm.rules).runs,4);
});
test('applyAssignment is idempotent and reuses existing teams/players by name',()=>{
 const {db,m}=mk();const setup=buildSetup(db,m);const other=blank();
 team(other,'Alpha XI',['Ravi']);
 const a=applyAssignment(other,{match_id:ID,setup},'s1@x.com'),b=applyAssignment(other,{match_id:ID,setup},'s1@x.com');
 assert.equal(a,b);assert.equal(other.matches.length,1);assert.equal(other.teams.length,2);
 assert.equal(other.players.filter(p=>p.name==='Ravi').length,1);
 assert.equal(other.teams.find(t=>t.name==='Alpha XI').roster.length,3);
});
test('applyAssignment rejects bad ids and rows without setup',()=>{
 assert.throws(()=>applyAssignment(blank(),{match_id:'nope',setup:{}}),/Invalid match id/);
 assert.throws(()=>applyAssignment(blank(),{match_id:ID,setup:{}}),/without team details/);
 assert.throws(()=>applyAssignment(blank(),{match_id:ID}),/without team details/);
});
test('setup text is clipped so a hostile row cannot flood the device',()=>{
 const other=blank();const long='x'.repeat(500);
 const lm=applyAssignment(other,{match_id:ID,setup:{battingFirst:{id:'a',name:long,players:['P1','P2']},bowlingFirst:{id:'b',name:'B',players:['Q1']},overs:5,venue:long}});
 assert.ok(other.teams[0].name.length<=60||other.teams[1].name.length<=60);assert.ok(lm.venue.length<=80);
});
test('scoringBlock: assigned scorer and admins pass, others are told who has it',()=>{
 const m={scorerEmail:'S1@x.com'};
 assert.equal(scoringBlock(m,'s1@x.com',['scorer']),'');
 assert.equal(scoringBlock(m,'other@x.com',['admin']),'');
 assert.equal(scoringBlock(m,'other@x.com',['super_admin']),'');
 assert.match(scoringBlock(m,'other@x.com',['scorer','team_admin']),/assigned to S1@x.com/);
 assert.equal(scoringBlock({},'a@x.com',['scorer']),'');
 assert.equal(scoringBlock(null,'a@x.com',['scorer']),'');
});
