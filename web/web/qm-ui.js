/* qm-ui.js — Qwick Match 2.0 rendering: bento match card, skeletons, empty states, toss coin, QR. Strings only; no network. */
import qrcode from 'qrcode-generator';
import {esc,icon,avatar} from './util.js';
import {countdown,shortWhen} from './qm-time.js';
import {fullStr} from './dt.js';
import {tossView} from './qm-toss.js';
import {summarizeRules,normalizeRules} from './qm-config.js';
import {officials,shortName,TIERS} from './qm-claim.js';

const pill=(tone,text,{urgent=false}={})=>`<span class="qm-pill" data-tone="${tone}"${urgent?' data-urgent':''}><i></i>${esc(text)}</span>`;

export function skeletonCards(n=2){return `<div class="qm-grid" aria-busy="true" aria-label="Loading matches">${Array.from({length:n},()=>`<div class="qm-skel"><i class="s"></i><i class="b"></i><i></i><i class="s"></i></div>`).join('')}</div>`}

const EMPTY={
 assigned:['No matches assigned yet','When a team or Coordinator names you as scorer, the match shows up here.'],
 queue:['No open matches right now','Matches that need a scorer appear here. Check back, or ask a Coordinator for an invite link.'],
 requests:['No pending requests','Scorer claims that need your approval show up here.']};
export const emptyState=(kind,cta='')=>{const [t,m]=EMPTY[kind]||EMPTY.assigned;return `<div class="qm-empty"><div class="eic">${icon('ball')}</div><h3>${esc(t)}</h3><p class="muted">${esc(m)}</p>${cta}</div>`};

const teamName=(row,side)=>side==='a'?(row.team_a||row.setup?.battingFirst?.name||'Team A'):(row.team_b||row.setup?.bowlingFirst?.name||'Team B');

