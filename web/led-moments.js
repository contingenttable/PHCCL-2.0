/* The full-screen moments of the LED scoreboard: four, six, wicket, fifty, hundred, maiden, victory.
   ledMoment() compares the board with the last time it was drawn and returns the moment as HTML; styles/led-moments.css moves it.
   Every animation starts at --age (how long ago the moment began), so a board that is drawn again half way carries on instead of starting over.
   No DOM and no network here. */
import {ballFace} from './snapshot.js';
import {esc} from './util.js';

export const MOMENT_MS={four:4400,six:5400,wkt:5600,mile:5600,win:8000};
const HOW={bowled:'Bowled',caught:'Caught',lbw:'LBW',stumped:'Stumped',run_out:'Run out',hit_wicket:'Hit wicket',timed_out:'Timed out',obstructing:'Obstructing the field',handled_ball:'Handled the ball',hit_twice:'Hit the ball twice',retired_out:'Retired'};
const CREDIT=['bowled','caught','lbw','stumped','hit_wicket'];

/* What just happened, or null. was/now are two marks() of the same match. Wicket beats milestone beats boundary beats maiden. */
export const marks=(s,cur,done)=>({n:s.innings.length,nb:cur?.nb||0,balls:cur?.balls||0,runs:cur?.runs||0,w:cur?.wickets||0,done,out:(cur?.batters||[]).filter(b=>b.out).map(b=>b.name),bat:Object.fromEntries((cur?.batters||[]).map(b=>[b.name,b.runs]))});
export function momentOf(was,now,s,cur){
 if(now.done&&!was.done)return{kind:'win',word:s.winner?'':'Full time',name:s.winner||'',note:s.result||'',facts:[]};
 if(now.done||!cur||now.n!==was.n||!(now.runs>was.runs||now.w>was.w||now.balls>was.balls)||now.balls-was.balls>1)return null;
 if(now.nb&&was.nb&&now.nb!==was.nb+1)return null;                          // not one new delivery: an earlier ball was corrected, or several arrived at once
 const ev=cur.thisOver?.length?cur.thisOver:cur.recent||[],face=ev.length?ballFace(ev.at(-1)).c:'',log=cur.commentary||[],last=log.at(-1)?.ev||{};
 const bowler=n=>cur.bowlers?.find(b=>b.name===n),added=now.runs-was.runs;
 const batter=n=>cur.batters.find(b=>b.name===n),score=b=>b?[[String(b.runs),`(${b.balls})`]]:[],total=[cur.batting,`${cur.runs}/${cur.wickets}`];
 if(now.w>was.w){
  const out=cur.batters.find(b=>b.out&&!was.out.includes(b.name)),kind=out?.out||last.k||'',bw=last.bw||cur.bowler||'',mine=log.filter(c=>c.ev?.bw===bw&&bw).slice(-3);
  const hat=mine.length===3&&mine.every(c=>CREDIT.includes(c.ev.k))&&log.slice(-3).every((c,i)=>c===mine[i]);
  const how=[HOW[kind]||'',CREDIT.includes(kind)&&bw?`b ${bw}`:''].filter(Boolean).join(', ');
  if(hat)return{kind:'wkt',word:'Hat-trick',name:bw,note:out?`${out.name} out, ${how}`:'',facts:bowler(bw)?[[`${bowler(bw).wickets}/${bowler(bw).runs}`,'']]:[],total};
  return{kind:'wkt',word:out&&!out.runs&&out.balls===1?'Golden duck':'Wicket',name:out?.name||bw,note:how,facts:score(out),total};
 }
 const hit=Object.keys(now.bat).find(n=>now.bat[n]>(was.bat[n]||0)),b=hit&&batter(hit);
 const mile=b&&[100,50].find(x=>b.runs>=x&&(was.bat[hit]||0)<x);
 if(mile)return{kind:'mile',count:mile,name:hit,note:`${b.runs} off ${b.balls} balls`,pips:[...Array(Math.min(b.fours,12)).fill('4'),...Array(Math.min(b.sixes,12)).fill('6')],facts:[],total};
 if(face==='six'&&added===6)return{kind:'six',word:'Six',name:hit||last.s||'',note:'',facts:[...score(b),...(b?.sixes>1?[[String(b.sixes),'sixes']]:[])],total};
 if(face==='four'&&added===4)return{kind:'four',word:'Four',name:hit||last.s||'',note:'',facts:[...score(b),...(b?.fours>1?[[String(b.fours),'fours']]:[])],total};
 const bp=s.bp||6;
 if(now.balls>was.balls&&now.balls%bp===0&&ev.filter(e=>!e.wide&&!e.noBall).length===bp&&ev.every(e=>!e.bat&&!e.wide&&!e.noBall&&!e.ot)){
  const name=cur.bowler||was.bowler||'',w=bowler(name);return{kind:'mile',word:'Maiden',name,note:w?`${w.wickets}/${w.runs}`:'',pips:Array(bp).fill('•'),facts:[],total}}
 return null;
}

