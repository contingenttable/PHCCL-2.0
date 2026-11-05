/* qm-wizard.js — the 5-step "New match" flow: Teams ➔ Venue & Time ➔ Toss Rules ➔ Scorer Setup ➔ Summary.
   Returns a plain spec object (or null if cancelled); the app turns it into a match. The draft survives a closed sheet. */
import {openSheet} from './sheets.js';
import {esc,icon} from './util.js';
import {PRESETS,normalizeRules,summarizeRules} from './qm-config.js';
import {WINDOWS,CALLERS,POLICIES,TOSS_DEFAULTS} from './qm-toss.js';
import {startPresets,toLocalInput,shortWhen} from './qm-time.js';

const DRAFT='phccl-qm-draft';
const STEPS=['Teams','Venue & Time','Toss Rules','Scorer Setup','Summary'];
const store={get(){try{return JSON.parse(localStorage.getItem(DRAFT)||'null')}catch{return null}},set(v){try{localStorage.setItem(DRAFT,JSON.stringify(v))}catch{}},clear(){try{localStorage.removeItem(DRAFT)}catch{}}};
export const clearDraft=()=>store.clear();

const blankSpec=()=>({a:'',b:'',overs:10,players:11,wide:1,noBall:1,freeHit:true,maxb:'',venue:'',when:'now',at:'',
 toss:'remote',tossWindow:TOSS_DEFAULTS.open_min,tossCaller:TOSS_DEFAULTS.caller,tossPolicy:TOSS_DEFAULTS.policy,
 scorer:'me',scorerEmail:'',backupEmail:''});

