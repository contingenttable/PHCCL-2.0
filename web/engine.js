/* local: deterministic cricket scoring projections. No network or DOM dependencies. */
export const uid=()=>globalThis.crypto?.randomUUID?.() || 'id-'+Date.now()+'-'+Math.random().toString(36).slice(2);
export const blank=()=>({version:2,updatedAt:'',players:[],teams:[],tournaments:[],fixtures:[],matches:[],audit:[],releases:[]});
export const emptyInnings=(batting,bowling)=>({id:uid(),batting,bowling,events:[],striker:'',nonStriker:'',bowler:'',status:'live',target:null});
export const normalized=s=>(s||'').trim().replace(/\s+/g,' ').toLowerCase();
/* A player is a PERSON, not a name. Two people may share a name ("Vikash" in two teams).
   Given a team, we reuse a same-name player only if he is (a) already in THAT team, or (b) free (in no team);
   otherwise a new person is created. Without a team (legacy callers) we keep the old name match. */
export const teamsOf=(db,id)=>db.teams.filter(t=>(t.roster||[]).includes(id));
export function deletePlayer(db,id){
 if(!db.players.some(x=>x.id===id))throw Error('Player not found');
 if(teamsOf(db,id).length>0)throw Error('Cannot delete a player who is still in a team — remove them from the squad first');
 db.players=db.players.filter(x=>x.id!==id);
}
export function player(db,name,teamId=''){let n=(name||'').trim().replace(/\s+/g,' ');if(!n)throw Error('Player name required');
 const same=db.players.filter(x=>normalized(x.name)===normalized(n));let p;
 if(!teamId)p=same[0];
 else{const roster=db.teams.find(t=>t.id===teamId)?.roster||[];p=same.find(x=>roster.includes(x.id))||same.find(x=>!teamsOf(db,x.id).length)}
 if(!p){p={id:uid(),name:n};db.players.push(p)}return p.id}
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const cleanEmail=v=>{const e=String(v||'').trim().toLowerCase();if(!e)return '';if(e.length>120||!EMAIL.test(e))throw Error('Enter a valid e-mail address');return e};
/* Split one record that is really two different people. The person keeps the history for `keepTeamId`;
   every other team the record is in gets a NEW player (same name/profile, no e-mail) and its own past innings are re-pointed to it. */
export function splitPlayer(db,id,keepTeamId){
 const p=db.players.find(x=>x.id===id);if(!p)throw Error('Player not found');
 const ts=teamsOf(db,id);if(ts.length<2)throw Error('This player is only in one team');
 if(!ts.some(t=>t.id===keepTeamId))throw Error('Choose one of the teams this player is in');
 const created=[];
 for(const t of ts.filter(x=>x.id!==keepTeamId)){
  const np={id:uid(),name:p.name};for(const k of ['legalName','role','hand','bowling','nickName','designation'])if(p[k])np[k]=p[k];
  db.players.push(np);t.roster=t.roster.map(x=>x===id?np.id:x);
  const re=v=>v===id?np.id:v;
  for(const m of db.matches)for(const inn of m.innings){
   const bats=inn.batting===t.id,bowls=inn.bowling===t.id;if(!bats&&!bowls)continue;
   if(bats){inn.striker=re(inn.striker);inn.nonStriker=re(inn.nonStriker)}
   if(bowls)inn.bowler=re(inn.bowler);
   for(const e of inn.events){
    if(bats){if(e.strikerId)e.strikerId=re(e.strikerId);if(e.nonStrikerId)e.nonStrikerId=re(e.nonStrikerId);if(e.type==='set_batter')e.playerId=re(e.playerId);if(e.wicket?.playerId)e.wicket.playerId=re(e.wicket.playerId)}
    if(bowls){if(e.bowlerId)e.bowlerId=re(e.bowlerId);if(e.type==='set_bowler')e.playerId=re(e.playerId);if(e.wicket){if(e.wicket.fielderId)e.wicket.fielderId=re(e.wicket.fielderId);if(e.wicket.assistId)e.wicket.assistId=re(e.wicket.assistId)}}
   }}
  created.push({teamId:t.id,playerId:np.id});
 }
 return created;
}
/* Update any combination of optional profile fields on an existing player.
   name      — display/scoring name (deduplicated like always)
   legalName — full legal name (printed on scoresheets, certificates)
   role      — 'Batter'|'Bowler'|'All-rounder'|'Wicket-keeper'|'Player' (overrides inference)
   hand      — 'Right-hand bat'|'Left-hand bat'
   bowling   — 'Right-arm fast'|'Right-arm medium'|'Right-arm off-spin'|'Right-arm leg-spin'|
               'Left-arm fast'|'Left-arm medium'|'Left-arm orthodox'|'Left-arm wrist-spin'|'N/A'
   nickName  — optional alias; stored blank when it matches the scoring name
   designation — 'Captain'|'Vice-Captain'|'Wicket-keeper'|'' (team role, not playing position)
   email     — optional login e-mail; links this player to a user account (private, never published)
   photo     — compressed data-URL of the player picture */
