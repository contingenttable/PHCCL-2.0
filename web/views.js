/* Page renderers, part 1: home, scorer, matches, match centre. */
import {actionTile} from './settings-ui.js';
import {canWipeData,canBroadcast,canSeeApi,fixBlock} from './perms.js';
import {whenLabel} from './fixture-card.js';
import {esc,icon,oversStr,fx,dateStr} from './util.js';
import {matchAt,matchWhenStr,stampStr} from './dt.js';
import {S,name,teamById,matchById,current} from './state.js';
import {project,isFinal,isNR,canRedo,oversFor,ballsFor,isFour,isSix,needsSO,soWinner} from './engine.js';
import {assignedCard} from './assign-ui.js';
import {overSeries,commentary,partnerships,runBreakdown,outcome,resultText,chase,projected,matchPoints,playerOfMatch,lastOver,leaderboards,battingOrder,teamResults,careerFor} from './insights.js';
import {manhattan,worm,donut} from './charts.js';
import {tabs,tile,head,empty,tbl,pl,tl,ballChip,ballText,dismissal,matchCard,formChips,inningsLine,av} from './ui.js';
import {standings} from './engine.js';
import {playerMini,roleOf} from './playercard.js';
import {contextBar,syncPill} from './score-context.js';
import {boundaries,currentPartnership,chaseMeter} from './lux-math.js';

const bpOf=m=>m.rules.ballsPerOver||6;
const totalOf=db=>{let r=0,w=0;for(const m of db.matches)for(const i of m.innings){const p=project(i,m.rules);r+=p.runs;w+=p.wickets}return{r,w}};

