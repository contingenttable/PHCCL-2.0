import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();globalThis.PHCCL_PUBLIC_CLOUD={};
const dom=new JSDOM('<!doctype html><body></body>');
for(const k of['window','document','navigator'])if(!(k in globalThis)||k==='window'||k==='document')try{Object.defineProperty(globalThis,k,{value:dom.window[k]??dom.window,configurable:true})}catch{}
const {demoDb}=await import('../demo.js');
const {S}=await import('../state.js');
const V=await import('../views.js'),V2=await import('../views2.js'),VW=await import('../viewer.js');
const {buildSnapshot}=await import('../snapshot.js');

const PAY='"><img src=x onerror=alert(1)><script>alert(2)</script>',ATTR='" onmouseover="alert(3)" x="';
const TEXT_KEYS=new Set(['name','nickName','legalName','venue','comment','result','note','reason','label','title','email','scorerEmail','hand','bowling','role','designation','city','ground']);
const ATTR_KEYS=new Set(['photo','logo']);
function poison(o,depth=0){
 if(!o||typeof o!=='object'||depth>8)return;
 for(const k of Object.keys(o)){const v=o[k];
  if(typeof v==='string'){if(TEXT_KEYS.has(k))o[k]=PAY+k;else if(ATTR_KEYS.has(k)&&v)o[k]=ATTR}
  else poison(v,depth+1)}
}
// An element is dangerous if it is a script/iframe/object, an <img src=x>, or carries ANY on* attribute.
function danger(html){
 const d=new JSDOM('<!doctype html><body>'+html+'</body>').window.document,bad=[];
 for(const el of d.body.querySelectorAll('*')){
  if(['SCRIPT','IFRAME','OBJECT','EMBED'].includes(el.tagName))bad.push('<'+el.tagName.toLowerCase()+'>');
  for(const a of el.getAttributeNames())if(/^on/i.test(a))bad.push(el.tagName.toLowerCase()+'['+a+']');
  if(el.tagName==='IMG'&&el.getAttribute('src')==='x')bad.push('img src=x');
 }
 return bad;
}
function load(){const db=demoDb();poison(db);S.db=db;S.selected=db.matches.at(-1)?.id||'';return db}
const safe=(name,fn)=>test('XSS: '+name,()=>{const html=String(fn()||'');
 assert.ok(html.length>200,name+': view rendered (almost) nothing');
 assert.ok(/&lt;img|&lt;script|&amp;lt;img/.test(html),name+': poisoned names were not even displayed, test would be vacuous');
 assert.deepEqual(danger(html),[],name)});
test('danger() detector really catches injected markup (self-test)',()=>{assert.ok(danger('<p>x</p><img src=x onerror=alert(1)>').length>=2);assert.ok(danger('<a href="#" onmouseover="x()">a</a>').length===1);assert.deepEqual(danger('<p>&lt;img src=x onerror=alert(1)&gt;</p>'),[])});

test('payload really is in the data (sanity)',()=>{const db=load();assert.ok(db.teams[0].name.includes('<img'));assert.ok(db.players[0].name.includes('onerror'))});
safe('studio home',()=>{load();return V.home()});
safe('studio score',()=>{load();return V.score()});
safe('studio matches',()=>{load();return V.matches()});
safe('studio match page (every match)',()=>{const db=load();return db.matches.map(m=>V.match(m.id)).join('')});
safe('studio points tables',()=>{const db=load();return db.tournaments.map(t=>V.pointsTable(t.id)).join('')});
safe('teams directory',()=>{load();return V2.teams()});
safe('each team page',()=>{const db=load();return db.teams.map(t=>V2.team(t.id)).join('')});
safe('each player page',()=>{const db=load();return db.players.slice(0,12).map(p=>V2.player(p.id)).join('')});
safe('tournaments',()=>{load();return V2.tournaments()});
safe('stats',()=>{load();return V2.stats()});
test('XSS: settings (no names shown, markup must still be clean)',()=>{load();const h=String(V2.settings());assert.ok(h.length>200);assert.deepEqual(danger(h),[])});

// public viewer: built from a poisoned snapshot exactly as the scorer would publish it, then re-normalised like the server data
test('XSS: public viewer pages from poisoned published snapshots',()=>{
 const db=load();const rows=[];
 for(const m of db.matches){try{const snap=buildSnapshot(m,db,()=>({}));rows.push({id:m.id,published:true,score_snapshot:snap,updated_at:new Date().toISOString()})}catch{}}
 S.pub.rows=rows;S.pub.err='';S.pub.at=Date.now();
 const out=[];
 const tn=new Set(),tt=new Set();for(const r of rows){tn.add(r.score_snapshot.teamA);tn.add(r.score_snapshot.teamB);tt.add(r.score_snapshot.tournament||'')}
 for(const [n,f] of [['live',()=>VW.live()],['recent',()=>VW.recent()],['stats',()=>VW.stats()],['teams',()=>VW.teams()],['tournaments',()=>VW.tournaments()],...[...tn].slice(0,4).map(x=>['team',()=>VW.team(x)]),...[...tt].slice(0,3).map(x=>['tournament',()=>VW.tournament(x)]),...rows.slice(0,6).map(r=>['match',()=>VW.match(r.id)])]){
  out.push(String(f()||''))}
 S.pub.bTab='players';out.push(String(VW.teams()));S.pub.bTab='teams';
 assert.ok(out.join('').length>500,'viewer rendered nothing');
 assert.ok(/&lt;img/.test(out.join('')),'viewer never displayed the poisoned names (vacuous)');
 assert.deepEqual(danger(out.join('')),[]);
});
