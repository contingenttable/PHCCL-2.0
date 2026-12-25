/* Viewer arena — the public, read-only experience. It only ever reads published snapshots
   (or, when Supabase is not connected, a preview built from this device). No scoring controls live here. */
import {compareRows} from './compare.js';
import {isPlace} from './side-label.js';
import {seasonsBlock,seasonPage} from './season-view.js';
import {pointsTable} from './public-table.js';
import {watchSlot} from './video-dock.js';
import {whenParts,dayDistance} from './fixture-card.js';
import {careerOf,cardProfile} from './career.js';
import {parseRef,peopleIndex} from './pubid.js';
import {getLang,HOOKS} from './lang.js';
import {topPerformer,dayHighlights} from './highlights.js';
import {awardsOf} from './awards.js';
import {storyOf} from './story.js';
import {captionOf,scoreKey} from './sharecard.js';
import {ledPhoto} from './ledcard.js';
import {ledStatus} from './api/_led.js';
import {ledEvents,putFeed,simRow} from './led-events.js';
import {led as ledSet} from './led-settings.js';
import {whenStr,timeStr,stampStr,matchAt,matchWhenStr,absStr} from './dt.js';
import {vsModel,shareVs} from './vscard.js';
import {cardModel} from './api/_card.js';
import {esc,icon,avatar,hue,friendlyErr,roleIcon} from './util.js';
import {qrSvg} from './qm-ui.js';
import {S} from './state.js';
import {project} from './engine.js';
import {cloudReady,fetchPublicOne,buildScheduleSnapshot} from './cloud.js';
import {buildSnapshot,normalizeRow,ballFace,aggregate,isLive,isDone,started} from './snapshot.js';
import {tabs,tile,tbl,formChips,backBar} from './ui.js';
import {openSheet} from './sheets.js';
import {mountQr,pubUrl} from './qr-share.js';
import {worm,manhattan,donut} from './charts.js';
const notice=(m,k='')=>{const t=document.getElementById('toast');if(!t)return;t.textContent=m;t.className='toast show '+k;setTimeout(()=>t.classList.remove('show'),3600)};

/* ---------- data ---------- */
export function snaps(){
 if(cloudReady())return (S.pub.rows||[]).map(normalizeRow);
 // Exclude postponed matches from the live/results feed — they show in Upcoming instead
 return S.db.matches.filter(m=>m.status!=='postponed').slice().reverse().map(m=>normalizeRow({id:m.id,updated_at:new Date().toISOString(),score_snapshot:buildSnapshot(m,S.db,project)}));
}
const loading=()=>cloudReady()&&S.pub.rows===null&&!S.pub.err;
/* Playing role and captaincy, from the published squads. Returns (player, team) => {role, tag}. Without a team, or for a match played under
   another team name, a name found in one squad only is still sure; a name shared by two squads is left blank rather than guessed. */
const squads=()=>S.pub.schedule?.teams||(cloudReady()?[]:buildScheduleSnapshot(S.db).teams);
/* Who is who: every published squad place with its public code, so two players with one name keep their own page, link and figures. */
const roster=()=>squads().flatMap(t=>t.players.map((n,i)=>({name:n,team:t.name,pid:t.codes?.[i]||''})));
const refBook=()=>{const who=peopleIndex(snaps(),roster());return (name,team,pid)=>who.ref(name,who.key(name,team,pid))};
function roleBook(){
 const own=new Map(),any=new Map(),none={role:'',tag:''};
 for(const t of squads())t.players.forEach((n,i)=>{
  const x={role:t.roles?.[i]||'',tag:t.tags?.[i]||''};own.set(t.name+'\n'+n,x);any.set(n,any.has(n)?none:x)});
 return (n,team)=>own.get(team+'\n'+n)||any.get(n)||none;
}
const roleText=x=>[x.role,x.tag!==x.role?x.tag:''].filter(Boolean);
const roleChips=x=>(x.role?`<span class="chip chip-xs role">${icon(roleIcon(x.role),'chip-sm-ic')}${esc(x.role)}</span>`:'')+(x.tag&&x.tag!==x.role?`<span class="chip chip-xs gold">${esc(x.tag)}</span>`:'');
const roleLine=x=>x.role||x.tag?`<small class="rl">${x.role?`${icon(roleIcon(x.role),'chip-sm-ic')}<span>${esc(x.role)}</span>`:''}${x.tag&&x.tag!==x.role?`${x.role?'<i aria-hidden="true">·</i>':''}<span>${esc(x.tag)}</span>`:''}</small>`:'';
export const isLiveId=id=>snaps().some(x=>x.id===id&&isLive(x.snap));
export const liveCount=()=>snaps().filter(x=>isLive(x.snap)).length;
import {chaseMeter} from './lux-math.js';
import {winProbability} from './winprob.js';
import {fixtureIcs} from './ics.js';
import * as RM from './reminder.js';
import {headToHead,partnershipRuns,rivalryOf} from './viewstats.js';
export const sigOf=()=>snaps().map(x=>x.id+x.updatedAt).join('|')+'|'+(S.pub.schedule?.updatedAt||'');

/* ---------- small pieces ---------- */
export const ballHtml=e=>{const f=ballFace(e);return `<span class="ball ${f.c}"><i>${esc(f.t)}</i></span>`};
const teamAvatar=(name,size='sm',src='')=>avatar(name,`${size} team-mark`,src);
export const teamCrest=n=>teamAvatar(n,'xl');
const matchTeamAvatar=(s,name,size='sm')=>{
 const logo=s.teamA===name?s.teamALogo:s.teamB===name?s.teamBLogo:'';
 return teamAvatar(name,size,logo||S.db.teams.find(t=>t.name===name)?.logo||'');
};
const bpOf=s=>s.bp||6;
const oversOf=(balls,bp=6)=>`${Math.floor(balls/bp)}.${balls%bp}`;
/* Match date / time: same wording and markup as the scorer's cards and hero (a match that has not started shows its scheduled time only). */
const whenOf=s=>{const on=started(s)||isDone(s),at=on?matchAt(s):(s.scheduledAt||'');return at?matchWhenStr(at,{started:on}):''};
const whenHero=s=>{const w=whenOf(s);return w?`<p class="mh-when">${icon('clock')}<span>${esc(w)}</span></p>`:''};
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
const vpill=()=>`<span class="sync-pill" id="vsync" data-state="${loading()?'syncing':S.pub.err?'error':S.pub.paused?'idle':liveCount()?'live':'idle'}"><i></i><em>${S.pub.err?'Offline':S.pub.paused?'Paused':!cloudReady()?'Preview':'Updated'}</em> · <span id="vago">${ago(S.pub.at)}</span></span>`;
const vqr=(k,v,l,corner)=>`<button type="button" class="icon-btn${corner?' bp-qr':''}" data-act="qrshow" data-k="${k}" data-v="${esc(v)}" data-l="${esc(l||v)}" aria-label="QR code">${icon('qr')}</button>`;
const vback=(label,href,h1='')=>backBar(label,href,{h1,right:vpill()});
const vhead=(eyebrow,title,sub='',back='',extra='')=>`<div class="vhead">${back?`<a class="icon-btn" href="${back}" aria-label="Back">${icon('back')}</a>`:''}<div><span class="eyebrow">${esc(eyebrow)}</span><h1>${esc(title)}</h1>${sub?`<p class="muted">${esc(sub)}</p>`:''}</div>${extra}${vpill()}</div>`;
const banner=()=>S.pub.err?(S.pub.rows?.length&&S.pub.okAt?`<div class="banner warn" role="status">${icon('info')}<div><b>Reconnecting…</b><small>Showing the last update from ${esc(timeStr(S.pub.okAt))}. Trying again automatically.</small></div></div>`:`<div class="banner warn">${icon('info')}<div><b>Could not reach the scoreboard</b><small>${esc(friendlyErr(S.pub.err))}</small></div><button type="button" class="btn sm" data-act="retrypub">Retry</button></div>`)
 :S.pub.paused?`<div class="banner warn" role="status">${icon('pause')}<div><b>Live updates are paused</b><small>The match is still being scored. This score is from ${esc(timeStr(S.pub.okAt))}. It moves again when updates are switched back on.</small></div></div>`:''; // preview mode is already shown by the status pill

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
 return `<div class="lc-prog ${g.kind}" data-k="${esc(id)}:prog" data-sig="${g.kind}${g.pct}${esc(g.r)}"><div class="lp-bar" role="progressbar" aria-label="${esc(g.l)}" aria-valuetext="${esc(g.r)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${g.pct}"><i style="--w:${g.pct}%"></i></div><div class="lp-t"><span>${esc(g.l)}</span><span>${esc(g.r)}</span></div></div>`};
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

/* Stable key for schedule rows published before ids were added (so every card still opens). */
const fxKey=it=>'x'+Math.abs([it.home,it.away,it.startsAt].join('|').split('').reduce((h,c)=>(h*31+c.charCodeAt(0))|0,7)).toString(36);
const MAX_UP=200;
function upcomingItems(){
 // In cloud mode: read from S.pub.schedule (fetched from Supabase, visible on ALL devices).
 // In local/preview mode: read from S.db directly (scorer's own device only).
 if(cloudReady()){
  const items=S.pub.schedule?.items;
  if(Array.isArray(items))return items.filter(it=>it&&it.home&&it.away).map(it=>it.id||it.matchId?it:{...it,id:fxKey(it)}).slice(0,MAX_UP);
  // Schedule not yet fetched (first load) — fall through to S.db as a temporary fill
  // so the scorer's own device still shows something immediately.
 }

 return localUpcoming();
}
function localUpcoming(){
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
 return all.slice(0,MAX_UP);
}

/* One scheduled item by id: the published schedule first, then this device's own league (the admin's fixture may not have been published yet). */
function findUpcoming(id){
 if(!id)return null;const hit=x=>x&&(x.id===id||x.matchId===id);
 return upcomingItems().find(hit)||(cloudReady()?localUpcoming().find(hit):null)||null;
}
/* A published match that has no ball yet, shaped like a schedule item. */
const itemOfRow=({id,snap:s})=>({kind:'match',id,matchId:id,home:s.teamA,homeLogo:s.teamALogo||'',away:s.teamB,awayLogo:s.teamBLogo||'',tournament:s.tournament||'',venue:s.venue||'',startsAt:s.scheduledAt||'',overs:s.overs,postponed:false});
/* Finished matches for head-to-head: the published ones plus this device's own completed matches (an admin's results are not always published). */
function h2hRows(){
 const rows=snaps(),seen=new Set(rows.map(r=>r.id)),extra=[];
 if(cloudReady())try{for(const m of S.db.matches){if(seen.has(m.id)||m.status!=='completed')continue;extra.push({...normalizeRow({id:m.id,updated_at:m.updatedAt||new Date().toISOString(),score_snapshot:buildSnapshot(m,S.db,project)}),local:true})}}catch{}
 return rows.concat(extra);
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


/* ---------- compact list cards (Live & Upcoming · Completed) ----------
   One calm layout for all three: status + tournament on top, the two teams, then ONE tidy info block (date · time, venue).
   No big action buttons: the whole card opens the match centre; upcoming cards keep a small bell for reminders. */
const vfxDate=(at,abs=false)=>{const p=whenParts(at);if(!p)return '';const d=dayDistance(p).days,day=!abs&&d===0?'Today':!abs&&d===1?'Tomorrow':`${p.wd}, ${p.d} ${p.m}`;return p.time?`${day} · ${p.time}`:day};
const vfxInfo=(dt,venue,pill='')=>(dt||venue)?`<div class="vfx-info">${dt?`<span class="vfx-dt">${icon('cal')}<b>${esc(dt)}</b>${pill}</span>`:''}${venue?`<span class="vfx-v">${icon('pin')}<span>${esc(venue)}</span></span>`:''}</div>`:'';
const vfxTop=(chip,cls,text,extra='')=>`<div class="vfx-top"><span class="chip ${cls}">${chip}</span><span class="vfx-tour">${esc(text)}</span>${extra}</div>`;

function liveCard({id,snap:s}){
 const i=curInn(s),over=(i?.thisOver||i?.recent||[]).slice(-12);
 let footerMsg='';
 if(i?.target){
  const need=Math.max(0,i.target-i.runs),left=Math.max(0,(s.overs*bpOf(s))-i.balls);
  footerMsg=need>0?`${i.batting} need ${need} from ${left} balls`:'Target reached';
 }else if(i){footerMsg=`${i.batting} batting · CRR ${i.runRate.toFixed(2)}`}
 else footerMsg='Match starting soon';
 const rows=[s.teamA,s.teamB].map(team=>{
  const inn=s.innings.find(x=>x.batting===team),cur=i?.batting===team;
  return `<div class="vfx-row${cur?' cur':''}">${matchTeamAvatar(s,team,'sm')}<b>${esc(team)}</b><span class="vfx-sc">${inn&&inn.balls>0?`<strong>${inn.runs}/${inn.wickets}</strong><small>(${inn.overs})</small>`:`<small>Yet to bat</small>`}</span></div>`;
 }).join('');
 return `<a class="lcard vcard vfx vfx-live" data-state="live" href="#/v/match/${esc(id)}" data-vt="${esc(id)}" data-live="${esc(id)}">
  ${vfxTop('LIVE','live',`${s.tournament||'Friendly'} · ${s.overs} ov`)}
  ${rows}
  ${progHtml(id,s,i)}${nbHtml(id,i)}
  <div class="lc-over vfx-over" data-k="${esc(id)}:over" data-sig="${esc(over.map(e=>JSON.stringify(e)).join(''))}"><span class="to-l">This over</span><div class="balls">${over.map(ballHtml).join('')||'<small class="muted">Waiting for first ball</small>'}</div></div>
  <p class="vfx-res">${esc(footerMsg)}</p>
  ${vfxInfo(vfxDate(matchAt(s)),s.venue)}</a>`;
}
function miniResult({id,snap:s}){
 const sc=t=>{const i=inningsOf(s,t);return i?`${i.runs}/${i.wickets}`:'–'};
 return `<a class="vrow vcard" href="#/v/match/${esc(id)}" data-vt="${esc(id)}"><span class="vr-t">${matchTeamAvatar(s,s.teamA,'sm')}<b>${esc(s.teamA)}</b><em>${sc(s.teamA)}</em></span><span class="vr-t">${matchTeamAvatar(s,s.teamB,'sm')}<b>${esc(s.teamB)}</b><em>${sc(s.teamB)}</em></span><small>${esc(s.result||'Result pending')}</small></a>`;
}
function resultCard({id,snap:s}){
 const rows=[s.teamA,s.teamB].map(team=>{
  const inn=inningsOf(s,team),win=s.winner===team;
  return `<div class="vfx-row${win?' win':''}">${matchTeamAvatar(s,team,'sm')}<b>${esc(team)}</b>${win?`<em class="win-badge" title="Winner">${icon('award')}</em>`:''}<span class="vfx-sc">${inn?`<strong>${inn.runs}/${inn.wickets}</strong><small>(${inn.overs})</small>`:`<small>–</small>`}</span></div>`;
 }).join('');
 return `<a class="vcard vfx vfx-done" data-state="done" href="#/v/match/${esc(id)}" data-vt="${esc(id)}">
  ${vfxTop('RESULT','done',`${s.tournament||'Friendly'} · ${s.overs} ov`)}
  ${rows}
  <p class="vfx-res">${esc(s.result||'Match completed')}</p>
  ${vfxInfo(vfxDate(matchAt(s),true),s.venue)}</a>`;
}

// Upcoming card: status, the two teams, date · time and venue — plus a small bell for reminders (Calendar / WhatsApp buttons removed: too heavy for a list).
/* "Golden Warriors (SUVAS Cell)": the part in brackets is hidden on phones, where a line is short (.vt-x) */
const shortOnPhone=n=>esc(n).replace(/\s*(\([^)]*\))$/,'<i class="vt-x"> $1</i>');
function upcomingCardSimple(item,day=null){
 const pp=!!item.postponed,p=whenParts(item.startsAt),dd=!pp&&p?dayDistance(p):null;
 const okDate=!pp&&item.startsAt&&!isNaN(new Date(item.startsAt));
 const future=okDate&&new Date(item.startsAt).getTime()>Date.now();
 const idv=item.id||item.matchId||'';
 const fxAttr=`data-id="${esc(idv)}" data-h="${esc(item.home)}" data-a="${esc(item.away)}" data-s="${esc(item.startsAt)}" data-v="${esc(item.venue||'')}" data-t="${esc(item.tournament||'')}"`;
 const remOn=future&&RM.has(RM.idOf({id:idv,home:item.home,away:item.away,startsAt:item.startsAt}));
 const bell=future?`<button type="button" class="vfx-bell${remOn?' on':''}" data-act="vremind" ${fxAttr} aria-pressed="${remOn}" aria-label="${remOn?'Remove reminder':'Remind me before the match'}" title="${remOn?'Reminder on':'Remind me'}">${icon('bell')}</button>`:'';
 const pill=dd?`<em class="vfx-pill" data-tone="${dd.tone}">${esc(dd.text)}</em>`:'';
 const dt=pp?`Postponed${item.postponedReason?' · '+item.postponedReason:''}`:(vfxDate(item.startsAt,true)||'Date TBD');
 const team=(name,logo)=>isPlace(name)?`<span class="vfx-t vfx-place"><b>${esc(name)}</b></span>`:`<span class="vfx-t">${teamAvatar(name,'sm',logo||'')}<b>${shortOnPhone(name)}</b></span>`;
 const href=idv?`#/v/fixture/${encodeURIComponent(idv)}`:'';
 const meta=[item.tournament||'Friendly',item.overs?`${item.overs} ov`:''].filter(Boolean).join(' · ');
 /* Under a day heading the card says only what the heading does not: the time first, then the teams. */
 const inDay=day&&!pp;
 // a <button> must not sit inside an <a>, so linked cards use a div + stretched link overlay
 return `<div class="vcard vfx vfx-up${href?' mc-linked':''}" data-state="${pp?'postponed':'upcoming'}" role="group" aria-label="${esc(item.home)} versus ${esc(item.away)}">
  ${inDay?`<div class="vfx-top"><b class="vfx-time">${icon('clock')}<span>${esc(p?.time||'Time TBD')}</span></b><span class="vfx-tour">${esc([day.tour?String(item.tournament||'').split(' · ').slice(1).join(' · '):item.tournament||'Friendly',item.overs?`${item.overs} ov`:''].filter(Boolean).join(' · '))}</span>${bell}</div>`:vfxTop(pp?'POSTPONED':'UPCOMING',pp?'warn':'next',meta,bell)}
  <div class="vfx-teams">${team(item.home,item.homeLogo)}<i>vs</i>${team(item.away,item.awayLogo)}</div>
  ${inDay?(day.venue?'':vfxInfo('',item.venue)):vfxInfo(dt,item.venue,pill)}
  ${href?`<a class="mc-hit" href="${href}" data-vt="${esc(item.matchId)}" aria-label="Open match centre: ${esc(item.home)} versus ${esc(item.away)}"></a>`:''}</div>`;
}
/* Fixtures under one heading per day, in playing order. What every match of the day shares (tournament, ground) is said once, in the heading.
   Matches without a date come after the dated ones, postponed ones last. */