/* Only raster formats are accepted — SVG is blocked because an <img> loaded
   from a data:image/svg+xml URL can reference external resources in some engines,
   and because the scorer UI renders photos via innerHTML (esc() is safe for HTML
   attributes, but defence-in-depth is cheap here). */
const imageData=s=>{const v=String(s||'');return /^data:image\/(jpeg|jpg|png|gif|webp|bmp|avif|heif|heic);base64,/.test(v)?v:''};
export function updatePlayer(db,id,fields){
 const p=db.players.find(x=>x.id===id);if(!p)throw Error('Player not found');
 if(fields.name!==undefined){const n=(fields.name||'').trim().replace(/\s+/g,' ');if(!n)throw Error('Player name required');const mates=new Set(teamsOf(db,id).flatMap(t=>t.roster));if(db.players.some(x=>x.id!==id&&mates.has(x.id)&&normalized(x.name)===normalized(n)))throw Error('Someone in the same team already has that name — add a surname or initial');p.name=n}
 if(fields.email!==undefined){const e=cleanEmail(fields.email);if(e){const o=db.players.find(x=>x.id!==id&&(x.email||'')===e);if(o)throw Error(`That e-mail is already linked to ${o.name}`)}p.email=e}
 const safe=s=>String(s||'').trim().slice(0,120);
 if(fields.legalName!==undefined)p.legalName=safe(fields.legalName);
 if(fields.role!==undefined)p.role=safe(fields.role);
 if(fields.hand!==undefined)p.hand=safe(fields.hand);
 if(fields.bowling!==undefined)p.bowling=safe(fields.bowling);
 if(fields.nickName!==undefined){const n=safe(fields.nickName);p.nickName=n&&normalized(n)!==normalized(p.name)?n:''}
 if(fields.designation!==undefined)p.designation=safe(fields.designation);
 if(fields.photo!==undefined)p.photo=imageData(fields.photo);
 return p;
}
export function team(db,name,roster=[]){let n=String(name||'').trim();if(!n)throw Error('Team name required');if(db.teams.some(t=>normalized(t.name)===normalized(n)))throw Error('Team already exists');let t={id:uid(),name:n,roster:[]};db.teams.push(t);try{t.roster=[...new Set(roster.map(x=>player(db,x,t.id)))]}catch(e){db.teams.pop();throw e}return t}
export function updateTeam(db,id,fields){
 const t=db.teams.find(x=>x.id===id);if(!t)throw Error('Team not found');
 if(fields.name!==undefined){const n=String(fields.name||'').trim();if(!n)throw Error('Team name required');if(db.teams.some(x=>x.id!==id&&normalized(x.name)===normalized(n)))throw Error('Team already exists');t.name=n}
 if(fields.logo!==undefined)t.logo=imageData(fields.logo);
 return t;
}
export function match(db,a,b,overs=10,rules={}){if(!a||!b||a===b)throw Error('Select two different teams');if(!db.teams.some(t=>t.id===a)||!db.teams.some(t=>t.id===b))throw Error('Select registered teams');if(!Number.isInteger(Number(overs))||Number(overs)<1||Number(overs)>99)throw Error('Overs must be between 1 and 99');let m={id:uid(),teamA:a,teamB:b,overs:Number(overs)||10,rules:{ballsPerOver:6,wideRuns:1,noBallRuns:1,freeHit:true,maxWickets:10,...rules},innings:[emptyInnings(a,b)],status:'live',createdAt:new Date().toISOString(),result:'',tournamentId:null};db.matches.push(m);return m}
export function delivery({bat=0,wide=0,noBall=0,bye=0,legBye=0,completed=null,wicket=null,comment='',overthrow=0}){return {...(+overthrow>0?{overthrow:+overthrow}:{}),id:uid(),type:'ball',bat:+bat,wide:+wide,noBall:+noBall,bye:+bye,legBye:+legBye,completed:completed===null?+bat+(+bye)+(+legBye):+completed,wicket,comment,at:new Date().toISOString()}}
const isLegal=e=>e.type==='ball'&&!e.wide&&!e.noBall;
/* A FOUR / SIX is a boundary hit by the bat. Runs that came from overthrows (event.overthrow > 0) are runs, never a boundary in the batter's 4s/6s column. */
export const isFour=e=>e?.bat===4&&!e.overthrow;
export const isSix=e=>e?.bat===6&&!e.overthrow;
/* Overthrow runs that sit inside the bat runs of a delivery. They are scored as EXTRAS (not the batter's runs); the bowler is still charged. Overthrows on a wide / bye / leg bye are already extras. */
export const otBat=e=>Math.min(+e?.overthrow||0,+e?.bat||0);
const bowlerWicket=['bowled','caught','lbw','stumped','hit_wicket'];
/* Laws 21/22: on a no-ball only run-out / obstructing / handled-ball / hit-twice are possible; on a wide also stumped and hit-wicket. */
export const NOBALL_WICKETS=['run_out','retired_out','obstructing','handled_ball','hit_twice'];
export const WIDE_WICKETS=[...NOBALL_WICKETS,'stumped','hit_wicket'];
export function project(inn,rules={}){
 let bp=rules.ballsPerOver||6, score={runs:0,wickets:0,balls:0,extras:{wide:0,noBall:0,bye:0,legBye:0,penalty:0,overthrow:0},subs:[],batters:{},bowlers:{},fielders:{},fow:[],commentary:[],recent:[],striker:inn.striker,nonStriker:inn.nonStriker,bowler:inn.bowler,freeHit:false,fallOfWickets:[]};
 const batter=id=>score.batters[id]??={runs:0,balls:0,fours:0,sixes:0,out:null};
 const bowl=id=>score.bowlers[id]??={balls:0,runs:0,wickets:0,wides:0,noBalls:0};
 const field=id=>score.fielders[id]??={catches:0,stumpings:0,runOuts:0,assists:0};
 /* a batter leaves the crease between balls: retired hurt (no wicket, may return), retired out / timed out (a wicket, no bowler credit) */
 const takeOff=(id,kind)=>{const z=batter(id);if(kind){score.wickets++;z.out={kind,bowlerId:null,fielderId:null,assistId:null};score.fow.push({runs:score.runs,wicket:score.wickets,playerId:id,ball:score.balls})}else z.retired=true;if(score.striker===id)score.striker='';if(score.nonStriker===id)score.nonStriker=''};
 for(const e of inn.events){if(e.type==='void')continue;if(e.type==='swap'){[score.striker,score.nonStriker]=[score.nonStriker,score.striker];continue}if(e.type==='set_batter'){score[e.position]=e.playerId;if(score.batters[e.playerId]?.retired)delete score.batters[e.playerId].retired;continue}
  if(e.type==='retire'){takeOff(e.playerId,e.kind==='out'?'retired_out':null);continue}if(e.type==='timed_out'){takeOff(e.playerId,'timed_out');continue}
  /* penalty runs belong to the side they are awarded to; a copy awarded to the other side is ignored here (see carryPenalties) */
  if(e.type==='penalty'){if(!e.awardedTo||e.awardedTo===inn.batting){score.runs+=e.runs;score.extras.penalty+=e.runs}continue}
  if(e.type==='substitute'){score.subs.push({teamId:e.teamId,inId:e.inId,outId:e.outId||'',kind:e.kind});continue}if(e.type==='set_bowler'){score.bowler=e.playerId;continue}if(e.type!=='ball')continue;
  const s=e.strikerId||score.striker,n=e.nonStrikerId||score.nonStriker,b=e.bowlerId||score.bowler;
  let runs=(e.bat||0)+(e.wide||0)+(e.noBall||0)+(e.bye||0)+(e.legBye||0);score.runs+=runs;
  for(let k of ['wide','noBall','bye','legBye'])score.extras[k]+=(e[k]||0);
  const ot=otBat(e);score.extras.overthrow+=ot;
  if(s){let z=batter(s);z.runs+=(e.bat||0)-ot;if(!e.wide)z.balls++;if(isFour(e))z.fours++;if(isSix(e))z.sixes++}
  if(b){let z=bowl(b);z.runs+=(e.bat||0)+(e.wide||0)+(e.noBall||0);z.wides+=e.wide||0;z.noBalls+=e.noBall||0;if(isLegal(e))z.balls++}
  if(isLegal(e))score.balls++;
  if(e.wicket){const w=e.wicket;score.wickets++;if(w.playerId){batter(w.playerId).out={kind:w.kind,bowlerId:bowlerWicket.includes(w.kind)?b:null,fielderId:w.fielderId||null,assistId:w.assistId||null}};
   if(b&&bowlerWicket.includes(w.kind))bowl(b).wickets++;
   if(w.fielderId){let z=field(w.fielderId);if(w.kind==='caught')z.catches++;if(w.kind==='stumped')z.stumpings++;if(w.kind==='run_out')z.runOuts++}if(w.assistId&&w.kind==='run_out')field(w.assistId).assists++;
   score.fow.push({runs:score.runs,wicket:score.wickets,playerId:w.playerId,ball:score.balls});
  }
  if((e.completed||0)%2){[score.striker,score.nonStriker]=[score.nonStriker,score.striker]}
  if(isLegal(e)&&score.balls%bp===0){[score.striker,score.nonStriker]=[score.nonStriker,score.striker]}
  if(e.wicket?.playerId===score.striker)score.striker='';if(e.wicket?.playerId===score.nonStriker)score.nonStriker='';
  score.freeHit=!!rules.freeHit&&(e.noBall>0 || (score.freeHit&&!isLegal(e))); 
  score.recent.push(e);score.commentary.push({ball:isLegal(e)?Math.floor((score.balls-1)/bp)+'.'+((score.balls-1)%bp+1):Math.floor(score.balls/bp)+'.'+(score.balls%bp+1),text:e.comment||[e.wide?'Wide':'',e.noBall?'No ball':'',e.wicket?'WICKET':'',`${runs} runs`].filter(Boolean).join(' · '),event:e,sid:s,bid:b});
 }
 score.overs=`${Math.floor(score.balls/bp)}.${score.balls%bp}`;score.runRate=score.balls?score.runs*bp/score.balls:0;score.recent=score.recent.slice(-8);return score;
}
export function record(inn,details,rules){if(inn.status!=='live')throw Error('Innings ended');let p=project(inn,rules);if(!p.striker||!p.nonStriker||!p.bowler)throw Error('Select striker, non-striker and bowler');if(details.wide&&details.noBall)throw Error('Wide and no-ball together not supported');if([details.bat,details.wide,details.noBall,details.bye,details.legBye].some(v=>v!==undefined&&(!Number.isInteger(Number(v))||Number(v)>100)))throw Error('Runs must be valid nonnegative integers below 101');if(details.wicket?.playerId&&![p.striker,p.nonStriker].includes(details.wicket.playerId))throw Error('Dismissed player must be on field');if(p.striker===p.nonStriker)throw Error('Select two distinct batters');if(details.wide<0||details.noBall<0||details.bat<0||details.bye<0||details.legBye<0)throw Error('Negative runs');if(details.bye&&details.legBye)throw Error('Choose either byes or leg-byes');if(details.wicket?.kind==='caught'&&!details.wicket.fielderId)throw Error('Catcher required');if(details.wicket?.kind==='run_out'&&!details.wicket.fielderId)throw Error('Run-out fielder required');if(details.wicket&&p.freeHit&&bowlerWicket.includes(details.wicket.kind))throw Error('That dismissal is disallowed on free hit');if(details.wicket){const k=details.wicket.kind;if(details.noBall&&!NOBALL_WICKETS.includes(k))throw Error('That dismissal is not possible on a no-ball');if(details.wide&&!WIDE_WICKETS.includes(k))throw Error('That dismissal is not possible on a wide')}
 if(details.wicket&&['timed_out','retired_hurt'].includes(details.wicket.kind))throw Error('Timed out and retirements happen between balls: use the Retire / Timed out option');
 if(details.wicket?.kind==='stumped'&&p.subs.some(s=>s.kind==='fielding'&&s.inId===details.wicket.fielderId))throw Error('A substitute cannot keep wicket, so he cannot be credited with a stumping');
 if(rules?.maxWickets&&p.wickets>=rules.maxWickets)throw Error('All out - the innings is over');
 if(rules?.maxBalls&&p.balls>=rules.maxBalls)throw Error('Overs are complete - the innings is over');
 if(details.completed!==undefined&&details.completed!==null&&(!Number.isInteger(Number(details.completed))||Number(details.completed)<0||Number(details.completed)>100))throw Error('Completed runs must be a whole number from 0 to 100');
 if(details.overthrow!==undefined){const o=Number(details.overthrow),tot=(+details.bat||0)+(+details.wide||0)+(+details.bye||0)+(+details.legBye||0);if(!Number.isInteger(o)||o<0||o>100)throw Error('Overthrow runs must be a whole number from 0 to 100');if(o>tot)throw Error('Overthrow runs cannot exceed the runs on the delivery')}
 let e=delivery(details);e.strikerId=p.striker;e.nonStrikerId=p.nonStriker;e.bowlerId=p.bowler;inn.events.push(e);return e}
