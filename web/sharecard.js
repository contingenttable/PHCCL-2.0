/* Premium match card as a PNG (drawn on a canvas) for sharing to WhatsApp / social apps.
   The card always shows BOTH teams and a "status as of <time>" stamp, so a screenshot taken later still says when it was true. */
<<<<<<< HEAD
import qrcode from 'qrcode-generator';
import {stampStr} from './dt.js';
import {cloudReady} from './cloud.js';
=======
import {stampStr} from './dt.js';
>>>>>>> 50d9bd538dbe4d6b52e0b11b594e3288ac22d0a5
export const FONT='"DM Sans","Manrope","Inter","Noto Sans Devanagari",system-ui,sans-serif';
export const GOLD=['#ffe08a','#ffc440','#e0911b'];

/* ---------- small canvas helpers (shared with vscard.js) ---------- */
export const clip=(ctx,text,max)=>{text=String(text??'');if(ctx.measureText(text).width<=max)return text;let t=text;while(t.length>1&&ctx.measureText(t+'…').width>max)t=t.slice(0,-1);return t+'…'};
export function fitFont(ctx,text,max,size,weight,min=22){let s=size;do{ctx.font=`${weight} ${s}px ${FONT}`;s-=2}while(ctx.measureText(text).width>max&&s>min);return s}
export const rr=(x,X,Y,W,H,R)=>{x.beginPath();x.roundRect(X,Y,W,H,R)};
export const spaced=(x,px)=>{try{x.letterSpacing=px+'px'}catch{}};
export function goldGrad(x,x0,y0,x1,y1){const g=x.createLinearGradient(x0,y0,x1,y1);g.addColorStop(0,GOLD[0]);g.addColorStop(.55,GOLD[1]);g.addColorStop(1,GOLD[2]);return g}
export function loadImg(src){return new Promise(res=>{if(!src)return res(null);const i=new Image();i.onload=()=>res(i);i.onerror=()=>res(null);i.src=src})}

/** "3:30 pm · 19 Nov" — the moment the image was made (same format as everywhere else in the app) */
export const stampText=(d=new Date())=>stampStr(d);

