/* The looks of the LED board. Anyone watching can pick one with the button at the top left (or the D key); it is remembered on that screen only, so a viewer
   never changes the board at the ground. A look is colours, type and layout in styles/led-designs.css; the data and the animations are the same in all of them. */
import {led,setLed} from './led-settings.js';
import {DESIGNS} from './led-looks.js';
let box=null,back=null;
/* a small drawing of the board in the look's own colours, type and layout */
const mini=id=>`<span class="ldm" data-design="${id}" aria-hidden="true"><i class="t"></i><i class="a"><b>128/4</b></i><i class="b"><b>96</b></i><i class="s"></i><i class="f"></i><i class="g"></i></span>`;
export function applyDesign(){const d=led().design;for(const e of document.querySelectorAll('.led-root,.led-show'))e.dataset.design=d;box?.querySelectorAll('[data-look]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.look===d)))}
export function pick(id){
 const go=()=>{setLed({design:id});applyDesign()};
 if(document.startViewTransition&&!matchMedia('(prefers-reduced-motion: reduce)').matches)document.startViewTransition(go);else go();
}
export function closeDesigns(){if(!box)return;box.remove();box=null;clearInterval(closeDesigns.t);document.removeEventListener('pointerdown',outside,true);(back?.isConnected?back:document.querySelector('.led-dsn'))?.focus?.({preventScroll:true})}
const outside=e=>{if(!box?.contains(e.target)&&!e.target.closest?.('.led-dsn'))closeDesigns()};
export function openDesigns(){
 if(box)return;back=document.activeElement;box=document.createElement('div');box.className='ldp';box.setAttribute('role','dialog');box.setAttribute('aria-label','Board design');
 box.innerHTML=`<header><h2>Board design</h2><p>Changes this screen only</p><button type="button" class="lp-x" data-close aria-label="Close">×</button></header><div class="ldp-g">${Object.entries(DESIGNS).map(([id,n])=>`<button type="button" class="ldp-b" data-look="${id}">${mini(id)}<span class="ldp-n">${n}</span></button>`).join('')}</div>`;
 document.body.append(box);applyDesign();
 box.addEventListener('click',e=>{const b=e.target.closest('[data-look]');if(b)pick(b.dataset.look);else if(e.target.closest('[data-close]'))closeDesigns()});
 box.addEventListener('keydown',e=>{const all=[...box.querySelectorAll('[data-look]')],i=all.indexOf(document.activeElement);
  if(e.key==='Escape'){e.stopPropagation();closeDesigns()}else if(i>=0&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){e.preventDefault();const n=all[(i+(e.key==='ArrowRight'?1:all.length-1))%all.length];n.focus();pick(n.dataset.look)}});
 setTimeout(()=>document.addEventListener('pointerdown',outside,true));closeDesigns.t=setInterval(()=>{if(!/^#\/v\/led/.test(location.hash))closeDesigns()},700);
 (box.querySelector('[aria-pressed=true]')||box.querySelector('button')).focus({preventScroll:true});
}
export const toggleDesigns=()=>box?closeDesigns():openDesigns();
