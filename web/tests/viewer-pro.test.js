import test from 'node:test';import assert from 'node:assert/strict';
globalThis.localStorage??={getItem:()=>null,setItem(){},removeItem(){}};
const {S}=await import('../state.js');const {demoDb}=await import('../demo.js');const V=await import('../viewer.js');
S.db=demoDb(11);S.pub.q='';S.pub.tab='bat';
test('live page shows arena pulse and chase chips',()=>{const h=V.live();assert.match(h,/class="vpulse"/);assert.match(h,/lc-chips/);assert.match(h,/lc-prog/)});
test('recent page has records, search and filters results',()=>{let h=V.recent();assert.match(h,/vrec/);assert.match(h,/data-input="resultQ"/);const n=(h.match(/class="vrow/g)||[]).length;assert.ok(n>1);
 S.pub.q=S.db.teams[0].name;const m=(V.recent().match(/class="vrow/g)||[]).length;assert.ok(m>0&&m<=n);
 S.pub.q='zzzqq';assert.match(V.recent(),/No match found/);S.pub.q='"><img src=x onerror=1>';assert.ok(!V.recent().includes('<img src=x'));S.pub.q=''});
test('stats page has podium and records on every leaderboard tab',()=>{for(const t of ['bat','bowl','six','team']){S.pub.tab=t;const h=V.stats();assert.match(h,/vrec/);if(t!=='team')assert.match(h,/vpod/)}});
