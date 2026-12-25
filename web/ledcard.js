/* The photo that goes with a shared match: the full LED scoreboard with the score at that moment, painted on a canvas (browser only).
   What is on it and where comes from api/_led.js, the same list the link preview uses. */
import {ledModel,ledPicture,LED_W,LED_H} from './api/_led.js';
import {FONT,clip,loadImg,shareBlob} from './sharecard.js';
import {stampStr,absStr} from './dt.js';
import {isLive} from './snapshot.js';
const SCALE=1.6,FACE='"Manrope",'+FONT;

export async function ledBlob(snap,{url='',asOf=new Date()}={}){
 try{await Promise.all([document.fonts?.load('800 40px Manrope'),document.fonts?.ready])}catch{}
 const list=ledPicture(ledModel(snap,{asOf:stampStr(asOf),when:absStr(snap.scheduledAt)}),{qr:!!url});
 const [imgs,q]=await Promise.all([Promise.all(list.map(p=>p.img?loadImg(p.img):null)),url?import('./qm-ui.js').then(m=>m.qrMatrix(url)):null]);
 const c=document.createElement('canvas');c.width=LED_W*SCALE;c.height=LED_H*SCALE;const g=c.getContext('2d');g.scale(SCALE,SCALE);g.textBaseline='alphabetic';
 list.forEach((p,i)=>{const [x,y,w,h]=p.box;
  if(p.qr){g.fillStyle='#fff';g.beginPath();g.roundRect(x,y,w,h,8);g.fill();g.fillStyle='#000';const s=(w-16)/q.n;
   for(let r=0;r<q.n;r++)for(let k=0;k<q.n;k++)if(q.dark(r,k))g.fillRect(x+8+k*s,y+8+r*s,s+.35,s+.35);return}
  if(p.img){g.save();g.beginPath();g.arc(x+w/2,y+h/2,w/2,0,7);g.clip();const m=imgs[i];if(m){const s=Math.max(w/m.width,h/m.height);g.drawImage(m,x+(w-m.width*s)/2,y+(h-m.height*s)/2,m.width*s,m.height*s)}else{g.fillStyle='#39404a';g.fillRect(x,y,w,h)}g.restore();return}
  if(p.fill){g.fillStyle=p.fill;g.beginPath();g.roundRect(x,y,w,h,p.round||0);g.fill();return}
  const font=s=>{g.font=`800 ${s}px ${FACE}`},gap=p.gap||0;
  const parts=p.parts.map(([t,color,size=p.size])=>{font(size);const s=p.parts.length>1?t:clip(g,t,w);return{s,color,size,w:g.measureText(s).width}}),tot=parts.reduce((a,b)=>a+b.w,0)+gap*(parts.length-1);
  let X=p.align==='left'?x:p.align==='right'?x+w-tot:x+(w-tot)/2;
  for(const b of parts){font(b.size);g.fillStyle=b.color;g.fillText(b.s,X,y+h/2+b.size*.36);X+=b.w+gap}
 });
 return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('Could not create the photo')),'image/png'));
}

/* The photo in a share sheet. It is made when the sheet opens, so the person sees what goes out and the phone's share screen opens straight after the tap
   (phones refuse it when a picture still has to be made). While a live match's sheet stays open the photo follows the score.
   get() returns {snap,url,text,title} for the score right now. box may be null: then it is made for one share only. */
const FRESH=20000;
export function ledPhoto(box,get){
 let made=null,href='';
 const make=async()=>{const d=await get(),blob=await ledBlob(d.snap,{url:d.url});made={...d,blob,at:Date.now()};
  if(box?.isConnected){const old=href;href=URL.createObjectURL(blob);const i=new Image();i.className='led-photo';i.alt='LED scoreboard photo';i.src=href;box.replaceChildren(i);if(old)URL.revokeObjectURL(old);
   if(isLive(d.snap))setTimeout(()=>{if(box.isConnected)make().catch(()=>{});else{URL.revokeObjectURL(href);href=''}},FRESH)}
  return made};
 const ready=make().catch(()=>null);
 return{share:async()=>{await ready;const d=made&&Date.now()-made.at<FRESH*1.5?made:await make();
  return{...d,how:await shareBlob(d.blob,{title:d.title,text:d.text,filename:`PHCCL-${d.title.replace(/[^\w]+/g,'-').slice(0,60)}.png`})}}};
}
