import test from 'node:test';import assert from 'node:assert/strict';
globalThis.localStorage??={getItem:()=>null,setItem(){},removeItem(){}};
const {S}=await import('../state.js');const {demoDb}=await import('../demo.js');const {playerDirectory}=await import('../directory.js');
const reset=()=>{S.db=demoDb(11);Object.assign(S.ui,{playerQ:'',playerTeam:'all',playerRole:'all',playerSort:'name',playerView:'grid'})};
const count=h=>(h.match(/class="pcd[ "]/g)||[]).length;
test('directory lists every player, without the old pulse / spotlight clutter',()=>{reset();const h=playerDirectory();assert.equal(count(h),S.db.players.length);assert.ok(!/dp-pulse|dp-spots/.test(h))});
test('search matches name and team; no match shows empty state',()=>{reset();S.ui.playerQ=S.db.teams[0].name.slice(0,4);assert.ok(count(playerDirectory())>0);S.ui.playerQ='zzzzqq';const h=playerDirectory();assert.equal(count(h),0);assert.match(h,/No players match/)});
test('team filter + sort by runs gives rank badges and medals',()=>{reset();S.ui.playerTeam=S.db.teams[0].id;S.ui.playerSort='runs';const h=playerDirectory();assert.equal(count(h),S.db.teams[0].roster.length);assert.match(h,/medal m1/)});
test('list view renders rows; hostile query is escaped',()=>{reset();S.ui.playerView='list';assert.match(playerDirectory(),/class="pdir-list"/);S.ui.playerQ='"><img src=x onerror=1>';assert.ok(!playerDirectory().includes('<img src=x'))});
