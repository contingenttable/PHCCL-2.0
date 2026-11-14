/* Release Desk — UI. One sheet for single AND bulk release, a live impact check, reason chips, and a restorable history. */
import {esc,icon,friendlyErr} from './util.js';
import {S} from './state.js';
import {av} from './ui.js';
import {openSheet} from './sheets.js';
import {roleOf} from './playercard.js';
import {REASONS,reasonLabel,releaseImpact,releaseMany,releaseHistory,restoreRelease} from './release.js';
import {canReleasePlayer,canForceRelease} from './perms.js';
import {myRoles,loggedIn,cloudReady} from './cloud.js';

const who=()=>{try{return loggedIn()?(myRoles().includes('super_admin')?'super_admin':myRoles().includes('admin')?'admin':'team_admin'):'owner'}catch{return 'owner'}};

/* Open the Release Desk for a team. pre = player id to pre-select. ctx = {save, sync, notice, by}. Resolves true when something changed. */
export async function releaseDesk(team,pre='',ctx={}){
 const db=S.db,t=db.teams.find(x=>x.id===team.id);if(!t)return false;
 const sel=new Set(pre&&t.roster.includes(pre)?[pre]:[]);let reason='left',force=false,q='';
 const roster=()=>t.roster.map(id=>db.players.find(p=>p.id===id)).filter(Boolean);
 const s=openSheet('Release Desk',`<div id="rd"></div>`,{cls:'rel wide'});
 const root=s.body.querySelector('#rd');
 const rowsHtml=()=>roster().filter(p=>!q||p.name.toLowerCase().includes(q)).map(p=>{
  const im=releaseImpact(db,t.id,p.id),on=sel.has(p.id);
  return `<label class="rd-row${on?' on':''}${im.locked.length?' lock':''}"><input type="checkbox" data-pid="${esc(p.id)}"${on?' checked':''}>
   <span class="rd-av">${av(p.id,'md')}</span>
   <span class="rd-who"><b>${esc(p.name)}</b><small>${esc(roleOf(p))}${p.designation?` · ${esc(p.designation)}`:''} · ${im.matchesPlayed} match${im.matchesPlayed===1?'':'es'}</small></span>
   ${im.locked.length?`<span class="chip bad chip-xs">${icon('lock','chip-sm-ic')}In live match</span>`:''}<i class="rd-tick">${icon('check')}</i></label>`}).join('')||'<p class="muted empty">No players match.</p>';
 const impactHtml=()=>{
  const ims=[...sel].map(id=>({p:db.players.find(x=>x.id===id),im:releaseImpact(db,t.id,id)})).filter(x=>x.p);
  if(!ims.length)return `<div class="rd-impact idle">${icon('info')}<span>Tick the players you want to release. You will see exactly what changes before anything happens.</span></div>`;
  const locked=ims.filter(x=>x.im.locked.length),caps=ims.filter(x=>x.im.designation),logins=ims.filter(x=>x.im.hasLogin),shared=ims.filter(x=>x.im.otherTeams>0);
  const up=Math.max(...ims.map(x=>x.im.upcoming.length+x.im.fixtures),0),free=ims.filter(x=>x.im.willBeFree).length;
  const row=(k,txt)=>`<li class="${k}">${icon(k==='ok'?'check':k==='bad'?'lock':'info')}<span>${txt}</span></li>`;
  return `<ul class="rd-impact">
   ${row('ok','Career stats, photo and match history <b>stay</b> on the player profile.')}
   ${free?row('ok',`${free} player${free>1?'s':''} become <b>free players</b> — any Team Admin can sign them again.`):''}
   ${shared.length?row('ok',`${shared.map(x=>esc(x.p.name)).join(', ')} still ${shared.length>1?'play':'plays'} for another team.`):''}
   ${up?row('warn',`${up} upcoming match${up>1?'es':''} / fixture${up>1?'s':''} of ${esc(t.name)} will use the smaller squad.`):''}
   ${caps.length?row('warn',`${caps.map(x=>`${esc(x.p.name)} (${esc(x.im.designation)})`).join(', ')} — the team role tag is removed${caps.some(x=>x.im.willBeFree)?'':' only if they end up with no team'}.`):''}
   ${logins.length?row('warn',`${logins.length} linked login${logins.length>1?'s stay':' stays'} linked to the player — ask an Admin to unlink if the account should lose access.`):''}
   ${locked.map(x=>row('bad',`<b>${esc(x.p.name)}</b> is in a live match (${esc(x.im.locked[0].label)}). ${canForceRelease()?'Super Admin can override below.':'Finish the match first.'}`)).join('')}
  </ul>
  ${locked.length&&canForceRelease()?`<label class="rd-force"><input type="checkbox" data-force${force?' checked':''}><span><b>Override live-match lock</b><small>Super Admin only · recorded in the release log</small></span></label>`:''}`};
 const submitState=()=>{const ims=[...sel].map(id=>releaseImpact(db,t.id,id)),blocked=ims.some(x=>x.locked.length)&&!force;
  return {n:sel.size,blocked,label:sel.size?`Release ${sel.size} player${sel.size>1?'s':''}`:'Select players',disabled:!sel.size||blocked}};
 const paint=(parts=['list','impact','go'])=>{
  if(parts.includes('list'))root.querySelector('.rd-list').innerHTML=rowsHtml();
  if(parts.includes('impact'))root.querySelector('.rd-imp').innerHTML=impactHtml();
  if(parts.includes('go')){const st=submitState(),b=root.querySelector('[data-go]');b.disabled=st.disabled;b.textContent=st.label;root.querySelector('.rd-count').textContent=st.n?`${st.n} selected`:'None selected'}};
 root.innerHTML=`<header class="rd-hero"><span class="rd-hav">${av(t.id,'lg')}</span><div><span class="eyebrow">Releasing from</span><h3>${esc(t.name)}</h3><small>${t.roster.length} in squad${cloudReady()?' · change syncs to your league':''}</small></div><span class="chip rd-count">None selected</span></header>
  <div class="rd-search"><span>${icon('search')}</span><input type="search" placeholder="Search squad…" aria-label="Search squad" data-q></div>
  <div class="rd-list"></div>
  <div class="rd-imp"></div>
  <h4 class="sh">Reason</h4><div class="opts rd-reasons">${REASONS.map(([k,l])=>`<button type="button" class="opt${k===reason?' on':''}" data-reason="${k}">${esc(l)}</button>`).join('')}</div>
  <label for="rd-note" class="sh">Note <small class="muted">(optional · kept in the release log)</small></label><input id="rd-note" maxlength="200" placeholder="e.g. Moved to another city" autocomplete="off">
  <p class="mini warn" id="rd-err" hidden></p>
  <div class="sheet-actions"><button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn danger" data-go disabled>Select players</button></div>`;
 paint();
 root.addEventListener('change',e=>{
  const c=e.target.closest('[data-pid]');if(c){c.checked?sel.add(c.dataset.pid):sel.delete(c.dataset.pid);paint();return}
  const f=e.target.closest('[data-force]');if(f){force=f.checked;paint(['go'])}});
 root.addEventListener('input',e=>{if(e.target.matches('[data-q]')){q=e.target.value.trim().toLowerCase();paint(['list'])}});
 root.addEventListener('click',e=>{const r=e.target.closest('[data-reason]');if(!r)return;reason=r.dataset.reason;root.querySelectorAll('[data-reason]').forEach(b=>b.classList.toggle('on',b===r))});
 let changed=false;
 root.querySelector('[data-go]').onclick=async()=>{
  const err=root.querySelector('#rd-err'),go=root.querySelector('[data-go]');err.hidden=true;
  if(!canReleasePlayer(t)){err.textContent='Your role cannot release players from this team';err.hidden=false;return}
  go.disabled=true;
  try{
   const rows=releaseMany(db,t.id,[...sel],{reason,note:root.querySelector('#rd-note').value,by:ctx.by||'',byRole:who(),force:force&&canForceRelease()});
   ctx.save?.();await ctx.sync?.(t);changed=true;
   ctx.notice?.(rows.length===1?`${rows[0].playerName} released from ${t.name}`:`${rows.length} players released from ${t.name}`,'ok');
   s.close(true);
  }catch(ex){err.textContent=friendlyErr(ex.message)||'Could not release';err.hidden=false;go.disabled=false}};
 await s.done;return changed;
}

