/* qm-actions.js — click handlers for Qwick Match 2.0 (toss, repair, settings, queue, invites).
   Wired into app.js through makeActions(ctx); ctx supplies the app's own helpers so this file has no circular imports. */
import {openSheet,formSheet} from './sheets.js';
import {esc,icon,friendlyErr} from './util.js';
import * as C from './cloud.js';
import {classify} from './assign.js';
import {coinHtml,qrSvg,queueCard,skeletonCards,emptyState,tierBadge,tossTimeline} from './qm-ui.js';
import {tossView,tossFromServer,applyToss,mayCall,tossLinkUrl,inviteLinkUrl,sidesOf} from './qm-toss.js';
import {normalizeRules,normalizePerms,checkPermissions,clampPerms,PERM_LEVELS,PERM_LABELS,toEngineRules,DEFAULT_RULES} from './qm-config.js';
import {claimCta,sortQueue,nextTier} from './qm-claim.js';
import {clock} from './qm-time.js';

const copy=async t=>{try{await navigator.clipboard.writeText(t);return true}catch{return false}};
const origin=()=>location.origin+location.pathname;
const msg=e=>{const c=classify(e);return /Could not find the function|schema cache/i.test(String(e?.message))?'A database update is needed — ask the administrator to apply the latest update first':c.text};