export function dayGroups(items){
 const days=new Map();
 for(const it of items){const p=it.postponed?null:whenParts(it.startsAt),k=it.postponed?'z':p?`${new Date(p.ms).getFullYear()}-${String(new Date(p.ms).getMonth()+1).padStart(2,'0')}-${String(p.d).padStart(2,'0')}`:'y';
  if(!days.has(k))days.set(k,{k,p,items:[]});days.get(k).items.push(it)}
 const same=(l,f)=>{const v=f(l[0]);return v&&l.every(x=>f(x)===v)?v:''};
 return [...days.values()].sort((a,b)=>a.k<b.k?-1:a.k>b.k?1:0).map(d=>({...d,items:d.items.sort((a,b)=>(whenParts(a.startsAt)?.ms||0)-(whenParts(b.startsAt)?.ms||0)),tour:same(d.items,x=>bUp(x)||'Friendly'),venue:same(d.items,x=>x.venue||'')}));
}
const dayList=items=>dayGroups(items).map(d=>{const dd=d.p?dayDistance(d.p):null,n=d.items.length;
 return `<section class="vday"><div class="vday-h"><h2>${esc(d.k==='z'?'Postponed':d.p?`${d.p.wd}, ${d.p.d} ${d.p.m}`:'Date TBD')}</h2>${dd?`<em class="vfx-pill" data-tone="${dd.tone==='danger'?'dim':dd.tone}">${esc(dd.days===0?'Today':dd.text)}</em>`:''}<span class="vday-n">${n} match${n===1?'':'es'}</span>${d.k==='z'?'':`<small>${[d.tour,d.venue].filter(Boolean).map(x=>`<span>${esc(x)}</span>`).join('')}</small>`}</div><div class="lgrid">${d.items.map(x=>upcomingCardSimple(x,d.k==='z'?null:d)).join('')}</div></section>`}).join('');
/* ---------- Follow teams (per-device, localStorage) ---------- */
const FKEY='phccl-follow';
export const followed=()=>{try{const a=JSON.parse(localStorage.getItem(FKEY)||'[]');return Array.isArray(a)?a.filter(x=>typeof x==='string').slice(0,30):[]}catch{return[]}};
export function toggleFollow(team){const f=followed(),i=f.indexOf(team);i<0?f.push(team):f.splice(i,1);try{localStorage.setItem(FKEY,JSON.stringify(f))}catch{}return i<0}
/* matches of followed teams first (stable otherwise) */
const favFirst=(list,teams,fav)=>fav.length?list.map((x,i)=>[x,i]).sort((a,b)=>{const w=z=>teams(z[0]).some(t=>fav.includes(t))?0:1;return w(a)-w(b)||a[1]-b[1]}).map(z=>z[0]):list;
/* "My teams": show only matches of followed teams. Means nothing until a team is followed, so it is off then. */
const MKEY='phccl-mine';
export const mineOnly=()=>{try{return localStorage.getItem(MKEY)==='1'&&followed().length>0}catch{return false}};
export function toggleMine(){if(!followed().length)return null;const on=!mineOnly();try{localStorage.setItem(MKEY,on?'1':'0')}catch{}return on}
const mineOf=(list,teams)=>{if(!mineOnly())return list;const fav=followed();return list.filter(x=>teams(x).some(t=>fav.includes(t)))};
const snapTeams=x=>[x.snap.teamA,x.snap.teamB],upTeams=x=>[x.home,x.away];
const followBar=names=>{const fav=followed(),all=[...new Set([...names,...fav])].filter(n=>n&&!isPlace(n)).sort((a,b)=>fav.includes(b)-fav.includes(a)||a.localeCompare(b));if(!all.length)return '';const mine=mineOnly();
 return `<div class="fbar" role="group" aria-label="Follow teams"><button type="button" class="fchip fmine${mine?' on':''}" aria-pressed="${mine}" data-act="vmine">My teams</button><div class="fbar-c">${all.map(t=>`<button type="button" class="fchip${fav.includes(t)?' on':''}" aria-pressed="${fav.includes(t)}" data-act="vfollow" data-t="${esc(t)}">${fav.includes(t)?'★ ':'☆ '}${esc(t)}</button>`).join('')}</div></div>`};
export function addToCalendar(el){const d=el.dataset,s=fixtureIcs({home:d.h,away:d.a,startsAt:d.s,venue:d.v,tournament:d.t,overs:+d.o||0,id:d.id});if(!s)return false;downloadText(`${d.h}-vs-${d.a}.ics`.replace(/[^\w.-]+/g,'-'),s,'text/calendar;charset=utf-8');return true}

function glance(all){
 const since=Date.now()-20*3600*1000,rows=all.filter(x=>!x.updatedAt||new Date(x.updatedAt).getTime()>since);
 const h=dayHighlights(rows);if(!h)return '';
 const c=(ic,k,v,sub)=>`<div class="gl-c"><span class="gl-i">${icon(ic)}</span><small>${k}</small><b>${esc(v)}</b><em>${esc(sub)}</em></div>`;
 return `<section class="card glance" aria-label="Today at a glance"><h3>Today at a glance</h3><div class="gl-grid">${[
  h.bat?c('bat','Top score',h.bat.name,`${h.bat.runs} (${h.bat.balls}) · ${h.bat.team}`):'',
  h.bowl?c('ball','Best bowling',h.bowl.name,`${h.bowl.wickets}/${h.bowl.runs}`):'',
  h.sixes?c('star','Most sixes',h.sixes.team,`${h.sixes.count} in an innings`):''].join('')}</div></section>`;
}
export function live(){
 const all=snaps(),lv=all.filter(x=>isLive(x.snap)),done=all.filter(x=>isDone(x.snap));
 let tab=S.pub.viewerTab||'live';if(tab==='upcoming')tab='live';   // old #/v/upcoming links land on "Live & Upcoming"
 const allUp=upcomingItems(),fav=followed(),up=mineOf(allUp,upTeams),lvs=mineOf(lv,snapTeams),dns=mineOf(done,snapTeams),mine=mineOnly();
 const idle=(h,p)=>`<div class="vcard idle"><div class="idle-ball"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#tball"/></svg></div><h3>${h}</h3><p class="muted">${p}</p></div>`;
 const liveCards=()=>favFirst(lvs,snapTeams,fav).map(liveCard);
 const doneCards=()=>favFirst(dns,snapTeams,fav).map(resultCard);
 const grid=cards=>`<div class="lgrid stg">${cards.map((c,k)=>c.replace(/^<(a|div) /,`<$1 style="--i:${k}" `)).join('')}</div>`;
 const noMine=()=>idle('No matches for your teams','Tap My teams again to see every match.');
 let content='';
 if(loading())content=tab==='recent'?`<div class="lgrid">${skel(6)}</div>`:skelLive();
 else if(tab==='all'){
  const l=liveCards(),d=doneCards();
  content=l.length||up.length||d.length?(l.length?grid(l):'')+dayList(up)+(d.length?`<section class="vday"><div class="vday-h"><h2>Completed</h2></div>${grid(d)}</section>`:''):mine?noMine():idle('No matches yet','Live scores, fixtures and results will all appear here.');
 }else if(tab==='live'){
  const l=liveCards();
  content=l.length||up.length?(l.length?grid(l):'')+dayList(up):mine?noMine():idle('No match is live right now','Scores appear here the moment a scorer goes live; scheduled fixtures show up too.');
 }else{
  const cards=doneCards();
  content=cards.length?grid(cards):mine&&done.length?noMine():idle('No matches completed yet','Finished matches will be collected here.');
 }
 /* Compact top: title and status pill on one row, tabs below, then the matches; the "glance" summary comes after them. */
 return vbar(tabs([['all','All'],['live','Live & Upcoming'],['recent','Completed']],tab,'vtab','fit'),'Matches')
  +(S.pub.err||S.pub.paused?banner():'')
  +`<div class="mt">${followBar([...all.flatMap(x=>[x.snap.teamA,x.snap.teamB]),...allUp.flatMap(upTeams)])}${content}${tab==='live'&&!loading()?glance(all):''}</div>`;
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
 S.pub.viewerTab='live';
 return live();
}

/* ---------- MATCH centre (public) ----------
   Same layout as the scorer's match centre: hero card (Share / Export only) → five tabs
   (Summary · Scorecard · Commentary · Analysis · Squads) → tab content. Read-only, built from the published snapshot. */
