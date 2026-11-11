/* Viewer arena — the public, read-only experience. It only ever reads published snapshots
   (or, when Supabase is not connected, a preview built from this device). No scoring controls live here. */
import {esc,icon,avatar} from './util.js';
import {S} from './state.js';
import {project} from './engine.js';
import {cloudReady} from './cloud.js';
import {buildSnapshot,normalizeRow,ballFace,aggregate,isLive,isDone,started} from './snapshot.js';
import {tabs} from './ui.js';

/* ---------- data ---------- */
export function snaps(){
 if(cloudReady())return (S.pub.rows||[]).map(normalizeRow);
 // Exclude postponed matches from the live/results feed — they show in Upcoming instead
 return S.db.matches.filter(m=>m.status!=='postponed').slice().reverse().map(m=>normalizeRow({id:m.id,updated_at:new Date().toISOString(),score_snapshot:buildSnapshot(m,S.db,project)}));
}
const loading=()=>cloudReady()&&S.pub.rows===null&&!S.pub.err;
export const liveCount=()=>snaps().filter(x=>isLive(x.snap)).length;
import {chaseMeter} from './lux-math.js';
import {winProbability} from './winprob.js';
export const sigOf=()=>snaps().map(x=>x.id+x.updatedAt).join('|');

/* ---------- small pieces ---------- */
export const ballHtml=e=>{const f=ballFace(e);return `<span class="ball ${f.c}"><i>${esc(f.t)}</i></span>`};
const teamAvatar=(name,size='sm',src='')=>avatar(name,`${size} team-mark`,src);
const matchTeamAvatar=(s,name,size='sm')=>{
 const logo=s.teamA===name?s.teamALogo:s.teamB===name?s.teamBLogo:'';
 return teamAvatar(name,size,logo||S.db.teams.find(t=>t.name===name)?.logo||'');
};
const bpOf=s=>s.bp||6;
const oversOf=(balls,bp=6)=>`${Math.floor(balls/bp)}.${balls%bp}`;
// Format upcoming match date nicely (like matches tab)
function formatUpcomingDate(str){
 if(!str)return 'Date TBD';
 try{
  const d=new Date(str);
  if(isNaN(d))return str;
  const now=new Date();
  const isToday=d.toDateString()===now.toDateString();
  const diff=Math.ceil((d-now)/864e5);
  const day=isToday?'Today':diff===1?'Tomorrow':diff>1&&diff<7?d.toLocaleDateString('en-IN',{weekday:'short'}):d.toLocaleDateString('en-IN',{day:'numeric',month:'short'});
  const time=d.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',hour12:true});
  return `${day} · ${time}`;
 }catch{return str}
}
const KIND={bowled:'bowled',caught:'caught',lbw:'lbw',stumped:'stumped',run_out:'run out',hit_wicket:'hit wicket',retired_out:'retired',timed_out:'timed out',obstructing:'obstructing the field',handled_ball:'handled the ball',hit_twice:'hit the ball twice'};
export const ago=at=>{if(!at)return 'just now';const s=Math.max(0,Math.round((Date.now()-at)/1000));return s<5?'just now':s<60?`${s}s ago`:`${Math.round(s/60)}m ago`};

/* Rolling counter: every digit is a 0-9 barrel that slides to its value (slot-machine style). */
const digits=v=>String(Math.max(0,Math.round(+v||0))).split('');
export const roll=(value,key,cls='')=>`<span class="roll ${cls}" data-k="${esc(key)}" data-roll="${esc(value)}" role="text" aria-label="${esc(value)}">${digits(value).map(()=>`<span class="rd" aria-hidden="true"><span class="rs" style="--n:0">${[0,1,2,3,4,5,6,7,8,9].map(d=>`<b>${d}</b>`).join('')}</span></span>`).join('')}</span>`;
export function setRoll(el,value){const d=digits(value),rds=el.querySelectorAll('.rd');
 if(rds.length!==d.length){el.innerHTML=d.map(()=>`<span class="rd" aria-hidden="true"><span class="rs" style="--n:0">${[0,1,2,3,4,5,6,7,8,9].map(x=>`<b>${x}</b>`).join('')}</span></span>`).join('');
  requestAnimationFrame(()=>requestAnimationFrame(()=>el.querySelectorAll('.rs').forEach((r,i)=>r.style.setProperty('--n',d[i]))))}
 else rds.forEach((r,i)=>r.firstElementChild.style.setProperty('--n',d[i]));
 el.dataset.roll=value;el.setAttribute('aria-label',value)}
export function initRolls(root=document){const els=[...root.querySelectorAll('.roll')];if(!els.length)return;
 requestAnimationFrame(()=>requestAnimationFrame(()=>els.forEach(el=>{const d=digits(el.dataset.roll);el.querySelectorAll('.rs').forEach((r,i)=>r.style.setProperty('--n',d[i]??0))})))}

