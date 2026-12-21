import test from 'node:test';import assert from 'node:assert/strict';
import {topPerformer,dayHighlights} from '../highlights.js';
const snap={innings:[{batting:'A',batters:[{name:'X',runs:50,balls:20,fours:4,sixes:3},{name:'Y',runs:10,balls:9,fours:0,sixes:0}],bowlers:[{name:'P',balls:12,runs:10,wickets:1}]},{batting:'B',batters:[{name:'Z',runs:30,balls:25,fours:2,sixes:1}],bowlers:[{name:'Q',balls:18,runs:14,wickets:3}]}]};
test('top performer picks best contribution',()=>{const t=topPerformer(snap);assert.ok(t.name&&t.line);assert.equal(t.name,'Q');const bat=topPerformer({innings:[snap.innings[0]]});assert.equal(bat.name,'X')});
test('day highlights',()=>{const h=dayHighlights([{id:'1',snap}]);assert.equal(h.bat.name,'X');assert.equal(h.bowl.name,'Q');assert.equal(h.sixes.team,'A')});
test('empty is null',()=>{assert.equal(dayHighlights([]),null);assert.equal(topPerformer({innings:[]}),null)});
