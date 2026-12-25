import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();globalThis.PHCCL_PUBLIC_CLOUD={url:'https://x.supabase.co',key:'k'};
const dom=new JSDOM('<!doctype html><body></body>');
for(const k of['window','document','navigator'])try{Object.defineProperty(globalThis,k,{value:dom.window[k]??dom.window,configurable:true})}catch{}
globalThis.location=new URL('https://site.test/');
const {S}=await import('../state.js'),VW=await import('../viewer.js'),{tr}=await import('../i18n.js'),{pubUrl}=await import('../qr-share.js');
const {buildScheduleSnapshot,scheduleOf,SCHEDULE_ID}=await import('../cloud.js');
const {fixtureRow,findShared}=await import('../api/_schedule.js'),{cardModel,describe}=await import('../api/_card.js');

const p2=n=>String(n).padStart(2,'0'),uid=n=>`cccccccc-0000-4000-8000-${String(n).padStart(12,'0')}`;
const league=(n=28,logo='')=>({players:[],matches:[],tournaments:[{id:'u1',name:'Season 2'}],teams:Array.from({length:17},(_,i)=>({id:'t'+i,name:'Team '+String.fromCharCode(65+i),roster:[],logo})),
 fixtures:Array.from({length:n},(_,i)=>({id:uid(i),tournamentId:'u1',home:'t'+i%17,away:'t'+(i+1)%17,status:'scheduled',startsAt:`2099-01-${p2(1+Math.floor(i/3))} ${p2(9+i%3*2)}:00`,venue:'Park',matchId:null}))});
const show=(snap)=>{S.db={players:[],teams:[],tournaments:[],fixtures:[],matches:[]};S.pub.rows=[];S.pub.err='';S.pub.at=Date.now();S.pub.viewerTab='live';S.pub.schedule=scheduleOf([{id:SCHEDULE_ID,score_snapshot:snap,updated_at:snap.updatedAt}])};
const count=(h,re)=>(h.match(re)||[]).length;