const skel=n=>Array.from({length:n},()=>`<div class="vcard skel" aria-hidden="true"><i class="sk w40"></i><i class="sk w80 h"></i><i class="sk w70 h"></i><i class="sk w55"></i></div>`).join('');
/* Luxe Ultimate skeletons — same footprint as the real content, so nothing jumps when data arrives. */
const skA11y=label=>`role="status" aria-live="polite" aria-label="${label}"`;
export const skelLive=()=>`<div class="sk-wrap" ${skA11y('Loading live matches')}><div class="sk-sect sk"></div><div class="lgrid">${Array.from({length:2},()=>`<div class="vcard sk-live" aria-hidden="true"><div class="sk-row"><i class="sk sk-pill"></i><i class="sk w40"></i></div><div class="sk-row sp"><i class="sk sk-logo"></i><i class="sk w40 h"></i><i class="sk sk-score"></i></div><div class="sk-row sp"><i class="sk sk-logo"></i><i class="sk w55 h"></i><i class="sk sk-score"></i></div><i class="sk sk-bar"></i></div>`).join('')}</div><div class="sk-sect sk"></div><div class="vcard sk-sched" aria-hidden="true"><i class="sk w40"></i><div class="sk-row sp"><i class="sk sk-logo lg"></i><i class="sk sk-pill w40"></i><i class="sk sk-logo lg"></i></div><i class="sk w55"></i></div></div>`;
export const skelBoard=()=>`<div class="sk-wrap" ${skA11y('Loading leaderboards')}><div class="sk-podium" aria-hidden="true"><i class="sk"></i><i class="sk tall"></i><i class="sk"></i></div>${Array.from({length:7},(_,i)=>`<div class="sk-lrow" aria-hidden="true"><i class="sk sk-rank"></i><i class="sk sk-avatar"></i><i class="sk w40"></i><i class="sk sk-bar" style="--w:${92-i*10}%"></i></div>`).join('')}</div>`;
export const skelSquad=(n=6)=>`<div class="sk-wrap" ${skA11y('Loading squads')}><div class="pdir-grid">${Array.from({length:n},()=>`<div class="pcd sk-pcd" aria-hidden="true"><div class="sk-row"><i class="sk sk-avatar lg"></i><div class="sk-col"><i class="sk w70"></i><i class="sk w40"></i></div></div><i class="sk sk-pill w40"></i><i class="sk sk-bar"></i></div>`).join('')}</div></div>`;
const vhead=(eyebrow,title,sub='')=>`<div class="vhead"><div><span class="eyebrow">${esc(eyebrow)}</span><h1>${esc(title)}</h1>${sub?`<p class="muted">${esc(sub)}</p>`:''}</div><span class="sync-pill" id="vsync" data-state="${loading()?'syncing':S.pub.err?'error':'live'}"><i></i><em>${S.pub.err?'Offline':cloudReady()?'Live':'Preview'}</em> · <span id="vago">${ago(S.pub.at)}</span></span></div>`;
const banner=()=>S.pub.err?`<div class="banner warn">${icon('info')}<div><b>Could not reach the scoreboard</b><small>${esc(S.pub.err)}</small></div></div>`
 :!cloudReady()?`<div class="banner"><span class="ic">${icon('globe')}</span><div><b>Preview mode</b><small>Showing matches saved on this device only. Live sharing for everyone starts once the league goes online.</small></div></div>`:'';

const chaseText=(s,i)=>{if(!i.target)return '';const need=i.target-i.runs,left=(i.ovs||s.overs)*bpOf(s)-i.balls;
 return need>0?`Need <b>${need}</b> from <b>${Math.max(0,left)}</b> balls`:'Target reached'};
const inningsOf=(s,team)=>s.innings.find(i=>i.batting===team);
/* Progress of the innings in play: chase → runs vs target (+ required rate); first innings → overs bowled. */
function progOf(s,i){
 if(!i)return null;const bp=bpOf(s),total=(i.ovs||s.overs)*bp,left=Math.max(0,total-i.balls);
 if(i.target){const need=Math.max(0,i.target-i.runs),rrr=left?need*bp/left:0,pct=Math.min(100,Math.round(i.runs/i.target*100));
  return {kind:'chase',pct,l:`Target ${i.target}`,r:need>0?`RRR ${rrr.toFixed(2)}`:'Target reached'}}
 return {kind:'bat',pct:Math.min(100,Math.round(i.balls/Math.max(1,total)*100)),l:`${oversOf(i.balls,bp)} / ${s.overs} ov`,r:`CRR ${i.runRate.toFixed(2)}`};
}
const progHtml=(id,s,i)=>{const g=progOf(s,i);if(!g)return '';
 return `<div class="lc-prog ${g.kind}" data-k="${esc(id)}:prog" data-sig="${g.kind}${g.pct}${esc(g.r)}"><div class="lp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${g.pct}"><i style="--w:${g.pct}%"></i></div><div class="lp-t"><span>${esc(g.l)}</span><span>${esc(g.r)}</span></div></div>`};
const curInn=s=>[...s.innings].reverse().find(i=>i.live)||s.innings.at(-1);
/* Hidden delivery marker: lets lux-pro.js announce exactly ONE new ball (4 / 6 / wicket) instead of guessing from a 5-second score delta. */
const nbHtml=(id,i)=>{if(!i||!i.nb)return '';const e=i.recent?.at(-1),ev=!e?'':e.wicket?'wicket':e.bat===6&&!e.ot?'six':e.bat===4&&!e.ot?'four':'run';
 return `<i class="px-nb" hidden data-k="${esc(id)}:nb" data-sig="${i.nb}"><b data-nb="${i.nb}" data-ev="${ev}"></b></i>`};
/* Chase meter (second innings only) — rule-of-thumb estimate, see lux-math.js. data-k + data-sig let patch() update it in place. */
const meterHtml=(id,s,i)=>{if(!i||!i.target||!s.mw||!isLive(s))return '';
 const m=chaseMeter({target:i.target,runs:i.runs,balls:i.balls,total:s.overs*bpOf(s),wickets:i.wickets,maxWickets:s.mw,bp:bpOf(s)});if(!m)return '';
 return `<div class="lc-meter ${m.tone}" data-k="${esc(id)}:meter" data-sig="${m.pct}${m.tone}"><div class="mt-h"><span>${esc(i.batting)} chase meter</span><b>${m.pct}%</b></div><div class="mt-bar" role="img" aria-label="Chase meter ${m.pct} percent"><i style="--w:${m.pct}%"></i></div><small>${esc(m.label)}</small></div>`};