const hueOf=n=>{let h=0;for(const c of String(n))h=(h*31+c.charCodeAt(0))%360;return h};
const totalExtras=x=>(x?.wide||0)+(x?.noBall||0)+(x?.bye||0)+(x?.legBye||0)+(x?.penalty||0)+(x?.overthrow||0);
const slugOf=s=>(`${s.teamA}-vs-${s.teamB}`).replace(/[^\wऀ-ॿ]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'match';
const howOut=(inn,x)=>x.out?esc(KIND[x.out]||x.out):inn.live?'batting':'not out';

function statusLine(s,liveNow){
 if(s.result)return s.result;
 const i=curInn(s);
 if(liveNow&&i){const c=chaseText(s,i);return c?c.replace(/<\/?b>/g,''):`${i.batting} batting · CRR ${i.runRate.toFixed(2)}`}
 return started(s)?(isDone(s)?'Match completed':'Live'):'Match not started yet';
}
function soLine(s){const o=s.so;if(!o)return '';
 const sc=o.teams.map(t=>`${esc(t.name)} ${t.runs}/${t.wickets}${t.overs?` (${esc(t.overs)})`:''}`).join(' · ');
 return `<p class="mini c so-line"><b>Super Over${o.round>1?' #'+o.round:''}</b> · ${sc}${o.status==='completed'?(o.winner?` · ${esc(o.winner)} won`:' · tied'):' · live'}</p>`}
function matchHero(id,s,tab='summary'){
 const liveNow=isLive(s),done=isDone(s),cur=curInn(s),line=statusLine(s,liveNow),res=line.startsWith('Need ')?`${cur.batting} n${line.slice(1)}`:line;
 const meta=[s.tournament||'Friendly',`${s.overs} overs`,s.venue].filter(Boolean).join(' · ');
 const side=team=>{const i=inningsOf(s,team),n=s.innings.indexOf(i),win=s.winner===team;
  return `<div class="mh-t${win?' win':''}">${matchTeamAvatar(s,team,'xl')}<b>${esc(team)}</b>${i&&i.balls>0
   ?`<strong>${roll(i.runs,`${id}:${n}:r`)}<i>/</i>${roll(i.wickets,`${id}:${n}:w`)}</strong><small>${esc(i.overs)} ov</small>`
   :`<strong class="dim">—</strong><small>Yet to bat</small>`}</div>`};
 const toss=s.toss&&s.toss.winner?`<p class="mini c">${esc(s.toss.winner)} won the toss and chose to ${s.toss.elected==='bowl'?'bowl':'bat'}</p>`:'';
 return `<section class="mhero card${tab==='summary'?'':' mh-compact'}" data-live="${esc(id)}">${vqr('match',id,s.teamA+' vs '+s.teamB,1)}
  <div class="mh-top"><span class="chip ${done?'done':liveNow?'live':''}">${done?'RESULT':liveNow?'LIVE':'UPCOMING'}</span><small>${esc(meta)}</small></div>
  ${whenHero(s)}
  <div class="mh-row">${side(s.teamA)}<span class="vs">VS</span>${side(s.teamB)}</div>
  <p class="mh-res" data-k="${esc(id)}:res" data-sig="${esc(res)}">${esc(res)}</p>${toss}${soLine(s)}
  ${liveNow&&cur?progHtml(id,s,cur)+meterHtml(id,s,cur)+nbHtml(id,cur):''}
  <div class="row c mh-act"><button class="btn" data-act="vshare" data-id="${esc(id)}">${icon('share')}Share</button><button class="btn" data-act="vexport" data-id="${esc(id)}">${icon('next')}Export</button><a class="btn" href="#/v/led/${encodeURIComponent(id)}">${icon('led')}Scoreboard</a></div>
 </section>`;
}
const withBalls=s=>s.innings.filter(i=>i.balls>0||i.live);
// Fan Zone feature removed (optional migration 016 deleted)
function tabSummary(id,s){
 const liveNow=isLive(s),cur=curInn(s),bp=bpOf(s),inns=s.innings.filter(i=>i.balls>0);
 const wpr=liveNow?winProbability(s):null;
 const wpBar=wpr?`<div class="vcard wpb" data-k="${esc(id)}:wp" data-sig="${wpr.batPct}"><div class="wpb-l"><span>${esc(wpr.batting)} <b>${wpr.batPct}%</b></span><span><b>${wpr.bowlPct}%</b> ${esc(wpr.bowling)}</span></div><div class="wpb-bar" role="img" aria-label="Win probability estimate: ${esc(wpr.batting)} ${wpr.batPct} percent"><i style="width:${wpr.batPct}%"></i></div><small class="muted">Estimate from runs needed, balls and wickets left</small></div>`:'';
 const over=liveNow&&cur?(cur.thisOver||cur.recent.slice(-6)):[];
 const strip=liveNow&&cur?`<div class="vcard lc-over big" data-k="${esc(id)}:over" data-sig="${esc(over.map(e=>JSON.stringify(e)).join(''))}"><span class="to-l">This over</span><div class="balls">${over.map(ballHtml).join('')||'<small class="muted">Waiting for first ball</small>'}</div></div>`:'';
 const top=i=>{const bat=i.batters.slice().sort((a,b)=>b.runs-a.runs).slice(0,3),bowl=i.bowlers.slice().sort((a,b)=>b.wickets-a.wickets||a.runs-b.runs).slice(0,3);
  return `<div class="card"><h3>${esc(i.batting)} innings</h3><div class="tp"><div>${bat.map(x=>`<div class="tprow">${avatar(x.name,'sm')}<span>${esc(x.name)}</span><b>${x.runs}${x.out?'':'*'}<small> (${x.balls})</small></b></div>`).join('')||'<small class="muted">—</small>'}</div><div>${bowl.map(x=>`<div class="tprow">${avatar(x.name,'sm')}<span>${esc(x.name)}</span><b>${x.wickets}-${x.runs}<small> (${oversOf(x.balls,bp)})</small></b></div>`).join('')||'<small class="muted">—</small>'}</div></div></div>`};
 const key=i=>{const f=i.batters.reduce((a,b)=>a+b.fours,0),six=i.batters.reduce((a,b)=>a+b.sixes,0);
  return `<div class="card"><h3>${esc(i.batting)} · key numbers</h3><div class="tiles2">${tile('Run rate',i.runRate.toFixed(2))}${tile('Boundaries',f+six,`${f}×4 · ${six}×6`)}${tile('Extras',totalExtras(i.extras))}${tile('Wickets',i.wickets)}</div></div>`};
 if(!inns.length&&!liveNow)return `<div class="card emptycard"><div class="eic">${icon('ball')}</div><h3>Yet to start</h3><p class="muted">Summary appears once the first delivery is scored.</p></div>`;
 const h=headToHead(snaps(),s,id),h2h=h.played?`<div class="card h2h"><h3>Head to head · ${h.played} previous meeting${h.played>1?'s':''}</h3><a class="more rv-link" href="#/v/rivalry/${encodeURIComponent(h.a+'~'+h.b)}">Rivalry ${icon('next')}</a><div class="h2h-bar" role="img" aria-label="${esc(h.a)} ${h.aWins} wins, ${esc(h.b)} ${h.bWins} wins${h.ties?`, ${h.ties} tied`:''}"><span class="h2h-a" style="flex:${h.aWins||.0001}"></span>${h.ties?`<span class="h2h-t" style="flex:${h.ties}"></span>`:''}<span class="h2h-b" style="flex:${h.bWins||.0001}"></span></div><div class="h2h-n"><span><b>${h.aWins}</b> ${esc(h.a)}</span>${h.ties?`<span>${h.ties} tied</span>`:''}<span>${esc(h.b)} <b>${h.bWins}</b></span></div><div class="stack">${h.last.map(m=>`<a class="h2h-r" href="#/v/match/${esc(m.id)}"><span>${esc(m.result||'Completed')}</span>${icon('next','chev')}</a>`).join('')}</div></div>`:'';
 const tp=isDone(s)?topPerformer(s):null,tpCard=tp?`<div class="vcard tperf"><span class="gl-i">${icon('star')}</span><div><small>Top performer</small><b>${esc(tp.name)}</b><em>${esc(tp.line)}${tp.team?' · '+esc(tp.team):''}</em></div></div>`:'';
 const st=storyOf(s,getLang()),storyCard=st.length?`<div class="vcard story"><h3 class="pl-h">Match story</h3><ol class="story-l">${st.map(x=>`<li><span class="st-i">${icon(x.icon)}</span><span>${esc(x.text)}</span></li>`).join('')}</ol></div>`:'';
 return `${tpCard}${storyCard}${strip}${wpBar}<div class="grid2">${inns.map(top).join('')}</div><div class="grid2">${inns.map(key).join('')}</div>${h2h}`;
}
function tabScorecard(id,s){
 const bp=bpOf(s),list=withBalls(s),refOf=refBook();
 if(!list.length)return `<div class="card emptycard"><div class="eic">${icon('ball')}</div><h3>No balls yet</h3><p class="muted">The scorecard appears once the first delivery is scored.</p></div>`;
 const squad=team=>team===s.teamA?s.squads?.a:team===s.teamB?s.squads?.b:null;
 const card=i=>{
  const rows=i.batters.map(x=>[`${plink(refOf(x.name,i.batting,x.pid),`<b>${esc(x.name)}</b>`)}<small class="how">${howOut(i,x)}</small>`,`<b>${x.runs}</b>`,x.balls,x.fours,x.sixes,x.balls?(x.runs*100/x.balls).toFixed(1):'–']);
  const bowl=i.bowlers.map(x=>[plink(refOf(x.name,i.bowling,x.pid),`<b>${esc(x.name)}</b>`),oversOf(x.balls,bp),x.runs,`<b>${x.wickets}</b>`,x.balls?(x.runs*bp/x.balls).toFixed(1):'–']);
  const ex=i.extras,exT=totalExtras(ex),dnb=(squad(i.batting)||[]).filter(n=>!i.batters.some(b=>b.name===n));
  return `<article class="card inn"><header class="inn-h">${matchTeamAvatar(s,i.batting,'')}<div><h3>${esc(i.batting)}</h3><small class="muted">${esc(i.overs)} overs · RR ${i.runRate.toFixed(2)}</small></div><strong class="big">${i.runs}<i>/</i>${i.wickets}</strong></header>
  ${tbl(['Batter','R','B','4s','6s','SR'],rows,'bat')}
  <div class="extras"><span>Extras</span><b>${exT}</b><small>(b ${ex.bye}, lb ${ex.legBye}, w ${ex.wide}, nb ${ex.noBall}${ex.penalty?`, pen ${ex.penalty}`:''}${ex.overthrow?`, ot ${ex.overthrow}`:''})</small></div><div class="extras tot"><span>Total</span><b>${i.runs}/${i.wickets}</b><small>(${esc(i.overs)} ov)</small></div>
  ${dnb.length&&isDone(s)?`<p class="dnb"><b>Did not bat:</b> ${dnb.map(esc).join(', ')}</p>`:''}
  ${(i.fow||[]).length?`<p class="fow"><b>Fall of wickets:</b> ${i.fow.map(f=>`${f.w}-${f.r}${f.n?` (${esc(f.n)}, ${Math.floor(f.b/bp)}.${f.b%bp} ov)`:''}`).join(', ')}</p>`:''}
  <h4 class="sub">Bowling · ${esc(i.bowling)}</h4>${tbl(['Bowler','O','R','W','Eco'],bowl,'bowl')}</article>`};
 return `<div class="stack">${list.map(card).join('')}</div>`;
}
function tabCommentary(id,s){
 const ix=Math.min(S.pub.cInn??s.innings.length-1,s.innings.length-1),inn=s.innings[ix],f=S.pub.cFilter||'all';
 if(!inn)return `<div class="card emptycard"><div class="eic">${icon('ball')}</div><h3>No commentary yet</h3></div>`;
 const hiLine=getLang()==='hi'?(c=>HOOKS.commentary?.(c)||''):(()=>''); /* Hindi line for auto-generated balls; scorer-typed comments stay as typed */
 const faceOf=t=>t.includes('WICKET')?{wicket:'x'}:/\bwide\b/i.test(t)?{wide:1}:/no ball/i.test(t)?{noBall:1}:{bat:+(/(\d+) runs?$/.exec(t)?.[1]||0)};
 let list=inn.commentary.map(c=>({...c,over:(parseInt(c.ball,10)||0)+1,wk:c.text.includes('WICKET'),bd:/(^|· )(4|6) runs?$/.test(c.text)}));
 if(f==='wk')list=list.filter(x=>x.wk);if(f==='b')list=list.filter(x=>x.bd);
 const groups=[];for(const x of list.slice().reverse()){let g=groups.at(-1);if(!g||g.over!==x.over){g={over:x.over,items:[]};groups.push(g)}g.items.push(x)}
 const bar=`<div class="row between wrap">${s.innings.length>1?tabs(s.innings.map((i,k)=>[String(k),i.batting]),String(ix),'vcinn'):'<span></span>'}${tabs([['all','All'],['wk','Wickets'],['b','Boundaries']],f,'vcfilter')}</div>`;
 return `${bar}<div class="card comm full" data-k="${esc(id)}:comm" data-sig="${esc(inn.commentary.length+(inn.commentary.at(-1)?.text||'')+ix+f)}">${groups.map(g=>`<div class="ovh"><b>Over ${g.over}</b><span>${g.items.length} ball${g.items.length>1?'s':''}</span></div>${g.items.map(x=>`<div class="cm"><span class="cl">${esc(x.ball)}</span>${ballHtml(faceOf(x.text))}<p>${esc(hiLine(x)||x.text.replace(/\b1 (runs|wides|byes|leg byes)\b/g,(t,w)=>'1 '+w.slice(0,-1)))}</p></div>`).join('')}`).join('')||'<p class="muted pad">No deliveries to show.</p>'}</div>`;
}
function tabAnalysis(id,s){
 const list=s.innings.filter(i=>i.balls>0);
 if(!list.length)return `<div class="card emptycard"><div class="eic">${icon('ball')}</div><h3>No data yet</h3><p class="muted">Charts appear once the match is under way.</p></div>`;
 const series=i=>{let c=0;return (i.ovr||[]).map(([r,w],k)=>({over:k+1,runs:r,wickets:w,total:(c+=r)}))};
 const hasOvr=list.some(i=>i.ovr&&i.ovr.length);
 const lines=list.map(i=>{const sr=series(i);return{name:i.batting,pts:sr.map(o=>o.total),wk:sr.map((o,k)=>o.wickets?k:-1).filter(k=>k>=0)}});
 const shots=i=>{const f=i.batters.reduce((a,b)=>a+b.fours,0),six=i.batters.reduce((a,b)=>a+b.sixes,0),ex=totalExtras(i.extras),other=Math.max(0,i.runs-ex-f*4-six*6);
  return [{label:'Fours',value:f*4},{label:'Sixes',value:six*6},{label:'Other runs',value:other},{label:'Extras',value:ex}]};
 const pship=i=>{const ps=partnershipRuns(i,s.mw||10),mx=Math.max(1,...ps.map(p=>p.runs));return ps.length?`<div class="card"><h3>${esc(i.batting)} · partnerships</h3><div class="pships">${ps.map(p=>`<div class="pship"><span>${p.wkt}${['st','nd','rd'][p.wkt-1]||'th'} wkt</span><i style="--w:${(p.runs*100/mx).toFixed(1)}%"></i><b>${p.runs}${p.unbroken?'*':''}</b></div>`).join('')}</div></div>`:''};
 const pships=list.map(pship).join('');
 return `${pships?`<div class="grid2">${pships}</div>`:''}${hasOvr?`<div class="card"><h3>Run progression (Worm)</h3>${worm(lines,s.overs)}</div><div class="grid2">${list.map(i=>`<div class="card"><h3>${esc(i.batting)} · runs per over</h3>${manhattan(series(i))}</div>`).join('')}</div>`:''}
 <div class="grid2">${list.map(i=>`<div class="card"><h3>${esc(i.batting)} · where runs came from</h3>${donut(shots(i),String(i.runs))}</div>`).join('')}</div>`;
}
function tabSquads(id,s){
 const played=new Set(s.innings.flatMap(i=>[...i.batters.map(b=>b.name),...i.bowlers.map(b=>b.name)]));
 const xi=k=>s.xi?.[k]||null,roles=roleBook();
 const names=(team,k)=>{const sq=s.squads?.[k]||[];if(xi(k)){const set=new Set(xi(k).names);return [...xi(k).names,...sq.filter(n=>!set.has(n))]}if(sq.length)return sq;
  return [...new Set(s.innings.flatMap(i=>i.batting===team?i.batters.map(b=>b.name):i.bowling===team?i.bowlers.map(b=>b.name):[]))]};
 const card=(team,k)=>{const ns=names(team,k);
  return `<div class="card sq-card"><div class="sq-h">${matchTeamAvatar(s,team,'lg')}<h3>${esc(team)}</h3><span class="chip chip-xs">${ns.length}</span></div><div class="stack pm-list">${ns.map(n=>{const on=played.has(n);return `<div class="pmini${on?' on':''}" style="--h:${hueOf(n)}">${avatar(n,'sm')}<span class="pm-id"><b>${esc(n)}</b>${roleLine(roles(n,team))}</span>${xi(k)?.captain===n?'<em class="pm-tag on">C</em>':''}${xi(k)?.keeper===n?'<em class="pm-tag on">WK</em>':''}<em class="pm-tag${on?' on':''}">${on?'Played':xi(k)?(xi(k).names.includes(n)?'Playing XI':'Squad'):'Squad'}</em></div>`}).join('')||'<p class="muted">No players listed.</p>'}</div></div>`};
 return `<div class="grid2">${card(s.teamA,'a')}${card(s.teamB,'b')}</div>`;
}

/* ---------- FULL-SCREEN SCOREBOARD ----------
   A clean full-screen board of one match for a TV / projector / big phone: open it on the display and leave it running.
   Built from the same published snapshot as the match page, so it updates itself like every other viewer page.
   Before the match goes live it still opens: both teams and "Match not started yet" (never an error). */
const boardLink=id=>pubUrl('board',id);
function ledShell({state,top,vs='',live=false,teams,status,stats='',bot='',qrUrl='',id,clutch=false,extra=''}){
 const exit=`<a class="led-x" href="#/v/${state==='soon'?'fixture':'match'}/${encodeURIComponent(id)}" aria-label="Back to match">${icon('back')}</a>`;
 const fs=`<button type="button" class="led-fs" data-act="ledfs" aria-label="Full screen">${icon('expand')}</button>`;
 const dsn=`<button type="button" class="led-dsn" data-act="ledlook" aria-label="Board design">${icon('swatches')}<span>Design</span></button>`;
 const set=`<button type="button" class="led-set" data-act="ledset" aria-label="Board controls">${icon('sliders')}</button>`;
 const snd=`<button type="button" class="led-snd" data-act="ledsnd" aria-label="Turn sound on">${icon('sound')}</button>`;
 const qr=qrUrl?`<div class="led-qr"><div class="led-qrc">${qrSvg(qrUrl)}</div><small>Scan to follow</small><button type="button" class="led-qrb" data-act="qrshow" data-k="board" data-v="${esc(id)}" data-l="${esc(vs)}" aria-label="Share this scoreboard"></button></div>`:'';
 return `<div class="led-root" data-design="${ledSet().design}" data-id="${esc(id)}" data-state="${state}"${clutch?' data-clutch':''}>${exit}${dsn}${set}${snd}${fs}
  <div class="led-top"><strong class="led-brand">PHCCL</strong><span>${top}</span>${live?`<em class="led-live">${S.pub.paused?'PAUSED':'LIVE'}</em>`:''}<i class="led-seam"></i></div>
  <div class="led-teams">${teams}</div>
  <div class="led-status"><span>${esc(status)}</span></div>
  ${stats?`<div class="led-stats">${stats}</div>`:''}
  ${bot||qr?`<div class="led-foot">${bot||'<span></span>'}${qr}</div>`:''}${extra}
 </div>`;
}
/* Full-screen scenes. Auto picks by match state; the scorer can force one, or force the plain scoreboard. */
function ledScene(s,cur,done){
 const first=s.innings[0],bowled=s.innings.some(i=>i.balls>0||i.wickets>0);
 const auto=done?(s.pom?'potm':''):!bowled&&(s.toss||s.xi)?'intro':s.innings.length===1&&first&&!first.live&&bowled?'break':'';
 const k=s.led||auto;let body='';
 if(k==='intro'){const side=(n,x)=>`<div class="led-xi"><h2>${esc(n)}</h2>${x?`<ol>${x.names.map(p=>`<li>${esc(p)}${p===x.captain?' (C)':''}${p===x.keeper?' (WK)':''}</li>`).join('')}</ol>`:'<p>Playing XI to be announced</p>'}</div>`;
  body=`<h1>${s.toss?`${esc(s.toss.winner)} won the toss · chose to ${s.toss.elected}`:'Playing XI'}</h1><div class="led-cols">${side(s.teamA,s.xi?.a)}${side(s.teamB,s.xi?.b)}</div>`}
 else if(k==='break'&&first){const bat=[...first.batters].sort((a,b)=>b.runs-a.runs)[0],bowl=[...first.bowlers].sort((a,b)=>b.wickets-a.wickets||a.runs-b.runs)[0];
  body=`<h1>Innings break</h1><h2>${esc(first.batting)}</h2><b class="led-big">${first.runs}/${first.wickets}</b><h2>Target ${first.runs+1}</h2>${bat?`<p>${esc(bat.name)} ${bat.runs} (${bat.balls})</p>`:''}${bowl?`<p>${esc(bowl.name)} ${bowl.wickets}/${bowl.runs}</p>`:''}`}
 else if(k==='potm'&&s.pom){const lines=s.innings.flatMap(i=>[...i.batters.filter(b=>b.name===s.pom).map(b=>`${b.runs} (${b.balls})`),...i.bowlers.filter(b=>b.name===s.pom).map(b=>`${b.wickets}/${b.runs}`)]);
  body=`<h1>Player of the Match</h1><b class="led-big name">${esc(s.pom)}</b><h2>${esc(lines.join(' · '))}</h2><p>${esc(s.result||'')}</p>`}
 /* after a result, let the victory animation play before the award card */
 return body?`<div class="led-scene ${k}" data-k="${k}">${body}</div>`:'';
}
const ledStat=(k,v)=>v==null||v===''?'':`<div><small>${k}</small><b>${esc(v)}</b></div>`;
/* Countdown to the scheduled start. Only the digits change each second; the timer stops once the board is gone. */
const ledParts=ms=>{const t=Math.max(0,Math.floor(ms/1000));return[Math.floor(t/86400),Math.floor(t/3600)%24,Math.floor(t/60)%60,t%60].map(n=>String(n).padStart(2,'0'))};
let ledTimer=0;
function ledCount(startsAt){
 const at=new Date(String(startsAt||'').replace(' ','T')).getTime();if(!(at>Date.now()))return'';
 if(!ledTimer&&typeof requestAnimationFrame==='function')ledTimer=setInterval(()=>{const el=document.querySelector('.led-count');if(!el){clearInterval(ledTimer);ledTimer=0;return}
  ledParts(el.dataset.at-Date.now()).forEach((v,i)=>{const b=el.querySelectorAll('b')[i];if(b.textContent!==v)b.textContent=v})},1000);
 return `<div class="led-count" data-at="${at}" role="timer">${ledParts(at-Date.now()).map((v,i)=>`<div><b>${v}</b><small>${['Days','Hours','Minutes','Seconds'][i]}</small></div>`).join('')}</div>`;
}
function ledSoon(it,id,toss,extra="",snap=null){
 const pp=!!it.postponed,when=pp?`Postponed${it.postponedReason?' · '+it.postponedReason:''}`:(vfxDate(it.startsAt,true)||'Date to be announced');
 const side=(n,logo)=>isPlace(n)?`<div class="led-team"><span class="led-tn">${esc(n)}</span></div>`:`<div class="led-team" style="--h:${hue(n)}">${teamAvatar(n,'xl',logo||S.db.teams.find(t=>t.name===n)?.logo||'')}<span class="led-tn">${esc(n)}</span></div>`;
 const tossTxt=toss?.winner?`${toss.winner} won the toss${toss.elected?` · chose to ${toss.elected}`:''}`:'';
 const r=rivalryOf(h2hRows(),it.home,it.away),face=!pp&&!!it.home&&!!it.away&&!isPlace(it.home)&&!isPlace(it.away);
 const logo=(n,l)=>l||S.db.teams.find(t=>t.name===n)?.logo||'',record=!r.played?'First meeting':`${it.home} ${r.aWins}, ${it.away} ${r.bWins}${r.ties?`, ${r.ties} tied`:''}`;
 putFeed({id,state:'soon',teams:[{name:it.home,logo:logo(it.home,it.homeLogo)},{name:it.away,logo:logo(it.away,it.awayLogo)}],face,record,snap,startsAt:pp?0:new Date(String(it.startsAt||'').replace(' ','T')).getTime()||0,bug:{name:it.tournament||'PHCCL'},...(snap?ledEvents(id,snap):{})});
 return ledShell({id,extra,vs:`${it.home} v ${it.away}`,state:'soon',top:`${esc(it.tournament||'Friendly')}${it.venue?` · ${esc(it.venue)}`:''}`,
  teams:`${side(it.home,it.homeLogo)}<span class="led-vs">VS</span>${side(it.away,it.awayLogo)}`,
  status:pp?'Match postponed':'Match not started yet',
  bot:`<div class="led-bot led-pre">${pp?'':ledCount(it.startsAt)}<div class="led-stats">${ledStat('When',when)+ledStat('Overs',it.overs)+ledStat('Toss',tossTxt)}</div></div>`,qrUrl:boardLink(id)});
}
export function led(id){
 if(id==='sim'&&!simRow())return `<div class="led-root" data-design="${ledSet().design}" data-sim><p class="led-msg">Test match</p></div>`;
 if(id!=='sim'&&loading())return `<div class="led-root" data-design="${ledSet().design}"><a class="led-x" href="#/v/live" aria-label="Back">${icon('back')}</a><p class="led-msg">Loading…</p></div>`;
 const list=id==='sim'?[simRow()].filter(Boolean):snaps(),row=list.find(x=>x.id===id)||list.find(x=>x.id===S.pub.schedule?.moved?.[id]);if(row)id=row.id;
 /* Not live yet (not published, or published with no ball bowled): show the board with both teams and say so, instead of an error. */
 const pre=!row?findUpcoming(id)||findUpcoming(S.pub.schedule?.moved?.[id]):started(row.snap)?null:itemOfRow(row);
 if(pre)return ledSoon(pre,id,row?.snap?.toss,row?ledScene(row.snap,null,false):'',row?.snap);
 if(!row)return `<div class="led-root" data-design="${ledSet().design}"><a class="led-x" href="#/v/live" aria-label="Back">${icon('back')}</a><p class="led-msg">Match not found<small>It may not be published yet</small></p></div>`;
 const s=row.snap,bp=bpOf(s),A=s.teamA,B=s.teamB,innOf=t=>s.innings.find(i=>i.batting===t),{cur,done,live,chasing,rrr,clutch,text:status}=ledStatus(s);
 const side=t=>{const i=innOf(t),on=cur&&cur.batting===t&&live,has=i&&(i.balls>0||i.live);
  return `<div class="led-team${on?' on':''}${s.winner===t?' win':''}" style="--h:${hue(t)}">${matchTeamAvatar(s,t,'xl')}<span class="led-tn">${esc(t)}</span><b class="led-sc" style="--w:${has?(String(i.runs).length+String(i.wickets).length)*.62+.5:1}">${has?`${i.runs}<i>/</i>${i.wickets}`:'–'}</b><small class="led-ov">${has?`${esc(i.overs)} / ${i.ovs||s.overs} ov`:'Yet to bat'}</small>${on?`<span class="led-bar"><i style="width:${Math.min(100,i.balls/((i.ovs||s.overs)*bp||1)*100)}%"></i></span>`:''}</div>`};
 const bt=n=>cur?.batters?.find(x=>x.name===n),bw=cur?.bowlers?.find(x=>x.name===cur.bowler);
 const pl=(n,star)=>{const b=n&&bt(n);return n?`<div class="led-p${star?' str':''}"><span class="led-n">${esc(n)}</span>${star&&cur.fh?'<em class="led-fh">Free hit</em>':''}<b>${b?`${b.runs}<small>(${b.balls})</small>`:'–'}</b></div>`:''};
 const over=(cur?.thisOver?.length?cur.thisOver:(cur?.recent||[]).slice(-6)),dots=live?over.map(e=>{const f=ballFace(e);return `<span class="led-b ${f.c}">${esc(f.t)}</span>`}).join(''):'';
 const f2=v=>v!=null&&v!==''?Number(v).toFixed(2):'';
 const stats=chasing?ledStat('Target',chasing.target)+ledStat('CRR',f2(chasing.runRate))+ledStat('RRR',rrr):cur&&live?ledStat('CRR',f2(cur.runRate))+ledStat('Overs',cur.overs):'';
 const bot=live&&cur?`<div class="led-bot"><div class="led-pl">${pl(cur.striker,1)}${pl(cur.nonStriker,0)}</div><div class="led-pl led-bw">${cur.bowler?`<div class="led-p bowl"><span class="led-n">${esc(cur.bowler)}</span><b>${bw?`${bw.wickets}/${bw.runs}`:'–'}</b></div>`:''}${dots?`<div class="led-over" aria-label="This over">${dots}</div>`:''}</div></div>`:'';
 /* the animations and the sound: led-show.js takes this after the board is drawn */
 const bugOf=cur||s.innings.at(-1);
 putFeed({id,state:done?'done':'live',teams:[A,B].map((t,x)=>({name:t,logo:x?s.teamBLogo:s.teamALogo,crest:matchTeamAvatar(s,t,'xl')})),snap:s,bug:bugOf&&!done?{name:bugOf.batting,score:`${bugOf.runs}/${bugOf.wickets}`,sub:`${bugOf.overs} ov`}:{name:s.tournament||'PHCCL'},...ledEvents(id,s)});
 return ledShell({id,state:done?'done':live?'live':'soon',live,top:`${esc(s.tournament||'Friendly')}${s.venue?` · ${esc(s.venue)}`:''}`,
  clutch,extra:ledScene(s,cur,done),
  teams:(t=>`${side(t)}<span class="led-vs">VS</span>${side(t===A?B:A)}`)(live&&cur?cur.batting:A),vs:`${A} v ${B}`,status,stats,bot,qrUrl:boardLink(id)});
}

/* ---------- MATCH NOT STARTED (pre-match centre) ----------
   Every scheduled fixture opens a page instead of a dead card: when and where, both squads and the head-to-head. */
export function fixture(id){
 const back='#/v/live';
 if(loading())return vback('Match centre',back)+skelBoard();
 const all=snaps(),row=all.find(x=>x.id===id)||all.find(x=>x.id===S.pub.schedule?.moved?.[id]);   // a link shared before the match was made from the fixture
 if(row&&started(row.snap))return match(row.id);                 // the match has begun: show the live match centre
 const it=row?itemOfRow(row):findUpcoming(id)||findUpcoming(S.pub.schedule?.moved?.[id]);
 if(!it)return vhead('Match centre','Match not found','',back)+banner()+`<div class="mt">${emptyCard('cal','Match not found','It may have started, moved or been removed.')}<a class="btn primary" href="#/v/live">Live scores</a></div>`;
 const m=leagueModel(),T1=m.by.get(it.home),T2=m.by.get(it.away),pp=!!it.postponed,p=whenParts(it.startsAt),dd=!pp&&p?dayDistance(p):null;
 const tab=['info','squads','h2h'].includes(S.pub.fTab)?S.pub.fTab:'info',enc=encodeURIComponent;
 const when=pp?`Postponed${it.postponedReason?' · '+it.postponedReason:''}`:(vfxDate(it.startsAt,true)||'Date TBD');
 const tm=(n,logo,t)=>isPlace(n)?`<div class="mh-t mh-place"><b>${esc(n)}</b><small>Team not decided yet</small></div>`:`<a class="mh-t" href="#/v/team/${enc(n)}">${teamAvatar(n,'xl',t?.logo||logo||'')}<b>${esc(n)}</b><strong class="dim">—</strong><small>${t&&t.rec.played?`${t.rec.won}W · ${t.rec.lost}L`:'Yet to bat'}</small></a>`;
 const idv=it.id||it.matchId||id,future=!pp&&p&&new Date(it.startsAt).getTime()>Date.now();
 const fxAttr=`data-id="${esc(idv)}" data-h="${esc(it.home)}" data-a="${esc(it.away)}" data-s="${esc(it.startsAt)}" data-v="${esc(it.venue||'')}" data-t="${esc(it.tournament||'')}"`;
 const remOn=future&&RM.has(RM.idOf({id:idv,home:it.home,away:it.away,startsAt:it.startsAt}));
 const bell=future?`<button type="button" class="btn fx-remind${remOn?' on':''}" data-act="vremind" ${fxAttr} aria-pressed="${remOn}">${icon('bell')}${remOn?'Reminder on':'Remind me'}</button>`:'';
 /* Same hero as the live match centre (chip + meta, date line, two team blocks, status, one row of actions) so a match looks the same before and after the first ball. */
 const meta=[it.tournament||'Friendly',it.label,it.overs?`${it.overs} overs`:'',it.venue].filter(Boolean).join(' · ');
 const hero=`<section class="mhero card" data-live="${esc(idv)}">${vqr('fixture',idv,`${it.home} vs ${it.away}`,1)}`
  +`<div class="mh-top"><span class="chip ${pp?'warn':'next'}">${pp?'POSTPONED':'MATCH NOT STARTED'}</span><small>${esc(meta)}</small></div>`
  +`<p class="mh-when">${icon('clock')}<span>${esc(when)}</span>${dd?` <em class="vfx-pill" data-tone="${dd.tone}">${esc(dd.text)}</em>`:''}</p>`
  +`<div class="mh-row">${tm(it.home,it.homeLogo,T1)}<span class="vs">VS</span>${tm(it.away,it.awayLogo,T2)}</div>`
  +`<p class="mh-res">${pp?'Match postponed':'Match not started yet'}</p>`
  +`<div class="row c mh-act">${bell}<button type="button" class="btn" data-act="vwa" ${fxAttr}>${icon('share')}WhatsApp</button><a class="btn" href="#/v/led/${enc(idv)}">${icon('led')}Scoreboard</a></div></section>`;
 let body;const open=isPlace(it.home)||isPlace(it.away);      // nothing to compare until both teams are known
 if(tab==='info'){
  const kv=(k,v)=>v?`<div class="fxi"><small>${k}</small><b>${esc(v)}</b></div>`:'';
  const cmp=(l,a,b)=>`<div class="fxr"><b>${a}</b><small>${l}</small><b>${b}</b></div>`,rc=t=>t?t.rec:{played:0,won:0,lost:0};
  const r1=rc(T1),r2=rc(T2),hh=rivalryOf(h2hRows(),it.home,it.away),hhTxt=hh.played?`${it.home} ${hh.aWins} – ${hh.bWins} ${it.away}${hh.ties?` (${hh.ties} tied)`:''}`:'First meeting';
  body=`<div class="vcard fxinfo">${kv('Match',[it.tournament||'Friendly',it.label].filter(Boolean).join(' · '))}${kv('Date & time',when)}${kv('Venue',it.venue)}${kv('Format',it.overs?`${it.overs} overs`:'')}${open?'':kv('Head to head',hhTxt)}${kv('Toss',row?.snap?.toss?.winner?`${row.snap.toss.winner} won the toss`:'Not held yet')}</div>`
   +(open?'':`<h3 class="pl-h">Team comparison</h3><div class="vcard fxcmp"><div class="fxr fxr-h"><b>${esc(it.home)}</b><small></small><b>${esc(it.away)}</b></div>${cmp('Played',r1.played,r2.played)}${cmp('Won',r1.won,r2.won)}${cmp('Lost',r1.lost,r2.lost)}${cmp('Win %',winPct(r1)+'%',winPct(r2)+'%')}<div class="fxr"><span>${formChips(T1?formOf(T1):[])||'–'}</span><small>Form</small><span>${formChips(T2?formOf(T2):[])||'–'}</span></div></div>`);
 }else if(tab==='squads'){
  const roles=roleBook(),refOf=refBook(),col=(n,t)=>{const ps=t?[...t.players]:[];return `<div class="vcard fxsq"><div class="sq-h"><b>${esc(n)}</b><span class="chip chip-xs">${ps.length}</span></div>${ps.length?ps.map(x=>`<a class="vli" href="#/v/player/${enc(refOf(x,n))}">${avatar(x,'sm')}<span class="vli-m"><b>${esc(x)}</b>${roleLine(roles(x,n))}</span>${icon('next','chev')}</a>`).join(''):`<p class="muted pad">${isPlace(n)?'Team not decided yet':'Squad not announced yet.'}</p>`}</div>`};
  body=`<div class="grid2">${col(it.home,T1)}${col(it.away,T2)}</div>`;
 }else{
  const rows=h2hRows(),pub=new Set(snaps().map(x=>x.id)),r=rivalryOf(rows,it.home,it.away),tot=r.aWins+r.bWins+r.ties||1,pct=n=>Math.round(n*100/tot);
  const lead=r.aWins===r.bWins?`Level at ${r.aWins}–${r.bWins}`:`${r.aWins>r.bWins?it.home:it.away} lead ${Math.max(r.aWins,r.bWins)}–${Math.min(r.aWins,r.bWins)}`;
  const mt=x=>{const inner=`<b>${esc(x.winner||'Tied')}</b><small>${esc(x.result)}</small>${icon('next')}`;return pub.has(x.id)?`<a class="rv-m" href="#/v/match/${enc(x.id)}">${inner}</a>`:`<div class="rv-m">${inner}</div>`};
  const pf=(k,p,v)=>p?`<div class="fxr"><b>${esc(p.name)}</b><small>${k}</small><span>${v}</span></div>`:'';
  body=r.played
   ?`<div class="vcard rv-hero"><div class="rv-side"><strong>${r.aWins}</strong><span>${esc(it.home)}</span></div><div class="rv-mid"><small>${r.ties?`${r.ties} tied`:'wins'}</small></div><div class="rv-side"><strong>${r.bWins}</strong><span>${esc(it.away)}</span></div><div class="rv-bar" role="img" aria-label="${esc(it.home)} ${r.aWins} wins, ${esc(it.away)} ${r.bWins} wins"><i class="a" style="width:${pct(r.aWins)}%"></i><i class="t" style="width:${pct(r.ties)}%"></i><i class="b" style="width:${pct(r.bWins)}%"></i></div></div>`
    +`<div class="vcard fxcmp"><div class="fxr fxr-h"><b>${esc(it.home)}</b><small>${esc(lead)} in ${r.played}</small><b>${esc(it.away)}</b></div><div class="fxr"><span>${formChips(r.formA)}</span><small>Recent form</small><span>${formChips(r.formB)}</span></div></div>`
    +(r.topBat||r.topBowl?`<h3 class="pl-h">Best in this rivalry</h3><div class="vcard fxcmp">${pf('Most runs',r.topBat,`${r.topBat?.runs} <small>${esc(r.topBat?.team||'')}</small>`)}${pf('Most wickets',r.topBowl,`${r.topBowl?.wkts} <small>${esc(r.topBowl?.team||'')}</small>`)}</div>`:'')
    +`<h3 class="pl-h">Last meetings</h3><div class="vcard"><div class="rv-list">${r.meetings.map(mt).join('')}</div></div>`
    +`<a class="btn" href="#/v/rivalry/${enc(it.home+'~'+it.away)}">Full rivalry</a>`
   :open?emptyCard('users','Team not decided yet','The teams appear here once the earlier matches are over.'):emptyCard('users','No previous meetings','These teams have not played a finished match against each other yet. Check the Info tab for each side\'s season record and form.');
 }
 return vback('Match centre',back,`${it.home} vs ${it.away}`)+banner()+hero
  +tabs([['info','Info'],['squads','Squads'],['h2h','Head to head']],tab,'vftab','fit stick')+`<div class="mt stack">${body}</div>`;
}

export function match(id){
 const row=snaps().find(x=>x.id===id);
 const back='#/v/live';
 if(loading())return vback('Match centre',back)+`<div class="mt">${skel(1)}</div>`;
 if(!row)return vhead('Match centre','Match not found','',back)+`<div class="mt"><div class="vcard idle"><div class="idle-ball"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#tball"/></svg></div><h3>Match not found</h3><p class="muted">It may not be published yet or was removed.</p><a class="btn primary" href="#/v/live">Live scores</a></div></div>`;
 const s=row.snap,tab=['summary','scorecard','commentary','analysis','squads'].includes(S.pub.mtab)?S.pub.mtab:'summary';
 const body=tab==='scorecard'?tabScorecard(id,s):tab==='commentary'?tabCommentary(id,s):tab==='analysis'?tabAnalysis(id,s):tab==='squads'?tabSquads(id,s):tabSummary(id,s);
 return vback('Match centre',back,`${s.teamA} vs ${s.teamB}`)+banner()+matchHero(id,s,tab)+watchSlot(id,s)
  +tabs([['summary','Summary'],['scorecard','Scorecard'],['commentary','Commentary'],['analysis','Analysis'],['squads','Squads']],tab,'vmtab','fit stick')
  +`<div class="mt stack">${body}</div>`;
}

/* Share (WhatsApp / copy / native) and Export (CSV / print) for a published match — built from the public snapshot only. */
/* Shared link: /m/<id> is a server page with Open Graph tags (score image preview in WhatsApp/Telegram/X), then opens the match. Offline preview has no server page, so it keeps the plain #/ link. */
export const shareUrl=id=>cloudReady()?`${location.origin}/m/${encodeURIComponent(id)}`:`${location.href.split('#')[0]}#/v/match/${encodeURIComponent(id)}`;
const shareTextOf=(s,id)=>captionOf(cardModel({score_snapshot:s}),{url:shareUrl(id)+(cloudReady()?scoreKey(s):''),asOf:new Date()});
/* The newest snapshot of one match, fetched at the moment of sharing: the list on screen can be a refresh behind, which is how a share image
   could show an old score or "not started". Falls back to what is on screen when offline. */
async function freshRow(id){
 const cur=snaps().find(x=>x.id===id);
 try{if(cloudReady()){const r=await fetchPublicOne(id);if(r)return normalizeRow(r)}}catch{}
 return cur;
}
export function shareMatch(id){
 let row=snaps().find(x=>x.id===id);if(!row)return;
 let text=shareTextOf(row.snap,id);
 const s=openSheet('Share match',`<div class="led-photo-box" data-photo role="status">Making the photo…</div><pre class="sharebox">${esc(text)}</pre><div class="sheet-actions"><button class="btn primary" data-img>Share photo</button><button class="btn" data-link>Copy link</button><button class="btn" data-vs>Rivalry VS card</button></div><details class="qr-d" open><summary>Show QR code</summary><div class="qr-box"></div><p class="muted c">Scan to follow this match live</p><p class="mini muted c">Tap the QR code to share it</p></details>`,{cls:'sm'});
 mountQr(s.body.querySelector('.qr-box'),shareUrl(id),{kind:'match',title:`${row.snap.teamA} vs ${row.snap.teamB}`,sub:'Scan to follow this match',text:()=>text,notice}).catch(()=>{});
 const pre=s.body.querySelector('.sharebox');
 const adopt=r=>{if(!r||r.id!==id)return row;row=r;text=shareTextOf(r.snap,id);if(pre)pre.textContent=text;return row};
 const link=()=>shareUrl(id)+(cloudReady()?scoreKey(row.snap):'');
 const photo=ledPhoto(s.body.querySelector('[data-photo]'),async()=>{const r=adopt(await freshRow(id));return{snap:r.snap,url:link(),text,title:`${r.snap.teamA} vs ${r.snap.teamB}`}});
 s.body.querySelector('[data-img]').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{const r=await photo.share();if(r.how==='saved'){try{await navigator.clipboard.writeText(r.url)}catch{}notice('Photo saved · link copied. Paste it with the photo','ok')}}catch(err){notice(friendlyErr(err.message),'bad')}b.disabled=false};
 s.body.querySelector('[data-vs]').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{const r=adopt(await freshRow(id)),res=await shareVs(vsModel(snaps(),r.snap,{id,url:shareUrl(id)}),'rivalry.png');if(res==='saved'){try{await navigator.clipboard.writeText(shareUrl(id))}catch{}notice('Rivalry card saved · link copied','ok')}}catch(err){notice(friendlyErr(err.message),'bad')}b.disabled=false};
 s.body.querySelector('[data-link]').onclick=async()=>{try{await navigator.clipboard.writeText(link());notice('Link copied — it shows the scoreboard when pasted','ok')}catch{notice('Copy failed — select the text manually','bad')}};
}
/* Rivalry card for two teams (from the Rivalry page): built around their most recent published match. */
export async function shareRivalry(a,b){
 const rows=snaps(),hit=rows.find(x=>(x.snap.teamA===a&&x.snap.teamB===b)||(x.snap.teamA===b&&x.snap.teamB===a));if(!hit)return;
 try{const r=(await freshRow(hit.id))||hit,res=await shareVs(vsModel(rows,r.snap,{id:hit.id,url:shareUrl(hit.id)}),'rivalry.png');if(res==='saved')notice('Rivalry card saved','ok')}catch(err){notice(friendlyErr(err.message),'bad')}
}
export function exportMatch(id){
 const row=snaps().find(x=>x.id===id);if(!row)return;const s=row.snap,bp=bpOf(s);
 const bat=[['Innings','Team','Batter','Runs','Balls','4s','6s','Strike rate','Dismissal']],bowl=[['Innings','Team','Bowler','Overs','Runs','Wickets','Economy']];
 s.innings.forEach((i,k)=>{
  i.batters.forEach(x=>bat.push([k+1,i.batting,x.name,x.runs,x.balls,x.fours,x.sixes,x.balls?+(x.runs*100/x.balls).toFixed(2):'',x.out?(KIND[x.out]||x.out):'not out']));
  bat.push([k+1,i.batting,'TOTAL',i.runs,i.balls,'','','',`${i.wickets} wkts · ${i.overs} ov`]);
  i.bowlers.forEach(x=>bowl.push([k+1,i.bowling,x.name,oversOf(x.balls,bp),x.runs,x.wickets,x.balls?+(x.runs*bp/x.balls).toFixed(2):'']))});
 const info=[['Tournament',s.tournament||'Friendly'],['Overs',s.overs],...(s.venue?[['Venue',s.venue]]:[]),...(matchAt(s)?[['Date',absStr(matchAt(s))]]:[])];
 const EXP=import('./exporter.js');   /* CSV / print helpers (~3 KB) are fetched when the export sheet opens, not with the page */
 const csv=()=>EXP.then(({toCsv,downloadText})=>downloadText(`${slugOf(s)}-scorecard.csv`,toCsv([[`${s.teamA} vs ${s.teamB}`],...info,['Result',statusLine(s,isLive(s))],[],['BATTING'],...bat,[],['BOWLING'],...bowl])));
 const tb=r=>`<table>${r.map((x,k)=>`<tr>${x.map(c=>k?`<td>${esc(c)}</td>`:`<th>${esc(c)}</th>`).join('')}</tr>`).join('')}</table>`;
 const print=()=>EXP.then(({openPrint})=>{if(!openPrint(`${s.teamA} vs ${s.teamB}`,`<h1>${esc(s.teamA)} vs ${esc(s.teamB)}</h1><p class="res">${esc(statusLine(s,isLive(s)))}</p><p class="mi">${info.map(r=>esc(r.join(': '))).join(' · ')}</p><h2>Batting</h2>${tb(bat)}<h2>Bowling</h2>${tb(bowl)}<p class="ft">PHCCL · Live scores</p>`))notice('Allow pop-ups to print or save as PDF','bad')});
 const sh=openSheet('Export match',`<div class="sheet-actions"><button class="btn primary" data-csv>Scorecard (CSV)</button><button class="btn" data-pdf>Print / save as PDF</button></div>`,{cls:'sm'});
 sh.body.querySelector('[data-csv]').onclick=()=>{csv();sh.close?.()};
 sh.body.querySelector('[data-pdf]').onclick=()=>{print();sh.close?.()};
}

