/* What happened, read from the published score. Each thing has a fixed name made of the innings, the number of the delivery and the kind ("0:27:six"),
   so the same ball can arrive twice, late, or after a reconnect and is still shown once. Pure: no DOM, no network, and it never writes to the match.
   The first look at a match only takes note of where it stands: opening or refreshing the board never replays anything. */
const HOW={bowled:'Bowled',caught:'Caught',lbw:'LBW',stumped:'Stumped',run_out:'Run out',hit_wicket:'Hit wicket',timed_out:'Timed out',obstructing:'Obstructing the field',handled_ball:'Handled the ball',hit_twice:'Hit the ball twice',retired_out:'Retired'};
const CREDIT=['bowled','caught','lbw','stumped','hit_wicket'],SCENE=['bowled','caught','lbw','stumped','run_out','hit_wicket'];
const LATE=3;                                                                 // this many deliveries may arrive together and still be shown
const nbOf=i=>i.nb||(i.balls||0)+(i.extras?.wide||0)+(i.extras?.noBall||0);
const clean=(ev,n)=>ev?.b===n&&!ev.ot&&!ev.wd&&!ev.k;
const stand=i=>i.runs-(i.fow?.at(-1)?.r||0);
const lastStarts=(s,i)=>{const o=i.ovs||s.overs,bp=s.bp||6;return o>1?(o-1)*bp:Infinity};
const over=s=>s.status==='completed';
const breakOn=s=>s.innings.length===1&&!s.innings[0].live&&s.innings[0].balls>0&&!over(s);
const note=s=>({done:over(s),pom:s.pom||'',toss:!!s.toss,xi:!!s.xi,so:s.so?.round||0,brk:breakOn(s)||s.innings.length>1,inn:s.innings.map(i=>({nb:nbOf(i),runs:i.runs,w:i.wickets,balls:i.balls,bowler:i.bowler,stand:stand(i),out:i.batters.filter(b=>b.out).map(b=>b.name),bat:Object.fromEntries(i.batters.map(b=>[b.name,b.runs]))}))});
/* delivery number n of an innings, from the last forty kept in the snapshot */
const at=(i,n)=>i.commentary?.[(i.commentary.length||0)-1-(nbOf(i)-n)]?.ev;

const kindsOf=(ev,free)=>!ev?[]:[ev.k?'wkt':'',clean(ev,6)?'six':clean(ev,4)?'four':'',ev.wd?'wide':'',ev.nb?'nb':'',ev.nb&&free?'fh':''].filter(Boolean);

function delivery(s,x,i,n,last){
 const ev=at(i,n);if(!ev)return[];
 const key=k=>`${x}:${n}:${k}`,out=[],bat=q=>i.batters.find(b=>b.name===q),bowl=q=>i.bowlers.find(b=>b.name===q),total=last?[i.batting,`${i.runs}/${i.wickets}`]:null;
 const score=b=>b&&last?[[String(b.runs),`(${b.balls})`]]:[];
 if(ev.k){
  const p=bat(ev.p)||(last?i.batters.filter(b=>b.out).at(-1):null),name=ev.p||p?.name||'',bw=ev.bw||'',f=ev.f||'';
  const by=[ev.k==='caught'?f===bw&&f?'c &':f?`c ${f}`:'':ev.k==='stumped'&&f?`st ${f}`:ev.k==='run_out'&&f?`by ${f}`:'',CREDIT.includes(ev.k)&&bw?`b ${bw}`:''].filter(Boolean).join(' ');
  const how=[HOW[ev.k]||'',by].filter(Boolean).join(', '),scene=SCENE.includes(ev.k)?ev.k:'other';
  out.push({key:key('wkt'),id:scene,name,note:scene==='other'?how:by,word:scene==='other'?'Wicket':HOW[ev.k],facts:p?.out?[[String(p.runs),`(${p.balls})`]]:[],total});
  const three=[n-2,n-1,n].map(k=>at(i,k)),b=bowl(bw);
  if(n>2&&bw&&three.every(e=>e&&CREDIT.includes(e.k)&&e.bw===bw))out.push({key:key('hat'),id:'hattrick',name:bw,note:`${name} out, ${how}`,word:'Hat-trick',facts:b?[[`${b.wickets}/${b.runs}`,'']]:[],total});
  else if(p?.out&&!p.runs&&p.balls===1&&ev.k!=='retired_out')out.push({key:key('duck'),id:'duck',name,note:how,word:'Golden duck',facts:[],total});
 }
 for(const [r,id,word] of [[6,'six','Six'],[4,'four','Four']])if(clean(ev,r)){
  let row=1;while(clean(at(i,n-row),r))row++;
  const b=bat(ev.s),all=b?.[r===6?'sixes':'fours'];
  out.push({key:key(id),id,word:id==='six'&&row>1?'Maximum':word,name:ev.s||'',note:row>1?`${row} in a row`:ev.nb?'Off a no ball':'',facts:[...score(b),...(last&&all>1?[[String(all),r===6?'sixes':'fours']]:[])],total});
 }
 if(ev.wd)out.push({key:key('wide'),id:'wide',word:'Wide',name:`+${ev.wd}`,note:last&&i.fh?'Still a free hit':i.extras?.wide>1&&last?`${i.extras.wide} wides so far`:'',facts:[]});
 if(ev.nb){const free=last&&i.fh;
  out.push({key:key('nb'),id:'nb',word:'No ball',name:`+${ev.nb+(ev.b||0)}`,note:ev.b?`${ev.b} off the bat`:'',facts:[],free:!!free});
  if(free)out.push({key:key('fh'),id:'fh',word:'Free hit',name:i.striker||'Next ball',note:i.striker?'on strike':'',facts:[]})}
 return out;
}

