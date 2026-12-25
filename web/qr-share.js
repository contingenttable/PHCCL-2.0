/* QR codes for every public page: match, team, player.
   One module, used by the spectator pages and the admin pages alike (via the shared viewer actions).
   The QR is drawn on the device from the public link, so nothing is sent anywhere. */
import {esc,icon} from './util.js';
import {openSheet} from './sheets.js';
import {cloudReady} from './cloud.js';
import {waLink} from './reminder.js';

const NOUN={match:'Match',fixture:'Match',board:'Scoreboard',team:'Team',player:'Player'};
/* Same links the share sheet and the viewer router already use. */
export const pubUrl=(kind,key)=>{
 const k=encodeURIComponent(key);
 if((kind==='match'||kind==='fixture')&&cloudReady())return `${location.origin}/m/${k}`;   // short link that also shows the score card in chat previews
 if(kind==='board')return cloudReady()?`${location.origin}/b/${k}`:`${location.href.split('#')[0]}#/v/led/${k}`;   // the same, but it opens the LED board of the match
 return `${location.href.split('#')[0]}#/v/${kind}/${k}`;
};
const looksLocal=()=>location.protocol==='file:'||/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);

/* PNG with the name under the code: easy to print on a team sheet, a ticket or a poster. */
async function pngBlob(url,title,sub){
 const {qrMatrix}=await import('./qm-ui.js'),{n,dark}=qrMatrix(url),cell=14,q=4,W=(n+q*2)*cell,H=W+150;
 const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
 g.fillStyle='#fff';g.fillRect(0,0,W,H);g.fillStyle='#000';
 for(let r=0;r<n;r++)for(let k=0;k<n;k++)if(dark(r,k))g.fillRect((k+q)*cell,(r+q)*cell,cell,cell);
 g.textAlign='center';g.fillStyle='#111';
 let size=54;g.font=`700 ${size}px sans-serif`;while(g.measureText(title).width>W-60&&size>24){size-=2;g.font=`700 ${size}px sans-serif`}
 g.fillText(title,W/2,W+20);
 g.fillStyle='#555';g.font='400 30px sans-serif';g.fillText(sub,W/2,W+72);
 g.fillStyle='#888';g.font='400 24px sans-serif';g.fillText('PHCCL',W/2,W+118);
 return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('Could not create the image')),'image/png'));
}
const fileName=(kind,title)=>`qr-${kind}-${String(title).replace(/[^\w]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'page'}.png`;

/* Put a tappable QR inside `box`: tapping the code itself shares it (picture + link) through the phone's share sheet.
   Where a browser cannot share pictures it shares the link, and where it cannot share at all it copies the link.
   `text` may be a function, so a live score is read at the moment of the tap. Returns {share,png}. */
export async function mountQr(box,url,{kind='match',title='PHCCL',sub=`Scan to open this ${(NOUN[kind]||'Page').toLowerCase()}`,text='',notice=()=>{}}={}){
 const {qrSvg}=await import('./qm-ui.js');
 let made;const png=()=>made||(made=pngBlob(url,title,sub).catch(e=>{made=null;throw e}));
 const copy=async()=>{try{await navigator.clipboard.writeText(url);notice('Link copied','ok')}catch{notice('Could not share — copy the link instead','bad')}};
 let busy=false;
 const share=async()=>{if(busy)return;busy=true;
  try{
   const body=(typeof text==='function'?text():text)||`${title}\n${url}`;let file=null;
   try{file=new File([await png()],fileName(kind,title),{type:'image/png'})}catch{}
   if(file&&navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title,text:body});
   else if(navigator.share)await navigator.share({title,url});
   else await copy();
  }catch(e){if(e?.name!=='AbortError')await copy()}   // closing the share sheet is not an error
  finally{busy=false}};
 box.innerHTML=`<button type="button" class="qr-tap" aria-label="Share this QR code">${qrSvg(url)}</button>`;
 box.querySelector('.qr-tap').onclick=share;
 png().catch(()=>{});   // drawn ahead: phones only open the share sheet straight after a tap
 return {share,png};
}

export async function openQr(kind,key,label='',{notice=()=>{}}={}){
 if(!key)return;
 const url=pubUrl(kind,key),noun=NOUN[kind]||'Page',title=label||key,sub=`Scan to open this ${noun.toLowerCase()}`;
 const s=openSheet(`${noun} QR code`,`<div class="qrs"><p class="qrs-t"><b>${esc(title)}</b><small>${esc(sub)}</small></p><div data-qbox></div><p class="mini muted c">Tap the QR code to share it</p>
  <div class="qm-link"><input readonly value="${esc(url)}" aria-label="Link"><button class="btn" type="button" data-qcopy>Copy</button></div>
  <div class="sheet-actions"><button class="btn primary" type="button" data-qpng>${icon('download')}Download QR</button>${navigator.share?`<button class="btn" type="button" data-qshare>${icon('share')}Share</button>`:''}<a class="btn" href="${esc(waLink(`${title}\n${url}`))}" target="_blank" rel="noopener">${icon('share')}WhatsApp</a></div>
  ${kind==='match'?'<p class="mini muted c">The match page opens once the match is published to the live scoreboard.</p>':''}
  ${looksLocal()?'<p class="mini muted c">This app is open on a local address, so only devices on the same network can follow this link. Open the live site to print a QR that works for everyone.</p>':''}</div>`);
 const $=q=>s.body.querySelector(q),qr=await mountQr($('[data-qbox]'),url,{kind,title,sub,notice});
 $('[data-qcopy]').onclick=async()=>{try{await navigator.clipboard.writeText(url);notice('Link copied','ok')}catch{$('input').select();notice('Press copy on the selected link','')}};
 $('[data-qpng]').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{
   const a=document.createElement('a');a.href=URL.createObjectURL(await qr.png());a.download=fileName(kind,title);document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);notice('QR saved','ok')
  }catch{notice('Could not save the QR image','bad')}b.disabled=false};
 $('[data-qshare]')?.addEventListener('click',qr.share);
}