/* ---------- STATISTICS hub ---------- */
const bars=(rows,get,fmt,unit,off=0,top=0)=>{const max=Math.max(1,top,...rows.map(get));
 return `<div class="vbars">${rows.map((r,k)=>`<div class="vb" style="--i:${k};--w:${(get(r)/max*100).toFixed(1)}%"><span class="vb-n"><em>${k+1+off}</em>${avatar(r.name,'sm')}${plink(r.ref||r.name,`<b>${esc(r.name)}</b>`)}<small>${esc(r.team||'')}</small></span><span class="vb-v">${fmt(r)}<small>${unit}</small></span><span class="vb-bar"><i></i></span></div>`).join('')||'<p class="muted pad">Not enough data yet.</p>'}</div>`};
function awardsHtml(a){
 const w=awardsOf(a);if(!w)return '<p class="muted pad">Awards appear once a few matches are published.</p>';
 const card=(x,k)=>`<div class="aw-c ${esc(x.key)}" style="--i:${k}"><span class="aw-e">${x.emoji}</span><div><small>${esc(x.title)}</small>${plink(x.ref||x.name,`<b>${esc(x.name)}</b>`)}<em>${esc(x.team||'')}</em></div><strong>${esc(x.stat)}</strong></div>`;
 const xi=w.xi.map(x=>`<li>${plink(x.ref||x.name,`<b>${esc(x.name)}</b>`)}<small>${esc(x.team||'')}</small><span>${x.role==='bat'?icon('bat'):icon('ball')} ${esc(x.stat)}</span></li>`).join('');
 return `<div class="aw-grid">${w.list.map(card).join('')}</div>${xi?`<h3 class="pl-h">Team of the Tournament</h3><ol class="aw-xi">${xi}</ol><p class="muted c">Top 6 run-scorers and top 5 wicket-takers, from published matches.</p>`:''}`;
}
export function stats(){
 if(loading())return vbar('','Statistics')+skelBoard();
 
 const a=aggregate(snaps(),roster()),t=a.totals;
 const tiles=[['Matches',t.matches,'cal'],['Runs',t.runs,'bat'],['Wickets',t.wickets,'ball'],['Sixes',t.sixes,'zap']].map(([l,v,ic],k)=>`<div class="vtile vcard" style="--i:${k}"><em class="vt-ic">${icon(ic)}</em><span>${l}</span><strong>${roll(v,'t:'+l)}</strong></div>`).join('');
 
 const T=[['leaders','Leaders'],['batting','Batting'],['bowling','Bowling'],['teams','Teams'],['records','Records'],['points','Points']];
 const tab=T.some(x=>x[0]===S.pub.tab)?S.pub.tab:'leaders';
 const lead=(rows,get,unit)=>bars(rows,get,r=>`<b>${get(r)}</b>`,unit);
 const pn=r=>`<span class="tcell">${avatar(r.name,'sm')}<a class="plink" href="#/v/player/${encodeURIComponent(r.ref||r.name)}"><b>${esc(r.name)}</b></a></span>`;
 const tn=n=>`<a class="plink" href="#/v/team/${encodeURIComponent(n)}"><b>${esc(n)}</b></a>`;
 const wrap=h=>`<div class="vcard vtable">${h}</div>`,none=(t,s)=>emptyCard('chart',t,s);
 let content;
 if(tab==='leaders'){
  const sec=(h,rows,get,unit)=>rows.length?`<h3 class="pl-h">${h}</h3>${lead(rows,get,unit)}`:'';
  content=sec('Most runs',a.batters,r=>r.runs,'runs')+sec('Most wickets',a.bowlers,r=>r.wickets,'wkts')+sec('Most sixes',a.sixers,r=>r.sixes,'sixes')||none('No leaders yet','Leaderboards fill up as matches are published.');
 }else if(tab==='batting'){
  const rows=[...a.allBat].sort((p,q)=>q.runs-p.runs).filter(r=>r.runs>0||r.balls>0);
  content=rows.length?wrap(tbl(['Player','Inn','Runs','HS','SR','4s','6s'],rows.map(r=>[`${pn(r)}<small class="muted"> ${esc(r.team)}</small>`,r.inns,`<b>${r.runs}</b>`,r.best,r.balls?(r.runs*100/r.balls).toFixed(1):'–',r.fours,r.sixes],),'vtbl')):none('No batting yet','Batting tables appear after the first published innings.');
 }else if(tab==='bowling'){
  const rows=[...a.allBowl].sort((p,q)=>q.wickets-p.wickets||p.runs-q.runs).filter(r=>r.balls>0);
  content=rows.length?wrap(tbl(['Player','Overs','Runs','Wkts','Eco'],rows.map(r=>[`${pn(r)}<small class="muted"> ${esc(r.team)}</small>`,oversOf(r.balls),r.runs,`<b>${r.wickets}</b>`,(r.runs*6/r.balls).toFixed(2)]),'vtbl')):none('No bowling yet','Bowling tables appear after the first published innings.');
 }else if(tab==='teams'){
  content=a.teams.length?wrap(tbl(['Team','P','W','L','T','Win %','RR'],a.teams.map(x=>[tn(x.name),x.played,x.won,x.lost,x.tied,x.played?Math.round(x.won*100/x.played)+'%':'–',x.rr]),'vtbl')):none('No teams yet','Team records appear after the first finished match.');
 }else if(tab==='records'){
  content=awardsHtml(a);
 }else{
  const sgOf=n=>(S.pub.schedule?.tournaments||[]).find(x=>x.name===n)?.groups||[];
  const gs=[...tourModel().by.values()].filter(g=>g.name!==FRIENDLY&&(g.done>0||sgOf(g.name).length));
  content=gs.length?gs.map(g=>`<div class="row between"><h3 class="pl-h">${esc(g.name)}</h3><a class="plink" href="#/v/tournament/${encodeURIComponent(g.name)}">Open ${icon('next','chev')}</a></div>${pointsBody(g,sgOf(g.name))}`).join(''):none('No points table yet','Points tables appear once a tournament has results.');
 }
 
 return vbar('','Statistics')
  +banner()
  +`<div class="mt"><div class="vtiles stg">${tiles}</div>`
  +tabs(T,tab,'vtab','fit')
  +`<div class="vcard vstat" key="${tab}">${content}</div></div>`;
}