function teamRow(s,id,team,idx){
 const i=inningsOf(s,team),n=s.innings.indexOf(i),cur=i&&i.live&&isLive(s);
 return `<div class="lc-team${cur?' cur':''}${s.winner===team?' win':''}">${matchTeamAvatar(s,team,'sm')}<b>${esc(team)}</b>
  <span class="lc-score">${i&&i.balls>0?`${roll(i.runs,`${id}:${n}:r`)}<span class="sl">/</span>${roll(i.wickets,`${id}:${n}:w`)}<small>(${esc(i.overs)})</small>`:`<small>${i?'Yet to bat':'Yet to bat'}</small>`}</span></div>`;
}

/* ---------- UPCOMING — reads directly from S.db, works in both cloud and local modes ----------
   Sources:
   A) S.db.fixtures with status='scheduled'|'postponed' (tournament fixtures without a match yet)
   B) S.db.matches where no ball has been bowled yet (quick matches + fixture-started matches not yet begun)
   Both are device-local so they always appear regardless of Supabase connection.
-------------------------------------------------------------------------- */

// Helper: has a match had any ball bowled?
const matchStarted=m=>m.innings.some(inn=>inn.events.some(e=>e.type==='ball'));

// Helper: look up a team name from the db by id
const teamName=id=>S.db.teams.find(t=>t.id===id)?.name||'TBD';
// Helper: look up a team logo from the db by id (for local/preview mode only)
const teamLogo=id=>S.db.teams.find(t=>t.id===id)?.logo||'';

function upcomingItems(){
 // In cloud mode: read from S.pub.schedule (fetched from Supabase, visible on ALL devices).
 // In local/preview mode: read from S.db directly (scorer's own device only).
 if(cloudReady()){
  const items=S.pub.schedule?.items;
  if(Array.isArray(items))return items.slice(0,8);
  // Schedule not yet fetched (first load) — fall through to S.db as a temporary fill
  // so the scorer's own device still shows something immediately.
 }

 // Local fallback — works on the scorer's device and when Supabase is not configured
 // A — fixture-based: scheduled/postponed fixtures that don't have a live match yet
 const fixtureItems=S.db.fixtures
  .filter(f=>(f.status==='scheduled'||f.status==='postponed')&&!f.matchId)
  .map(f=>({
   kind:'fixture',
   id:f.id,
   matchId:null,
   home:teamName(f.home),homeLogo:teamLogo(f.home),
   away:teamName(f.away),awayLogo:teamLogo(f.away),
   tournament:S.db.tournaments.find(t=>t.id===f.tournamentId)?.name||'',
   venue:f.venue||'',
   startsAt:f.startsAt||'',
   postponed:f.status==='postponed'
  }));

 // B — match-based: any match object where no ball has been bowled yet, or that was postponed
 const fixtureMatchIds=new Set(S.db.fixtures.map(f=>f.matchId).filter(Boolean));
 const matchItems=S.db.matches
  .filter(m=>!matchStarted(m)||m.status==='postponed')
  .map(m=>{
   const tour=S.db.tournaments.find(t=>t.id===m.tournamentId);
   return{
    kind:'match',
    id:m.id,
    matchId:m.id,
    home:teamName(m.teamA),homeLogo:teamLogo(m.teamA),
    away:teamName(m.teamB),awayLogo:teamLogo(m.teamB),
    tournament:tour?.name||'',
    venue:m.venue||'',
    startsAt:m.scheduledAt||'',
    overs:m.overs,
    fromFixture:fixtureMatchIds.has(m.id),
    postponed:m.status==='postponed',
    postponedReason:m.postponedReason||''
   };
  });

 const all=[...fixtureItems,...matchItems].sort((a,b)=>{
  if(!a.startsAt&&!b.startsAt)return 0;
  if(!a.startsAt)return 1;
  if(!b.startsAt)return -1;
  return new Date(a.startsAt)-new Date(b.startsAt);
 });
 return all.slice(0,8);
}

// Returns { label, urgent, seconds } — drives the live countdown display
function countdownData(startsAt){
 if(!startsAt)return{label:'Starting soon',urgent:false,seconds:null};
 try{
  const diff=Math.round((new Date(startsAt)-Date.now())/1000);
  if(diff<=0)return{label:'Starting now',urgent:true,seconds:0};
  if(diff<60)return{label:`${diff}s`,urgent:true,seconds:diff};
  if(diff<3600){const m=Math.floor(diff/60),s=diff%60;return{label:`${m}m ${s.toString().padStart(2,'0')}s`,urgent:diff<600,seconds:diff}}
  if(diff<86400){const h=Math.floor(diff/3600),m=Math.floor((diff%3600)/60);return{label:`${h}h ${m.toString().padStart(2,'0')}m`,urgent:false,seconds:diff}}
  const d=Math.floor(diff/86400);return{label:`${d} day${d>1?'s':''}`,urgent:false,seconds:diff}
 }catch{return{label:'Starting soon',urgent:false,seconds:null}}
}