/** Dark navy stage with gold / teal glows, fine diagonal texture and a gold hairline frame. */
export function stage(x,W,H,{tintL='rgba(34,197,94,.20)',tintR='rgba(244,63,94,.16)'}={}){
 const g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,'#060b1a');g.addColorStop(.5,'#0c1d42');g.addColorStop(1,'#070e22');x.fillStyle=g;x.fillRect(0,0,W,H);
 const glow=(cx,cy,r,col)=>{const q=x.createRadialGradient(cx,cy,0,cx,cy,r);q.addColorStop(0,col);q.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=q;x.fillRect(0,0,W,H)};
 glow(W-80,120,560,'rgba(255,196,64,.22)');glow(60,H-160,620,tintL);glow(W-40,H-260,520,tintR);
 x.save();x.globalAlpha=.05;x.strokeStyle='#fff';x.lineWidth=2;for(let k=-H;k<W;k+=34){x.beginPath();x.moveTo(k,H);x.lineTo(k+H,0);x.stroke()}x.restore();
 const f=x.createLinearGradient(0,0,W,H);f.addColorStop(0,'rgba(255,224,138,.9)');f.addColorStop(.5,'rgba(255,196,64,.15)');f.addColorStop(1,'rgba(255,224,138,.8)');
 x.strokeStyle=f;x.lineWidth=3;rr(x,22,22,W-44,H-44,40);x.stroke();
}
/** PHCCL wordmark (left) + status chip (right) */
export function header(x,W,state,{y=112}={}){
 x.textBaseline='alphabetic';x.textAlign='left';
 x.fillStyle=goldGrad(x,80,y-56,80,y+10);rr(x,80,y-56,10,68,5);x.fill();
 x.fillStyle='#fff';x.font=`900 54px ${FONT}`;spaced(x,1);x.fillText('PHCCL',108,y);spaced(x,0);
 x.fillStyle='rgba(255,255,255,.5)';x.font=`700 17px ${FONT}`;spaced(x,3);x.fillText('PREMIER HINDI CRICKET CLUB LEAGUE',110,y+30);spaced(x,0);
 chip(x,W-80,y-52,state);
}
export function chip(x,right,top,state){
 const col=state==='LIVE'?['#ff5b5b','#c81e1e']:state==='UPCOMING'?['#fb7185','#be123c']:['#34d399','#0f9d58'];
 x.font=`900 28px ${FONT}`;spaced(x,3);const tw=x.measureText(state).width,w=tw+(state==='LIVE'?100:72),h=60,X=right-w;
 const g=x.createLinearGradient(X,top,X,top+h);g.addColorStop(0,col[0]);g.addColorStop(1,col[1]);
 x.save();x.shadowColor=col[0];x.shadowBlur=26;x.fillStyle=g;rr(x,X,top,w,h,30);x.fill();x.restore();
 x.fillStyle='#fff';x.textAlign='left';
 if(state==='LIVE'){x.beginPath();x.arc(X+34,top+h/2,9,0,7);x.fill();x.fillText(state,X+56,top+h/2+10)}else x.fillText(state,X+(w-tw)/2,top+h/2+10);
 spaced(x,0);
}
/** circular crest: team logo when there is one, otherwise a gradient disc with the initial */
export function crest(x,img,name,cx,cy,r,hue='#22c55e'){
 x.save();x.shadowColor='rgba(0,0,0,.5)';x.shadowBlur=30;x.shadowOffsetY=10;
 const ring=x.createLinearGradient(cx-r,cy-r,cx+r,cy+r);ring.addColorStop(0,GOLD[0]);ring.addColorStop(1,GOLD[2]);
 x.fillStyle=ring;x.beginPath();x.arc(cx,cy,r+7,0,7);x.fill();x.restore();
 x.save();x.beginPath();x.arc(cx,cy,r,0,7);x.clip();
 if(img){const s=Math.max(2*r/img.width,2*r/img.height);x.fillStyle='#0b1530';x.fillRect(cx-r,cy-r,2*r,2*r);x.drawImage(img,cx-img.width*s/2,cy-img.height*s/2,img.width*s,img.height*s)}
 else{const g=x.createLinearGradient(cx-r,cy-r,cx+r,cy+r);g.addColorStop(0,hue);g.addColorStop(1,'#0b3b2a');x.fillStyle=g;x.fillRect(cx-r,cy-r,2*r,2*r);
  x.fillStyle='rgba(255,255,255,.12)';x.beginPath();x.ellipse(cx-r*.2,cy-r*.45,r*.9,r*.5,-.4,0,7);x.fill();
  x.fillStyle='#fff';x.font=`900 ${Math.round(r*1.05)}px ${FONT}`;x.textAlign='center';x.fillText((name||'?').trim().charAt(0).toUpperCase(),cx,cy+r*.37);x.textAlign='left'}
 x.restore();
}
/** the gold "VS" medallion */
export function vsBadge(x,cx,cy,r){
 x.save();x.shadowColor='rgba(255,196,64,.65)';x.shadowBlur=40;
 x.fillStyle=goldGrad(x,cx-r,cy-r,cx+r,cy+r);x.beginPath();x.arc(cx,cy,r,0,7);x.fill();x.restore();
 x.fillStyle='#0b1530';x.beginPath();x.arc(cx,cy,r-7,0,7);x.fill();
 x.fillStyle=goldGrad(x,cx-r,cy-r,cx+r,cy+r);x.font=`900 ${Math.round(r*.78)}px ${FONT}`;x.textAlign='center';x.fillText('VS',cx,cy+r*.27);x.textAlign='left';
}
export function glassPanel(x,X,Y,W,H,R,{win=false}={}){
 const g=x.createLinearGradient(X,Y,X+W,Y+H);g.addColorStop(0,win?'rgba(52,211,153,.24)':'rgba(255,255,255,.11)');g.addColorStop(1,win?'rgba(16,185,129,.07)':'rgba(255,255,255,.03)');
 x.fillStyle=g;rr(x,X,Y,W,H,R);x.fill();
 x.strokeStyle=win?'rgba(74,222,128,.75)':'rgba(255,255,255,.14)';x.lineWidth=win?3:2;x.stroke();
}
<<<<<<< HEAD
/** QR code drawn straight on the canvas (white tile so every phone camera reads it) */
export function drawQr(x,text,X,Y,size){
 try{
  const q=qrcode(0,'M');q.addData(String(text));q.make();const n=q.getModuleCount(),pad=10,cell=(size-2*pad)/n;
  x.fillStyle='#fff';rr(x,X,Y,size,size,18);x.fill();x.fillStyle='#0b1530';
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(q.isDark(r,c))x.fillRect(X+pad+c*cell,Y+pad+r*cell,Math.ceil(cell),Math.ceil(cell));
  return true;
 }catch{return false}
}
/** bottom band: "status as of <time>" pill, the link (also as a QR code) so anyone who sees the image can open the live match */
export function footer(x,W,H,{stamp,url,label='Status as of'}){
 const y=H-162,qr=url?112:0,pw=W-160-(qr?qr+24:0);
 x.fillStyle='rgba(255,255,255,.07)';rr(x,80,y,pw,70,35);x.fill();
 x.strokeStyle='rgba(255,196,64,.5)';x.lineWidth=2;x.stroke();
 const cx=126,cy=y+35;x.strokeStyle=GOLD[1];x.lineWidth=3.5;x.beginPath();x.arc(cx,cy,15,0,7);x.stroke();x.beginPath();x.moveTo(cx,cy-8);x.lineTo(cx,cy);x.lineTo(cx+7,cy+4);x.stroke();
 x.textAlign='left';x.fillStyle='rgba(255,255,255,.75)';x.font=`600 26px ${FONT}`;x.fillText(label,158,cy+9);const lw=x.measureText(label+' ').width;
 x.fillStyle=GOLD[0];x.font=`800 26px ${FONT}`;x.fillText(clip(x,stamp||'',pw-lw-110),158+lw+4,cy+9);
 if(url){
  drawQr(x,url,W-80-qr,y-20,qr);
  x.fillStyle=GOLD[1];x.font=`900 17px ${FONT}`;spaced(x,3);x.fillText('OPEN LIVE MATCH',80,H-64);spaced(x,0);
  x.fillStyle='#fff';x.font=`700 25px ${FONT}`;x.fillText(clip(x,url.replace(/^https?:\/\//,''),pw),80,H-34);
 }else{x.fillStyle='rgba(255,255,255,.5)';x.font=`600 24px ${FONT}`;x.fillText('Scored on PHCCL',80,H-48)}
=======
export function footer(x,W,H,{stamp,url,label='Status as of'}){
 const y=H-152;
 x.fillStyle='rgba(255,255,255,.07)';rr(x,80,y,W-160,70,35);x.fill();
 x.strokeStyle='rgba(255,196,64,.5)';x.lineWidth=2;x.stroke();
 const cx=126,cy=y+35;x.strokeStyle=GOLD[1];x.lineWidth=3.5;x.beginPath();x.arc(cx,cy,15,0,7);x.stroke();x.beginPath();x.moveTo(cx,cy-8);x.lineTo(cx,cy);x.lineTo(cx+7,cy+4);x.stroke();
 x.fillStyle='rgba(255,255,255,.75)';x.font=`600 27px ${FONT}`;x.fillText(label,158,cy+9);const lw=x.measureText(label+' ').width;
 x.fillStyle=GOLD[0];x.font=`800 27px ${FONT}`;x.fillText(clip(x,stamp||'',W-160-lw-110),158+lw+4,cy+9);
 x.fillStyle='rgba(255,255,255,.5)';x.font=`600 24px ${FONT}`;x.fillText(clip(x,url?url.replace(/^https?:\/\//,''):'Scored on PHCCL',W-160),80,H-52);
>>>>>>> 50d9bd538dbe4d6b52e0b11b594e3288ac22d0a5
}
export function wrap(x,text,maxW,maxLines){
 const words=String(text||'').split(/\s+/).filter(Boolean),lines=[];let line='';
 for(const w of words){const t=line?line+' '+w:w;if(x.measureText(t).width>maxW&&line){lines.push(line);line=w}else line=t}
 if(line)lines.push(line);
 if(lines.length>maxLines){const keep=lines.slice(0,maxLines);keep[maxLines-1]=clip(x,lines.slice(maxLines-1).join(' '),maxW);return keep}
 return lines;
}

/** card = {title, state, meta, teams:[{name,score,overs,win,logo,batting}], result, url, asOf} */
export async function cardBlob(card){
 try{await document.fonts?.ready}catch{}
 const W=1080,H=1350,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
 const st=card.state||(card.live?'LIVE':'RESULT');
 const teams=(card.teams||[]).slice(0,2);while(teams.length<2)teams.push({name:teams.length?'Team B':'Team A'});
 const imgs=await Promise.all(teams.map(t=>loadImg(t.logo)));
 stage(x,W,H);header(x,W,st);
 x.textAlign='left';x.fillStyle='rgba(255,255,255,.82)';x.font=`700 31px ${FONT}`;x.fillText(clip(x,card.meta||card.title||'',W-160),80,236);
 const PH=292,gap=36,y0=284;
 teams.forEach((t,k)=>{
  const y=y0+k*(PH+gap),cy=y+PH/2;
  glassPanel(x,80,y,W-160,PH,40,{win:!!t.win});
  crest(x,imgs[k],t.name,196,cy,78,k?'#f43f5e':'#22c55e');
  x.textAlign='left';x.fillStyle='#fff';const nameMax=t.score?380:W-160-240-40;
  const s=fitFont(x,t.name||'',nameMax,52,'800',30);x.font=`800 ${s}px ${FONT}`;x.fillText(clip(x,t.name||'',nameMax),310,cy-(t.win||t.batting?8:-4));
  if(t.win){x.fillStyle='#34d399';x.font=`900 24px ${FONT}`;spaced(x,3);x.fillText('★  WINNER',312,cy+36);spaced(x,0)}
  else if(t.batting){x.fillStyle='#ff7b7b';x.font=`900 24px ${FONT}`;spaced(x,3);x.fillText('●  BATTING',312,cy+36);spaced(x,0)}
  if(t.score){x.textAlign='right';x.fillStyle=goldGrad(x,0,cy-70,0,cy+30);x.font=`900 112px ${FONT}`;x.fillText(t.score,W-120,cy+22);
   x.fillStyle='rgba(255,255,255,.7)';x.font=`700 34px ${FONT}`;x.fillText(t.overs?`(${t.overs} ov)`:'',W-120,cy+78);x.textAlign='left'}
  else{x.textAlign='right';x.fillStyle='rgba(255,255,255,.55)';x.font=`700 38px ${FONT}`;x.fillText(t.overs||'Yet to bat',W-120,cy+12);x.textAlign='left'}
 });
 vsBadge(x,W/2,y0+PH+gap/2,46);
 const ry=y0+2*PH+gap+44,rh=196;
 glassPanel(x,80,ry,W-160,rh,36);
 x.fillStyle=GOLD[1];x.font=`900 20px ${FONT}`;spaced(x,4);x.fillText(st==='RESULT'?'MATCH RESULT':st==='LIVE'?'LIVE STATUS':'MATCH STATUS',120,ry+52);spaced(x,0);
 x.fillStyle='#fff';const sz=fitFont(x,card.result||'',W-240,50,'800',32);x.font=`800 ${sz}px ${FONT}`;
 const lines=wrap(x,card.result||'',W-240,2);lines.forEach((l,i)=>x.fillText(l,120,ry+112+i*(sz+10)));
 footer(x,W,H,{stamp:card.asOf?stampText(card.asOf):stampText(),url:card.url});
 return new Promise(r=>c.toBlob(b=>r(b),'image/png'));
}
/** Share through the phone's share sheet when files are supported, otherwise download the PNG. Returns 'shared' | 'saved' | 'cancel'. */
export async function shareBlob(blob,{title='PHCCL',text='',filename='phccl.png'}={}){
 if(!blob)throw Error('Could not create the image');
 const file=new File([blob],filename,{type:'image/png'});
 if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title,text});return 'shared'}catch(e){if(e?.name==='AbortError')return 'cancel'}}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);return 'saved';
}
<<<<<<< HEAD
/** Public link for a published match (the /m/<id> page shows the same score card as a link preview in WhatsApp / Telegram / X). '' when there is no cloud. */
export const matchLink=id=>cloudReady()&&/^[A-Za-z0-9_-]{1,40}$/.test(String(id||''))?`${location.origin}/m/${encodeURIComponent(id)}`:'';
/** The caption that travels with a shared image: same facts as the image + a tappable link. One builder for viewer, scorer and rivalry shares. */
export function captionOf(m,{url='',asOf=new Date(),extra=''}={}){
 const sc=m.sides.filter(t=>t.score!=='—').map(t=>`${t.name} ${t.score} ${t.overs}`.trim());
 return [`🏏 ${m.title}${m.state==='LIVE'?' · 🔴 LIVE':''}`,extra,...sc,m.line,`⏱ As of ${stampStr(asOf)}`,url&&`🔗 Open live match: ${url}`].filter(Boolean).join('\n');
}
=======
>>>>>>> 50d9bd538dbe4d6b52e0b11b594e3288ac22d0a5
/** cardModel() output -> the object cardBlob() draws. One mapping used by the viewer AND the scorer, so both always share the same card. */
export const cardArgs=(m,{url='',text='',asOf=new Date()}={})=>({title:m.title,state:m.state,meta:m.meta,result:m.line,live:m.state==='LIVE',url,text,asOf,
 teams:m.sides.map(t=>({name:t.name,win:t.win,batting:t.batting,logo:t.logo,score:t.score==='—'?'':t.score,overs:t.score==='—'?'Yet to bat':t.overs.replace(/[()]/g,'')}))});
export async function shareCard(card,filename='result.png'){
 return shareBlob(await cardBlob(card),{title:card.title||'PHCCL',text:card.text||card.url||'',filename});
}
