/* Broadcast Studio (#/broadcast/<match>): choose a graphic, look at it, put it on air. Loaded on demand.
   Preview = the real overlay page in a frame, fed by this page. On air = saved with the match (every OBS overlay picks it up in a few seconds),
   and sent straight to OBS when it is connected on this computer. No stream key is asked for, stored or read anywhere. */
import {S,name} from './state.js';
import {esc,icon,friendlyErr} from './util.js';
import {isFinal,project} from './engine.js';
import {buildSnapshot,normalizeRow} from './snapshot.js';
import {head,empty} from './ui.js';
import {cloudReady,loggedIn,fetchPublicOne,fetchBroadcast,setBroadcast} from './cloud.js';
import {PRESETS,EVENTS,POSITIONS,MAX_DELAY,cleanConfig,panel,youtubeId,secToClock,clockToSec,eventHead} from './overlay-presets.js';
import {obsClient} from './obs-client.js';
import {tr} from './i18n.js';

let st=null,chan=null,obs=null,timers=[];
const FIX='Your administrator needs to run database update 018 before graphics can be sent through the cloud. Preview and a direct OBS connection work without it.';
const missing=e=>/Could not find the function|schema cache|PGRST20|phccl_broadcasts|404/i.test(String(e?.message||''));

const choices=()=>{
 const own=S.db.matches.slice().reverse().sort((a,b)=>isFinal(a)-isFinal(b)).slice(0,40).map(m=>({id:m.id,label:`${name(m.teamA)} vs ${name(m.teamB)}`,live:!isFinal(m)}));
 const ids=new Set(own.map(x=>x.id));
 return [...own,...(S.pub.rows||[]).filter(r=>!ids.has(r.id)&&r.score_snapshot?.teamA).slice(0,20).map(r=>({id:r.id,label:`${r.score_snapshot.teamA} vs ${r.score_snapshot.teamB}`,live:r.score_snapshot.status!=='completed'}))];
};
const local=id=>S.db.matches.find(m=>m.id===id);
const rowNow=()=>{const m=local(st.id);return m?{id:m.id,score_snapshot:buildSnapshot(m,S.db,project),updated_at:new Date().toISOString()}:st.remote};
const overlayUrl=(q='')=>new URL(`overlay.html?m=${encodeURIComponent(st.id)}${q}`,location.href.split('#')[0]).href;
const label=id=>PRESETS.find(p=>p[0]===id)?.[1]||'';

