/* The light version of the LED moments: flat drawings moved by CSS, for screens that cannot carry the 3D stage (led3d/), for reduced motion, and for the
   seconds before 3D has loaded. Full screen: four, six, wicket (drawn the way it fell), milestones, breaks, victory. A strip under the score: wide, no ball, free hit.
   led-events.js says what happened, led-show.js when it plays; styles/led-moments.css, led-wicket.css and led-extras.css move it. No DOM and no network here. */
import {esc} from './util.js';
import {ball,burst,wicketArt,wideArt,noBallArt,freeHitArt} from './led-art.js';
import {EVENTS,LITE_HIT} from './led3d/manifest.js';

export const MOMENT_MS={four:4400,six:5400,wkt:6000,mile:5600,win:8000,wide:2600,nb:2800,fh:5600};
/* the instant of the hit, in ms from the start; the picture and the sound both go by it */
export const HIT=LITE_HIT;

/* ---- drawing ---- */
const ART={
 six:()=>`${[1,2,3,4,5].map(i=>`<i class="lm-ghost" style="--g:${i}"></i>`).join('')}${ball('big')}${burst('hit',24)}`,
 four:()=>`<i class="lm-ground"></i><i class="lm-rope"></i>${burst('hit',14)}${ball('roll')}`,
 wkt:h=>wicketArt(h.art),
 mile:()=>'<i class="lm-stitch"></i>',
 win:h=>h.name?`${[[14,30,1100],[84,24,1700],[10,80,2500],[90,78,3200],[66,12,4000]].map(([x,y,t])=>burst('fw',22).replace('<svg',`<svg style="left:${x}%;top:${y}%;--hit:${t}ms"`)).join('')}<div class="lm-rib" aria-hidden="true">${Array.from({length:34},(_,i)=>`<i style="--x:${(i*37+11)%100};--dl:${((i*53)%40)/20}s;--t:${3+((i*29)%20)/10}s;--h:${3+(i*7)%4}" class="c${i%3}"><b></b></i>`).join('')}</div>`:'',
};
/* one letter at a time; a long word goes on two lines */
const word=(t,one)=>{let i=0;const lines=one?[t.toUpperCase()]:t.toUpperCase().split(t.includes('|')?'|':/(?<=-)| /);return `<b class="lm-word${lines.length>1?' two':''}" style="--c:${Math.max(...lines.map(l=>l.length))}" aria-hidden="true">${lines.map(l=>`<span>${[...l].map(c=>`<i style="--i:${i++}">${c===' '?'&nbsp;':c}</i>`).join('')}</span>`).join('')}</b>`};
/* a band of light that crosses the finished letters once: the same text again, seen through a moving slit */
const foil=t=>`<b class="lm-foil" aria-hidden="true">${t}</b>`;
/* 50 and 100 roll up like the drums of an old scoreboard */
const drum=n=>`<b class="lm-drum" style="--c:${String(n).length}" aria-hidden="true">${[...String(n)].map((d,i)=>{const steps=+d||10;return `<span style="--i:${i};--k:${steps}"><i>${Array.from({length:steps+1},(_,k)=>k%10).join('<br>')}</i></span>`}).join('')}</b>`;
const shell=(h,age,cls,say,body)=>`<div class="led-moment ${cls}" style="--age:-${Math.round(age)}ms;--T:${MOMENT_MS[h.kind]}ms;--hit:${HIT[h.art||h.kind]||900}ms" data-left="${Math.round(MOMENT_MS[h.kind]-age)}" data-snd="${h.art||h.kind}" role="status" aria-label="${esc(say)}"><div class="lm-f">${body}</div><i class="lm-bar"></i></div>`;
/* wide, no ball, free hit */
function bandHtml(h,age){
 const cap=(a,b)=>`<div class="lm-cap"><div class="lm-who"><strong>${esc(a)}</strong>${b?`<small>${esc(b)}</small>`:''}</div></div>`,fh=h.kind==='fh';
 return shell(h,age,`band ${h.kind==='wide'?'xwide':'nball'}`,[h.word,h.name,h.note,fh?'Free hit':''].filter(Boolean).join('. '),
  `<div class="lm-in">${word(h.word,1)}${cap(h.name,h.note)}${h.kind==='wide'?wideArt():noBallArt()}</div>${fh?`<div class="lm-fh">${burst('hit',14)}${word('Free hit',1)}${cap(h.next||'Next ball',h.next?'on strike':'')}${freeHitArt()}</div>`:''}`);
}
export function momentHtml(h,{age=0,crest=''}={}){
 if(['wide','nb','fh'].includes(h.kind))return bandHtml(h,age);
 const say=[(h.word||'').replace('|',' ')||h.count||(h.kind==='win'?'Winners':''),h.name,h.note].filter(Boolean).join('. ');
 const facts=(h.facts||[]).map(([v,l])=>`<span class="lm-fact"><b>${esc(v)}</b>${l?` ${esc(l)}`:''}</span>`).join('');
 const pips=h.pips?.length?`<div class="lm-pips">${h.pips.map((p,i)=>`<i class="p${p==='•'?'0':p}" style="--i:${i}">${p}</i>`).join('')}</div>`:'';
 const head=h.kind==='win'&&h.name?`<div class="lm-crest">${crest}</div><b class="lm-team" style="--c:${Math.max(8,h.name.length)}">${esc(h.name)}${foil(esc(h.name))}</b>`:h.count?`<div class="lm-shine">${drum(h.count)}${foil(h.count)}</div>`:word(h.word);
 const cap=h.kind==='win'?`<p class="lm-res">${esc(h.note)}</p>`
  :`<div class="lm-cap"><div class="lm-who"><strong>${esc(h.name)}</strong>${h.note?`<small>${esc(h.note)}</small>`:''}</div>${facts}${pips}${h.total?`<div class="lm-tot"><small>${esc(h.total[0])}</small><b>${esc(h.total[1])}</b></div>`:''}</div>`;
 return shell(h,age,`${h.kind}${h.count?' count':''}${h.art?` k-${h.art}`:''}`,say,`<div class="lm-in">${ART[h.kind](h)}<div class="lm-head">${head}</div>${cap}</div>`);
}

/* an event of led-events.js as a light moment, or null when the board underneath already says it (playing XI, countdown) */
export function liteHtml(e,{age=0,crest=''}={}){
 const kind=EVENTS[e.id]?.lite;if(!kind)return null;
 const h={...e,kind};
 if(kind==='wkt')h.art=e.id==='hattrick'||e.id==='duck'?'other':e.id;
 if(kind==='fh')Object.assign(h,{word:'No ball',name:'+1',note:'',next:e.note?e.name:''});
 if(e.id==='innings')h.count=0;
 if(e.id==='potm')h.word='Player of|the match';
 if(e.id==='tie')h.word='Full time';
 return{kind,html:momentHtml(h,{age,crest})};
}