// Premier upcoming card — YouTube premiere style with live countdown
function upcomingCard(item,k,isHero=false){
 const chipCls=item.postponed?' warn':'';
 const chipLabel=item.postponed?'POSTPONED':'UPCOMING';
 const meta=[item.tournament,item.venue,item.overs?`${item.overs} ov`:''].filter(Boolean).join(' · ');
 const cd=countdownData(item.startsAt);
 const cdId=`cd-${k}`;
 const cdHtml=item.postponed
  ?`<div class="vup-meta">${icon('clock','vup-ic')}<span>Postponed${item.postponedReason?` · ${esc(item.postponedReason)}`:''}</span></div>`
  :`<div class="vup-cd${cd.urgent?' vup-cd-urgent':''}" id="${cdId}" data-at="${esc(item.startsAt||'')}" data-cd>
     <span class="vup-cd-label">Starts in</span>
     <span class="vup-cd-time">${esc(cd.label)}</span>
   </div>`;
 // Make card a link when a match record exists (local mode has matchId; cloud items don't)
 const href=item.matchId?`#/v/match/${esc(item.matchId)}`:'';
 const tag=href?'a':'div';
 const tagAttrs=href?` href="${href}" data-vt="${esc(item.matchId)}"`:'';
 return `<${tag} class="vcard vup-card${isHero?' vup-hero':''}"${tagAttrs} style="--i:${k}">
  <div class="lc-top">
   <span class="chip${chipCls}">${chipLabel}</span>
   <small>${esc(meta||'Friendly')}</small>
  </div>
  <div class="vup-vs">
   <div class="vup-team">${teamAvatar(item.home,isHero?'lg':'sm',item.homeLogo||'')}<b>${esc(item.home)}</b></div>
   <div class="vup-sep-wrap"><em class="vup-vs-badge">VS</em>${isHero?`<small class="vup-sep-meta">${esc(item.overs?item.overs+' overs':'Match')}</small>`:''}</div>
   <div class="vup-team vup-away">${teamAvatar(item.away,isHero?'lg':'sm',item.awayLogo||'')}<b>${esc(item.away)}</b></div>
  </div>
  ${cdHtml}
 </${tag}>`;
}

// Tick all live countdowns on the page — called every second
export function tickCountdowns(){
 document.querySelectorAll('[data-cd]').forEach(el=>{
  const at=el.dataset.at;
  const cd=countdownData(at);
  const timeEl=el.querySelector('.vup-cd-time');
  if(timeEl)timeEl.textContent=cd.label;
  el.classList.toggle('vup-cd-urgent',cd.urgent);
 });
}


function liveCard({id,snap:s}){
 const i=curInn(s),sig=`${i?.runs}/${i?.wickets}/${i?.balls}`;
 const over=(i?.thisOver||i?.recent||[]).slice(-12);
 
 // Smart footer message (matches tab style)
 let footerMsg='';
 if(i?.target){
  const need=Math.max(0,i.target-i.runs);
  const left=Math.max(0,(s.overs*bpOf(s))-i.balls);
  footerMsg=need>0?`${i.batting} need ${need} from ${left} balls`:'Target reached';
 }else if(i){
  footerMsg=`${i.batting} batting · CRR ${i.runRate.toFixed(2)}`;
 }else{
  footerMsg='Match starting soon';
 }
 
 // Team rows with current batting indicator (matches tab style)
 const teamRows=[s.teamA,s.teamB].map(team=>{
  const inn=s.innings.find(x=>x.batting===team);
  const isCurrent=i?.batting===team;
  
  return `<div class="mc-row${isCurrent?' cur':''}">
   <span class="mc-team">${matchTeamAvatar(s,team,'sm')}<b>${esc(team)}</b></span>
   <span class="mc-sc">${inn&&inn.balls>0?`<b>${inn.runs}/${inn.wickets}</b> <small>(${inn.overs})</small>`:`<small>Yet to bat</small>`}</span>
  </div>`;
 }).join('');
 
 return `<a class="lcard vcard mc" href="#/v/match/${esc(id)}" data-vt="${esc(id)}" data-live="${esc(id)}">
  <div class="mc-top"><span class="chip live">LIVE</span><small>${esc(s.tournament||'Friendly')} · ${s.overs} ov${s.venue?` · ${esc(s.venue)}`:''}</small></div>
  ${teamRows}
  ${progHtml(id,s,i)}${meterHtml(id,s,i)}${nbHtml(id,i)}
  <div class="lc-over" data-k="${esc(id)}:over" data-sig="${esc(over.map(e=>JSON.stringify(e)).join(''))}"><span class="to-l">This over</span><div class="balls">${over.map(ballHtml).join('')||'<small class="muted">Waiting for first ball</small>'}</div></div>
  ${i&&(i.striker||i.bowler)?`<p class="lc-crease" data-k="${esc(id)}:crease" data-sig="${esc(i.striker+i.nonStriker+i.bowler)}">${i.striker?`<span>${esc(i.striker)} <em>*</em></span>`:''}${i.nonStriker?`<span>${esc(i.nonStriker)}</span>`:''}${i.bowler?`<span class="bw">${icon('ball')}${esc(i.bowler)}</span>`:''}</p>`:''}
  <div class="mc-foot"><span class="res">${esc(footerMsg)}</span><a class="btn sm" href="#/v/match/${esc(id)}" title="Match centre">${icon('next','chev')}</a></div></a>`;
}
function miniResult({id,snap:s}){
 const sc=t=>{const i=inningsOf(s,t);return i?`${i.runs}/${i.wickets}`:'–'};
 return `<a class="vrow vcard" href="#/v/match/${esc(id)}" data-vt="${esc(id)}"><span class="vr-t">${matchTeamAvatar(s,s.teamA,'sm')}<b>${esc(s.teamA)}</b><em>${sc(s.teamA)}</em></span><span class="vr-t">${matchTeamAvatar(s,s.teamB,'sm')}<b>${esc(s.teamB)}</b><em>${sc(s.teamB)}</em></span><small>${esc(s.result||'Result pending')}</small></a>`;
}

