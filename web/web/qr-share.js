/* QR codes for every public page: match, team, player.
   One module, used by the spectator pages and the admin pages alike (via the shared viewer actions).
   The QR is drawn on the device from the public link, so nothing is sent anywhere. */
import {esc,icon} from './util.js';
import {openSheet} from './sheets.js';
import {cloudReady} from './cloud.js';

const NOUN={match:'Match',fixture:'Match',team:'Team',player:'Player'};
/* Same links the share sheet and the viewer router already use. */
export const pubUrl=(kind,key)=>{
 const k=encodeURIComponent(key);
 if(kind==='match'&&cloudReady())return `${location.origin}/m/${k}`;   // short link that also shows the score card in chat previews
 return `${location.href.split('#')[0]}#/v/${kind}/${k}`;
};
const looksLocal=()=>location.protocol==='file:'||/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);

/* PNG with the name under the code: easy to print on a team sheet, a ticket or a poster. */
async function pngOf(url,title,sub){
 const {qrMatrix}=await import('./qm-ui.js'),{n,dark}=qrMatrix(url),cell=14,q=4,W=(n+q*2)*cell,H=W+150;
 const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
 g.fillStyle='#fff';g.fillRect(0,0,W,H);g.fillStyle='#000';
 for(let r=0;r<n;r++)for(let k=0;k<n;k++)if(dark(r,k))g.fillRect((k+q)*cell,(r+q)*cell,cell,cell);
 g.textAlign='center';g.fillStyle='#111';
 let size=54;g.font=`700 ${size}px sans-serif`;while(g.measureText(title).width>W-60&&size>24){size-=2;g.font=`700 ${size}px sans-serif`}
 g.fillText(title,W/2,W+20);
 g.fillStyle='#555';g.font='400 30px sans-serif';g.fillText(sub,W/2,W+72);
 g.fillStyle='#888';g.font='400 24px sans-serif';g.fillText('PHCCL',W/2,W+118);
 return c.toDataURL('image/png');
}

export async function openQr(kind,key,label='',{notice=()=>{}}={}){
 if(!key)return;
 const url=pubUrl(kind,key),noun=NOUN[kind]||'Page',title=label||key,sub=`Scan to open this ${noun.toLowerCase()}`;
 const {qrSvg}=await import('./qm-ui.js');
 const s=openSheet(`${noun} QR code`,`<div class="qrs"><p class="qrs-t"><b>${esc(title)}</b><small>${esc(sub)}</small></p>${qrSvg(url)}
  <div class="qm-link"><input readonly value="${esc(url)}" aria-label="Link"><button class="btn" type="button" data-qcopy>Copy</button></div>
  <div class="sheet-actions"><button class="btn primary" type="button" data-qpng>${icon('download')}Download QR</button>${navigator.share?`<button class="btn" type="button" data-qshare>${icon('share')}Share</button>`:''}</div>
  ${kind==='match'?'<p class="mini muted c">The match page opens once the match is published to the live scoreboard.</p>':''}
  ${looksLocal()?'<p class="mini muted c">This app is open on a local address, so only devices on the same network can follow this link. Open the live site to print a QR that works for everyone.</p>':''}</div>`);
 const $=q=>s.body.querySelector(q);
 $('[data-qcopy]').onclick=async()=>{try{await navigator.clipboard.writeText(url);notice('Link copied','ok')}catch{$('input').select();notice('Press copy on the selected link','')}};
 $('[data-qpng]').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{
   const a=document.createElement('a');a.href=await pngOf(url,title,sub);a.download=`qr-${kind}-${String(title).replace(/[^\w]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'page'}.png`;document.body.appendChild(a);a.click();a.remove();notice('QR saved','ok')
  }catch{notice('Could not save the QR image','bad')}b.disabled=false};
 $('[data-qshare]')?.addEventListener('click',async()=>{try{await navigator.share({title,url})}catch{}});
}
