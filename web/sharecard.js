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
 if(card.live){x.fillStyle='#ff4d4d';x.beginPath();x.arc(W-190,120,10,0,7);x.fill();x.fillStyle='#fff';x.font=`700 30px ${FONT}`;x.fillText('LIVE',W-170,131)}
 x.fillStyle='rgba(255,255,255,.65)';x.font=`600 30px ${FONT}`;x.fillText(clip(x,card.title||'',W-160),80,222);
 const teams=(card.teams||[]).slice(0,2);let y=330;
 teams.forEach(t=>{
  x.fillStyle='rgba(255,255,255,.07)';x.beginPath();x.roundRect(80,y,W-160,210,28);x.fill();
  x.fillStyle='#fff';x.font=`700 46px ${FONT}`;x.fillText(clip(x,t.name||'',W-160-60-340),116,y+86);
  x.textAlign='right';x.fillStyle='#ffc440';x.font=`800 84px ${FONT}`;x.fillText(t.score||'—',W-116,y+96);
  x.fillStyle='rgba(255,255,255,.6)';x.font=`600 32px ${FONT}`;x.fillText(t.overs?`(${t.overs} ov)`:'',W-116,y+150);x.textAlign='left';
  y+=240});
 if(!teams.length){x.fillStyle='rgba(255,255,255,.7)';x.font=`600 40px ${FONT}`;x.fillText('Match not started yet',80,y+60)}
 const res=card.result||'';if(res){x.fillStyle='#fff';fit(x,res,W-160,52,'800');x.fillText(clip(x,res,W-160),80,y+90)}
 x.fillStyle='rgba(255,255,255,.5)';x.font=`600 28px ${FONT}`;x.fillText('Scored on PHCCL',80,H-80);
 return new Promise(r=>c.toBlob(b=>r(b),'image/png'));
}
/** Share through the phone's share sheet when files are supported, otherwise download the PNG. Returns 'shared' | 'saved' | 'cancel'. */
export async function shareCard(card,filename='result.png'){
 const blob=await cardBlob(card);if(!blob)throw Error('Could not create the image');
 const file=new File([blob],filename,{type:'image/png'});
 if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:card.title||'PHCCL'});return 'shared'}catch(e){if(e?.name==='AbortError')return 'cancel'}}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);return 'saved';
}