// Clean result card for completed matches - matches tab style
function resultCard({id,snap:s}){
 const meta=[s.tournament||'Friendly',s.venue,`${s.overs} ov`].filter(Boolean).join(' · ');
 
 // Team rows with winner highlighting (matches tab style)
 const teamRows=[s.teamA,s.teamB].map(team=>{
  const inn=inningsOf(s,team);
  const isWinner=s.winner===team;
  
  return `<div class="mc-row${isWinner?' win':''}">
   <span class="mc-team">
    ${matchTeamAvatar(s,team,'sm')}
    <b>${esc(team)}</b>
    ${isWinner?`<em class="win-badge" title="Winner">${icon('award')}</em>`:''}
   </span>
   <span class="mc-sc">
    ${inn?`<b>${inn.runs}/${inn.wickets}</b> <small>(${inn.overs})</small>`:`<small>–</small>`}
   </span>
  </div>`;
 }).join('');
 
 return `<a class="vcard mc" href="#/v/match/${esc(id)}" data-vt="${esc(id)}">
  <div class="mc-top"><span class="chip done">RESULT</span><small>${esc(meta)}</small></div>
  ${teamRows}
  <div class="mc-foot">
   <span class="res">${esc(s.result||'Match completed')}</span>
   <a class="btn sm" href="#/v/match/${esc(id)}" title="Full scorecard">${icon('next','chev')}</a>
  </div>
 </a>`;
}

// Simplified upcoming card - matches tab style with better date formatting
function upcomingCardSimple(item){
 const chipCls=item.postponed?' warn':'';
 const chipLabel=item.postponed?'POSTPONED':'UPCOMING';
 const meta=[item.tournament||'Friendly',item.venue,item.overs?`${item.overs} ov`:''].filter(Boolean).join(' · ');
 
 // Better date formatting (matches tab style)
 const dateStr=formatUpcomingDate(item.startsAt);
 
 // Team rows (matches tab style)
 const teamRows=[
  {team:item.home,logo:item.homeLogo},
  {team:item.away,logo:item.awayLogo}
 ].map(({team,logo})=>`
  <div class="mc-row">
   <span class="mc-team">${teamAvatar(team,'sm',logo||'')}<b>${esc(team)}</b></span>
   <span class="mc-sc"><small>—</small></span>
  </div>
 `).join('');
 
 return `<div class="vcard mc mc-upcoming">
  <div class="mc-top"><span class="chip${chipCls}">${chipLabel}</span><small>${esc(meta)}</small></div>
  ${teamRows}
  <div class="mc-sched">${icon('clock','mc-sched-ic')}<span>${esc(item.postponed?(item.postponedReason||'Postponed'):dateStr)}</span></div>
 </div>`;
}
export function live(){
 const all=snaps(),lv=all.filter(x=>isLive(x.snap));
 const tab=S.pub.viewerTab||'live';
 
 // Tab content
 let content='';
 if(tab==='live'){
  if(loading()){
   content=skelLive();
  }else if(lv.length){
   content=`<div class="lgrid stg">${lv.map((x,k)=>liveCard(x).replace('<a class="lcard',`<a style="--i:${k}" class="lcard`)).join('')}</div>`;
  }else{
   content=`<div class="vcard idle"><div class="idle-ball"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#tball"/></svg></div><h3>No match is live right now</h3><p class="muted">Scores appear here the moment a scorer goes live.</p></div>`;
  }
 }
 else if(tab==='recent'){
  const done=all.filter(x=>isDone(x.snap));
  if(loading()){
   content=`<div class="lgrid">${skel(6)}</div>`;
  }else if(done.length){
   content=`<div class="lgrid stg">${done.map((x,k)=>resultCard(x)).join('')}</div>`;
  }else{
   content=`<div class="vcard idle"><div class="idle-ball"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#tball"/></svg></div><h3>No matches completed yet</h3><p class="muted">Finished matches will be collected here.</p></div>`;
  }
 }
 else if(tab==='upcoming'){
  const upcoming=upcomingItems();
  if(upcoming.length){
   content=`<div class="lgrid stg">${upcoming.map((x,k)=>upcomingCardSimple(x)).join('')}</div>`;
  }else{
   content=`<div class="vcard idle"><div class="idle-ball"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#tball"/></svg></div><h3>No upcoming matches scheduled</h3><p class="muted">Scheduled fixtures will appear here.</p></div>`;
  }
 }
 
 return vhead('Live scores','PHCCL Live',`Follow every ball · ${cloudReady()?'Live updates':'Offline preview'}`)
  +banner()
  +tabs([['live','Live'],['recent','Recent'],['upcoming','Upcoming']],tab,'vtab')
  +`<div class="mt">${content}</div>`;
}

/* ---------- RECENT gallery ---------- */
// Legacy route redirect - now handled by live() with tabs
export function recent(){
 S.pub.viewerTab='recent';
 return live();
}

/* ---------- UPCOMING fixtures ---------- */
// New upcoming route - handled by live() with tabs
export function upcoming(){
 S.pub.viewerTab='upcoming';
 return live();
}

