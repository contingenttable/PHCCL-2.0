/* Page renderers, part 2: teams, profiles, tournaments, statistics, live centre, settings. */
import {esc,icon,oversStr,fx,dateStr,dayStr,nameplate,friendlyErr} from './util.js';
import {S,name,teamById,matchById} from './state.js';
import {leaderboards,records,teamProfile,playerProfile,statTables,teamResults,outcome,resultText,careerFor} from './insights.js';
import {spark,ring,donut} from './charts.js';
import {tabs,tile,head,empty,tbl,pl,tl,matchCard,formChips,dismissal,av} from './ui.js';
import {pointsTable} from './views.js';
import {tourClashes,champion,pendingTies,sideLabel,isKnockout} from './tournament.js';
import {playerDirectory} from './directory.js';
import {canDeclareXi,canSeeApi} from './perms.js';
import {xiOf} from './xi.js';
import {fixtureCard,dateBlock,whenParts} from './fixture-card.js';
import {whenStr} from './dt.js';
import {skelSquad} from './viewer.js';
import {cardRow,playerCard} from './playercard.js';
import {accountHero,securityCard} from './account-ui.js';
import {setCard,actionTile,fileTile,themeTile,accentTile,setTabs,kpi} from './settings-ui.js';
import {ACCENTS,getAccent} from './accent.js';
import {getCloud,viaGateway,cloudReady,loggedIn,isAdmin,isSuperAdmin,myRoles,hasRole,loginUser} from './cloud.js';
import {who,pinSet,pinIsDefault} from './gate.js';
import {canCreateTeam,canEditTeam,canEditPlayer,canWipeData,canLinkPlayer,canReleasePlayer} from './perms.js';
import {releaseLogHtml} from './release-ui.js';
import {releaseHistory} from './release.js';
import {resolveLinkedPlayer,teamCapacities,selfLinkChoices} from './identity.js';

/* ---------- TEAMS ---------- */
export function teams(){
 const db=S.db,tab=S.ui.teamsTab==='players'?'players':'teams';
 const myIds=new Set(S.myTeamIds||[]),capOf=Object.fromEntries(teamCapacities(db,S.myTeamRows||[],myRoles()).map(c=>[c.team.id,c.capacity]));
 const pf=S.profile||null,pn=x=>String(x||'').trim().toLowerCase(),isProfTeam=t=>!!pf&&((pf.team_id&&(t.id===String(pf.team_id)||t.cloudId===String(pf.team_id)))||(pf.team_name&&pn(t.name)===pn(pf.team_name)));
 const sorted=db.teams.slice().sort((a,b)=>(isProfTeam(b)-isProfTeam(a))||0);
 const cards=sorted.map(t=>{const p=teamProfile(db,t.id),mine=myIds.has(t.id)||(!!t.cloudId&&myIds.has(t.cloudId))||isProfTeam(t);return `<a class="tcard card${mine?' mine':''}" href="#/team/${esc(t.id)}"><div class="tc-h">${av(t.id,'xl')}<div><b>${esc(t.name)}</b><small>${t.roster.length} players${mine?` · <span class="chip ok chip-xs">${capOf[t.id]==='team_admin'?'You manage this':capOf[t.id]==='scorer'?'You score':'Your team'}</span>`:''}</small></div></div><div class="tc-rec"><strong>${p.won}<i>–</i>${p.lost}</strong><small>${fx(p.winPct,0)}% win · ${p.res.length} played</small></div>${formChips(p.form)}</a>`}).join('');
 const myT=db.teams.find(isProfTeam),me=resolveLinkedPlayer(db,pf);
 const hero=myT&&pf?`<a class="myteam-hero card" href="#/team/${esc(myT.id)}">${av(myT.id,'xl')}<div class="mth-t"><span class="eyebrow">Your team</span><b>${esc(myT.name)}</b><small>${me?`Playing as <strong>${esc(me.name)}</strong> · `:''}${myT.roster.length} in the squad</small></div><span class="btn sm primary">${icon('users')}View squad</span></a>`:'';
 if(S.dirState==='loading'&&!db.teams.length)return head('Teams & players',{eyebrow:'Squads'})+skelSquad(6);
 return head('Teams & players',{eyebrow:'Squads',actions:canCreateTeam()?`<button class="btn primary" data-act="newteam">${icon('plus')}New team</button>`:''})
  +tabs([['teams','Teams'],['players','Players']],tab,'tmtab','fit')+(tab==='players'?playerDirectory():hero+(db.teams.length?`<div class="grid3 tgrid">${cards}</div>`:empty('No teams yet',canCreateTeam()?'Create a team and add players, or load the demo league.':(S.dirErr==='missing'?'The league directory is not switched on yet — ask the league admin to apply the latest database update.':loggedIn()&&cloudReady()?'Teams and squads appear here as soon as the league admin publishes them. Pull down / reopen in a moment.':'Teams appear here once the league admin approves registrations.'),canCreateTeam()?`<button class="btn primary" data-act="newteam">${icon('plus')}New team</button>${canWipeData()?`<button class="btn" data-act="demo">${icon('star')}Load demo league</button>`:''}`:''))
  );
}