/* ---------- HOME ---------- */
export function home(){
 const db=S.db,live=db.matches.filter(m=>!isFinal(m)).reverse(),done=db.matches.filter(m=>isFinal(m)).reverse();
 const tot=totalOf(db),board=leaderboards(db),top=k=>board.find(b=>b.key===k)?.rows[0];
 const BOARD={runs:['Orange cap','Most runs','runs'],wickets:['Purple cap','Most wickets','wkts'],mvp:['MVP','Match impact','pts']};
 const brow=k=>{const r=top(k),[t,s,u]=BOARD[k];return r?`<a class="brow" href="#/player/${esc(r.id)}">${av(r.id,'md')}<div class="bname"><b>${esc(name(r.id))}</b><small>${esc(r.sub)}</small></div><div class="bn"><strong>${esc(r.value)}<em>${u}</em></strong><small>${t} · ${s}</small></div></a>`:''};
 const t0=db.tournaments[0],up=db.fixtures.filter(f=>f.status==='scheduled').slice(0,4);
 const onboarding=!db.matches.length&&!db.teams.length;
 const liveM=(()=>{const c=current();return c&&c.m.status==='live'?c.m:live.find(x=>x.status==='live')})();
 const resume=liveM?(()=>{const inn=liveM.innings.at(-1),p=project(inn,liveM.rules),cs=chase(liveM,inn);return `<section class="resume card" aria-label="Match in play"><div class="rs-info"><span class="chip live">LIVE</span><b>${esc(name(liveM.teamA))} vs ${esc(name(liveM.teamB))}</b><span class="rs-line">${esc(name(inn.batting))} <strong>${p.runs}/${p.wickets}</strong> <small>${p.overs} ov</small>${cs?` <em>Need ${cs.need} from ${cs.left}</em>`:''}</span></div><div class="rs-actions"><button class="btn primary lg" data-act="resume" data-id="${esc(liveM.id)}">${icon('zap')}Continue scoring</button><button class="btn" data-act="quick">New match</button></div></section>`})():`<section class="resume card idle" aria-label="No match in play"><div class="rs-info"><b>No match in play</b><span class="rs-line">Start a quick match, or open a fixture from Matches.</span></div><div class="rs-actions"><button class="btn primary lg" data-act="quick">${icon('zap')}Quick match</button><a class="btn" href="#/stats">${icon('chart')}Leaderboards</a></div></section>`;
 return `${db.matches.length?`<h1 class="sr">Studio home</h1>${resume}`:`<section class="hero"><div class="hero-in"><h1>Score every ball.<br><span class="grad">Own every moment.</span></h1><p>Tennis-ball cricket scoring built for gully, club and league cricket — live scorecards, player profiles and tournament tables, all offline.</p><div class="row"><button class="btn primary lg" data-act="quick">${icon('zap')}Quick match</button><a class="btn lg" href="#/stats">${icon('chart')}Leaderboards</a></div></div><div class="hero-art" aria-hidden="true"><svg class="ballart" viewBox="0 0 64 64"><use href="#tball"/></svg></div></section>`}
 ${onboarding?`<div class="card onb"><h3>Welcome to PHCCL</h3><p class="muted">Start a Quick Match, or load a ready-made demo league (4 teams, 7 matches) to explore every screen.</p><div class="row"><button class="btn primary" data-act="quick">${icon('zap')}Quick match</button>${canWipeData()?`<button class="btn" data-act="demo">${icon('star')}Load demo league</button>`:''}</div></div>`:''}
 ${assignedCard()}
 ${live.filter(x=>x!==liveM).length?`<div class="sect"><h2>${liveM?'Also in play':'Live now'}</h2></div><div class="hscroll">${live.filter(x=>x!==liveM).map(matchCard).join('')}</div>`:''}
 ${canBroadcast()?`<div class="sect"><h2>Broadcast and data</h2></div><div class="act-grid"><a class="act-tile" href="#/broadcast"><span class="act-ic" aria-hidden="true">${icon('radio')}</span><span class="act-t"><b>Broadcast Studio</b><small>Graphics for OBS and YouTube Live</small></span>${icon('next','act-chev')}</a>${canSeeApi()?actionTile({act:'livectl',ic:'eye',label:'Live score for viewers',desc:'Automatic, slow or paused'})+actionTile({act:'scoreapi',ic:'link',label:'Score API',desc:'Live scores for other websites and apps'}):''}</div>`:''}
 <div class="grid2 home-flow"><div>${up.length?`<div class="sect"><h2>Upcoming fixtures</h2></div><div class="card flush">${up.map(f=>`<div class="fx"><span>${av(f.home,'sm')}${esc(name(f.home))}</span><small>vs</small><span>${av(f.away,'sm')}${esc(name(f.away))}</span>${(w=>`<em class="fx-when" data-tone="${w.tone}">${esc(w.text)}</em>`)(whenLabel(f.startsAt))}</div>`).join('')}</div>`:''}
 ${t0?`<div class="sect"><h2>${esc(t0.name)}</h2><a class="more" href="#/tournaments">Open ${icon('next')}</a></div><div class="card flush">${pointsTable(t0.id,true)}</div>`:''}</div>
 <div><div class="sect"><h2>Recent results</h2><a class="more" href="#/matches">All matches ${icon('next')}</a></div><div class="stack">${done.slice(0,4).map(matchCard).join('')||'<div class="card muted pad">No completed matches yet.</div>'}</div></div></div>
 ${top('runs')||top('wickets')?`<div class="sect"><h2>League leaders</h2><a class="more" href="#/stats">All leaderboards ${icon('next')}</a></div><div class="leaders card flush">${brow('runs')}${brow('wickets')}${brow('mvp')}</div>`:''}
 <section class="pulse" aria-label="League at a glance">${[['Matches',db.matches.length],['Teams',db.teams.length],['Players',db.players.length],['Runs',tot.r],['Wickets',tot.w]].map(([l,n])=>`<div><b>${n}</b><small>${l}</small></div>`).join('')}</section>`;
}
const teamCode=n=>{const tag=/\(([A-Z0-9]{2,5})\)\s*$/.exec(n);if(tag)return tag[1];const w=String(n).replace(/\([^)]*\)/g,'').split(/[\s\-]+/).filter(x=>/^[A-Za-z]/.test(x));return(w.length>1?w.map(x=>x[0]).join('').slice(0,4):String(w[0]||n).slice(0,3)).toUpperCase()};
/* Points table shows the name without its "(…)" suffix so every row is one line; the full name stays in the tooltip. */
const shortTeam=(id,compact=false)=>{const full=name(id),s=full.replace(/\s*\([^)]*\)\s*$/,'')||full;return `<a class="pl" href="#/team/${esc(id)}" title="${esc(full)}">${compact?esc(s):`<span class="tn-full">${esc(s)}</span><span class="tn-code">${esc(teamCode(full))}</span>`}</a>`};
export function pointsTable(tid,compact=false,groupId=null){
 const rows=standings(S.db,tid,groupId);if(!rows.length)return '<p class="muted pad">No teams.</p>';
 const hd=compact?['#','Team','P','W','Pts','NRR']:['#','Team','P','W','L','T','Pts','NRR','Form'];
 return tbl(hd,rows.map((z,i)=>{const f=teamResults(S.db,z.id).slice(-5).map(x=>x.r);return compact?[i+1,shortTeam(z.id,true),z.p,z.w,`<b>${z.pts}</b>`,esc(z.nrr.toFixed(3))]:[i+1,`<span class="tcell">${av(z.id,'sm')}${shortTeam(z.id)}</span>`,z.p,z.w,z.l,z.t,`<b>${z.pts}</b>`,esc(z.nrr.toFixed(3)),formChips(f)]}),compact?'pts compact':'pts');
}

/* One line of commentary. Where this person may correct the ball it is a button (ball-edit-ui.js). */
const cmLine=(m,ix,x)=>fixBlock(m,ix,x.e.id)?`<div class="cm"><span class="cl">${esc(x.label)}</span>${ballChip(x.e)}<p>${esc(ballText(x.e))}</p></div>`
 :`<button type="button" class="cm cm-fix" data-act="fixball" data-id="${esc(m.id)}" data-inn="${ix}" data-ev="${esc(x.e.id)}" title="Correct this ball"><span class="cl">${esc(x.label)}</span>${ballChip(x.e)}<p>${esc(ballText(x.e))}</p>${icon('edit')}</button>`;