/* ---------- Legacy functions (can be removed after testing) ---------- */
function topLine(s){let b=null,w=null;for(const i of s.innings){for(const x of i.batters)if(!b||x.runs>b.runs)b={...x,team:i.batting};for(const x of i.bowlers)if(!w||x.wickets>w.wickets||(x.wickets===w.wickets&&x.runs<w.runs))w={...x,team:i.bowling}}return{b,w}}
function ccard({id,snap:s},k){
 const {b,w}=topLine(s);
 return `<a class="ccard vcard" href="#/v/match/${esc(id)}" data-vt="${esc(id)}" style="--i:${k}">
  <div class="lc-top"><span class="chip ${isDone(s)?'done':'live'}">${isDone(s)?'RESULT':'LIVE'}</span><small>${esc(s.tournament||'Friendly')} · ${s.overs} ov</small></div>
  ${[s.teamA,s.teamB].map(t=>{const i=inningsOf(s,t);return `<div class="cc-row${s.winner===t?' win':''}">${matchTeamAvatar(s,t,'sm')}<b>${esc(t)}</b>${s.winner===t?`<em class="cc-win" title="Winner">${icon('award')}</em>`:''}<span>${i?`<strong>${i.runs}/${i.wickets}</strong><small>(${esc(i.overs)})</small>`:'<small>–</small>'}</span></div>`}).join('')}
  <p class="cc-res">${esc(s.result||(s.tie?'Match tied':'Result pending'))}</p>
  <div class="cc-top">${b&&b.runs>0?`<span><em>${icon('award')}</em>${esc(b.name)} <b>${b.runs}</b><small>(${b.balls})</small></span>`:''}${w&&w.wickets>0?`<span><em>${icon('ball')}</em>${esc(w.name)} <b>${w.wickets}/${w.runs}</b></span>`:''}</div></a>`;
}
export function recent(){
 const all=snaps().filter(x=>started(x.snap)),done=all.filter(x=>isDone(x.snap));
 const list=done.length?done:all;
 if(loading())return vhead('Recent matches','Match gallery')+`<div class="car">${skel(3)}</div>`;
 const ag=aggregate(all),hiRun=all.reduce((m,x)=>Math.max(m,...x.snap.innings.map(i=>i.runs)),0);
 const rib=list.length?`<div class="vribbon stg" role="list"><div class="vr-k" role="listitem"><i></i><b>${ag.totals.matches}</b><small>Matches</small></div><div class="vr-k" role="listitem"><i></i><b>${ag.totals.runs}</b><small>Runs</small></div><div class="vr-k" role="listitem"><i></i><b>${hiRun}</b><small>Top score</small></div></div>`:'';
 return vhead('Recent matches','Match gallery','Swipe through the latest results · tap a card to open it')+banner()+rib
  +(list.length?`<div class="car" id="car" tabindex="0" aria-label="Recent matches">${list.map(ccard).join('')}</div><div class="car-dots" id="cdots">${list.map(()=>'<i></i>').join('')}</div>
   <div class="vsect"><h2>All results</h2></div><div class="vlist stg">${list.map(miniResult).join('')}</div>`
  :`<div class="vcard idle"><div class="idle-ball"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#tball"/></svg></div><h3>No matches yet</h3><p class="muted">Finished matches will be collected here.</p></div>`);
}
/* Carousel physics: cards scale/tilt with distance from the centre while scrolling; dots follow. */
export function mountCarousel(){
 const car=document.getElementById('car');if(!car)return;const cards=[...car.children],dots=[...document.querySelectorAll('#cdots i')];let raf=0;
 const calc=()=>{raf=0;const mid=car.scrollLeft+car.clientWidth/2;let best=0,bd=1e9;
  cards.forEach((c,i)=>{const cx=c.offsetLeft+c.offsetWidth/2,d=(cx-mid)/car.clientWidth,a=Math.min(1,Math.abs(d));c.style.setProperty('--p',(1-a).toFixed(3));c.style.setProperty('--d',d.toFixed(3));if(Math.abs(cx-mid)<bd){bd=Math.abs(cx-mid);best=i}});
  dots.forEach((d,i)=>d.classList.toggle('on',i===best))};
 car.addEventListener('scroll',()=>{if(!raf)raf=requestAnimationFrame(calc)},{passive:true});calc();
 car.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();car.scrollBy({left:(e.key==='ArrowRight'?1:-1)*car.clientWidth*.8,behavior:'smooth'})}});
}