const mem=new Map();
export const forgetLed=id=>mem.delete(id);
/* events: new, in the order they happened. cancel: names of moments that a correction has made untrue. */
export function ledEvents(id,s){
 let m=mem.get(id);const now=note(s);
 if(!m){mem.set(id,{last:now,seen:new Set(),recent:[]});return{events:[],cancel:[]}}
 const was=m.last,events=[],cancel=[];m.last=now;
 const undone=!now.done&&was.done;
 s.innings.forEach((i,x)=>{
  const n=now.inn[x],o=was.inn[x]||{nb:0,runs:0,w:0,balls:0,stand:0,bat:{}},fresh=n.nb-o.nb,tail=x===s.innings.length-1;
  if(!fresh&&n.w===o.w+1){const b=i.batters.find(q=>['timed_out','retired_out'].includes(q.out)&&!o.out?.includes(q.name));      // out without a ball
   if(b)events.push({key:`${x}:out:${b.name}`,id:'other',word:'Wicket',name:b.name,note:HOW[b.out],facts:[[String(b.runs),`(${b.balls})`]],total:[i.batting,`${i.runs}/${i.wickets}`]})}
  if(fresh<=0||fresh>LATE)return;
  for(let k=o.nb+1;k<=n.nb;k++)events.push(...delivery(s,x,i,k,k===n.nb));
  const total=[i.batting,`${i.runs}/${i.wickets}`];
  for(const b of i.batters){const mark=[100,50].find(q=>b.runs>=q&&(o.bat[b.name]||0)<q);
   if(mark)events.push({key:`${x}:${mark}:${b.name}`,id:mark===100?'hundred':'fifty',count:mark,word:'',name:b.name,note:`${b.runs} off ${b.balls} balls`,pips:[...Array(Math.min(b.fours,12)).fill('4'),...Array(Math.min(b.sixes,12)).fill('6')],facts:[],total})}
  const st=Math.floor(n.stand/50)*50;
  if(n.w===o.w&&st>=50&&o.stand<st)events.push({key:`${x}:stand:${n.w}:${st}`,id:'partnership',count:st,word:'',name:[i.striker,i.nonStriker].filter(Boolean).join(' & ')||i.batting,note:`${n.stand} run partnership`,facts:[],total});
  const bp=s.bp||6;
  if(n.balls>o.balls&&n.balls%bp===0){const six=Array.from({length:bp},(_,q)=>at(i,n.nb-q));
   if(six.every(e=>e&&!e.b&&!e.wd&&!e.nb&&!e.ot)&&!at(i,n.nb-bp)?.wd&&!at(i,n.nb-bp)?.nb){const w=six.find(e=>e.bw)?.bw||o.bowler||i.bowler||'',b=i.bowlers.find(q=>q.name===w);
    events.push({key:`${x}:maiden:${n.balls}`,id:'maiden',word:'Maiden',name:w,note:b?`${b.wickets}/${b.runs}`:'',pips:Array(bp).fill('•'),facts:[],total})}}
  const L=lastStarts(s,i);
  if(tail&&i.live&&n.balls>=L&&o.balls<L)events.push({key:`${x}:last`,id:'lastover',word:'Last over',name:i.target?`${Math.max(0,i.target-i.runs)} to win`:i.batting,note:i.target?`from ${bp} balls`:`${i.runs}/${i.wickets}`,facts:[],total});
 });
 if(now.brk&&!was.brk&&!now.done){const f=s.innings[0],t=s.innings[1]?.target||f.runs+1;events.push({key:'break',id:'innings',word:'Innings break',count:t,name:`${f.batting} ${f.runs}/${f.wickets}`,note:`Target ${t}`,facts:[]})}
 if(now.so>was.so&&!now.done)events.push({key:`so:${now.so}`,id:'superover',word:'Super over',name:now.so>1?`Super over ${now.so}`:`${s.teamA} v ${s.teamB}`,note:'Scores level',facts:[]});
 if(now.done&&!was.done&&!s.nr){
  if(s.winner)events.push({key:'result',id:s.fin?'champion':'victory',word:'',name:s.winner,note:s.result||'',facts:[],side:s.winner});
  else events.push({key:'result',id:'tie',word:'Match tied',name:'',note:s.result||'Match tied',facts:[]});
 }
 if(now.done&&now.pom&&!was.pom){let b,w;for(const i of s.innings){b??=i.batters.find(q=>q.name===s.pom);w??=i.bowlers.find(q=>q.name===s.pom)}
  events.push({key:'potm',id:'potm',word:'Player of the match',name:s.pom,note:[b&&(b.runs||b.balls)?`${b.runs} (${b.balls})`:'',w?.balls?`${w.wickets}/${w.runs}`:''].filter(Boolean).join(' and '),facts:[]})}
 if(now.toss&&!was.toss)events.push(tossEvent(s));
 if(now.xi&&!was.xi)events.push(...xiEvents(s));
 const fresh=events.filter(e=>!m.seen.has(e.key));for(const e of fresh)m.seen.add(e.key);
 /* a correction: moments of the last deliveries that are no longer true */
 for(const k of m.recent){const [x,n,kind]=k.split(':');
  if(k==='result'||k==='potm'){if(undone)cancel.push(k);continue}
  if(!/^(wkt|hat|duck|six|four|wide|nb|fh)$/.test(kind))continue;
  const i=s.innings[x];if(!i||+n>nbOf(i)){cancel.push(k);continue}
  const ev=at(i,+n),base={hat:'wkt',duck:'wkt',fh:'nb'}[kind]||kind;if(ev&&!kindsOf(ev).includes(base))cancel.push(k)}
 m.recent=[...m.recent.filter(k=>!cancel.includes(k)),...fresh.map(e=>e.key)].slice(-12);
 return{events:fresh,cancel};
}
export const tossEvent=s=>({key:'toss',id:'toss',word:'Toss',name:s.toss.winner,note:`won the toss, chose to ${s.toss.elected}`,facts:[],side:s.toss.winner});
export const xiEvents=s=>[['a',s.teamA],['b',s.teamB]].filter(([k])=>s.xi?.[k]?.names?.length).map(([k,t])=>({key:`xi:${k}`,id:'lineup',word:'Playing XI',name:t,note:'',facts:[],side:t,xi:s.xi[k]}));

/* A pretend match for the test screen lives only here, in this tab's memory. The board shows it under the id "sim". */
let sim=null;
export const setSim=row=>{sim=row;if(!row)forgetLed('sim')};
export const simRow=()=>sim;

/* what the board hands to the show after each redraw (viewer.js puts it here, led-show.js takes it). Moments wait here if the board is drawn twice. */
let feed=null;
export function putFeed(f){feed={...f,events:[...(feed?.id===f.id?feed.events:[]),...(f.events||[])],cancel:[...(feed?.id===f.id?feed.cancel:[]),...(f.cancel||[])]}}
export function takeFeed(){const f=feed;feed=null;return f}