export function correct(db,matchId,innNo,eventId,reason){if(!reason?.trim())throw Error('Correction reason required');let m=db.matches.find(x=>x.id===matchId),inn=m.innings[innNo];let at=inn.events.findIndex(x=>x.id===eventId);if(at<0)throw Error('Event not found');let original=inn.events[at];inn.events.splice(at,1);db.audit.push({id:uid(),matchId,eventId,original,action:'correction',reason,at:new Date().toISOString()});return original}
export function setPosition(inn,position,playerId,m=null){if(inn.status!=='live')throw Error('Innings is completed');if(!playerId)throw Error('Select a player');if(!['striker','nonStriker','bowler'].includes(position))throw Error('Invalid position');if(position!=='bowler'&&playerId===(position==='striker'?project(inn).nonStriker:project(inn).striker))throw Error('Same batter twice');if(m){const bad=cantPlay(m,playerId,position==='bowler'?'bowl':'bat');if(bad)throw Error(bad)}
 if(position!=='bowler'&&project(inn).batters[playerId]?.out)throw Error('That batter is already out');
 inn.events.push({id:uid(),type:position==='bowler'?'set_bowler':'set_batter',position,playerId})}
/* Points: tournament.points = {win,tie,noResult} (defaults 2 / 1 / 1; a loss is always 0). A match whose status is 'no_result' or 'abandoned'
   (rain, walkover-less wash-out) counts as played for both sides and gives each `noResult` points; it adds no runs/balls to NRR.
   Order: points, wins, net run rate, then head-to-head wins between the tied teams. */