/* ---------- MATCH detail (full screen) ---------- */
export function match(id){
 const row=snaps().find(x=>x.id===id);
 if(loading())return `<a class="crumb" href="#/v/recent">${icon('back')}Back</a><div class="vcard vmh vt-hero">${skel(1)}</div>`;
 if(!row)return `<a class="crumb" href="#/v/recent">${icon('back')}Back</a><div class="vcard idle"><h3>Match not found</h3><p class="muted">It may not be published yet or was removed.</p><a class="btn" href="#/v/live">Live scores</a></div>`;
 const s=row.snap,sel=Math.min(S.pub.inn??s.innings.length-1,s.innings.length-1),inn=s.innings[sel]||s.innings[0],bp=bpOf(s);
 const {b,w}=topLine(s),liveNow=isLive(s);
 const hero=`<div class="vcard vmh vt-hero" data-live="${esc(id)}"><div class="lc-top"><span class="chip ${isDone(s)?'done':liveNow?'live':''}">${isDone(s)?'RESULT':liveNow?'LIVE':'UPCOMING'}</span><small>${esc(s.tournament||'Friendly')} · ${s.overs} ov${s.venue?` · ${esc(s.venue)}`:''}</small></div>
  <div class="vm-row">${[s.teamA,s.teamB].map(t=>{const i=inningsOf(s,t),n=s.innings.indexOf(i);return `<div class="vm-t${s.winner===t?' win':''}">${matchTeamAvatar(s,t,'lg')}<b>${esc(t)}</b>${i&&i.balls>0?`<span class="vm-sc">${roll(i.runs,`${id}:${n}:r`)}<span class="sl">/</span>${roll(i.wickets,`${id}:${n}:w`)}</span><small>${esc(i.overs)} ov</small>`:'<small>Yet to bat</small>'}</div>`}).join('<span class="vs">VS</span>')}</div>
  ${liveNow&&inn?progHtml(id,s,inn)+meterHtml(id,s,inn)+nbHtml(id,inn):''}
  <p class="vm-res" data-k="${esc(id)}:res" data-sig="${esc(s.result+(inn&&chaseText(s,inn)))}">${esc(s.result||'')||(liveNow&&inn?(chaseText(s,inn)||`CRR ${inn.runRate.toFixed(2)}`):'')}</p></div>`;
 const tabs=s.innings.length>1?`<div class="vseg" role="tablist">${s.innings.map((i,k)=>`<button role="tab" aria-selected="${k===sel}" class="${k===sel?'on':''}" data-act="vinn" data-v="${k}">${esc(i.batting)}</button>`).join('')}</div>`:'';
 const perf=(b&&b.runs>0)||(w&&w.wickets>0)?`<div class="vperf">${b&&b.runs>0?`<div class="vcard"><span class="eyebrow">Top batter</span><div class="pf">${avatar(b.name,'lg')}<div><b>${esc(b.name)}</b><small>${esc(b.team)}</small></div><strong>${b.runs}<em>(${b.balls})</em></strong></div></div>`:''}${w&&w.wickets>0?`<div class="vcard"><span class="eyebrow">Top bowler</span><div class="pf">${avatar(w.name,'lg')}<div><b>${esc(w.name)}</b><small>${esc(w.team)}</small></div><strong>${w.wickets}/${w.runs}</strong></div></div>`:''}</div>`:'';
 const row2=(c)=>`<tr>${c.map((x,k)=>`<td${k?' class="n"':''}>${x}</td>`).join('')}</tr>`;
 const batT=inn?`<div class="vcard flushc"><div class="vt-h"><h3>${esc(inn.batting)} batting</h3><small>${inn.runs}/${inn.wickets} · ${esc(inn.overs)} ov · RR ${inn.runRate.toFixed(2)}</small></div><div class="tscroll"><table class="tbl"><thead><tr><th>Batter</th><th class="n">R</th><th class="n">B</th><th class="n">4s</th><th class="n">6s</th><th class="n">SR</th></tr></thead><tbody>${inn.batters.map(x=>row2([`<b>${esc(x.name)}</b><small class="how">${x.out?esc(KIND[x.out]||x.out):inn.live?'batting':'not out'}</small>`,`<b>${x.runs}</b>`,x.balls,x.fours,x.sixes,x.balls?(x.runs*100/x.balls).toFixed(0):'–'])).join('')}</tbody></table></div>
  <p class="vx">Extras <b>${inn.extras.wide+inn.extras.noBall+inn.extras.bye+inn.extras.legBye}</b> <small>(w ${inn.extras.wide}, nb ${inn.extras.noBall}, b ${inn.extras.bye}, lb ${inn.extras.legBye})</small></p></div>
  <div class="vcard flushc"><div class="vt-h"><h3>${esc(inn.bowling)} bowling</h3></div><div class="tscroll"><table class="tbl"><thead><tr><th>Bowler</th><th class="n">O</th><th class="n">R</th><th class="n">W</th><th class="n">Eco</th></tr></thead><tbody>${inn.bowlers.map(x=>row2([`<b>${esc(x.name)}</b>`,oversOf(x.balls,bp),x.runs,`<b>${x.wickets}</b>`,x.balls?(x.runs*bp/x.balls).toFixed(1):'–'])).join('')}</tbody></table></div></div>`:'';
 const comm=inn&&inn.commentary.length?`<div class="vcard" ><div class="vt-h"><h3>Commentary</h3></div><div data-k="${esc(id)}:comm" data-sig="${esc(inn.commentary.length+inn.commentary.at(-1).text)}">${inn.commentary.slice().reverse().slice(0,12).map(c=>`<div class="vcm"><span>${esc(c.ball)}</span><p>${esc(c.text)}</p></div>`).join('')}</div></div>`:'';
 const wpr=liveNow?winProbability(s):null,wpBar=wpr?`<div class="vcard wpb" data-k="${esc(id)}:wp" data-sig="${wpr.batPct}"><div class="wpb-l"><span>${esc(wpr.batting)} <b>${wpr.batPct}%</b></span><span><b>${wpr.bowlPct}%</b> ${esc(wpr.bowling)}</span></div><div class="wpb-bar" role="img" aria-label="Win probability estimate: ${esc(wpr.batting)} ${wpr.batPct} percent"><i style="width:${wpr.batPct}%"></i></div><small class="muted">Estimate from runs needed, balls and wickets left</small></div>`:'';
 const strip=liveNow&&inn?`<div class="vcard lc-over big" data-k="${esc(id)}:over" data-sig="${esc((inn.thisOver||inn.recent).map(e=>JSON.stringify(e)).join(''))}"><span class="to-l">This over</span><div class="balls">${(inn.thisOver||inn.recent.slice(-6)).map(ballHtml).join('')}</div></div>`:'';
 return `<a class="crumb" href="#/v/recent">${icon('back')}Back</a><h1 class="sr">${esc(s.teamA)} vs ${esc(s.teamB)}${s.result?` — ${esc(s.result)}`:''}</h1>${hero}${strip}${wpBar}${perf}${tabs}<div class="vgrid stg">${batT}</div>${comm}`;
}

