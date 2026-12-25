/* A knockout side nobody has reached yet is published as text ("Winner of Group A"). It must never count as a team. */
import test from 'node:test';import assert from 'node:assert/strict';
globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};globalThis.PHCCL_PUBLIC_CLOUD={url:'https://x.app',key:'k'};globalThis.location={origin:'https://x.app',href:'https://x.app/',hash:''};
const {isPlace}=await import('../side-label.js'),E=await import('../engine.js'),T=await import('../tournament.js'),C=await import('../cloud.js'),{S}=await import('../state.js'),V=await import('../viewer.js');
const db=E.blank();for(let i=0;i<17;i++)E.team(db,'Side '+(i+1));
const t={id:'T',name:'Season',teamIds:db.teams.map(x=>x.id),points:{win:2,tie:1,noResult:1}};db.tournaments.push(t);db.fixtures.push(...T.buildCustomFormat('league17',t,t.teamIds).fixtures);
S.pub.rows=[];S.pub.err='';S.pub.schedule=C.scheduleOf([{id:C.SCHEDULE_ID,score_snapshot:JSON.parse(JSON.stringify(C.buildScheduleSnapshot(db)))}]);
const PLACE=/(Winner|Runner-up|Loser) of/;
test('every label the draw can produce is a place, team names are not',()=>{
 for(const f of db.fixtures.filter(f=>f.homeFrom))for(const s of ['home','away'])assert.ok(isPlace(T.sideLabel(f,s,db.fixtures)));
 for(const n of ['TBD','Qualifier 3','Third of Group B'])assert.ok(isPlace(n));
 for(const n of ['Winners XI','Losers Club','Qualifiers','Third Eye','Side 1',''])assert.ok(!isPlace(n),n);
});
test('teams page, tournament and follow bar list the 17 real teams only',()=>{
 S.pub.bTab='teams';assert.doesNotMatch(V.teams(),PLACE);
 const tour=V.tournament('Season');assert.match(tour,/17 teams · 36 matches/);
 const bar=V.live().match(/<div class="fbar"[\s\S]*?<\/div>/)[0];assert.doesNotMatch(bar,PLACE);
});
test('a knockout match still shows who will play, without a crest or a team link',()=>{
 const f=db.fixtures.find(x=>x.stage==='qf');assert.match(V.live(),/vfx-tour">Quarter-final 1</);assert.match(V.live(),/vfx-place"><b>Winner of Group A/);
 S.pub.fTab='info';const h=V.fixture(f.id);assert.match(h,/Winner of Group A/);assert.doesNotMatch(h,/#\/v\/team\/|Team comparison|Yet to bat/);
 for(const tab of ['squads','h2h']){S.pub.fTab=tab;assert.match(V.fixture(f.id),/Team not decided yet/)}
});
