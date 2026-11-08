/* account-ui.js — the one place that draws account chrome: the header account menu, My account hero + Security card,
   and the change-password sheet. Styling lives at the end of luxe.css (.acct-*, .pw-*). */
import {esc,icon} from './util.js';
import {openSheet} from './sheets.js';
import {passwordStrength,checkNewPassword,initialsOf} from './account.js';
import {cloudReady,loggedIn,loginUser,myRoles,changeMyPassword,mustChangePassword,ALLOW_SELF_PASSWORD} from './cloud.js';

export const ROLE_LABEL={super_admin:'Super Admin',admin:'Admin',team_admin:'Team Admin',scorer:'Scorer',player:'Player'};
const roleChips=rs=>rs.filter(r=>ROLE_LABEL[r]).map(r=>`<span class="chip ok chip-xs">${esc(ROLE_LABEL[r])}</span>`).join('');

/* ── password field with show/hide ── */
export function pwField({id,name,label,auto='new-password',meter=false,hint=''}){
 return `<div class="pw-field"><label for="${id}">${esc(label)}</label>
  <div class="pw-wrap"><input id="${id}" name="${name}" type="password" autocomplete="${auto}" maxlength="72" required spellcheck="false" autocapitalize="none"${meter?' data-pw-new':''}${name==='n2'?' data-pw-again':''}>
  <button type="button" class="pw-eye" data-pw-toggle aria-label="Show password" aria-pressed="false">${icon('eye')}</button></div>
  ${meter?`<div class="pw-meter" data-tone="none" data-score="0" aria-hidden="true"><i></i><i></i><i></i><i></i></div><p class="pw-hint mini" data-pw-hint aria-live="polite">${esc(hint||'8–72 characters. Longer is stronger.')}</p>`:''}</div>`;
}

/* ── change-password sheet. recovery=true skips "current password" (the person just proved mailbox access with a code). ── */
export function openPasswordSheet({recovery=false,forced=false}={}){
 const title=recovery?'Set a new password':forced?'Choose your own password':'Change password';
 const lead=recovery?'Your code worked. Choose a new password for this account.'
  :forced?'An admin gave you a temporary password. Replace it with one only you know.'
  :'Your current password is checked first. You stay signed in on this device.';
 const s=openSheet(title,`<form class="form pw-form" novalidate>
  <p class="muted pw-lead">${esc(lead)}</p>
  ${recovery?'':pwField({id:'pw_cur',name:'cur',label:'Current password',auto:'current-password'})}
  ${pwField({id:'pw_n1',name:'n1',label:'New password',meter:true})}
  ${pwField({id:'pw_n2',name:'n2',label:'Repeat new password'})}
  <p class="mini pw-match" data-pw-match hidden></p>
  <p class="mini warn" id="pwerr" role="alert" hidden></p>
  <div class="sheet-actions"><button type="button" class="btn" data-close>${forced?'Later':'Cancel'}</button><button class="btn primary" type="submit">${icon('key')}Update password</button></div>
  <p class="mini pw-foot">Forgot your current one? Sign out and use <b>Forgot password</b>, or ask a Super Admin.</p>
 </form>`,{cls:'sm'});
 const f=s.body.querySelector('form'),err=f.querySelector('#pwerr'),go=f.querySelector('[type=submit]');
 let ok=false;
 f.onsubmit=async e=>{e.preventDefault();err.hidden=true;
  const v=Object.fromEntries(new FormData(f));
  const bad=checkNewPassword({current:v.cur||'',next:v.n1||'',again:v.n2||'',needCurrent:!recovery,user:loginUser()});
  if(bad){err.textContent=bad;err.hidden=false;f.classList.remove('shake');void f.offsetWidth;f.classList.add('shake');return}
  go.disabled=true;
  try{await changeMyPassword(v.cur||'',v.n1,{recovery});ok=true;s.close(true)}
  catch(ex){err.textContent=ex.message||'Could not change the password';err.hidden=false;go.disabled=false}};
 return s.done.then(v=>!!(v||ok));
}

