/* Ultimate Player Card — a collectible, FIFA-style card for any squad player.
   rate()      pure: career profile → six attributes + overall + tier   (unit-tested)
   cardHtml()  the live 3-D holographic card (pointer tilt, tier-coloured foil)
   drawPng()   the same card painted on a canvas → PNG for WhatsApp / download
   openUltimateCard(id) opens it in a sheet with Share + Download; showCard(profile) does the same for the public pages. */
import {stampStr} from './dt.js';
import {S} from './state.js';
import {esc,avatar} from './util.js';
import {playerProfile} from './insights.js';
import {openSheet} from './sheets.js';
import {mountQr,pubUrl} from './qr-share.js';

const clamp=(v,a=40,b=99)=>Math.max(a,Math.min(b,Math.round(v)));
export const TIERS=[
 {k:'legend',name:'LEGEND',min:90,c1:'#ff9bd2',c2:'#7cf0ff',c3:'#fff1a8',ink:'#14101f'},
 {k:'elite',name:'ELITE',min:80,c1:'#b48cff',c2:'#5b3fd1',c3:'#e5d6ff',ink:'#120b2b'},
 {k:'gold',name:'GOLD',min:70,c1:'#f6d675',c2:'#b78a1f',c3:'#fff2bd',ink:'#2a1d02'},
 {k:'silver',name:'SILVER',min:60,c1:'#dfe5ee',c2:'#8c97a8',c3:'#ffffff',ink:'#161b24'},
 {k:'bronze',name:'BRONZE',min:0,c1:'#d99a6a',c2:'#8a5128',c3:'#ffd9b8',ink:'#241107'}];
export const tierOf=ovr=>TIERS.find(t=>ovr>=t.min)||TIERS.at(-1);
const ROLE_SHORT=r=>/keep/i.test(r)?'WK':/all/i.test(r)?'AR':/bowl/i.test(r)?'BWL':/bat/i.test(r)?'BAT':'PLR';

/* Pure: a playerProfile() (or any object with the same fields) → {attrs:[{k,v}],ovr,tier,rookie}.
   Nobody is rated below 40 per attribute; a player with no matches is an unrated "Rookie" (50, bronze). */
export function rate(p){
 const n=x=>Number.isFinite(+x)?+x:0;
 const rookie=!n(p.matches);
 const econ=n(p.bowlingBalls)?n(p.bowlingRuns)*6/n(p.bowlingBalls):0;
 const A={
  BAT:clamp(40+n(p.average)*1.1+n(p.runs)*.05+n(p.hundreds)*8+n(p.fifties)*4),
  PWR:clamp(n(p.balls)||n(p.runs)?40+Math.max(0,n(p.strikeRate)-80)*.3+n(p.boundaryPct)*.55:40),
  CON:clamp(40+n(p.inns)*2.5+n(p.fifties+p.hundreds)*6+n(p.thirties)*3-n(p.ducks)*4),
  BWL:clamp(40+n(p.wickets)*3+n(p.threeW)*6+(p.bowlAvg?Math.max(0,28-n(p.bowlAvg)):0)),
  ECO:clamp(n(p.bowlingBalls)?40+Math.max(0,12-econ)*5+n(p.dotPct)*.3:40),
  FLD:clamp(40+n(p.catches)*5+n(p.stumpings)*6+n(p.runOuts)*7)};
 const attrs=Object.entries(A).map(([k,v])=>({k,v}));
 if(rookie)return {attrs,ovr:50,tier:tierOf(50),rookie:true};
 const top=attrs.map(a=>a.v).sort((a,b)=>b-a);
 const ovr=clamp(top[0]*.42+top[1]*.28+top[2]*.18+top[3]*.12+Math.min(8,n(p.mvp)/12)+n(p.pom)*1.5,45,99);
 return {attrs,ovr,tier:tierOf(ovr),rookie:false};
}

const initialsOf=n=>String(n||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]?.toUpperCase()||'').join('')||'?';
const hueOf=s=>[...String(s)].reduce((h,c)=>(h*31+c.charCodeAt(0))%360,0);

