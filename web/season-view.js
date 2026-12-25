/* Past seasons for spectators: a list under Cups, and one page per archived season. The archive is a frozen copy, so it is fetched once. */
import {esc,icon} from './util.js';
import {cloudReady,listArchives,fetchArchive} from './cloud.js';
import {dayStr} from './dt.js';
let list=null,asked=false;const one=new Map();
const repaint=()=>dispatchEvent(new CustomEvent('phccl:repaint'));
export function seasonsBlock(){
 if(!asked&&cloudReady()){asked=true;listArchives().then(a=>{list=a;const el=document.getElementById('seasons');if(el)el.innerHTML=inner()}).catch(()=>{list=[]})}
 return `<div id="seasons">${inner()}</div>`;
}
const inner=()=>list?.length?`<div class="sect"><h2>Past seasons</h2></div><div class="vcard vflist">${list.map(a=>`<a class="vli" href="#/v/season/${encodeURIComponent(a.id)}"><span class="vli-m"><b data-no-i18n>${esc(a.name)}</b></span>${icon('next','chev')}</a>`).join('')}</div>`:'';
const table=(heads,rows)=>`<div class="tscroll"><table class="tbl"><thead><tr>${heads.map((h,i)=>`<th${i?' class="n"':''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((c,i)=>`<td${i?' class="n"':' data-no-i18n'}>${esc(c??'–')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
export function seasonPage(id){
 const c=one.get(id);
 if(!c){one.set(id,{state:'wait'});fetchArchive(id).then(a=>one.set(id,{state:a?'ok':'none',a})).catch(()=>one.delete(id)&&one.set(id,{state:'fail'})).finally(repaint)}
 const st=one.get(id);if(st.state!=='ok')return{title:'Season',html:`<div class="vcard"><p class="muted pad">${st.state==='wait'?'Loading…':st.state==='none'?'This season is not in the archive.':'Could not load the season. Check the connection and open it again.'}</p></div>`};
 const {name,payload:p}=st.a,arr=v=>Array.isArray(v)?v:[],T=p.totals||{};
 const html=`<p class="muted">${esc(dayStr(p.from)||'')} – ${esc(dayStr(p.to)||'')} · ${+T.matches||0} matches · ${+T.runs||0} runs · ${+T.wickets||0} wickets</p>`
  +arr(p.tournaments).map(t=>`<section class="card"><h3 data-no-i18n>${esc(t.name)}</h3>${t.final?`<p data-no-i18n>${esc(t.final)}</p>`:''}${arr(t.groups).map(g=>`${g.name?`<h4 data-no-i18n>${esc(g.name)}</h4>`:''}${table(['Team','P','W','L','Pts','NRR'],arr(g.table).map(r=>[r.team,r.played,r.won,r.lost,r.points,(+r.net_run_rate||0).toFixed(2)]))}`).join('')}</section>`).join('')
  +`<div class="grid2"><section class="card"><h3>Most runs</h3>${table(['Player','Runs','Best','SR'],arr(p.leaders?.batting).slice(0,10).map(r=>[r.name,r.runs,r.highest,r.strike_rate]))}</section><section class="card"><h3>Most wickets</h3>${table(['Player','Wkts','Runs','Econ'],arr(p.leaders?.bowling).slice(0,10).map(r=>[r.name,r.wickets,r.runs,r.economy]))}</section></div>`
  +`<section class="card"><h3>Results</h3><div class="se-r" data-no-i18n>${arr(p.matches).map(m=>`<div><small>${esc(dayStr(m.date)||m.date)}</small><b>${esc(arr(m.teams).join(' v '))}</b><span>${esc(m.result||'')}</span></div>`).join('')}</div></section>`;
 return{title:name,html};
}
