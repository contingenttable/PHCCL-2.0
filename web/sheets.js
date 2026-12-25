/* Bottom sheets / dialogs: player picker, wicket, extras, forms, confirm, search. All promise-based. */
import {esc,icon,avatar,compressImage,fx,friendlyErr} from './util.js';
import {S,name} from './state.js';
import {av} from './ui.js';
import {wideEvent,noBallEvent,overthrowEvent} from './qm-config.js';
import {hue,roleOf} from './playercard.js';
import {careerFor} from './insights.js';
import {project} from './engine.js';

let sheetSeq=0;
export function openSheet(title,html,{cls=''}={}){
 const root=document.getElementById('sheetRoot'),prev=document.activeElement,wrap=document.createElement('div'),titleId=`sheet-title-${++sheetSeq}`;
 wrap.className='sheet-wrap';
 wrap.innerHTML=`<div class="sheet-bg" data-close></div><section class="sheet ${cls}" role="dialog" aria-modal="true" aria-labelledby="${titleId}"><div class="grab" aria-hidden="true"></div><header class="sheet-head"><h2 id="${titleId}">${esc(title)}</h2><button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></header><div class="sheet-body">${html}</div></section>`;
 root.appendChild(wrap);document.body.classList.add('no-scroll');
 let resolve;const done=new Promise(r=>resolve=r);let closed=false;
 const focusable=()=>[...wrap.querySelectorAll('button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(x=>x.offsetParent!==null);
 const key=e=>{if(wrap!==root.lastElementChild)return;if(e.key==='Escape'){e.preventDefault();close(null);return}if(e.key!=='Tab')return;const els=focusable();if(!els.length){e.preventDefault();return}const first=els[0],last=els[els.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}};
 const close=(v=null)=>{if(closed)return;closed=true;document.removeEventListener('keydown',key);wrap.classList.remove('in');wrap.classList.add('out');
  setTimeout(()=>{wrap.remove();if(!root.children.length)document.body.classList.remove('no-scroll');try{prev?.focus?.()}catch{}},170);resolve(v)};
 document.addEventListener('keydown',key);
 wrap.addEventListener('click',e=>{if(e.target.closest('[data-close]'))close(null)});
 requestAnimationFrame(()=>{wrap.classList.add('in');(wrap.querySelector('[data-autofocus]')||wrap.querySelector('.sheet-body button, .sheet-body select'))?.focus({preventScroll:true})});
 return {el:wrap,body:wrap.querySelector('.sheet-body'),close,done};
}

export function confirmSheet(title,msg,{ok='Confirm',cancel='Cancel',danger=false}={}){
 const s=openSheet(title,`<p class="muted">${esc(msg)}</p><div class="sheet-actions"><button class="btn" data-close>${esc(cancel)}</button><button class="btn ${danger?'danger':'primary'}" data-ok>${esc(ok)}</button></div>`,{cls:'sm'});
 s.body.querySelector('[data-ok]').onclick=()=>s.close(true);return s.done.then(v=>!!v);
}

export function formSheet(title,fields,{submit='Save',danger=false,note=''}={}){
 const f=fields.map(x=>{const id='f_'+x.name,req=x.required?' required':'';
  if(x.type==='select')return `<label for="${id}">${esc(x.label)}</label><select id="${id}" name="${x.name}"${req}>${x.options.map(([v,l])=>`<option value="${esc(v)}"${String(v)===String(x.value??'')?' selected':''}>${esc(l)}</option>`).join('')}</select>`;
  if(x.type==='checks')return `<fieldset><legend>${esc(x.label)}</legend><div class="checks">${x.options.map(([v,l])=>`<label class="chk"><input type="checkbox" name="${x.name}" value="${esc(v)}"${(x.value||[]).includes(v)?' checked':''}><span>${esc(l)}</span></label>`).join('')||'<p class="muted">Nothing to choose yet.</p>'}</div></fieldset>`;
  if(x.type==='textarea')return `<label for="${id}">${esc(x.label)}</label><textarea id="${id}" name="${x.name}" rows="${x.rows||5}" placeholder="${esc(x.placeholder||'')}"${req}>${esc(x.value||'')}</textarea>`;
  if(x.type==='file')return `<label for="${id}">${esc(x.label)}</label>${x.current?`<div class="av-preview">${avatar(x.previewName||x.label,'lg',x.current)}</div>`:''}<input id="${id}" name="${x.name}" type="file" accept="${esc(x.accept||'image/*,.jpg,.jpeg,.png,.webp,.gif')}">${x.current?`<label class="chk"><input type="checkbox" name="${x.name}_clear"><span>Remove current image</span></label>`:''}`;
  return `<label for="${id}">${esc(x.label)}</label><input id="${id}" name="${x.name}" type="${x.type||'text'}" value="${esc(x.value??'')}" placeholder="${esc(x.placeholder||'')}"${x.min!=null?` min="${x.min}"`:''}${x.max!=null?` max="${x.max}"`:''}${x.maxlength?` maxlength="${x.maxlength}"`:' maxlength="120"'} autocomplete="${esc(x.autocomplete||'off')}"${x.inputmode?` inputmode="${x.inputmode}"`:''}${req}>`}).join('');
 const s=openSheet(title,`<form class="form">${f}${note?`<p class="mini">${esc(note)}</p>`:''}<p class="mini warn" id="ferr" hidden></p><div class="sheet-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn ${danger?'danger':'primary'}" type="submit">${esc(submit)}</button></div></form>`);
 const first=s.body.querySelector('input:not([type=file]),textarea');if(first&&matchMedia('(pointer:fine)').matches)first.focus();
 s.body.querySelector('form').onsubmit=async e=>{e.preventDefault();const err=s.body.querySelector('#ferr'),go=s.body.querySelector('[type=submit]');err.hidden=true;go.disabled=true;
  try{const out={};for(const x of fields){if(x.type==='checks')out[x.name]=[...s.body.querySelectorAll(`[name="${x.name}"]:checked`)].map(i=>i.value);
   else if(x.type==='file'){const inp=s.body.querySelector(`[name="${x.name}"]`),clr=s.body.querySelector(`[name="${x.name}_clear"]`);
    if(clr?.checked)out[x.name]='';else if(inp.files?.[0])out[x.name]=await compressImage(inp.files[0]);}
   else out[x.name]=s.body.querySelector(`[name="${x.name}"]`).value.trim()}s.close(out)}
  catch(ex){err.textContent=friendlyErr(ex.message)||'Could not save';err.hidden=false;go.disabled=false}};
 return s.done;
}

/* Choose an existing player or type a brand-new one. candidates: [{id,sub,disabled,note}] */
export const bowlersFirst=(cands,role)=>{
 const rank=c=>{const t=role(c.id);return c.disabled?4:c.today?0:/bowl/i.test(t)?1:/all/i.test(t)?2:3};
 return cands.map((c,i)=>({c,i,k:rank(c)})).sort((a,b)=>a.k-b.k||a.i-b.i).map(x=>x.c);
};
export function pickPlayer(title,candidates,{allowNew=true,hint='',bowling=false}={}){
 // Build career lookup for stats sub-line
 const by=Object.fromEntries(careerFor(S.db).map(r=>[r.id,r]));
 // Choosing a bowler: whoever is bowling today first, then bowlers and all-rounders, then the rest; those who cannot bowl now go last
 if(bowling)candidates=bowlersFirst(candidates,id=>{const p=S.db.players.find(x=>x.id===id);return p?roleOf(p,by[id]):''});
 const list=candidates.map(c=>{
  const p=S.db.players.find(x=>x.id===c.id);
  if(!p)return '';
  const h=hue(p.name);
  const r=by[p.id];
  const role=roleOf(p,r);
  const m=bowling?(r?.bowlingBalls?`Career: ${r.wickets} wickets · Eco ${fx(r.bowlingRuns*6/r.bowlingBalls,1)}`:''):r&&r.matches?(()=>{const avg=r.outs?fx(r.runs/r.outs,1):(r.runs?'n/o':'—');const sr=r.balls?fx(r.runs*100/r.balls,0):'—';return `${r.runs} runs · Avg ${avg} · SR ${sr}`})():null;
  const sub=c.disabled?(c.note||'Unavailable'):c.sub||'';
  // Role badge colour via hue
  const roleIc=/keep/i.test(role)?'check':/all/i.test(role)?'zap':/bowl/i.test(role)?'ball':/bat/i.test(role)?'bat':'users';
  return `<button class="pick pp-pick" data-id="${esc(c.id)}"${c.disabled?' disabled':''} style="--h:${h}">
   <div class="pp-av">${av(c.id,'md')}</div>
   <div class="pp-info">
    <b>${esc(p.name)}${p.nickName?` <small class="pcd-nick">"${esc(p.nickName)}"</small>`:''}</b>
    <span class="pp-role"><span class="chip chip-xs role" style="font-size:10px">${icon(roleIc,'chip-sm-ic')}${esc(role)}</span>${sub?` <small class="muted">${esc(sub)}</small>`:''}</span>
    ${m&&!c.disabled?`<small class="pp-stats">${esc(m)}</small>`:''}
   </div>
   ${icon('next','chev')}
  </button>`;
 }).join('')||'<p class="muted empty">No players left in this squad — add a new one below.</p>';
 const s=openSheet(title,`${hint?`<p class="mini">${esc(hint)}</p>`:''}<div class="picklist pp-list">${list}</div>${allowNew?`<form class="newp"><label for="np">Not listed? Add a new player</label><div class="inline"><input id="np" placeholder="Full name" maxlength="80" autocomplete="off"><button class="btn primary" type="submit">${icon('plus')}Add</button></div></form>`:''}`);
 s.body.addEventListener('click',e=>{const b=e.target.closest('.pick');if(b&&!b.disabled)s.close({id:b.dataset.id})});
 const f=s.body.querySelector('.newp');if(f)f.onsubmit=e=>{e.preventDefault();const v=f.querySelector('input').value.trim();if(v)s.close({newName:v})};
 return s.done;
}

const KINDS=[['bowled','Bowled'],['caught','Caught'],['lbw','LBW'],['run_out','Run out'],['stumped','Stumped'],['hit_wicket','Hit wicket'],['retired_out','Retired out'],['obstructing','Obstructing the field'],['handled_ball','Handled the ball'],['hit_twice','Hit the ball twice']];
const BOWLER_KINDS=['bowled','caught','lbw','stumped','hit_wicket'];
export function wicketSheet({striker,nonStriker,fielders,freeHit,bowler}){
 const st={kind:freeHit?'run_out':'bowled',who:striker,runs:0,del:'legal',fielder:'',assist:'',newField:''};
 const s=openSheet('Wicket!',`<div id="wk"></div>`);
 const chip=(attr,v,l,on,dis)=>`<button type="button" class="opt${on?' on':''}" ${attr}="${esc(v)}"${dis?' disabled':''}>${esc(l)}</button>`;
 const opts=(sel,empty)=>`<option value="">${esc(empty)}</option>`+fielders.map(id=>`<option value="${esc(id)}"${sel===id?' selected':''}>${esc(name(id))}</option>`).join('');
 const draw=()=>{const k=st.kind,needF=['caught','run_out','stumped'].includes(k);
  const EITHER=['run_out','retired_out','obstructing'],DKINDS=['run_out','stumped','hit_wicket','obstructing','handled_ball','hit_twice'];if(!EITHER.includes(k))st.who=striker;if(!DKINDS.includes(k))st.del='legal';else if(['stumped','hit_wicket'].includes(k)&&st.del==='noBall')st.del='legal';
  s.body.querySelector('#wk').innerHTML=`<h3 class="sh">How out?</h3><div class="opts">${KINDS.map(([v,l])=>chip('data-k',v,l,st.kind===v,freeHit&&BOWLER_KINDS.includes(v))).join('')}</div>${freeHit?'<p class="mini warn">Free hit — only run-out (or retired) is allowed.</p>':''}
  <h3 class="sh">Who is out?</h3><div class="opts">${[striker,nonStriker].filter(Boolean).map((id,i)=>chip('data-w',id,`${name(id)} ${i?'(non-striker)':'(striker)'}`,st.who===id,!EITHER.includes(k)&&id!==striker)).join('')}</div>
  ${k==='run_out'?`<h3 class="sh">Runs completed before the run-out</h3><div class="opts">${[0,1,2,3].map(n=>chip('data-r',n,n,st.runs===n)).join('')}</div>`:''}
${DKINDS.includes(k)?`<h3 class="sh">Delivery</h3><div class="opts">${[['legal','Normal'],['wide','Wide'],...(['stumped','hit_wicket'].includes(k)?[]:[['noBall','No ball']])].map(([v,l])=>chip('data-d',v,l,st.del===v)).join('')}</div>`:''}
  ${needF?`<h3 class="sh">${k==='caught'?'Caught by':k==='stumped'?'Wicket-keeper':'Fielder who threw / broke wicket'}</h3><select id="wf">${opts(st.fielder,'Select fielder')}</select><input id="wfn" placeholder="…or type a new fielder name" maxlength="80" value="${esc(st.newField)}">`:''}
  ${k==='run_out'?`<h3 class="sh">Assist (optional)</h3><select id="wa">${opts(st.assist,'None')}</select>`:''}
  <p class="mini" id="werr" role="alert"></p><div class="sheet-actions"><button class="btn" data-close>Cancel</button><button class="btn danger" id="wgo">Confirm wicket</button></div>`};
 draw();
 s.body.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
  if(t.dataset.k){st.kind=t.dataset.k;draw()}else if(t.dataset.w){st.who=t.dataset.w;draw()}else if(t.dataset.r!=null){st.runs=+t.dataset.r;draw()}else if(t.dataset.d){st.del=t.dataset.d;draw()}
  else if(t.id==='wgo'){const needF=['caught','run_out','stumped'].includes(st.kind);const fid=s.body.querySelector('#wf')?.value||'',nf=s.body.querySelector('#wfn')?.value.trim()||'';
   if(needF&&!fid&&!nf)return s.body.querySelector('#werr').textContent='Please choose the fielder.';
   s.close({kind:st.kind,playerId:st.who,fielderId:fid||null,newFielder:nf||null,assistId:s.body.querySelector('#wa')?.value||null,runs:st.runs,delivery:st.del})}});
 s.body.addEventListener('change',e=>{if(e.target.id==='wf'){st.fielder=e.target.value}if(e.target.id==='wa'){st.assist=e.target.value}});
 s.body.addEventListener('input',e=>{if(e.target.id==='wfn')st.newField=e.target.value});
 return s.done;
}

