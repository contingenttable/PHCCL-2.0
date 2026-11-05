/* qm-pages.js — the two public pages a link opens: a captain's toss page and a scorer's invite page.
   #/v/toss/<token>         no account needed; the token is the permission (one side, one match, expires)
   #/v/score-invite/<token> sign in, then accept the invite (single use) */
import {esc,icon} from './util.js';
import {tossStatusByToken,tossByToken,acceptInvite,cloudReady,loggedIn} from './cloud.js';
import {coinHtml,tossTimeline,skeletonCards} from './qm-ui.js';
import {tossView} from './qm-toss.js';
import {clock} from './qm-time.js';

const msg=e=>/not valid any more/i.test(String(e?.message))?'This link has expired or was already replaced. Ask the Coordinator for a new one.':String(e?.message||e||'Something went wrong');
const shell=(title,inner)=>`<div class="reg-root"><a class="bc-crumb" href="#/v/live">${icon('back')}Back to live scores</a><div class="card" style="display:grid;gap:12px"><span class="eyebrow">Qwick Match</span><h1 style="margin:0">${esc(title)}</h1><div id="qp">${inner}</div></div></div>`;

export const tossPage=()=>shell('Match toss',skeletonCards(1));
export function mountToss(token){
 const root=document.getElementById('qp');if(!root)return;let timer=0;
 const load=async()=>{
  let t;try{t=await tossStatusByToken(token)}catch(e){root.innerHTML=`<p class="muted">${esc(msg(e))}</p>`;return}
  const names={a:t.team_a||'Home team',b:t.team_b||'Visiting team'},v=tossView(t,Date.now(),names),mine=names[t.my_side];
  const done=['done','auto'].includes(v.key);
  root.innerHTML=`<p class="muted" style="margin:0">You are the captain of <b>${esc(mine)}</b>.</p>
   ${coinHtml(v.key==='voided'?'void':done&&t.coin?t.coin:'idle')}
   <p style="text-align:center;margin:0"><b>${esc(v.label)}</b></p><p class="qm-note" style="text-align:center" data-sub>${esc(v.sub)}</p>
   ${t.may_flip?`<div class="qm-actions"><button class="btn primary" data-flip="heads">Call heads</button><button class="btn primary" data-flip="tails">Call tails</button></div>`:''}
   ${t.may_choose?`<div class="qm-actions"><button class="btn primary" data-pick="bat">${icon('bat')}We bat first</button><button class="btn primary" data-pick="bowl">${icon('ball')}We bowl first</button></div>`:''}
   ${!t.may_flip&&!t.may_choose&&!done&&v.key==='pending'?`<p class="qm-note">Waiting for the other captain to call, or for the window to open.</p>`:''}
   ${tossTimeline(t,names)}`;
  const go=async(action,val)=>{try{const c=root.querySelector('.qm-coin');if(action==='flip'&&c)c.dataset.state=val==='tails'?'flip-t':'flip';await tossByToken(token,action,val);await new Promise(r=>setTimeout(r,action==='flip'&&!matchMedia('(prefers-reduced-motion: reduce)').matches?1900:0));await load()}catch(e){root.insertAdjacentHTML('afterbegin',`<p class="qw-err" role="alert">${esc(msg(e))}</p>`)}};
  root.querySelectorAll('[data-flip]').forEach(b=>b.onclick=()=>go('flip',b.dataset.flip));
  root.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>go('choose',b.dataset.pick));
  clearInterval(timer);
  if(v.key==='choosing'&&t.elect_deadline){const end=new Date(t.elect_deadline).getTime();timer=setInterval(()=>{const n=root.querySelector('[data-sub]');if(!n||!document.body.contains(n)){clearInterval(timer);return}const left=end-Date.now();if(left<=0){clearInterval(timer);load();return}n.textContent=`${names[t.winner_side]} won the toss — bat or bowl? · ${clock(left)} left`},1000)}
  else if(!done&&v.key!=='voided')timer=setInterval(()=>{if(!document.body.contains(root)){clearInterval(timer);return}load()},8000);
 };
 load();
}

export const invitePage=()=>shell('Scoring invite',`<p class="muted">Checking your invite…</p>`);
export async function mountInvite(token,{onDone,goLogin}={}){
 const root=document.getElementById('qp');if(!root)return;
 if(!cloudReady()){root.innerHTML=`<p class="muted">The league is not connected on this device.</p>`;return}
 if(!loggedIn()){root.innerHTML=`<p>Sign in with your scorer account to accept this invite. It works once.</p><div class="qm-actions"><button class="btn primary" data-login>${icon('lock')}Sign in</button></div>`;root.querySelector('[data-login]').onclick=()=>goLogin?.();return}
 try{const r=await acceptInvite(token);
  root.innerHTML=`<p><b>You are now the ${esc(r?.slot==='backup'?'backup':'primary')} scorer.</b></p><p class="muted">${esc(r?.title||'The match')} is in your list.</p><div class="qm-actions"><a class="btn primary" href="#/home">${icon('zap')}Open my matches</a></div>`;
  onDone?.();
 }catch(e){root.innerHTML=`<p class="qw-err" role="alert">${esc(/not valid|expired|used/i.test(String(e?.message))?'This invite has expired or was already used. Ask for a new one.':msg(e))}</p>`}
}