export function shell(id){
 const list=choices();
 if(!list.length)return head('Broadcast Studio',{eyebrow:'Live graphics'})+empty('No match to broadcast','Start or schedule a match first. Its graphics then appear here.','<a class="btn primary" href="#/score">Go to scoring</a>');
 const cur=list.find(x=>x.id===id)||list.find(x=>x.live)||list[0];
 return `${head('Broadcast Studio',{eyebrow:'Live graphics',sub:'Graphics for OBS and YouTube Live'})}<div class="bs" id="bsRoot" data-id="${esc(cur.id)}">
 <label class="bs-pick"><span>Match</span><select data-bs="match">${list.map(x=>`<option value="${esc(x.id)}"${x.id===cur.id?' selected':''}>${esc(x.label)}${x.live?' · live':''}</option>`).join('')}</select></label>
 <div class="bs-grid"><section class="bs-main">
  <div class="card bs-mon"><div class="bs-mon-h"><div class="seg fit" role="tablist" style="--n:2"><button role="tab" data-bs="mon" data-v="draft" aria-selected="true">Preview</button><button role="tab" data-bs="mon" data-v="air" aria-selected="false">On air</button></div><select data-bs="bg" aria-label="Preview background"><option value="field">Ground</option><option value="dark">Dark</option><option value="light">Light</option></select></div>
   <div class="bs-frame" data-bg="field"><iframe title="Overlay preview" src="${esc(`overlay.html?m=${encodeURIComponent(cur.id)}&preview=1`)}" tabindex="-1"></iframe></div>
   <p class="bs-empty muted" id="bsEmpty" role="status"></p>
   <div class="bs-take"><div class="bs-air" id="bsAir" role="status"></div><button class="btn" data-bs="clear">Clear screen</button><button class="btn primary" data-bs="take">Put on air</button></div>
   <label class="chk"><input type="checkbox" data-bs="auto"><span>Send every change straight to air</span></label></div>
  <div class="card"><h3>Graphic</h3><div class="bs-presets" role="radiogroup" aria-label="Graphic">${PRESETS.map(([k,l,d])=>`<button type="button" role="radio" aria-checked="false" data-bs="preset" data-v="${k}"><b>${l}</b><small>${d}</small></button>`).join('')}</div>
   <div class="bs-lower" id="bsLower" hidden><label>First line<input data-bs="title" maxlength="60" placeholder="e.g. Chief guest"></label><label>Second line<input data-bs="line" maxlength="90" placeholder="Optional"></label></div></div>
 </section><section class="bs-side">
  <div class="card"><h3>Look and timing</h3>
   <label>Position<select data-bs="pos">${POSITIONS.map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select></label>
   <label class="bs-range"><span>Size <output data-out="scale"></output></span><input type="range" data-bs="scale" min="0.6" max="1.8" step="0.05"></label>
   <label class="bs-range"><span>Delay <output data-out="delay"></output></span><input type="range" data-bs="delay" min="0" max="${MAX_DELAY}" step="1"></label><p class="muted bs-hint">Set the delay so the score changes just after the ball is seen on the video.</p>
   <label class="chk"><input type="checkbox" data-bs="wp"><span>Win probability in the score panel</span></label></div>
  <div class="card"><h3>Automatic graphics</h3><p class="muted bs-hint">Shown for a few seconds when it happens. Play shows one now.</p>${EVENTS.map(([k,l])=>`<div class="bs-ev"><label class="chk"><input type="checkbox" data-bs="ev" data-v="${k}"><span>${l}</span></label><button class="btn sm" data-bs="play" data-v="${k}" aria-label="Play now: ${l}">Play</button></div>`).join('')}</div>
  <div class="card"><h3>OBS overlay link</h3><p class="muted bs-hint">In OBS add a Browser source with this link, 1920 × 1080. It follows this page.</p><div class="row"><button class="btn" data-bs="copy">${icon('link')}Copy link</button><button class="btn" data-bs="copypin">Copy link fixed to this graphic</button></div></div>
  <div class="card"><h3>YouTube Live</h3><label>Public video link<input data-bs="yt" inputmode="url" placeholder="https://youtube.com/live/…" autocomplete="off"></label><p class="muted bs-hint">Paste the link viewers open, never the stream key. Spectators can then watch on the match page.</p><div class="row"><button class="btn" data-bs="ytsave">Save video</button><button class="btn" data-bs="ytclear" id="bsYtClear" hidden>Remove</button></div>
   <div id="bsSync" hidden><label>Time shown on the video right now<input data-bs="vt" placeholder="e.g. 12:05" autocomplete="off"></label><div class="row"><button class="btn" data-bs="sync">Match video to balls</button></div><p class="muted bs-hint" id="bsSyncState"></p></div></div>
  <details class="card"><summary><b>Connect to OBS on this computer</b> <span class="muted">optional</span></summary><p class="muted bs-hint">Changes reach OBS at once, even without internet. In OBS open Tools, WebSocket Server Settings and turn the server on. The password is used once and not saved.</p>
   <form data-bs="obsform" class="bs-obs"><label>Port<input name="port" inputmode="numeric" value="4455"></label><label>Password<input name="pw" type="password" autocomplete="off"></label><button class="btn primary" type="submit" id="bsObsGo">Connect</button></form><div id="bsObs"></div></details>
 </section></div></div>`;
}