/* Corrections made in this match, for the people who score it */
const FIXED={add:'Ball added',remove:'Ball removed',ends:'Batters exchanged',batter:'Batter changed',bowler:'Bowler changed'};
const fixesCard=m=>{const first=m.innings.map((i,ix)=>[ix,i.events.find(e=>e.type==='ball')]).find(z=>z[1]),rows=(S.db.audit||[]).filter(a=>a.action==='edit_ball'&&a.matchId===m.id).reverse();
 if(!rows.length||!(first&&!fixBlock(m,...[first[0],first[1].id]))&&!canWipeData())return '';
 return `<details class="card fx-log"><summary>${icon('edit')}<b>Corrections</b><span class="chip chip-xs">${rows.length}</span></summary>${rows.map(a=>`<div class="fx-logrow"><b>${a.ball?`Ball ${esc(a.ball)} · `:''}${esc(FIXED[a.kind]?FIXED[a.kind]+(a.change?`: ${name(a.change.from)} → ${name(a.change.to)}`:''):[a.original,a.revised].filter(Boolean).map(ballText).join(' → '))}</b><small>${esc(name(m.innings[a.inn]?.batting))} · ${esc(a.score.before)} → ${esc(a.score.after)}</small><small>${esc([a.reason,a.by.split('@')[0],stampStr(a.at)].filter(Boolean).join(' · '))}</small></div>`).join('')}</details>`};