/* One match as a bento card. `row` is a phccl_my_assigned_matches row. */
export function matchCard(row,{now=Date.now(),here=false,logoFor=()=>''}={}){
 const id=esc(row.match_id),a=teamName(row,'a'),b=teamName(row,'b');
 const c=countdown(row.scheduled_at,now),tv=tossView(row.toss,now,{a,b});
 const broken=row.setup_ok===false;
 const rules=(()=>{try{return row.rules&&Object.keys(row.rules).length?summarizeRules({overs:row.overs||10,...row.rules}):`${row.overs||'?'} overs`}catch{return `${row.overs||'?'} overs`}})();
 const off=officials({scorer_email:row.my_slot==='primary'?'you@':row.other_scorer_email,backup_email:row.my_slot==='backup'?'you@':row.other_scorer_email});
 const steps=[['Time',!!row.scheduled_at],['Toss',['done','auto'].includes(tv.key)],['Backup',!!row.other_scorer_email]],got=steps.filter(x=>x[1]).length;
 const ready=`<div class="qm-ready" role="group" aria-label="Match readiness: ${got} of 3 ready">${steps.map(([l,ok])=>`<span class="qm-rs" data-ok="${ok?1:0}"><i aria-hidden="true"></i>${esc(l)}</span>`).join('')}</div>`;
 const crest=(n)=>avatar(n,'sm qm-av',logoFor(n)||'');
 const tone=broken?'danger':tv.tone==='warn'?'warn':'';
 const status=broken?pill('danger','Needs repair'):row.status==='live'?pill('acc','Live'):c.started?pill('warn',c.text,{urgent:true}):c.text?pill(c.urgent?'warn':'dim',c.text,{urgent:c.urgent}):pill('dim','Not scheduled');
 const when=row.scheduled_at?shortWhen(row.scheduled_at,now):'No time set';
 const primary=broken
  ?`<button class="btn primary" data-act="repairsetup" data-id="${id}">${icon('edit')}Fix team details</button>`
  :`<button class="btn primary" data-act="startassigned" data-id="${id}">${icon('zap')}${here?'Open':'Start scoring'}</button>`;
 const tossBtn=!broken&&['pending','overdue','choosing'].includes(tv.key)?`<button class="btn" data-act="tossopen" data-id="${id}">${icon('swap')}Toss</button>`:'';
 return `<article class="qm-card" data-tone="${tone}" data-live="${row.status==='live'?1:0}" data-qm="${id}" aria-label="${esc(a)} versus ${esc(b)}">
  <div class="qm-top"><span class="qm-eyebrow">${esc(row.tournament_id||'Friendly')} · ${esc(row.my_slot==='backup'?'You are backup':'You score')}</span>${status}</div>
  <div class="qm-teams"><div class="qm-team">${crest(a)}<b>${esc(a)}</b><small>Team A</small></div><span class="qm-vs">VS</span><div class="qm-team">${crest(b)}<b>${esc(b)}</b><small>Team B</small></div></div>
  ${broken?'':ready}
  <div class="qm-bento">
   <div class="qm-cell"><span>When</span><b>${esc(when)}</b>${row.setup?.venue?`<small>${esc(row.setup.venue)}</small>`:''}</div>
   <div class="qm-cell"><span>Toss</span><b>${esc(tv.label)}</b><small>${esc(tv.sub)}</small></div>
   <div class="qm-cell"><span>Scorers</span><b>${esc(row.my_slot==='backup'?'Backup (you)':'Primary (you)')}</b><small>${row.other_scorer_email?esc((row.my_slot==='backup'?'Primary: ':'Backup: ')+shortName(row.other_scorer_email)):'No backup yet'}</small></div>
   <div class="qm-cell"><span>Rules</span><b>${esc(String(row.overs||'?'))} overs</b><small>${esc(rules)}</small></div>
  </div>
  ${broken?`<p class="qm-note">This match was saved without team names, so it can't be scored yet. Fix it once and it opens normally.</p>`:''}
  ${row.locked_elsewhere?`<p class="qm-note">${icon('lock')} Being scored on another device.</p>`:''}
  ${row.control_requested?`<p class="qm-note">${icon('info')} The backup scorer asked for control.</p>`:''}
  <div class="qm-actions">${primary}${tossBtn}<button class="btn" data-act="matchsettings" data-id="${id}">${icon('settings')}Settings</button></div>
 </article>`;
}

export const assignedSection=(rows,{loading=false,now=Date.now(),localIds=new Set(),logoFor}={})=>{
 const head=`<h3>${icon('check')} Matches assigned to you</h3>`;
 if(loading)return `<section class="card assigned-card">${head}${skeletonCards(1)}</section>`;
 if(!rows.length)return '';
 return `<section class="card assigned-card" data-qm-section>${head}<p class="muted">Only you (and your backup) can score these.</p><div class="qm-grid">${rows.map(r=>matchCard(r,{now,here:localIds.has(r.match_id),logoFor})).join('')}</div></section>`;
};

/* Open-scorer queue row */
export function queueCard(r,cta,now=Date.now()){
 const id=esc(r.match_id),c=countdown(r.scheduled_at,now);
 return `<article class="qm-card"><div class="qm-top"><span class="qm-eyebrow">${esc(r.tournament_id||'Open match')}</span>${c.text?pill(c.urgent?'warn':'dim',c.text):pill('dim','No time set')}</div>
  <div class="qm-teams"><div class="qm-team">${avatar(r.team_a||'Team A','sm qm-av')}<b>${esc(r.team_a||'Team A')}</b></div><span class="qm-vs">VS</span><div class="qm-team">${avatar(r.team_b||'Team B','sm qm-av')}<b>${esc(r.team_b||'Team B')}</b></div></div>
  <div class="qm-bento"><div class="qm-cell"><span>Format</span><b>${esc(String(r.overs||'?'))} overs</b></div><div class="qm-cell"><span>When</span><b>${esc(r.scheduled_at?shortWhen(r.scheduled_at,now):'Flexible')}</b></div></div>
  ${cta.why?`<p class="qm-note">${esc(cta.why)}</p>`:''}
  ${cta.kind==='claim'||cta.kind==='request'?`<div class="qm-actions"><button class="btn primary" data-act="claimopen" data-id="${id}">${icon('zap')}${esc(cta.label)}</button></div>`:`<div class="qm-actions"><button class="btn" disabled>${esc(cta.label)}</button></div>`}</article>`;
}
export const tierBadge=t=>{const x=TIERS[t]||TIERS.probation;return pill(x.tone,x.label)};

/* animated coin; state: idle | flip | flip-t | heads | tails | void */
export const coinHtml=(state='idle',{heads='H',tails='T'}={})=>`<div class="qm-coin-stage"><div class="qm-coin" data-state="${esc(state)}" role="img" aria-label="Coin"><div class="h">${esc(heads)}</div><div class="t">${esc(tails)}</div></div></div>`;

/* QR → inline svg (client side; the link never leaves the device) */
export function qrMatrix(text){
 const q=qrcode(0,'M');q.addData(String(text));q.make();
 const n=q.getModuleCount();return {n,dark:(r,c)=>q.isDark(r,c)};
}
export function qrSvg(text){
 const {n,dark}=qrMatrix(text),cell=4,m=2,size=(n+m*2)*cell;let d='';
 for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(dark(r,c))d+=`M${(c+m)*cell} ${(r+m)*cell}h${cell}v${cell}h-${cell}z`;
 return `<div class="qm-qr"><svg viewBox="0 0 ${size} ${size}" role="img" aria-label="QR code"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg></div>`;
}

/* timeline of toss history for a server toss row */
export function tossTimeline(row,names){
 const tv=tossView(row,Date.now(),names),items=[];
 if(row?.opens_at)items.push(['',`Window opens`,fullStr(row.opens_at)]);
 if(row?.winner_side)items.push(['ok',`${names[row.winner_side]} won the toss`,row.coin?`Coin: ${row.coin}`:'']);
 if(row?.elected)items.push([row.state==='auto'?'auto':'ok',row.state==='auto'?'Auto-toss executed':'Choice made',`${names[row.winner_side]} chose to ${row.elected}`+(row.note?` — ${row.note}`:'')]);
 if(!items.length)items.push(['',tv.label,tv.sub]);
 return `<ul class="qm-timeline">${items.map(([c,t,s])=>`<li class="${c}"><div><b>${esc(t)}</b>${s?`<small>${esc(s)}</small>`:''}</div></li>`).join('')}</ul>`;
}
export {normalizeRules};