export const isNR=m=>m.status==='no_result'||m.status==='abandoned';
export const isFinal=m=>m.status==='completed'||isNR(m);
export const DEFAULT_POINTS={win:2,tie:1,noResult:1};
/* Configurable tie-breakers. Points always come first; then the tournament's own order (t.tieBreakers), default wins → NRR → head-to-head.
   Teams still level after every listed rule keep their registration order. */
export const TIEBREAKERS={wins:'Most wins',nrr:'Net run rate',h2h:'Head-to-head (wins between the tied teams)',lessLosses:'Fewest losses',runsFor:'Most runs scored',runsAgainst:'Fewest runs conceded'};
export const DEFAULT_TIEBREAKERS=['wins','nrr','h2h'];
/* ready-made orders offered in the tournament screens */
export const TIEBREAK_PRESETS={default:{label:'Wins → NRR → Head-to-head',order:['wins','nrr','h2h']},h2h:{label:'Head-to-head → Wins → NRR',order:['h2h','wins','nrr']},nrr:{label:'NRR → Wins → Head-to-head',order:['nrr','wins','h2h']},losses:{label:'Wins → Fewest losses → NRR',order:['wins','lessLosses','nrr']},runs:{label:'Wins → Most runs → NRR',order:['wins','runsFor','nrr']}};
export const presetOf=t=>Object.entries(TIEBREAK_PRESETS).find(([,x])=>JSON.stringify(x.order)===JSON.stringify(t?.tieBreakers?.length?t.tieBreakers:DEFAULT_TIEBREAKERS))?.[0]||'default';
export function normalizeTieBreakers(list){
 if(list===undefined||list===null||(Array.isArray(list)&&!list.length))return [...DEFAULT_TIEBREAKERS];
 if(!Array.isArray(list))throw Error('Tie-breakers must be a list');
 const out=[];for(const k of list){if(!(k in TIEBREAKERS))throw Error(`Unknown tie-breaker "${k}"`);if(!out.includes(k))out.push(k)}
 return out;
}
const TB_VALUE={wins:z=>z.w,nrr:z=>z.nrr,lessLosses:z=>-z.l,runsFor:z=>z.for,runsAgainst:z=>-z.against};
const same=(a,b)=>Math.abs(a-b)<1e-9;
export function rankRows(rows,h2h,order){
 const split=(group,keys)=>{
  if(group.length<2||!keys.length)return group;
  const [k,...rest]=keys;
  const val=k==='h2h'?z=>group.reduce((n,o)=>o===z?n:n+(h2h[z.id]?.[o.id]||0),0):TB_VALUE[k];
  const sorted=[...group].sort((a,b)=>val(b)-val(a)),out=[];
  for(let i=0;i<sorted.length;){let j=i+1;while(j<sorted.length&&same(val(sorted[j]),val(sorted[i])))j++;out.push(...split(sorted.slice(i,j),rest));i=j}
  return out;
 };
 const byPts=[...rows].sort((a,b)=>b.pts-a.pts),out=[];
 for(let i=0;i<byPts.length;){let j=i+1;while(j<byPts.length&&byPts[j].pts===byPts[i].pts)j++;out.push(...split(byPts.slice(i,j),order));i=j}
 return out;
}
/* standings(db, tournamentId, groupId?) - with a groupId only that group's teams and matches count.
   Knockout matches (match.stage other than 'group') never count towards the league / group table. */
