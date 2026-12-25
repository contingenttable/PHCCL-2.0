/* Draws one overlay panel. Text goes in through textContent only, so a name can never become markup. Styles: styles/overlay.css. */
import {eventHead} from './overlay-presets.js';
export const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined&&text!==null)e.textContent=text;return e};
const box=(cls,...kids)=>{const e=el('div',cls);e.append(...kids.filter(Boolean));return e};
const logo=src=>{if(!src)return null;const i=el('img','logo');i.alt='';i.src=src;return i};
const score=m=>{const s=el('b','sc',`${m.runs}/${m.wkts}`);return box('scw',s,el('span','ov',m.maxOvers?`${m.overs} / ${m.maxOvers} ov`:`${m.overs} ov`))};
const balls=m=>m.thisOver.length?box('balls',...m.thisOver.map(f=>el('span','b '+f.c,f.t))):null;
const rates=m=>box('row dim',el('span','',`Run rate ${m.crr}`),m.rrr?el('span','',`Required ${m.rrr}`):null);
const batRow=b=>box('row',el('span',b.star?'on':'',b.name),el('b','',`${b.runs} (${b.balls})`));

const DRAW={
 bug({m}){
  const e=box('p bug',box('top',logo(m.logoBat),el('div','tm',m.batting),score(m)),m.sub?el('div','sub',m.sub):null);
  if(m.first&&!m.done)e.append(box('row dim',el('span','',m.first.team),el('span','',m.first.score)));
  if(!m.done){
   for(const b of m.bats)e.append(batRow(b));
   if(m.bowler)e.append(box('row line',el('span','',m.bowler.name),el('b','',m.bowler.fig)));
   e.append(rates(m));const bs=balls(m);if(bs)e.append(bs);
   if(m.wp){const i=el('i');i.style.width=m.wp.pct+'%';e.append(box('wp',box('wpl',el('span','',`${m.wp.team} ${m.wp.pct}%`),el('span','',`${m.wp.other} ${m.wp.otherPct}%`)),box('wpbar',i)))}
  }
  return e;
 },
 strip({m}){
  return box('p strip',box('s-team',logo(m.logoBat),el('div','tm',m.batting),score(m)),
   m.done?null:box('s-bat',...m.bats.map(b=>box('s-b',el('span',b.star?'on':'',b.name),el('b','',`${b.runs} (${b.balls})`)))),
   m.done||!m.bowler?null:box('s-bowl',el('span','',m.bowler.name),el('b','',m.bowler.fig)),
   m.done?null:balls(m),m.sub?el('div','s-sub',m.sub.replace(/^Target \d+ · need/,'Need')):null);
 },
 batters({m,bats}){return box('p strap',el('small','cap',m.batting),...bats.map(b=>box('big',el('span',b.star?'on nm':'nm',b.name),el('b','',String(b.runs)),el('span','dim',`${b.balls} balls`),el('span','dim',`${b.fours}×4  ${b.sixes}×6`),el('span','dim',`SR ${b.sr}`))))},
 bowler({m}){return box('p strap',el('small','cap',`${m.bowling} · bowling`),box('big',el('span','nm',m.bowler.name),el('b','',m.bowler.fig)),balls(m))},
 partnership({m,runs,pair,wicket}){return box('p strap',el('small','cap',`${m.batting} · partnership for wicket ${wicket}`),box('big',el('span','nm',pair.join(' and ')),el('b','',String(runs))))},
 target({m,need,left,target}){return box('p strap',el('small','cap',`${m.batting} need`),box('big',el('b','',String(need)),el('span','nm',`from ${left} balls`)),box('row dim',el('span','',`Target ${target}`),el('span','',`Run rate ${m.crr}`),m.rrr?el('span','',`Required ${m.rrr}`):null))},
 lower({title,line}){return box('p strap',title?el('div','lt',title):null,line?el('div','ll',line):null)},
 versus({a,b,logoA,logoB,top,line,toss}){return box('p full versus',el('small','cap',top),box('vsr',box('vt',logo(logoA),el('div','',a)),el('span','v','v'),box('vt',logo(logoB),el('div','',b))),line?el('div','ll',line):null,toss?el('div','ll dim',toss):null)},
 result({title,scores,pom}){return box('p full resultc',el('small','cap','Result'),el('div','lt',title),...scores.map(x=>box('row',el('span','',x.team),el('b','',`${x.score} (${x.overs})`))),pom?el('div','ll',`Player of the match: ${pom}`):null)},
 card({m,batters,bowlers}){
  const t=el('div','tb');for(const b of batters)t.append(box('tr'+(b.out?' out':''),el('span','',b.name),el('span','',b.out?'out':'not out'),el('b','',String(b.runs)),el('span','',String(b.balls)),el('span','',String(b.fours)),el('span','',String(b.sixes))));
  return box('p full cardx',box('top',logo(m.logoBat),el('div','tm',m.batting),score(m)),box('tr th',...['Batter','','R','B','4s','6s'].map(x=>el('span','',x))),t,bowlers.length?box('bw',...bowlers.map(b=>box('row',el('span','',b.name),el('b','',`${b.fig} (${b.overs})`)))):null,m.sub?el('div','sub',m.sub):null);
 },
};
export const draw=p=>p&&DRAW[p.kind]?DRAW[p.kind](p):null;
export const isFull=p=>!!p&&['card','versus','result'].includes(p.kind);
export const drawEvent=e=>box('p ev '+e.kind,el('b','',eventHead(e.kind)),e.line?el('span','',e.line):null);
