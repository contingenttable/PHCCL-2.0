import test from 'node:test';
import assert from 'node:assert/strict';
import {demoDb} from '../demo.js';
import {project} from '../engine.js';
import {buildSnapshot,normalizeRow} from '../snapshot.js';
import {playerProfile} from '../insights.js';
import {cardProfile} from '../career.js';
import {playerPid} from '../pubid.js';
import {rate,cardHtml} from '../ultimate-card.js';

const db=demoDb(11);
const publish=()=>db.matches.slice().reverse().map(m=>normalizeRow({id:m.id,score_snapshot:JSON.parse(JSON.stringify(buildSnapshot(m,db,project)))}));
const roster=()=>db.teams.flatMap(t=>t.roster.map(id=>db.players.find(p=>p.id===id)).map(p=>({name:p.name,team:t.name,pid:playerPid(p)})));

test('the public card gives every player the same rating as the studio card',()=>{
 const rows=publish();let played=0;
 for(const p of db.players){
  const own=playerProfile(db,p.id),pub=cardProfile(rows,p.name,roster(),{role:p.role});
  if(own.matches)played++;
  for(const k of['matches','inns','runs','balls','wickets','catches','stumpings','runOuts','mvp','pom','ducks','thirties','fifties','threeW'])assert.equal(pub[k],own[k],`${p.name} ${k}`);
  assert.deepEqual(rate(pub),rate(own),p.name);
 }
 assert.ok(played>10);
});
test('two players with one name each get their own card',()=>{
 const [a,b]=[db.teams[0],db.teams[1]].map(t=>db.players.find(p=>p.id===t.roster[0])),was=b.name;b.name=a.name;
 try{const rows=publish();for(const p of[a,b]){const own=playerProfile(db,p.id),pub=cardProfile(rows,`${p.name}~${playerPid(p)}`,roster(),{role:p.role});
  assert.equal(pub.name,p.name);assert.equal(pub.runs,own.runs);assert.equal(pub.pom,own.pom);assert.deepEqual(rate(pub),rate(own))}}
 finally{b.name=was}
});
test('a match published before dot balls and fielding were sent still makes a card',()=>{
 const rows=publish();for(const {snap} of rows){delete snap.pomPid;for(const i of snap.innings){delete i.fld;for(const b of i.bowlers)delete b.dots}}
 const r=rate(cardProfile(rows,db.players[0].name,roster()));assert.ok(Number.isFinite(r.ovr)&&r.attrs.every(x=>Number.isFinite(x.v)));
});
test('a player yet to play gets a Rookie card, and private fields never reach the public card',()=>{
 const p=db.players[0],old={...p};Object.assign(p,{legalName:'SECRET-LEGAL',phone:'SECRET-PHONE',photo:'data:image/png;base64,SECRETPHOTO'});
 try{const rows=publish();assert.ok(!JSON.stringify(rows).includes('SECRET'));
  const card=cardProfile(rows,p.name,roster(),{team:'T'});assert.ok(!cardHtml(card,rate(card)).includes('SECRET'));
  assert.equal(rate(cardProfile([],'New Player',[],{role:'Bowler'})).rookie,true)}
 finally{for(const k of Object.keys(p))if(!(k in old))delete p[k];Object.assign(p,old)}
});