const plink=(ref,inner)=>`<a class="plink" href="#/v/player/${encodeURIComponent(ref)}">${inner}</a>`;
const cardBtn=ref=>`<button type="button" class="btn sm primary" data-act="vplayercard" data-name="${esc(ref)}">${icon('star')}Player card</button>`;
/* Everything the Player card shows, from published data only: no photo, phone or other private field is ever part of it. */
export function playerCardOf(ref){
 const c=careerOf(snaps(),ref,roster()),m=leagueModel(),q=c?.ref||ref,p=m.players.find(x=>x.ref===q),team=p?.team||c?.teams[0]||'';
 return p||c?{ref:q,profile:cardProfile(snaps(),q,roster(),{name:c?.name||p.name,role:p?.role,designation:p?.tag,team,logo:m.by.get(team)?.logo})}:null;
}
export function player(name){
 if(loading())return vback('Player','#/v/stats')+skelBoard();
 const {name:asked,pid}=parseRef(name),back='#/v/stats',same=leagueModel().players.filter(p=>p.name.toLowerCase()===asked.toLowerCase());
 /* an older link or QR code carries only the name: when several players have it, let the reader pick */
 if(!pid&&same.length>1&&same.every(p=>p.ref!==p.name))return vhead('Player',asked,'',back)+banner()+`<p class="muted">More than one player has this name. Choose the team.</p><div class="pdir-grid mt">${same.map(vPlayerCard).join('')}</div>`;
 const c=careerOf(snaps(),name,roster());
 if(!c){const ok=asked&&asked.length<40&&!/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(asked);const sq=ok&&(pid?same.find(p=>p.key===pid):same.find(p=>p.name===asked));   // in a published squad but yet to play: still has a page, and a QR for it
  return vhead('Player',ok?asked:'Player not found','',back)+banner()+(sq?`<section class="banner-p pv2 card">${vqr('player',sq.ref,sq.name,1)}<div class="bp-bg" style="--h:${hueOf(sq.name)}"></div><div class="bp-in">${avatar(sq.name,'xl')}<div class="bp-t"><h1>${esc(sq.name)}</h1><div class="chips"><a class="chip link" href="#/v/team/${encodeURIComponent(sq.team)}">${esc(sq.team)}</a>${roleChips(sq)}</div>${cardBtn(sq.ref)}</div></div></section>`:'')+`<div class="vcard"><p class="muted pad">No published matches for this player yet.</p></div>`}
 const t=(l,v,ic)=>`<div class="vtile vcard"><em class="vt-ic">${icon(ic)}</em><span>${l}</span><strong>${v}</strong></div>`,d=v=>v==null?'–':v;
 const b=c.bat,w=c.bowl,tab=['overview','batting','bowling','matches'].includes(S.pub.pTab)?S.pub.pTab:'overview';
 const logRow=x=>`<a class="plog" href="#/v/match/${encodeURIComponent(x.id)}"><span>${x.kind==='bat'?icon('bat'):icon('ball')}</span><b>${x.kind==='bat'?`${x.runs}${x.out?'*':''} <small>(${x.balls})</small>`:`${x.wkts}/${x.runs} <small>(${oversOf(x.balls,w.bp)})</small>`}</b><small>vs ${esc(x.vs)}</small></a>`;
 const logCard=rows=>`<div class="vcard plogs">${rows.map(logRow).join('')||'<p class="muted pad">Nothing yet.</p>'}</div>`;
 const batT=b.inns?`<div class="vtiles">${t('Runs',b.runs,'bat')}${t('Average',d(b.avg),'chart')}${t('Strike rate',d(b.sr),'zap')}${t('Best',b.hs+(b.hsNo?'*':''),'award')}${t('Fours',b.fours,'bat')}${t('Sixes',b.sixes,'zap')}${t('50s / 100s',b.fifties+' / '+b.hundreds,'star')}${t('Innings',b.inns,'cal')}</div>`:'';
 const bowlT=w.inns?`<div class="vtiles">${t('Wickets',w.wkts,'ball')}${t('Economy',d(w.econ),'chart')}${t('Average',d(w.avg),'chart')}${t('Best',w.best?w.best.w+'/'+w.best.r:'–','award')}${t('3+ wickets',w.threeW,'star')}${t('Overs',oversOf(w.balls,w.bp),'cal')}</div>`:'';
 const banner_=`<section class="banner-p pv2 card">${vqr('player',c.ref,c.name,1)}<div class="bp-bg" style="--h:${hueOf(c.name)}"></div><div class="bp-in">${avatar(c.name,'xl')}<div class="bp-t"><h1>${esc(c.name)}</h1><div class="chips">${c.teams.map(n=>`<a class="chip link" href="#/v/team/${encodeURIComponent(n)}">${esc(n)}</a>`).join('')}${roleChips(same.find(p=>p.ref===c.ref)||roleBook()(c.name,c.teams[0]))}<span class="chip">${c.matches} ${c.matches===1?'match':'matches'}</span></div><div class="bp-acts">${c.shared?'':cardBtn(c.ref)}<button class="btn sm" data-act="vplayershare" data-name="${esc(c.ref)}">${icon('share')}Share</button></div></div></div></section>`;
 let body;
 if(tab==='overview')body=`<div class="stat-strip">${tile('Matches',c.matches)}${tile('Runs',b.runs||0)}${tile('Wickets',w.wkts||0)}${tile('Best score',b.inns?b.hs+(b.hsNo?'*':''):'–')}</div><div class="sect"><h2>Recent performances</h2></div>${logCard(c.log.slice(0,5))}`;
 else if(tab==='batting')body=batT||emptyCard('bat','No batting yet','This player has not batted in a published match.');
 else if(tab==='bowling')body=bowlT||emptyCard('ball','No bowling yet','This player has not bowled in a published match.');
 else body=`<div class="sect"><h2>Matches <span class="chip chip-xs">${c.log.length}</span></h2></div>${logCard(c.log)}`;
 return vback('Player',back)+banner()+banner_+`<div class="row c"><a class="btn" href="#/v/compare/${encodeURIComponent(c.ref)}">${icon('swap')}Compare with another player</a></div>`+tabs([['overview','Overview'],['batting','Batting'],['bowling','Bowling'],['matches','Matches']],tab,'vptab','fit stick')+`<div class="mt stack">${body}<p class="muted c">Based on the latest published matches.</p></div>`;
}
/* Two players side by side: #/v/compare/<player>|<player> */
export function compare(arg){
 if(loading())return vhead('Players','Compare players','','#/v/stats')+skelBoard();
 const [x,y]=String(arg||'').split('|'),a=x&&careerOf(snaps(),x,roster()),b=y&&careerOf(snaps(),y,roster()),ag=aggregate(snaps(),roster());
 const refs=[...new Map([...ag.allBat,...ag.allBowl].map(p=>[p.ref,p])).values()].sort((p,q)=>p.name.localeCompare(q.name)||p.team.localeCompare(q.team));
 const pick=(k,cur,l)=>`<label class="cmp-p"><span>${l}</span><select data-change="vcmp" data-k="${k}"><option value="">Choose a player</option>${refs.map(p=>`<option value="${esc(p.ref)}"${cur&&cur.ref===p.ref?' selected':''}>${esc(p.name)} · ${esc(p.team)}</option>`).join('')}</select></label>`;
 const table=a&&b?`<div class="vcard cmp"><table><thead><tr><th scope="col" data-no-i18n>${plink(a.ref,esc(a.name))}</th><th scope="col"><span class="sr">Measure</span></th><th scope="col" data-no-i18n>${plink(b.ref,esc(b.name))}</th></tr></thead><tbody>${compareRows(a,b).map(r=>`<tr><td class="${r.best==='a'?'win':''}">${esc(r.a)}</td><th scope="row">${r.label}</th><td class="${r.best==='b'?'win':''}">${esc(r.b)}</td></tr>`).join('')}</tbody></table></div><p class="muted c">The better figure is in gold. Based on published matches.</p>`:emptyCard('users','Choose two players','Their batting and bowling figures appear side by side.');
 return vhead('Players','Compare players','','#/v/stats')+banner()+`<div class="vcard cmp-pick">${pick(0,a,'First player')}${pick(1,b,'Second player')}</div><div class="mt">${table}</div>`;
}
export const season=id=>loading()?vhead('Season','Season','','#/v/tournaments')+skelBoard():vhead('Season archive',seasonPage(id).title,'','#/v/tournaments')+`<div class="mt">${seasonPage(id).html}</div>`;
export function sharePlayer(name){
 const c=careerOf(snaps(),name,roster());if(!c)return;
 const parts=[];if(c.bat.inns)parts.push(`${c.bat.runs} runs`+(c.bat.avg!=null?` · avg ${c.bat.avg}`:'')+(c.bat.sr!=null?` · SR ${c.bat.sr}`:''));if(c.bowl.inns)parts.push(`${c.bowl.wkts} wickets`+(c.bowl.econ!=null?` · econ ${c.bowl.econ}`:''));
 const text=`🏏 ${c.name} (${c.teams.join(', ')})\n${parts.join('\n')}\n⏱ As of ${stampStr(new Date())}\n🔗 See full stats: ${pubUrl('player',c.ref)}`;
 const sh=openSheet('Share player',`<pre class="sharebox">${esc(text)}</pre><div class="sheet-actions"><button class="btn primary" data-share>Share</button></div><details class="qr-d" open><summary>Show QR code</summary><div class="qr-box"></div><p class="muted c">Scan to open this player</p><p class="mini muted c">Tap the QR code to share it</p></details>`,{cls:'sm'});
 mountQr(sh.body.querySelector('.qr-box'),pubUrl('player',c.ref),{kind:'player',title:c.name,text,notice}).catch(()=>{});
 sh.body.querySelector('[data-share]').onclick=async()=>{if(navigator.share){try{await navigator.share({text})}catch{}return}try{await navigator.clipboard.writeText(text);notice('Copied — paste it anywhere','ok')}catch{notice('Could not share — select the text manually','bad')}};
}