export function extrasSheet(type='wide',rules={},{submit='Add to score'}={}){
 const st={type,n:0,src:'bat'};
 const s=openSheet('Extras',`<div id="ex"></div>`,{cls:'sm'});
 const chip=(a,v,l,on)=>`<button type="button" class="opt${on?' on':''}" ${a}="${esc(v)}">${esc(l)}</button>`;
 const draw=()=>{const t=st.type;if(['bye','legBye'].includes(t)&&st.n<1)st.n=1;
  const nums=t==='wide'?[[0,'Wide only'],[1,'+1 run'],[2,'+2 runs'],[3,'+3 runs'],[4,'+4 (boundary)']]:t==='noBall'?[0,1,2,3,4,6].map(n=>[n,String(n)]):[1,2,3,4].map(n=>[n,String(n)]);
  s.body.querySelector('#ex').innerHTML=`<div class="opts">${[['wide','Wide'],['noBall','No ball'],['bye','Byes'],['legBye','Leg byes']].map(([v,l])=>chip('data-t',v,l,t===v)).join('')}</div>
  <h3 class="sh">${t==='wide'?'Additional runs':t==='noBall'?'Runs scored on the no-ball':'Runs'}</h3><div class="opts">${nums.map(([n,l])=>chip('data-n',n,l,st.n===n)).join('')}</div>
  ${t==='noBall'&&st.n>0?`<h3 class="sh">Runs came from</h3><div class="opts">${[['bat','Bat'],['bye','Byes'],['legBye','Leg byes']].map(([v,l])=>chip('data-s',v,l,st.src===v)).join('')}</div>`:''}
  <p class="mini">${t==='wide'||t==='noBall'?`The wide / no-ball penalty (${t==='wide'?(rules?.wideRuns||1):(rules?.noBallRuns||1)} run${(t==='wide'?(rules?.wideRuns||1):(rules?.noBallRuns||1))>1?'s':''}) is added automatically. The ball is not counted.`:'Counted as a legal ball; no runs charged to the bowler.'}</p>
  <p class="mini" style="margin-top:6px;color:var(--acc-text)">For overthrows, tap the <b>OT</b> button on the scoring pad.</p>
  <div class="sheet-actions"><button class="btn" data-close>Cancel</button><button class="btn primary" id="xgo">${esc(submit)}</button></div>`};
 draw();
 s.body.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.t){st.type=b.dataset.t;st.n=0;draw()}else if(b.dataset.n!=null){st.n=+b.dataset.n;draw()}else if(b.dataset.s){st.src=b.dataset.s;draw()}
  else if(b.id==='xgo'){const{type:t,n}=st;let d;
   if(t==='wide')d=wideEvent(rules,n);
   else if(t==='noBall')d=noBallEvent(rules,n,st.src);
   else d={[t]:n};
   s.close(d)}});
 return s.done;
}

