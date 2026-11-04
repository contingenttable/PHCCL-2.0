/* Page renderers, part 2: teams, profiles, tournaments, statistics, live centre, settings. */
import {esc,icon,oversStr,fx,dateStr,nameplate} from './util.js';
import {S,name,teamById,matchById} from './state.js';
import {leaderboards,records,teamProfile,playerProfile,statTables,teamResults,outcome,resultText,careerFor} from './insights.js';
import {spark,ring,donut} from './charts.js';
import {tabs,tile,head,empty,tbl,pl,tl,matchCard,formChips,dismissal,av} from './ui.js';
import {pointsTable} from './views.js';
import {assignedCard} from './assign-ui.js';
import {getCloud,cloudReady,loggedIn,isAdmin,isSuperAdmin,myRoles,hasRole,loginUser} from './cloud.js';
import {who,pinSet,pinIsDefault} from './gate.js';
import {canCreateTeam,canEditTeam,canEditPlayer,canWipeData,canLinkPlayer} from './perms.js';
import {resolveLinkedPlayer,teamCapacities,selfLinkChoices} from './identity.js';

/* ---------- TEAMS ---------- */
export function teams(){
 const db=S.db,q=S.ui.playerQ.toLowerCase(),cr=careerFor(db),by=Object.fromEntries(cr.map(r=>[r.id,r]));
 const myIds=new Set(S.myTeamIds||[]),capOf=Object.fromEntries(teamCapacities(db,S.myTeamRows||[],myRoles()).map(c=>[c.team.id,c.capacity]));
 const cards=db.teams.map(t=>{const p=teamProfile(db,t.id),mine=myIds.has(t.id)||(!!t.cloudId&&myIds.has(t.cloudId));return `<a class="tcard card${mine?' mine':''}" href="#/team/${esc(t.id)}"><div class="tc-h">${av(t.id,'xl')}<div><b>${esc(t.name)}</b><small>${t.roster.length} players${mine?` · <span class="chip ok chip-xs">${capOf[t.id]==='team_admin'?'You manage this':capOf[t.id]==='scorer'?'You score':'Your team'}</span>`:''}</small></div></div><div class="tc-s"><span><b>${p.res.length}</b><small>P</small></span><span><b>${p.won}</b><small>W</small></span><span><b>${p.lost}</b><small>L</small></span><span><b>${fx(p.winPct,0)}%</b><small>Win</small></span></div>${formChips(p.form)}</a>`}).join('');
 const tf=S.ui.playerTeam||'all',sort=S.ui.playerSort||'name';
 const roleOf=(p,r)=>p.role||(!r||r.balls+r.bowlingBalls===0?'Player':(r.bowlingBalls>0&&r.balls>0&&r.wickets>0&&r.runs>=20)?'All-rounder':r.bowlingBalls>r.balls?'Bowler':'Batter');
 const topRuns=Math.max(0,...cr.map(r=>r.runs)),topWk=Math.max(0,...cr.map(r=>r.wickets));
 const teamOf=p=>db.teams.filter(t=>t.roster.includes(p.id));
 const matchQ=p=>!q||p.name.toLowerCase().includes(q)||teamOf(p).some(t=>t.name.toLowerCase().includes(q));
 const matchT=p=>tf==='all'||(tf==='none'?!teamOf(p).length:teamOf(p).some(t=>t.id===tf));
 const key={name:(a,b)=>a.name.localeCompare(b.name),runs:(a,b)=>(by[b.id]?.runs||0)-(by[a.id]?.runs||0),wkts:(a,b)=>(by[b.id]?.wickets||0)-(by[a.id]?.wickets||0),mvp:(a,b)=>(by[b.id]?.mvp||0)-(by[a.id]?.mvp||0)}[sort]||((a,b)=>a.name.localeCompare(b.name));
 const shown=db.players.filter(p=>matchQ(p)&&matchT(p)).sort((a,b)=>key(a,b)||a.name.localeCompare(b.name));
 const noTeam=db.players.filter(p=>!teamOf(p).length).length;
 const chip=(v,l,n)=>`<button type="button" class="pchip${tf===v?' on':''}" data-act="pfilt" data-v="${esc(v)}" aria-pressed="${tf===v}">${esc(l)}<b>${n}</b></button>`;
 const chips=chip('all','All players',db.players.length)+db.teams.map(t=>chip(t.id,t.name,t.roster.length)).join('')+(noTeam?chip('none','No team',noTeam):'');
 const pcard=p=>{const r=by[p.id],ts=teamOf(p),played=r&&r.matches>0,role=roleOf(p,r),h=[...p.name].reduce((x,c)=>(x*31+c.charCodeAt(0))%360,0);
  const tags=[`<span class="chip chip-xs">${esc(role)}</span>`,p.designation?`<span class="chip chip-xs gold">${esc(p.designation)}</span>`:'',
   r&&topRuns>0&&r.runs===topRuns?`<span class="chip chip-xs gold">${icon('bat','chip-sm-ic')}Top scorer</span>`:'',
   r&&topWk>0&&r.wickets===topWk?`<span class="chip chip-xs gold">${icon('ball','chip-sm-ic')}Top wickets</span>`:''].join('');
  return `<a class="pcd" href="#/player/${esc(p.id)}" style="--h:${h}">
   <div class="pcd-h">${av(p.id,'lg')}<div class="pcd-id"><b class="pcd-n">${esc(p.name)}</b><span class="pcd-t"><i></i>${esc(ts[0]?.name||'No team')}${ts.length>1?` <em>+${ts.length-1}</em>`:''}</span></div>${icon('next','pcd-go')}</div>
   <div class="pcd-tags">${tags}</div>
   ${played?`<div class="pcd-s"><span><b>${r.matches}</b><small>Mat</small></span><span><b>${r.runs}</b><small>Runs</small></span><span><b>${r.wickets}</b><small>Wkts</small></span></div>`:`<div class="pcd-new">${icon('clock','chip-sm-ic')}Yet to play a match</div>`}
  </a>`};
 const players=shown.map(pcard).join('');
 const dirBody=players?`<div class="pdir-grid">${players}</div>`:`<div class="card emptycard"><div class="eic">${icon('search')}</div><h3>No players match</h3><p class="muted">Try a different name or team.</p><div class="row c"><button class="btn" data-act="pclear">Clear filters</button></div></div>`;
 return head('Teams & players',{eyebrow:'Squads',actions:canCreateTeam()?`<button class="btn primary" data-act="newteam">${icon('plus')}New team</button>`:''})
  +(db.teams.length?`<div class="grid3">${cards}</div>`:empty('No teams yet',canCreateTeam()?'Create a team and add players, or load the demo league.':'Teams appear here once the league admin approves registrations.',canCreateTeam()?`<button class="btn primary" data-act="newteam">${icon('plus')}New team</button>${canWipeData()?`<button class="btn" data-act="demo">${icon('star')}Load demo league</button>`:''}`:''))
  +`<section class="pdir"><div class="pdir-top"><div><span class="eyebrow">Everyone in the league</span><h2>Player directory <span class="chip chip-xs">${shown.length}${shown.length!==db.players.length?` / ${db.players.length}`:''}</span></h2></div><label class="pdir-search">${icon('search')}<input class="search" data-input="playerQ" placeholder="Search name or team" value="${esc(S.ui.playerQ)}" aria-label="Search players" maxlength="60"></label></div>
  <div class="pdir-tools"><div class="pchips" role="group" aria-label="Filter by team">${chips}</div>${tabs([['name','A–Z'],['runs','Runs'],['wkts','Wickets'],['mvp','MVP']],sort,'psort')}</div>${dirBody}</section>`;
}