export function makeActions(ctx){
 const {S,notice,refresh,save}=ctx;
 const isAdmin=()=>ctx.isAdmin?.()??false;
 const rowOf=id=>(S.assigned?.rows||[]).find(r=>r.match_id===id);
 const localOf=id=>S.db.matches.find(m=>m.id===id);
 const namesOf=row=>({a:row?.team_a||row?.setup?.battingFirst?.name||'Team A',b:row?.team_b||row?.setup?.bowlingFirst?.name||'Team B'});

 /* put a decided server toss onto the local match (if this device has it) */
 const applyServerToss=(id,t)=>{const m=localOf(id);if(!m||!t)return;const tt=tossFromServer(t,m);if(!tt)return;try{applyToss(m,tt);save()}catch(e){notice(e.message,'bad')}};

 const linkBlock=(title,url)=>`<div class="stack"><b>${esc(title)}</b><div class="qm-link"><input readonly value="${esc(url)}" aria-label="${esc(title)}"><button class="btn" data-copy="${esc(url)}">${icon('share')}Copy</button></div>${qrSvg(url)}</div>`;
 const wireCopy=body=>body.querySelectorAll('[data-copy]').forEach(b=>b.onclick=async()=>notice(await copy(b.dataset.copy)?'Link copied':'Copy failed — select the text and copy it','ok'));

 const A={};

 /* ───── Smart Toss ───── */
 A.tossopen=async el=>{
  const id=el.dataset.id,row=rowOf(id),names=namesOf(row);
  const s=openSheet('Toss',`<div id="ts">${skeletonCards(1)}</div>`);
  let timer=0;s.done.then(()=>clearInterval(timer));
  const load=async()=>{
   let t;try{t=await C.getToss(id)}catch(e){s.body.querySelector('#ts').innerHTML=`<p class="muted">${esc(msg(e))}</p>`;return}
   const v=tossView(t,Date.now(),names);
   const done=['done','auto'].includes(v.key);
   const coin=t.coin||'';
   s.body.querySelector('#ts').innerHTML=`${coinHtml(v.key==='voided'?'void':done&&coin?coin:'idle')}
    <p style="text-align:center;margin:0"><b>${esc(v.label)}</b>${v.badge?` <span class="qm-pill" data-tone="${v.key==='auto'?'info':'acc'}">${esc(v.badge)}</span>`:''}</p>
    <p class="qm-note" style="text-align:center" data-sub>${esc(v.sub)}</p>
    ${tossTimeline(t,names)}
    ${v.key==='pending'||v.key==='overdue'?`<form class="form" id="tf">
      <label>Who calls?</label><select name="side"><option value="b">${esc(names.b)}</option><option value="a">${esc(names.a)}</option></select>
      <label>Call</label><select name="call"><option value="heads">Heads</option><option value="tails">Tails</option></select>
      <button class="btn primary" type="submit">${icon('swap')}Flip the coin</button></form>
     <details><summary class="muted">Toss was done in person</summary><form class="form" id="tr">
      <label>Winner</label><select name="w"><option value="a">${esc(names.a)}</option><option value="b">${esc(names.b)}</option></select>
      <label>Chose to</label><select name="e"><option value="bat">Bat</option><option value="bowl">Bowl</option></select>
      <button class="btn" type="submit">Record result</button></form></details>
     <div class="qm-actions" style="margin-top:10px"><button class="btn" data-link="a">${icon('share')}Link for ${esc(names.a)}</button><button class="btn" data-link="b">${icon('share')}Link for ${esc(names.b)}</button></div>
     ${v.key==='overdue'?`<div class="qm-actions" style="margin-top:8px"><button class="btn" data-auto>${icon('zap')}Run auto-toss now</button></div>`:''}`:''}
    ${v.key==='choosing'?`<div class="qm-actions"><button class="btn primary" data-elect="bat">${icon('bat')}${esc(names[t.winner_side])} bats first</button><button class="btn primary" data-elect="bowl">${icon('ball')}${esc(names[t.winner_side])} bowls first</button></div>`:''}
    ${v.key==='done'||v.key==='auto'?`<div class="qm-actions" style="margin-top:8px"><button class="btn danger" data-void>${icon('undo')}Void toss</button></div>`:''}
    <div id="lk"></div>`;
   const body=s.body;
   const run=async fn=>{try{const r=await fn();applyServerToss(id,r);await refresh();await load()}catch(e){notice(msg(e),'bad')}};
   const tf=body.querySelector('#tf');if(tf)tf.onsubmit=e=>{e.preventDefault();const f=new FormData(tf);
    const c=body.querySelector('.qm-coin');if(c)c.dataset.state=f.get('call')==='tails'?'flip-t':'flip';
    run(async()=>{const r=await C.doToss(id,f.get('side'),f.get('call'));await new Promise(r=>setTimeout(r,matchMedia('(prefers-reduced-motion: reduce)').matches?0:1900));return r})};
   const tr=body.querySelector('#tr');if(tr)tr.onsubmit=e=>{e.preventDefault();const f=new FormData(tr);run(()=>C.recordToss(id,f.get('w'),f.get('e')))};
   body.querySelectorAll('[data-elect]').forEach(b=>b.onclick=()=>run(()=>C.tossChoose(id,t.winner_side,b.dataset.elect)));
   const au=body.querySelector('[data-auto]');if(au)au.onclick=()=>run(async()=>{await C.resolveDueTosses();return C.getToss(id)});
   const vd=body.querySelector('[data-void]');if(vd)vd.onclick=async()=>{const r=await formSheet('Void the toss',[{name:'reason',label:'Reason (kept in the audit log)',required:true,maxlength:150}],{submit:'Void and redo',danger:true,note:'Only possible before the first ball.'});if(r)run(()=>C.voidToss(id,true,r.reason))};
   body.querySelectorAll('[data-link]').forEach(b=>b.onclick=async()=>{try{const r=await C.tossLink(id,b.dataset.link);body.querySelector('#lk').innerHTML=linkBlock(`Toss link for ${names[b.dataset.link]}`,tossLinkUrl(origin(),r.token));wireCopy(body)}catch(e){notice(msg(e),'bad')}});
   clearInterval(timer);
   if(v.key==='choosing'&&t.elect_deadline){const end=new Date(t.elect_deadline).getTime();timer=setInterval(()=>{const left=end-Date.now();const n=body.querySelector('[data-sub]');if(!n||left<=0){clearInterval(timer);if(left<=0)load();return}n.textContent=`${names[t.winner_side]} won the toss — bat or bowl? · ${clock(left)} left`},1000)}
  };
  load();
 };

 /* ───── repair a match that was saved without team details (the "registered without team details" bug) ───── */
 A.repairsetup=async el=>{
  const id=el.dataset.id,row=rowOf(id),m=localOf(id),names=namesOf(row);
  const v=await formSheet('Fix team details',[{name:'a',label:'Team A',value:m?ctx.name(sidesOf(m).a):names.a,required:true,maxlength:60},{name:'b',label:'Team B',value:m?ctx.name(sidesOf(m).b):names.b,required:true,maxlength:60}],
   {submit:'Save team details',note:'This match was saved without team names. Enter them once and it opens normally. Players can be added when you start scoring.'});
  if(!v)return;
  if(v.a.toLowerCase()===v.b.toLowerCase())return notice('The two teams must be different','bad');
  const side=(n,tid)=>({id:tid,cloudId:'',name:n,players:(ctx.rosterNames?.(tid)||[])});
  const ta=ctx.findTeam?.(v.a),tb=ctx.findTeam?.(v.b);
  try{await C.repairMatchSetup(id,{v:1,battingFirst:side(v.a,ta?.id||crypto.randomUUID()),bowlingFirst:side(v.b,tb?.id||crypto.randomUUID()),teamIds:[],overs:row?.overs||10,rules:row?.rules||{},venue:row?.setup?.venue||'',scheduledAt:row?.scheduled_at||''});
   notice('Team details saved','ok');await refresh()}catch(e){notice(msg(e),'bad')}
 };

 /* ───── per-match settings: Rules · Permissions · Scorers ───── */
 A.matchsettings=async el=>{
  const id=el.dataset.id,row=rowOf(id);if(!row)return notice('That match is no longer assigned to you','bad');
  const ceiling=S.settings?.perm_ceiling||null,m=localOf(id);
  const started=!!m&&m.innings.some(i=>i.events.some(e=>e.type==='ball'));
  let rules,perms;try{rules=normalizeRules({overs:row.overs||10,...(row.rules||{})})}catch{rules=normalizeRules({overs:row.overs||10})}
  perms=clampPerms(row.permissions,ceiling);
  let tab='rules';
  const s=openSheet('Match settings','<div id="ms"></div>');
  const sel=(n,list,cur)=>`<select name="${n}">${list.map(([v,l])=>`<option value="${esc(v)}"${String(v)===String(cur)?' selected':''}>${esc(l)}</option>`).join('')}</select>`;
  const draw=()=>{
   const b=s.body.querySelector('#ms');
   const tabs=`<div class="qs-tabs" role="tablist">${[['rules','Rules'],['perms','Permissions'],['scorers','Scorers']].map(([k,l])=>`<button type="button" role="tab" class="btn${tab===k?' primary':''}" data-tab="${k}" aria-selected="${tab===k}">${l}</button>`).join('')}</div>`;
   let inner='';
   if(tab==='rules')inner=`<form class="form" id="fr">${started?'<p class="mini warn">Scoring has started, so these rules are locked for this match.</p>':''}
    <fieldset ${started?'disabled':''} style="border:0;padding:0;margin:0">
    <div class="row2"><span><label>Overs</label><input name="overs" type="number" min="1" max="50" value="${rules.overs}"></span><span><label>Wickets</label><input name="maxWickets" type="number" min="1" max="14" value="${rules.maxWickets}"></span></div>
    <div class="row2"><span><label>Wide penalty</label><input name="wideRuns" type="number" min="1" max="5" value="${rules.wideRuns}"></span><span><label>No-ball penalty</label><input name="noBallRuns" type="number" min="1" max="5" value="${rules.noBallRuns}"></span></div>
    <label>Max overs per bowler</label><input name="maxb" type="number" min="1" max="50" value="${rules.maxOversPerBowler||''}" placeholder="No limit">
    <label class="chk"><input type="checkbox" name="freeHit"${rules.freeHit?' checked':''}><span>Free hit after a no-ball</span></label>
    <label>Powerplay (from–to overs, one per line)</label><textarea name="pp" rows="2" placeholder="1-3">${esc(rules.powerplay.map(p=>`${p.from}-${p.to}`).join('\n'))}</textarea>
    <label class="chk"><input type="checkbox" name="so"${rules.superOver.enabled?' checked':''}><span>Super over if the scores are tied</span></label>
    </fieldset><p class="mini warn" id="er" hidden></p><button class="btn primary" type="submit"${started?' disabled':''}>Save rules</button></form>`;
   if(tab==='perms')inner=`<form class="form" id="fp">${Object.keys(PERM_LEVELS).map(k=>`<div class="qs-row"><label>${esc(PERM_LABELS[k].label)}</label>${sel(k,PERM_LEVELS[k].map(x=>[x,PERM_LABELS[k][x]]),perms[k])}</div>`).join('')}
    ${['retireHurt','retireOut'].map(k=>`<div class="qs-row"><label for="p_${k}">${esc(PERM_LABELS[k].label)}</label><input id="p_${k}" type="checkbox" name="${k}"${perms[k]?' checked':''}></div>`).join('')}
    <p class="mini">The league may cap some of these. Every use of an override is written to the audit log.</p><p class="mini warn" id="er" hidden></p><button class="btn primary" type="submit">Save permissions</button></form>`;
   if(tab==='scorers')inner=`<div class="stack">
    <div class="qs-row"><label>${row.my_slot==='backup'?'Primary scorer':'Backup scorer'}</label><b>${esc(row.other_scorer_email||'None')}</b></div>
    ${row.my_slot==='primary'?`<form class="form" id="fb"><label>Backup scorer (username or e-mail)</label><input name="email" maxlength="120" value="${esc(row.other_scorer_email||'')}" placeholder="Leave empty to remove"><button class="btn" type="submit">Save backup</button></form>
      ${row.control_requested?`<div class="banner warn">${icon('info')}<div><b>Your backup asked for control</b><small>Hand over if your phone is dying or the innings break is a good time.</small></div></div><button class="btn primary" data-hand>${icon('swap')}Hand control to backup</button>`:''}`
     :`<div class="qm-actions"><button class="btn" data-reqctl>${icon('swap')}Ask for control</button><button class="btn" data-take>${icon('zap')}Take over (primary is offline)</button></div><p class="mini">Takeover only works when the primary scorer has not scored for a while.</p>`}
    <div class="qm-actions"><button class="btn" data-invite>${icon('share')}Invite a scorer</button><button class="btn danger" data-release>Give this match up</button>${isAdmin()?`<button class="btn danger" data-cancel>${icon('trash')}Cancel match</button>`:''}</div><div id="iv"></div></div>`;
   b.innerHTML=tabs+inner;
   b.querySelectorAll('[data-tab]').forEach(x=>x.onclick=()=>{tab=x.dataset.tab;draw()});
   const fail=e=>{const er=b.querySelector('#er');if(er){er.textContent=friendlyErr(e);er.hidden=false}else notice(e,'bad')};
   const fr=b.querySelector('#fr');if(fr)fr.onsubmit=async e=>{e.preventDefault();const f=new FormData(fr);
    try{const pp=String(f.get('pp')||'').split('\n').map(x=>x.trim()).filter(Boolean).map(x=>{const [a,c]=x.split(/[-–]/).map(Number);return {from:a,to:c||a}});
     const next=normalizeRules({overs:+f.get('overs'),maxWickets:+f.get('maxWickets'),wideRuns:+f.get('wideRuns'),noBallRuns:+f.get('noBallRuns'),freeHit:!!f.get('freeHit'),maxOversPerBowler:f.get('maxb')||null,powerplay:pp,superOver:{...rules.superOver,enabled:!!f.get('so')}});
     await C.setMatchConfig(id,next,null);rules=next;
     if(m&&!started){m.overs=next.overs;m.rules={...m.rules,...toEngineRules(next)};save()}
     notice('Rules saved','ok');await refresh()}catch(x){fail(msg(x))}};
   const fp=b.querySelector('#fp');if(fp)fp.onsubmit=async e=>{e.preventDefault();const f=new FormData(fp),n={};
    for(const k of Object.keys(PERM_LEVELS))n[k]=f.get(k);for(const k of ['retireHurt','retireOut'])n[k]=!!f.get(k);
    try{checkPermissions(n,ceiling);await C.setMatchConfig(id,null,n);perms=n;if(m){m.permissions=n;save()}notice('Permissions saved','ok');await refresh()}catch(x){fail(msg(x))}};
   const fb=b.querySelector('#fb');if(fb)fb.onsubmit=async e=>{e.preventDefault();try{await C.setBackupScorer(id,new FormData(fb).get('email').trim());notice('Backup scorer saved','ok');await refresh()}catch(x){notice(msg(x),'bad')}};
   const hook=(sel2,fn,ok)=>{const n=b.querySelector(sel2);if(n)n.onclick=async()=>{try{await fn();notice(ok,'ok');await refresh()}catch(x){notice(msg(x),'bad')}}};
   hook('[data-hand]',()=>C.handControl(id),'Control handed to your backup');
   hook('[data-reqctl]',()=>C.requestControl(id),'Request sent to the primary scorer');
   hook('[data-take]',()=>C.backupTakeover(id),'You are now the scorer');
   const rl=b.querySelector('[data-release]');if(rl)rl.onclick=async()=>{const r=await formSheet('Give this match up',[{name:'reason',label:'Reason',required:true,maxlength:150}],{submit:'Release',danger:true,note:'It goes back into the Needs a scorer queue. Giving up a match that has started may lower your trust tier.'});if(r)try{await C.releaseMatch(id,r.reason);s.close();notice('Match released','ok');await refresh()}catch(x){notice(msg(x),'bad')}};
   const cm=b.querySelector('[data-cancel]');if(cm)cm.onclick=async()=>{const r=await formSheet('Cancel this match',[{name:'reason',label:'Reason (kept in audit log)',required:true,maxlength:150,placeholder:'e.g. match never played / duplicate entry'}],{submit:'Cancel match',danger:true,note:'The match is removed from the scoring queue and the public live page. This cannot be undone.'});if(r)try{await C.cancelMatch(id,r.reason);s.close();notice('Match cancelled','ok');await refresh();await ctx.offerRemoval?.(id)}catch(x){notice(msg(x),'bad')}};
   const iv=b.querySelector('[data-invite]');if(iv)iv.onclick=async()=>{try{const r=await C.createInvite(id,'primary',48);b.querySelector('#iv').innerHTML=linkBlock('Invite link (works once, 48 hours)',inviteLinkUrl(origin(),r.token));wireCopy(b)}catch(x){notice(msg(x),'bad')}};
  };
  draw();
 };

 /* ───── Needs a scorer queue ───── */
 A.queue=async()=>{
  const s=openSheet('Needs a scorer',`<div id="qq">${skeletonCards(2)}</div>`);
  const paint=async()=>{
   let rows,trust,reqs=[];
   try{[rows,trust]=await Promise.all([C.listOpenMatches(60),C.myTrust().catch(()=>null)])}catch(e){s.body.querySelector('#qq').innerHTML=`<p class="muted">${esc(msg(e))}</p>`;return}
   try{reqs=await C.listClaimRequests()||[]}catch{}
   const t=trust?.tier||'probation',nt=nextTier(trust,S.settings||{});
   s.body.querySelector('#qq').innerHTML=`<div class="qm-top" style="margin-bottom:10px">${tierBadge(t)}<span class="qm-note">${esc(nt.text)}</span></div>
    ${reqs.length?`<h3 class="sh">Requests waiting for you</h3><div class="stack">${reqs.map(r=>`<div class="pick" style="gap:8px;align-items:center"><span style="flex:1;min-width:0"><b>${esc(r.title||[r.team_a,r.team_b].join(' v '))}</b><small style="display:block">${esc(String(r.requester_email||'').split('@')[0])} · ${esc(r.tier||'')}</small></span><button class="btn primary" data-ap="${esc(r.match_id)}" data-y="1">Approve</button><button class="btn" data-ap="${esc(r.match_id)}" data-y="0">Decline</button></div>`).join('')}</div>`:''}
    ${rows?.length?`<div class="qm-grid">${sortQueue(rows).map(r=>queueCard(r,claimCta(r))).join('')}</div>`:emptyState('queue')}`;
   s.body.querySelectorAll('[data-ap]').forEach(b=>b.onclick=async()=>{try{await C.approveClaim(b.dataset.ap,b.dataset.y==='1');notice(b.dataset.y==='1'?'Approved':'Declined','ok');await paint()}catch(e){notice(msg(e),'bad')}});
   s.body.querySelectorAll('[data-act="claimopen"]').forEach(b=>b.addEventListener('click',()=>setTimeout(()=>{if(!s.el.isConnected)return;paint()},900)));
  };
  paint();
 };
 A.claimopen=async el=>{
  try{const r=await C.claimMatch(el.dataset.id);notice(r?.status==='assigned'||r?.assigned?'Match claimed — it is in your list':'Request sent — a Coordinator will approve it','ok');await refresh()}
  catch(e){notice(msg(e),'bad')}
 };
 return A;
}