/* ── Overthrow sheet ───────────────────────────────────────────────────────
   Correct flow per standard scoring apps:
   1. Select TOTAL runs on the delivery (physical + overthrow combined)
   2. Select how many runs were physically completed before the throw
   3. Optionally mark if this was on a Wide / No Ball / Bye / Leg Bye
   The app splits the runs correctly for batter stats and strike rotation.    */
export function overthrowSheet(rules={},{submit='Add to score'}={}){
 const st={delivery:'none',ran:0,ot:1,boundary:false,src:'bat'};
 const s=openSheet('Overthrow',`<div id="ot"></div>`,{cls:'sm'});
 const chip=(a,v,l,on)=>`<button type="button" class="opt${on?' on':''}" ${a}="${esc(v)}">${esc(l)}</button>`;
 const draw=()=>{
  const total=st.ran+st.ot,phys=st.ran+(st.boundary?0:st.ot);
  s.body.querySelector('#ot').innerHTML=`
  <h3 class="sh">Delivery</h3>
  <div class="opts">${[['none','Legal ball'],['wide','Wide'],['noBall','No ball'],['bye','Bye'],['legBye','Leg bye']].map(([v,l])=>chip('data-del',v,l,st.delivery===v)).join('')}</div>
  ${st.delivery==='noBall'?`<h3 class="sh">Runs came from</h3><div class="opts">${[['bat','Bat'],['bye','Byes'],['legBye','Leg byes']].map(([v,l])=>chip('data-src',v,l,st.src===v)).join('')}</div>`:''}
  <h3 class="sh">Runs the batters ran (before the throw)</h3>
  <div class="opts">${[0,1,2,3,4].map(n=>chip('data-ran',n,String(n),st.ran===n)).join('')}</div>
  <h3 class="sh">Overthrow runs</h3>
  <div class="opts">${[1,2,3,4,5,6].map(n=>chip('data-ot',n,String(n),st.ot===n)).join('')}</div>
  <div class="opts">${[[false,'Batters ran them'],[true,'Went to the boundary']].map(([v,l])=>chip('data-bd',String(v),l,st.boundary===v)).join('')}</div>
  <p class="mini" style="margin-top:8px"><b>${total}</b> run${total===1?'':'s'} on the ball${st.delivery==='wide'||st.delivery==='noBall'?' (plus the penalty, added automatically)':''} &middot; strike ${phys%2?'changes':'stays'} (${phys} physical run${phys===1?'':'s'}).</p>
  ${st.delivery==='wide'?'<p class="mini warn">All runs go as wides.</p>':''}
  ${st.delivery==='bye'||st.delivery==='legBye'?'<p class="mini warn">All runs go as extras (not charged to the bowler).</p>':''}
  ${st.delivery==='none'||(st.delivery==='noBall'&&st.src==='bat')?'<p class="mini">Runs are credited to the batter, but overthrow runs never count as a FOUR or SIX.</p>':''}
  <p class="mini warn" id="oterr" role="alert"></p>
  <div class="sheet-actions"><button class="btn" data-close>Cancel</button><button class="btn primary" id="otgo">${esc(submit)}</button></div>`};
 draw();
 s.body.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.del){st.delivery=b.dataset.del;draw()}
  else if(b.dataset.src){st.src=b.dataset.src;draw()}
  else if(b.dataset.ran!=null){st.ran=+b.dataset.ran;draw()}
  else if(b.dataset.ot!=null){st.ot=+b.dataset.ot;draw()}
  else if(b.dataset.bd!=null){st.boundary=b.dataset.bd==='true';draw()}
  else if(b.id==='otgo'){try{s.close(overthrowEvent(st,rules))}catch(err){s.body.querySelector('#oterr').textContent=err.message}}});
 return s.done;
}