export function standings(db,tournamentId,groupId=null){
 const t=db.tournaments.find(x=>x.id===tournamentId);if(!t)return[];
 const grp=groupId?(t.groups||[]).find(g=>g.id===groupId):null;if(groupId&&!grp)return[];
 const P={...DEFAULT_POINTS,...(t.points||{})},tab={},h2h={};
 for(const id of (grp?grp.teamIds:t.teamIds))tab[id]={id,p:0,w:0,l:0,t:0,nr:0,pts:0,for:0,against:0,ballsFor:0,ballsAgainst:0,nrr:0,bp:6};
 const beat=(a,b)=>{(h2h[a]||(h2h[a]={}))[b]=(h2h[a][b]||0)+1};
 for(const m of db.matches.filter(x=>x.tournamentId===tournamentId&&(!x.stage||x.stage==='group'))){
  if(m.status==='no_result'||m.status==='abandoned'){const x=tab[m.teamA],y=tab[m.teamB];if(!x||!y)continue;for(const r of[x,y]){r.p++;r.nr++;r.pts+=P.noResult}continue}
  if(m.status!=='completed'||m.innings.length<2)continue;
  const a=project(m.innings[0],m.rules),b=project(m.innings[1],m.rules),x=tab[m.innings[0].batting],y=tab[m.innings[1].batting];
  if(!x||!y)continue;
  const bp=m.rules.ballsPerOver||6;x.bp=y.bp=bp;
  /* a side that ran out of batters (fewer players than the other) is all out too: its full overs count */
  const ba=(a.wickets>=m.rules.maxWickets||m.innings[0].allOut?m.overs*bp:a.balls),bb=(b.wickets>=m.rules.maxWickets||m.innings[1].allOut&&b.runs<=a.runs?oversFor(m,m.innings[1])*bp:b.balls);
  x.p++;y.p++;x.for+=a.runs;x.against+=b.runs;x.ballsFor+=ba;x.ballsAgainst+=bb;y.for+=b.runs;y.against+=a.runs;y.ballsFor+=bb;y.ballsAgainst+=ba;
  const res=chaseResult(m,a,b);
  const sw=res==='tie'?soWinner(m):null;
  if(res==='tie'&&!sw){x.t++;y.t++;x.pts+=P.tie;y.pts+=P.tie}
  else if(sw){const win=sw===x.id?x:y,lose=win===x?y:x;win.w++;win.pts+=P.win;lose.l++;beat(win.id,lose.id)}
  else{const win=res==='defend'?x:y,lose=win===x?y:x;win.w++;win.pts+=P.win;lose.l++;beat(win.id,lose.id)}
 }
 /* A walkover: played, points for a win to the side that was there, and nothing for run rate. */
 for(const f of db.fixtures||[]){
  if(f.tournamentId!==tournamentId||!f.walkover||!f.winner||(f.stage&&f.stage!=='group'))continue;
  const win=tab[f.winner],lose=tab[f.winner===f.home?f.away:f.home];if(!win||!lose)continue;
  win.p++;lose.p++;win.w++;win.pts+=P.win;lose.l++;beat(win.id,lose.id);
 }
 return rankRows(Object.values(tab).map(z=>({...z,nrr:z.ballsFor&&z.ballsAgainst?(z.for*(z.bp||6)/z.ballsFor-z.against*(z.bp||6)/z.ballsAgainst):0})),h2h,normalizeTieBreakers(t.tieBreakers));
}
export function career(db){let stats={};const row=id=>stats[id]??={id,runs:0,balls:0,fours:0,sixes:0,outs:0,wickets:0,bowlingRuns:0,bowlingBalls:0,catches:0,stumpings:0,runOuts:0,assists:0,matches:new Set()};for(let m of db.matches)for(let inn of m.innings){let p=project(inn,m.rules);for(let[id,z]of Object.entries(p.batters)){let r=row(id);r.runs+=z.runs;r.balls+=z.balls;r.fours+=z.fours;r.sixes+=z.sixes;r.outs+=+!!z.out;r.matches.add(m.id)}for(let[id,z]of Object.entries(p.bowlers)){let r=row(id);r.wickets+=z.wickets;r.bowlingRuns+=z.runs;r.bowlingBalls+=z.balls;r.matches.add(m.id)}for(let[id,z]of Object.entries(p.fielders)){let r=row(id);r.catches+=z.catches;r.stumpings+=z.stumpings;r.runOuts+=z.runOuts;r.assists+=z.assists;r.matches.add(m.id)}}return Object.values(stats).map(z=>({...z,matches:z.matches.size,average:z.outs?z.runs/z.outs:null,strikeRate:z.balls?100*z.runs/z.balls:0,economy:z.bowlingBalls?6*z.bowlingRuns/z.bowlingBalls:0}))}