/* ---------- LIVE SCORER ---------- */
const conflictCard=m=>m.conflict?`<div class="banner bad">${icon('info')}<div><b>Two devices scored this match differently</b><small>This device has ${m.conflict.here} and the other has ${m.conflict.there} that the other does not. Sending is paused until you choose.</small></div><button class="btn primary" data-act="fixconflict" data-id="${esc(m.id)}">Choose</button></div>`:'';
const pendingCard=m=>m.deletePending?`<div class="banner warn">${icon('clock')}<div><b>Waiting to delete</b><small>This match is removed as soon as the server confirms it.</small></div><button class="btn" data-act="delmatch" data-id="${esc(m.id)}">Keep the match</button></div>`:'';
export function score(){
 const c=current();
 const sel=S.db.matches.length?`<select class="sel" data-change="selectMatch" aria-label="Choose match">${S.db.matches.slice().reverse().map(m=>`<option value="${esc(m.id)}"${m.id===S.selected?' selected':''}>${esc(name(m.teamA))} vs ${esc(name(m.teamB))} · ${esc(m.status)}</option>`).join('')}</select>`:'';
 if(!c)return head('Live scoring',{eyebrow:'Scorer console'})+assignedCard()+empty('No match yet','Create a match in seconds — team names and overs are all you need.',`<button class="btn primary" data-act="quick">${icon('zap')}Quick match</button>${canWipeData()?`<button class="btn" data-act="demo">${icon('star')}Load demo league</button>`:''}`);
 const {m,inn}=c,p=project(inn,m.rules),bp=bpOf(m),done=isFinal(m),postponed=m.status==='postponed',locked=done||postponed||inn.status!=='live',cs=chase(m,inn),thisOver=lastOver(inn,m.rules);
 const need=!p.striker||!p.nonStriker||!p.bowler,bz=p.bowlers[p.bowler];
 const bat=(id,star)=>{const z=p.batters[id]||{runs:0,balls:0,fours:0,sixes:0};return `<button class="oc" data-act="pick" data-role="${star}" ${locked?'disabled':''}><span class="oc-l">${star==='striker'?'Striker':'Non-striker'}</span>${id?`<b>${esc(name(id))}${star==='striker'?' <span class="cap">*</span>':''}</b><small>${z.runs} (${z.balls})<span class="oc-x"> · ${z.fours}×4 ${z.sixes}×6</span></small>`:'<b class="pending">Select batter</b>'}</button>`};
 const prog=cs?`<div class="chase"><div class="bar"><i style="width:${cs.pct.toFixed(1)}%"></i></div><div class="cinfo"><span>Target <b>${cs.target}</b></span><span>Need <b>${cs.need}</b> from <b>${cs.left}</b></span><span>RRR <b>${fx(cs.rrr,2)}</b></span></div></div>`:`<div class="cinfo"><span>CRR <b>${fx(p.runRate,2)}</b></span><span>Projected <b>${projected(m,p)||'—'}</b></span><span>Extras <b>${Object.values(p.extras).reduce((a,b)=>a+b,0)}</b></span></div>`;
 const o=outcome(m),pom=playerOfMatch(m);
 const bdy=boundaries(p.batters),part=currentPartnership(partnerships(inn));
 const cm=cs?chaseMeter({target:cs.target,runs:p.runs,balls:p.balls,total:ballsFor(m,inn),wickets:p.wickets,maxWickets:m.rules.maxWickets||10,bp}):null;
 const meter=cm?`<div class="meter ${cm.tone}" role="img" aria-label="Chase meter: chasing side ${cm.pct} percent"><div class="mt-h"><span>Chase meter</span><b>${cm.pct}%</b></div><div class="mt-bar"><i style="--w:${cm.pct}%"></i></div><small>${esc(cm.label)}</small></div>`:'';
 const soCard=(()=>{const pm=m.isSuperOver?S.db.matches.find(x=>x.id===m.parentId):m;if(!pm)return '';
  if(m.isSuperOver)return `<div class="card so-card"><span class="eyebrow">Super Over${m.round>1?' #'+m.round:''}</span><p class="mini">${esc(name(pm.teamA))} vs ${esc(name(pm.teamB))} · match tied</p><button class="btn" data-act="openmain" data-id="${esc(pm.id)}">Back to main match</button></div>`;
  if(needsSO(pm)&&(pm.soPending||!pm.so))return `<div class="card so-card"><span class="eyebrow">Match tied</span><p class="mini">Scores are level. Decide it with a Super Over.</p><div class="row"><button class="btn primary" data-act="startso" data-id="${esc(pm.id)}">Start Super Over</button><button class="btn" data-act="keeptie" data-id="${esc(pm.id)}">Keep as tie</button></div></div>`;
  if(pm.so)return `<div class="card so-card"><span class="eyebrow">Super Over${pm.so.round>1?' #'+pm.so.round:''}</span><p class="mini">${soWinner(pm)?esc(name(soWinner(pm)))+' won the Super Over':'In progress'}</p><button class="btn" data-act="openso" data-id="${esc(pm.id)}">Open Super Over</button></div>`;return ''})();
 const warn=conflictCard(m)+pendingCard(m);
 return `<div class="phead tight"><div class="pt"><h1>Live scoring</h1></div><div class="pactions">${sel}</div></div>${contextBar(m,inn)}${warn}
 <div class="scoregrid"><div class="col main">${soCard} <section class="board card" data-mid="${esc(m.id)}" data-ri="${m.innings.length-1}" data-lev="${(l=>!l?'':l.wicket?'wicket':l.wide?'run':isSix(l)?'six':isFour(l)?'four':'run')(p.recent.at(-1))}" data-live-board="${locked?0:1}"><div class="bd-top"><span class="chip ${done?'done':postponed?'warn':'live'}">${done?'RESULT':postponed?'POSTPONED':'LIVE'}</span>${p.freeHit?'<span class="chip warn">FREE HIT</span>':''}<small>${esc(m.venue||'')}${m.toss?` · ${esc(name(m.toss.winner))} won toss, chose to ${esc(m.toss.elected)}`:''}</small></div>
  <div class="bd-main"><div class="bd-team">${av(inn.batting,'lg')}<div><small class="muted">Batting</small><b>${esc(name(inn.batting))}</b></div></div><div class="bd-score"><span class="big" id="scoreTotal">${p.runs}<i>/</i>${p.wickets}</span><small>${p.overs} <em>/ ${oversFor(m,inn)} ov</em></small></div></div>
  ${prog}
  ${meter}
  <div class="sc-strip" aria-label="Innings snapshot"><span><b>${bdy.fours}</b><small>${bdy.fours===1?'Four':'Fours'}</small></span><span><b>${bdy.sixes}</b><small>${bdy.sixes===1?'Six':'Sixes'}</small></span><span><b>${part?part.runs:'—'}${part?`<em>(${part.balls})</em>`:''}</b><small>Partnership</small></span><span><b>${fx(p.runRate,2)}</b><small>Run rate</small></span></div>
  <div class="thisover"><span class="to-l">${p.balls%bp===0&&p.balls>0?'Last over':'This over'}</span><div class="balls">${thisOver.map(x=>ballChip(x.e)).join('')||'<small class="muted">Waiting for first ball</small>'}</div>${syncPill(m)}</div>
  ${done?`<div class="banner ok">${icon('trophy')}<div><b>${esc(o?resultText(m,name):'Match complete')}</b>${pom?`<small>Player of the match: ${esc(name(pom.id))} · ${pom.total} pts</small>`:''}</div><a class="btn" href="#/match/${esc(m.id)}">Scorecard</a><button class="btn" data-act="share" data-id="${esc(m.id)}">${icon('share')}Share</button></div>`:''}
  ${postponed?`<div class="banner warn">${icon('clock')}<div><b>Match postponed</b><small>${esc(m.postponedReason||'')}</small></div><a class="btn" href="#/match/${esc(m.id)}">View scorecard</a></div>`:''}
 </section>
 ${need&&!locked?`<div class="banner warn">${icon('info')}<div><b>Set the players on the field</b><small>Choose striker, non-striker and bowler to start scoring.</small></div><button class="btn primary" data-act="setup">Select players</button></div>`:''}
  <div class="card"><div class="sect in"><h3>Commentary</h3><a class="more" href="#/match/${esc(m.id)}">Full match centre ${icon('next')}</a></div><div class="comm">${commentary(inn,m.rules).slice(-8).reverse().map(x=>cmLine(m,m.innings.length-1,x)).join('')||'<p class="muted">No balls yet.</p>'}</div></div>
 </div><div class="col dock"><div class="dock-in">
  <div class="oncrease">${bat(p.striker,'striker')}${bat(p.nonStriker,'nonStriker')}<button class="oc" data-act="pick" data-role="bowler" ${locked?'disabled':''}><span class="oc-l">Bowler</span>${p.bowler?`<b>${esc(name(p.bowler))}</b><small>${bz?`${oversStr(bz.balls,bp)}-${bz.runs}-${bz.wickets}`:'0.0-0-0'}</small>`:'<b class="pending">Select bowler</b>'}</button></div>
  <div class="keypad${locked?' locked':''}" role="group" aria-label="Score the next ball">
   ${[0,1,2,3,4,5,6].map(n=>`<button class="padb${n===4?' four':n===6?' six':''}" data-act="run" data-v="${n}" aria-label="${n} run${n===1?'':'s'}"><span class="pk-n">${n}</span><span class="pk-s">${n===0?'dot':n===4?'four':n===6?'six':n===1?'single':''}</span></button>`).join('')}<button class="padb wk" data-act="wicket" aria-label="Wicket"><span class="pk-n">W</span><span class="pk-s">out</span></button>
  </div>
  <div class="pad2${locked?' locked':''}"><button class="btn" data-act="overthrow">OT</button><button class="btn" data-act="extra" data-v="wide">Wide</button><button class="btn" data-act="extra" data-v="noBall">No ball</button><button class="btn" data-act="extra" data-v="bye">Bye</button><button class="btn" data-act="extra" data-v="legBye">Leg bye</button></div>
  <div class="pad3"><button class="btn" data-act="undo">${icon('undo')}Undo</button>${canRedo(m)?`<button class="btn" data-act="redo">${icon('next')}Redo</button>`:''}<button class="btn" data-act="more"${locked?' disabled':''}>${icon('info')}More</button><button class="btn" data-act="swap"${locked?' disabled':''}>${icon('swap')}Swap strike</button><button class="btn" data-act="endinn"${locked?' disabled':''}>${icon('flag')}${m.innings.length>1?'End match':'End innings'}</button><button class="btn" data-act="noresult" data-id="${esc(m.id)}"${locked?' disabled':''}>${icon('info')}No result</button></div>
 </div></div></div>`;
}