/* ---------- TEAM PROFILE ---------- */
/* Team page: upcoming fixtures of this team with the Playing XI declaration for it (Team Admin / admins). */
function upcomingXi(db,t){
 const fx_=db.fixtures.filter(f=>(f.home===t.id||f.away===t.id)&&f.home&&f.away&&!f.matchId&&['scheduled','postponed'].includes(f.status)).sort((a,b)=>String(a.startsAt||'~').localeCompare(String(b.startsAt||'~'))).slice(0,6);
 if(!fx_.length)return '';
 return `<section class="card xi-up" aria-label="Upcoming matches"><div class="row between"><h3>Upcoming matches · Playing XI</h3><span class="chip chip-xs">${fx_.length}</span></div><div class="fxc-list">${fx_.map(f=>fixtureCard(f,{teamId:t.id,name,av,ok:!!xiOf(f,t.id),can:canDeclareXi(t,f)})).join('')}</div></section>`;
}
export function team(id){
 const db=S.db,p=teamProfile(db,id);if(!p&&S.dirState==='loading')return `<a class="crumb" href="#/teams">${icon('back')}Teams</a>`+skelSquad(4);if(!p)return head('Team',{back:'#/teams'})+empty('Team not found','This team no longer exists.');
 const t=p.team,tab=['overview','squad','stats'].includes(S.ui.teamTab)?S.ui.teamTab:'overview',canManage=canEditTeam(t);
 const banner=`<section class="banner-p card"><button type="button" class="icon-btn bp-qr" data-act="qrshow" data-k="team" data-v="${esc(t.name)}" data-l="${esc(t.name)}" aria-label="QR code">${icon('qr')}</button><div class="bp-bg" style="--h:${[...t.name].reduce((h,c)=>(h*31+c.charCodeAt(0))%360,0)}"></div><div class="bp-in">${av(t.id,'xxl')}<div class="bp-t"><span class="eyebrow">Team</span><h1>${esc(t.name)}</h1><div class="chips"><span class="chip">${t.roster.length} players</span><span class="chip">${p.played.length} matches</span>${formChips(p.form)}</div></div><div class="bp-r">${ring(p.winPct,fx(p.winPct,0)+'%','Win rate')}</div></div>${canManage?`<div class="bp-actions"><button class="btn primary sm" data-act="renameteam" data-id="${esc(t.id)}">${icon('edit')}Edit team</button><button class="btn sm" data-act="addplayer" data-id="${esc(t.id)}">${icon('plus')}Add player</button>${p.played.length?'':`<button class="btn sm danger icon-only" data-act="delteam" data-id="${esc(t.id)}" aria-label="Delete team" title="Delete team">${icon('trash')}</button>`}</div>`:''}</section>`;
 const tiles=`<div class="stat-strip">${tile('Played',p.res.length)}${tile('Won',p.won)}${tile('Lost',p.lost)}${tile('Tied',p.tied)}${tile('Avg score',fx(p.avg,0),`RR ${fx(p.rr,2)}`)}${tile('Highest',p.hi?`${p.hi.runs}/${p.hi.wickets}`:'—')}</div>`;
 let body='';
 if(tab==='overview'){
  const star=(r,k,u)=>r?`<a class="perf card" href="#/player/${esc(r.id)}"><span class="eyebrow">${k}</span><div class="pf-main">${av(r.id,'lg')}<div><b>${esc(name(r.id))}</b><small>${r.matches} matches</small></div><strong>${k.includes('bat')?r.runs:r.wickets}<em>${u}</em></strong></div></a>`:'';
  body=`${upcomingXi(db,t)}${tiles}<div class="grid2">${star(p.topBat,'Top batter','runs')}${star(p.topBowl,'Top bowler','wkts')}</div><div class="sect"><h2>Matches <span class="chip chip-xs">${p.played.length}</span></h2></div><div class="grid3">${p.played.slice().reverse().map(matchCard).join('')||'<div class="card muted pad">No matches yet.</div>'}</div>`;
 }else if(tab==='squad'){
  const by=Object.fromEntries(careerFor(db).map(r=>[r.id,r])),sq=p.roster.slice().sort((x,y)=>y.runs+y.wickets*20-x.runs-x.wickets*20).map(r=>db.players.find(x=>x.id===r.id)).filter(Boolean).map(pl=>cardRow(db,pl,by)),tops={runs:Math.max(0,...sq.map(x=>x.r?.runs||0)),wkts:Math.max(0,...sq.map(x=>x.r?.wickets||0))};
  body=`<div class="row between"><h2>Squad <span class="chip chip-xs">${sq.length}</span></h2>${canManage&&canReleasePlayer(t)&&sq.length?`<button class="btn sm" data-act="releaseplayer" data-t="${esc(t.id)}">${icon('swap')}Release desk</button>`:''}</div>${sq.length?`<div class="pdir-grid sq-grid">${sq.map((x,i)=>`<div class="sq-item" style="--i:${Math.min(i,12)}">${playerCard(x,{i,tops,team:false})}${canReleasePlayer(t)?`<button class="sq-rel" data-act="releaseplayer" data-t="${esc(t.id)}" data-p="${esc(x.p.id)}" aria-label="Release ${esc(x.p.name)} from ${esc(t.name)}" title="Release from team">${icon('logout')}</button>`:''}</div>`).join('')}</div>`:empty('Empty squad','Add players to this team.')}${canReleasePlayer(t)&&releaseHistory(db,t.id,1).length?`<section class="card pad rl-card"><h3>Recently released</h3>${releaseLogHtml(t.id,{limit:5})}</section>`:''}`;
 }else body=`<div class="card"><h3>Head to head</h3>${p.h2h.length?tbl(['Opponent','P','W','L','T'],p.h2h.map(h=>[tl(h.opp),h.p,h.w,h.l,h.t])):'<p class="muted">Play a few matches to see records.</p>'}</div><div class="card"><h3>Batting</h3><div class="tiles2">${tile('Highest',p.hi?`${p.hi.runs}/${p.hi.wickets}`:'—',p.hi?`${p.hi.overs} ov`:'')}${tile('Lowest',p.lo?`${p.lo.runs}/${p.lo.wickets}`:'—')}${tile('Average',fx(p.avg,1))}${tile('Run rate',fx(p.rr,2))}</div></div>`;
 return `<a class="crumb" href="#/teams">${icon('back')}Teams</a>`+banner+tabs([['overview','Overview'],['squad','Squad'],['stats','Stats']],tab,'ttab','fit stick')+`<div class="mt stack">${body}</div>`;
}

/* ---------- PLAYER PROFILE ---------- */
const BADGES=[
 ['Centurion','100+ score',p=>p.hundreds,1,'star'],['Half-century','50+ score',p=>p.fifties+p.hundreds,1,'bat'],
 ['Six machine','10+ sixes',p=>p.sixes,10,'zap'],['Boundary hitter','25+ fours',p=>p.fours,25,'bat'],
 ['Wicket taker','10+ wickets',p=>p.wickets,10,'ball'],['3-wicket haul','3+ in an innings',p=>p.threeW,1,'ball'],
 ['Safe hands','5+ catches',p=>p.catches,5,'check'],['Match winner','Player of the match',p=>p.pom,1,'award'],
 ['Regular','10+ matches',p=>p.matches,10,'users']];
const roleIc=r=>/keep/i.test(r)?'check':/all/i.test(r)?'zap':/bowl/i.test(r)?'ball':/bat/i.test(r)?'bat':'users';
const mini=(l,v)=>`<div><b>${esc(v)}</b><small>${esc(l)}</small></div>`;

/* last-innings bar chart: value on top, balls faced underneath, colour = milestone */
function formBars(form){
 if(!form.length)return '<p class="muted">No innings yet.</p>';
 const max=Math.max(10,...form.map(f=>f.runs)),outs=form.filter(f=>f.out).length,tot=form.reduce((t,f)=>t+f.runs,0);
 const bars=form.map(f=>`<div class="fb${f.runs>=50?' hi':f.runs>=30?' mid':''}${f.out?'':' no'}${f.out&&!f.runs?' duck':''}" title="${f.runs}${f.out?'':'*'} off ${f.balls} balls"><span class="fb-v">${f.runs}${f.out?'':'*'}</span><i style="height:${Math.max(4,Math.round(84*f.runs/max))}px"></i><small>${f.balls}b</small></div>`).join('');
 return `<div class="fb-sum"><span><b>${tot}</b> runs in last ${form.length}</span><span>Avg <b>${outs?fx(tot/outs,1):'n/o'}</b></span></div><div class="fb-row">${bars}</div><div class="fb-leg"><span><i class="k"></i>Out</span><span><i class="k no"></i>Not out</span><span><i class="k mid"></i>30+</span><span><i class="k hi"></i>50+</span></div>`;
}