/* ───────────── Step 1 additions: retirements, penalty runs, substitutes, revised target, redo ───────────── */
const nowIso=()=>new Date().toISOString();
const wholeNumber=(v,lo,hi,name)=>{const n=Number(v);if(v===''||v===null||v===undefined||!Number.isInteger(n)||n<lo||n>hi)throw Error(`${name} must be a whole number from ${lo} to ${hi}`);return n};

/* Retired hurt / retired out / timed out. These happen BETWEEN balls, so they are their own events, not a ball with a wicket.
   hurt  → not a wicket, the batter may come back later (setPosition clears the retired flag)
   out   → a wicket, no bowler credit
   The batter must be at the crease (so for "timed out" pick the incoming batter first, then record it). */
function offBall(inn,type,{playerId,kind},rules){
 if(inn.status!=='live')throw Error('Innings ended');
 const p=project(inn,rules);
 if(!playerId||![p.striker,p.nonStriker].includes(playerId))throw Error('Only a batter at the crease can be taken off');
 if(rules?.maxWickets&&p.wickets>=rules.maxWickets&&!(type==='retire'&&kind==='hurt'))throw Error('All out - the innings is over');
 const e={id:uid(),type,playerId,...(kind?{kind}:{}),at:nowIso()};inn.events.push(e);return e;
}
export function retire(inn,{playerId,kind='hurt'}={},rules){
 if(!['hurt','out'].includes(kind))throw Error('Retirement must be "hurt" or "out"');
 return offBall(inn,'retire',{playerId,kind},rules);
}
export const timedOut=(inn,{playerId}={},rules)=>offBall(inn,'timed_out',{playerId},rules);

/* Penalty runs (e.g. 5 for misconduct or a fielding offence). They go to `teamId`'s total, never to a batter or bowler, and are not a ball.
   If that side is not batting yet, the event waits in the current innings and carryPenalties() moves it into their innings when it starts. */
