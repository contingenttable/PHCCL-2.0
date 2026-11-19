/* Result card as a PNG image (drawn on a canvas) for sharing to WhatsApp / social apps. */
const FONT='"DM Sans","Manrope","Noto Sans Devanagari",system-ui,sans-serif';
function fit(ctx,text,max,size,weight){let s=size;do{ctx.font=`${weight} ${s}px ${FONT}`;s-=2}while(ctx.measureText(text).width>max&&s>22);return text}
function clip(ctx,text,max){if(ctx.measureText(text).width<=max)return text;let t=text;while(t.length>1&&ctx.measureText(t+'…').width>max)t=t.slice(0,-1);return t+'…'}
/** card = {title, teams:[{name,score,overs}], result, live?} */
export async function cardBlob(card){
 try{await document.fonts?.ready}catch{}
 const W=1080,H=1080,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
 const g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,'#0b1d3a');g.addColorStop(1,'#12315f');x.fillStyle=g;x.fillRect(0,0,W,H);
 x.fillStyle='rgba(255,196,64,.12)';x.beginPath();x.arc(W-120,140,320,0,7);x.fill();
 x.fillStyle='#ffc440';x.fillRect(80,92,10,56);
 x.fillStyle='#fff';x.font=`800 44px ${FONT}`;x.textBaseline='alphabetic';x.fillText('PHCCL',108,138);
 /* status chip: LIVE / UPCOMING / RESULT (from what actually happened, not just the stored status) */
 const st=card.state||(card.live?'LIVE':'RESULT'),chip=st==='LIVE'?'#dc2626':st==='UPCOMING'?'#be123c':'#16a34a';
 x.font=`800 28px ${FONT}`;const cw=x.measureText(st).width+56;x.fillStyle=chip;x.beginPath();x.roundRect(W-80-cw,92,cw,56,28);x.fill();x.fillStyle='#fff';x.textAlign='center';x.fillText(st,W-80-cw/2,130);x.textAlign='left';
 x.fillStyle='rgba(255,255,255,.65)';x.font=`600 30px ${FONT}`;x.fillText(clip(x,card.title||'',W-160),80,222);
 if(card.meta){x.fillStyle='rgba(255,255,255,.45)';x.font=`600 26px ${FONT}`;x.fillText(clip(x,card.meta,W-160),80,262)}
 const teams=(card.teams||[]).slice(0,2);let y=310;
 teams.forEach(t=>{
  x.fillStyle=t.win?'rgba(74,222,128,.16)':'rgba(255,255,255,.07)';x.beginPath();x.roundRect(80,y,W-160,210,28);x.fill();
  if(t.win){x.strokeStyle='rgba(74,222,128,.55)';x.lineWidth=3;x.stroke()}
  x.fillStyle='#22c55e';x.beginPath();x.arc(150,y+105,34,0,7);x.fill();x.fillStyle='#fff';x.font=`800 34px ${FONT}`;x.textAlign='center';x.fillText((t.name||'?').trim().charAt(0).toUpperCase(),150,y+117);x.textAlign='left';
  x.fillStyle='#fff';x.font=`700 44px ${FONT}`;x.fillText(clip(x,t.name||'',t.score?400:W-160-170-40),205,y+118);
  if(t.score){x.textAlign='right';x.fillStyle='#ffc440';x.font=`800 80px ${FONT}`;x.fillText(t.score,W-116,y+98);
   x.fillStyle='rgba(255,255,255,.6)';x.font=`600 32px ${FONT}`;x.fillText(t.overs?`(${t.overs} ov)`:'',W-116,y+152);x.textAlign='left'}
  else{x.textAlign='right';x.fillStyle='rgba(255,255,255,.55)';x.font=`600 34px ${FONT}`;x.fillText(t.overs||'Yet to bat',W-116,y+118);x.textAlign='left'}
  y+=240});
 const res=card.result||'';if(res){x.fillStyle='#fff';fit(x,res,W-160,50,'800');x.fillText(clip(x,res,W-160),80,y+70)}
 x.fillStyle='rgba(255,255,255,.55)';x.font=`600 28px ${FONT}`;x.fillText(clip(x,card.url?card.url.replace(/^https?:\/\//,''):'Scored on PHCCL',W-160),80,H-70);
 return new Promise(r=>c.toBlob(b=>r(b),'image/png'));
}
/** Share through the phone's share sheet when files are supported, otherwise download the PNG. Returns 'shared' | 'saved' | 'cancel'. */
export async function shareCard(card,filename='result.png'){
 const blob=await cardBlob(card);if(!blob)throw Error('Could not create the image');
 const file=new File([blob],filename,{type:'image/png'});
 if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:card.title||'PHCCL',text:card.text||card.url||''});return 'shared'}catch(e){if(e?.name==='AbortError')return 'cancel'}}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);return 'saved';
}