/* ---------- MATCH LIST ---------- */
export function matches(){
 const f=S.ui.matchFilter,all=S.db.matches.slice().reverse(),list=all.filter(m=>f==='all'||(f==='live'?!isFinal(m):isFinal(m)));
 /* Scheduled fixtures (no scoring started yet) belong here too: before this, a league with a fixture list but no started match showed an empty page. */
 const up=f==='done'?[]:S.db.fixtures.filter(x=>!x.matchId&&['scheduled','postponed'].includes(x.status)&&x.home&&x.away).sort((a,b)=>String(a.startsAt||'~').localeCompare(String(b.startsAt||'~')));
 /* A scheduled fixture uses the same card as a match (chip, two team rows, date line, footer), so the page reads as one list. */
 const fxCard=x=>{const t=S.db.tournaments.find(y=>y.id===x.tournamentId),post=x.status==='postponed',w=whenLabel(x.startsAt),row=id=>`<div class="mc-row"><span class="mc-team">${av(id,'sm')}<b>${esc(name(id))}</b></span><span class="mc-sc"><small>Yet to bat</small></span></div>`;
  return `<div class="mc card mc-upcoming" data-state="${post?'postponed':'upcoming'}" role="group" aria-label="${esc(name(x.home))} versus ${esc(name(x.away))}"><div class="mc-top"><span class="chip ${post?'warn':'live'}">${post?'POSTPONED':'UPCOMING'}</span><small>${esc([t?.name||'Friendly',x.label].filter(Boolean).join(' · '))}</small></div>${row(x.home)}${row(x.away)}<div class="mc-sched">${icon('clock','mc-sched-ic')}<span>${esc(w.text)}${x.venue?` · ${esc(x.venue)}`:''}</span></div><div class="mc-foot"><span class="res">${post?'Match postponed':'Match not started'}</span><a class="btn sm" href="#/v/fixture/${esc(x.id)}" aria-label="Match details" title="Match details">${icon('next','chev')}</a>${!post&&canWipeData()?`<button class="btn primary sm mc-start" data-act="startfix" data-id="${esc(x.id)}" title="Start scoring this match">${icon('zap')}Start</button>`:''}</div></div>`};
 const secs=(list.length?`<div class="grid3 mt">${list.map(matchCard).join('')}</div>`:'')
  +(up.length?`<div class="sect"><h2>Upcoming fixtures <span class="chip chip-xs">${up.length}</span></h2></div><div class="grid3">${up.map(fxCard).join('')}</div>`:'');
 return head('Matches',{eyebrow:'Fixtures & results',actions:`<button class="btn primary show-s" data-act="quick">${icon('zap')}Quick match</button>`})
  +tabs([['all','All'],['live','Live & Upcoming'],['done','Completed']],f,'mfilter','fit')
  +(secs||empty('No matches here',f==='done'?'Finished matches will appear in this list.':'Create a quick match, or schedule fixtures from a tournament.',`<button class="btn primary" data-act="quick">${icon('zap')}Quick match</button>`));
}

