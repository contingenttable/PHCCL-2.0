/* assign-ui.js — the "Matches assigned to you" card (home, scoring page, My account). Rendering only. */
import {S} from './state.js';
import {esc,icon} from './util.js';

export function assignedCard(){
 const rows=S.assigned?.rows||[];
 if(!rows.length)return '';
 const items=rows.map(r=>{
  const here=S.db.matches.some(m=>m.id===r.match_id);
  const title=r.title||[r.team_a,r.team_b].filter(Boolean).join(' v ')||'Match';
  const when=r.setup?.scheduledAt?new Date(r.setup.scheduledAt).toLocaleString([], {dateStyle:'medium',timeStyle:'short'}):'';
  const meta=[r.overs?`${r.overs} overs`:'',r.setup?.venue||'',when,r.created_by_email?`set up by ${r.created_by_email.split('@')[0]}`:''].filter(Boolean).join(' · ');
  return `<div class="pick" style="align-items:center;gap:10px"><span style="flex:1;min-width:0"><b>${esc(title)}</b><small style="display:block">${esc(meta)}${r.locked_elsewhere?' · <b>being scored on another device</b>':''}</small></span>
   <button class="btn primary" data-act="startassigned" data-id="${esc(r.match_id)}">${icon('zap')}${here?'Open':'Start scoring'}</button></div>`}).join('');
 return `<section class="card pad assigned-card" style="border-color:rgba(52,229,160,.35)"><h3>${icon('check')} Matches assigned to you</h3><p class="muted">Only you can score these — nobody else can publish them.</p><div class="stack">${items}</div></section>`;
}
