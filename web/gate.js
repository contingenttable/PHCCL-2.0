/* Scorer gate — ultra-premium role-aware sign-in.
   Five role portals:
     super_admin  → #/login/superadmin
     admin        → #/login (default, or #/login/admin)
     team_admin   → #/login/team
     scorer       → #/login/scorer
     player       → #/login/player
   Device PIN fallback when Supabase is not configured (locks studio on this device only). */
import {esc,icon} from './util.js';
import {cloudReady,loggedIn,loginUser,login,sendCode,verifyCode,logout as cloudLogout,isAdmin,isSuperAdmin,isTeamAdmin,isPlayerRole,myProfile} from './cloud.js';

const PIN='phccl-device-pin',OPEN='phccl-studio-open';
export const G={tab:'pw',sentTo:'',pin:'',portal:'admin'};
const ss=()=>{try{return sessionStorage}catch{return null}};

const DEFAULT_PIN='7258';
const rec=()=>{try{return JSON.parse(localStorage.getItem(PIN)||'null')}catch{return null}};
export const pinSet=()=>!!rec();
export const pinIsDefault=()=>{const r=rec();return !r||!!r.d};
export const pinLen=()=>rec()?.n||DEFAULT_PIN.length;
export const unlocked=()=>ss()?.getItem(OPEN)==='1';
export const isScorer=()=>cloudReady()?loggedIn():unlocked();
export const who=()=>{
 if(!loggedIn())return unlocked()?'This device':'';
 const r=G._cachedRole||'';
 const labels={super_admin:'Super Admin',admin:'Admin',team_admin:'Team Admin',scorer:'Scorer',player:'Player'};
 return labels[r]?`${loginUser()} · ${labels[r]}`:loginUser();
};
export function lock(){ss()?.removeItem(OPEN);cloudLogout();G._cachedRole='';}

