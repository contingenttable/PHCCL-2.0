/* Board controls: sound, animations and picture quality of this screen, plus the buttons of the test match. Opened with the sliders button on the board or the O key.
   It sits outside #view, so a new ball does not close it. */
import {GROUPS,EVENTS} from './led3d/manifest.js';
import {led,setLed,resetLed,QUALITIES} from './led-settings.js';
import {director} from './led-show.js';
import {setSound,playOne,soundBlocked,audioState,play} from './led-sound.js';
import {setSim} from './led-events.js';
import {esc} from './util.js';
let box=null,sim=null,auto=0,back=null;
const pct=v=>Math.round(v*100);
export const slider=(id,label,v,cls='')=>`<label class="lp-row ${cls}"><span>${esc(label)}</span><input type="range" min="0" max="100" step="5" value="${pct(v)}" data-vol="${id}" aria-label="${esc(label)}"><output>${pct(v)}</output></label>`;
const toggle=(id,label,on)=>`<label class="lp-row lp-tg"><span>${label}</span><input type="checkbox" role="switch" data-tg="${id}"${on?' checked':''}></label>`;
const btn=(k,l)=>`<button type="button" data-do="${k}">${l}</button>`;
const onSim=()=>/^#\/v\/led\/sim\b/.test(location.hash);
function html(){
 const s=led();
 return `<header><h2>Board controls</h2><button type="button" class="lp-x" data-do="close" aria-label="Close">×</button></header><div class="lp-in">
 ${onSim()?`<section><h3>Test match</h3><p>Nothing here touches a real match.</p><div class="lp-bt">${btn('sim:dot','Dot')+btn('sim:1','1')+btn('sim:4','4')+btn('sim:6','6')+btn('sim:wide','Wide')+btn('sim:nb','No ball')}</div>
  <div class="lp-bt">${Object.values(EVENTS).filter(e=>e.group==='wicket'&&!['hattrick','duck','other'].includes(e.id)).map(e=>btn('sim:w:'+e.id,e.label)).join('')}</div>
  <div class="lp-bt">${btn('sim:toss','Toss')+btn('sim:xi','Playing XI')+btn('sim:near50','Batter to 48')+btn('sim:near100','Batter to 98')+btn('sim:late','To last over')+btn('sim:close','End innings')+btn('sim:so','Super over')+btn('sim:tie','Tie')+btn('sim:win','Win')+btn('sim:final','Win the final')}</div>
  <div class="lp-bt">${btn('sim:undo','Undo last')+btn('sim:same','Same data again')+btn('sim:late3','3 balls at once')+btn('sim:late8','8 balls at once')+btn('sim:new','New match')+btn('sim:auto',auto?'Stop':'Play a whole match')}</div></section>`:''}
 <section><h3>Board design</h3><div class="lp-bt">${btn('looks','Change design')}</div></section>
 <section><h3>Sound</h3>${toggle('sound','Sound',s.sound)}${toggle('mute','Mute',s.mute)}${slider('master','Master volume',s.master)}${Object.entries(GROUPS).map(([k,l])=>slider('g:'+k,l,s.group[k]??1)).join('')}<div class="lp-bt">${btn('beep','Test sound')}</div><p class="lp-note" data-aud></p></section>
 <section><h3>Animations</h3>${toggle('anim','Show animations',s.anim)}<label class="lp-row"><span>Picture quality</span><select data-q aria-label="Picture quality">${Object.entries(QUALITIES).map(([k,l])=>`<option value="${k}"${k===s.quality?' selected':''}>${l}</option>`).join('')}</select></label><div class="lp-bt">${btn('skip','Skip this one')+btn('clear','Clear the queue')}</div><p class="lp-note" data-st></p></section>
 <section><div class="lp-bt">${location.hash.startsWith('#/v/ledlab')?'':'<a href="#/v/ledlab">All animations and sounds</a>'}${onSim()?'':'<a href="#/v/led/sim">Test match</a>'}${btn('reset','Reset these settings')}</div><p class="lp-note">Keys: D designs, O controls, S skip, C clear, M mute.</p></section></div>`;
}
const LEVEL={high:'3D, high',medium:'3D, medium',low:'3D, low',lite:'Light version, no 3D'};
function status(){
 if(!box)return;const d=director.state(),a=audioState(),t=box.querySelector('[data-st]'),u=box.querySelector('[data-aud]');
 if(t)t.textContent=[d.loading?'Loading 3D…':LEVEL[d.stage||'lite'],d.size,d.log.find(x=>x.fps)?`${d.log.find(x=>x.fps).fps} frames a second`:'',d.queue.length?`Waiting: ${d.queue.map(i=>EVENTS[i].label).join(', ')}`:'',d.why].filter(Boolean).join('. ');
 if(u)u.textContent=!led().sound?'Sound is off on this screen.':soundBlocked()?'The browser is waiting for a click before it plays sound.':a.loaded<a.files?`Loading sounds, ${a.loaded} of ${a.files}`:'Sound is ready.';
}
export function applyVolume(input){
 const v=input.value/100,k=input.dataset.vol,s=led();input.nextElementSibling.textContent=input.value;
 if(k==='master')setLed({master:v});else if(k.startsWith('g:'))setLed({group:{...s.group,[k.slice(2)]:v}});else setLed({event:{...s.event,[k.slice(2)]:v}});
}
/* ---------- the test match ---------- */
const show=()=>{setSim(sim.row());dispatchEvent(new CustomEvent('phccl:repaint'))};
export async function startSim(){const {Sim}=await import('./led-sim.js');stopAuto();setSim(null);sim=new Sim();sim.ball({b:1});sim.ball({b:2});show();return sim}
const stopAuto=()=>{clearInterval(auto);auto=0};
async function simDo(k){
 if(!sim)await startSim();const w={dot:()=>sim.ball({}),1:()=>sim.ball({b:1}),4:()=>sim.ball({b:4}),6:()=>sim.ball({b:6}),wide:()=>sim.ball({wd:1}),nb:()=>sim.ball({nb:1}),toss:()=>sim.toss(),xi:()=>sim.xi(),near50:()=>sim.near(48),near100:()=>sim.near(98),late:()=>sim.lateOver(),close:()=>sim.close(),so:()=>sim.superOver(),tie:()=>sim.tied(),win:()=>sim.win(),final:()=>sim.win(true),undo:()=>sim.undo(),same:()=>{},late3:()=>{sim.ball({b:6});sim.ball({k:'caught'});sim.ball({b:4})},late8:()=>{for(let i=0;i<8;i++)sim.ball({b:i%3?1:4})}};
 if(k==='new'){await startSim();return}
 if(k==='auto'){if(auto){stopAuto();render();return}const {Sim,SCRIPT}=await import('./led-sim.js');setSim(null);sim=new Sim();show();let n=0;const next=()=>{const d=director.state();if(!onSim()||n>=SCRIPT.length){stopAuto();render();return}if(d.now||d.queue.length||d.loading)return;SCRIPT[n++](sim);show()};auto=setInterval(next,1100);render();return}
 if(k.startsWith('w:'))sim.ball({k:k.slice(2)});else w[k]?.();show();
}
/* ---------- the panel ---------- */
const ACT={looks:()=>{closePanel();import('./led-designs.js').then(m=>m.openDesigns())},close:()=>closePanel(),skip:()=>director.skip(),clear:()=>director.clear(),reset:()=>{resetLed();director.redo();render()},beep:async()=>{if(!led().sound||led().mute||soundBlocked())await setSound(true);playOne('stumps');setTimeout(()=>play('four'),1500);render()}};
function render(){if(!box)return;const y=box.querySelector('.lp-in')?.scrollTop||0;box.innerHTML=html();box.querySelector('.lp-in').scrollTop=y;status()}
export function closePanel(){if(!box)return;clearInterval(box.t);box.remove();box=null;back?.focus?.();back=null}
export function openPanel(){
 if(box)return;back=document.activeElement;box=document.createElement('aside');box.className='lp';box.setAttribute('role','dialog');box.setAttribute('aria-label','Board controls');document.body.append(box);render();box.t=setInterval(()=>{if(!/^#\/v\/led/.test(location.hash))closePanel();else status()},700);
 box.addEventListener('click',e=>{const b=e.target.closest('[data-do]');if(e.target.closest('a'))setTimeout(render,60);if(!b)return;const k=b.dataset.do;if(k.startsWith('sim:'))simDo(k.slice(4));else ACT[k]?.()});
 box.addEventListener('input',e=>{if(e.target.dataset.vol)applyVolume(e.target)});
 box.addEventListener('change',async e=>{const t=e.target;if(t.dataset.tg==='sound'){await setSound(t.checked);render()}else if(t.dataset.tg)setLed({[t.dataset.tg]:t.checked});else if('q' in t.dataset){setLed({quality:t.value});director.redo()}status()});
 box.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();closePanel()}});
 box.querySelector('.lp-x').focus();
}
export const togglePanel=()=>box?closePanel():openPanel();
