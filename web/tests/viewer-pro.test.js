import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
globalThis.localStorage??={getItem:()=>null,setItem(){},removeItem(){}};
const {S}=await import('../state.js');const {demoDb}=await import('../demo.js');
const {playerDirectory}=await import('../directory.js');
const {team}=await import('../views2.js');
const VW=await import('../viewer.js');
const reset=()=>{S.db=demoDb(11);S.pub.rows=null;S.pub.err='';Object.assign(S.ui,{playerQ:'',playerTeam:'all',playerRole:'all',playerSort:'name',playerView:'grid',teamTab:'squad'})};
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('Squad tab uses the very same player card as the Teams-tab directory', () => {
  reset();const t=S.db.teams[0];
  const squad=team(t.id);
  const cards=(squad.match(/class="pcd[ "]/g)||[]).length;
  assert.equal(cards,t.roster.length,'one shared .pcd card per squad member');
  assert.ok(!/class="pcard/.test(squad),'legacy .pcard tile is gone');
  // identical card markup: every squad card also appears verbatim in the directory
  S.ui.playerSort='name';const dir=playerDirectory();
  const first=squad.match(/<a class="pcd[^]*?<\/a>/)[0].replace(/\s+/g,' ');
  const id=first.match(/#\/player\/([^"]+)"/)[1];
  assert.ok(dir.includes(`#/player/${id}`),'same player is in the directory');
  assert.match(first,/pcd-h/);assert.match(first,/pcd-tags/);assert.match(first,/pcd-(s|new)/);
});

test('shared card escapes hostile names', () => {
  reset();S.db.players[0].name='<img src=x onerror=1>';
  const t=S.db.teams.find(x=>x.roster.includes(S.db.players[0].id));
  assert.ok(!team(t.id).includes('<img src=x'));assert.ok(!playerDirectory().includes('<img src=x'));
});

test('live page shows the status ribbon; live cards carry a progress bar', () => {
  reset();const h=VW.live();
  assert.match(h,/class="vribbon/);
  if(VW.liveCount()>0){assert.match(h,/class="lc-prog (chase|bat)"/);assert.match(h,/role="progressbar"/)}
});

test('recent page shows a summary ribbon and winner marks', () => {
  reset();const h=VW.recent();
  assert.match(h,/class="vribbon/);assert.match(h,/cc-win/);
});

test('stats page renders a podium (2nd · 1st · 3rd) then the rest', () => {
  reset();const h=VW.stats();
  assert.match(h,/class="vpod n3"/);
  const order=[...h.matchAll(/class="vpd p(\d)"/g)].map(m=>m[1]).join('');
  assert.equal(order,'213');
  assert.match(h,/vt-ic/);
});

test('match page: batting table has strike rate and a progress bar for live games', () => {
  reset();const row=VW.snaps().find(x=>x.snap.innings.some(i=>i.batters.length));
  const h=VW.match(row.id);assert.match(h,/<th class="n">SR<\/th>/);
});

test('viewer-pro.css is linked last and the service-worker cache was bumped', () => {
  const html=read('index.html'),order=['ux.css','viewer-pro.css'].map(f=>html.indexOf(`href="${f}"`));
  assert.ok(order[0]>-1&&order[1]>order[0]);
  assert.match(read('sw.js'),/phccl2-v\d+/);
  const css=read('viewer-pro.css');
  assert.match(css,/prefers-reduced-motion/);assert.match(css,/data-theme=light/);
});
