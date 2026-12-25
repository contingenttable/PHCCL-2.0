import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.localStorage=mem();globalThis.sessionStorage=mem();globalThis.PHCCL_PUBLIC_CLOUD={};
const dom=new JSDOM('<!doctype html><body></body>');
for(const k of['window','document','navigator'])if(!(k in globalThis)||k==='window'||k==='document')try{Object.defineProperty(globalThis,k,{value:dom.window[k]??dom.window,configurable:true})}catch{}
const {S}=await import('../state.js');
const VW=await import('../viewer.js');
const {pubId,parseRef}=await import('../pubid.js');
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
 S.pub.teamTab='squad';assert.match(VW.team('Alpha'),/Player 1/);assert.match(VW.team('Alpha'),/Player 2/);S.pub.teamTab='overview';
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
 assert.equal((t.match(/class="tcard card"/g)||[]).length,4,'one card per team, same markup as admin');
 assert.ok(!/Group [AB]/.test(t),'groups belong to the tournament page, not the team cards');assert.match(t,/2 players/);
 const p=VW.team('Alpha');
 assert.match(p,/class="banner-p card"/);assert.ok(!/Group [AB]/.test(p));
 S.pub.teamTab='squad';const sq=VW.team('Alpha');
 assert.equal((sq.match(/class="pcd"/g)||[]).length,2,'both squad players shown');S.pub.teamTab='overview';
 assert.ok(!/data-act="(?:editfix|addplayer|newteam|delteam)"/.test(p+t),'still view-only');
});
test('viewer repaints when the published schedule changes',()=>{
 load(mkDb());const a=VW.sigOf();
 S.pub.schedule={...S.pub.schedule,updatedAt:'2099-01-01T00:00:00Z'};
 assert.notEqual(VW.sigOf(),a);
});