export function player(id){
 const db=S.db,p=db.players.some(x=>x.id===id)?playerProfile(db,id):null;if(!p)return head('Player',{back:'#/teams'})+empty('Player not found','This player no longer exists.');
 const tab=S.ui.playerTab;

 // ── Profile info card ──
 const infoRows=[
  // Batting/bowling style and designation already show in the banner above — only list what is NOT repeated there.
  p.legalName   ?['Full legal name', esc(p.legalName)]                    :null,
 ].filter(Boolean);
 const infoCard=infoRows.length?`<div class="card pinfo-card"><h3>Profile</h3><dl class="pinfo-dl">${infoRows.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`:'';

 // ── Banner ──
 const ph=[...p.name].reduce((h,c)=>(h*31+c.charCodeAt(0))%360,0);
 const designationTag=p.designation?`<span class="chip ${p.designation==='Captain'?'gold':''}">${icon(p.designation==='Captain'?'award':'users','chip-sm-ic')} ${esc(p.designation)}</span>`:'';
 const dismissals=p.catches+p.stumpings+p.runOuts;
 const banner=`<section class="banner-p pv2 card"><button type="button" class="icon-btn bp-qr" data-act="qrshow" data-k="player" data-v="${esc(p.name)}" data-l="${esc(p.name)}" aria-label="QR code">${icon('qr')}</button><div class="bp-bg" style="--h:${ph}"></div><div class="bp-in">
  <div class="bp-top">
   <div class="bp-av-wrap" style="--h:${ph}">${av(id,'xxl')}</div>
   <div class="bp-t">
    <span class="eyebrow bp-role">${icon(roleIc(p.role),'chip-sm-ic')} ${esc(p.role)}${p.hand?` · ${esc(p.hand)}`:''}${p.bowling?` · ${esc(p.bowling)}`:''}</span>
    ${nameplate(p.name,p.nickName,'np-lg')}
    <div class="chips">
     ${p.teams.map(t=>`<a class="chip link" href="#/team/${esc(t.id)}">${esc(t.name)}</a>`).join('')||'<span class="chip">No team</span>'}
     ${designationTag}
     ${p.pom?`<span class="chip gold">${icon('award')} ${p.pom}× POM</span>`:''}
    </div>
    <button type="button" class="btn sm primary ucard-open" data-act="ucard" data-id="${esc(id)}">${icon('star')}Player card</button>
   </div>
  </div>
  <div class="bp-stats">
   <div class="bp-stat"><b>${p.matches}</b><small>Matches</small></div>
   <div class="bp-stat"><b>${p.runs}</b><small>Runs${p.hs?` · HS ${p.hs.runs}${p.hs.out?'':'*'}`:''}</small></div>
   <div class="bp-stat"><b>${p.wickets}</b><small>Wickets${p.bb?` · BB ${p.bb.wickets}/${p.bb.runs}`:''}</small></div>
   <div class="bp-stat"><b>${dismissals}</b><small>Field dismissals</small></div>
   <div class="bp-stat mvp-c"><b>${p.mvp}</b><small>MVP points</small></div>
  </div>
 </div></section>`;

 // ── Discipline cards ──
 const batCard=`<div class="card disc bat${p.inns?'':' dim'}"><div class="disc-h">${icon('bat')}<h3>Batting</h3><span class="chip chip-xs">${p.inns} inns</span></div>
  <div class="disc-big"><b>${p.runs}</b><small>career runs${p.hs?` · highest ${p.hs.runs}${p.hs.out?'':'*'}`:''}</small></div>
  <div class="disc-grid">${mini('Average',fx(p.average,1))}${mini('Strike rate',fx(p.strikeRate,1))}${mini('50s / 100s',`${p.fifties} / ${p.hundreds}`)}${mini('Boundary %',fx(p.boundaryPct,0)+'%')}${mini('Not outs',p.notOuts)}${mini('Ducks',p.ducks)}</div></div>`;
 const bowlCard=`<div class="card disc bowl${p.bowlingBalls?'':' dim'}"><div class="disc-h">${icon('ball')}<h3>Bowling</h3><span class="chip chip-xs">${oversStr(p.bowlingBalls)} ov</span></div>
  <div class="disc-big"><b>${p.wickets}</b><small>career wickets${p.bb?` · best ${p.bb.wickets}/${p.bb.runs}`:''}</small></div>
  <div class="disc-grid">${mini('Economy',p.bowlingBalls?fx(p.economy,2):'—')}${mini('Average',fx(p.bowlAvg,1))}${mini('Strike rate',fx(p.bowlSR,1))}${mini('Dot ball %',p.bowlingBalls?fx(p.dotPct,0)+'%':'—')}${mini('3-fers',p.threeW)}${mini('Runs given',p.bowlingRuns)}</div></div>`;

 // ── Run sources + dismissals ──
 const bRuns=p.fours*4+p.sixes*6;
 const runsCard=`<div class="card"><h3>Where the runs come from</h3>${p.runs?donut([{label:'Running',value:Math.max(0,p.runs-bRuns)},{label:'Fours',value:p.fours*4},{label:'Sixes',value:p.sixes*6}],String(p.runs)):'<p class="muted">No runs yet.</p>'}</div>`;
 const kinds={};p.log.bat.filter(x=>x.out).forEach(x=>{const k=String(x.kind||'out').replace(/_/g,' ');kinds[k]=(kinds[k]||0)+1});
 const kindRows=Object.entries(kinds).sort((x,y)=>y[1]-x[1]).slice(0,5).map(([k,v])=>({label:k.charAt(0).toUpperCase()+k.slice(1),value:v}));
 const outCard=`<div class="card"><h3>How they get out</h3>${kindRows.length?donut(kindRows,String(kindRows.reduce((t,r)=>t+r.value,0))):'<p class="muted">No dismissals yet.</p>'}</div>`;

 // ── Achievements with progress ──
 const bs=BADGES.map(([t,d,cur,target,ic])=>{const c=cur(p),on=c>=target;return {t,d,ic,on,c:Math.min(c,target),target}}).sort((x,y)=>y.on-x.on);
 const earned=bs.filter(b=>b.on).length;
 const badgeCard=`<div class="card"><div class="disc-h"><h3>Achievements</h3><span class="chip chip-xs${earned?' gold':''}">${earned} / ${bs.length} unlocked</span></div><div class="badges v2">${bs.map(b=>`<div class="badge${b.on?' on':''}" title="${esc(b.d)}">${icon(b.ic)}<b>${esc(b.t)}</b><small>${esc(b.d)}</small>${b.on?'':`<div class="bprog" role="progressbar" aria-label="${esc(b.t)}" aria-valuemin="0" aria-valuemax="${b.target}" aria-valuenow="${b.c}"><i style="width:${Math.round(100*b.c/b.target)}%"></i></div><small class="bp-n">${b.c} / ${b.target}</small>`}</div>`).join('')}</div></div>`;


 let body='';
 if(tab==='overview'){
  body=`<div class="pv-grid">${batCard}${bowlCard}</div>
  ${p.inns?`<div class="pv-grid"><div class="card"><h3>Recent batting form</h3>${formBars(p.form)}</div>${runsCard}</div>`:''}
  ${(kindRows.length||infoCard)?`<div class="pv-grid fill">${kindRows.length?outCard:''}${infoCard}</div>`:''}
  ${badgeCard}`;
 }else if(tab==='batting'){
  body=`<div class="card"><h3>Career batting</h3>${tbl(['Inns','NO','Runs','HS','Avg','SR','30s','50s','100s','4s','6s','Duck'],[[p.inns,p.notOuts,`<b>${p.runs}</b>`,p.hs?`${p.hs.runs}${p.hs.out?'':'*'}`:'—',fx(p.average,1),fx(p.strikeRate,1),p.thirties,p.fifties,p.hundreds,p.fours,p.sixes,p.ducks]])}</div>
  <div class="card"><h3>Innings log</h3>${p.log.bat.length?tbl(['Date','vs','Runs','Balls','4/6','SR','How out'],p.log.bat.slice().reverse().map(x=>[esc(dateStr(x.on||x.at)),`<a class="pl" href="#/match/${esc(x.matchId)}">${esc(name(x.vs))}</a>`,`<b>${x.runs}${x.out?'':'*'}</b>`,x.balls,`${x.fours}/${x.sixes}`,x.balls?fx(100*x.runs/x.balls):'—',esc(x.out?x.kind.replace('_',' '):'not out')])):'<p class="muted">No innings yet.</p>'}</div>`;
 }else if(tab==='bowling'){
  body=`<div class="card"><h3>Career bowling</h3>${tbl(['Overs','Runs','Wkts','Best','Avg','Eco','SR','3W','Dot %'],[[oversStr(p.bowlingBalls),p.bowlingRuns,`<b>${p.wickets}</b>`,p.bb?`${p.bb.wickets}/${p.bb.runs}`:'—',fx(p.bowlAvg,1),p.bowlingBalls?fx(p.economy,2):'—',fx(p.bowlSR,1),p.threeW,p.bowlingBalls?fx(p.dotPct,0):'—']])}</div>
  <div class="card"><h3>Spell log</h3>${p.log.bowl.length?tbl(['Date','vs','O','R','W','Eco','Dots'],p.log.bowl.slice().reverse().map(x=>[esc(dateStr(x.on||x.at)),`<a class="pl" href="#/match/${esc(x.matchId)}">${esc(name(x.vs))}</a>`,oversStr(x.balls),x.runs,`<b>${x.wickets}</b>`,x.balls?fx(6*x.runs/x.balls,2):'—',x.dots])):'<p class="muted">Has not bowled yet.</p>'}</div>`;
 }else if(tab==='fielding'){
  body=`<div class="card disc field${dismissals?'':' dim'}"><div class="disc-h">${icon('check')}<h3>Fielding</h3></div><div class="disc-big"><b>${dismissals}</b><small>total dismissals</small></div><div class="disc-grid">${mini('Catches',p.catches)}${mini('Stumpings',p.stumpings)}${mini('Run-outs',p.runOuts)}${mini('Assists',p.assists)}</div></div>`;
 }else{
  const ms=db.matches.filter(m=>p.log.bat.some(x=>x.matchId===m.id)||p.log.bowl.some(x=>x.matchId===m.id));
  body=`<div class="grid3">${ms.slice().reverse().map(matchCard).join('')||empty('No matches','This player has not played a recorded match.')}</div>`;
 }
 const inTeams=db.teams.filter(t=>t.roster.includes(id));
 const dupWarn=inTeams.length>1?`<div class="banner warn" style="margin:0 0 12px">${icon('info')}<div><b>Same record is in ${inTeams.length} teams: ${inTeams.map(t=>esc(t.name)).join(' & ')}</b><small>If these are two different people with the same name, split them so each team has its own stats.</small></div>${canEditPlayer(id)?`<button class="btn sm primary" data-act="splitplayer" data-id="${esc(id)}">Split players</button>`:''}</div>`:'';
 const loginLine=(isAdmin()||!cloudReady()||canLinkPlayer(id))&&db.players.find(x=>x.id===id)?.email?`<div class="banner" style="margin:0 0 12px">${icon('lock')}<div><b>Login e-mail: ${esc(db.players.find(x=>x.id===id).email)}</b><small>Private — never shown on the public scoreboard.</small></div></div>`:'';
 return `<a class="crumb" href="#/teams">${icon('back')}Teams & players</a><h1 class="sr">${esc(p.name)}</h1>`+banner+dupWarn+loginLine
  +tabs([['overview','Overview'],['batting','Batting'],['bowling','Bowling'],['fielding','Fielding'],['matches','Matches']],tab,'ptab','fit stick')
  +`<div class="mt stack">${body}</div>
  <div class="row c mt">
   ${canEditPlayer(id)?`<button class="btn primary" data-act="editplayer" data-id="${esc(id)}">${icon('edit')}Edit profile</button>
   <button class="btn" data-act="addtoteam" data-id="${esc(id)}">${icon('users')}Add to team</button>`:''}
   ${db.teams.filter(t=>t.roster.includes(id)&&canReleasePlayer(t)).map(t=>`<button class="btn danger" data-act="releaseplayer" data-t="${esc(t.id)}" data-p="${esc(id)}">${icon('logout')}Release from ${esc(t.name)}</button>`).join('')}
   ${canLinkPlayer(id)?`<button class="btn" data-act="linkthisplayer" data-id="${esc(id)}">${icon('link')}Link a login</button>`:''}
   ${canWipeData()&&!db.teams.some(t=>t.roster.includes(id))?`<button class="btn danger" data-act="deleteplayer" data-id="${esc(id)}">${icon('trash')}Delete player</button>`:''}
   <a class="btn" href="#/teams">${icon('back')}All players</a>
  </div>`;
}

