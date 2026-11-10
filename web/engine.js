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
const bowlerWicket=['bowled','caught','lbw','stumped','hit_wicket'];
/* Laws 21/22: on a no-ball only run-out / obstructing / handled-ball / hit-twice are possible; on a wide also stumped and hit-wicket. */
export const NOBALL_WICKETS=['run_out','retired_out','obstructing','handled_ball','hit_twice'];
export const WIDE_WICKETS=[...NOBALL_WICKETS,'stumped','hit_wicket'];
export function project(inn,rules={}){
 let bp=rules.ballsPerOver||6, score={runs:0,wickets:0,balls:0,extras:{wide:0,noBall:0,bye:0,legBye:0},batters:{},bowlers:{},fielders:{},fow:[],commentary:[],recent:[],striker:inn.striker,nonStriker:inn.nonStriker,bowler:inn.bowler,freeHit:false,fallOfWickets:[]};
 const batter=id=>score.batters[id]??={runs:0,balls:0,fours:0,sixes:0,out:null};
 const bowl=id=>score.bowlers[id]??={balls:0,runs:0,wickets:0,wides:0,noBalls:0};
 const field=id=>score.fielders[id]??={catches:0,stumpings:0,runOuts:0,assists:0};
 for(const e of inn.events){if(e.type==='void')continue;if(e.type==='swap'){[score.striker,score.nonStriker]=[score.nonStriker,score.striker];continue}if(e.type==='set_batter'){score[e.position]=e.playerId;continue}if(e.type==='set_bowler'){score.bowler=e.playerId;continue}if(e.type!=='ball')continue;
  const s=e.strikerId||score.striker,n=e.nonStrikerId||score.nonStriker,b=e.bowlerId||score.bowler;
  let runs=(e.bat||0)+(e.wide||0)+(e.noBall||0)+(e.bye||0)+(e.legBye||0);score.runs+=runs;
  for(let k of ['wide','noBall','bye','legBye'])score.extras[k]+=(e[k]||0);
  if(s){let z=batter(s);z.runs+=e.bat||0;if(!e.wide)z.balls++;if(isFour(e))z.fours++;if(isSix(e))z.sixes++}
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
  score.recent.push(e);score.commentary.push({ball:isLegal(e)?Math.floor((score.balls-1)/bp)+'.'+((score.balls-1)%bp+1):Math.floor(score.balls/bp)+'.'+(score.balls%bp+1),text:e.comment||[e.wide?'Wide':'',e.noBall?'No ball':'',e.wicket?'WICKET':'',`${runs} runs`].filter(Boolean).join(' · '),event:e});
 }
 score.overs=`${Math.floor(score.balls/bp)}.${score.balls%bp}`;score.runRate=score.balls?score.runs*bp/score.balls:0;score.recent=score.recent.slice(-8);return score;
}
export function record(inn,details,rules){if(inn.status!=='live')throw Error('Innings ended');let p=project(inn,rules);if(!p.striker||!p.nonStriker||!p.bowler)throw Error('Select striker, non-striker and bowler');if(details.wide&&details.noBall)throw Error('Wide and no-ball together not supported');if([details.bat,details.wide,details.noBall,details.bye,details.legBye].some(v=>v!==undefined&&(!Number.isInteger(Number(v))||Number(v)>100)))throw Error('Runs must be valid nonnegative integers below 101');if(details.wicket?.playerId&&![p.striker,p.nonStriker].includes(details.wicket.playerId))throw Error('Dismissed player must be on field');if(p.striker===p.nonStriker)throw Error('Select two distinct batters');if(details.wide<0||details.noBall<0||details.bat<0||details.bye<0||details.legBye<0)throw Error('Negative runs');if(details.bye&&details.legBye)throw Error('Choose either byes or leg-byes');if(details.wicket?.kind==='caught'&&!details.wicket.fielderId)throw Error('Catcher required');if(details.wicket?.kind==='run_out'&&!details.wicket.fielderId)throw Error('Run-out fielder required');if(details.wicket&&p.freeHit&&bowlerWicket.includes(details.wicket.kind))throw Error('That dismissal is disallowed on free hit');if(details.wicket){const k=details.wicket.kind;if(details.noBall&&!NOBALL_WICKETS.includes(k))throw Error('That dismissal is not possible on a no-ball');if(details.wide&&!WIDE_WICKETS.includes(k))throw Error('That dismissal is not possible on a wide')}
 if(rules?.maxWickets&&p.wickets>=rules.maxWickets)throw Error('All out - the innings is over');
 if(rules?.maxBalls&&p.balls>=rules.maxBalls)throw Error('Overs are complete - the innings is over');
 if(details.completed!==undefined&&details.completed!==null&&(!Number.isInteger(Number(details.completed))||Number(details.completed)<0||Number(details.completed)>100))throw Error('Completed runs must be a whole number from 0 to 100');
 if(details.overthrow!==undefined){const o=Number(details.overthrow),tot=(+details.bat||0)+(+details.wide||0)+(+details.bye||0)+(+details.legBye||0);if(!Number.isInteger(o)||o<0||o>100)throw Error('Overthrow runs must be a whole number from 0 to 100');if(o>tot)throw Error('Overthrow runs cannot exceed the runs on the delivery')}
 let e=delivery(details);e.strikerId=p.striker;e.nonStrikerId=p.nonStriker;e.bowlerId=p.bowler;inn.events.push(e);return e}