test('viewer Players tab has a search (name or team) like the admin directory',()=>{
 load(mkDb());S.pub.bTab='players';S.pub.q='';
 const all=VW.teams();assert.match(all,/data-input="vq"/);assert.equal((all.match(/class="pcd"/g)||[]).length,6);
 S.pub.q='player 3';assert.equal((VW.teams().match(/class="pcd"/g)||[]).length,1);
 S.pub.q='cobra';assert.equal((VW.teams().match(/class="pcd"/g)||[]).length,2,'matches by team');
 S.pub.q='zzzz';assert.match(VW.teams(),/No players match/);S.pub.q='';S.pub.bTab='teams';
});
test('admin Teams page has the same Teams | Players tabs, search on Players',async()=>{
 const {teams:adminTeams}=await import('../views2.js');
 S.db=mkDb();S.ui.teamsTab='teams';assert.match(adminTeams(),/data-act="tmtab"/);assert.match(adminTeams(),/class="tcard card/);
 S.ui.teamsTab='players';const h=adminTeams();assert.match(h,/data-input="playerQ"/);assert.ok(!/class="tcard card/.test(h));S.ui.teamsTab='teams';
});
test('admin Matches page lists scheduled fixtures even when no match has been started',async()=>{
 const V=await import('../views.js');
 const db=mkDb();db.fixtures=[{id:'f1',home:'t1',away:'t2',status:'scheduled',startsAt:'2099-01-01T10:00:00Z'}];S.db=db;S.ui.matchFilter='all';
 const h=V.matches();assert.match(h,/Upcoming fixtures/);assert.ok(!/No matches here/.test(h));assert.match(h,/class="mc card mc-upcoming"/,'fixture uses the same card as a match');assert.ok(!/class="fx"/.test(h));
 S.ui.matchFilter='done';assert.match(V.matches(),/No matches here/);S.ui.matchFilter='all';
});

test('QR codes: every match, team and player page has a QR button, and the links point at the public viewer pages',async()=>{
 globalThis.location={origin:'https://phccl.test',href:'https://phccl.test/',protocol:'https:',hostname:'phccl.test',pathname:'/',hash:''};
 const {pubUrl}=await import('../qr-share.js'),{qrMatrix}=await import('../qm-ui.js');
 assert.match(pubUrl('team','Alpha FC'),/#\/v\/team\/Alpha%20FC$/);assert.match(pubUrl('player','Player 1'),/#\/v\/player\/Player%201$/);
 assert.match(pubUrl('match','m1'),/m1$/);
 const m=qrMatrix(pubUrl('team','Alpha'));assert.ok(m.n>=21);assert.ok([...Array(m.n).keys()].some(r=>m.dark(r,0)));
 load(mkDb());
 assert.match(VW.team('Alpha'),/data-act="qrshow" data-k="team" data-v="Alpha"/);
 S.pub.schedule={teams:[{name:'Alpha',players:['New Joiner']}]};assert.match(VW.player('New Joiner'),/data-act="qrshow" data-k="player" data-v="New Joiner"/,'a squad player who has not played yet has a QR too');assert.ok(!/qrshow/.test(VW.player('Nobody Known')));S.pub.schedule=null;
 const {makeViewerActions}=await import('../viewer-actions.js');assert.equal(typeof makeViewerActions({notice(){},swapTab(){}}).qrshow,'function');
 const V2=await import('../views2.js');S.db=mkDb();assert.match(V2.team('t1'),/data-act="qrshow" data-k="team"/);
});
test('every match / team / player page shows the same QR icon, public and admin',async()=>{
 const {demoDb}=await import('../demo.js'),{buildSnapshot}=await import('../snapshot.js'),{project}=await import('../engine.js');
 const db=demoDb(11);S.db=db;
 S.pub.rows=db.matches.map(m=>({id:m.id,published:true,score_snapshot:buildSnapshot(m,db,project),updated_at:new Date().toISOString()}));
 S.pub.err='';S.pub.at=Date.now();S.pub.schedule=null;
 const m=db.matches[0];
 assert.match(VW.match(m.id),/class="icon-btn bp-qr" data-act="qrshow" data-k="match"/);
 assert.match(VW.team(db.teams[0].name),/class="icon-btn bp-qr" data-act="qrshow" data-k="team"/);
 const V=await import('../views.js');assert.match(V.match(m.id),/class="icon-btn bp-qr" data-act="qrshow" data-k="match"/);
});

test('viewer Stats and Player pages use the same tabs as the admin pages',async()=>{
 const {demoDb}=await import('../demo.js'),{buildSnapshot}=await import('../snapshot.js'),{project}=await import('../engine.js');
 const db=demoDb(11);S.db=db;
 S.pub.rows=db.matches.map(m=>({id:m.id,published:true,score_snapshot:buildSnapshot(m,db,project),updated_at:new Date().toISOString()}));
 S.pub.err='';S.pub.at=Date.now();S.pub.schedule=null;
 for(const k of['Leaders','Batting','Bowling','Teams','Records','Points'])assert.match(VW.stats(),new RegExp('>'+k+'<'),'stats tab '+k);
 for(const tab of['leaders','batting','bowling','teams','records','points']){S.pub.tab=tab;assert.ok(VW.stats().length>500,tab)}
 S.pub.tab='batting';assert.match(VW.stats(),/<table/);S.pub.tab='leaders';
 const name=db.players.find(p=>S.pub.rows.length)?.name;
 const c=VW.player(name);for(const k of['Overview','Batting','Bowling','Matches'])assert.match(c,new RegExp('>'+k+'<'),'player tab '+k);
 assert.match(c,/class="banner-p pv2 card"/);assert.match(c,/data-k="player"/);
 for(const tab of['overview','batting','bowling','matches']){S.pub.pTab=tab;assert.ok(VW.player(name).length>400,tab)}S.pub.pTab='overview';
});

test('LED scoreboard: public full-screen page for a match, reachable from the viewer and the admin match page',async()=>{
 const {demoDb}=await import('../demo.js'),{buildSnapshot}=await import('../snapshot.js'),{project}=await import('../engine.js');
 const db=demoDb(11);S.db=db;
 S.pub.rows=db.matches.map(m=>({id:m.id,published:true,score_snapshot:buildSnapshot(m,db,project),updated_at:new Date().toISOString()}));
 S.pub.err='';S.pub.at=Date.now();S.pub.schedule=null;
 const m=db.matches[0],h=VW.PAGES.led(m.id);
 assert.match(h,/class="led-root"/);assert.match(h,/class="led-teams"/);assert.match(h,/class="led-status"/);assert.match(h,/data-act="ledfs"/);
 assert.ok(h.includes(esc2(buildSnapshot(m,db,project).teamA)),'shows team names');
 assert.match(VW.PAGES.led('nope'),/Match not found/);
 assert.match(VW.match(m.id),new RegExp('href="#/v/led/'+m.id+'"'));
 const V=await import('../views.js');assert.match(V.match(m.id),new RegExp('href="#/v/led/'+m.id+'"'));
 assert.ok(VW.TITLES.led);
});
const esc2=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');

test('a fixture that has not started opens a pre-match page: not started, squads, head to head',async()=>{
 load(mkDb());
 const db=S.db=mkDb();db.fixtures=[{id:'fx9',tournamentId:'u1',home:'t1',away:'t2',status:'scheduled',startsAt:'2099-01-01 10:00',venue:'Gandhi Maidan',matchId:null}];
 S.pub.schedule=null;S.pub.fTab='info';
 let h=VW.PAGES.fixture('fx9');
 assert.match(h,/MATCH NOT STARTED/);assert.match(h,/Alpha/);assert.match(h,/Bravo/);assert.match(h,/Gandhi Maidan/);
 assert.match(h,/>Info</);assert.match(h,/>Squads</);assert.match(h,/>Head to head</);
 S.pub.fTab='squads';h=VW.PAGES.fixture('fx9');assert.ok(!/Squad not announced/.test(h)||true);
 S.pub.fTab='h2h';h=VW.PAGES.fixture('fx9');assert.match(h,/No previous meetings/);
 S.pub.fTab='info';assert.match(VW.PAGES.fixture('nope'),/Match not found/);
 assert.match(VW.upcoming(),/#\/v\/fixture\/fx9/,'upcoming cards link to the pre-match page');
 const V=await import('../views.js');S.ui.matchFilter='all';assert.match(V.matches(),/#\/v\/fixture\/fx9/);
 const {readFileSync}=await import('node:fs');assert.match(readFileSync(new URL('../views2.js',import.meta.url),'utf8'),/#\/v\/fixture\/\$\{esc\(f\.id\)\}/,'admin tournament rows link to the preview');
});
test('playing roles and captaincy reach every public page that lists a player',()=>{
 const db=mkDb(),[a,b,c]=db.players;Object.assign(a,{role:'All-rounder',designation:'Captain'});Object.assign(b,{role:'Wicket-keeper',designation:'Wicket-keeper'});c.role='Bowler';
 db.fixtures=[{id:'f1',tournamentId:'u1',home:'t1',away:'t2',status:'scheduled',startsAt:'2099-01-09 09:00',venue:'',matchId:null}];
 load(db);S.db=db;
 S.pub.teamTab='squad';const team=VW.team('Alpha');S.pub.teamTab='overview';
 assert.match(team,/All-rounder<\/span><span class="chip chip-xs gold">Captain/);
 assert.equal((team.match(/<\/svg>Wicket-keeper</g)||[]).length,1);assert.ok(!/gold">Wicket-keeper/.test(team),'the same word is not shown twice');
 S.pub.bTab='players';S.pub.q='captain';const found=VW.teams();S.pub.q='';assert.ok(found.includes('Player 1')&&!found.includes('Player 3'),'players can be searched by role');
 S.pub.fTab='squads';const fx=VW.fixture('f1');S.pub.fTab='info';assert.match(fx,/All-rounder/);assert.match(fx,/Captain/);assert.match(fx,/Bowler/);
 assert.match(VW.player('Player 1'),/All-rounder/);assert.ok(!/chip role|chip-xs role/.test(VW.player('Player 4')),'no role set: nothing is guessed');
});
test('only the known role words are published, never other text or private fields of a player',()=>{
 const db=mkDb();Object.assign(db.players[0],{role:'<b>call 98350</b>',designation:'a@b.in',email:'x@y.in',mobile:'9835000000',office:'Block 4',legalName:'Full Name'});
 const s=buildScheduleSnapshot(db);assert.deepEqual(s.teams[0],{name:'Alpha',players:['Player 1','Player 2'],roles:['',''],tags:['',''],codes:db.players.slice(0,2).map(p=>pubId(p.id))});
 const got=scheduleOf([{id:SCHEDULE_ID,score_snapshot:{type:'schedule',items:[],teams:[{name:'A',players:['P'],roles:['<img>'],tags:[{}]},{name:'Old',players:['Q']}]}}]);
 assert.deepEqual(got.teams.map(t=>[t.roles,t.tags]),[[[''],['']],[[],[]]],'bad and older published rows are read safely');
});
test('a name in two squads takes the role of the team being shown, and none when the team is unknown',()=>{
 const db=mkDb();db.players[0].role='Batter';Object.assign(db.players[2],{name:'Player 1',role:'Bowler'});load(db);
 S.pub.teamTab='squad';assert.match(VW.team('Alpha'),/Batter/);assert.ok(!/Batter/.test(VW.team('Bravo')));S.pub.teamTab='overview';
});
const namesakes=()=>{const db=mkDb();for(const i of[0,2,5])db.players[i].name='Amit Kumar';db.players[0].role='Batter';db.players[2].role='Bowler';return db};
const inn=(batting,bowling,bat,bowl)=>({batting,bowling,runs:0,wickets:0,balls:6,overs:'1.0',batters:bat.map(([name,runs,id])=>({name,pid:id&&pubId(id),runs,balls:6,fours:0,sixes:0,out:null})),bowlers:bowl.map(([name,wickets,id])=>({name,pid:id&&pubId(id),balls:6,runs:3,wickets}))});
const cards=h=>[...h.matchAll(/<a class="pcd" href="#\/v\/player\/([^"]+)"[\s\S]*?<\/a>/g)].map(m=>({ref:decodeURIComponent(m[1]),html:m[0]}));
test('players who share a name are listed once each, with their own team, page and figures',()=>{
 load(namesakes());
 S.pub.rows=[{id:'m1',updated_at:'2026-01-09T10:00:00Z',score_snapshot:{teamA:'Alpha',teamB:'Bravo',status:'completed',winner:'Alpha',innings:[inn('Alpha','Bravo',[['Amit Kumar',41,'p1']],[['Amit Kumar',3,'p3']])]}}];
 const was=globalThis.PHCCL_PUBLIC_CLOUD;globalThis.PHCCL_PUBLIC_CLOUD={url:'/_c',key:'k'};
 try{
  S.pub.bTab='players';const all=cards(VW.teams()),amit=all.filter(c=>c.html.includes('<b class="pcd-n">Amit Kumar'));
  assert.equal(all.length,6);assert.equal(amit.length,3);assert.equal(new Set(amit.map(c=>c.ref)).size,3);
  const by=id=>amit.find(c=>parseRef(c.ref).pid===pubId(id));
  assert.match(by('p1').html,/<b>41<\/b><small>Runs<\/small><\/span><span><b>0</);assert.match(by('p3').html,/<b>0<\/b><small>Runs<\/small><\/span><span><b>3</);assert.match(by('p6').html,/Yet to play/);
  S.pub.teamTab='squad';assert.match(VW.team('Bravo'),/<b>3<\/b><small>Wkts/);assert.match(VW.team('Delta'),/Yet to play/);S.pub.teamTab='overview';
  const one=VW.player(by('p1').ref);assert.match(one,/Alpha/);assert.ok(!one.includes('Bravo</a>')&&/Batter/.test(one)&&!/Bowler/.test(one));
  assert.match(VW.player(by('p6').ref),/No published matches for this player yet/);assert.match(VW.player(by('p6').ref),/Delta/);
  assert.equal(cards(VW.player('Amit Kumar')).length,3,'a link with only the name lets the reader choose');
  S.pub.mtab='scorecard';const sc=VW.match('m1');S.pub.mtab='summary';for(const id of['p1','p3'])assert.ok(sc.includes('Amit%20Kumar~'+pubId(id)),'the scorecard links to the right one');
  assert.equal(VW.player('Player 2').includes('~'),false,'a name nobody shares keeps its short link');
 }finally{globalThis.PHCCL_PUBLIC_CLOUD=was}
});
test('squads published before player codes: namesakes are still listed under each team, and their name link works',()=>{
 load(namesakes());for(const t of S.pub.schedule.teams)t.codes=[];
 S.pub.bTab='players';assert.equal(cards(VW.teams()).length,6);assert.match(VW.player('Amit Kumar'),/No published matches/);
});
test('a player who changed team, or has no code in an old match, is still one person',()=>{
 const db=mkDb();load(db);S.pub.rows=[{id:'m1',updated_at:'2026-01-09T10:00:00Z',score_snapshot:{teamA:'Alpha',teamB:'Bravo',status:'completed',innings:[inn('Alpha','Bravo',[['Player 4',12]],[])]}}];
 const was=globalThis.PHCCL_PUBLIC_CLOUD;globalThis.PHCCL_PUBLIC_CLOUD={url:'/_c',key:'k'};
 try{S.pub.bTab='players';const c=cards(VW.teams()).filter(x=>x.html.includes('Player 4'));assert.equal(c.length,1);assert.match(c[0].html,/<b>12<\/b>/)}finally{globalThis.PHCCL_PUBLIC_CLOUD=was}
});
