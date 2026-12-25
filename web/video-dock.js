/* The match video for spectators. Nothing is loaded from YouTube until the viewer presses Watch, and then only from youtube-nocookie.com.
   The player sits outside the page area, so scores, tabs and page changes never interrupt it. */
import {esc,icon} from './util.js';
import {S} from './state.js';
import {cloudReady,fetchBroadcast,fetchReport} from './cloud.js';
import {embedUrl,videoSecond,secToClock} from './overlay-presets.js';

const cache=new Map();let off=false;                                       // off = this database has no update 018, stop asking
const KIND={w:'Wicket',6:'Six',4:'Four'};
const rows=(snap,zero)=>snap.innings.flatMap(i=>(i.km||[]).map(k=>({team:i.batting,ball:k[0],kind:k[1],name:k[3],sec:videoSecond(new Date(k[2]*1000).toISOString(),zero)}))).filter(x=>x.sec!==null);
/* Inner HTML of the "Watch" card, or '' when the match has no video. */
export function watchHtml(id,snap){
 const b=cache.get(id)?.row;if(!b?.video_id)return '';
 const list=b.video_zero_at?rows(snap,b.video_zero_at):[],live=snap.status!=='completed';
 const pick=list.filter(x=>x.kind!=='4').slice(-24).reverse();
 return `<div class="vcard watch"><div class="watch-h"><div><b>${live?'Watch live':'Watch the match'}</b><small>Plays from YouTube</small></div><button class="btn primary" data-act="vwatch" data-v="${esc(b.video_id)}" data-id="${esc(id)}">${icon('eye')}Watch</button></div>${pick.length?`<div class="watch-km" role="group" aria-label="Key moments in the video">${pick.map(x=>`<button class="wk" data-act="vwatch" data-v="${esc(b.video_id)}" data-id="${esc(id)}" data-s="${x.sec}"><b class="${x.kind==='w'?'w':''}">${KIND[x.kind]}</b><span>${esc(x.name)}</span><small>${esc(x.ball)} · ${secToClock(x.sec)}</small></button>`).join('')}</div>`:''}</div>`;
}
const reportHtml=id=>{const r=cache.get(id)?.rep;return r?`<details class="card report"><summary><span class="eyebrow">Match report</span><b data-no-i18n>${esc(r.title)}</b></summary><div data-no-i18n>${String(r.body).split(/\n{2,}/).map(p=>`<p>${esc(p)}</p>`).join('')}</div></details>`:''};
/* Called by the match page: shows what is known now, and fills the slot once the settings have arrived. */
export function watchSlot(id,snap){
 const c=cache.get(id);
 if(cloudReady()&&!off&&(!c||Date.now()-c.at>120000)&&!c?.busy){
  cache.set(id,{...c,busy:true,at:Date.now()});
  Promise.all([fetchBroadcast(id),snap.status==='completed'?fetchReport(id):null]).catch(e=>{if(/PGRST20|schema cache|does not exist|404/i.test(e.message))off=true;return[null,null]}).then(([row,rep])=>{const had=c?.row;cache.set(id,{row:row||had||null,rep:rep||c?.rep||null,at:Date.now()});
   const slot=document.getElementById('watchSlot'),cur=(S.pub.rows||[]).some(r=>r.id===id);
   if(slot?.dataset.id===id&&cur){const h=watchHtml(id,snap)+reportHtml(id);if(slot.innerHTML!==h)slot.innerHTML=h}});
 }
 return `<div id="watchSlot" data-id="${esc(id)}">${watchHtml(id,snap)}${reportHtml(id)}</div>`;
}
export function openVideo(vid,{start=0,id=''}={}){
 let d=document.getElementById('videoDock');
 if(!d){d=document.createElement('section');d.id='videoDock';d.setAttribute('aria-label','Match video');
  d.innerHTML=`<iframe title="Match video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe><button class="icon-btn" aria-label="Close video">${icon('x')}</button>`;
  d.querySelector('button').onclick=closeVideo;document.getElementById('view').before(d)}
 d.dataset.id=id;d.querySelector('iframe').src=embedUrl(vid,start);document.body.classList.add('has-video');
}
export function closeVideo(){document.getElementById('videoDock')?.remove();document.body.classList.remove('has-video')}
