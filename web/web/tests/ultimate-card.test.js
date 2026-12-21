import test from 'node:test';
import assert from 'node:assert/strict';
import {rate,tierOf,TIERS,cardHtml} from '../ultimate-card.js';

const star={matches:12,runs:640,balls:380,average:58,strikeRate:168,boundaryPct:62,inns:12,fifties:5,hundreds:1,thirties:3,ducks:0,wickets:14,threeW:2,bowlAvg:14,bowlingBalls:96,bowlingRuns:110,dotPct:48,catches:6,stumpings:0,runOuts:2,mvp:210,pom:3,role:'All-rounder',name:'Star',teams:[]};

test('a player with no matches is an unrated bronze Rookie',()=>{
  const r=rate({matches:0,name:'New'});
  assert.equal(r.rookie,true);assert.equal(r.ovr,50);assert.equal(r.tier.k,'bronze');
  assert.ok(r.attrs.every(a=>a.v>=40&&a.v<=99));
});
test('ratings are bounded, deterministic and monotonic with performance',()=>{
  const a=rate(star),b=rate({...star,runs:1200,average:90,wickets:40,mvp:400,pom:6});
  assert.deepEqual(a,rate(star));
  assert.ok(a.ovr>=45&&a.ovr<=99&&b.ovr<=99);assert.ok(b.ovr>=a.ovr);
  assert.equal(a.attrs.length,6);
});
test('garbage / missing numbers never produce NaN',()=>{
  const r=rate({matches:3,average:null,strikeRate:undefined,runs:'x',bowlAvg:NaN});
  assert.ok(Number.isFinite(r.ovr));assert.ok(r.attrs.every(a=>Number.isFinite(a.v)));
});
test('tier boundaries',()=>{
  assert.equal(tierOf(59).k,'bronze');assert.equal(tierOf(60).k,'silver');assert.equal(tierOf(70).k,'gold');assert.equal(tierOf(80).k,'elite');assert.equal(tierOf(90).k,'legend');
  assert.deepEqual(TIERS.map(t=>t.min),[90,80,70,60,0]);
});
test('card markup escapes the player name',()=>{
  const html=cardHtml({name:'<img src=x onerror=1>',teams:[],matches:0,role:'Player'},rate({matches:0}));
  assert.ok(!html.includes('<img src=x'));assert.match(html,/&lt;img/);
});
