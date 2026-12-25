/* The Admin's switch for live updates on the public pages: automatic, slow, or paused. Scoring, publishing and OBS graphics are not touched by it.
   Loaded on demand. The setting is kept in the database (cloud.js setLiveMode), which lets only an Admin write it. */
import {esc,icon} from './util.js';
import {openSheet} from './sheets.js';
import {getLiveMode,setLiveMode} from './cloud.js';
import {perHour,cleanMode} from './live-pace.js';
import {P,setMode as setPresence} from './presence.js';
export const FREE_REQUESTS=1000000;
export const CHOICES=[['auto','radio','Automatic','Fast with a small audience, slower as more people watch'],['slow','clock','Slow','A new score every 30 seconds. Uses the least while still live'],['off','pause','Paused','Spectators keep the last score and see a note. Scoring carries on']];
export const estimate=(online,mode)=>{const n=Math.max(0,online||0),h=n*perHour(n,mode);return{perHour:h,share:h/FREE_REQUESTS*100}};
export async function openLiveControl({notice}){
 const s=openSheet('Live score for viewers','<p class="muted" role="status">Loading…</p>');let cur;
 try{cur=await getLiveMode()}catch(e){s.body.innerHTML=`<p class="muted">Could not read the setting. ${esc(e.message)}</p>`;return}
 if(P.mode==='off')setPresence('read');
 const paint=(busy='')=>{
  const e=estimate(P.online,cur);
  s.body.innerHTML=`<p class="muted">Use this if many people are watching and the hosting limit is running out.</p>
  <div class="picklist">${CHOICES.map(([v,i,l,d])=>`<button type="button" class="pick${v===cur?' on':''}" data-mode="${v}" aria-pressed="${v===cur}"${busy?' disabled':''}>${icon(i)}<span><b>${l}</b><small>${d}</small></span>${busy===v?'<span class="mini">Saving…</span>':v===cur?icon('check','chev'):''}</button>`).join('')}</div>
  <p class="mini mt">${P.online==null?'Audience not known yet.':`${P.online} watching now. About ${e.perHour.toLocaleString('en-IN')} requests an hour, ${e.share<.1?'under 0.1':e.share.toFixed(1)}% of a free month.`}</p>
  <p class="mini">This is an estimate. The exact use is in Vercel under Usage.</p>`;
  s.body.querySelectorAll('[data-mode]').forEach(b=>b.onclick=async()=>{const v=b.dataset.mode;if(v===cur)return;paint(v);
   try{cur=cleanMode(await setLiveMode(v));notice(v==='off'?'Live updates paused for viewers':v==='slow'?'Live updates are slow now':'Live updates are automatic','ok')}catch(err){notice(err.message,'bad')}paint()});
 };
 paint();
}
