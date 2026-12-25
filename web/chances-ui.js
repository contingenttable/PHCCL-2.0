/* Qualification chances: one sheet for the studio and the public tournament page. groups=[{name,rows,left,spots}]; a "what if" picks winners. */
import {openSheet} from './sheets.js';
import {esc} from './util.js';
import {qualify} from './qualify.js';
export function openChances({title,groups,points,order}){
 const live=groups.filter(g=>g.rows.length>1),fixed=live.map(()=>({}));
 const s=openSheet('Qualification chances','<div class="qc"></div>',{cls:'wide'}),box=s.body.querySelector('.qc');
 const nm=(g,id)=>g.rows.find(z=>z.id===id)?.name||'';
 const draw=()=>{box.innerHTML=`<p class="muted" data-no-i18n>${esc(title)}</p>`+live.map((g,k)=>{
  const res=qualify({...g,points,order,fixed:fixed[k]});
  return `<section class="qc-g">${g.name?`<h3>${esc(g.name)}</h3>`:''}<label class="qc-sp">Teams that qualify<select data-sp="${k}">${g.rows.slice(1).map((_,i)=>`<option${i+1===g.spots?' selected':''}>${i+1}</option>`).join('')}</select></label>
  <ol class="qc-l">${res.map(z=>`<li><span class="qc-n"><b data-no-i18n>${esc(z.name)}</b><small>${z.pts} pts · ${z.left} left</small></span><span class="qc-bar" aria-hidden="true"><i style="width:${z.pct}%"></i></span><strong class="${z.state}">${z.state==='in'?'Qualified':z.state==='out'?'Out':z.pct+'%'}</strong></li>`).join('')}</ol>
  ${g.left.length?`<h4>What if…</h4><div class="qc-f">${g.left.slice(0,30).map(([a,b],i)=>`<label><span data-no-i18n>${esc(nm(g,a))} v ${esc(nm(g,b))}</span><select data-g="${k}" data-i="${i}"><option value="">Not decided</option>${[a,b].map(id=>`<option value="${esc(id)}"${fixed[k][i]===id?' selected':''}>${esc(nm(g,id))} win</option>`).join('')}</select></label>`).join('')}</div>`:'<p class="muted">All league matches are finished.</p>'}</section>`}).join('')
  +'<p class="muted qc-note">Estimate from 4,000 simulated finishes, based on results so far. “Qualified” and “Out” are shown only when points make it certain.</p>'};
 box.addEventListener('change',e=>{const t=e.target;if(t.dataset.sp)live[t.dataset.sp].spots=+t.value;else if(t.dataset.g){if(t.value)fixed[t.dataset.g][t.dataset.i]=t.value;else delete fixed[t.dataset.g][t.dataset.i]}const y=s.body.scrollTop;draw();s.body.scrollTop=y});
 draw();return s;
}