export function cardHtml(p,r){
 const t=r.tier,team=p.teams?.[0],line=p.matches?`${p.matches} M · ${p.runs} R · ${p.wickets} W`:'Yet to play a match';
 const logo=team?.logo?`<img src="${esc(team.logo)}" alt="">`:`<i>${esc(initialsOf(team?.name||'PH'))}</i>`;
 return `<div class="ucard" data-tier="${t.k}" style="--c1:${t.c1};--c2:${t.c2};--c3:${t.c3};--ink:${t.ink};--h:${hueOf(p.name)}" role="img" aria-label="${esc(p.name)}, overall ${r.ovr}, ${t.name} card">
 <div class="uc-in"><div class="uc-bg"></div><div class="uc-holo"></div><div class="uc-glare"></div>
  <div class="uc-top"><div class="uc-ovr"><b>${r.ovr}</b><span>${esc(ROLE_SHORT(p.role))}</span></div><div class="uc-tm">${logo}</div><em class="uc-tier">${r.rookie?'ROOKIE':t.name}</em></div>
  <div class="uc-photo">${avatar(p.name,'',p.photo||'')}</div>
  <h3 class="uc-name">${esc(p.name)}</h3>${p.designation?`<small class="uc-des">${esc(p.designation)}</small>`:''}
  <div class="uc-stats">${r.attrs.map(a=>`<span><b>${a.v}</b>${a.k}</span>`).join('')}</div>
  <div class="uc-foot"><strong>PHCCL</strong><span>${esc(team?.name||'Free player')}</span><span>${esc(line)}</span></div></div></div>`;
}

/* ---- PNG: the card painted on a 1080×1500 canvas ---- */
const rr=(c,x,y,w,h,r)=>{c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()};
const loadImg=src=>new Promise(res=>{if(!src)return res(null);const i=new Image();i.onload=()=>res(i);i.onerror=()=>res(null);i.src=src});
export async function drawPng(p,r){
 try{await Promise.all([document.fonts.load('800 80px Manrope'),document.fonts.load('600 30px "DM Sans"')])}catch{}
 const W=1080,H=1500,cv=document.createElement('canvas');cv.width=W;cv.height=H;const c=cv.getContext('2d'),t=r.tier;
 const g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,t.c3);g.addColorStop(.35,t.c1);g.addColorStop(1,t.c2);
 rr(c,0,0,W,H,70);c.fillStyle=g;c.fill();
 c.save();rr(c,0,0,W,H,70);c.clip();
 const d=c.createLinearGradient(0,0,0,H);d.addColorStop(0,'rgba(0,0,0,.05)');d.addColorStop(1,'rgba(0,0,0,.38)');
 rr(c,26,26,W-52,H-52,48);c.fillStyle='rgba(8,10,14,.82)';c.fill();c.fillStyle=d;c.fill();
 const hg=c.createRadialGradient(W*.7,300,40,W*.7,300,760);hg.addColorStop(0,t.c1+'88');hg.addColorStop(1,'transparent');c.fillStyle=hg;c.fillRect(0,0,W,H);
 c.restore();
 rr(c,26,26,W-52,H-52,48);c.lineWidth=6;c.strokeStyle=t.c1;c.stroke();
 const txt=(s,x,y,font,fill,al='left',ls=0)=>{c.font=font;c.fillStyle=fill;c.textAlign=al;c.letterSpacing=ls+'px';c.fillText(s,x,y)};
 txt(String(r.ovr),90,250,'800 170px Manrope, sans-serif',t.c3);
 txt(ROLE_SHORT(p.role),96,320,'800 52px Manrope, sans-serif',t.c1,'left',4);
 txt(r.rookie?'ROOKIE':t.name,W-90,130,'800 40px Manrope, sans-serif',t.c1,'right',8);
 const tm=p.teams?.[0];c.save();c.beginPath();c.arc(W-150,230,62,0,7);c.closePath();c.clip();
 const lg=await loadImg(tm?.logo);if(lg)c.drawImage(lg,W-212,168,124,124);else{c.fillStyle='rgba(255,255,255,.1)';c.fillRect(W-212,168,124,124);txt(initialsOf(tm?.name||'PH'),W-150,250,'800 56px Manrope, sans-serif','#fff','center')}c.restore();
 // portrait
 const cx=W/2,cy=640,R=250;c.save();c.beginPath();c.arc(cx,cy,R,0,7);c.closePath();c.fillStyle=`hsl(${hueOf(p.name)} 55% 38%)`;c.fill();c.clip();
 const ph=await loadImg(p.photo);
 if(ph){const s=Math.max(R*2/ph.width,R*2/ph.height);c.drawImage(ph,cx-ph.width*s/2,cy-ph.height*s/2,ph.width*s,ph.height*s)}
 else txt(initialsOf(p.name),cx,cy+70,'800 210px Manrope, sans-serif','#fff','center');
 c.restore();c.beginPath();c.arc(cx,cy,R,0,7);c.lineWidth=10;c.strokeStyle=t.c1;c.stroke();
 txt(String(p.name).toUpperCase().slice(0,22),cx,1000,'800 76px Manrope, sans-serif','#fff','center',3);
 if(p.designation)txt(String(p.designation).toUpperCase(),cx,1050,'700 32px Manrope, sans-serif',t.c1,'center',8);
 c.fillStyle=t.c1+'66';c.fillRect(150,1085,W-300,3);
 r.attrs.forEach((a,i)=>{const col=i%3,row=(i/3)|0,x=210+col*330,y=1190+row*130;
  txt(String(a.v),x,y,'800 74px Manrope, sans-serif','#fff','center');txt(a.k,x,y+40,'700 28px Manrope, sans-serif',t.c1,'center',6)});
 txt('PHCCL',90,1432,'800 34px Manrope, sans-serif',t.c1,'left',8);
 txt((tm?.name||'Free player')+(p.matches?`  ·  ${p.matches} M  ${p.runs} R  ${p.wickets} W`:''),W-90,1432,'600 30px "DM Sans", sans-serif','#cfd6e2','right');
 return new Promise(res=>cv.toBlob(b=>res(b),'image/png'));
}