export function rivalry(arg){
 const [a,b]=String(arg||'').split('~'),back='#/v/live';
 if(loading())return vhead('Rivalry','Rivalry','',back)+skelBoard();
 const r=rivalryOf(snaps(),a,b,roster());
 if(!a||!b||!r.played)return vhead('Rivalry',a&&b?`${a} vs ${b}`:'Rivalry','',back)+banner()+`<div class="vcard"><p class="muted pad">These teams have not played a finished match yet.</p></div>`;
 const tot=r.aWins+r.bWins+r.ties||1,pct=n=>Math.round(n*100/tot);
 const form=(t,f)=>`<div class="rv-form"><b>${esc(t)}</b><span>${f.map(x=>`<i class="rv-f ${x}" title="${x==='W'?'Won':x==='L'?'Lost':'Tied'}">${x}</i>`).join('')}</span></div>`;
 const meet=r.meetings.map(m=>`<a class="rv-m" href="#/v/match/${encodeURIComponent(m.id)}"><b>${esc(m.winner||'Tied')}</b><small>${esc(m.result)}</small>${icon('next')}</a>`).join('');
 const star=(ic,l,n,s,ref)=>`<div class="vcard rv-star"><span class="gl-i">${icon(ic)}</span><div><small>${l}</small>${plink(ref||n,`<b>${esc(n)}</b>`)}<em>${esc(s)}</em></div></div>`;
 return vhead('Rivalry',`${a} vs ${b}`,`${r.played} meeting${r.played>1?'s':''}`,back)+banner()+`
 <div class="vcard rv-hero"><div class="rv-side"><strong>${r.aWins}</strong><span>${esc(a)}</span></div><div class="rv-mid"><small>${r.ties?`${r.ties} tied`:'vs'}</small></div><div class="rv-side"><strong>${r.bWins}</strong><span>${esc(b)}</span></div>
  <div class="rv-bar" role="img" aria-label="${esc(a)} ${r.aWins} wins, ${esc(b)} ${r.bWins} wins"><i class="a" style="width:${pct(r.aWins)}%"></i><i class="t" style="width:${pct(r.ties)}%"></i><i class="b" style="width:${pct(r.bWins)}%"></i></div></div>
 <div class="vcard rv-share"><button type="button" class="btn primary" data-act="vsshare" data-a="${esc(a)}" data-b="${esc(b)}">Share rivalry card</button></div>
 <div class="vcard"><h3 class="pl-h">Recent form</h3>${form(a,r.formA)}${form(b,r.formB)}</div>
 <div class="grid2">${r.topBat?star('bat','Top run-scorer in this rivalry',r.topBat.name,`${r.topBat.runs} runs · ${r.topBat.team}`,r.topBat.ref):''}${r.topBowl?star('ball','Top wicket-taker in this rivalry',r.topBowl.name,`${r.topBowl.wkts} wickets · ${r.topBowl.team}`,r.topBowl.ref):''}</div>
 <div class="vcard"><h3 class="pl-h">Last meetings</h3><div class="rv-list">${meet}</div></div>`;
}
/* ---------- TEAMS · PLAYERS · TOURNAMENTS (public, view-only) ----------
   Built only from what viewers can already read: published match snapshots + the published schedule.
   Nothing here edits anything, and no private league data (phones, e-mails, owners) is ever involved. */
