/* Reusable view components (return HTML strings; every dynamic value is escaped). */
import {esc,icon,avatar,oversStr,fx} from './util.js';
import {S,name} from './state.js';
import {project,isFinal,isNR} from './engine.js';
import {outcome,resultText,chase} from './insights.js';
import {ballFace} from './snapshot.js';

export const tabs=(items,active,act,cls='')=>`<div class="seg${cls?' '+cls:''}" role="tablist"${cls.includes('fit')?` style="--n:${items.length}"`:''}>${items.map(([k,l])=>`<button role="tab" tabindex="${k===active?'0':'-1'}" aria-selected="${k===active}" class="${k===active?'on':''}" data-act="${act}" data-v="${esc(k)}">${esc(l)}</button>`).join('')}</div>`;

/* WAI-ARIA tablist keyboard behavior for every shared tab strip. */
if(typeof document!=='undefined'){
 document.addEventListener('click',e=>{const t=e.target.closest('[role="tab"]');if(!t)return;const list=t.closest('[role="tablist"]');list?.querySelectorAll('[role="tab"]').forEach(x=>x.setAttribute('tabindex',x===t?'0':'-1'))});
 document.addEventListener('keydown',e=>{const t=e.target.closest?.('[role="tab"]');if(!t||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;const list=t.closest('[role="tablist"]');const els=list?[...list.querySelectorAll('[role="tab"]:not([disabled])')]:[];if(!els.length)return;let i=els.indexOf(t);if(e.key==='ArrowLeft')i=(i-1+els.length)%els.length;else if(e.key==='ArrowRight')i=(i+1)%els.length;else i=e.key==='Home'?0:els.length-1;e.preventDefault();els.forEach((x,n)=>x.setAttribute('tabindex',n===i?'0':'-1'));els[i].focus();els[i].click()});
}
export const tile=(l,v,s='')=>`<div class="tile"><span class="tl">${esc(l)}</span><b class="tv">${esc(v)}</b>${s?`<small>${esc(s)}</small>`:''}</div>`;
export const head=(title,{back='',actions='',sub='',eyebrow=''}={})=>`<div class="phead">${back?`<a class="icon-btn" href="${back}" aria-label="Back">${icon('back')}</a>`:''}<div class="pt">${eyebrow?`<span class="eyebrow">${esc(eyebrow)}</span>`:''}<h1>${esc(title)}</h1>${sub?`<p class="muted">${esc(sub)}</p>`:''}</div><div class="pactions">${actions}</div></div>`;
export const empty=(title,msg,cta='')=>`<div class="card emptycard"><div class="eic">${icon('ball')}</div><h3>${esc(title)}</h3><p class="muted">${esc(msg)}</p>${cta?`<div class="row c">${cta}</div>`:''}</div>`;
export const tbl=(heads,rows,cls='')=>`<div class="tscroll"><table class="tbl ${cls}"><thead><tr>${heads.map((h,i)=>`<th${i?' class="n"':''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((c,i)=>`<td${i?' class="n"':''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
export const pl=id=>`<a class="pl" href="#/player/${esc(id)}">${esc(name(id))}</a>`;
export const tl=id=>`<a class="pl" href="#/team/${esc(id)}">${esc(name(id))}</a>`;
export function av(id,cls=''){
 const p=S.db.players.find(x=>x.id===id);if(p)return avatar(p.name,cls,p.photo||'');
 const t=S.db.teams.find(x=>x.id===id);if(t)return avatar(t.name,cls,t.logo||'');
 return avatar(name(id),cls);
}
export const formChips=f=>`<span class="form">${f.map(r=>`<i class="fc ${r}" title="${r==='W'?'Won':r==='L'?'Lost':'Tied'}">${r}</i>`).join('')||'<small class="muted">No results yet</small>'}</span>`;

export function dismissal(kind,{bowlerId,fielderId,assistId}={}){
 const f=fielderId?name(fielderId):'',b=bowlerId?name(bowlerId):'';
 switch(kind){case'bowled':return `b ${b}`;case'caught':return f&&f===b?`c & b ${b}`:`c ${f} b ${b}`;case'lbw':return `lbw b ${b}`;case'stumped':return `st ${f} b ${b}`;
  case'run_out':return `run out (${f}${assistId?'/'+name(assistId):''})`;case'hit_wicket':return `hit wicket b ${b}`;case'retired_out':return 'retired out';case'timed_out':return 'timed out';case'obstructing':return 'obstructing the field';case'handled_ball':return 'handled the ball';case'hit_twice':return 'hit the ball twice';default:return String(kind||'')}
}
export function ballChip(e){
 const f=ballFace({bat:e.bat,ot:e.overthrow||0,wide:e.wide,noBall:e.noBall,bye:e.bye,legBye:e.legBye,wicket:e.wicket});
 return `<span class="ball ${f.c}"><i>${esc(f.t)}</i></span>`;
}
const BK=['bowled','caught','lbw','stumped','hit_wicket'];
export function ballText(e){
 const b=name(e.bowlerId),s=name(e.strikerId),n=(x,w)=>`${x} ${w}${x===1?'':'s'}`;let d;
 if(e.wicket){const w=e.wicket;d=`OUT! ${name(w.playerId)} ${dismissal(w.kind,{bowlerId:BK.includes(w.kind)?e.bowlerId:null,fielderId:w.fielderId,assistId:w.assistId})}`}
 else if(e.wide)d=e.wide>1?`wide, ${n(e.wide-1,'extra run')}`:'wide';
 else if(e.noBall)d=`no ball${e.bat?`, ${n(e.bat,'run')} off the bat`:''}${e.bye?`, ${n(e.bye,'bye')}`:''}${e.legBye?`, ${n(e.legBye,'leg bye')}`:''}`;
 else if(e.bye)d=n(e.bye,'bye');else if(e.legBye)d=n(e.legBye,'leg bye');
 else if(e.bat===6&&!e.overthrow)d='SIX!';else if(e.bat===4&&!e.overthrow)d='FOUR!';else if(e.bat>0)d=n(e.bat,'run')+(e.overthrow?` (incl. ${e.overthrow} overthrow)`:'');else d='no run';
 return `${b} to ${s}, ${d}${e.comment?` — ${e.comment}`:''}`;
}
export function inningsLine(m,inn){const p=project(inn,m.rules);return {team:inn.batting,runs:p.runs,wkts:p.wickets,overs:p.overs,p}}

export function matchCard(m){
 const live=!isFinal(m)&&m.status!=='postponed',postponed=m.status==='postponed',o=outcome(m),t=S.db.tournaments.find(x=>x.id===m.tournamentId),started=m.innings.some(i=>i.events.some(e=>e.type==='ball'));
 const last=m.innings.at(-1),rows=[m.teamA,m.teamB].map(tid=>{const inn=m.innings.find(i=>i.batting===tid),p=inn&&inn.events.some(e=>e.type==='ball')?project(inn,m.rules):null,cur=live&&last?.batting===tid;
  return `<div class="mc-row${o&&o.winner===tid?' win':''}${cur?' cur':''}"><span class="mc-team">${av(tid,'sm')}<b>${esc(name(tid))}</b>${o&&o.winner===tid?icon('trophy','mc-tro'):''}</span><span class="mc-sc">${p?`<b>${p.runs}/${p.wickets}</b> <small>(${p.overs})</small>`:`<small>${inn?'Yet to bat':'Yet to bat'}</small>`}</span></div>`}).join('');
 let foot='';if(o)foot=`<span class="res">${esc(resultText(m,name))}</span>`;
 else if(isNR(m))foot=`<span class="res">${esc(m.result||'No result')}</span>`;
 else if(last?.target){const c=chase(m,last);foot=`<span class="res">${esc(name(last.batting))} need ${c.need} from ${c.left} balls</span>`}
 else if(postponed)foot=`<span class="res">${m.postponedReason?esc(m.postponedReason):'Match postponed'}</span>`;
 else foot=`<span class="res">${started?esc(name(last.batting))+' batting':'Match not started'}</span>`;
 const chaseStrip=(()=>{if(!live||!started||!last?.target)return '';const c=chase(m,last),pr=project(last,m.rules);if(!c)return '';
  return `<div class="mc-chase"><div class="mc-bar" role="progressbar" aria-label="Chase progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(c.pct)}"><i style="width:${c.pct.toFixed(1)}%"></i></div><div class="mc-rates"><span>CRR <b>${fx(pr.runRate,2)}</b></span><span>RRR <b>${fx(c.rrr,2)}</b></span></div></div>`})();
 // Unstarted scheduled match: show a "Start scoring" action button inline
 const schedLine=!started&&(live||postponed)&&m.scheduledAt?`<div class="mc-sched">${icon('clock','mc-sched-ic')}<span>${esc(fmtMatchDate(m.scheduledAt))}</span></div>`:'';
 const startBtn=!started&&live?`<button class="btn primary sm mc-start" data-act="startscheduled" data-id="${esc(m.id)}" title="Start scoring this match">${icon('zap')}Start</button>`:'';
 const chipCls=postponed?'warn':live?'live':'done';
 const chipLabel=postponed?'POSTPONED':live?(started?'LIVE':'UPCOMING'):isNR(m)?'NO RESULT':'RESULT';
 const state=postponed?'postponed':live?(started?'live':'upcoming'):'done';
 return `<div class="mc card${!started&&(live||postponed)?' mc-upcoming':''}" data-state="${state}" role="group" aria-label="${esc(name(m.teamA))} versus ${esc(name(m.teamB))}"><div class="mc-top"><span class="chip ${chipCls}">${chipLabel}</span><small>${esc(t?.name||'Friendly')} · ${m.overs} ov</small></div>${rows}${chaseStrip}${schedLine}<div class="mc-foot">${foot}<a class="btn sm" href="#/match/${esc(m.id)}" aria-label="Open match centre" title="Open match centre">${icon('next','chev')}</a>${startBtn}</div></div>`;
}

function fmtMatchDate(str){
 if(!str)return '';
 try{const d=new Date(str);if(isNaN(d))return str;
  const now=new Date(),isToday=d.toDateString()===now.toDateString(),diff=Math.ceil((d-now)/864e5);
  const day=isToday?'Today':diff===1?'Tomorrow':diff>1&&diff<7?d.toLocaleDateString('en-IN',{weekday:'short'}):d.toLocaleDateString('en-IN',{day:'numeric',month:'short'});
  return `${day} · ${d.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',hour12:true})}`;
 }catch{return str}
}
export function shareText(m){
 const parts=m.innings.filter(i=>i.events.some(e=>e.type==='ball')).map(i=>{const p=project(i,m.rules);return `${name(i.batting)} ${p.runs}/${p.wickets} (${p.overs})`});
 const o=outcome(m);return `🏏 ${name(m.teamA)} vs ${name(m.teamB)}\n${parts.join('\n')}\n${o?resultText(m,name):m.status==='completed'?'Completed':isNR(m)?(m.result||'No result'):'LIVE'}\nScored on PHCCL`;
}