/* Compact, restorable history (team page + Settings). teamId '' = all teams. */
export function releaseLogHtml(teamId='',{limit=6,showTeam=false}={}){
 const rows=releaseHistory(S.db,teamId,limit);
 if(!rows.length)return `<p class="muted empty">No releases yet.</p>`;
 return `<ul class="rl-list">${rows.map(r=>{
  const team=S.db.teams.find(x=>x.id===r.teamId),mayRestore=!r.restoredAt&&team&&canReleasePlayer(team);
  const when=new Date(r.at).toLocaleDateString('en-IN',{day:'numeric',month:'short'});
  return `<li class="rl-item${r.restoredAt?' done':''}"><span class="rl-av">${av(r.playerId,'sm')}</span>
   <div class="rl-t"><b>${esc(r.playerName)}</b><small>${showTeam?`${esc(r.teamName)} · `:''}${esc(reasonLabel(r.reason))} · ${when}${r.note?` · ${esc(r.note)}`:''}${r.forced?' · <em>override</em>':''}</small></div>
   ${r.restoredAt?`<span class="chip ok chip-xs">Restored</span>`:mayRestore?`<button class="btn sm" data-act="restorerelease" data-id="${esc(r.id)}">${icon('undo')}Restore</button>`:''}</li>`}).join('')}</ul>`;
}

export function doRestore(id,ctx={}){
 const r=S.db.releases.find(x=>x.id===id);if(!r)throw Error('Release record not found');
 const t=S.db.teams.find(x=>x.id===r.teamId);if(!t||!canReleasePlayer(t))throw Error('Your role cannot restore this player');
 restoreRelease(S.db,id,{force:canForceRelease()});ctx.save?.();return t;
}