/* ---------- TOURNAMENTS ---------- */
/* Short team code for tight buttons: "(DSK)" if the name carries one, else word initials, else the first three letters. */
const teamCode=n=>{const tag=/\(([A-Z0-9]{2,5})\)\s*$/.exec(n);if(tag)return tag[1];const w=String(n).replace(/\([^)]*\)/g,'').split(/[\s\-]+/).filter(x=>/^[A-Za-z]/.test(x));return(w.length>1?w.map(x=>x[0]).join('').slice(0,4):String(w[0]||n).slice(0,3)).toUpperCase()};
function xiBar(f,m,{print=true}={}){if(m||!f.home||!f.away||['cancelled','played'].includes(f.status))return '';
    const parts=['home','away'].map(k=>{const t=teamById(f[k]);return t?{t,ok:!!xiOf(f,t.id),can:canDeclareXi(t,f)}:null}).filter(Boolean);
    const btn=x=>`<button class="btn sm ${x.ok?'':'primary'}" data-act="declarexi" data-id="${esc(f.id)}" data-team="${esc(x.t.id)}" title="${esc(x.t.name)} · Playing XI" aria-label="${esc(x.t.name)} · Playing XI">${x.ok?icon('check'):icon('users')}<span>${esc(teamCode(x.t.name))} XI</span></button>`;
    const rest=parts.filter(x=>!x.can),ready=rest.filter(x=>x.ok).length;
    /* teams you cannot declare for collapse into one status chip ("Playing XI · 1/2 ready") instead of one chip per team */
    const chip=rest.length?`<span class="chip fx-xichip ${ready===rest.length?'done':''}" title="${esc(rest.map(x=>`${x.t.name}: ${x.ok?'ready':'pending'}`).join(' · '))}">${rest.length===1?`${esc(teamCode(rest[0].t.name))} · XI ${rest[0].ok?'ready':'pending'}`:`Playing XI · ${ready}/${rest.length} ready`}</span>`:'';
    return `<div class="fx-xi" role="group" aria-label="Playing XI">${parts.filter(x=>x.can).map(btn).join('')}${chip}${print&&[f.home,f.away].some(id=>xiOf(f,id))?`<button class="btn sm" data-act="printxi" data-id="${esc(f.id)}">${icon('download')}<span>Print team sheet</span></button>`:''}</div>`}