test('every fixture is published and shown, not just the first 20',()=>{
 const s=buildScheduleSnapshot(league());assert.equal(s.items.length,28);show(s);
 assert.equal(count(VW.live(),/class="mc-hit"/g),28);
});
test('team logos never push the list over the database limit of 300,000 bytes',()=>{
 const s=buildScheduleSnapshot(league(60,'data:image/jpeg;base64,'+'A'.repeat(60000)));
 assert.equal(s.items.length,60);assert.ok(Buffer.byteLength(JSON.stringify(s,null,1))<300000);
 assert.ok(s.teams.some(t=>t.logo)&&s.teams.some(t=>!t.logo));
 show(s);assert.match(S.pub.schedule.items[0].homeLogo||S.pub.schedule.items[0].awayLogo,/^data:image/);
});
test('one heading per day in playing order; the shared ground is said once; undated then postponed come last',()=>{
 const d=league(7);d.fixtures[6].startsAt='';d.fixtures[0].status='postponed';show(buildScheduleSnapshot(d));
 const g=VW.dayGroups(S.pub.schedule.items);assert.deepEqual(g.map(x=>x.items.length),[2,3,1,1]);assert.deepEqual(g.slice(2).map(x=>x.k),['y','z']);
 const h=VW.live();assert.equal(count(h,/class="vday-h"/g),4);assert.equal(count(h,/<small><span>Season 2<\/span><span>Park<\/span><\/small>/g),3);
});
test('My teams shows only followed teams, and is off until a team is followed',()=>{
 show(buildScheduleSnapshot(league()));assert.equal(VW.toggleMine(),null);
 VW.toggleFollow('Team A');assert.equal(VW.toggleMine(),true);
 const h=VW.live(),n=count(h,/class="mc-hit"/g);assert.ok(n>0&&n<28);assert.equal(count(h,/data-act="vfollow"/g),17);
 VW.toggleFollow('Team A');assert.equal(VW.mineOnly(),false);assert.equal(count(VW.live(),/class="mc-hit"/g),28);
});
test('the status pill says Live only while a match is live',()=>{
 show(buildScheduleSnapshot(league(2)));assert.match(VW.live(),/data-state="idle"><i><\/i><em>Updated/);assert.doesNotMatch(VW.PAGES.fixture(uid(0)),/class="chip live"/);
});
test('a fixture link has a preview with both teams, and still opens after its match is made',async()=>{
 assert.equal(pubUrl('fixture',uid(0)),`https://site.test/m/${uid(0)}`);
 const d=league(2),s=buildScheduleSnapshot(d),m=cardModel(fixtureRow(s,uid(0))),x=describe(m);
 assert.equal(m.state,'UPCOMING');assert.match(x.title,/Team A vs Team B/);assert.match(x.description,/1 Jan 2099 · 9:00 am IST · Season 2 · Park/);
 assert.equal(fixtureRow(s,'nope'),null);
 const id='dddddddd-0000-4000-8000-000000000001';d.fixtures[0].matchId=id;const s2=buildScheduleSnapshot(d);assert.equal(s2.moved[uid(0)],id);
 const real=globalThis.fetch,rows={[SCHEDULE_ID]:{id:SCHEDULE_ID,score_snapshot:s2,updated_at:'x'},[id]:{id,score_snapshot:{teamA:'Team A',teamB:'Team B',innings:[]},updated_at:'y'}};
 globalThis.fetch=async u=>{const r=rows[/id=eq\.([^&]+)/.exec(u)[1]];return new Response(JSON.stringify(r?[r]:[]))};
 try{
  assert.deepEqual([(await findShared(uid(0))).kind,(await findShared(uid(0))).row.id],['match',id]);
  assert.equal((await findShared(uid(1))).kind,'fixture');assert.equal(await findShared(SCHEDULE_ID),null);assert.equal(await findShared('missing'),null);
 }finally{globalThis.fetch=real}
 show(s2);S.pub.rows=[rows[id]];assert.match(VW.PAGES.fixture(uid(0)),/Team A/);assert.doesNotMatch(VW.PAGES.led(uid(0)),/Match not found/);
});
test('Hindi dates on fixtures',()=>{
 assert.equal(tr('Sat, 9 Jan','hi'),'शनिवार, 9 जनवरी');assert.equal(tr('Sat, 9 Jan · 11:00 am','hi'),'शनिवार, 9 जनवरी · सुबह 11 बजे');
});
test('the preview picture is a real picture, for a fixture and for an unknown link',async()=>{
 const og=(await import('../api/og.js')).default,s=buildScheduleSnapshot(league(2)),real=globalThis.fetch;
 globalThis.fetch=async(u,o)=>String(u).includes('phccl_public_scores')?new Response(JSON.stringify(String(u).includes(SCHEDULE_ID)?[{id:SCHEDULE_ID,score_snapshot:s,updated_at:'x'}]:[])):real(u,o);
 try{for(const id of[uid(0),'missing']){const b=new Uint8Array(await (await og(new Request('https://site.test/api/og?id='+id))).arrayBuffer());assert.deepEqual([...b.slice(1,4)],[80,78,71]);assert.ok(b.length>5000)}}
 finally{globalThis.fetch=real}
});
test('a link shared from the board opens the board of that match, with the same preview; a match link still opens the match',async()=>{
 assert.equal(pubUrl('board',uid(0)),`https://site.test/b/${uid(0)}`);
 const {readFileSync}=await import('node:fs'),read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
 assert.ok(JSON.parse(read('vercel.json')).rewrites.some(r=>r.source==='/b/:id'&&r.destination==='/api/share?id=:id&to=board'));assert.match(read('sw.js'),/startsWith\('\/b\/'\)/);
 const share=(await import('../api/share.js')).default,d=league(2),id='dddddddd-0000-4000-8000-000000000001';d.fixtures[0].matchId=id;const s=buildScheduleSnapshot(d),real=globalThis.fetch,rows={[SCHEDULE_ID]:{id:SCHEDULE_ID,score_snapshot:s,updated_at:'x'},[id]:{id,score_snapshot:{teamA:'Team A',teamB:'Team B',innings:[]},updated_at:'y'}};
 globalThis.fetch=async u=>{const r=rows[/id=eq\.([^&]+)/.exec(u)?.[1]];return new Response(JSON.stringify(r?[r]:[]))};
 try{
  const page=async q=>(await share(new Request('https://site.test/api/share?'+q))).text(),b=await page(`id=${uid(0)}&to=board`),m=await page(`id=${uid(0)}`);
  assert.ok(b.includes(`url=https://site.test/#/v/led/${id}"`),'the match made from the fixture');assert.match(b,/og:title" content="Team A vs Team B/);assert.ok(b.includes(`og:url" content="https://site.test/b/${uid(0)}"`));
  assert.ok(m.includes(`url=https://site.test/#/v/match/${id}"`));assert.ok(!m.includes('/v/led/'));
 }finally{globalThis.fetch=real}
});