/* ── live behaviour: show/hide + strength meter + "match" hint (delegated, works in the gate and in sheets) ── */
let wired=false;
export function wireAccountUi(){
 if(wired)return;wired=true;
 document.addEventListener('click',e=>{const b=e.target.closest('[data-pw-toggle]');if(!b)return;
  const inp=b.parentElement.querySelector('input'),show=inp.type==='password';inp.type=show?'text':'password';
  b.setAttribute('aria-pressed',show?'true':'false');b.setAttribute('aria-label',show?'Hide password':'Show password');b.innerHTML=icon(show?'eyeoff':'eye');inp.focus()});
 document.addEventListener('input',e=>{const t=e.target;if(!t.matches?.('[data-pw-new],[data-pw-again]'))return;
  const form=t.closest('form');if(!form)return;
  const n1=form.querySelector('[data-pw-new]'),n2=form.querySelector('[data-pw-again]');
  if(t===n1){const st=passwordStrength(n1.value,{user:loginUser()}),m=form.querySelector('.pw-meter'),h=form.querySelector('[data-pw-hint]');
   if(m){m.dataset.tone=st.tone;m.dataset.score=st.score}if(h&&n1.value)h.textContent=st.label}
  const mm=form.querySelector('[data-pw-match]');
  if(mm&&n2){if(!n2.value){mm.hidden=true}else{const same=n1.value===n2.value;mm.hidden=false;mm.textContent=same?'Passwords match':'Passwords do not match yet';mm.dataset.ok=same?'1':'0'}}});
}

/* ── header account menu (every role, every screen size) ── */
export function accountMenuHtml({canSettings=false}={}){
 const pin=!cloudReady(),name=pin?'This device':(loginUser()||'Signed in'),rs=myRoles();
 const row=(href,ic,label,sub='')=>`<a class="pick" href="${href}" data-close>${icon(ic)}<span><b>${label}</b>${sub?`<small>${sub}</small>`:''}</span>${icon('next','chev')}</a>`;
 const act=(a,ic,label,sub='',cls='')=>`<button type="button" class="pick ${cls}" data-act="${a}" data-close>${icon(ic)}<span><b>${label}</b>${sub?`<small>${sub}</small>`:''}</span></button>`;
 return `<div class="acct-id"><span class="acct-av" aria-hidden="true">${esc(initialsOf(name))}</span><span class="acct-who"><b>${esc(name)}</b><span class="chips">${pin?'<span class="chip chip-xs">Device PIN</span>':roleChips(rs)||'<span class="chip chip-xs">No role yet</span>'}</span></span></div>
  <div class="picklist acct-list">
   ${pin?'':row('#/me','user','My account','Roles, linked player, security')}
   ${pin?act('changepin','lock','Change PIN','Locks the studio on this device'):(ALLOW_SELF_PASSWORD?act('changemypw','key','Change password',mustChangePassword()?'You are on a temporary password':'Keep your account safe'):'')}
   ${canSettings?row('#/settings','settings','Settings','League, users and data'):''}
   ${row('#/v/live','eye','Open viewer','The public live scores')}
   ${act('signout','logout',pin?'Lock studio':'Sign out','','danger-row')}
  </div>`;
}

/* ── My account: identity hero ── */
export function accountHero(){
 const pin=!cloudReady(),name=pin?'This device':(loginUser()||'Account'),rs=myRoles();
 return `<section class="card pad acct-hero"><span class="acct-av lg" aria-hidden="true">${esc(initialsOf(name))}</span>
  <div class="acct-hero-t"><h2>${esc(name)}</h2><div class="chips">${pin?'<span class="chip chip-xs">Device PIN</span>':roleChips(rs)||'<span class="chip bad chip-xs">No role yet — ask an admin</span>'}</div></div>
  <div class="acct-hero-a"><button class="btn" data-act="signout">${icon('logout')}${pin?'Lock studio':'Sign out'}</button></div></section>`;
}

/* ── My account: Security card — available to EVERY signed-in role ── */
export function securityCard(){
 if(!cloudReady()||!loggedIn())return `<section class="card pad sec-card"><h3>${icon('shield')} Security</h3><p class="muted">Supabase is not connected, so this studio is locked by a PIN on this device only.</p><div class="row"><button class="btn" data-act="changepin">${icon('lock')}Change PIN</button></div></section>`;
 const temp=mustChangePassword();
 return `<section class="card pad sec-card${temp?' sec-warn':''}" id="security"><h3>${icon('shield')} Security</h3>
  ${temp?`<p class="sec-alert" role="status">${icon('info')}<span>You are signed in with a <b>temporary password</b>. Choose your own now.</span></p>`:''}
  ${ALLOW_SELF_PASSWORD
   ?`<p class="muted">Use a password you do not use anywhere else. Changing it keeps this device signed in.</p><div class="row"><button class="btn primary" data-act="changemypw">${icon('key')}Change password</button></div>`
   :`<p class="muted">Password changes are managed by your Super Admin. Ask them to set a new password for you.</p>`}
  <p class="mini mt">Forgot it instead? Sign out → <b>Forgot password</b>. Username accounts (no email) need a Super Admin to reset them.</p></section>`;
}