const vbar=(tabsHtml,h1)=>`<div class="vbar"><h1>${esc(h1)}</h1>${tabsHtml}${vpill()}</div>`;
const bUp=u=>String(u.tournament||'').split(' · ')[0].trim();
const FRIENDLY='Friendly matches';

function leagueModel(){
 const rows=snaps(),up=upcomingItems(),squad=roster(),agg=aggregate(rows,squad),who=peopleIndex(rows,squad),rec=new Map(agg.teams.map(t=>[t.name,t]));
 const teams=new Map(),T=n=>{n=String(n||'').trim();if(!n||isPlace(n))return null;if(!teams.has(n))teams.set(n,{name:n,logo:'',players:new Set(),matches:[],upcoming:[],tours:new Set()});return teams.get(n)};
 for(const x of rows){const s=x.snap;
  [[s.teamA,s.teamALogo,'a'],[s.teamB,s.teamBLogo,'b']].forEach(([n,lg,k])=>{const t=T(n);if(!t)return;
   if(lg&&!t.logo)t.logo=lg;t.matches.push(x);t.tours.add(s.tournament||FRIENDLY);
   (s.squads?.[k]||[]).forEach(p=>p&&t.players.add(p));(s.xi?.[k]?.names||[]).forEach(p=>p&&t.players.add(p))});
  for(const inn of s.innings){const bt=T(inn.batting),bw=T(inn.bowling);
   inn.batters.forEach(b=>b.name&&bt&&bt.players.add(b.name));inn.bowlers.forEach(b=>b.name&&bw&&bw.players.add(b.name))}
 }
 for(const st of S.pub.schedule?.teams||[]){const t=T(st.name);if(t&&st.logo&&!t.logo)t.logo=st.logo;if(t)st.players.forEach(p=>p&&t.players.add(p))}
 for(const u of up)[[u.home,u.homeLogo],[u.away,u.awayLogo]].forEach(([n,lg])=>{const t=T(n);if(!t)return;if(lg&&!t.logo)t.logo=lg;t.upcoming.push(u);t.tours.add(bUp(u)||FRIENDLY)});
 const bat=new Map(agg.allBat.map(b=>[b.key,b])),bowl=new Map(agg.allBowl.map(b=>[b.key,b])),roles=roleBook();
 const row=(n,team)=>{const key=who.key(n,team);return{key,ref:who.ref(n,key),name:n,team,...roles(n,team),runs:bat.get(key)?.runs||0,wkts:bowl.get(key)?.wickets||0,played:bat.has(key)||bowl.has(key)}};
 const list=[...teams.values()].map(t=>({...t,players:[...t.players],live:t.matches.some(x=>isLive(x.snap)),rec:rec.get(t.name)||{played:0,won:0,lost:0,tied:0,runs:0,rr:0}})).sort((a,b)=>b.rec.won-a.rec.won||a.name.localeCompare(b.name));
 const seen=new Set(),players=[];
 /* one card per person. A shared name that no squad or scorecard ties to a person (an old match squad) has its people listed already. */
 for(const t of list)for(const n of t.players){const p=row(n,t.name);if(seen.has(p.key)||!p.key.includes('|')&&p.key.startsWith('n:')&&who.shared(n))continue;seen.add(p.key);players.push(p)}
 players.sort((a,b)=>b.runs-a.runs||b.wkts-a.wkts||a.name.localeCompare(b.name));
 return {teams:list,by:new Map(list.map(t=>[t.name,t])),players,row};
}
const pStat=p=>[p.runs?`${p.runs} runs`:'',p.wkts?`${p.wkts} wkts`:''].filter(Boolean).join(' · ')||(p.played?'–':'');
const emptyCard=(ic,h,p)=>`<div class="vcard idle"><div class="idle-ball">${icon(ic)}</div><h3>${h}</h3><p class="muted">${p}</p></div>`;

/* last five finished results, newest first: W / L / T (same chips the admin team cards use) */
const formOf=t=>t.matches.filter(x=>isDone(x.snap)).sort((a,b)=>(Date.parse(b.updatedAt)||0)-(Date.parse(a.updatedAt)||0)).slice(0,5).map(x=>x.snap.winner?(x.snap.winner===t.name?'W':'L'):'T');
const winPct=r=>r.played?Math.round(r.won*100/r.played):0;
/* Same markup (and CSS) as the admin Teams / Players pages, so both sides look and behave alike. */
const vSearch=ph=>`<label class="pdir-search">${icon('search')}<input class="search" data-input="vq" type="search" placeholder="${ph}" value="${esc(S.pub.q||'')}" aria-label="${ph}" maxlength="60" autocomplete="off"></label>`;
const vPlayerCard=(p,i)=>`<a class="pcd" href="#/v/player/${encodeURIComponent(p.ref)}" style="--h:${hueOf(p.name)};--i:${Math.min(i,12)}" aria-label="${esc([p.name,...roleText(p),p.team].join(', '))}"><div class="pcd-h">${avatar(p.name,'lg')}<div class="pcd-id"><b class="pcd-n">${esc(p.name)}</b><span class="pcd-t"><i></i>${esc(p.team)}</span></div>${icon('next','pcd-go')}</div>${p.role||p.tag?`<div class="pcd-tags">${roleChips(p)}</div>`:''}${p.played?`<div class="pcd-s"><span><b>${p.runs}</b><small>Runs</small></span><span><b>${p.wkts}</b><small>Wkts</small></span></div>`:`<div class="pcd-new">${icon('clock','chip-sm-ic')}Yet to play a match</div>`}</a>`;

