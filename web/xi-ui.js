/* Sheet where a team admin picks the Playing XI, captain and wicket-keeper. Resolves to {ids,captain,keeper}, 'clear' or null. */
import {openSheet} from './sheets.js';
import {esc} from './util.js';
export function xiSheet({team,players,initial,size,locked=false}){
 const sel=new Set(initial?.ids||[]);let cap=initial?.captain||'',wk=initial?.keeper||'';
 const row=p=>`<div class="xi-row" data-id="${esc(p.id)}"><label class="xi-pick"><input type="checkbox" ${sel.has(p.id)?'checked':''} aria-label="Select ${esc(p.name)}"><span>${esc(p.name)}</span></label><label class="xi-r"><input type="radio" name="xic" value="${esc(p.id)}" ${cap===p.id?'checked':''} aria-label="Captain: ${esc(p.name)}"><span>C</span></label><label class="xi-r"><input type="radio" name="xik" value="${esc(p.id)}" ${wk===p.id?'checked':''} aria-label="Wicket-keeper: ${esc(p.name)}"><span>WK</span></label></div>`;
 const sh=openSheet(`Playing XI · ${team}`,`<p class="muted xi-note">${locked?'The match has started. Only an admin can change this.':`Pick exactly ${size} players, then choose the captain (C) and wicket-keeper (WK).`}</p><div class="xi-count" role="status" aria-live="polite"></div><div class="xi-list">${players.map(row).join('')||'<p class="muted">This team has no players yet.</p>'}</div><div class="sheet-actions"><button class="btn primary" data-save>Save Playing XI</button>${initial?'<button class="btn ghost" data-clear>Remove</button>':''}</div>`,{cls:'xi-sheet'});
 const b=sh.body,count=b.querySelector('.xi-count'),save=b.querySelector('[data-save]');
 const sync=()=>{const ids=[...b.querySelectorAll('.xi-row')].filter(r=>r.querySelector('.xi-pick input').checked).map(r=>r.dataset.id);
  b.querySelectorAll('.xi-row').forEach(r=>{const on=ids.includes(r.dataset.id);r.classList.toggle('on',on);r.querySelectorAll('.xi-r input').forEach(i=>{i.disabled=!on;if(!on)i.checked=false})});
  const c=b.querySelector('input[name=xic]:checked'),ok=ids.length===size&&!!c;
  count.textContent=`${ids.length} of ${size} selected${ids.length===size&&!c?' · choose a captain':''}`;count.classList.toggle('ok',ok);save.disabled=!ok;return ids};
 b.addEventListener('change',sync);sync();
 save.onclick=()=>{const ids=sync();const c=b.querySelector('input[name=xic]:checked')?.value||'',k=b.querySelector('input[name=xik]:checked')?.value||'';sh.close({ids,captain:c,keeper:k})};
 b.querySelector('[data-clear]')?.addEventListener('click',()=>sh.close('clear'));
 return sh.done;
}