const $=s=>st?.root.querySelector(s);
const payload=mode=>({row:rowNow(),cfg:mode==='air'?st.air:st.draft});
function preview(){
 if(!st)return;const p=payload(st.mon);chan?.postMessage(p.row?p:{row:null});
 const row=p.row&&normalizeRow(p.row),shown=panel(p.cfg,row?.snap),e=$('#bsEmpty');
 e.textContent=p.cfg.preset==='clear'?'The screen is clear.':shown?'':!row?'Waiting for the score of this match.':p.cfg.preset==='lower'?'Write the first line below to see the name strap.':'Nothing to show for this graphic yet. It appears when the match has the numbers for it.';
}
function paint(){
 if(!st)return;const d=st.draft;
 st.root.querySelectorAll('[data-bs=preset]').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.v===d.preset)));
 st.root.querySelectorAll('[data-bs=mon]').forEach(b=>{const on=b.dataset.v===st.mon;b.setAttribute('aria-selected',String(on));b.classList.toggle('on',on)});
 st.root.querySelectorAll('[data-bs=ev]').forEach(b=>b.checked=d.events[b.dataset.v]);
 for(const k of ['pos','scale','delay','title','line']){const i=$(`[data-bs=${k}]`);if(document.activeElement!==i)i.value=d[k]}
 $('[data-bs=wp]').checked=d.wp;$('[data-bs=auto]').checked=st.auto;$('#bsLower').hidden=d.preset!=='lower';
 $('[data-out=scale]').textContent=Math.round(d.scale*100)+'%';$('[data-out=delay]').textContent=d.delay?`${d.delay} s`:tr('Off');
 const same=JSON.stringify({...d,play:0})===JSON.stringify({...st.air,play:0});
 $('#bsAir').innerHTML=`<small>${st.sent?'On air':'Not on air yet'}</small><b>${st.sent?esc(label(st.air.preset)):''}</b>`;$('#bsAir').dataset.on=String(st.sent&&st.air.preset!=='clear');
 $('[data-bs=take]').disabled=st.busy||(st.sent&&same);
 const yt=$('[data-bs=yt]');if(document.activeElement!==yt&&!yt.dataset.dirty)yt.value=st.video?`https://youtu.be/${st.video}`:'';
 $('#bsYtClear').hidden=!st.video;$('#bsSync').hidden=!st.video;$('#bsSyncState').textContent=st.zero?`Video started at ${new Date(st.zero).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}`:'';
 preview();
}
async function take(cfg,quiet){
 st.busy=true;const id=st.id,next=cleanConfig(cfg);let via=[];paint();
 try{
  if(obs?.ready){await obs.push({row:rowNow(),cfg:next});via.push('OBS')}
  if(cloudReady()&&loggedIn()){
   try{await setBroadcast(id,{overlay:next});via.push('cloud')}
   catch(e){if(!via.length)throw e;if(!missing(e))st.notice(friendlyErr(e.message),'bad')}
  }
  if(!st||st.id!==id)return false;
  if(!via.length)throw Error('Sign in to send graphics through the cloud, or connect OBS on this computer');
  st.air=next;st.sent=true;if(!quiet)st.notice(next.preset==='clear'?'Screen cleared':'On air','ok');return true;
 }catch(e){st?.notice(missing(e)?FIX:friendlyErr(e.message),'bad');return false}
 finally{if(st){st.busy=false;paint()}}
}
let autoT;const change=patch=>{st.draft=cleanConfig({...st.draft,...patch});paint();if(st.auto&&st.sent){clearTimeout(autoT);autoT=setTimeout(()=>st&&take(st.draft,true),350)}};
const copy=async url=>{try{await navigator.clipboard.writeText(url);st.notice('Link copied','ok')}catch{globalThis.prompt?.('Copy this link',url)}};
async function saveVideo(o,ok){try{const r=await setBroadcast(st.id,o);st.video=r?.video_id||'';st.zero=r?.video_zero_at||'';delete $('[data-bs=yt]').dataset.dirty;st.notice(ok,'ok');paint()}catch(e){st.notice(missing(e)?FIX:friendlyErr(e.message),'bad')}}

