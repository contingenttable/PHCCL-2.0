import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();globalThis.PHCCL_PUBLIC_CLOUD={};
const dom=new JSDOM('<!doctype html><body></body>');
for(const k of['window','document','navigator'])if(!(k in globalThis)||k==='window'||k==='document')try{Object.defineProperty(globalThis,k,{value:dom.window[k]??dom.window,configurable:true})}catch{}
const {demoDb}=await import('../demo.js');
const {S}=await import('../state.js');
const VW=await import('../viewer.js');
const {isViewerHash}=await import('../route-mode.js');
const {project}=await import('../engine.js');
const {buildSnapshot}=await import('../snapshot.js');

const setup=()=>{
 const db=demoDb(11);S.db=db;
 const T=db.tournaments[0],[a,b]=db.teams,at=new Date(Date.now()+864e5*2);
 db.fixtures=[{id:'fx1',tournamentId:T.id,home:a.id,away:b.id,status:'scheduled',startsAt:`${at.getFullYear()}-${String(at.getMonth()+1).padStart(2,'0')}-${String(at.getDate()).padStart(2,'0')} 16:30`,venue:'Gandhi Maidan',label:'',matchId:null,history:[]}];
 S.pub.rows=db.matches.map(m=>({id:m.id,published:true,score_snapshot:buildSnapshot(m,db,project),updated_at:new Date().toISOString()}));
 S.pub.err='';S.pub.at=Date.now();S.pub.schedule=null;S.pub.bTab='teams';S.pub.tTab='table';
 return db;
};

test('viewer has Teams, Players and Tournaments pages, all reachable as lite-viewer routes',()=>{
 for(const k of['teams','team','tournaments','tournament'])assert.equal(typeof VW.PAGES[k],'function',k);
 for(const h of['#/v/teams','#/v/team/Khaata%20Warriors','#/v/tournaments','#/v/tournament/PHCCL%20Premier%20Cup'])assert.equal(isViewerHash(h),true,h);
 const html=src('index.html');
 assert.match(html,/data-vnav="teams" href="#\/v\/teams"/);assert.match(html,/data-vnav="tournaments" href="#\/v\/tournaments"/);
});
test('Teams & Players pages list everyone, view-only (no edit / add / delete controls)',()=>{
 const db=setup(),t=VW.teams();
 for(const team of db.teams)assert.ok(t.includes(team.name),team.name);
 assert.match(t,/data-act="vbtab" data-v="players"/);
 S.pub.bTab='players';const p=VW.teams();
 assert.ok(p.includes('#/v/player/'),'player rows link to the player page');
 for(const h of[t,p,VW.team(db.teams[0].name),VW.tournaments(),VW.tournament('PHCCL Premier Cup')])
  assert.ok(!/data-act="(?:editfix|swapfix|delfix|addplayer|newteam|delteam|editteam)"/.test(h),'no editing controls on a public page');
});
test('team page: record, squad and matches',()=>{
 const db=setup(),h=VW.team(db.teams[0].name);
 assert.match(h,/class="stat-strip"/);assert.match(h,/>Squad</);assert.match(h,/#\/v\/match\//);
 assert.match(VW.team('Nobody FC'),/Team not found/);
});
test('tournaments list and points table',()=>{
 const db=setup(),list=VW.tournaments();
 assert.ok(list.includes(db.tournaments[0].name));assert.match(list,/#\/v\/tournament\//);
 const h=VW.tournament(db.tournaments[0].name);
 assert.match(h,/class="tbl vtbl vpts"/);assert.match(h,/Pts/);assert.match(h,/NRR/);
 S.pub.tTab='matches';const m=VW.tournament(db.tournaments[0].name);assert.match(m,/Completed/);
 assert.match(VW.tournament('Nothing Cup'),/Tournament not found/);
});
test('list cards are compact: no calendar / WhatsApp buttons, date · venue in one info block, small bell only',()=>{
 setup();const h=VW.live();
 assert.ok(!/data-act="(?:vcal|vwa)"/.test(h));
 assert.match(h,/class="vfx-info"/);assert.match(h,/vfx-bell/);assert.match(h,/Gandhi Maidan/);
 assert.match(src('viewer.js'),/export const PAGES=\{[^}]*teams,team,tournaments,tournament/);
});