/* ---------- STATISTICS hub ---------- */
const bars=(rows,get,fmt,unit,off=0,top=0)=>{const max=Math.max(1,top,...rows.map(get));
 return `<div class="vbars">${rows.map((r,k)=>`<div class="vb" style="--i:${k};--w:${(get(r)/max*100).toFixed(1)}%"><span class="vb-n"><em>${k+1+off}</em>${avatar(r.name,'sm')}<b>${esc(r.name)}</b><small>${esc(r.team||'')}</small></span><span class="vb-v">${fmt(r)}<small>${unit}</small></span><span class="vb-bar"><i></i></span></div>`).join('')||'<p class="muted pad">Not enough data yet.</p>'}</div>`};
/* Top-3 podium (2nd · 1st · 3rd) — the bars list below continues from 4th. */
const podium=(rows,get,unit)=>{const top=rows.slice(0,3);if(!top.length)return '';const order=top.length===3?[1,0,2]:top.map((_,k)=>k);
 return `<div class="vpod n${top.length}">${order.map(k=>{const r=top[k],pl=k+1;return `<div class="vpd p${pl}" style="--i:${k}"><span class="vpd-crown">${pl===1?icon('award'):pl}</span><div class="vpd-av">${avatar(r.name,pl===1?'xl':'lg')}</div><b>${esc(r.name)}</b><small>${esc(r.team||'')}</small><strong>${get(r)}<em>${unit}</em></strong><i class="vpd-step"><span>${pl}</span></i></div>`}).join('')}</div>`};
export function stats(){
 if(loading())return vhead('Tournament','Statistics')+skelBoard();
 const a=aggregate(snaps()),t=a.totals,tab=S.pub.tab||'bat';
 const tiles=[['Matches',t.matches,'cal'],['Runs',t.runs,'bat'],['Wickets',t.wickets,'ball'],['Sixes',t.sixes,'zap']].map(([l,v,ic],k)=>`<div class="vtile vcard" style="--i:${k}"><em class="vt-ic">${icon(ic)}</em><span>${l}</span><strong>${roll(v,'t:'+l)}</strong></div>`).join('');
 const T=[['bat','Top scorers'],['bowl','Wickets'],['six','Sixes'],['team','Teams']];
 const lead=(rows,get,unit)=>podium(rows,get,unit)+(rows.length>3?bars(rows.slice(3),get,r=>`<b>${get(r)}</b>`,unit,3,get(rows[0])):'');
 const content=tab==='bat'?lead(a.batters,r=>r.runs,'runs')
  :tab==='bowl'?lead(a.bowlers,r=>r.wickets,'wkts')
  :tab==='six'?lead(a.sixers,r=>r.sixes,'sixes')
  :bars(a.teams.map(x=>({...x,team:`${x.won}W ${x.lost}L · RR ${x.rr}`})),r=>r.runs,r=>`<b>${r.runs}</b>`,'runs');
 return vhead('Tournament','Statistics Hub','Built live from every published match')+banner()
  +`<div class="vtiles stg">${tiles}</div><div class="vseg" role="tablist">${T.map(([k,l])=>`<button role="tab" aria-selected="${k===tab}" class="${k===tab?'on':''}" data-act="vtab" data-v="${k}">${l}</button>`).join('')}</div>
  <div class="vcard vstat" key="${tab}">${content}</div>`;
}

export const PAGES={live,recent,upcoming,stats,match};
export const TITLES={live:'Live scores',recent:'Recent matches',upcoming:'Upcoming fixtures',stats:'Statistics',match:'Match'};

/* In-place update used by polling: rolls slide to the new value, changed blocks swap, and cards flash on gains / wickets. */
export function patch(page,arg,prev){
 const root=document.getElementById('view'),tmp=document.createElement('div');tmp.innerHTML=PAGES[page](arg);
 const olds=[...root.querySelectorAll('[data-k]')],news=[...tmp.querySelectorAll('[data-k]')];
 if(!olds.length||olds.length!==news.length||olds.some((o,i)=>o.dataset.k!==news[i].dataset.k))return false;
 news.forEach((n,i)=>{const o=olds[i];
  if(o.dataset.roll!=null){if(o.dataset.roll!==n.dataset.roll)setRoll(o,n.dataset.roll)}
  else if(o.dataset.sig!==n.dataset.sig){o.innerHTML=n.innerHTML;o.dataset.sig=n.dataset.sig;o.classList.remove('upd');void o.offsetWidth;o.classList.add('upd')}});
 for(const x of snaps()){const p=prev?.get(x.id);if(!p)continue;const i=curInn(x.snap);if(!i)continue;
  const kind=i.wickets>p.w?'loss':i.runs>p.r?'gain':'';if(!kind)continue;
  document.querySelectorAll(`[data-live="${CSS.escape(x.id)}"]`).forEach(el=>{el.classList.remove('flash-gain','flash-loss');void el.offsetWidth;el.classList.add('flash-'+kind)})}
 return true;
}
export const marks=()=>new Map(snaps().map(x=>{const i=curInn(x.snap);return [x.id,{r:i?.runs||0,w:i?.wickets||0}]}));
