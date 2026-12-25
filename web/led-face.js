/* Face-off on the LED board before a match: the two crests charge at each other, clash twice, and stand off either side of VS with their record.
   The board carries it as a <template>; led-motion.js plays it when the board opens and again every REPLAY ms until the match begins.
   A side without a logo fights with its initials, in the same gold ring. */
import {esc} from './util.js';
import {burst} from './led-art.js';

export const FACE_MS=9200,REPLAY=60000,CLASH=[1700,3000];
/* a, b: {name, crest (html), wins}; played: how often they have met */
export function faceHtml({a,b,played=0,ties=0}){
 const side=(x,c)=>`<div class="lf-half ${c}"></div>`,crest=(x,c)=>`<div class="lf-crest ${c}">${x.crest}</div>`;
 const n=Math.max(...[a,b].flatMap(x=>x.name.split(/\s+/)).map(w=>w.length),7);
 const who=(x,c)=>`<div class="lf-who ${c}" style="--c:${n}"><b>${esc(x.name)}</b>${played?`<div class="lf-rec"><strong>${x.wins}</strong> ${x.wins===1?'win':'wins'}</div>`:''}</div>`;
 const mid=played?`Met ${played===1?'once':`${played} times`}${ties?`, ${ties} tied`:''}`:'First meeting';
 return `<div class="led-moment face" style="--age:0ms;--T:${FACE_MS}ms;--c1:${CLASH[0]}ms;--c2:${CLASH[1]}ms" data-left="${FACE_MS}" data-snd="face" role="img" aria-label="${esc(`${a.name} versus ${b.name}. ${mid}`)}">
  ${side(a,'l')}${side(b,'r')}<div class="lf-all">${crest(a,'l')}${crest(b,'r')}<svg style="--hit:${CLASH[0]}ms"${burst('one',16).slice(4)}<svg style="--hit:${CLASH[1]}ms"${burst('two',30).slice(4)}
  <b class="lf-vs" aria-hidden="true">VS</b>${who(a,'l')}${who(b,'r')}<div class="lf-mid">${mid}</div></div></div>`;
}