export function awardPenalty(m,{teamId,runs=5,reason=''}={}){
 if(isFinal(m))throw Error('The match is already complete');
 if(![m.teamA,m.teamB].includes(teamId))throw Error('Choose one of the two teams');
 runs=wholeNumber(runs,1,20,'Penalty runs');
 const e={id:uid(),type:'penalty',runs,awardedTo:teamId,reason:String(reason||'').trim().slice(0,120),at:nowIso()};
 const idx=m.innings.findIndex(i=>i.batting===teamId);
 if(idx>=0){
  m.innings[idx].events.push(e);
  const chase=idx===0&&m.innings[1];if(chase&&chase.target&&!chase.revised)chase.target+=runs;
 }else m.innings.at(-1).events.push(e);
 return e;
}
export function carryPenalties(m,next){
 for(const inn of m.innings){if(inn===next||inn.batting===next.batting)continue;
  for(const e of inn.events)if(e.type==='penalty'&&e.awardedTo===next.batting&&!next.events.some(x=>x.carriedFrom===e.id))next.events.push({...e,id:uid(),carriedFrom:e.id})}
 return next;
}

/* Substitutes. 'fielding': an injured fielder is replaced for fielding only (cannot bat, bowl or keep wicket).
   'concussion': a like-for-like replacement who may bat and bowl; the player taken off cannot play again. */
export const SUB_KINDS=['fielding','concussion'];
export const subsOf=m=>(m?.innings||[]).flatMap(i=>i.events.filter(e=>e.type==='substitute'));
export function cantPlay(m,playerId,role){
 const subs=subsOf(m);
 if(subs.some(s=>s.kind==='concussion'&&s.outId===playerId))return 'That player was replaced and cannot play again';
 if(role!=='field'&&subs.some(s=>s.kind==='fielding'&&s.inId===playerId))return 'A substitute fielder cannot bat or bowl';
 return '';
}
export function substitute(db,m,{teamId,inId,outId='',kind='fielding',reason=''}={}){
 if(isFinal(m))throw Error('The match is already complete');
 const inn=m.innings.at(-1);if(!inn||inn.status!=='live')throw Error('Substitutes can only be named while an innings is live');
 if(!SUB_KINDS.includes(kind))throw Error('Substitute must be "fielding" or "concussion"');
 if(![m.teamA,m.teamB].includes(teamId))throw Error('Choose one of the two teams');
 if(!db.players.some(x=>x.id===inId))throw Error('Substitute player not found');
 const roster=db.teams.find(t=>t.id===teamId)?.roster||[],other=db.teams.find(t=>t.id===(teamId===m.teamA?m.teamB:m.teamA))?.roster||[];
 if(other.includes(inId))throw Error('That player belongs to the other team');
 if(outId&&!roster.includes(outId))throw Error('The player being replaced must be in this team');
 if(kind==='concussion'&&!outId)throw Error('Say who is being replaced');
 if(inId===outId)throw Error('Choose two different players');
 if(subsOf(m).some(s=>s.inId===inId))throw Error('That player is already a substitute in this match');
 if(subsOf(m).some(s=>s.kind==='concussion'&&s.outId===inId))throw Error('That player was replaced and cannot come back');
 const e={id:uid(),type:'substitute',teamId,inId,outId,kind,reason:String(reason||'').trim().slice(0,120),at:nowIso()};
 inn.events.push(e);return e;
}

/* ───── overs available to an innings (a revised target can shorten the chase) ───── */
export const oversFor=(m,inn)=>inn?.revised?.overs??m.overs;
export const ballsFor=(m,inn)=>oversFor(m,inn)*(m.rules?.ballsPerOver||6);
/* Is this innings finished by overs, wickets or reaching the target? */
export function inningsState(m,inn){
 const p=project(inn,m.rules);
 if(inn.target&&p.runs>=inn.target)return {over:true,reason:'target'};
 if(p.wickets>=(m.rules?.maxWickets||10))return {over:true,reason:'wickets'};
 if(p.balls>=ballsFor(m,inn))return {over:true,reason:'overs'};
 return {over:false,reason:''};
}
/* Manual revised target (rain / DLS worked out by the umpires or the committee; this app does NOT compute DLS).
   Only while the chase is live. May be set again; every change is kept in inn.revisions and in the audit log. */
export function reviseTarget(db,m,{target,overs,reason}={}){
 const inn=m.innings[1];if(!inn||inn.status!=='live'||isFinal(m))throw Error('A revised target can only be set while the chase is live');
 if(!String(reason||'').trim())throw Error('Reason required (for example rain, DLS)');
 target=wholeNumber(target,1,9999,'Revised target');overs=wholeNumber(overs,1,m.overs,'Revised overs');
 const bp=m.rules?.ballsPerOver||6,faced=project(inn,m.rules).balls;
 if(overs*bp<faced)throw Error('The chasing side has already faced more balls than that');
 const rev={from:inn.revised?.from??inn.target??null,target,overs,reason:String(reason).trim().slice(0,150),at:nowIso()};
 inn.revisions=[...(inn.revisions||[]),rev];inn.revised=rev;inn.target=target;
 db?.audit?.push({id:uid(),matchId:m.id,action:'revised_target',reason:rev.reason,original:{target:rev.from,overs:m.overs},revised:{target,overs},at:rev.at});
 return rev;
}
export function clearRevisedTarget(db,m,reason='Revision withdrawn'){
 const inn=m.innings[1];if(!inn?.revised)throw Error('No revised target to remove');
 inn.target=project(m.innings[0],m.rules).runs+1;delete inn.revised;
 db?.audit?.push({id:uid(),matchId:m.id,action:'revised_target_cleared',reason,at:nowIso()});
 return inn.target;
}
/* Who won the chase? 'chase' | 'defend' | 'tie'. With a revised target the chasing side needs `target` runs; target-1 is a tie. */
export function chaseResult(m,x,y){
 const inn=m.innings[1],t=inn?.revised?inn.target:null;
 if(t!=null)return y.runs>=t?'chase':y.runs===t-1?'tie':'defend';
 return y.runs>x.runs?'chase':y.runs<x.runs?'defend':'tie';
}