/* ---------- TEAM PROFILE ---------- */
export function team(id){
 const db=S.db,p=teamProfile(db,id);if(!p)return head('Team',{back:'#/teams'})+empty('Team not found','This team no longer exists.');
 const t=p.team,tab=S.ui.teamTab;
 const banner=`<section class="banner-p card"><div class="bp-bg" style="--h:${[...t.name].reduce((h,c)=>(h*31+c.charCodeAt(0))%360,0)}"></div><div class="bp-in">${av(t.id,'xxl')}<div class="bp-t"><span class="eyebrow">Team</span><h1>${esc(t.name)}</h1><div class="chips"><span class="chip">${t.roster.length} players</span><span class="chip">${p.played.length} matches</span>${formChips(p.form)}</div></div><div class="bp-r">${ring(p.winPct,fx(p.winPct,0)+'%','Win rate')}</div></div></section>`;
 const tiles=`<div class="stat-strip">${tile('Played',p.res.length)}${tile('Won',p.won)}${tile('Lost',p.lost)}${tile('Tied',p.tied)}${tile('Avg score',fx(p.avg,0),`RR ${fx(p.rr,2)}`)}${tile('Highest',p.hi?`${p.hi.runs}/${p.hi.wickets}`:'—')}</div>`;
 let body='';
 if(tab==='overview'){
  const star=(r,k,u)=>r?`<a class="perf card" href="#/player/${esc(r.id)}"><span class="eyebrow">${k}</span><div class="pf-main">${av(r.id,'lg')}<div><b>${esc(name(r.id))}</b><small>${r.matches} matches</small></div><strong>${k.includes('bat')?r.runs:r.wickets}<em>${u}</em></strong></div></a>`:'';
  body=`${tiles}<div class="grid2">${star(p.topBat,'Top batter','runs')}${star(p.topBowl,'Top bowler','wkts')}</div><div class="sect"><h2>Recent results</h2></div><div class="grid3">${p.played.slice().reverse().slice(0,6).map(matchCard).join('')||'<div class="card muted pad">No matches yet.</div>'}</div>`;
 }else if(tab==='squad'){
  body=`<div class="row between"><h2>Squad</h2>${canEditTeam(t)?`<button class="btn" data-act="addplayer" data-id="${esc(t.id)}">${icon('plus')}Add player</button>`:''}</div><div class="grid3">${p.roster.sort((a,b)=>b.runs+b.wickets*20-a.runs-a.wickets*20).map(r=>{const raw=db.players.find(x=>x.id===r.id)||{};const dsg=raw.designation?`<span class="chip ${raw.designation==='Captain'?'gold':''} chip-xs">${esc(raw.designation)}</span>`:'';return `<a class="pcard card" href="#/player/${esc(r.id)}">${av(r.id,'xl')}<b>${esc(name(r.id))}${raw.nickName?` <small class="pcard-nick">\u201C${esc(raw.nickName)}\u201D</small>`:''}</b>${dsg||`<small class="muted">${esc(raw.role||r.role||'—')}</small>`}<div class="pc-s"><span><b>${r.runs}</b><small>Runs</small></span><span><b>${r.wickets}</b><small>Wkts</small></span><span><b>${r.catches+r.stumpings+r.runOuts}</b><small>Field</small></span></div></a>`}).join('')||empty('Empty squad','Add players to this team.')}</div>`;
 }else if(tab==='matches')body=`<div class="grid3">${p.played.slice().reverse().map(matchCard).join('')||empty('No matches','This team has not played yet.')}</div>`;
 else body=`<div class="card"><h3>Head to head</h3>${p.h2h.length?tbl(['Opponent','P','W','L','T'],p.h2h.map(h=>[tl(h.opp),h.p,h.w,h.l,h.t])):'<p class="muted">Play a few matches to see records.</p>'}</div><div class="grid2"><div class="card"><h3>Batting</h3><div class="tiles2">${tile('Highest',p.hi?`${p.hi.runs}/${p.hi.wickets}`:'—',p.hi?`${p.hi.overs} ov`:'')}${tile('Lowest',p.lo?`${p.lo.runs}/${p.lo.wickets}`:'—')}${tile('Average',fx(p.avg,1))}${tile('Run rate',fx(p.rr,2))}</div></div>${canEditTeam(t)?`<div class="card"><h3>Manage</h3><div class="row"><button class="btn" data-act="renameteam" data-id="${esc(t.id)}">${icon('edit')}Edit team</button>${p.played.length?'':'<button class="btn danger" data-act="delteam" data-id="'+esc(t.id)+'">'+icon('trash')+'Delete team</button>'}</div></div>`:''}</div>`;
 const manageBar=canEditTeam(t)?`<div class="row mt"><button class="btn primary" data-act="renameteam" data-id="${esc(t.id)}">${icon('edit')}Edit team</button><button class="btn" data-act="addplayer" data-id="${esc(t.id)}">${icon('plus')}Add player</button></div>`:'';
 return `<a class="crumb" href="#/teams">${icon('back')}Teams</a>`+banner+manageBar+tabs([['overview','Overview'],['squad','Squad'],['matches','Matches'],['stats','Stats & manage']],tab,'ttab')+`<div class="mt stack">${body}</div>`;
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
  p.legalName   ?['Full legal name', esc(p.legalName)]                    :null,
  (p.hand||p.bowling)?['Batting / Bowling', [p.hand,p.bowling].filter(Boolean).map(esc).join(' · ')]:null,
  p.designation ?['Team designation', `<span class="desig-badge">${esc(p.designation)}</span>`]:null,
 ].filter(Boolean);
 const infoCard=infoRows.length?`<div class="card pinfo-card"><h3>Profile</h3><dl class="pinfo-dl">${infoRows.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`:'';

 // ── Banner ──
 const ph=[...p.name].reduce((h,c)=>(h*31+c.charCodeAt(0))%360,0);
 const designationTag=p.designation?`<span class="chip ${p.designation==='Captain'?'gold':''}">${icon(p.designation==='Captain'?'award':'users','chip-sm-ic')} ${esc(p.designation)}</span>`:'';
 const dismissals=p.catches+p.stumpings+p.runOuts;
 const banner=`<section class="banner-p pv2 card"><div class="bp-bg" style="--h:${ph}"></div><div class="bp-in">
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
 const badgeCard=`<div class="card"><div class="disc-h"><h3>Achievements</h3><span class="chip chip-xs${earned?' gold':''}">${earned} / ${bs.length} unlocked</span></div><div class="badges v2">${bs.map(b=>`<div class="badge${b.on?' on':''}" title="${esc(b.d)}">${icon(b.ic)}<b>${esc(b.t)}</b><small>${esc(b.d)}</small>${b.on?'':`<div class="bprog" role="progressbar" aria-valuemin="0" aria-valuemax="${b.target}" aria-valuenow="${b.c}"><i style="width:${Math.round(100*b.c/b.target)}%"></i></div><small class="bp-n">${b.c} / ${b.target}</small>`}</div>`).join('')}</div></div>`;


 let body='';
 if(tab==='overview'){
  body=`<div class="pv-grid">${batCard}${bowlCard}</div>
  ${p.inns?`<div class="pv-grid"><div class="card"><h3>Recent batting form</h3>${formBars(p.form)}</div>${runsCard}</div>`:''}
  ${(kindRows.length||infoCard)?`<div class="pv-grid fill">${kindRows.length?outCard:''}${infoCard}</div>`:''}
  ${badgeCard}`;
 }else if(tab==='batting'){
  body=`<div class="card"><h3>Career batting</h3>${tbl(['Inns','NO','Runs','HS','Avg','SR','30s','50s','100s','4s','6s','Duck'],[[p.inns,p.notOuts,`<b>${p.runs}</b>`,p.hs?`${p.hs.runs}${p.hs.out?'':'*'}`:'—',fx(p.average,1),fx(p.strikeRate,1),p.thirties,p.fifties,p.hundreds,p.fours,p.sixes,p.ducks]])}</div>
  <div class="card"><h3>Innings log</h3>${p.log.bat.length?tbl(['Date','vs','Runs','Balls','4/6','SR','How out'],p.log.bat.slice().reverse().map(x=>[esc(dateStr(x.at)),`<a class="pl" href="#/match/${esc(x.matchId)}">${esc(name(x.vs))}</a>`,`<b>${x.runs}${x.out?'':'*'}</b>`,x.balls,`${x.fours}/${x.sixes}`,x.balls?fx(100*x.runs/x.balls):'—',esc(x.out?x.kind.replace('_',' '):'not out')])):'<p class="muted">No innings yet.</p>'}</div>`;
 }else if(tab==='bowling'){
  body=`<div class="card"><h3>Career bowling</h3>${tbl(['Overs','Runs','Wkts','Best','Avg','Eco','SR','3W','Dot %'],[[oversStr(p.bowlingBalls),p.bowlingRuns,`<b>${p.wickets}</b>`,p.bb?`${p.bb.wickets}/${p.bb.runs}`:'—',fx(p.bowlAvg,1),p.bowlingBalls?fx(p.economy,2):'—',fx(p.bowlSR,1),p.threeW,p.bowlingBalls?fx(p.dotPct,0):'—']])}</div>
  <div class="card"><h3>Spell log</h3>${p.log.bowl.length?tbl(['Date','vs','O','R','W','Eco','Dots'],p.log.bowl.slice().reverse().map(x=>[esc(dateStr(x.at)),`<a class="pl" href="#/match/${esc(x.matchId)}">${esc(name(x.vs))}</a>`,oversStr(x.balls),x.runs,`<b>${x.wickets}</b>`,x.balls?fx(6*x.runs/x.balls,2):'—',x.dots])):'<p class="muted">Has not bowled yet.</p>'}</div>`;
 }else if(tab==='fielding'){
  body=`<div class="card disc field${dismissals?'':' dim'}"><div class="disc-h">${icon('check')}<h3>Fielding</h3></div><div class="disc-big"><b>${dismissals}</b><small>total dismissals</small></div><div class="disc-grid">${mini('Catches',p.catches)}${mini('Stumpings',p.stumpings)}${mini('Run-outs',p.runOuts)}${mini('Assists',p.assists)}</div></div>`;
 }else{
  const ms=db.matches.filter(m=>p.log.bat.some(x=>x.matchId===m.id)||p.log.bowl.some(x=>x.matchId===m.id));
  body=`<div class="grid3">${ms.slice().reverse().map(matchCard).join('')||empty('No matches','This player has not played a recorded match.')}</div>`;
 }
 const inTeams=db.teams.filter(t=>t.roster.includes(id));
 const dupWarn=inTeams.length>1?`<div class="banner warn" style="margin:0 0 12px">${icon('info')}<div><b>Same record is in ${inTeams.length} teams: ${inTeams.map(t=>esc(t.name)).join(' & ')}</b><small>If these are two different people with the same name, split them so each team has its own stats.</small></div>${canEditPlayer(id)?`<button class="btn sm primary" data-act="splitplayer" data-id="${esc(id)}">Split players</button>`:''}</div>`:'';
 const loginLine=(isAdmin()||!cloudReady()||canLinkPlayer(id))&&db.players.find(x=>x.id===id)?.email?`<div class="banner" style="margin:0 0 12px">${icon('lock')}<div><b>Login e-mail: ${esc(db.players.find(x=>x.id===id).email)}</b><small>Private — never shown on the public scoreboard.</small></div></div>`:'';
 return `<a class="crumb" href="#/teams">${icon('back')}Teams & players</a>`+banner+dupWarn+loginLine
  +tabs([['overview','Overview'],['batting','Batting'],['bowling','Bowling'],['fielding','Fielding'],['matches','Matches']],tab,'ptab')
  +`<div class="mt stack">${body}</div>
  <div class="row c mt">
   ${canEditPlayer(id)?`<button class="btn primary" data-act="editplayer" data-id="${esc(id)}">${icon('edit')}Edit profile</button>
   <button class="btn" data-act="addtoteam" data-id="${esc(id)}">${icon('users')}Add to team</button>`:''}
   ${canLinkPlayer(id)?`<button class="btn" data-act="linkthisplayer" data-id="${esc(id)}">${icon('link')}Link a login</button>`:''}
   <a class="btn" href="#/teams">${icon('back')}All players</a>
  </div>`;
}

/* ---------- TOURNAMENTS ---------- */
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
  return `<section class="card tour" id="tour-${esc(t.id)}">
   <div class="tour-h">
    <div>
     <span class="eyebrow">${esc(t.format==='double-round-robin'?'Double round-robin':'Round robin')} · ${t.teamIds.length} teams</span>
     <h2>${esc(t.name)}</h2>
     <small class="muted">${played}/${fx_.length} fixtures played</small>
    </div>
    <div class="tour-b">
     <div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div>
    </div>
    <div class="tour-actions">
     <button class="btn sm" data-act="edittour" data-id="${esc(t.id)}">${icon('edit')}Edit</button>
     <button class="btn sm danger" data-act="deltour" data-id="${esc(t.id)}">${icon('trash')}</button>
    </div>
   </div>
   <div class="grid2">
    <div><h3>Points table</h3>${pointsTable(t.id)}</div>
    <div><h3>Leaders</h3><div class="stack">
     ${r?`<a class="perf card in" href="#/player/${esc(r.id)}"><span class="eyebrow">Orange cap</span><div class="pf-main">${av(r.id,'sm')}<div><b>${esc(name(r.id))}</b><small>${esc(r.sub)}</small></div><strong>${r.value}</strong></div></a>`:''}
     ${w?`<a class="perf card in" href="#/player/${esc(w.id)}"><span class="eyebrow">Purple cap</span><div class="pf-main">${av(w.id,'sm')}<div><b>${esc(name(w.id))}</b><small>${esc(w.sub)}</small></div><strong>${w.value}</strong></div></a>`:''}
     ${!r&&!w?'<p class="muted">Leaders appear after the first match.</p>':''}
    </div></div>
   </div>
   <div class="tour-fx-head">
    <h3>Fixtures</h3>
    <button class="btn sm" data-act="addfix" data-id="${esc(t.id)}">${icon('plus')}Add fixture</button>
   </div>
   <div class="stack">${fx_.map(f=>{
    const m=f.matchId&&matchById(f.matchId);
    const chipCls=f.status==='played'?'done':f.status==='live'?'live':f.status==='cancelled'?'bad':f.status==='postponed'?'warn':'';
    return `<div class="fxrow">
     <div class="fx-t">
      <span>${av(f.home,'sm')}${esc(name(f.home))}</span>
      <small>vs</small>
      <span>${av(f.away,'sm')}${esc(name(f.away))}</span>
     </div>
     <div class="fx-m">
      <span class="chip ${chipCls}">${esc(f.status)}</span>
      <small>${esc(f.startsAt||'Date TBD')} · ${esc(f.venue||'Venue TBD')}</small>
     </div>
     <div class="fx-a">
      ${m?`<a class="btn sm" href="#/match/${esc(m.id)}">${m.status==='completed'?'Result':'Open'}</a>`:''}
      ${f.status==='scheduled'&&!m?`<button class="btn sm primary" data-act="startfix" data-id="${esc(f.id)}">${icon('zap')}Start</button>`:''}
      ${f.status==='postponed'&&!m?`<button class="btn sm primary" data-act="startfix" data-id="${esc(f.id)}">${icon('zap')}Start</button>`:''}
      ${f.status!=='played'&&!m?`<button class="btn sm" data-act="editfix" data-id="${esc(f.id)}">${icon('edit')}</button>`:''}
      ${f.status!=='played'&&!m?`<button class="btn sm" data-act="swapfix" data-id="${esc(f.id)}">${icon('swap')}</button>`:''}
      ${!m?`<button class="btn sm danger" data-act="delfix" data-id="${esc(f.id)}">${icon('trash')}</button>`:''}
     </div>
    </div>`;
   }).join('')||'<p class="muted pad">No fixtures yet.</p>'}</div>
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
  body=`<div class="grid3">${leaderboards(db,tid).map((b,i)=>`<section class="card board-c"><div class="bc-h"><h3>${esc(b.title)}</h3><span class="unit">${esc(b.unit)}</span></div>${b.rows.slice(0,5).map((r,k)=>`<a class="lrow${k===0?' first':''}" href="#/player/${esc(r.id)}"><span class="rk">${k+1}</span>${av(r.id,k===0?'md':'sm')}<span class="ln"><b>${esc(name(r.id))}</b><small>${esc(r.sub)}</small></span><strong>${esc(r.value)}</strong></a>`).join('')||'<p class="muted pad">No data yet.</p>'}</section>`).join('')}</div>`;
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
 return head('Statistics',{eyebrow:'Numbers that matter',actions:filter})+tabs([['leaders','Leaders'],['batting','Batting'],['bowling','Bowling'],['teams','Teams'],['records','Records'],['points','Points']],tab,'stab')+`<div class="mt stack">${body}</div>`;
}

