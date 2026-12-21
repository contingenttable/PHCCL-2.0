/* account.js — account & password helpers shared by the sign-in gate, the account menu and My account.
   Pure functions only (no DOM, no network) so they are unit-tested in tests/account.test.js. */

export const PW_MIN=8, PW_MAX_BYTES=72;   // 72 bytes = the bcrypt limit Supabase enforces

/* Returns '' when the password is acceptable, otherwise a short human reason. */
export function passwordIssue(p){
 p=String(p??'');
 if(p.length<PW_MIN)return `Use at least ${PW_MIN} characters`;
 if(new TextEncoder().encode(p).length>PW_MAX_BYTES)return `Use at most ${PW_MAX_BYTES} bytes (shorter password)`;
 if(/^\s+$|^\s|\s$/.test(p))return 'Remove spaces at the start or end';
 return '';
}

/* 0–4 score + label + tone. Heuristic only: length, variety, and a short list of obvious choices. */
const COMMON=['password','12345678','123456789','qwertyui','iloveyou','admin123','welcome1','letmein1','phccl123','cricket1','cricket123','password1','password123'];
export function passwordStrength(p,{user=''}={}){
 p=String(p??'');const low=p.toLowerCase();
 if(!p)return{score:0,label:'',tone:'none'};
 const u=String(user||'').split('@')[0].toLowerCase();
 if(p.length<PW_MIN)return{score:1,label:'Too short',tone:'bad'};
 if(COMMON.some(c=>low.includes(c))||(u.length>=3&&low.includes(u)))return{score:1,label:'Easy to guess',tone:'bad'};
 if(/^(.)\1+$/.test(p)||/^(0123|1234|abcd|qwer)/i.test(p)&&p.length<12)return{score:1,label:'Easy to guess',tone:'bad'};
 let s=0;const kinds=[/[a-z]/,/[A-Z]/,/\d/,/[^A-Za-z0-9]/].filter(r=>r.test(p)).length;
 if(p.length>=8)s++;if(p.length>=12)s++;if(kinds>=3)s++;if(p.length>=16||(kinds===4&&p.length>=12))s++;
 s=Math.max(1,Math.min(4,s));
 return{score:s,label:['','Weak','Fair','Good','Strong'][s],tone:s<=1?'bad':s===2?'warn':'ok'};
}

/* Everything that must be true before we even call the server. Returns '' or a message. */
export function checkNewPassword({current='',next='',again='',needCurrent=true,user=''}={}){
 if(needCurrent&&!String(current))return 'Enter your current password';
 const why=passwordIssue(next);if(why)return why;
 if(needCurrent&&next===current)return 'The new password must be different from the current one';
 if(again!==undefined&&next!==again)return 'The two new passwords do not match';
 if(passwordStrength(next,{user}).tone==='bad')return 'That password is too easy to guess — mix letters, numbers or symbols';
 return '';
}

/* Username accounts such as "vikash" become vikash@<userDomain>, a made-up domain with no mailbox:
   an e-mailed reset code could never arrive, so those accounts must ask a Super Admin. */
export function canEmailReset(who,domain='phccl.example'){
 const v=String(who||'').trim().toLowerCase();
 if(!v)return{ok:false,reason:'Enter your email address'};
 if(!v.includes('@'))return{ok:false,reason:'username'};
 if(!/^\S+@\S+\.\S+$/.test(v))return{ok:false,reason:'Enter a valid email address'};
 if(v.endsWith('@'+String(domain).replace(/^@/,'').toLowerCase()))return{ok:false,reason:'username'};
 return{ok:true,email:v};
}
export const NO_MAILBOX_MSG='This is a username account, so it has no mailbox for a reset code. Ask your Super Admin to set a new password for you (Settings → Manage users → Set password).';

/* Two-letter badge for the account button. */
export const initialsOf=s=>{const t=String(s||'').split('@')[0].replace(/[^A-Za-z0-9 ._-]/g,'').split(/[ ._-]+/).filter(Boolean);return((t[0]?.[0]||'?')+(t[1]?.[0]||t[0]?.[1]||'')).toUpperCase()};