const DO={
 preset:b=>change({preset:b.dataset.v}),
 mon:b=>{st.mon=b.dataset.v;paint()},
 take:()=>take(st.draft),
 clear:()=>{st.draft=cleanConfig({...st.draft,preset:'clear'});take(st.draft)},
 play(b){
  const k={milestone:'fifty'}[b.dataset.v]||b.dataset.v,s=rowNow()?.score_snapshot,i=s?.innings?.at(-1);
  const line=k==='result'?s?.result||'':k==='fifty'?i?.striker||'':i?`${i.batting} ${i.runs}/${i.wickets}`:'',play={n:Date.now(),kind:k,line};
  st.draft=cleanConfig({...st.draft,play});paint();
  if(st.sent)take({...st.air,play},true);else st.notice(`${tr(eventHead(k))}: ${tr('shown in the preview only')}`)},
 copy:()=>copy(overlayUrl()),copypin:()=>copy(overlayUrl('&preset='+st.draft.preset)),
 ytsave(){const id=youtubeId($('[data-bs=yt]').value);if(!id)return st.notice('That is not a YouTube video link','bad');return saveVideo({video:id},'Video saved. It now shows on the public match page')},
 ytclear:()=>saveVideo({video:''},'Video removed'),
 sync(){const s=clockToSec($('[data-bs=vt]').value);if(s===null)return st.notice('Write the time as minutes and seconds, for example 12:05','bad');return saveVideo({zero:new Date(Date.now()-s*1000).toISOString()},`Video matched at ${secToClock(s)}`)},
 scene:b=>obs?.switchScene(b.dataset.v).catch(e=>st.notice(e.message,'bad')),
 async addsrc(){try{const n=await obs.addOverlay(overlayUrl(),st.scenes.current);st.notice(`Added to OBS: ${n}`,'ok')}catch(e){st.notice(e.message,'bad')}},
 obsoff(){obs?.close();obs=null;paintObs()},
};
function paintObs(){
 if(!st)return;const on=!!obs?.ready;$('.bs-obs').hidden=on;
 $('#bsObs').innerHTML=on?`<p class="bs-ok">${icon('check')}Connected to OBS</p><div class="bs-scenes">${(st.scenes?.list||[]).map(n=>`<button class="btn sm${n===st.scenes.current?' primary':''}" data-bs="scene" data-v="${esc(n)}" data-no-i18n>${esc(n)}</button>`).join('')}</div><div class="row"><button class="btn" data-bs="addsrc">Add overlay to this scene</button><button class="btn" data-bs="obsoff">Disconnect</button></div>`:'';
}
async function connectObs(f){
 const b=$('#bsObsGo');b.disabled=true;
 try{
  const c=obsClient({port:f.port.value,password:f.pw.value,onScenes:s=>{if(st){st.scenes=s;paintObs()}},onClose:()=>{obs=null;paintObs();st?.notice('OBS disconnected','bad')}});
  f.pw.value='';await c.connect();if(!st){c.close();return}obs=c;st.scenes=await c.scenes().catch(()=>({list:[],current:''}));paintObs();if(st.sent)push();
 }catch(e){st?.notice(e.message,'bad')}finally{b.disabled=false}
}
const push=()=>{if(obs?.ready&&st?.sent&&rowNow())obs.push({row:rowNow(),cfg:st.air}).catch(()=>{})};

export async function mount(root,{notice,go}){
 unmount();st={root,id:root.dataset.id,notice,mon:'draft',auto:false,sent:false,busy:false,remote:null,video:'',zero:'',draft:cleanConfig({}),air:cleanConfig({preset:'clear'})};
 const me=st;
 if('BroadcastChannel' in globalThis){chan=new BroadcastChannel('phccl-overlay');chan.onmessage=e=>{if(e.data?.hello)preview()}}
 root.addEventListener('click',e=>{const b=e.target.closest('button[data-bs]');if(b&&!b.disabled)DO[b.dataset.bs]?.(b)});
 root.addEventListener('submit',e=>{e.preventDefault();connectObs(e.target)});
 root.addEventListener('change',e=>{const t=e.target,k=t.dataset.bs;if(k==='match')go(t.value);else if(k==='bg')$('.bs-frame').dataset.bg=t.value;else if(k==='auto'){st.auto=t.checked}else if(k==='wp')change({wp:t.checked});else if(k==='pos')change({pos:t.value});else if(k==='ev')change({events:{...st.draft.events,[t.dataset.v]:t.checked}})});
 root.addEventListener('input',e=>{const t=e.target,k=t.dataset.bs;if(['scale','delay','title','line'].includes(k))change({[k]:t.value});else if(k==='yt')t.dataset.dirty='1'});
 paint();paintObs();
 const poll=async()=>{if(document.hidden||local(me.id))return;try{const r=await fetchPublicOne(me.id);if(st===me&&r){st.remote=r;preview()}}catch{}};
 if(cloudReady()){
  poll();fetchBroadcast(me.id,{fresh:loggedIn()}).then(r=>{if(st!==me||!r)return;st.video=r.video_id||'';st.zero=r.video_zero_at||'';if(r.overlay&&Object.keys(r.overlay).length){st.air=cleanConfig({...r.overlay,play:null});st.draft=st.air;st.sent=true}paint()}).catch(()=>{});
 }
 timers=[setInterval(poll,5000),setInterval(push,5000)];
}
/* the league was saved (a ball was scored): only the score changes, the page stays as it is */
export function refresh(){preview();push()}
export function unmount(){timers.forEach(clearInterval);timers=[];chan?.close();chan=null;clearTimeout(autoT);if(st)st=null}