/* Playing XI page: the Team Admin's own upcoming fixtures, with one button per team they may declare for. */
export function lineup(){
 const mine=S.db.fixtures.filter(f=>f.home&&f.away&&!f.matchId&&!['cancelled','played'].includes(f.status)&&[f.home,f.away].some(id=>{const t=teamById(id);return t&&canDeclareXi(t,f)}));
 mine.sort((a,b)=>String(a.startsAt||'9999').localeCompare(String(b.startsAt||'9999')));
 if(!mine.length)return head('Playing XI',{eyebrow:'Before the match'})+empty('No upcoming matches','When a fixture for your team is scheduled, you can declare the Playing XI here.');
 return head('Playing XI',{eyebrow:'Before the match',sub:'Pick the players, captain and wicket-keeper before the match starts.'})
  +`<div class="stack">${mine.map(f=>{const t=S.db.tournaments.find(x=>x.id===f.tournamentId);
   return `<div class="card lineup-card"><div class="fx-t"><span>${esc(name(f.home))}</span><small>vs</small><span>${esc(name(f.away))}</span></div><small class="muted">${esc(t?.name||'')}${f.label?' · '+esc(f.label):''} · ${esc(f.startsAt?(whenStr(f.startsAt)||f.startsAt):'Date TBD')} · ${esc(f.venue||'Venue TBD')}</small>${xiBar(f,null)}</div>`}).join('')}</div>`;
}
export function tournaments(){
 const db=S.db;
 if(!db.tournaments.length)return head('Tournaments',{eyebrow:'Leagues & cups',actions:`<button class="btn primary" data-act="newtour">${icon('plus')}New tournament</button>`})+empty('No tournaments','Create a round-robin league — fixtures and the points table are generated automatically.',`<button class="btn primary" data-act="newtour">${icon('plus')}New tournament</button>`);
 const cards=db.tournaments.map(t=>{
  const fx_=db.fixtures.filter(f=>f.tournamentId===t.id);
  const played=fx_.filter(f=>f.status==='played').length;
  const lead=leaderboards(db,t.id);
  const r=lead.find(b=>b.key==='runs')?.rows[0];
  const w=lead.find(b=>b.key==='wickets')?.rows[0];
  const pct=fx_.length?100*played/fx_.length:0;
   const champ=champion(db,t),clashN=tourClashes(db,t).length,hasKo=fx_.some(isKnockout),ties=new Set(pendingTies(db,t).map(f=>f.id));
   const side=(f,s)=>f[s]?`${av(f[s],'sm')}${esc(name(f[s]))}`:`<em class="muted">${esc(sideLabel(f,s,fx_))}</em>`;
  /* Same two tabs as the public Cups page: Points table | Matches. */
  const hasTable=played>0||!!t.groups?.length,saved=(S.ui.tourTab||{})[t.id],tab=hasTable&&saved!=='matches'?'table':'matches';
  const ptsHtml=`   <div class="grid2 pts-stack">
    <div><div class="sect-h"><h3>Points table</h3><button class="btn sm" data-act="standingscsv" data-id="${esc(t.id)}" aria-label="Download points table as CSV">${icon('download')}CSV</button></div>${t.groups?.length?t.groups.map(g=>`<h4 class="muted">${esc(g.name)}</h4>${pointsTable(t.id,false,g.id)}`).join(''):pointsTable(t.id)}</div>
    <div><h3>Leaders</h3><div class="stack">
     ${r?`<a class="perf card in" href="#/player/${esc(r.id)}"><span class="eyebrow">Orange cap</span><div class="pf-main">${av(r.id,'sm')}<div><b>${esc(name(r.id))}</b><small>${esc(r.sub)}</small></div><strong>${r.value}</strong></div></a>`:''}
     ${w?`<a class="perf card in" href="#/player/${esc(w.id)}"><span class="eyebrow">Purple cap</span><div class="pf-main">${av(w.id,'sm')}<div><b>${esc(name(w.id))}</b><small>${esc(w.sub)}</small></div><strong>${w.value}</strong></div></a>`:''}
     ${!r&&!w?'<p class="muted">Leaders appear after the first match.</p>':''}
    </div></div>
   </div>`;
  const STAT={scheduled:'Scheduled',played:'Played',live:'Live',cancelled:'Cancelled',postponed:'Postponed'};
  const fxRow=f=>{
    const m=f.matchId&&matchById(f.matchId),can=f.home&&f.away,wo=f.walkover&&f.winner,res=wo?`Walkover: ${name(f.winner)} won`:m&&outcome(m)?resultText(m,name):f.winner&&f.status==='played'?`${name(f.winner)} went through`:'';
    const meta=[f.label,whenParts(f.startsAt)?.time,f.venue||'Venue TBD'].filter(Boolean).map(esc).join(' · ');
    const chipCls=f.status==='live'?'live':f.status==='cancelled'?'bad':f.status==='postponed'?'warn':'';
    const canStart=!m&&can&&['scheduled','postponed'].includes(f.status),editable=f.status!=='played'&&!m;
    const more=[!m&&can&&!wo?`<a class="btn sm" href="#/v/fixture/${esc(f.id)}">${icon('eye')}Preview</a>`:'',!m&&[f.home,f.away].some(id=>id&&xiOf(f,id))?`<button class="btn sm" data-act="printxi" data-id="${esc(f.id)}">${icon('download')}Print team sheet</button>`:'',canStart?`<button class="btn sm" data-act="walkover" data-id="${esc(f.id)}">${icon('flag')}Walkover</button>`:'',wo?`<button class="btn sm" data-act="walkoverundo" data-id="${esc(f.id)}">${icon('undo')}Remove walkover</button>`:'',editable?`<button class="btn sm" data-act="editfix" data-id="${esc(f.id)}" aria-label="Edit fixture">${icon('edit')}Edit</button>`:'',editable?`<button class="btn sm" data-act="swapfix" data-id="${esc(f.id)}" aria-label="Swap teams">${icon('swap')}Swap teams</button>`:'',!m&&!wo?`<button class="btn sm danger" data-act="delfix" data-id="${esc(f.id)}" aria-label="Delete fixture">${icon('trash')}Delete</button>`:''].join('');
    return `<div class="fxrow fxp" data-status="${esc(f.status)}">${dateBlock(f.startsAt,'sm')}
     <div class="fx-main">
      <div class="fx-t"><span>${side(f,'home')}</span><small>vs</small><span>${side(f,'away')}</span></div>
      <p class="fx-meta">${meta}</p>
      ${res?`<span class="fx-res">${icon('trophy')}${esc(res)}</span>`:''}
     </div>
     <div class="fx-a">
      ${f.status==='scheduled'||f.status==='played'?'':`<span class="chip ${chipCls}">${esc(STAT[f.status]||f.status)}</span>`}
      ${m&&ties.has(f.id)?`<button class="btn sm primary" data-act="kowinner" data-id="${esc(f.id)}">${icon('trophy')}Set winner</button>`:''}
      ${xiBar(f,m,{print:false})}
      ${canStart?`<button class="btn sm primary" data-act="startfix" data-id="${esc(f.id)}">${icon('zap')}Start</button>`:''}
      ${m?`<a class="btn sm" href="#/match/${esc(m.id)}">${m.status==='completed'?'Result':'Open'}</a>`:''}
      ${more?`<details class="fx-more"><summary class="btn sm" aria-label="More actions" title="More actions">${icon('more')}</summary><div class="fx-menu">${more}</div></details>`:''}
     </div>
    </div>`};
  /* Live first, then what is coming up (soonest first), then results (latest first), then cancelled */
  const at=f=>f.startsAt?Date.parse(String(f.startsAt).replace(' ','T'))||0:0;
  const grp=[['Live',fx_.filter(f=>f.status==='live')],['Upcoming',fx_.filter(f=>['scheduled','postponed'].includes(f.status)).sort((a,b)=>(at(a)||9e15)-(at(b)||9e15))],['Results',fx_.filter(f=>f.status==='played').sort((a,b)=>at(b)-at(a))],['Cancelled',fx_.filter(f=>f.status==='cancelled')]].filter(([,l])=>l.length);
  const fxHtml=`   <div class="tour-fx-head">
    <h3>Matches</h3>
    <button class="btn sm" data-act="addfix" data-id="${esc(t.id)}">${icon('plus')}Add fixture</button>
   </div>
   ${grp.map(([h,l])=>`<h4 class="fx-grp">${h}<span class="chip chip-xs">${l.length}</span></h4><div class="stack">${l.map(fxRow).join('')}</div>`).join('')||'<p class="muted pad">No fixtures yet.</p>'}`;
  return `<section class="card tour" id="tour-${esc(t.id)}">
   <div class="tour-h">
    <div>
     <span class="eyebrow">${esc(t.format==='double-round-robin'?'Double round-robin':'Round robin')}${t.groups?.length?` · ${t.groups.length} groups`:''}${t.knockout?' · knockouts':''} · ${t.teamIds.length} teams</span>${champ?`<span class="chip done">Champion: ${esc(name(champ))}</span>`:''}
     <h2>${esc(t.name)}</h2>
     <small class="muted">${played}/${fx_.length} fixtures played</small>
    </div>
    <div class="tour-b">
     <div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div>
    </div>
    <div class="tour-actions">
     <button class="btn sm" data-act="autosched" data-id="${esc(t.id)}">${icon('clock')}Schedule</button>
     <details class="tour-more"><summary class="btn sm" aria-label="More tournament actions">${icon('more')}More</summary><div class="fx-menu">
      <button class="btn sm${clashN?' warn':''}" data-act="clashes" data-id="${esc(t.id)}">${icon('flag')}Clashes${clashN?` (${clashN})`:''}</button>
      ${hasKo?`<button class="btn sm" data-act="updatebracket" data-id="${esc(t.id)}">${icon('trophy')}Update bracket</button>`:`<button class="btn sm" data-act="makeko" data-id="${esc(t.id)}">${icon('trophy')}Add knockouts</button>`}
      <button class="btn sm" data-act="chances" data-id="${esc(t.id)}">${icon('chart')}Qualification chances</button>
      <button class="btn sm" data-act="edittour" data-id="${esc(t.id)}">${icon('edit')}Edit</button>
      <button class="btn sm danger" data-act="deltour" data-id="${esc(t.id)}" aria-label="Delete tournament">${icon('trash')}Delete</button>
     </div></details>
    </div>
   </div>
   ${hasTable?tabs([[t.id+'|table','Points table'],[t.id+'|matches','Matches']],t.id+'|'+tab,'tourtab','fit'):''}
   ${tab==='table'?ptsHtml:fxHtml}
  </section>`;
 }).join('');
 return head('Tournaments',{eyebrow:'Leagues & cups',actions:`<button class="btn primary" data-act="newtour">${icon('plus')}New tournament</button>`})+cards;
}

