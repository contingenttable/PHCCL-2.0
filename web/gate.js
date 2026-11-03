/* gate.js — Unified sign-in & registration.
   Single clean form — no role tabs. Email OTP works free on Supabase.
   After sign-in the app reads the role from Supabase and routes to the
   right dashboard automatically.
   Device PIN fallback when Supabase is not configured.                       */
import {esc,icon} from './util.js';
import {cloudReady,loggedIn,loginUser,login,sendCode,verifyCode,logout as cloudLogout,
        isAdmin,isSuperAdmin,isTeamAdmin,isPlayerRole,isScorerRole,myRoles,myProfile,loadRole} from './cloud.js';

/* ── State ── */
const PIN='phccl-device-pin', OPEN='phccl-studio-open';
// Default = password. Usernames like "vikash" have no real mailbox, so an e-mail code could never reach them.
export const G={tab:'pw',sentTo:'',pin:'',_cachedRole:'',_roles:[]};
const ss=()=>{try{return sessionStorage}catch{return null}};

/* ── PIN helpers (unchanged) ── */
const DEFAULT_PIN='7258';
const rec=()=>{try{return JSON.parse(localStorage.getItem(PIN)||'null')}catch{return null}};
export const pinSet=()=>!!rec();
export const pinIsDefault=()=>{const r=rec();return !r||!!r.d};
export const pinLen=()=>rec()?.n||DEFAULT_PIN.length;
export const unlocked=()=>ss()?.getItem(OPEN)==='1';
/* "Signed in" is NOT "scorer". Being signed in only gets you into the account shell (#/me); what you may do is decided by the
   roles the DATABASE reports (phccl_my_roles). isScorer() is true only for a role that may score (scorer / team_admin / admin /
   super_admin). In PIN mode (no Supabase) the PIN holder is the owner. */
export const isSignedIn=()=>cloudReady()?loggedIn():unlocked();
export const isScorer=()=>cloudReady()?(loggedIn()&&isScorerRole()):unlocked();
export const who=()=>{
  if(!loggedIn()) return unlocked()?'This device':'';
  const labels={super_admin:'Super Admin',admin:'Admin',team_admin:'Team Admin',scorer:'Scorer',player:'Player'};
  const rs=myRoles().filter(r=>labels[r]);
  return rs.length?`${loginUser()} · ${rs.map(r=>labels[r]).join(' + ')}`:loginUser();
};
export function lock(){ss()?.removeItem(OPEN);cloudLogout();G._cachedRole='';G._roles=[];}

/* Keep portalFromHash so app.js router still works — now just a no-op alias */
export const portalFromHash=()=>'admin';

/* ── PBKDF2 (unchanged) ── */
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
  if(kind==='signin'){if(!email||!d.password)throw Error('Enter email and password');return login(email,String(d.password),remember)}
  if(kind==='sendcode'){if(!/^\S+@\S+\.\S+$/.test(email))throw Error('Enter a valid email address');await sendCode(email);G.sentTo=email;return ''}
  if(kind==='verify'){if(!/^\d{6,10}$/.test(String(d.code||'').trim()))throw Error('Enter the 6-digit code from your email');return verifyCode(G.sentTo,String(d.code),remember)}
  if(kind==='pin')return checkPin(d.pin);
  throw Error('Unknown form');
}

/* ── Role badge helper ── */
export function roleBadge(role){
  const map={
    super_admin:{label:'Super Admin',color:'#ff9f43'},
    admin:      {label:'Admin',      color:'#c8f169'},
    scorer:     {label:'Scorer',     color:'#34e5a0'},
    team_admin: {label:'Team Admin', color:'#4d7cff'},
    player:     {label:'Player',     color:'#a77bff'},
  };
  const m=map[role];
  if(!m)return '';
  return `<span class="gate-role-chip" style="--rc:${m.color}">${esc(m.label)}</span>`;
}

