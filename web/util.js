/* Small DOM/format helpers. Everything user-supplied goes through esc(). */
import {toDate,dateStr as dtDate,dayStr as dtDay} from './dt.js';
export const $=(s,r=document)=>r.querySelector(s);
export const esc=t=>String(t??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
export const hue=s=>{let h=0;for(const c of String(s))h=(h*31+c.charCodeAt(0))%360;return h};
export const initials=n=>String(n||'').trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'?';
export const avatar=(n,cls='',src='')=>src
 ? `<span class="av photo ${cls}" style="--h:${hue(n)}" aria-hidden="true"><img src="${esc(src)}" alt=""></span>`
 : `<span class="av ${cls}" style="--h:${hue(n)}" aria-hidden="true">${esc(initials(n))}</span>`;
/* Shrink a picked photo/logo so it fits in localStorage (JPEG, ~192px).
   Uses FileReader (data: URI) to avoid CSP blob: restrictions.
   Accepts image/* MIME types and also files with empty/octet-stream type
   where the filename extension is a known image format (Android file-pickers
   often omit the MIME type). */
export function compressImage(file,{size=192,quality=0.72,maxBytes=90000}={}){
 if(!file)return Promise.reject(Error('No file selected'));
 const ALLOWED_EXT=/\.(jpe?g|png|gif|webp|bmp|avif|heic|heif)$/i;
 const type=String(file.type||'');
 const fname=String(file.name||'');
 const isImage=type.startsWith('image/')||
  ((type===''||type==='application/octet-stream')&&ALLOWED_EXT.test(fname));
 if(!isImage)return Promise.reject(Error('Please choose a JPG, PNG or similar image file'));
 if(file.size>8*1024*1024)return Promise.reject(Error('Image is too large (max 8 MB)'));
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onerror=()=>reject(Error('Could not read that file'));
  reader.onload=e=>{
   const dataUrl=e.target.result;
   const img=new Image();
   img.onerror=()=>reject(Error('Could not decode that image — try a JPG or PNG'));
   img.onload=()=>{try{
    const s=Math.min(1,size/Math.max(img.naturalWidth,img.naturalHeight,1));
    const w=Math.max(1,Math.round(img.naturalWidth*s));
    const h=Math.max(1,Math.round(img.naturalHeight*s));
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const g=c.getContext('2d');g.fillStyle='#1a1a1a';g.fillRect(0,0,w,h);g.drawImage(img,0,0,w,h);
    let q=quality,out=c.toDataURL('image/jpeg',q);
    while(out.length>maxBytes&&q>0.35){q-=0.08;out=c.toDataURL('image/jpeg',q)}
    if(out.length>maxBytes)return reject(Error('Could not compress that image enough — try a smaller file'));
    resolve(out);
   }catch(err){reject(err)}};
   img.src=dataUrl;
  };
  reader.readAsDataURL(file);
 });
}
export const oversStr=(b,bp=6)=>`${Math.floor(b/bp)}.${b%bp}`;
export const fx=(n,d=1)=>Number.isFinite(n)?n.toFixed(d):'—';
const _loc=()=>{try{return localStorage.getItem('phccl-lang')==='hi'?'hi-IN':'en-IN'}catch{return'en-IN'}};
/* A plain 'YYYY-MM-DD' must be read as a local date: new Date('2026-11-04') is UTC midnight and shows the previous day west of UTC. */
const _parse=v=>toDate(v)||new Date(NaN);
export const dateStr=iso=>{try{const d=_parse(iso);if(isNaN(d))return '';return _loc()==='hi-IN'?d.toLocaleDateString('hi-IN',{day:'numeric',month:'short',year:'numeric'}):dtDate(d)}catch{return ''}};
export const dayStr=iso=>{try{const d=_parse(iso);if(isNaN(d))return '';return _loc()==='hi-IN'?d.toLocaleDateString('hi-IN',{day:'numeric',month:'short'}):dtDay(d)}catch{return ''}};
/* Lucide icon paths (ISC licence, https://lucide.dev) */
const ICONS={
 bell:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
 link:'<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
 settings:'<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
 mail:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
 key:'<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8M16 7l3 3M14 9l2 2"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
 shield:'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
 eyeoff:'<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24M1 1l22 22"/>',
 chevdown:'<path d="m6 9 6 6 6-6"/>',
 home:'<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
 score:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 pulse:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
 list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
 users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
 trophy:'<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0z"/>',
 chart:'<path d="M12 20V10M18 20V4M6 20v-4"/>',
 globe:'<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
 swatches:'<path d="M3 5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v12a4 4 0 0 1-8 0zM11 7.5l2.6-2.6a2 2 0 0 1 2.9 0l2.6 2.6a2 2 0 0 1 0 2.9L10 19.7M16 13h3a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H7M7 17h.01"/>',
 sliders:'<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
 search:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
 moon:'<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
 plus:'<path d="M5 12h14M12 5v14"/>',
 expand:'<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>',
 sound:'<path d="M11 5 6 9H2v6h4l5 4z"/><path class="wv" d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/><path class="no" d="m16 9 6 6m0-6-6 6"/>',
 led:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h.01M10 14h.01M14 14h.01M18 14h.01" stroke-width="2.6"/>',
 qr:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h3M20 17v4"/>',
 share:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98"/>',
 back:'<path d="m15 18-6-6 6-6"/>',
 next:'<path d="m9 18 6-6-6-6"/>',
 x:'<path d="M18 6 6 18M6 6l12 12"/>',
 download:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
 upload:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
 zap:'<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
 more:'<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
 undo:'<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
 swap:'<path d="m17 3 4 4-4 4M3 7h18M7 21l-4-4 4-4M21 17H3"/>',
 flag:'<path d="M4 22V4M4 4h13l-2 4 2 4H4"/>',
 award:'<circle cx="12" cy="8" r="6"/><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11"/>',
 trash:'<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
 edit:'<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
 cal:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
 pin:'<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
 bat:'<path d="m14 4 6 6-9.5 9.5a2.1 2.1 0 0 1-3 0l-3-3a2.1 2.1 0 0 1 0-3zM3 21l3-3"/>',
 ball:'<circle cx="12" cy="12" r="9.5"/><path d="M4.2 6.2c4.6 2.2 4.6 9.4 0 11.6M19.8 6.2c-4.6 2.2-4.6 9.4 0 11.6"/>',
 eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
 lock:'<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
 logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
 radio:'<circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19 5a10 10 0 0 1 0 14M5 19a10 10 0 0 1 0-14"/>',
 check:'<path d="m5 12 5 5L20 7"/>',
 star:'<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
 info:'<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
 pause:'<path d="M9 5v14M15 5v14"/>',
 clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'
};
export const icon=(name,cls='')=>`<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]||''}</svg>`;