/* ---------- STATISTICS ---------- */
export function stats(){
 const db=S.db,tid=S.ui.statsT,tab=S.ui.statsTab;
 const filter=`<select class="sel" data-change="statsT" aria-label="Tournament filter"><option value="">All matches</option>${db.tournaments.map(t=>`<option value="${esc(t.id)}"${t.id===tid?' selected':''}>${esc(t.name)}</option>`).join('')}</select>`;
 let body='';
 if(tab==='leaders'){
  body=`<div class="grid3">${leaderboards(db,tid).map((b,i)=>`<section class="card board-c"><div class="bc-h"><h3>${esc(b.title)}</h3><span class="unit">${esc(b.unit)}</span></div>${b.rows.slice(0,5).map((r,k)=>`<a class="lrow${k===0?' first':''}" href="#/player/${esc(r.id)}"><span class="rk">${k+1}</span>${av(r.id,'md')}<span class="ln"><b>${esc(name(r.id))}</b><small>${esc(r.sub)}</small></span><strong>${esc(r.value)}</strong></a>`).join('')||'<p class="muted pad">No data yet.</p>'}</section>`).join('')}</div>`;
 }else if(tab==='batting'){
  const t=statTables(db,tid).bat;body=`<div class="card flush">${t.length?tbl(['Player','M','Inn','NO','Runs','HS','Avg','SR','4s','6s','50+'],t.map(r=>[`<span class="tcell">${av(r.id,'sm')}${pl(r.id)}</span>`,r.matches,r.inns,r.no,`<b>${r.runs}</b>`,`${r.hs}${r.hsNo?'*':''}`,fx(r.average,1),fx(r.strikeRate,1),r.fours,r.sixes,r.f50+r.f100]),'wide'):'<p class="muted pad">No batting data yet.</p>'}</div>`;
 }else if(tab==='bowling'){
  const t=statTables(db,tid).bowl;body=`<div class="card flush">${t.length?tbl(['Player','M','Overs','Runs','Wkts','Best','Avg','Eco','SR','3W'],t.map(r=>[`<span class="tcell">${av(r.id,'sm')}${pl(r.id)}</span>`,r.matches,oversStr(r.bowlingBalls),r.bowlingRuns,`<b>${r.wickets}</b>`,r.bw>=0?`${r.bw}/${r.br}`:'—',fx(r.avg,1),fx(r.economy,2),fx(r.sr,1),r.w3||0]),'wide'):'<p class="muted pad">No bowling data yet.</p>'}</div>`;
 }else if(tab==='teams'){
  const rows=db.teams.map(t=>teamProfile(db,t.id)).filter(p=>!tid||db.matches.some(m=>m.tournamentId===tid&&(m.teamA===p.team.id||m.teamB===p.team.id))).sort((a,b)=>b.winPct-a.winPct||b.won-a.won);
  body=`<div class="card flush">${rows.length?tbl(['Team','P','W','L','T','Win %','Avg','High','Form'],rows.map(p=>[`<span class="tcell">${av(p.team.id,'sm')}${tl(p.team.id)}</span>`,p.res.length,p.won,p.lost,p.tied,`<b>${fx(p.winPct,0)}%</b>`,fx(p.avg,0),p.hi?p.hi.runs:'—',formChips(p.form)]),'wide'):'<p class="muted pad">No teams yet.</p>'}</div>`;
 }else if(tab==='records'){
  const r=records(db,tid),row=(k,v,s,href)=>`<a class="rec card" href="${href}"><span class="eyebrow">${k}</span><b>${v}</b><small>${s}</small></a>`;
  body=`<div class="grid3">${r.hi?row('Highest team total',`${r.hi.runs}/${r.hi.wickets}`,`${esc(name(r.hi.team))} · ${r.hi.overs} ov`,'#/match/'+esc(r.hi.m)):''}${r.ind?row('Highest individual score',`${r.ind.runs} (${r.ind.balls})`,`${esc(name(r.ind.id))} vs ${esc(name(r.ind.vs))}`,'#/player/'+esc(r.ind.id)):''}${r.bowl?row('Best bowling figures',`${r.bowl.wickets}/${r.bowl.runs}`,`${esc(name(r.bowl.id))} vs ${esc(name(r.bowl.vs))}`,'#/player/'+esc(r.bowl.id)):''}${r.six?row('Most sixes in an innings',r.six.sixes,esc(name(r.six.id)),'#/player/'+esc(r.six.id)):''}${r.win?row('Biggest win (runs)',r.win.margin,esc(name(r.win.team)),'#/match/'+esc(r.win.m)):''}</div>${!r.hi?empty('No records yet','Records are created as soon as the first match is scored.'):''}`;
 }else body=db.tournaments.filter(t=>!tid||t.id===tid).map(t=>`<div class="card flush"><div class="pad"><h3>${esc(t.name)}</h3></div>${pointsTable(t.id)}</div>`).join('')||empty('No tournaments','Create a tournament to get a points table.');
 return head('Statistics',{eyebrow:'Numbers that matter',actions:filter+`<button class="btn sm" data-act="playerscsv" data-id="${esc(tid||'')}" aria-label="Download player stats as CSV">Export CSV</button>`})+tabs([['leaders','Leaders'],['batting','Batting'],['bowling','Bowling'],['teams','Teams'],['records','Records'],['points','Points']],tab,'stab','fit stick')+`<div class="mt stack">${body}</div>`;
}