/* ---------- MATCH CENTRE ---------- */
function inningsCard(m,inn){
 const p=project(inn,m.rules),bp=bpOf(m),team=teamById(inn.batting),order=battingOrder(inn);
 for(const id of [p.striker,p.nonStriker])if(id&&!order.includes(id))order.push(id);
 const live=inn.status==='live'&&!isFinal(m);
 const rows=order.map(id=>{const z=p.batters[id]||{runs:0,balls:0,fours:0,sixes:0,out:null};
  const how=z.out?dismissal(z.out.kind,z.out):(live?'batting':'not out');
  return [`${pl(id)}${id===p.striker&&live?' <span class="cap">*</span>':''}<small class="how">${esc(how)}</small>`,`<b>${z.runs}</b>`,z.balls,z.fours,z.sixes,z.balls?fx(100*z.runs/z.balls):'—']});
 const ex=p.extras,exT=ex.wide+ex.noBall+ex.bye+ex.legBye+(ex.penalty||0)+(ex.overthrow||0),dnb=(team?.roster||[]).filter(id=>!order.includes(id));
 const bowl=Object.entries(p.bowlers).map(([id,z])=>[pl(id),oversStr(z.balls,bp),z.runs,`<b>${z.wickets}</b>`,z.balls?fx(bp*z.runs/z.balls,2):'—',z.wides,z.noBalls]);
 return `<article class="card inn"><header class="inn-h">${av(inn.batting,'')}<div><h3>${esc(name(inn.batting))}</h3><small class="muted">${p.overs} overs · RR ${fx(p.runRate,2)}</small></div><strong class="big">${p.runs}<i>/</i>${p.wickets}</strong></header>
 ${tbl(['Batter','R','B','4s','6s','SR'],rows,'bat')}
 <div class="extras"><span>Extras</span><b>${exT}</b><small>(b ${ex.bye}, lb ${ex.legBye}, w ${ex.wide}, nb ${ex.noBall}${ex.penalty?`, pen ${ex.penalty}`:''}${ex.overthrow?`, ot ${ex.overthrow}`:''})</small></div><div class="extras tot"><span>Total</span><b>${p.runs}/${p.wickets}</b><small>(${p.overs} ov)</small></div>
 ${dnb.length?`<p class="dnb"><b>Did not bat:</b> ${dnb.map(pl).join(', ')}</p>`:''}
 ${p.fow.length?`<p class="fow"><b>Fall of wickets:</b> ${p.fow.map(z=>`${z.runs}-${z.wicket} (${esc(name(z.playerId))}, ${oversStr(z.ball,bp)} ov)`).join(' · ')}</p>`:''}
 <h4 class="sub">Bowling</h4>${tbl(['Bowler','O','R','W','Eco','Wd','Nb'],bowl,'bowl')}</article>`;
}
function topPerformers(m,inn){
 const p=project(inn,m.rules),bat=Object.entries(p.batters).sort((a,b)=>b[1].runs-a[1].runs).slice(0,3),bowl=Object.entries(p.bowlers).sort((a,b)=>b[1].wickets-a[1].wickets||a[1].runs-b[1].runs).slice(0,3),bp=bpOf(m);
 return `<div class="card"><h3>${esc(name(inn.batting))} innings</h3><div class="tp"><div>${bat.map(([id,z])=>`<div class="tprow">${av(id,'sm')}${pl(id)}<b>${z.runs}${z.out?'':'*'}<small> (${z.balls})</small></b></div>`).join('')||'<small class="muted">—</small>'}</div><div>${bowl.map(([id,z])=>`<div class="tprow">${av(id,'sm')}${pl(id)}<b>${z.wickets}-${z.runs}<small> (${oversStr(z.balls,bp)})</small></b></div>`).join('')||'<small class="muted">—</small>'}</div></div></div>`;
}
export function match(id){
 const m=matchById(id);if(!m)return head('Match',{back:'#/matches'})+empty('Match not found','It may have been removed or restored from another backup.');
 const tab=S.ui.matchTab,done=isFinal(m),o=outcome(m),pom=playerOfMatch(m),last=m.innings.at(-1),cs=last?.target?chase(m,last):null;
 const side=tid=>{const inn=m.innings.find(i=>i.batting===tid),has=inn&&inn.events.some(e=>e.type==='ball'),p=has?project(inn,m.rules):null;
  return `<a class="mh-t${o&&o.winner===tid?' win':''}" href="#/team/${esc(tid)}">${av(tid,'xl')}<b>${esc(name(tid))}</b>${p?`<strong>${p.runs}<i>/</i>${p.wickets}</strong><small>${p.overs} ov</small>`:'<strong class="dim">—</strong><small>Yet to bat</small>'}</a>`};
 const status=o?resultText(m,name):isNR(m)?(m.result||'No result'):cs?`${name(last.batting)} need ${cs.need} from ${cs.left} balls`:done?'Match completed':'Live';
 const mPlayed=done||m.innings.some(i=>i.events.some(e=>e.type==='ball')),mAt=mPlayed?matchAt(m):(m.scheduledAt||''),mWhen=mAt?`<p class="mh-when">${icon('clock')}<span>${esc(matchWhenStr(mAt,{started:mPlayed}))}</span></p>`:'';
 const director=`<div class="led-dir" role="group" aria-label="LED screen"><b>LED screen</b>${[['','Auto'],['score','Scoreboard'],['intro','Toss & XI'],['break','Innings break'],['potm','Player of Match']].map(([v,l])=>`<button class="btn sm${(m.ledView||'')===v?' primary':''}" data-act="ledview" data-id="${esc(m.id)}" data-v="${v}" aria-pressed="${(m.ledView||'')===v}">${l}</button>`).join('')}</div>`;
 const hero=`<section class="mhero card${tab==='summary'?'':' mh-compact'}"><button type="button" class="icon-btn bp-qr" data-act="qrshow" data-k="match" data-v="${esc(m.id)}" data-l="${esc(name(m.teamA))} vs ${esc(name(m.teamB))}" aria-label="QR code">${icon('qr')}</button><div class="mh-top"><span class="chip ${done?'done':m.status==='postponed'?'warn':'live'}">${isNR(m)?'NO RESULT':done?'RESULT':m.status==='postponed'?'POSTPONED':'LIVE'}</span><small>${esc(S.db.tournaments.find(t=>t.id===m.tournamentId)?.name||'Friendly')} · ${m.overs} overs${m.venue?' · '+esc(m.venue):''}</small></div>${mWhen}<div class="mh-row">${side(m.teamA)}<span class="vs">VS</span>${side(m.teamB)}</div><p class="mh-res">${esc(status)}</p>${m.toss?`<p class="mini c">${esc(name(m.toss.winner))} won the toss and chose to ${esc(m.toss.elected)}</p>`:''}<div class="row c mh-act">${!done&&m.status!=='postponed'?`<a class="btn primary" href="#/score" data-act="openscorer" data-id="${esc(m.id)}">${icon('pulse')}Open scorer</a>`:''}<button class="btn" data-act="share" data-id="${esc(m.id)}">${icon('share')}Share</button>${done?`<button class="btn" data-act="resultcard" data-id="${esc(m.id)}">${icon('trophy')}Result card</button>`:''}</div><details class="mh-more"><summary>More actions</summary><div class="row c"><button class="btn" data-act="matchexport" data-id="${esc(m.id)}">${icon('next')}Export</button><a class="btn" href="#/v/led/${encodeURIComponent(m.id)}">${icon('led')}Scoreboard</a>${done&&canBroadcast()?`<button class="btn" data-act="matchreport" data-id="${esc(m.id)}">${icon('edit')}Match report</button>`:''}${canBroadcast()?`<a class="btn" href="#/broadcast/${encodeURIComponent(m.id)}">${icon('radio')}Broadcast</a>`:''}${!done&&m.status!=='postponed'?`<button class="btn" data-act="postponematch" data-id="${esc(m.id)}">${icon('clock')}Postpone</button><button class="btn" data-act="noresult" data-id="${esc(m.id)}">${icon('info')}No result</button>`:''}${isNR(m)?`<button class="btn" data-act="reopenmatch" data-id="${esc(m.id)}">${icon('undo')}Reopen</button>`:''}<button class="btn danger" data-act="delmatch" data-id="${esc(m.id)}">${icon('trash')}Delete</button></div>${director}</details></div></section>`;
 const t=tabs([['summary','Summary'],['scorecard','Scorecard'],['commentary','Commentary'],['analysis','Analysis'],['squads','Squads']],tab,'mtab','fit stick');
 let body='';
 if(tab==='summary'){
  body=`${pom?`<div class="card pom"><span class="eyebrow">Player of the match</span><div class="pf-main">${av(pom.id,'xl')}<div><a class="pl lg" href="#/player/${esc(pom.id)}">${esc(name(pom.id))}</a><small>Bat ${pom.bat} · Bowl ${pom.bowl} · Field ${pom.field}</small></div><strong>${pom.total}<em>pts</em></strong></div></div>`:''}
  <div class="grid2">${m.innings.filter(i=>i.events.some(e=>e.type==='ball')).map(i=>topPerformers(m,i)).join('')}</div>
  <div class="grid2">${m.innings.filter(i=>i.events.some(e=>e.type==='ball')).map(i=>{const p=project(i,m.rules),b=runBreakdown(i);return `<div class="card"><h3>${esc(name(i.batting))} · key numbers</h3><div class="tiles2">${tile('Run rate',fx(p.runRate,2))}${tile('Boundaries',b.fours+b.sixes,`${b.fours}×4 · ${b.sixes}×6`)}${tile('Dot balls',b.dots)}${tile('Extras',b.extras)}</div></div>`}).join('')}</div>`;
 }else if(tab==='scorecard')body=`<div class="stack">${m.innings.filter(i=>i.events.some(e=>e.type==='ball')||i.status==='live').map(i=>inningsCard(m,i)).join('')||empty('No balls yet','The scorecard appears once the first delivery is scored.')}</div>`;
 else if(tab==='commentary'){
  const ix=Math.min(S.ui.cInn??m.innings.length-1,m.innings.length-1),inn=m.innings[ix],f=S.ui.cFilter||'all',bp=bpOf(m);
  let list=commentary(inn,m.rules);if(f==='wk')list=list.filter(x=>x.e.wicket);if(f==='b')list=list.filter(x=>isFour(x.e)||isSix(x.e));
  const groups=[];for(const x of list.slice().reverse()){let g=groups.at(-1);if(!g||g.over!==x.over){g={over:x.over,items:[]};groups.push(g)}g.items.push(x)}
  const all=commentary(inn,m.rules);
  body=`<div class="row between wrap">${tabs(m.innings.map((i,k)=>[String(k),name(i.batting)]),String(ix),'cinn')}${tabs([['all','All'],['wk','Wickets'],['b','Boundaries']],f,'cfilter')}</div>
  <div class="card comm full">${groups.map(g=>{const ov=all.filter(x=>x.over===g.over),runs=ov.reduce((a,x)=>a+x.total,0);return `<div class="ovh"><b>Over ${g.over}</b><span>${runs} runs${ov.some(x=>x.e.wicket)?` · ${ov.filter(x=>x.e.wicket).length} wkt`:''}</span><small>${esc([...new Set(ov.map(x=>x.e.bowlerId))].map(name).join(' / '))}</small></div>${g.items.map(x=>cmLine(m,ix,x)).join('')}`}).join('')||'<p class="muted pad">No deliveries to show.</p>'}</div>${fixesCard(m)}`;
 }else if(tab==='analysis'){
  const lines=m.innings.map(i=>{const s=overSeries(i,m.rules);return{name:name(i.batting),pts:s.map(o=>o.total),wk:s.map((o,k)=>o.wickets?k:-1).filter(k=>k>=0)}});
  body=`<div class="card"><h3>Run progression (Worm)</h3>${worm(lines,m.overs)}</div>
  <div class="grid2">${m.innings.filter(i=>i.events.some(e=>e.type==='ball')).map(i=>`<div class="card"><h3>${esc(name(i.batting))} · runs per over</h3>${manhattan(overSeries(i,m.rules))}</div>`).join('')}</div>
  <div class="grid2">${m.innings.filter(i=>i.events.some(e=>e.type==='ball')).map(i=>{const b=runBreakdown(i);return `<div class="card"><h3>${esc(name(i.batting))} · scoring shots</h3>${donut([{label:'Dots',value:b.dots},{label:'Singles',value:b.ones},{label:'Twos & 3s',value:b.twos+b.threes},{label:'Fours',value:b.fours},{label:'Sixes',value:b.sixes},{label:'Extras (runs)',value:b.extras}],String(project(i,m.rules).runs))}</div>`}).join('')}</div>
  <div class="grid2">${m.innings.filter(i=>i.events.some(e=>e.type==='ball')).map(i=>{const ps=partnerships(i),mx=Math.max(1,...ps.map(x=>x.runs));return `<div class="card"><h3>${esc(name(i.batting))} · partnerships</h3>${ps.map(x=>`<div class="pr"><div class="pr-n"><span>${esc(name(x.a))} <small>&amp;</small> ${esc(name(x.b))}</span><b>${x.runs}<small> (${x.balls})</small></b></div><div class="bar"><i style="width:${(100*x.runs/mx).toFixed(1)}%"></i></div></div>`).join('')||'<p class="muted">No partnerships yet.</p>'}</div>`}).join('')}</div>`;
 }else{
  const by=Object.fromEntries(careerFor(S.db).map(r=>[r.id,r]));
  body=`<div class="grid2">${[m.teamA,m.teamB].map(tid=>{const tm=teamById(tid),used=new Set(m.innings.flatMap(i=>[...(i.batting===tid?battingOrder(i):[]),...(i.bowling===tid?Object.keys(project(i,m.rules).bowlers):[])]));return `<div class="card sq-card"><div class="sq-h">${av(tid,'lg')}<h3>${tl(tid)}</h3><span class="chip chip-xs">${(tm?.roster||[]).length}</span></div><div class="stack pm-list">${(tm?.roster||[]).map(id=>{const pp=S.db.players.find(z=>z.id===id);return pp?playerMini({p:pp,role:roleOf(pp,by[id])},{tag:used.has(id)?'Played':'Squad',on:used.has(id)}):''}).join('')||'<p class="muted">No players in squad.</p>'}</div></div>`}).join('')}</div>`;
 }
 return head(`${name(m.teamA)} vs ${name(m.teamB)}`,{back:'#/matches',eyebrow:'Match centre'})+hero+t+`<div class="mt stack">${body}</div>`;
}
