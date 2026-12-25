import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
globalThis.localStorage??={getItem:()=>null,setItem(){},removeItem(){}};globalThis.PHCCL_PUBLIC_CLOUD??={};
const {S}=await import('../state.js'),{demoDb}=await import('../demo.js'),V=await import('../views.js'),{bowlersFirst}=await import('../sheets.js'),{wideEvent}=await import('../qm-config.js');
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
test('the two batters and the bowler sit with the run keys, once', () => {
  S.db=demoDb(11);S.selected=S.db.matches.find(m=>m.status!=='completed').id;const h=V.score();
  assert.equal(h.split('class="oncrease"').length,2);assert.ok(h.indexOf('class="oncrease"')>h.indexOf('class="col dock"')&&h.indexOf('class="oncrease"')<h.indexOf('class="keypad'));
});
test('choosing a bowler: bowling today, bowlers, all-rounders, others, and those who cannot last', () => {
  const role={a:'Batter',b:'Bowler',c:'All-rounder',d:'Bowler',e:'Batter'};
  assert.deepEqual(bowlersFirst([{id:'a'},{id:'d',disabled:true,today:true},{id:'c'},{id:'b'},{id:'e',today:true}],id=>role[id]).map(x=>x.id),['e','b','c','a','d']);
});
test('extras use the penalty set for the match', () => {
  assert.deepEqual(wideEvent({wideRuns:2},0),{wide:2,completed:0});
  assert.ok(!/extrasSheet\([^,()]+\)/.test(app),'every extras sheet is given the match rules');
});
test('match page: the tabs come straight after the match box, the LED choice is under More actions', () => {
  S.db=demoDb(11);S.ui.matchTab='summary';const h=V.match(S.db.matches[0].id),led=h.indexOf('data-act="ledview"');
  assert.ok(led>h.indexOf('class="mh-more"')&&led<h.indexOf('</details>'));
});