/* Each moment fires once, and only while the score moves forward, so a refresh, a reconnect or an undo never replays it. */
const mem=new Map();
export function ledMoment(id,s,cur,done,{crest='',at=Date.now()}={}){
 const m=mem.get(id)||{seen:new Set()};mem.set(id,m);
 const now=marks(s,cur,done),was=m.last;now.bowler=cur?.bowler||'';m.last=now;
 if(was){
  if(now.n<was.n||now.n===was.n&&(now.runs<was.runs||now.w<was.w||now.balls<was.balls)||(was.done&&!done))m.show=null;   /* a correction */
  const hit=momentOf(was,now,s,cur),key=hit&&`${now.n}:${now.balls}:${now.runs}:${now.w}:${hit.kind}`;
  if(hit&&!m.seen.has(key)){m.seen.add(key);m.show={hit,at}}
 }
 const left=m.show?MOMENT_MS[m.show.hit.kind]-(at-m.show.at):0;
 return left>0?{html:momentHtml(m.show.hit,{age:at-m.show.at,crest}),left,kind:m.show.hit.kind}:{html:'',left:0,kind:''};
}

/* ---- drawing ---- */
const seam=`<path class="s" d="M22 18Q62 100 22 182"/><path class="t" d="M22 18Q62 100 22 182"/><path class="s" d="M178 18Q138 100 178 182"/><path class="t" d="M178 18Q138 100 178 182"/>`;
const ball=c=>`<svg class="lm-ball ${c}" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="100"/>${seam}</svg>`;
const ART={
 six:()=>ball('big'),
 four:()=>`<i class="lm-ground"></i><i class="lm-rope"></i>${ball('roll')}`,
 wkt:()=>`<div class="lm-stumps" aria-hidden="true"><i></i><i></i><i></i><b></b><b></b></div>${ball('fast')}`,
 mile:()=>'<i class="lm-stitch"></i>',
 win:h=>h.name?`<div class="lm-rib" aria-hidden="true">${Array.from({length:34},(_,i)=>`<i style="--x:${(i*37+11)%100};--dl:${((i*53)%40)/20}s;--t:${3+((i*29)%20)/10}s;--h:${3+(i*7)%4}" class="c${i%3}"><b></b></i>`).join('')}</div>`:'',
};
/* one letter at a time; a long word goes on two lines */
const word=t=>{let i=0;const lines=t.toUpperCase().split(/(?<=-)| /);return `<b class="lm-word" style="--c:${Math.max(...lines.map(l=>l.length))}" aria-hidden="true">${lines.map(l=>`<span>${[...l].map(c=>`<i style="--i:${i++}">${c}</i>`).join('')}</span>`).join('')}</b>`};
/* 50 and 100 roll up like the drums of an old scoreboard */
const drum=n=>`<b class="lm-drum" style="--c:${String(n).length}" aria-hidden="true">${[...String(n)].map((d,i)=>{const steps=+d||10;return `<span style="--i:${i};--k:${steps}"><i>${Array.from({length:steps+1},(_,k)=>k%10).join('<br>')}</i></span>`}).join('')}</b>`;
export function momentHtml(h,{age=0,crest=''}={}){
 const say=[h.word||h.count||(h.kind==='win'?'Winners':''),h.name,h.note].filter(Boolean).join('. ');
 const facts=(h.facts||[]).map(([v,l])=>`<span class="lm-fact"><b>${esc(v)}</b>${l?` ${esc(l)}`:''}</span>`).join('');
 const pips=h.pips?.length?`<div class="lm-pips">${h.pips.map((p,i)=>`<i class="p${p==='•'?'0':p}" style="--i:${i}">${p}</i>`).join('')}</div>`:'';
 const head=h.kind==='win'&&h.name?`<div class="lm-crest">${crest}</div><b class="lm-team" style="--c:${Math.max(8,h.name.length)}">${esc(h.name)}</b>`:h.count?drum(h.count):word(h.word);
 const cap=h.kind==='win'?`<p class="lm-res">${esc(h.note)}</p>`
  :`<div class="lm-cap"><div class="lm-who"><strong>${esc(h.name)}</strong>${h.note?`<small>${esc(h.note)}</small>`:''}</div>${facts}${pips}${h.total?`<div class="lm-tot"><small>${esc(h.total[0])}</small><b>${esc(h.total[1])}</b></div>`:''}</div>`;
 return `<div class="led-moment ${h.kind}${h.count?' count':''}" style="--age:-${Math.round(age)}ms;--T:${MOMENT_MS[h.kind]}ms" data-left="${Math.round(MOMENT_MS[h.kind]-age)}" role="status" aria-label="${esc(say)}"><div class="lm-f"><div class="lm-in">${ART[h.kind](h)}<div class="lm-head">${head}</div>${cap}</div></div><i class="lm-bar"></i></div>`;
}
