/* score-context.js: the score never leaves the scorer's sight. On a phone the scoreboard scrolls away while the keypad stays; this slim bar takes its
   place under the header, with the same facts in the same order. Also says in plain words whether every ball has reached the server. */
import {S,name} from './state.js';
import {esc,icon,oversStr} from './util.js';
import {project,isFinal,oversFor} from './engine.js';
import {chase,lastOver} from './insights.js';
import {ballChip} from './ui.js';
import {cloudReady,loggedIn} from './cloud.js';
import {diffOps} from './qm-events.js';

/* → {tone, text}. Balls are saved on the device on every tap; this is only about the server. */
export function ballSync(m,online=globalThis.navigator?.onLine!==false){
 if(!m)return null;
 if(m.conflict)return{tone:'bad',text:'Two devices disagree'};
 if(!cloudReady()||!loggedIn()||!m.scorerEmail)return{tone:'quiet',text:'Saved on this device'};
 const n=m.qmSynced?0:diffOps(m,m.qmAck||{},m.qmSeq||0).length;
 if(!n)return{tone:'ok',text:'All balls sent'};
 return online?{tone:'wait',text:`Sending ${n}`}:{tone:'wait',text:`${n} waiting for internet`};
}
export const syncPill=m=>{const s=ballSync(m);return s?`<span class="ballsync" data-tone="${s.tone}" data-ballsync role="status">${esc(s.text)}</span>`:''};
export function paintBallSync(m){const s=ballSync(m);if(s)document.querySelectorAll('[data-ballsync]').forEach(el=>{if(el.textContent!==s.text)el.textContent=s.text;el.dataset.tone=s.tone})}

export function contextBar(m,inn){
 const p=project(inn,m.rules),bp=m.rules.ballsPerOver||6,cs=chase(m,inn),z=id=>p.batters[id]||{runs:0,balls:0},bz=p.bowlers[p.bowler];
 const who=[p.striker&&`<span><b>${esc(name(p.striker))}*</b> ${z(p.striker).runs} (${z(p.striker).balls})</span>`,p.nonStriker&&`<span>${esc(name(p.nonStriker))} ${z(p.nonStriker).runs} (${z(p.nonStriker).balls})</span>`,p.bowler&&`<span class="ctx-bowl">${icon('ball')}${esc(name(p.bowler))} ${bz?`${bz.wickets}/${bz.runs}`:'0/0'}</span>`].filter(Boolean).join('');
 return `<div class="ctx" id="ctx" aria-hidden="true"><div class="ctx-in"><div class="ctx-a"><b class="ctx-t">${esc(name(inn.batting))}</b><strong>${p.runs}/${p.wickets}</strong><small>${p.overs}/${oversFor(m,inn)}</small><span class="ctx-need">${isFinal(m)?'':cs?`${cs.need} off ${cs.left}`:`RR ${p.runRate.toFixed(2)}`}</span></div><div class="ctx-b">${who}</div><div class="ctx-c"><div class="balls">${lastOver(inn,m.rules).slice(-8).map(x=>ballChip(x.e)).join('')}</div>${syncPill(m)}</div></div></div>`;
}
/* Shown only while the scoreboard itself is out of view. */
let io=null;
export function watchBoard(){
 io?.disconnect();io=null;const bar=document.getElementById('ctx'),board=document.querySelector('.board[data-mid]');
 if(!bar||!board||!('IntersectionObserver' in globalThis))return;
 const top=Math.round(document.querySelector('header.top')?.getBoundingClientRect().height||56);
 io=new IntersectionObserver(([e])=>bar.classList.toggle('on',!e.isIntersecting&&e.boundingClientRect.top<top),{rootMargin:`-${top+60}px 0px 0px 0px`});io.observe(board);
}