/* Global search — grouped results, type filters, highlighted matches, recent searches, keyboard navigation. */
const RECENT_KEY='phccl-recent-search';
const recentGet=()=>{try{return JSON.parse(localStorage.getItem(RECENT_KEY)||'[]').filter(x=>x&&x.href&&x.title).slice(0,5)}catch{return[]}};
const recentAdd=r=>{try{localStorage.setItem(RECENT_KEY,JSON.stringify([r,...recentGet().filter(x=>x.href!==r.href)].slice(0,5)))}catch{}};
const hl=(text,toks)=>{const t=toks.filter(Boolean).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));if(!t.length)return esc(text);return String(text).split(new RegExp('('+t.join('|')+')','ig')).map((p,i)=>i%2?`<mark>${esc(p)}</mark>`:esc(p)).join('')};
export function searchSheet(){
 const s=openSheet('Search',`<div class="gs"><label class="gs-field">${icon('search')}<input id="q" data-autofocus type="search" role="combobox" aria-expanded="true" aria-controls="qr" placeholder="Players, teams, matches…" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="60" aria-label="Search players, teams and matches"><button type="button" class="gs-clear" aria-label="Clear search" hidden>${icon('x')}</button></label><div class="gs-tabs" role="tablist" aria-label="Result type"></div><div id="qr" class="gs-list" role="listbox" aria-label="Search results"></div><p class="gs-live sr" aria-live="polite"></p><div class="gs-foot" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>esc</kbd> close</span></div></div>`,{cls:'gs-sheet'});
 const $=sel=>s.body.querySelector(sel),input=$('#q'),list=$('#qr'),tabsEl=$('.gs-tabs'),clr=$('.gs-clear'),live=$('.gs-live');
 let kind='all';
 const teamOf=pid=>S.db.teams.find(t=>t.roster.includes(pid))?.name||'';
 const scoreOf=m=>{try{return m.innings.map(i=>{const p=project(i,m.rules);return `${p.runs}/${p.wickets}`}).join(' · ')}catch{return ''}};
 const item=(o,toks)=>`<a class="gs-item" role="option" href="${o.href}" data-close data-t="${esc(o.title)}" data-k="${o.kind}"><span class="gs-ic ${o.kind}">${o.src!==undefined?avatar(o.title,'sm',o.src):icon(o.icon)}</span><span class="gs-tx"><b>${hl(o.title,toks)}</b><small>${hl(o.sub,toks)}</small></span>${o.chip?`<span class="chip ${o.chip[1]}">${esc(o.chip[0])}</span>`:''}${icon('next','chev')}</a>`;
 const build=q=>{const db=S.db,toks=q.toLowerCase().split(/\s+/).filter(Boolean),has=(...f)=>{const h=f.join(' ').toLowerCase();return toks.every(t=>h.includes(t))};
  const teams=db.teams.filter(t=>has(t.name)).map(t=>{const rec=db.matches.filter(m=>m.status==='completed'&&(m.teamA===t.id||m.teamB===t.id)).length;return{kind:'team',href:'#/team/'+t.id,title:t.name,sub:`${t.roster.length} players · ${rec} played`,src:t.logo||''}});
  const players=db.players.filter(p=>has(p.name,p.nickName||'',teamOf(p.id),p.role||'',p.designation||'')).map(p=>({kind:'player',href:'#/player/'+p.id,title:p.name+(p.nickName?` “${p.nickName}”`:''),sub:[teamOf(p.id)||'Free player',p.designation||p.role].filter(Boolean).join(' · '),src:p.photo||''}));
  const matches=db.matches.filter(m=>has(name(m.teamA),name(m.teamB),m.status,(db.tournaments.find(t=>t.id===m.tournamentId)?.name)||'',m.result||'')).sort((a,b)=>(b.status==='live')-(a.status==='live')||String(b.createdAt).localeCompare(String(a.createdAt))).map(m=>({kind:'match',href:'#/match/'+m.id,title:`${name(m.teamA)} vs ${name(m.teamB)}`,sub:[scoreOf(m),m.result].filter(Boolean).join(' · ')||`${m.overs} overs`,icon:'bat',chip:m.status==='live'?['LIVE','live']:m.status==='completed'?['Result','done']:[m.status,'']}));
  return{toks,groups:[['team','Teams',teams],['player','Players',players],['match','Matches',matches]]}};
 const paint=()=>{const q=input.value.trim();clr.hidden=!q;
  if(!q){const rec=recentGet(),liveM=S.db.matches.find(m=>m.status==='live');
   const quick=[liveM&&{kind:'match',href:'#/match/'+liveM.id,title:`${name(liveM.teamA)} vs ${name(liveM.teamB)}`,sub:'In play now · '+scoreOf(liveM),icon:'radio',chip:['LIVE','live']},...S.db.teams.slice(0,4).map(t=>({kind:'team',href:'#/team/'+t.id,title:t.name,sub:`${t.roster.length} players`,src:t.logo||''}))].filter(Boolean);
   tabsEl.hidden=true;
   list.innerHTML=(rec.length?`<div class="gs-h"><span>${icon('clock')}Recent</span><button type="button" class="gs-link" data-clear-recent>Clear</button></div>${rec.map(r=>item({kind:r.kind||'team',href:r.href,title:r.title,sub:r.sub||'',icon:r.kind==='match'?'bat':r.kind==='player'?'user':'users'},[])).join('')}`:'')
    +(quick.length?`<div class="gs-h"><span>${icon('zap')}Quick access</span></div>${quick.map(o=>item(o,[])).join('')}`:'<div class="gs-empty"><div class="gs-eic">'+icon('search')+'</div><b>Start typing</b><small>Find any player, team or match.</small></div>');
   live.textContent='';return}
  tabsEl.hidden=false;const{toks,groups}=build(q),total=groups.reduce((n,g)=>n+g[2].length,0);
  tabsEl.innerHTML=[['all','All',total],...groups.map(g=>[g[0],g[1],g[2].length])].map(([k,l,n])=>`<button type="button" role="tab" aria-selected="${k===kind}" class="${k===kind?'on':''}" data-kind="${k}"${n?'':' data-zero'}>${l}<em>${n}</em></button>`).join('');
  const shown=groups.filter(g=>(kind==='all'||kind===g[0])&&g[2].length);
  list.innerHTML=shown.length?shown.map(([k,l,rows])=>`<div class="gs-h"><span>${l}</span><em>${rows.length}</em></div>${rows.slice(0,kind==='all'?5:30).map(o=>item(o,toks)).join('')}${kind==='all'&&rows.length>5?`<button type="button" class="gs-more" data-kind="${k}">Show all ${rows.length} ${l.toLowerCase()}</button>`:''}`).join(''):`<div class="gs-empty"><div class="gs-eic">${icon('search')}</div><b>No results for “${esc(q)}”</b><small>Check the spelling, or try a team or player name.</small></div>`;
  live.textContent=total?`${total} result${total>1?'s':''}`:'No results'};
 input.addEventListener('input',()=>{kind='all';paint()});
 clr.addEventListener('click',()=>{input.value='';kind='all';paint();input.focus()});
 s.body.addEventListener('click',e=>{const k=e.target.closest('[data-kind]:not(a)');if(k){kind=k.dataset.kind;paint();return}
  if(e.target.closest('[data-clear-recent]')){try{localStorage.removeItem(RECENT_KEY)}catch{}paint();return}
  const a=e.target.closest('a.gs-item');if(a)recentAdd({href:a.getAttribute('href'),title:a.dataset.t,kind:a.dataset.k,sub:a.querySelector('small')?.textContent||''})});
 s.body.addEventListener('keydown',e=>{if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;const items=[...list.querySelectorAll('a.gs-item')];if(!items.length)return;e.preventDefault();
  const i=items.indexOf(document.activeElement);let n=e.key==='ArrowDown'?i+1:i-1;if(n<0){input.focus();return}items[Math.min(n,items.length-1)].focus()});
 input.addEventListener('keydown',e=>{if(e.key==='Enter'){const f=list.querySelector('a.gs-item');if(f){e.preventDefault();f.click()}}});
 paint();return s.done;
}