/* ---------- LIVE CENTRE (public, Supabase) ---------- */
/* ---------- SETTINGS ---------- */
export function settings(){
 const theme=localStorage.getItem('phccl-theme')||'auto',cfg=getCloud();
 const th=(v,l,ic)=>`<button class="opt${theme===v?' on':''}" data-act="theme" data-v="${v}">${icon(ic)} ${l}</button>`;

 // ── Cloud status banner — the most important thing to show the user ──
 let cloudBanner='';
 if(!cloudReady()){
  cloudBanner=`<div class="banner warn setup-banner">
   ${icon('info')}
   <div>
    <b>⚠ Data is only on this device right now</b>
    <small>Other devices and viewers cannot see anything until you connect Supabase below.
     If you clear your browser data you will lose everything — export a backup first.</small>
    <ol class="setup-steps">
     <li>Go to <b>supabase.com</b> → your project → SQL Editor</li>
     <li>Run <code>001_complete.sql</code> → <code>010_match_assignments.sql</code> in order, then press <b>Health check</b> (Super Admin)</li>
     <li>Go to Settings → API → copy <b>Project URL</b> and <b>anon/public key</b></li>
     <li>Paste both into the <b>Live broadcast</b> section below and click Save</li>
     <li>Sign in as scorer — your league data will instantly sync to Supabase</li>
    </ol>
   </div>
  </div>`;
 }else if(!loggedIn()){
  cloudBanner=`<div class="banner">
   ${icon('lock')}
   <div><b>Supabase connected — sign in to sync</b>
    <small>Your Supabase URL and key are saved. Sign in as a scorer to push this league to the cloud and restore it on any device.</small></div>
  </div>`;
 }else{
  const st=S.league?.state||'off';
  cloudBanner=st==='ok'
   ?`<div class="banner ok">${icon('check')}<div><b>League synced to Supabase ✓</b><small>Teams, players and matches are saved privately in your Supabase account. Any device that signs in will get this data.</small></div></div>`
   :st==='syncing'
   ?`<div class="banner">${icon('radio')}<div><b>Syncing to Supabase…</b><small>Your league is being saved to the cloud right now.</small></div></div>`
   :st==='error'
   ?`<div class="banner warn">${icon('info')}<div><b>Cloud sync failed</b><small>${esc(S.league?.err||'Unknown error')}. Data is still safe on this device. Check your Supabase connection below.</small></div></div>`
   :`<div class="banner">${icon('globe')}<div><b>Supabase ready</b><small>Sign in as a scorer to sync your league.</small></div></div>`;
 }

 return head('Settings',{eyebrow:'Preferences & data'})+cloudBanner+`<div class="grid2">
 <section class="card"><h3>Appearance</h3><p class="muted">Dark is easier on the eyes at night matches; light is crisp in bright sun.</p><div class="opts">${th('auto','Auto','sliders')}${th('dark','Dark','moon')}${th('light','Light','sun')}</div></section>
 <section class="card"><h3>Your data</h3>
  <p class="muted">${cloudReady()&&loggedIn()
   ?'Teams, players and matches are saved on this device <b>and</b> in your private Supabase account. They restore automatically on any device you sign into.'
   :'Data lives only on this device. Connect Supabase to sync across devices.'}</p>
  <div class="row"><button class="btn primary" data-act="export">${icon('download')}Export backup</button>${canWipeData()?`<label class="btn filebtn">${icon('upload')}Restore<input type="file" id="restore" accept="application/json" hidden></label>`:''}</div>
  ${canWipeData()?`<div class="row mt"><button class="btn" data-act="demo">${icon('star')}Load demo league</button><button class="btn danger" data-act="wipe">${icon('trash')}Erase all data</button></div>`:''}
 </section>
 ${cloudReady()?'':`<section class="card"><h3>Security</h3><p class="muted">${pinIsDefault()?'Still using the factory PIN (7258). Change it so only your scorers can unlock the studio.':'Your device PIN is set. Change it any time — you will need the current one.'}</p><div class="row"><button class="btn primary" data-act="changepin">${icon('lock')}Change PIN</button></div></section>`}
 ${cloudReady()&&loggedIn()&&isAdmin()?`<section class="card admin-card"><h3><span class="pill-admin">Admin</span> Scorers &amp; Teams</h3>
  <p class="muted">Approve scorers, review team registrations, and assign scorers or Team Admins to teams.</p>
  <div class="row" style="flex-wrap:wrap">
   <button class="btn primary" data-act="addscorer">${icon('plus')}Approve scorer</button>
   <button class="btn" data-act="listscorers">${icon('users')}View scorers</button>
   <button class="btn${S.pendingRegs?' primary':''}" data-act="viewregs">${icon('check')}Team registrations${S.pendingRegs?` (${S.pendingRegs} pending)`:''}</button>
   <button class="btn" data-act="assignscorer">${icon('link')}Assign scorer / Team Admin</button>
   <button class="btn" data-act="linkplayer">${icon('users')}Link player account</button>
   <button class="btn" data-act="listmatches">${icon('radio')}Match assignments</button>
  </div>
  <p class="mini" style="margin-top:10px">Team owners can register at <a href="#/v/register" style="color:var(--acc-text)">#/v/register</a></p>
 </section>`:''}
 ${cloudReady()&&loggedIn()&&isSuperAdmin()?`<section class="card admin-card" style="border-color:rgba(255,159,67,.35)"><h3><span class="pill-admin" style="background:linear-gradient(135deg,#ffe28a,#ff9f43);color:#3a1800">Super Admin</span> Portal — users, match rules &amp; health</h3>
  <p class="muted">Create accounts, add or remove roles, reset passwords, set who may score matches, check the system and read the audit log. Only a Super Admin sees this; the database enforces it.</p>
  ${S.settings?`<div class="setup-status"><span class="chip ${S.settings.require_scorer_assignment?'done':'bad'}">${icon(S.settings.require_scorer_assignment?'check':'info','chip-ic')} ${S.settings.require_scorer_assignment?'One assigned scorer per match':'Assignment NOT required'}</span><span class="chip ${S.settings.lock_completed_matches?'done':''}">${S.settings.lock_completed_matches?'Finished results locked':'Results unlocked'}</span><span class="chip">Device lock ${esc(S.settings.session_ttl_seconds)} s</span></div>`:'<p class="mini">Match rules need <code>010_match_assignments.sql</code>.</p>'}
  <div class="row" style="flex-wrap:wrap">
   <button class="btn primary" data-act="listallusers">${icon('users')}Manage users</button>
   <button class="btn" data-act="createuser">${icon('plus')}Create user</button>
   <button class="btn" data-act="grantrole">${icon('plus')}Grant role</button>
   <button class="btn" data-act="changemypw">${icon('lock')}Change my password</button>
  </div>
  <div class="row mt" style="flex-wrap:wrap">
   <button class="btn primary" data-act="matchrules">${icon('sliders')}Match rules</button>
   <button class="btn" data-act="healthcheck">${icon('check')}Health check</button>
   <button class="btn" data-act="auditlog">${icon('info')}Audit log</button>
  </div>
 </section>`:''} <section class="card"><h3>Scorer account</h3>
  <p class="muted">Signed in as <b>${esc(who()||'Not signed in')}</b>. ${cloudReady()?'Sign in here to sync your league and go live.':'Supabase not connected — sign in just locks the studio on this device.'}</p>
  <div class="row"><button class="btn" data-act="signout">${icon('logout')}Sign out</button><a class="btn" href="#/v/live">${icon('eye')}Open viewer</a></div>
 </section>
 <section class="card">
  <h3>Supabase connection</h3>
  <p class="muted">This is what makes data appear on other devices. The same credentials must be in <code>public-config.js</code> (or Vercel env vars) so viewers can read live scores without signing in.</p>
  <div class="setup-status">${cloudReady()?`<span class="chip done">${icon('check','chip-ic')} Connected</span>`:`<span class="chip bad">${icon('info','chip-ic')} Not connected</span>`}${loggedIn()?`<span class="chip ok">${icon('check','chip-ic')} Signed in as ${esc(who())}</span>`:cloudReady()?`<span class="chip">${icon('lock','chip-ic')} Not signed in</span>`:''}</div>
  ${cloudReady()&&loggedIn()&&!isSuperAdmin()?`<p class="mini">The connection is managed by the Super Admin. Only they can change the project URL or key on a connected app.</p>`:`<form class="form" data-form="cloud">
   <label for="sburl">Project URL</label>
   <input id="sburl" name="url" placeholder="https://xxxx.supabase.co" value="${esc(cfg.url||'')}" autocomplete="off">
   <label for="sbkey">Publishable / anon key <small>(NOT the service_role key)</small></label>
   <input id="sbkey" name="key" type="password" placeholder="sb_publishable_… or eyJ…" value="${esc(cfg.key||'')}" autocomplete="off">
   <div class="row"><button class="btn primary" type="submit">${icon('check')} Save connection</button></div>
  </form>`}
  <div class="row mt"><button class="btn primary" data-act="golive"${cloudReady()&&loggedIn()?'':' disabled'}>${icon('radio')}Go live for selected match</button></div>
  <p class="mini mt">Required SQL migrations (run in order in Supabase → SQL Editor):<br>
   <code>001_complete.sql</code> → … → <code>009_player_portal_link_safety.sql</code> → <code>010_match_assignments.sql</code></p>
 </section>
 </div><p class="mini c mt">local · rev 15 · Free &amp; open assets: Lucide icons (ISC), Manrope &amp; DM Sans (OFL), no tracking, works offline.</p>`;
}