export function teams(){
 const tb=(a)=>tabs([['teams','Teams'],['players','Players']],a,'vbtab','fit');
 if(loading())return vbar(tb('teams'),'Teams & players')+`<div class="mt">${skelSquad(4)}</div>`;
 const m=leagueModel(),tab=S.pub.bTab==='players'?'players':'teams',q=String(S.pub.q||'').trim().toLowerCase();
 const tc=t=>{const r=t.rec,pl=t.players.length;
  return `<a class="tcard card" href="#/v/team/${encodeURIComponent(t.name)}"><div class="tc-h">${teamAvatar(t.name,'xl',t.logo)}<div><b>${esc(t.name)}</b><small>${pl} player${pl===1?'':'s'}${t.live?' · <span class="chip live chip-xs">LIVE</span>':''}</small></div></div><div class="tc-rec"><strong>${r.won}<i>–</i>${r.lost}</strong><small>${winPct(r)}% win · ${r.played} played</small></div>${formChips(formOf(t))}</a>`};
 let body;
 if(tab==='teams')body=m.teams.length?`<div class="grid3 tgrid">${m.teams.map(tc).join('')}</div>`:emptyCard('users','No teams yet','Teams appear here once the league publishes them.');
 else{
  const shown=m.players.filter(p=>!q||p.name.toLowerCase().includes(q)||p.team.toLowerCase().includes(q)||roleText(p).some(r=>r.toLowerCase().includes(q))).sort((a,b)=>a.name.localeCompare(b.name));
  body=`<section class="pdir"><div class="pdir-top"><div><span class="eyebrow">Everyone in the league</span><h2>Players <span class="chip chip-xs">${shown.length}${shown.length!==m.players.length?` / ${m.players.length}`:''}</span></h2></div>${vSearch('Search name, team or role')}</div>`
   +(!m.players.length?emptyCard('users','No players yet','Players appear here once squads or scorecards are published.')
    :!shown.length?emptyCard('search','No players match','Try a different name or team.')
    :`<div class="pdir-grid">${shown.map(vPlayerCard).join('')}</div>`)+`</section>`;
 }
 return vbar(tb(tab),'Teams & players')+banner()+`<div class="mt">${body}</div>`;
}

export function team(name){
 const back='#/v/teams';
 if(loading())return vback('Team',back)+skelBoard();
 const m=leagueModel(),t=m.by.get(name);
 if(!t)return vhead('Team',name&&name.length<60?name:'Team not found','',back)+banner()+`<div class="mt">${emptyCard('users','Team not found','It may not have any published matches yet.')}</div>`;
 const tab=['overview','squad','stats'].includes(S.pub.teamTab)?S.pub.teamTab:'overview',r=t.rec,f=formOf(t);
 const squad=t.players.map(n=>m.row(n,t.name)).sort((a,b)=>b.runs+b.wkts*20-a.runs-a.wkts*20||a.name.localeCompare(b.name));
 const bestBat=squad.filter(p=>p.runs>0).sort((a,b)=>b.runs-a.runs)[0],bestBowl=squad.filter(p=>p.wkts>0).sort((a,b)=>b.wkts-a.wkts)[0];
 const star=(k,p,v,u)=>p?`<a class="perf card" href="#/v/player/${encodeURIComponent(p.ref)}"><span class="eyebrow">${k}</span><div class="pf-main">${avatar(p.name,'lg')}<div><b>${esc(p.name)}</b><small>${esc(t.name)}</small></div><strong>${v}<em>${u}</em></strong></div></a>`:'';
 const opp=s=>s.teamA===name?s.teamB:s.teamA,sc=s=>{const i=inningsOf(s,name);return i?`${i.runs}/${i.wickets}`:''};
 const mr=x=>{const s=x.snap,live=isLive(s);return `<a class="vli" href="#/v/match/${esc(x.id)}"><span class="vli-m"><b>vs ${esc(opp(s))}</b><small>${esc(live?'Live now':isDone(s)?(s.result||'Completed'):'Not started')}</small></span><span class="vli-r">${live?'<span class="chip live">LIVE</span>':esc(sc(s))}</span>${icon('next','chev')}</a>`};
 const ur=u=>`<div class="vli"><span class="vli-m"><b>vs ${esc(u.home===name?u.away:u.home)}</b><small>${esc([vfxDate(u.startsAt,true)||'Date TBD',u.venue].filter(Boolean).join(' · '))}</small></span></div>`;
 const banner_=`<section class="banner-p card">${vqr('team',t.name,t.name,1)}<div class="bp-bg" style="--h:${hueOf(t.name)}"></div><div class="bp-in">${teamAvatar(t.name,'xxl',t.logo)}<div class="bp-t"><h1>${esc(t.name)}</h1><div class="chips"><span class="chip">${t.players.length} players</span><span class="chip">${r.played} matches</span>${formChips(f)}</div></div></div></section>`;
 let body;
 if(tab==='overview'){
  const ms=t.matches.slice(0,12);
  body=`<div class="stat-strip">${tile('Played',r.played)}${tile('Won',r.won)}${tile('Lost',r.lost)}${tile('Tied',r.tied)}</div>`
   +((bestBat||bestBowl)?`<div class="grid2">${star('Top batter',bestBat,bestBat?.runs,'runs')}${star('Top bowler',bestBowl,bestBowl?.wkts,'wkts')}</div>`:'')
   +(t.upcoming.length?`<div class="sect"><h2>Upcoming <span class="chip chip-xs">${t.upcoming.length}</span></h2></div><div class="vcard vflist">${t.upcoming.map(ur).join('')}</div>`:'')
   +(ms.length?`<div class="sect"><h2>Matches <span class="chip chip-xs">${t.matches.length}</span></h2></div><div class="vcard vflist">${ms.map(mr).join('')}</div>`:'');
 }else if(tab==='squad'){
  body=`<div class="row between"><h2>Squad <span class="chip chip-xs">${squad.length}</span></h2></div>`
   +(squad.length?`<div class="pdir-grid sq-grid">${squad.map(vPlayerCard).join('')}</div>`:emptyCard('users','No squad yet','Players appear once a squad or scorecard is published.'));
 }else{
  body=`<div class="card"><h3>Record</h3><div class="tiles2">${tile('Win rate',winPct(r)+'%')}${tile('Runs scored',r.runs||0)}${tile('Net run rate',r.rr?(r.rr>=0?'+':'')+r.rr.toFixed(2):'—')}${tile('Matches',r.played)}</div></div>`;
 }
 return vback('Team',back)+banner()+banner_+tabs([['overview','Overview'],['squad','Squad'],['stats','Stats']],tab,'vtmtab','fit stick')+`<div class="mt stack">${body}</div>`;
}

function tourModel(){
 const rows=snaps(),up=upcomingItems(),map=new Map(),G=n=>{n=String(n||'').trim()||FRIENDLY;if(!map.has(n))map.set(n,{name:n,rows:[],up:[],teams:new Set(),at:0});return map.get(n)};
 for(const x of rows){const g=G(x.snap.tournament);g.rows.push(x);g.teams.add(x.snap.teamA);g.teams.add(x.snap.teamB);g.at=Math.max(g.at,Date.parse(x.updatedAt)||0)}
 for(const u of up){const g=G(bUp(u));g.up.push(u);g.teams.add(u.home);g.teams.add(u.away)}
 for(const st of S.pub.schedule?.tournaments||[]){const g=G(st.name);st.groups.forEach(gr=>gr.teams.forEach(n=>g.teams.add(n)))}
 const list=[...map.values()].map(g=>({...g,teams:[...g.teams].filter(n=>n&&!isPlace(n)),live:g.rows.filter(x=>isLive(x.snap)).length,done:g.rows.filter(x=>isDone(x.snap)).length}));
 list.sort((a,b)=>(b.live>0)-(a.live>0)||(a.name===FRIENDLY)-(b.name===FRIENDLY)||b.at-a.at);
 return {list,by:new Map(list.map(g=>[g.name,g]))};
}
export function tournaments(){
 if(loading())return vbar('','Tournaments')+`<div class="mt">${skelBoard()}</div>`;
 const {list}=tourModel();
 const row=g=>{const bits=[g.live?`${g.live} live`:'',g.done?`${g.done} played`:'',g.up.length?`${g.up.length} upcoming`:''].filter(Boolean).join(' · ');
  return `<a class="vli vtour" href="#/v/tournament/${encodeURIComponent(g.name)}"><span class="vtour-ic">${icon('trophy')}</span><span class="vli-m"><b>${esc(g.name)}</b><small>${g.teams.length} team${g.teams.length===1?'':'s'}${bits?' · '+esc(bits):''}</small></span>${g.live?'<span class="chip live">LIVE</span>':''}${icon('next','chev')}</a>`};
 return vbar('','Tournaments')+banner()+`<div class="mt">${list.length?`<div class="vcard vflist">${list.map(row).join('')}</div>`:emptyCard('trophy','No tournaments yet','Tournaments appear here once matches or fixtures are published.')}${seasonsBlock()}</div>`;
}

const planOf=n=>(S.pub.schedule?.tournaments||[]).find(x=>x.name===n);
const chancesBtn=g=>planOf(g.name)?.left?.length?`<div class="row c"><button class="btn" data-act="vchances" data-t="${esc(g.name)}">${icon('chart')}Qualification chances</button></div>`:'';
/* what openChances() needs, from published matches and the published list of matches left */
export function chancesOf(tname){
 const g=tourModel().by.get(tname),pl=planOf(tname);if(!g||!pl)return null;
 const P=pl.points||{},part=(rows,names,label)=>{const set=names.length?new Set(names):null,left=pl.left.filter(([a,b])=>!set||set.has(a)&&set.has(b)),all=set?names:[...new Set(left.flat())];
  const t=pointsTable(rows,all,{walkovers:pl.wo}).map(z=>({id:z.name,name:z.name,p:z.p,w:z.w,l:z.l,t:z.t,nr:z.nr,pts:z.w*(P.win??2)+z.t*(P.tie??1)+z.nr*(P.noResult??1),for:z.rf,against:z.ra,ballsFor:z.of*6,ballsAgainst:z.oa*6,bp:6,nrr:z.nrr}));
  return{name:label,rows:t,left,spots:pl.spots||Math.max(1,Math.min(4,Math.floor(t.length/2)))}};
 return{title:tname,points:P,order:pl.order,groups:pl.groups.length?pl.groups.map(x=>{const set=new Set(x.teams);return part(g.rows.filter(r=>set.has(r.snap.teamA)&&set.has(r.snap.teamB)),x.teams,x.name)}):[part(g.rows,[],'')]};
}
/* Points table(s) of one tournament: one table per group when groups are published, else a single table. */
function pointsBody(g,sg){
  const pl=planOf(g.name),wo=pl?.wo||[],P=pl?.points||{},pw=P.win??2,pt=P.tie??1,pn=P.noResult??1;
  const heads=['Team','P','W','L','Pts','NRR'],line=(r,k)=>[`<span class="vt-n"><em>${k+1}</em><a class="plink" href="#/v/team/${encodeURIComponent(r.name)}"><b>${shortOnPhone(r.name)}</b></a></span>`,r.p,r.w,r.l,`<b>${r.pts}</b>`,(r.nrr>=0?'+':'')+r.nrr.toFixed(2)],
   one=(rows,names)=>`<div class="vcard vtable">${tbl(heads,pointsTable(rows,names,{points:P,walkovers:wo}).map(line),'vtbl vpts')}</div>`;
  /* Group-wise: one table per group (a match counts for a group only when both teams belong to it, and knockout games are left out by the table itself). */
  return (sg.length?sg.map(gr=>{const set=new Set(gr.teams);return `<h3 class="pl-h">${esc(gr.name)}</h3>${one(g.rows.filter(x=>set.has(x.snap.teamA)&&set.has(x.snap.teamB)),gr.teams)}`}).join(''):one(g.rows,[]))
   +(wo.length?`<p class="muted c">${wo.map(([w,l])=>`Walkover: ${esc(w)} beat ${esc(l)}`).join('<br>')}</p>`:'')
   +chancesBtn(g)+`<p class="muted c">${pt===pn?`Win ${pw} · tie or no result ${pt}`:`Win ${pw} · tie ${pt} · no result ${pn}`} · ties broken by wins, then net run rate · from published matches.</p>`;
}
export function tournament(name){
 const back='#/v/tournaments';
 if(loading())return vhead('Tournament','Tournament','',back)+skelBoard();
 const g=tourModel().by.get(name);
 if(!g)return vhead('Tournament',name&&name.length<80?name:'Not found','',back)+banner()+`<div class="mt">${emptyCard('trophy','Tournament not found','It may not have any published matches yet.')}</div>`;
 const sg=(S.pub.schedule?.tournaments||[]).find(x=>x.name===g.name)?.groups||[],hasTable=g.name!==FRIENDLY&&(g.done>0||sg.length>0),tab=hasTable&&S.pub.tTab!=='matches'?'table':'matches';
 const fav=followed(),lv=g.rows.filter(x=>isLive(x.snap)),dn=g.rows.filter(x=>isDone(x.snap));
 const grid=cards=>`<div class="lgrid">${cards.join('')}</div>`;
 const sect=(h,cards)=>cards.length?`<h3 class="pl-h">${h}</h3>${grid(cards)}`:'';
 let body;
 if(tab==='table'){
  body=pointsBody(g,sg);
 }else body=sect('Live',favFirst(lv,x=>[x.snap.teamA,x.snap.teamB],fav).map(liveCard))+(g.up.length?`<h3 class="pl-h">Upcoming</h3>${dayList(g.up)}`:'')+sect('Completed',favFirst(dn,x=>[x.snap.teamA,x.snap.teamB],fav).map(resultCard))
  ||emptyCard('trophy','No matches yet','Fixtures and results appear here as they are published.');
 return vhead('Tournament',g.name,`${g.teams.length} teams · ${g.rows.length+g.up.length} matches`,back)+banner()
  +`<div class="mt">${hasTable?tabs([['table','Points table'],['matches','Matches']],tab,'vttab','fit'):''}${body}</div>`;
}

/* the gallery of every LED animation and sound (led-lab.js fills it) */
const ledlab=()=>'<div class="ledlab" data-ledlab><p class="muted">Loading…</p></div>';
export const PAGES={ledlab,compare,season,fixture,led,live,recent,upcoming,stats,match,player,rivalry,teams,team,tournaments,tournament};
export const TITLES={compare:'Compare players',season:'Season archive',fixture:'Match',led:'Scoreboard',ledlab:'LED show',live:'Live scores',recent:'Recent matches',upcoming:'Upcoming fixtures',stats:'Statistics',match:'Match',player:'Player',rivalry:'Rivalry',teams:'Teams & Players',team:'Team',tournaments:'Tournaments',tournament:'Tournament'};

/* In-place update used by polling: rolls slide to the new value, changed blocks swap, and cards flash on gains / wickets. */
export function patch(page,arg,prev){
 const root=document.getElementById('view'),tmp=document.createElement('div');tmp.innerHTML=PAGES[page](arg);
 const K='[data-k]:not([data-act])',olds=[...root.querySelectorAll(K)],news=[...tmp.querySelectorAll(K)];      // a button's data-k is its argument, not a block of the page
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