/* ---------- LIVE CENTRE (public, Supabase) ---------- */
/* ---------- SETTINGS ---------- */
export function settings({embedded=false}={}){
 const theme=localStorage.getItem('phccl-theme')||'auto',cfg=getCloud();
 const th=(v,l,ic)=>`<button class="opt${theme===v?' on':''}" data-act="theme" data-v="${v}">${icon(ic)} ${l}</button>`;

 // ── Cloud status banner — the most important thing to show the user ──
 let cloudBanner='';
 if(!cloudReady()){
  cloudBanner=`<div class="banner warn setup-banner">
   ${icon('info')}
   <div>
    <b>Data is only on this device right now</b>
    <small>Other devices and viewers cannot see anything until you connect cloud sync below.
     If you clear your browser data you will lose everything — export a backup first.</small>
    <details class="setup-guide"><summary>Show the 5-step cloud setup</summary>
    <ol class="setup-steps">
     <li>Open your cloud database dashboard → your project → database editor</li>
     <li>Run the numbered database setup scripts that came with the app, in order, then press <b>Health check</b> (Super Admin)</li>
     <li>Go to Settings → API → copy the <b>Project URL</b> and the <b>public key</b></li>
     <li>Paste both into the <b>Live broadcast</b> section below and click Save</li>
     <li>Sign in as scorer — your league data will instantly sync to the cloud</li>
    </ol>
    </details>
   </div>
  </div>`;
 }else if(!loggedIn()){
  cloudBanner=`<div class="banner">
   ${icon('lock')}
   <div><b>Cloud connected — sign in to sync</b>
    <small>Your cloud connection details are saved. Sign in as a scorer to push this league to the cloud and restore it on any device.</small></div>
  </div>`;
 }else{
  const st=S.league?.state||'off';
  cloudBanner=st==='ok'
   ?`<div class="banner ok">${icon('check')}<div><b>League synced to the cloud ✓</b><small>Teams, players and matches are saved privately in your cloud account. Any device that signs in will get this data.</small></div></div>`
   :st==='syncing'
   ?`<div class="banner">${icon('radio')}<div><b>Syncing to the cloud…</b><small>Your league is being saved to the cloud right now.</small></div></div>`
   :st==='error'
   ?`<div class="banner warn">${icon('info')}<div><b>Cloud sync failed</b><small>${esc(friendlyErr(S.league?.err)||'Unknown error')}. Data is still safe on this device. Check your cloud connection below.</small></div></div>`
   :`<div class="banner">${icon('globe')}<div><b>Cloud ready</b><small>Sign in as a scorer to sync your league.</small></div></div>`;
 }

 const canPeople=cloudReady()&&loggedIn()&&isAdmin(),canSystem=!cloudReady()||(loggedIn()&&isSuperAdmin()),sa=isSuperAdmin();
 const avail=[['general','General'],...(canPeople?[['people','People']]:[]),...(canSystem?[['system','System']]:[])];
 const cur=avail.some(([k])=>k===S.ui.setTab)?S.ui.setTab:'general';
 const gold=sa?' style="background:linear-gradient(135deg,#ffe28a,#ff9f43);color:#3a1800"':'';
 const roleBadge=`<span class="pill-admin"${gold}>${sa?'Super Admin':'Admin'}</span> `;

 /* ── General ── */
 const general=setCard({ic:'sun',title:'Appearance',desc:'Dark is easier on the eyes at night matches; light is crisp in bright sun.',body:`<div class="theme-grid">${themeTile('auto','Auto',theme)}${themeTile('dark','Dark',theme)}${themeTile('light','Light',theme)}</div>`})
  +setCard({ic:'star',title:'Theme colour',desc:'Pick the accent colour used across the app. Saved on this device only.',body:`<div class="accent-grid" role="group" aria-label="Theme colour">${ACCENTS.map(a=>accentTile(a,getAccent())).join('')}</div>`})
 +(canSeeApi()?setCard({ic:'radio',title:'Broadcast and data',desc:'Show the score in OBS or YouTube Live, or on another website.',body:`<div class="act-grid"><a class="act-tile" href="#/broadcast"><span class="act-ic" aria-hidden="true">${icon('radio')}</span><span class="act-t"><b>Broadcast Studio</b><small>Graphics for OBS and YouTube Live</small></span>${icon('next','act-chev')}</a>${actionTile({act:'livectl',ic:'eye',label:'Live score for viewers',desc:'Automatic, slow or paused'})}${actionTile({act:'scoreapi',ic:'link',label:'Score API',desc:'Live scores for other websites and apps'})}</div>`}):'')
 +setCard({ic:'download',title:'Your data',desc:cloudReady()&&loggedIn()
   ?'Teams, players and matches are saved on this device <b>and</b> in your private cloud account. They restore automatically on any device you sign into.'
   :'Data lives only on this device. Connect to the cloud to sync across devices.',
  body:`<div class="act-grid">${actionTile({act:'export',ic:'download',label:'Export backup',desc:'Download everything as a file',primary:true})}${actionTile({act:'preflight',ic:'check',label:'Match-day checklist',desc:'Is everything ready to score?'})}${cloudReady()&&loggedIn()&&isAdmin()?actionTile({act:'reportqueue',ic:'edit',label:'Match reports',desc:'Read and approve drafts'})+actionTile({act:'archives',ic:'trophy',label:'Season archives',desc:'Keep a finished season for good'}):''}${actionTile({act:'autolive',ic:'check',label:'Auto-live: '+(()=>{try{return localStorage.getItem('phccl-autolive')==='1'?'ON':'OFF'}catch{return'OFF'}})(),desc:'Go live on the first ball (this device)'})}${canWipeData()?fileTile({id:'restore',ic:'upload',label:'Restore',desc:'Load a backup file'}):''}</div>
  ${canWipeData()?`<details class="danger-zone"><summary>${icon('info')}<span>Advanced &amp; danger zone</span>${icon('chevdown','dz-chev')}</summary><div class="act-grid">${actionTile({act:'demo',ic:'star',label:'Load demo league',desc:'Replaces data with sample teams'})}${actionTile({act:'wipe',ic:'trash',label:'Erase all data',desc:'Cannot be undone — export first',danger:true})}${actionTile({act:'deleteunassigned',ic:'users',label:'Delete unassigned players',desc:'Players not in any squad',danger:true})}</div></details>`:''}`})
 +setCard({ic:'clock',title:'Automatic backups',desc:'A copy of your league is kept on this device once a day (last 7 days). Use it to go back if something gets changed by mistake.',body:(S.snaps?.length?`<ul class="snap-list">${S.snaps.map(x=>{const lb=dayStr(x.id);return `<li><div><b>${esc(lb)}</b><span class="muted">${x.teams} teams · ${x.matches} matches</span></div><div class="snap-btns"><button class="btn sm ghost" data-act="snapdl" data-id="${esc(x.id)}">Download</button>${canWipeData()?`<button class="btn sm" data-act="snaprestore" data-id="${esc(x.id)}" data-label="${esc(lb)}">Restore</button>`:''}</div></li>`}).join('')}</ul>`:'<p class="muted">No automatic backup yet. The first one is saved after you add some data.</p>')})
 +(cloudReady()&&loggedIn()&&canWipeData()?setCard({ic:'clock',title:'Cloud versions',desc:'Older copies of the league kept in the cloud (newest 8). Use one to go back if a wrong backup was restored or data went missing. The current copy is kept too, so a roll-back can be undone.',body:(S.cloudHist?.length?`<ul class="snap-list">${S.cloudHist.map(x=>`<li><div><b>${esc(new Date(x.saved_at).toLocaleString())}</b><span class="muted">${x.teams} teams · ${x.players} players · ${x.matches} matches · ${x.kb} KB</span></div><div class="snap-btns"><button class="btn sm" data-act="cloudrestore" data-id="${esc(x.id)}" data-label="${esc(new Date(x.saved_at).toLocaleString())}">Roll back</button></div></li>`).join('')}</ul>`:S.cloudHist?'<p class="muted">No older cloud copy yet. One is kept automatically when data changes, at most every 2 hours, and whenever a save would remove matches, teams or players.</p>':'')+`<div class="act-grid">${actionTile({act:'cloudhist',ic:'clock',label:S.cloudHist?'Refresh list':'Show cloud versions',desc:'Loads from the cloud'})}</div>`}):'')
 +((isAdmin()||!cloudReady())&&releaseHistory(S.db,'',1).length?setCard({ic:'swap',title:'Release log',cls:'rl-card wide',desc:'Every player released from a team, newest first. Restore puts the player back into the same team.',body:releaseLogHtml('',{limit:12,showTeam:true})}):'')
 +(cloudReady()?'':setCard({ic:'lock',title:'Security',desc:pinIsDefault()?'Still using the old factory PIN, which is public. Change it so only your scorers can unlock the studio.':'Your device PIN is set. Change it any time — you will need the current one.',body:`<div class="act-grid">${actionTile({act:'changepin',ic:'lock',label:'Change PIN',desc:'Locks the studio on this device',primary:true})}</div>`}));

 /* ── People ── */
 const peopleHtml=canPeople?setCard({ic:'users',title:'People &amp; access',badge:roleBadge,cls:'wide',tone:sa?'gold':'',
  desc:sa?'Create accounts, add or remove roles, reset passwords and assign people to teams. Everything about a person (roles, password, delete) is inside <b>Manage users</b>.':'Approve scorers, and assign scorers or Team Admins to teams.',
  body:`<div class="act-grid">
   ${sa?actionTile({act:'listallusers',ic:'users',label:'Manage users',desc:'Roles, passwords, delete',primary:true}):actionTile({act:'addscorer',ic:'plus',label:'Approve scorer',desc:'Let an account score matches',primary:true})+actionTile({act:'listscorers',ic:'users',label:'View scorers',desc:'See and remove scorers'})}
   ${actionTile({act:'assignscorer',ic:'link',label:'Assign scorer / Team Admin',desc:'Rights are per team'})}
   ${actionTile({act:'linkplayer',ic:'user',label:'Link player account',desc:'Connect a login to a squad player'})}
   ${actionTile({act:'listmatches',ic:'radio',label:'Match assignments',desc:'Who scores which match'})}
  </div>`}):'';

 /* ── System ── */
 const rules=cloudReady()&&loggedIn()&&sa?setCard({ic:'shield',title:'Match rules &amp; health',badge:roleBadge,tone:'gold',desc:'Set who may score matches, check the system and read the audit log. The database enforces these rules.',
  body:(S.settings?`<div class="setup-status"><span class="chip ${S.settings.require_scorer_assignment?'done':'bad'}">${icon(S.settings.require_scorer_assignment?'check':'info','chip-ic')} ${S.settings.require_scorer_assignment?'One assigned scorer per match':'Assignment NOT required'}</span><span class="chip ${S.settings.lock_completed_matches?'done':''}">${S.settings.lock_completed_matches?'Finished results locked':'Results unlocked'}</span><span class="chip">Device lock ${esc(S.settings.session_ttl_seconds)} s</span></div>`:'<p class="mini">Match rules need the latest database update.</p>')
  +`<div class="act-grid">${actionTile({act:'matchrules',ic:'sliders',label:'Match rules',desc:'Assignment, locking, device lock',primary:true})}${actionTile({act:'healthcheck',ic:'check',label:'Health check',desc:'Is the database set up right?'})}${actionTile({act:'auditlog',ic:'info',label:'Audit log',desc:'Who changed what'})}</div>`}):'';
 const supa=setCard({ic:'globe',title:'Cloud connection',desc:'This is what makes data appear on other devices. The same connection details must also be set in the hosting settings of the app so viewers can read live scores without signing in.',
  body:`<div class="setup-status">${cloudReady()?`<span class="chip done">${icon('check','chip-ic')} Connected</span>`:`<span class="chip bad">${icon('info','chip-ic')} Not connected</span>`}${loggedIn()?`<span class="chip ok">${icon('check','chip-ic')} Signed in as ${esc(who())}</span>`:cloudReady()?`<span class="chip">${icon('lock','chip-ic')} Not signed in</span>`:''}</div>
  ${viaGateway()?`<p class="mini">The cloud connection is built into this app and managed by whoever hosts it. Nothing to set up here.</p>`:cloudReady()&&loggedIn()&&!sa?`<p class="mini">The connection is managed by the Super Admin. Only they can change the project URL or key on a connected app.</p>`:`<form class="form" data-form="cloud">
   <label for="sburl">Project URL</label>
   <input id="sburl" name="url" placeholder="Paste your project web address" value="${esc(cfg.url||'')}" autocomplete="off">
   <label for="sbkey">Public key <small>(never use the secret key)</small></label>
   <div class="pw-wrap"><input id="sbkey" name="key" type="password" placeholder="Paste your public key" value="${esc(cfg.key||'')}" autocomplete="off" spellcheck="false"><button type="button" class="pw-eye" data-pw-toggle aria-label="Show key" aria-pressed="false">${icon('eye')}</button></div>
   <div class="row"><button class="btn primary" type="submit">${icon('check')} Save connection</button></div>
  </form>`}
  <p class="mini mt">Database setup: run the numbered setup scripts that came with the app, in order. The full list is in the setup guide.</p>`});
 const systemHtml=rules+supa;

 const panel=(k,html)=>`<div class="set-panel" data-panel="${k}"${k===cur?'':' hidden'}>${html}</div>`;
 const kpis=`<div class="set-kpis">${kpi(S.db.teams.length,'Teams')}${kpi(S.db.players.length,'Players')}${kpi(S.db.matches.length,'Matches')}</div>`;
 return `<div class="set-hero">${embedded?'':head('Settings',{eyebrow:'Preferences & data'})}${cloudBanner}${kpis}</div>`
  +(avail.length>1?setTabs(avail,cur,{}):'')
  +panel('general',general)+(canPeople?panel('people',peopleHtml):'')+(canSystem?panel('system',systemHtml):'')
  +`<p class="mini c mt">PHCCL · rev 16 · Free &amp; open assets: Lucide icons (ISC), Manrope &amp; DM Sans (OFL), no tracking, works offline.</p>`;
}

