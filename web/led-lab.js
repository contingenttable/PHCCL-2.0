/* The gallery of the LED show (#/v/ledlab): every animation and every sound with a button to try it. It plays examples made up here and never reads or writes a match. */
import {EVENTS,GROUPS,SOUNDS} from './led3d/manifest.js';
import {SAMPLE,TEAMS} from './led-sim.js';
import {director} from './led-show.js';
import {led} from './led-settings.js';
import {setSound,play,playOne,hush} from './led-sound.js';
import {openPanel,applyVolume,slider} from './led-panel.js';
import {faceHtml} from './led-face.js';
import {teamCrest} from './viewer.js';
const still=id=>new URL(`./led3d/stills/${id}.webp`,import.meta.url).href;
const card=e=>`<article class="ll-c"><button type="button" class="ll-p${e.band?' strip':''}" data-play="${e.id}" aria-label="Play ${e.label}"><img src="${still(e.id)}" alt="" loading="lazy" width="480" height="270"></button><div class="ll-h"><h3>${e.label}</h3><span>${(e.ms/1000).toFixed(1)} s</span></div>${slider('e:'+e.id,'Volume',led().event[e.id]??1)}<div class="lp-bt"><button type="button" data-play="${e.id}">Play</button><button type="button" data-hear="${e.id}">Sound only</button></div></article>`;
export async function mountLab(view){
 const root=view.querySelector('[data-ledlab]');if(!root||root.dataset.on)return;root.dataset.on='1';
 root.innerHTML=`<header class="ll-top"><h1>LED show</h1><p>Every animation and sound of the scoreboard. These are examples; no match is changed.</p><div class="lp-bt"><button type="button" data-ctl>Board controls</button><a href="#/v/led/sim">Open the test match</a></div></header>
 ${Object.entries(GROUPS).map(([g,l])=>`<section><h2>${l}</h2><div class="ll-g">${Object.values(EVENTS).filter(e=>e.group===g).map(card).join('')}</div></section>`).join('')}
 <section><h2>Single sounds</h2><div class="lp-bt">${Object.entries(SOUNDS).map(([k,l])=>`<button type="button" data-one="${k}">${l}</button>`).join('')}</div></section>`;
 const face=faceHtml({a:{name:TEAMS[0].name,wins:3,crest:teamCrest(TEAMS[0].name)},b:{name:TEAMS[1].name,wins:2,crest:teamCrest(TEAMS[1].name)},played:5,ties:0});
 const ctx={id:'lab',state:'test',teams:TEAMS.map(t=>({...t,crest:teamCrest(t.name)})),bug:{name:TEAMS[0].name,score:'128/4',sub:'14.2 ov'},face};
 const loud=async()=>{if(!led().sound||led().mute)await setSound(true)};
 root.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if('ctl' in d)openPanel();else if(d.play)director.test(SAMPLE[d.play],ctx);else if(d.hear){await loud();hush();play(d.hear)}else if(d.one){await loud();playOne(d.one)}});
 root.addEventListener('input',e=>{if(e.target.dataset.vol)applyVolume(e.target)});
 director.open(ctx);
}