/* ctx: {teams:[names], connected:bool, mayAssign:bool, mayOpen:bool, settings:{...}} */
export function openWizard(ctx){
 const draft=store.get(),st={...blankSpec(),...(draft?.st||{})};let step=Math.min(draft?.step||0,4);
 const connected=!!ctx.connected;
 if(!connected){st.toss='manual';st.scorer='me'}
 const s=openSheet('New match','<div id="qw"></div>',{cls:'qw'});
 let finished=false,err='';
 const save=()=>store.set({st,step});
 const val=n=>s.body.querySelector(`[name="${n}"]`);
 const read=()=>{
  if(step===0){st.a=val('a').value.trim().replace(/\s+/g,' ');st.b=val('b').value.trim().replace(/\s+/g,' ');st.overs=+val('overs').value;st.players=+val('players').value;
   st.wide=+val('wide').value;st.noBall=+val('noBall').value;st.freeHit=val('freeHit').checked;st.maxb=val('maxb').value.trim()}
  if(step===1){st.venue=val('venue').value.trim().slice(0,80);if(st.when==='custom')st.at=val('at').value}
  if(step===2&&connected){const w=val('win');if(w)st.tossWindow=+w.value;const c=val('caller');if(c)st.tossCaller=c.value;const p=val('policy');if(p)st.tossPolicy=p.value}
  if(step===3){const e=val('email');if(e)st.scorerEmail=e.value.trim();const b=val('backup');if(b)st.backupEmail=b.value.trim()}
 };
 const validate=()=>{
  if(step===0){
   if(!st.a||!st.b)return 'Enter both team names';
   if(st.a.toLowerCase()===st.b.toLowerCase())return 'The two teams must be different';
   try{normalizeRules({overs:st.overs,maxWickets:st.players-1,wideRuns:st.wide,noBallRuns:st.noBall,freeHit:st.freeHit,maxOversPerBowler:st.maxb||null})}catch(e){return e.message}
   if(!Number.isInteger(st.players)||st.players<2||st.players>15)return 'Players per side must be 2–15';
  }
  if(step===1){
   if(st.when==='custom'){if(!st.at)return 'Pick a date and time';if(isNaN(new Date(st.at)))return 'That date is not valid'}
  }
  if(step===3){
   if(st.scorer==='email'&&!st.scorerEmail)return 'Enter the scorer’s username or e-mail';
  }
  return '';
 };
 const whenAt=()=>st.when==='now'?null:st.when==='custom'?(st.at?new Date(st.at):null):(()=>{const p=startPresets().find(x=>x.id===st.when);return p?.at||null})();
 const choice=(name,v,title,sub,on)=>`<button type="button" class="qw-choice${on?' on':''}" data-set="${name}" data-v="${esc(v)}" aria-pressed="${on}"><b>${esc(title)}</b>${sub?`<small>${esc(sub)}</small>`:''}</button>`;
 const field=(label,inner)=>`<div><label>${esc(label)}</label>${inner}</div>`;
 const bodyFor=()=>{
  if(step===0)return `
   <datalist id="qw-teams">${(ctx.teams||[]).map(t=>`<option value="${esc(t)}">`).join('')}</datalist>
   ${field('Team A (home)',`<input name="a" value="${esc(st.a)}" maxlength="60" list="qw-teams" placeholder="e.g. Khaata Warriors" autocomplete="off">`)}
   ${field('Team B (visitor)',`<input name="b" value="${esc(st.b)}" maxlength="60" list="qw-teams" placeholder="e.g. Phantom Smashers" autocomplete="off">`)}
   <div><label>Format</label><div class="opts">${PRESETS.map(([l,o])=>`<button type="button" class="opt${st.overs===o?' on':''}" data-set="overs" data-v="${o}">${l}</button>`).join('')}</div></div>
   <div class="row2">${field('Overs',`<input name="overs" type="number" min="1" max="50" value="${st.overs}">`)}${field('Players per side',`<input name="players" type="number" min="2" max="15" value="${st.players}">`)}</div>
   <details><summary class="muted">Scoring rules (optional)</summary><div class="qw-body" style="margin-top:10px">
    <div class="row2">${field('Wide penalty',`<input name="wide" type="number" min="1" max="5" value="${st.wide}">`)}${field('No-ball penalty',`<input name="noBall" type="number" min="1" max="5" value="${st.noBall}">`)}</div>
    ${field('Max overs per bowler',`<input name="maxb" type="number" min="1" max="50" value="${esc(st.maxb)}" placeholder="No limit">`)}
    <label class="chk"><input type="checkbox" name="freeHit"${st.freeHit?' checked':''}><span>Free hit after a no-ball</span></label>
    <p class="mini">Powerplay, super over and scorer permissions are in the match Settings once it exists.</p></div></details>`;
  if(step===1)return `
   ${field('Venue (optional)',`<input name="venue" value="${esc(st.venue)}" maxlength="80" placeholder="e.g. Sector 21 Ground">`)}
   <div><label>Start</label><div class="opts">${startPresets().map(p=>`<button type="button" class="opt${st.when===p.id?' on':''}" data-set="when" data-v="${p.id}">${esc(p.label)}</button>`).join('')}</div></div>
   ${st.when==='custom'?field('Date & time',`<input name="at" type="datetime-local" value="${esc(st.at||toLocalInput(new Date(Date.now()+36e5)))}">`):''}
   <p class="mini">${st.when==='now'?'The match starts as soon as you finish.':'It appears under “Matches” and the scorer is reminded as the start gets close.'}</p>`;
  if(step===2){
   if(!connected)return `${choice('toss','manual','In person','The scorer records who won and what they chose, at the ground.',true)}<p class="mini">Remote and automatic tosses need a signed-in league connection.</p>`;
   return `${choice('toss','manual','In person','The scorer records the result at the ground.',st.toss==='manual')}
    ${choice('toss','remote','Remote link','Each captain gets a link. The coin is flipped by the server, so it can’t be rigged.',st.toss==='remote')}
    ${choice('toss','auto','Automatic only','No one needs to do anything. The toss is decided when the window closes.',st.toss==='auto')}
    ${st.toss!=='manual'?`<div class="qw-body">
     ${field('Toss window opens',`<select name="win">${WINDOWS.map(([m,l])=>`<option value="${m}"${st.tossWindow===m?' selected':''}>${esc(l)}</option>`).join('')}</select>`)}
     ${st.toss==='remote'?field('Who calls',`<select name="caller">${CALLERS.map(([v,l])=>`<option value="${v}"${st.tossCaller===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`):''}
     ${field('If nobody tosses in time',`<select name="policy">${POLICIES.map(([v,l])=>`<option value="${v}"${st.tossPolicy===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`)}
     <p class="mini">An automatic toss is always labelled as automatic in the match timeline.</p></div>`:''}`;
  }
  if(step===3){
   if(!connected)return `${choice('scorer','me','This device','Anyone with this device’s PIN can score.',true)}<p class="mini">Sign in to assign a scorer, open a claim queue or send an invite link.</p>`;
   return `${choice('scorer','me','Me','You score this match.',st.scorer==='me')}
    ${ctx.mayAssign?choice('scorer','email','A specific account','Only that person can score it.',st.scorer==='email'):''}
    ${choice('scorer','nominee','Team’s own scorer','Use the scorer each team nominated, if any.',st.scorer==='nominee')}
    ${ctx.mayOpen?choice('scorer','open','Open to claim','It goes into the “Needs a scorer” queue. Trusted scorers claim instantly; new ones need approval.',st.scorer==='open'):''}
    ${choice('scorer','invite','Invite link','You get a link and QR code to send to someone. It works once and expires in 48 hours.',st.scorer==='invite')}
    ${st.scorer==='email'?field('Scorer username or e-mail',`<input name="email" value="${esc(st.scorerEmail)}" maxlength="120" autocomplete="off">`):''}
    ${['me','email','nominee'].includes(st.scorer)?field('Backup scorer (optional)',`<input name="backup" value="${esc(st.backupEmail)}" maxlength="120" autocomplete="off" placeholder="Takes over if the main scorer drops out">`):''}`;
  }
  const at=whenAt(),r=normalizeRules({overs:st.overs,maxWickets:st.players-1,wideRuns:st.wide,noBallRuns:st.noBall,freeHit:st.freeHit,maxOversPerBowler:st.maxb||null});
  const tossT={manual:'In person',remote:'Remote link',auto:'Automatic'}[st.toss];
  const scT={me:'You',email:st.scorerEmail,nominee:'Team’s own scorer',open:'Open to claim',invite:'Invite link'}[st.scorer];
  const rows=[['Match',`${st.a} v ${st.b}`],['Format',summarizeRules(r)],['Venue',st.venue||'—'],['Start',at?shortWhen(at):'Now'],
   ['Toss',tossT+(st.toss!=='manual'?` · opens ${WINDOWS.find(w=>w[0]===st.tossWindow)?.[1]?.toLowerCase()||''}`:'')],['Scorer',scT+(st.backupEmail?` · backup ${st.backupEmail}`:'')]];
  return `<div class="qw-sum">${rows.map(([k,v])=>`<div class="row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
 };
 const draw=()=>{
  save();
  s.body.querySelector('#qw').innerHTML=`<ol class="qw-steps" aria-label="Progress">${STEPS.map((t,i)=>`<li class="${i<step?'done':i===step?'on':''}"${i===step?' aria-current="step"':''}><span>${esc(t)}</span></li>`).join('')}</ol>
   <form class="form qw-body" novalidate>${bodyFor()}${err?`<p class="qw-err" role="alert">${esc(err)}</p>`:''}
   <div class="sheet-actions">${step===0?`<button type="button" class="btn" data-close>Cancel</button>`:`<button type="button" class="btn" data-back>${icon('back')}Back</button>`}
   <button class="btn primary" type="submit">${step===4?`${icon('zap')}${st.when==='now'?'Create & start':'Create match'}`:'Next'}</button></div></form>`;
  const f=s.body.querySelector('form');
  f.onsubmit=e=>{e.preventDefault();try{read()}catch{}err=validate();
   if(err)return draw();
   if(step<4){step++;err='';return draw()}
   finished=true;store.clear();s.close({...st,at:whenAt()?whenAt().toISOString():'',connected})};
  const back=s.body.querySelector('[data-back]');if(back)back.onclick=()=>{try{read()}catch{}err='';step--;draw()};
  s.body.querySelectorAll('[data-set]').forEach(b=>b.onclick=()=>{try{read()}catch{}
   const k=b.dataset.set,v=b.dataset.v;st[k]=['overs'].includes(k)?+v:v;if(k==='overs')st.maxb=st.maxb;err='';draw()});
  s.body.querySelector('input:not([type=checkbox]),select')?.focus({preventScroll:true});
 };
 draw();
 return s.done.then(v=>{if(!finished&&v==null){try{read()}catch{}save()}return v});
}