/* ---------- MY ACCOUNT: every hat the signed-in account wears — roles, per-team rights, and which squad player it is ---------- */
export function me(){
 const rs=myRoles(),info={super_admin:['Super Admin','Full control: all users, roles, settings'],admin:['Admin','Approve teams and scorers, manage the league'],team_admin:['Team Admin','Manage the team(s) you are Team Admin of, and their squads'],scorer:['Scorer','Score matches and go live'],player:['Player','Your own stats and fixtures']};
 const p=S.profile,pl=resolveLinkedPlayer(S.db,p);
 const caps=teamCapacities(S.db,S.myTeamRows||[],rs);
 const manages=hasRole('team_admin')||isAdmin();
 const choices=manages?selfLinkChoices(S.db,isAdmin()?S.db.teams.map(t=>t.id):(S.myAdminTeamIds||S.myTeamIds||[])):[];
 const career=pl?careerFor(S.db).find(r=>r.id===pl.id):null;
 const both=hasRole('team_admin')&&(hasRole('player')||!!p);
 const portal=S.playerPortal,ps=portal?.stats;
 const playerDashboard=p?`<section class="card pad"><h3>My player stats</h3><p class="muted">Your performances from matches that were published with Go live.</p>
  ${portal?.loading?'<p class="muted">Loading your published matches…</p>':portal?.error?`<p class="muted">Could not load match history: ${esc(friendlyErr(portal.error))}</p>`:ps?.matches?`<div class="stat-strip">${tile('Matches',ps.matches)}${tile('Runs',ps.runs)}${tile('Batting average',ps.outs?fx(ps.runs/ps.outs,1):'—')}${tile('Strike rate',ps.ballsFaced?fx(100*ps.runs/ps.ballsFaced,1):'—')}${tile('Wickets',ps.wickets)}${tile('Bowling economy',ps.bowlingBalls?fx(6*ps.bowlingRuns/ps.bowlingBalls,2):'—')}</div>
   <div class="sect"><h3>Recent performances</h3></div><div class="picklist">${portal.history.slice(0,8).map(m=>`<div class="pick"><span><b>vs ${esc(m.opponent||'—')}</b><small>${esc(dateStr(m.updatedAt))}${m.teamScore?` · ${esc(m.teamScore)}`:''}${m.result?` · ${esc(m.result)}`:''}</small></span><em>${m.bat.balls||m.bat.runs?`Bat ${m.bat.runs}${m.bat.outs?'':'*'} (${m.bat.balls})`:''}${m.bat.balls||m.bat.runs?' · ':''}${m.bowl.balls||m.bowl.wickets?`Bowl ${m.bowl.wickets}/${m.bowl.runs}`:''}</em></div>`).join('')}</div>`:'<p class="muted">No published matches found yet. Your scorer or Team Admin must publish a match with Go live before it appears here.</p>'}
  <p class="mini mt">Only intentionally published scorecards are available here. Offline or unpublished matches remain private to the scorer.</p></section>`:'';
 const playerCard=p
  ?`<section class="card pad"><h3>Linked player</h3><p>${pl?`<a href="#/player/${esc(pl.id)}"><b>${esc(pl.name)}</b></a>`:`<b>${esc(p.player_name)}</b> <small class="muted">(not found in the squads on this device yet)</small>`}${p.team_name?` · ${esc(p.team_name)}`:''}</p>
     ${career?`<p class="muted">${career.runs||0} runs · ${career.wickets||0} wickets in recorded matches</p>`:''}
     ${manages?`<div class="row"><button class="btn sm" data-act="unlinkme">${icon('x')}Unlink me from this player</button></div>`:''}</section>`
  :choices.length?`<section class="card pad"><h3>Do you play too?</h3><p class="muted">Team Admins and owners are often players. Link your account to your squad slot to see your own stats here — you keep every role you already have.</p><div class="row"><button class="btn primary" data-act="linkme">${icon('users')}Link me to a player</button></div></section>`
  :hasRole('player')?`<section class="card pad"><h3>Linked player</h3><p class="muted">Your account has the Player role but is not linked to a squad player yet. Ask your Team Admin or a league admin to link it.</p></section>`:'';
 const canSet=!cloudReady()||isAdmin()||isSuperAdmin(),mt=canSet&&S.ui.meTab==='settings'?'settings':'account';
 const mtabs=canSet?tabs([['account','Account'],['settings','Settings']],mt,'metab'):'';
 if(mt==='settings')return head('My account',{eyebrow:'Profile, security & settings'})+mtabs+settings({embedded:true});
 return head('My account',{eyebrow:'Profile & security'})+mtabs+accountHero()+securityCard()
 +`<section class="card pad"><h3>What your roles allow</h3><p class="muted">One account can hold several roles at once${both?' — here you are both a Team Admin and a Player':''}.</p>
  <ul class="muted" style="margin:12px 0 0;padding-left:18px">${rs.map(r=>`<li><b>${esc(info[r]?.[0]||r)}</b> — ${esc(info[r]?.[1]||'')}</li>`).join('')}</ul></section>`
 +(!isAdmin()&&hasRole('team_admin','scorer')&&cloudReady()&&loggedIn()?`<section class="card pad"><h3>Match assignments</h3><p class="muted">${hasRole('team_admin')?'See matches of your team(s), change who scores them, or hand your own match to another scorer.':'Hand a match you are scoring over to another scorer (phone dying, innings break).'}</p><button class="btn" data-act="listmatches">${icon('radio')}Open match assignments</button></section>`:'')
 +playerCard
 +playerDashboard
 +(caps.length?`<section class="card pad"><h3>My teams</h3><p class="muted">Rights are per team: you can edit a team only where you are its Team Admin.</p><div class="grid3">${caps.map(({team:t,capacity})=>`<a class="tcard card mine" href="#/team/${esc(t.id)}"><div class="tc-h"><div><b>${esc(t.name)}</b><small>${t.roster.length} players · <span class="chip ok chip-xs">${capacity==='team_admin'?'Team Admin':'Scorer'}</span></small></div></div></a>`).join('')}</div></section>`:'');
}