/* Role portal detection from hash */
export function portalFromHash(hash=''){
 const p=(hash.replace(/^#\//,'')||'').split('/');
 if(p[0]==='login'){
  const sub=p[1]||'';
  if(sub==='superadmin')return 'super_admin';
  if(sub==='team')return 'team_admin';
  if(sub==='scorer')return 'scorer';
  if(sub==='player')return 'player';
  return 'admin';
 }
 return 'admin';
}

/* ── PBKDF2 + PIN logic (unchanged from gate.js v8) ── */
const b64=u8=>btoa(String.fromCharCode(...u8)),unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const K256=Uint32Array.from('428a2f98 71374491 b5c0fbcf e9b5dba5 3956c25b 59f111f1 923f82a4 ab1c5ed5 d807aa98 12835b01 243185be 550c7dc3 72be5d74 80deb1fe 9bdc06a7 c19bf174 e49b69c1 efbe4786 0fc19dc6 240ca1cc 2de92c6f 4a7484aa 5cb0a9dc 76f988da 983e5152 a831c66d b00327c8 bf597fc7 c6e00bf3 d5a79147 06ca6351 14292967 27b70a85 2e1b2138 4d2c6dfc 53380d13 650a7354 766a0abb 81c2c92e 92722c85 a2bfe8a1 a81a664b c24b8b70 c76c51a3 d192e819 d6990624 f40e3585 106aa070 19a4c116 1e376c08 2748774c 34b0bcb5 391c0cb3 4ed8aa4a 5b9cca4f 682e6ff3 748f82ee 78a5636f 84c87814 8cc70208 90befffa a4506ceb bef9a3f7 c67178f2'.split(' ').map(h=>parseInt(h,16)));
const IV256=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],W256=new Uint32Array(64);
function compress(st,m){const w=W256,r=(x,n)=>(x>>>n)|(x<<(32-n));w.set(m);for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2];w[i]=(w[i-16]+(r(a,7)^r(a,18)^(a>>>3))+w[i-7]+(r(b,17)^r(b,19)^(b>>>10)))|0}let a=st[0],b=st[1],c=st[2],d=st[3],e=st[4],f=st[5],g=st[6],h=st[7];for(let i=0;i<64;i++){const t1=(h+(r(e,6)^r(e,11)^r(e,25))+((e&f)^(~e&g))+K256[i]+w[i])|0,t2=((r(a,2)^r(a,13)^r(a,22))+((a&b)^(a&c)^(b&c)))|0;h=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0}st[0]+=a;st[1]+=b;st[2]+=c;st[3]+=d;st[4]+=e;st[5]+=f;st[6]+=g;st[7]+=h;}
function pbkdf2js(pin,salt,iter){const key=new Uint8Array(64);key.set(new TextEncoder().encode(pin).slice(0,64));const pad=x=>{const o=new Uint32Array(16);for(let i=0;i<16;i++)o[i]=((key[4*i]^x)<<24|(key[4*i+1]^x)<<16|(key[4*i+2]^x)<<8|(key[4*i+3]^x))>>>0;return o};const si=Uint32Array.from(IV256),so=Uint32Array.from(IV256);compress(si,pad(0x36));compress(so,pad(0x5c));const s=new Uint32Array(8),o=new Uint32Array(8),m=new Uint32Array(16),b=new Uint32Array(16);const hmac=()=>{s.set(si);compress(s,m);b.fill(0);b.set(s);b[8]=0x80000000;b[15]=768;o.set(so);compress(o,b)};const bytes=new Uint8Array(64);bytes.set(salt);bytes.set([0,0,0,1],salt.length);bytes[salt.length+4]=0x80;for(let i=0;i<16;i++)m[i]=(bytes[4*i]<<24|bytes[4*i+1]<<16|bytes[4*i+2]<<8|bytes[4*i+3])>>>0;m[15]=(64+salt.length+4)*8;hmac();const T=Uint32Array.from(o);for(let j=1;j<iter;j++){m.fill(0);m.set(o);m[8]=0x80000000;m[15]=768;hmac();for(let i=0;i<8;i++)T[i]^=o[i]}const out=new Uint8Array(32);for(let i=0;i<8;i++){out[4*i]=T[i]>>>24;out[4*i+1]=T[i]>>>16;out[4*i+2]=T[i]>>>8;out[4*i+3]=T[i]}return out;}
async function derive(pin,salt,iter){const sub=globalThis.crypto?.subtle;if(sub){const k=await sub.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);return new Uint8Array(await sub.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:iter},k,256))}await new Promise(r=>setTimeout(r,30));return pbkdf2js(String(pin),salt,iter);}
const okPin=p=>/^\d{4,8}$/.test(p);
async function makeRec(pin,d){const salt=crypto.getRandomValues(new Uint8Array(16)),iter=150000;return {s:b64(salt),h:b64(await derive(pin,salt,iter)),i:iter,n:pin.length,d:!!d};}
async function matches(pin,r){const h=await derive(String(pin),unb64(r.s),r.i),want=unb64(r.h);let same=h.length===want.length;for(let i=0;i<h.length;i++)same&&=h[i]===want[i];return same;}
let fails=0,until=0;
const guard=()=>{if(Date.now()<until)throw Error(`Too many attempts — wait ${Math.ceil((until-Date.now())/1000)}s`)};
const miss=()=>{fails++;until=Date.now()+Math.min(60000,1000*2**fails);throw Error('Wrong PIN')};
export async function checkPin(pin){guard();let r=rec();if(!r){r=await makeRec(DEFAULT_PIN,true);localStorage.setItem(PIN,JSON.stringify(r))}if(!(await matches(pin,r)))miss();fails=0;ss()?.setItem(OPEN,'1');return 'This device';}
export async function changePin(cur,next,again){guard();let r=rec();if(!r){r=await makeRec(DEFAULT_PIN,true)}if(!(await matches(cur,r)))miss();if(!okPin(next))throw Error('New PIN must be 4 to 8 digits');if(next!==again)throw Error('The two new PINs do not match');if(next===String(cur))throw Error('Choose a PIN different from the current one');if(next===DEFAULT_PIN)throw Error('Choose a PIN other than the factory default');fails=0;localStorage.setItem(PIN,JSON.stringify(await makeRec(next,false)));return true;}