/* ───── Super Over ─────
   A tied match can be settled by a Super Over. It is stored INSIDE the match as m.so (a small match of its own: same teams, 1 over, 2 wickets)
   and is NOT part of m.innings, so batting / bowling statistics and net run rate of the real match never change.
   Winner = whoever scored more in the Super Over; a tied Super Over gives no winner (start another). */
export const SO_DEFAULTS={overs:1,maxWickets:2};
export function soWinner(m){
 const s=m?.so;if(!s||s.status!=='completed'||(s.innings||[]).length<2)return null;
 const x=project(s.innings[0],s.rules),y=project(s.innings[1],s.rules),r=chaseResult(s,x,y);
 return r==='chase'?s.innings[1].batting:r==='defend'?s.innings[0].batting:null;
}
/* A match that ended level (not abandoned) and has no Super Over winner yet */
export function needsSO(m){
 if(!m||m.status!=='completed'||(m.innings||[]).length<2||soWinner(m))return false;
 return chaseResult(m,project(m.innings[0],m.rules),project(m.innings[1],m.rules))==='tie';
}
export function startSO(m,{overs=SO_DEFAULTS.overs,maxWickets=SO_DEFAULTS.maxWickets}={}){
 if(!needsSO(m))throw Error('A Super Over is only for a tied match');
 if(m.so&&m.so.status==='live')throw Error('A Super Over is already in progress');
 overs=Math.max(1,Math.min(5,Math.floor(+overs||1)));maxWickets=Math.max(1,Math.min(10,Math.floor(+maxWickets||2)));
 const first=m.innings[1].batting,second=m.innings[1].bowling;            // the side that chased bats first
 if(m.so){m.soHistory=[...(m.soHistory||[]),m.so]}
 m.so={id:uid(),teamA:first,teamB:second,overs,rules:{...m.rules,maxWickets,maxOversPerBowler:overs},innings:[emptyInnings(first,second)],status:'live',createdAt:new Date().toISOString(),result:'',tournamentId:m.tournamentId||null,parentId:m.id,isSuperOver:true,round:(m.soHistory?.length||0)+1,scorerEmail:m.scorerEmail||'',xi:m.xi?JSON.parse(JSON.stringify(m.xi)):undefined};
 return m.so;
}

/* ───── undo with redo ─────
   Redo is offered right after an undo, and only until anything else changes (new ball, new batter...).
   If the undone ball had ended the innings or the match, the CALLER must run its end-of-innings check again after redoBall (the app does).
   It is deliberately NOT persisted: it lives in memory for the current session. */
const REDO=new WeakMap();
const sig=inn=>inn.events.length+':'+(inn.events.at(-1)?.id||'');
export function undoBall(db,m,reason){
 let ix=m.innings.length-1,inn=m.innings[ix];
 if(!inn.events.some(e=>e.type==='ball')&&ix>0){ix--;inn=m.innings[ix]}
 const last=[...inn.events].reverse().find(e=>e.type==='ball');if(!last)throw Error('No delivery to undo');
 const at=inn.events.indexOf(last);
 correct(db,m.id,ix,last.id,reason);
 let reopened=false;
 if(ix<m.innings.length-1)m.innings.splice(ix+1);
 inn.status='live';delete inn.allOut;
 if(isFinal(m)){m.status='live';m.result='';reopened=true}
 REDO.set(m,{innNo:ix,at,event:last,sig:sig(inn)});
 return {event:last,innNo:ix,reopened};
}
/* A correction in the middle of the innings makes a waiting redo meaningless. */
export const clearRedo=m=>REDO.delete(m);
export function canRedo(m){const r=REDO.get(m);if(!r)return false;const inn=m.innings[r.innNo];return !!inn&&inn.status==='live'&&sig(inn)===r.sig}
export function redoBall(db,m){
 const r=REDO.get(m);if(!r||!canRedo(m))throw Error('Nothing to redo');
 const inn=m.innings[r.innNo];inn.events.splice(r.at,0,r.event);
 db?.audit?.push({id:uid(),matchId:m.id,eventId:r.event.id,action:'redo',reason:'Undo reversed',at:nowIso()});
 REDO.delete(m);return r.event;
}
