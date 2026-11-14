/* Gentle "add to home screen" bar for viewers. Android/desktop use the browser's install prompt; iPhone shows a short hint. */
const KEY='phccl-install-dismissed';let ev=null,bar=null;
const dismissed=()=>{try{return Date.now()-(+localStorage.getItem(KEY)||0)<14*864e5}catch{return false}};
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const ios=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)&&!/crios|fxios/i.test(navigator.userAgent);
function hide(remember){bar?.remove();bar=null;if(remember)try{localStorage.setItem(KEY,String(Date.now()))}catch{}}
function show(){
 if(bar||dismissed()||standalone())return;
 const canPrompt=!!ev;if(!canPrompt&&!ios())return;
 bar=document.createElement('div');bar.className='install-bar';bar.setAttribute('role','region');bar.setAttribute('aria-label','Install app');
 const t=document.createElement('span');t.textContent=canPrompt?'Add PHCCL to your home screen for quick live scores':'To install: tap Share, then Add to Home Screen';bar.append(t);
 if(canPrompt){const b=document.createElement('button');b.className='btn primary sm';b.textContent='Install';b.onclick=async()=>{try{ev.prompt();await ev.userChoice}catch{}ev=null;hide(true)};bar.append(b)}
 const x=document.createElement('button');x.className='btn ghost sm';x.textContent='Not now';x.onclick=()=>hide(true);bar.append(x);
 document.body.append(bar);
}
export function initInstall(isViewer){
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();ev=e;if(isViewer())setTimeout(show,4000)});
 addEventListener('appinstalled',()=>hide(true));
 setTimeout(()=>{if(isViewer()&&ios())show()},6000);
 addEventListener('hashchange',()=>{if(!isViewer())hide(false)});
}
