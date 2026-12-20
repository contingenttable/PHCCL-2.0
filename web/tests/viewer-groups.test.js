import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();globalThis.PHCCL_PUBLIC_CLOUD={};
const dom=new JSDOM('<!doctype html><body></body>');
for(const k of['window','document','navigator'])if(!(k in globalThis)||k==='window'||k==='document')try{Object.defineProperty(globalThis,k,{value:dom.window[k]??dom.window,configurable:true})}catch{}
const {S}=await import('../state.js');
const VW=await import('../viewer.js');
const {buildScheduleSnapshot,scheduleOf,SCHEDULE_ID}=await import('../cloud.js');

const mkDb=()=>{
 const P=n=>({id:'p'+n,name:'Player '+n}),T=(id,name,ps)=>({id,name,roster:ps.map(n=>'p'+n)});
 return {players:[1,2,3,4,5,6].map(P),teams:[T('t1','Alpha',[1,2]),T('t2','Bravo',[3]),T('t3','Cobra',[4,5]),T('t4','Delta',[6])],
  tournaments:[{id:'u1',name:'Cup',groups:[{id:'g1',name:'Group A',teamIds:['t1','t2']},{id:'g2',name:'Group B',teamIds:['t3','t4']}]}],fixtures:[],matches:[]};
};
const load=db=>{const snap=buildScheduleSnapshot(db);S.pub.rows=[];S.pub.err='';S.pub.at=Date.now();S.pub.bTab='teams';S.pub.tTab='table';
 S.pub.schedule=scheduleOf([{id:SCHEDULE_ID,score_snapshot:snap,updated_at:snap.updatedAt}])};

test('schedule snapshot carries every team with its squad, and the groups of each tournament',()=>{
 const s=buildScheduleSnapshot(mkDb());
 assert.deepEqual(s.teams.find(t=>t.name==='Alpha').players,['Player 1','Player 2']);
 assert.deepEqual(s.tournaments[0].groups.map(g=>[g.name,g.teams]),[['Group A',['Alpha','Bravo']],['Group B',['Cobra','Delta']]]);
});
test('viewer Teams page lists teams and players even before any match is published',()=>{
 load(mkDb());
 const t=VW.teams();for(const n of['Alpha','Bravo','Cobra','Delta'])assert.ok(t.includes(n),n);
 assert.match(VW.team('Alpha'),/Player 1/);assert.match(VW.team('Alpha'),/Player 2/);
 S.pub.bTab='players';assert.match(VW.teams(),/Player 6/);
});
test('viewer tournament page shows one points table per group, even with no match played yet',()=>{
 load(mkDb());
 const h=VW.tournament('Cup');
 assert.match(h,/Group A/);assert.match(h,/Group B/);
 assert.equal((h.match(/<table/g)||[]).length,2,'two group tables');
 const a=h.slice(h.indexOf('Group A'),h.indexOf('Group B'));
 assert.ok(a.includes('Alpha')&&a.includes('Bravo')&&!a.includes('Cobra'),'each group only lists its own teams');
});

test('viewer team cards and team page: card grid, group chip, squad player cards',()=>{
 load(mkDb());
 const t=VW.teams();
 assert.equal((t.match(/class="vt-card"/g)||[]).length,4,'one card per team');
 assert.match(t,/Group A/);assert.match(t,/2 players/);
 const p=VW.team('Alpha');
 assert.match(p,/class="vt-hero"/);assert.match(p,/class="vt-squad"/);
 assert.equal((p.match(/class="vt-pl"/g)||[]).length,2,'both squad players shown');
 assert.ok(!/data-act="(?:editfix|addplayer|newteam|delteam)"/.test(p+t),'still view-only');
});
test('viewer repaints when the published schedule changes',()=>{
 load(mkDb());const a=VW.sigOf();
 S.pub.schedule={...S.pub.schedule,updatedAt:'2099-01-01T00:00:00Z'};
 assert.notEqual(VW.sigOf(),a);
});