/* ── Nameplate component ─────────────────────────────────────────────────────
   Renders a player's scoring name and optional nickname as a single, fit-aware
   lockup (see §1.2 of the Pro Max spec).

   Parameters:
     name     — scoring name string (required)
     nick     — nickname string (optional; omit or pass '' to suppress)
     sizeCls  — CSS modifier class: 'np-sm' | 'np-md' | 'np-lg' (default: '')
     ariaFull — string to use for the aria-label when nick is hidden at narrow
                widths; defaults to "${name} "${nick}"" when nick present

   The container-query CSS handles steps 1 (inline), 2 (stack), and 5 (drop
   nick). Steps 3 (shrink) and 4 (abbreviate) are applied by JS via
   fitNameplate() when a fixed-height broadcast plate calls it explicitly.

   Safe to call during SSR-style innerHTML rendering — pure string output.

   NOTE: container-type:inline-size must NOT be set on the root element when it
   is an inline element inside a flex/grid container — this causes infinite layout
   loops in some browsers (Chrome <115, WebKit). The container query root is
   therefore a block-level <span> via display:block in CSS (.np), and the sizing
   class is applied to that span, not to the h1 wrapper. Never wrap .np directly
   inside an <h1> with a clamp font-size without the .bp-nameplate reset.
   ─────────────────────────────────────────────────────────────────────────── */
export function nameplate(playerName, nick='', sizeCls='', ariaFull=''){
 const n=String(playerName||'').trim();
 const k=String(nick||'').trim();
 const label=ariaFull||(k?`${n} \u201C${k}\u201D`:n);
 const nickHtml=k?`<span class="np-nick" aria-hidden="true">${esc(k)}</span>`:'';
 return `<span class="np ${sizeCls}" role="text" aria-label="${esc(label)}"><span class="np-in"><span class="np-name">${esc(n)}</span>${nickHtml}</span></span>`;
}

/* Turns any raw error (server text, fetch failures, provider/database codes, URLs) into something safe and readable for the person using the app.
   The app never names where its data lives, and never shows internal codes or addresses. */
const VENDOR=new RegExp(['supa','base'].join('')+'\\s*','gi'),HOSTISH=new RegExp('\\b[a-z0-9-]+\\.'+['supa','base'].join('')+'\\.[a-z]+\\b','gi');
export const friendlyErr=raw=>{
 let m=String(raw?.message??raw??'').trim();
 if(!m)return '';
 if(/failed to fetch|networkerror when attempting|load failed|network request failed/i.test(m))return 'No internet connection — check your network and try again';
 if(/failed to parse filter|server http (404|5\d\d)|service unavailable|bad gateway|not found$/i.test(m))return 'Scoreboard is not responding right now — please tap Retry in a moment';
 if(/jwt expired|invalid jwt|token (is )?expired/i.test(m))return 'Your session expired — please sign in again';
 if(/row-level security|permission denied|\b42501\b/i.test(m))return 'You do not have permission to do that';
 if(/PGRST\d+|schema cache|could not find the (function|table)|relation \S+ does not exist/i.test(m))return 'A database update is needed — ask the administrator to apply the latest update first';
 return m.replace(/https?:\/\/\S+/gi,'').replace(HOSTISH,'').replace(VENDOR,'').replace(/\bPGRST\d+\b/g,'').replace(/\b(request|call)\s+to\s+(failed|error)/i,'$1 $2').replace(/\s{2,}/g,' ').replace(/\s+([.,])/g,'$1').trim();
};

/* The icon for a playing role, the same in the app and on the public pages. */
export const roleIcon=r=>/keep/i.test(r)?'check':/all/i.test(r)?'zap':/bowl/i.test(r)?'ball':/bat/i.test(r)?'bat':'users';
