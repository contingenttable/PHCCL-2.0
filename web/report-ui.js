/* Match reports and season archives in the studio (loaded on demand). The database decides who may save, approve and archive; this only draws the forms. */
import {S,name} from './state.js';
import {esc,friendlyErr} from './util.js';
import {openSheet,formSheet,confirmSheet} from './sheets.js';
import {project} from './engine.js';
import {buildSnapshot,normalizeRow} from './snapshot.js';
import {draftReport} from './match-report.js';
import {buildArchive} from './season-archive.js';
import {isAdmin,isSuperAdmin,listReports,saveReport,approveReport,listArchives,archiveSeason,deleteArchive,syncPublic,scheduleOf,SCHEDULE_ID} from './cloud.js';
import {dayStr} from './dt.js';
const missing=e=>/Could not find the function|schema cache|PGRST20|404/i.test(String(e?.message||''));
const say=(notice,e)=>notice(missing(e)?'Your administrator needs to run database update 018 first':friendlyErr(e.message),'bad');
const chip=r=>r?`<span class="chip ${r.status==='approved'?'done':'warn'}">${r.status==='approved'?'Published':'Waiting for approval'}</span>`:'<span class="chip">Not saved</span>';

export async function openReport(id,{notice,row=null}){
 const m=S.db.matches.find(x=>x.id===id),snap=m?normalizeRow({id,score_snapshot:buildSnapshot(m,S.db,project)}).snap:(S.pub.rows||[]).filter(r=>r.id===id).map(r=>normalizeRow(r).snap)[0];
 try{row??=(await listReports()).find(r=>r.match_id===id)||null}catch(e){return say(notice,e)}
 const d=row||draftReport(snap);if(!d)return notice('A report can be written after the match is finished','bad');
 const s=openSheet('Match report','<div class="rep"></div>',{cls:'wide'}),box=s.body.querySelector('.rep');
 const draw=()=>{box.innerHTML=`<div class="row between">${chip(row)}<small class="muted">${row?'':'Written from the score. Check it and change what you like.'}</small></div>
  <form class="form"><label for="repT">Title</label><input id="repT" maxlength="140" required value="${esc(d.title)}"><label for="repB">Report</label><textarea id="repB" rows="12" maxlength="8000" required>${esc(d.body)}</textarea>
  <p class="mini">${row?.status==='approved'?'Saving a change takes the report off the public page until an Admin approves it again.':'Spectators see the report only after an Admin approves it.'}</p>
  <div class="sheet-actions"><button class="btn" type="submit">Save draft</button>${isAdmin()&&row?`<button class="btn primary" type="button" data-ok>${row.status==='approved'?'Take off the public page':'Approve and publish'}</button>`:''}</div></form>`;
  const T=box.querySelector('#repT'),B=box.querySelector('#repB'),ok=box.querySelector('[data-ok]');
  const dirty=()=>T.value.trim()!==row?.title||B.value.trim()!==row?.body;
  if(ok)box.querySelector('form').addEventListener('input',()=>{ok.disabled=dirty()&&row.status!=='approved'});
  box.querySelector('form').onsubmit=async e=>{e.preventDefault();const b=box.querySelector('[type=submit]');b.disabled=true;
   try{await saveReport(id,T.value.trim(),B.value.trim());row=(await listReports()).find(r=>r.match_id===id)||null;d.title=T.value;d.body=B.value;notice('Draft saved','ok');draw()}catch(x){say(notice,x);b.disabled=false}};
  if(ok)ok.onclick=async()=>{ok.disabled=true;const yes=row.status!=='approved';
   try{await approveReport(id,yes,row.updated_at);notice(yes?'Report published':'Report is a draft again','ok');s.close(true)}catch(x){say(notice,x);ok.disabled=false}};
 };draw();return s.done;
}
export async function openReportQueue({notice}){
 let rows;try{rows=await listReports()}catch(e){return say(notice,e)}
 const lab=id=>{const m=S.db.matches.find(x=>x.id===id);return m?`${name(m.teamA)} v ${name(m.teamB)}`:''};
 rows.sort((a,b)=>(a.status==='approved')-(b.status==='approved'));
 const s=openSheet('Match reports',rows.length?`<div class="stack">${rows.map((r,k)=>`<button class="btn rep-row" data-k="${k}"><span><b data-no-i18n>${esc(r.title)}</b><small data-no-i18n>${esc(lab(r.match_id))}</small></span>${chip(r)}</button>`).join('')}</div>`:'<p class="muted">No reports yet. Open a finished match and choose Match report.</p>');
 s.body.onclick=e=>{const b=e.target.closest('[data-k]');if(b){s.close();openReport(rows[b.dataset.k].match_id,{notice,row:rows[b.dataset.k]})}};
}
export async function openArchives({notice}){
 let list;try{list=await listArchives()}catch(e){return say(notice,e)}
 const s=openSheet('Season archives',`<p class="muted">An archive is a fixed public copy of the final tables, leaders and results. The matches themselves stay where they are.</p><div class="stack">${list.map(a=>`<div class="row between"><a class="pl" href="#/v/season/${esc(a.id)}" data-close data-no-i18n><b>${esc(a.name)}</b></a>${isSuperAdmin()?`<button class="btn sm danger" data-del="${esc(a.id)}" data-n="${esc(a.name)}">Delete</button>`:''}</div>`).join('')||'<p class="muted">No season archived yet.</p>'}</div><div class="sheet-actions"><button class="btn primary" data-new>Archive a season</button></div>`);
 s.body.addEventListener('click',async e=>{
  const d=e.target.closest('[data-del]');
  if(d){s.close();if(await confirmSheet('Delete this archive?',`“${d.dataset.n}” disappears from the public page. The matches are not touched.`,{ok:'Delete archive',danger:true}))try{await deleteArchive(d.dataset.del);notice('Archive deleted','ok')}catch(x){say(notice,x)}return}
  if(!e.target.closest('[data-new]'))return;s.close();
  const v=await formSheet('Archive a season',[{name:'name',label:'Season name',required:true,maxlength:80,placeholder:'e.g. Season 2026'},{name:'from',label:'First day (optional)',type:'date'},{name:'to',label:'Last day (optional)',type:'date'}],{submit:'Check',note:'Only finished, published matches are included.'});if(!v)return;
  try{
   const all=await syncPublic(),a=buildArchive(all.filter(r=>r.id!==SCHEDULE_ID).map(normalizeRow),scheduleOf(all),v);
   if(!await confirmSheet(`Archive ${v.name}?`,`${a.totals.matches} matches from ${dayStr(a.from)||a.from} to ${dayStr(a.to)||a.to}, ${a.totals.runs} runs, ${a.totals.wickets} wickets. An archive cannot be edited later.`,{ok:'Archive'}))return;
   await archiveSeason(v.name,a);notice('Season archived. It is on the public Cups page','ok');
  }catch(x){say(notice,x)}
 });
}
