import test from 'node:test';import assert from 'node:assert/strict';
import {blank,team,match,player,record,setPosition,project} from '../engine.js';
import {leagueEmpty} from '../state.js';
function fresh(){let d=blank(),a=team(d,'Falcons',['Ravi','Aman']),b=team(d,'Warriors',['Vivek','Arun']);let m=match(d,a.id,b.id,5),i=m.innings[0];setPosition(i,'striker',a.roster[0]);setPosition(i,'nonStriker',a.roster[1]);setPosition(i,'bowler',b.roster[0]);return {d,a,b,m,i}}
test('reject match with unknown teams and invalid overs',()=>{let d=blank(),a=team(d,'A'),b=team(d,'B');assert.throws(()=>match(d,a.id,b.id,0),/Overs/);assert.throws(()=>match(d,'unknown',b.id,5),/registered/)});
test('reject duplicate team name',()=>{let d=blank();team(d,'Falcons');assert.throws(()=>team(d,' falcons '),/exists/)});
test('new player from scorer master is deduplicated',()=>{let {d}=fresh();let id=player(d,'  New Player  ');assert.equal(id,player(d,'new  player'))});
test('validate wickets belong to current batters',()=>{let {i,m}=fresh();assert.throws(()=>record(i,{wicket:{kind:'bowled',playerId:'stranger'}},m.rules),/on field/)});
test('no scorer changes after innings closed',()=>{let {i,a}=fresh();i.status='completed';assert.throws(()=>record(i,{bat:1},{ballsPerOver:6}),/ended/);assert.throws(()=>setPosition(i,'striker',a.roster[1]),/completed/)});
test('a wide is not legal; score persists under deterministic projection',()=>{let {i,m}=fresh();record(i,{wide:1,completed:0},m.rules);record(i,{bat:4},m.rules);let p=project(i,m.rules);assert.equal(p.balls,1);assert.equal(p.runs,5);assert.equal(p.extras.wide,1)});
test('empty league is detected for cloud hydrate',()=>{assert.equal(leagueEmpty(blank()),true);assert.equal(leagueEmpty(fresh().d),false)});
