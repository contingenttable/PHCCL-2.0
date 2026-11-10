/* OBS / YouTube overlay. Add as a Browser Source:  https://YOUR-SITE/overlay.html?m=<match id>   (or m=live for the newest live match)
   Options: &pos=bl|br|tl|tr|bc  &scale=1.2  &wp=0 (hide win-probability bar).  Reads only the public snapshot; no login, no write access. */
import {normalizeRow,isLive} from './snapshot.js';
import {overlayModel} from './overlay-model.js';
const q=new URLSearchParams(location.search),id=(q.get('m')||'live').trim(),wp=q.get('wp')!=='0';
const wrap=document.getElementById('wrap'),bug=document.getElementById('bug');
if(['bl','br','tl','tr','bc'].includes(q.get('pos')))wrap.className=q.get('pos');
const sc=+q.get('scale');if(sc>=.4&&sc<=3)wrap.style.setProperty('--s',sc);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const cfg=()=>globalThis.PHCCL_PUBLIC_CLOUD||{};
async function fetchRow(){
 const {url,key}=cfg();if(!url||!key)throw Error('not configured');
 const path=id==='live'?'/rest/v1/phccl_public_scores?select=id,score_snapshot,updated_at&published=eq.true&order=updated_at.desc&limit=12'
  :`/rest/v1/phccl_public_scores?select=id,score_snapshot,updated_at&published=eq.true&id=eq.${encodeURIComponent(id)}`;
 const r=await fetch(url+path,{headers:{apikey:key,Authorization:'Bearer '+key},cache:'no-store'});
 if(!r.ok)throw Error('HTTP '+r.status);
 const rows=(await r.json()).map(normalizeRow);
 return id==='live'?(rows.find(x=>isLive(x.snap))||rows[0]):rows[0];
}
function render(m){
 bug.replaceChildren();
 const top=el('div','top');
 if(m.logoBat){const i=el('img','logo');i.alt='';i.src=m.logoBat;top.append(i)}
 top.append(el('div','tm',m.batting));
 const s=el('div','sc',`${m.runs}/${m.wkts}`);s.append(el('small','',`${m.overs}${m.maxOvers?`/${m.maxOvers}`:''}`));top.append(s);bug.append(top);
 if(m.sub)bug.append(el('div','sub',m.sub));
 if(m.first&&!m.done)bug.append(el('div','row',`${m.first.team} ${m.first.score}`));
 if(!m.done){
  for(const b of m.bats){const r=el('div','row');r.append(el('span','',(b.star?'● ':'')+b.name));r.append(el('b','',`${b.runs} (${b.balls})`));bug.append(r)}
  if(m.bowler){const r=el('div','row');r.append(el('span','',m.bowler.name));r.append(el('b','',m.bowler.fig));bug.append(r)}
  const r=el('div','row');r.append(el('span','',`CRR ${m.crr}`));if(m.rrr)r.append(el('span','',`RRR ${m.rrr}`));bug.append(r);
  if(m.thisOver.length){const bs=el('div','balls');for(const f of m.thisOver)bs.append(el('span','b '+f.c,f.t));bug.append(bs)}
  if(m.wp){const w=el('div','wp'),l=el('div','wpl');l.append(el('span','',`${m.wp.team} ${m.wp.pct}%`),el('span','',`${m.wp.other} ${m.wp.otherPct}%`));
   const bar=el('div','wpbar'),i=el('i');i.style.width=m.wp.pct+'%';bar.append(i);w.append(l,bar);bug.append(w)}
 }
 bug.classList.remove('hide');
}
let fails=0;
async function tick(){
 try{const row=await fetchRow(),m=row&&overlayModel(row.snap,{wp});if(m)render(m);else bug.classList.add('hide');fails=0}
 catch{fails++;if(fails>4)bug.classList.add('hide')}
 setTimeout(tick,Math.min(15000,3000+fails*2000));
}
tick();