export function correct(db,matchId,innNo,eventId,reason){if(!reason?.trim())throw Error('Correction reason required');let m=db.matches.find(x=>x.id===matchId),inn=m.innings[innNo];let at=inn.events.findIndex(x=>x.id===eventId);if(at<0)throw Error('Event not found');let original=inn.events[at];inn.events.splice(at,1);db.audit.push({id:uid(),matchId,eventId,original,action:'correction',reason,at:new Date().toISOString()});return original}
export function setPosition(inn,position,playerId){if(inn.status!=='live')throw Error('Innings is completed');if(!playerId)throw Error('Select a player');if(!['striker','nonStriker','bowler'].includes(position))throw Error('Invalid position');if(position!=='bowler'&&playerId===(position==='striker'?project(inn).nonStriker:project(inn).striker))throw Error('Same batter twice');inn.events.push({id:uid(),type:position==='bowler'?'set_bowler':'set_batter',position,playerId})}
export function inningsStats(m){return m.innings.map(i=>project(i,m.rules))}
/* Points: tournament.points = {win,tie,noResult} (defaults 2 / 1 / 1; a loss is always 0). A match whose status is 'no_result' or 'abandoned'
   (rain, walkover-less wash-out) counts as played for both sides and gives each `noResult` points; it adds no runs/balls to NRR.
   Order: points, wins, net run rate, then head-to-head wins between the tied teams. */
export const isNR=m=>m.status==='no_result'||m.status==='abandoned';
export const isFinal=m=>m.status==='completed'||isNR(m);
export const DEFAULT_POINTS={win:2,tie:1,noResult:1};
export function standings(db,tournamentId){
 const t=db.tournaments.find(x=>x.id===tournamentId);if(!t)return[];
 const P={...DEFAULT_POINTS,...(t.points||{})},tab={},h2h={};
 for(const id of t.teamIds)tab[id]={id,p:0,w:0,l:0,t:0,nr:0,pts:0,for:0,against:0,ballsFor:0,ballsAgainst:0,nrr:0,bp:6};
 const beat=(a,b)=>{(h2h[a]||(h2h[a]={}))[b]=(h2h[a][b]||0)+1};
 for(const m of db.matches.filter(x=>x.tournamentId===tournamentId)){
  if(m.status==='no_result'||m.status==='abandoned'){const x=tab[m.teamA],y=tab[m.teamB];if(!x||!y)continue;for(const r of[x,y]){r.p++;r.nr++;r.pts+=P.noResult}continue}
  if(m.status!=='completed'||m.innings.length<2)continue;
  const a=project(m.innings[0],m.rules),b=project(m.innings[1],m.rules),x=tab[m.innings[0].batting],y=tab[m.innings[1].batting];
  if(!x||!y)continue;
  const bp=m.rules.ballsPerOver||6;x.bp=y.bp=bp;
  const ba=(a.wickets>=m.rules.maxWickets?m.overs*bp:a.balls),bb=(b.wickets>=m.rules.maxWickets?m.overs*bp:b.balls);
  x.p++;y.p++;x.for+=a.runs;x.against+=b.runs;x.ballsFor+=ba;x.ballsAgainst+=bb;y.for+=b.runs;y.against+=a.runs;y.ballsFor+=bb;y.ballsAgainst+=ba;
  if(a.runs===b.runs){x.t++;y.t++;x.pts+=P.tie;y.pts+=P.tie}
  else{const win=a.runs>b.runs?x:y,lose=win===x?y:x;win.w++;win.pts+=P.win;lose.l++;beat(win.id,lose.id)}
 }
 return Object.values(tab).map(z=>({...z,nrr:z.ballsFor&&z.ballsAgainst?(z.for*(z.bp||6)/z.ballsFor-z.against*(z.bp||6)/z.ballsAgainst):0}))
  .sort((a,b)=>b.pts-a.pts||b.w-a.w||b.nrr-a.nrr||((h2h[b.id]?.[a.id]||0)-(h2h[a.id]?.[b.id]||0)));
}
export function career(db){let stats={};const row=id=>stats[id]??={id,runs:0,balls:0,fours:0,sixes:0,outs:0,wickets:0,bowlingRuns:0,bowlingBalls:0,catches:0,stumpings:0,runOuts:0,assists:0,matches:new Set()};for(let m of db.matches)for(let inn of m.innings){let p=project(inn,m.rules);for(let[id,z]of Object.entries(p.batters)){let r=row(id);r.runs+=z.runs;r.balls+=z.balls;r.fours+=z.fours;r.sixes+=z.sixes;r.outs+=+!!z.out;r.matches.add(m.id)}for(let[id,z]of Object.entries(p.bowlers)){let r=row(id);r.wickets+=z.wickets;r.bowlingRuns+=z.runs;r.bowlingBalls+=z.balls;r.matches.add(m.id)}for(let[id,z]of Object.entries(p.fielders)){let r=row(id);r.catches+=z.catches;r.stumpings+=z.stumpings;r.runOuts+=z.runOuts;r.assists+=z.assists;r.matches.add(m.id)}}return Object.values(stats).map(z=>({...z,matches:z.matches.size,average:z.outs?z.runs/z.outs:null,strikeRate:z.balls?100*z.runs/z.balls:0,economy:z.bowlingBalls?6*z.bowlingRuns/z.bowlingBalls:0}))}
