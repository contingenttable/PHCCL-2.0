import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
globalThis.localStorage??={getItem:()=>null,setItem(){},removeItem(){}};globalThis.PHCCL_PUBLIC_CLOUD??={};
const {S}=await import('../state.js'),{demoDb}=await import('../demo.js'),V=await import('../views.js'),{fixBlock}=await import('../perms.js'),{tr}=await import('../i18n.js'),T=await import('../tournament.js');
const {wicketEvent}=await import('../qm-config.js'),{planEdit,applyPlan}=await import('../ball-edit.js');
const fresh=()=>{S.db=demoDb(11);S.settings=null;const m=S.db.matches.find(x=>x.status!=='completed');S.selected=m.id;return m};
test('balls in the commentary can be tapped, on the scoring page and in the match centre',()=>{
 const m=fresh();assert.match(V.score(),/<button type="button" class="cm cm-fix" data-act="fixball"/);S.ui.matchTab='commentary';S.ui.cFilter='all';assert.match(V.match(m.id),/data-act="fixball"/);assert.doesNotMatch(V.match(m.id),/Corrections/);
 const ix=m.innings.findIndex(i=>i.events.some(e=>e.type==='ball')),e=m.innings[ix].events.find(x=>x.type==='ball');applyPlan(S.db,m,planEdit(m,{op:'outcome',inn:ix,id:e.id,details:{bat:e.bat===6?5:6},follow:false}),{reason:'Mis-tap',by:'x@y.z'});
 const h=V.match(m.id);assert.match(h,/Corrections/);assert.match(h,/Mis-tap · x ·/);assert.doesNotMatch(h,/x@y\.z/);
});
test('a match waiting to be deleted, or in conflict, is not corrected',()=>{const m=fresh(),id=m.innings[0].events.find(e=>e.type==='ball').id;assert.equal(fixBlock(m,0,id),'');m.conflict={};assert.ok(fixBlock(m,0,id))});
test('wicket details use the match penalties',()=>{
 assert.deepEqual(wicketEvent({wideRuns:2},{kind:'run_out',playerId:'a',runs:1,delivery:'wide'},'f'),{wicket:{kind:'run_out',playerId:'a',fielderId:'f',assistId:null},wide:3,completed:1});
 assert.deepEqual(wicketEvent({},{kind:'bowled',playerId:'a',runs:2,delivery:'legal'}),{wicket:{kind:'bowled',playerId:'a',fielderId:null,assistId:null}});
});
test('a corrected semi-final sends the other team to the final, unless the final has started',()=>{
 const o=(m,w)=>{m.innings=[{batting:'A',bowling:'B',status:'completed',events:[{id:'1'+w,type:'ball',bat:w==='A'?6:1}]},{batting:'B',bowling:'A',status:'completed',target:2,events:[{id:'2'+w,type:'ball',bat:2}]}]};
 const mk=()=>{const m={id:'m',teamA:'A',teamB:'B',overs:1,rules:{maxWickets:10},status:'completed'};o(m,'A');return{m,db:{tournaments:[{id:'t',teamIds:['A','B','C']}],matches:[m],players:[],teams:[],fixtures:[{id:'sf',tournamentId:'t',stage:'semi',home:'A',away:'B',status:'played',matchId:'m'},{id:'f',tournamentId:'t',stage:'final',home:'A',away:'C',homeFrom:{type:'winner',fixtureId:'sf'},status:'scheduled',matchId:null}]}}};
 let {m,db}=mk(),b=T.bracketSides(db);o(m,'B');assert.deepEqual(T.followCorrection(db,b),{changed:['f'],started:[]});assert.equal(db.fixtures[1].home,'B');
 ({m,db}=mk());db.fixtures[1].matchId='x';b=T.bracketSides(db);o(m,'B');assert.deepEqual(T.followCorrection(db,b),{changed:[],started:['f']});assert.equal(db.fixtures[1].home,'A');
 ({m,db}=mk());db.fixtures[1].home='C';b=T.bracketSides(db);o(m,'B');T.followCorrection(db,b);assert.equal(db.fixtures[1].home,'C','a place set by hand stays');
});
test('every fixed sentence on the correction sheets has a Hindi version',()=>{
 const src=readFileSync(new URL('../ball-edit-ui.js',import.meta.url),'utf8'),be=readFileSync(new URL('../ball-edit.js',import.meta.url),'utf8');
 const lits=[...src.matchAll(/'([A-Z][^'`$\n]{3,})'/g),...src.matchAll(/>([A-Z][^<>${}`]{3,})</g),...be.matchAll(/(?:return|push\(|Error\()\s*'([A-Z][^'\n]{3,})'/g)].map(x=>x[1]).filter(x=>!/Escape/.test(x));
 const miss=[...new Set(lits)].filter(x=>tr(x,'hi')===x);assert.deepEqual(miss,[]);
});