/* ── The single unified gate view ── */
export function gateView(){
  const cloud=cloudReady();
  const field=(id,label,attrs='',hint='')=>
    `<label for="${id}">${esc(label)}${hint?`<span class="gate-field-hint">${esc(hint)}</span>`:''}</label><input id="${id}" ${attrs}>`;

  /* ── PIN fallback (no Supabase) ── */
  if(!cloud){
    const n=pinLen(),keys=[1,2,3,4,5,6,7,8,9].map(k=>`<button type="button" class="pk" data-act="pinkey" data-v="${k}" aria-label="${k}">${k}</button>`).join('');
    const pinBody=`<div class="pinpad" data-n="${n}" role="group" aria-label="Enter PIN">
      <div class="pin-dots" id="pinDots" aria-live="polite">${Array.from({length:n},()=>'<i></i>').join('')}</div>
      <div class="pk-grid">${keys}<button type="button" class="pk fn" data-act="pinclear" aria-label="Clear">C</button><button type="button" class="pk" data-act="pinkey" data-v="0" aria-label="0">0</button><button type="button" class="pk fn" data-act="pinback" aria-label="Delete">${icon('back')}</button></div>
      <button type="button" class="btn primary lg pin-go" data-act="pingo">${icon('lock')} Unlock</button>
    </div>`;
    return _gateShell({
      tag:'PIN', tagColor:'var(--warn)',
      title:'Enter your PIN',
      sub:'This PIN unlocks the scorer studio on this device.',
      body:pinBody,
      note:'Connect Supabase in Settings to unlock cloud sign-in for all roles.',
    });
  }

  /* ── Email OTP (main flow) ── */
  if(G.tab==='code'||G.tab==='code-reset'||!G.tab){
    /* Step 1: enter email */
    if(!G.sentTo){
      const body=`<form class="form gate-form" data-form="sendcode" autocomplete="on">
        <p class="gate-method-hint">${icon('mail','gate-method-ic')} We'll email you a one-time code. No password needed.</p>
        ${field('g-em','Email address','name="email" type="email" autocomplete="email" inputmode="email" spellcheck="false" required placeholder="you@example.com"')}
        <button class="btn primary lg gate-signin-btn" type="submit">${icon('mail')} Send sign-in code</button>
        <div class="gate-divider"><span>or use password</span></div>
        <button class="btn gate-alt-btn" type="button" data-act="gatetab" data-v="pw">Sign in with password</button>
        <div class="gate-reg-hint">New here? <a href="#/v/register">Register your team →</a></div>
      </form>`;
      return _gateShell({title:'Sign in',sub:'One link, all your roles — scorer, team admin, player and more.',body});
    }
    /* Step 2: enter code */
    const body=`<form class="form gate-form" data-form="verify" autocomplete="off">
      <div class="gate-sent-to">${icon('mail','gate-method-ic')}<span>Code sent to <b>${esc(G.sentTo)}</b></span></div>
      <p class="muted" style="font-size:13px;margin:0 0 16px">Check your inbox (and spam folder). The code expires in 10 minutes.</p>
      ${field('g-code','Enter 6-digit code','name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required placeholder="123456" autofocus')}
      <label class="chk"><input type="checkbox" name="remember"> Keep me signed in on this device</label>
      <button class="btn primary lg gate-signin-btn" type="submit">${icon('check')} Verify &amp; sign in</button>
      <button class="btn gate-alt-btn" type="button" data-act="gatetab" data-v="code-reset">Use a different email</button>
    </form>`;
    return _gateShell({title:'Check your email',sub:`We sent a 6-digit code to ${G.sentTo}`,body});
  }

  /* ── Password flow (shown when user taps "Sign in with password") ── */
  const body=`<form class="form gate-form" data-form="signin" autocomplete="on">
    ${field('g-em','Email or username','name="email" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" required placeholder="you@example.com"')}
    ${field('g-pw','Password','name="password" type="password" autocomplete="current-password" required')}
    <label class="chk"><input type="checkbox" name="remember"> Keep me signed in on this device</label>
    <button class="btn primary lg gate-signin-btn" type="submit">${icon('lock')} Sign in</button>
    <div class="gate-divider"><span>or use email code</span></div>
    <button class="btn gate-alt-btn" type="button" data-act="gatetab" data-v="code">Send me a code instead</button>
    <div class="gate-reg-hint">New here? <a href="#/v/register">Register your team →</a></div>
  </form>`;
  return _gateShell({title:'Sign in',sub:'Access your scorer, team admin or player dashboard.',body});
}

/* ── Shell wrapper — the glassmorphic card container ── */
function _gateShell({title,sub,body,note='',tag='',tagColor='var(--acc)'}){
  return `<section class="gate gate-v2">
  <div class="gate-card gate-card-v2 vcard" data-enter>
    <div class="gate-ball-icon" aria-hidden="true">
      <svg viewBox="0 0 64 64"><use href="#tball"/></svg>
    </div>
    ${tag?`<span class="gate-tag" style="--tc:${tag==='PIN'?'var(--warn)':'var(--acc)'}">${esc(tag)}</span>`:''}
    <h1 class="gate-title">${esc(title)}</h1>
    <p class="muted gate-sub">${esc(sub)}</p>
    ${body}
    ${note?`<p class="mini gate-note" style="margin-top:16px">${esc(note)}</p>`:''}
    <a class="gate-back" href="#/v/live">${icon('back')} Back to live scores</a>
  </div>
</section>`;
}