/* ---------- MY ACCOUNT: every hat the signed-in account wears — roles, per-team rights, and which squad player it is ---------- */
export function me(){
 const rs=myRoles(),info={super_admin:['Super Admin','Full control: all users, roles, registrations, settings'],admin:['Admin','Approve teams and scorers, manage the league'],team_admin:['Team Admin','Manage the team(s) you are Team Admin of, and their squads'],scorer:['Scorer','Score matches and go live'],player:['Player','Your own stats and fixtures']};
 const p=S.profile,pl=resolveLinkedPlayer(S.db,p);
 const caps=teamCapacities(S.db,S.myTeamRows||[],rs);
 const manages=hasRole('team_admin')||isAdmin();
 const choices=manages?selfLinkChoices(S.db,isAdmin()?S.db.teams.map(t=>t.id):(S.myAdminTeamIds||S.myTeamIds||[])):[];
 const career=pl?careerFor(S.db).find(r=>r.id===pl.id):null;
 const both=hasRole('team_admin')&&(hasRole('player')||!!p);
 const accountTools=isAdmin()?`<section class="card pad"><h3>Account &amp; role tools</h3><p class="muted">${isSuperAdmin()?'Create user accounts, grant or remove roles, and manage team registrations.':'Grant or remove Player, Scorer, and Team Admin roles. Only a Super Admin can create users or grant Admin/Super Admin roles.'}</p><a class="btn primary" href="#/settings">${icon('settings')}Open admin tools</a></section>`:'';
 const portal=S.playerPortal,ps=portal?.stats;
 const playerDashboard=p?`<section class="card pad"><h3>My player stats</h3><p class="muted">Your performances from matches that were published with Go live.</p>
  ${portal?.loading?'<p class="muted">Loading your published matches…</p>':portal?.error?`<p class="muted">Could not load match history: ${esc(portal.error)}</p>`:ps?.matches?`<div class="stat-strip">${tile('Matches',ps.matches)}${tile('Runs',ps.runs)}${tile('Batting average',ps.outs?fx(ps.runs/ps.outs,1):'—')}${tile('Strike rate',ps.ballsFaced?fx(100*ps.runs/ps.ballsFaced,1):'—')}${tile('Wickets',ps.wickets)}${tile('Bowling economy',ps.bowlingBalls?fx(6*ps.bowlingRuns/ps.bowlingBalls,2):'—')}</div>
   <div class="sect"><h3>Recent performances</h3></div><div class="picklist">${portal.history.slice(0,8).map(m=>`<div class="pick"><span><b>vs ${esc(m.opponent||'—')}</b><small>${esc(dateStr(m.updatedAt))}${m.teamScore?` · ${esc(m.teamScore)}`:''}${m.result?` · ${esc(m.result)}`:''}</small></span><em>${m.bat.balls||m.bat.runs?`Bat ${m.bat.runs}${m.bat.outs?'':'*'} (${m.bat.balls})`:''}${m.bat.balls||m.bat.runs?' · ':''}${m.bowl.balls||m.bowl.wickets?`Bowl ${m.bowl.wickets}/${m.bowl.runs}`:''}</em></div>`).join('')}</div>`:'<p class="muted">No published matches found yet. Your scorer or Team Admin must publish a match with Go live before it appears here.</p>'}
  <p class="mini mt">Only intentionally published scorecards are available here. Offline or unpublished matches remain private to the scorer.</p></section>`:'';
 const playerCard=p
  ?`<section class="card pad"><h3>Linked player</h3><p>${pl?`<a href="#/player/${esc(pl.id)}"><b>${esc(pl.name)}</b></a>`:`<b>${esc(p.player_name)}</b> <small class="muted">(not found in the squads on this device yet)</small>`}${p.team_name?` · ${esc(p.team_name)}`:''}</p>
     ${career?`<p class="muted">${career.runs||0} runs · ${career.wickets||0} wickets in recorded matches</p>`:''}
     ${manages?`<div class="row"><button class="btn sm" data-act="unlinkme">${icon('x')}Unlink me from this player</button></div>`:''}</section>`
  :choices.length?`<section class="card pad"><h3>Do you play too?</h3><p class="muted">Team Admins and owners are often players. Link your account to your squad slot to see your own stats here — you keep every role you already have.</p><div class="row"><button class="btn primary" data-act="linkme">${icon('users')}Link me to a player</button></div></section>`
  :hasRole('player')?`<section class="card pad"><h3>Linked player</h3><p class="muted">Your account has the Player role but is not linked to a squad player yet. Ask your Team Admin or a league admin to link it.</p></section>`:'';
 return head('My account',{eyebrow:loginUser()||'Account'})
 +`<section class="card pad"><h3>Roles</h3><p class="muted">One account can hold several roles at once. You can use everything each role allows${both?' — here you are both a Team Admin and a Player':''}.</p><div class="chips">${rs.length?rs.map(r=>`<span class="chip ok" title="${esc(info[r]?.[1]||'')}">${esc(info[r]?.[0]||r)}</span>`).join(''):'<span class="chip bad">No role yet — ask an admin</span>'}</div>
  <ul class="muted" style="margin:12px 0 0;padding-left:18px">${rs.map(r=>`<li><b>${esc(info[r]?.[0]||r)}</b> — ${esc(info[r]?.[1]||'')}</li>`).join('')}</ul></section>`
 +assignedCard()+(!isAdmin()&&hasRole('team_admin','scorer')&&cloudReady()&&loggedIn()?`<section class="card pad"><h3>Match assignments</h3><p class="muted">${hasRole('team_admin')?'See matches of your team(s), change who scores them, or hand your own match to another scorer.':'Hand a match you are scoring over to another scorer (phone dying, innings break).'}</p><button class="btn" data-act="listmatches">${icon('radio')}Open match assignments</button></section>`:'')+accountTools
 +playerCard
 +playerDashboard
 +(caps.length?`<section class="card pad"><h3>My teams</h3><p class="muted">Rights are per team: you can edit a team only where you are its Team Admin.</p><div class="grid3">${caps.map(({team:t,capacity})=>`<a class="tcard card mine" href="#/team/${esc(t.id)}"><div class="tc-h"><div><b>${esc(t.name)}</b><small>${t.roster.length} players · <span class="chip ok chip-xs">${capacity==='team_admin'?'Team Admin':'Scorer'}</span></small></div></div></a>`).join('')}</div></section>`:'')
 +`<section class="card pad"><div class="row"><a class="btn" href="#/v/live">${icon('eye')}Open viewer</a><button class="btn" data-act="signout">${icon('logout')}Sign out</button></div></section>`;
}