/* ---- sheet ---- */
function tilt(card){
 const inn=card.querySelector('.uc-in');if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const set=(e)=>{const b=card.getBoundingClientRect(),x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height;
  inn.style.setProperty('--rx',((.5-y)*16).toFixed(2)+'deg');inn.style.setProperty('--ry',((x-.5)*18).toFixed(2)+'deg');inn.style.setProperty('--mx',(x*100).toFixed(1)+'%');inn.style.setProperty('--my',(y*100).toFixed(1)+'%')};
 const rst=()=>{['--rx','--ry'].forEach(k=>inn.style.setProperty(k,'0deg'));inn.style.setProperty('--mx','50%');inn.style.setProperty('--my','30%')};
 card.addEventListener('pointermove',set);card.addEventListener('pointerleave',rst);card.addEventListener('pointerup',rst);card.addEventListener('pointercancel',rst);
}
export function openUltimateCard(id,notice=()=>{}){
 return S.db.players.some(x=>x.id===id)?showCard(playerProfile(S.db,id),{notice}):null;
}
/* p: playerProfile() in the studio, cardProfile() (career.js) on the public pages. ref: what the public link to this player carries. */
export function showCard(p,{ref=p.name,notice=()=>{}}={}){
 const r=rate(p),link=pubUrl('player',ref);
 const sh=openSheet('Player card',`<div class="uc-stage">${cardHtml(p,r)}</div>
  <p class="uc-note muted">${r.rookie?'Rookie card — play a match to earn a real rating.':`Overall ${r.ovr} · built from runs, strike rate, wickets, economy, fielding and MVP points.`}</p>
  <div class="uc-actions"><button type="button" class="btn primary" data-uc="share">Share card</button><button type="button" class="btn" data-uc="save">Save image</button></div>
  <details class="qr-d" open><summary>Show QR code</summary><div class="qr-box"></div><p class="muted c">Scan to open this player</p><p class="mini muted c">Tap the QR code to share it</p></details>`,{cls:'ucard-sheet'});
 const card=sh.body.querySelector('.ucard');tilt(card);
 mountQr(sh.body.querySelector('.qr-box'),link,{kind:'player',title:p.name,notice}).catch(()=>{});
 const blobOf=(()=>{let b;return ()=>b||(b=drawPng(p,r))})();
 const file=async()=>new File([await blobOf()],`${p.name.replace(/[^\w]+/g,'-')}-PHCCL-card.png`,{type:'image/png'});
 sh.body.addEventListener('click',async e=>{const b=e.target.closest('[data-uc]');if(!b)return;
  b.dataset.busy='1';
  try{const f=await file();
   if(b.dataset.uc==='share'&&navigator.canShare?.({files:[f]})){await navigator.share({files:[f],title:`${p.name} · PHCCL`,text:`🏏 ${p.name} — ${r.ovr} OVR ${r.tier.name} card\n⏱ As of ${stampStr(new Date())}\n🔗 ${link}`}).catch(()=>{})}
   else{const u=URL.createObjectURL(f),a=document.createElement('a');a.href=u;a.download=f.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);notice('Card saved as an image','ok')}
  }catch(err){notice('Could not make the image: '+(err?.message||err),'bad')}
  finally{delete b.dataset.busy}});
 return sh;
}
