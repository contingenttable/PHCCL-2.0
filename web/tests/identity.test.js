import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,team,player,updatePlayer,splitPlayer,teamsOf,project,match,record} from '../engine.js';

test('same name in two teams = two different players (the Vikash bug)',()=>{
 const db=blank();const a=team(db,'Khaata Warriors',['Vikash','Aman']),b=team(db,'Yellow Lions',['Vikash','Ravi']);
 assert.notEqual(a.roster[0],b.roster[0]);assert.equal(db.players.filter(p=>p.name==='Vikash').length,2);
 assert.equal(teamsOf(db,a.roster[0]).length,1)});
test('same name twice inside ONE team is still one person',()=>{
 const db=blank();const a=team(db,'A',['Raj','raj ','RAJ']);assert.equal(a.roster.length,1)});
test('a free player (no team) is reused when a team adds that name',()=>{
 const db=blank();const id=player(db,'Free Guy');const t=team(db,'T',['Free Guy']);assert.equal(t.roster[0],id)});
test('same-name rename inside one team is blocked, across teams allowed',()=>{
 const db=blank();const a=team(db,'A',['Raj','Sam']),b=team(db,'B',['Tom']);
 assert.throws(()=>updatePlayer(db,a.roster[1],{name:'Raj'}),/same team/);
 assert.doesNotThrow(()=>updatePlayer(db,b.roster[0],{name:'Raj'}))});
test('email: validated, lower-cased, unique',()=>{
 const db=blank();const a=team(db,'A',['Raj','Sam']);
 updatePlayer(db,a.roster[0],{email:'  Raj@Example.COM '});assert.equal(db.players[0].email,'raj@example.com');
 assert.throws(()=>updatePlayer(db,a.roster[1],{email:'raj@example.com'}),/already linked to Raj/);
 assert.throws(()=>updatePlayer(db,a.roster[1],{email:'not-an-email'}),/valid e-mail/);
 updatePlayer(db,a.roster[0],{email:''});assert.equal(db.players[0].email,'')});
test('splitPlayer separates a shared record and moves that team\'s history',()=>{
 const db=blank();const a=team(db,'A',['Vik','A2']),b=team(db,'B',['B1','B2']);
 const v=a.roster[0];b.roster.push(v);                       // legacy data: one record in two teams
 const m=match(db,a.id,b.id,5);const inn=m.innings[0];       // A bats
 inn.events.push({id:'1',type:'set_batter',position:'striker',playerId:v},{id:'2',type:'set_batter',position:'nonStriker',playerId:a.roster[1]},{id:'3',type:'set_bowler',position:'bowler',playerId:b.roster[0]});
 record(inn,{bat:4},m.rules);
 const out=splitPlayer(db,v,b.id);                           // B keeps the original; A gets a new Vik
 assert.equal(out.length,1);assert.notEqual(out[0].playerId,v);
 assert.ok(a.roster.includes(out[0].playerId)&&!a.roster.includes(v));assert.ok(b.roster.includes(v)&&!b.roster.includes(out[0].playerId));
 const p=project(inn,m.rules);assert.equal(p.batters[out[0].playerId].runs,4);assert.equal(p.batters[v],undefined)});
test('splitPlayer refuses single-team players',()=>{const db=blank();const a=team(db,'A',['X']);assert.throws(()=>splitPlayer(db,a.roster[0],a.id),/only in one team/)});

import {readFileSync as _rf} from 'node:fs';
test('player accounts read teams through the league directory (migration 015) and the UI marks their own team',()=>{
  const rd=f=>_rf(new URL('../'+f,import.meta.url),'utf8');
  const sql=_rf(new URL('../../supabase/migrations/015_league_directory.sql',import.meta.url),'utf8');
  assert.match(sql,/phccl_league_directory\(\)/);
  assert.doesNotMatch(sql,/owner_email/,'directory must not expose owner e-mail');
  assert.match(rd('cloud.js'),/phccl_league_directory/);
  assert.match(rd('app.js'),/leagueDirectory\(\)/);
  assert.match(rd('views2.js'),/myteam-hero/);
  assert.match(rd('playercard.js'),/you-chip/);
  assert.ok(rd('index.html').indexOf('luxe-ultra.css')>rd('index.html').indexOf('luxe-max.css'));
});