/* ── Form dispatcher ── */
export async function submit(kind,d){
 const email=String(d.email||'').trim(),remember=!!d.remember;
 if(kind==='signin'){if(!email||!d.password)throw Error('Enter username and password');return login(email,String(d.password),remember)}
 if(kind==='sendcode'){if(!/^\S+@\S+\.\S+$/.test(email))throw Error('Enter a valid email');await sendCode(email);G.sentTo=email;return ''}
 if(kind==='verify'){if(!/^\d{6,10}$/.test(String(d.code||'').trim()))throw Error('Enter the code from your email');return verifyCode(G.sentTo,String(d.code),remember)}
 if(kind==='pin')return checkPin(d.pin);
 throw Error('Unknown form');
}

/* ── Portal config: colours, labels, icons ── */
const PORTALS={
 super_admin:{
  label:'Super Admin',
  eyebrow:'League Command Centre',
  sub:'Full system access — manage all admins, leagues and roles.',
  accent:'#ff9f43',        // warm gold-orange
  glow:'rgba(255,159,67,.28)',
  border:'rgba(255,159,67,.55)',
  icon:/* crown SVG */ `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
 },
 admin:{
  label:'Admin',
  eyebrow:'Scorer Studio',
  sub:'Manage your league, score matches and go live.',
  accent:'#c8f169',        // lime accent (existing)
  glow:'rgba(200,241,105,.22)',
  border:'rgba(200,241,105,.45)',
  icon:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`,
 },
 scorer:{
  label:'Scorer',
  eyebrow:'Live Scoring',
  sub:'Score every ball, go live and publish to all viewers.',
  accent:'#34e5a0',        // teal
  glow:'rgba(52,229,160,.22)',
  border:'rgba(52,229,160,.4)',
  icon:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`,
 },
 team_admin:{
  label:'Team Admin',
  eyebrow:'Team Management',
  sub:'Manage your squad, view fixtures and track your team\'s stats.',
  accent:'#4d7cff',        // sapphire blue
  glow:'rgba(77,124,255,.24)',
  border:'rgba(77,124,255,.45)',
  icon:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
 },
 player:{
  label:'Player',
  eyebrow:'Player Portal',
  sub:'Your personal stats, match history and upcoming fixtures.',
  accent:'#a77bff',        // purple
  glow:'rgba(167,123,255,.24)',
  border:'rgba(167,123,255,.45)',
  icon:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>`,
 },
};

/* ── Rendered gate view ── */
export function gateView(){
 const cloud=cloudReady();
 const portal=G.portal||'admin';
 const p=PORTALS[portal]||PORTALS.admin;
 const field=(id,label,attrs='')=>`<label for="${id}">${esc(label)}</label><input id="${id}" ${attrs}>`;
 const rem=`<label class="chk"><input type="checkbox" name="remember"> Keep me signed in on this device</label>`;

 /* Build portal switcher tabs */
 const allPortals=[
  ['admin','Admin','#/login/admin'],
  ['scorer','Scorer','#/login/scorer'],
  ['team_admin','Team','#/login/team'],
  ['player','Player','#/login/player'],
  ['super_admin','Super Admin','#/login/superadmin'],
 ];
 const portalTabs=`<div class="gate-portal-tabs" role="tablist" aria-label="Sign in as">
  ${allPortals.map(([key,label,href])=>`<a role="tab" aria-selected="${portal===key}" class="gpt${portal===key?' on':''}" href="${href}" data-portal="${key}" style="--pc:${PORTALS[key].accent}">${esc(label)}</a>`).join('')}
 </div>`;

 /* Build the sign-in form body */
 let body;
 if(!cloud){
  /* PIN fallback — only available for scorer/admin portals */
  if(portal==='player'||portal==='team_admin'){
   body=`<div class="gate-offline-note">${icon('info')}<p>Connect Supabase to sign in as ${esc(p.label)}. <a href="#/settings">Settings →</a></p></div>`;
  } else {
   const n=pinLen(),keys=[1,2,3,4,5,6,7,8,9].map(k=>`<button type="button" class="pk" data-act="pinkey" data-v="${k}" aria-label="${k}">${k}</button>`).join('');
   body=`<div class="pinpad" data-n="${n}" role="group" aria-label="Enter PIN"><div class="pin-dots" id="pinDots" aria-live="polite">${Array.from({length:n},()=>'<i></i>').join('')}</div>
   <div class="pk-grid">${keys}<button type="button" class="pk fn" data-act="pinclear" aria-label="Clear">C</button><button type="button" class="pk" data-act="pinkey" data-v="0" aria-label="0">0</button><button type="button" class="pk fn" data-act="pinback" aria-label="Delete">${icon('back')}</button></div>
   <button type="button" class="btn primary lg pin-go" data-act="pingo">${icon('lock')} Unlock studio</button></div>`;
  }
 } else if(portal==='player'){
  /* Players always use email code — no password */
  body=G.sentTo
   ?`<form class="form" data-form="verify" autocomplete="off"><p class="muted">We sent a code to <b>${esc(G.sentTo)}</b>.</p>${field('g-code','Code','name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required')}${rem}<button class="btn primary lg" type="submit" style="--acc-top:${esc(p.accent)};--acc-bot:${esc(p.accent)};--acc-edge:${esc(p.accent)}">Verify &amp; enter</button><button class="btn" type="button" data-act="gatetab" data-v="code-reset">Use a different email</button></form>`
   :`<form class="form" data-form="sendcode">${field('g-em2','Your player email','name="email" type="email" autocomplete="username" required')} <button class="btn primary lg" type="submit">Email me a code</button></form>`;
 } else {
  const tabsRow=`<div class="seg gate-tabs" role="tablist"><button type="button" role="tab" class="${G.tab==='pw'?'on':''}" data-act="gatetab" data-v="pw">Password</button><button type="button" role="tab" class="${G.tab==='code'?'on':''}" data-act="gatetab" data-v="code">Email code</button></div>`;
  body=tabsRow+(G.tab==='pw'
   ?`<form class="form" data-form="signin" autocomplete="on">${field('g-em','Username or email','name="email" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required')}${field('g-pw','Password','name="password" type="password" autocomplete="current-password" required')}${rem}<button class="btn primary lg" type="submit">${icon('lock')} Sign in</button></form>`
   :G.sentTo
    ?`<form class="form" data-form="verify" autocomplete="off"><p class="muted">Code sent to <b>${esc(G.sentTo)}</b>.</p>${field('g-code','Code','name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required')}${rem}<button class="btn primary lg" type="submit">Verify &amp; enter</button><button class="btn" type="button" data-act="gatetab" data-v="code-reset">Use a different email</button></form>`
    :`<form class="form" data-form="sendcode">${field('g-em2','Email','name="email" type="email" autocomplete="username" required')}<button class="btn primary lg" type="submit">Email me a code</button></form>`);
 }

 const note={
  super_admin:'Super Admin accounts are created by upgrading an existing admin in Settings.',
  admin:'Admin accounts are created in the Supabase dashboard. Contact your super admin.',
  scorer:'Scorer accounts are approved by the league admin.',
  team_admin:'Team admin accounts are created when your registration is approved.',
  player:'Player accounts are linked by your team admin.',
 }[portal];

 return `<section class="gate gate-v2">
  <div class="gate-card gate-card-v2 vcard" data-enter data-portal="${esc(portal)}"
    style="--portal-accent:${esc(p.accent)};--portal-glow:${esc(p.glow)};--portal-border:${esc(p.border)}">
   <!-- Animated border glow using portal accent -->
   <div class="gate-portal-icon" aria-hidden="true">${p.icon}</div>
   <span class="eyebrow gate-eyebrow">${esc(p.eyebrow)}</span>
   <h1 class="gate-title">Sign in as<br><span class="gate-role-name" style="color:${esc(p.accent)}">${esc(p.label)}</span></h1>
   <p class="muted gate-sub">${esc(p.sub)}</p>
   ${portalTabs}
   ${body}
   <p class="mini gate-note">${esc(note)}</p>
   <a class="gate-back" href="#/v/live">${icon('back')} Back to live scores</a>
  </div>
 </section>`;
}

