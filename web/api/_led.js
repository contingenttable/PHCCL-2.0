/* The LED scoreboard as a picture. ledModel() says what is on the board, ledPicture() says where, as a plain list of boxes and lines of text.
   Two painters use that one list: ledcard.js (canvas, the photo the Share button sends) and ledTree() below (the link preview from /api/og),
   so both are always the same board. Pure functions, no DOM and no network. */
import {isDone,isLive,started,ballFace,normalizeRow} from '../snapshot.js';
import {hue,initials} from '../util.js';
import {whenIST} from './_card.js';
export const LED_W=1200,LED_H=630;
const C={bg:'#0a101e',panel:'#141d2f',line:'#39404a',gold:'#d8bd8f',text:'#fbf7ee',mut:'#aab4c6',dim:'#c9d2e0',red:'#dc2626',ink:'#120e05'};
const BALL={w:'#b91c33',four:'#2a6f9e',six:'#c9a04f',x:'#8a6d1f',dot:'#1d2840',r:'#26344f'};

/* What needs saying about the match now. The board on screen (viewer.js) and this picture both use it. */
export function ledStatus(s){
 const bp=s.bp||6,cur=s.innings.find(i=>i.live)||s.innings.at(-1)||null,done=isDone(s),live=isLive(s),ovs=cur?.ovs||s.overs;
 const chasing=!done&&cur&&cur.target?cur:null,need=chasing?chasing.target-chasing.runs:0,left=chasing?Math.max(0,ovs*bp-chasing.balls):0;
 const toss=s.toss?.winner?`${s.toss.winner} won the toss${s.toss.elected?` · chose to ${s.toss.elected}`:''}`:'';
 const text=done?(s.result||(s.winner?`${s.winner} won`:s.tie?'Match tied':'Match completed'))
  :chasing?(need<=0?`${chasing.batting} won the chase`:`${chasing.batting} need ${need} from ${left} ball${left===1?'':'s'}`)
  :live&&cur?`${cur.batting} batting`:toss||'Match about to start';
 return{cur,done,live,chasing,need,left,ovs,toss,text,clutch:!!chasing&&live&&need>0&&left>0&&left<=2*bp,rrr:chasing&&left>0&&need>0?(need*bp/left).toFixed(2):''};
}
const f2=v=>v!=null&&v!==''?Number(v).toFixed(2):'';
/* raw = a public score snapshot. asOf: when the score was read, already written out ("3:30 pm · 19 Nov"). */
export function ledModel(raw,{asOf='',when=''}={}){
 const s=normalizeRow({score_snapshot:raw}).snap,postponed=raw?.status==='postponed'&&!started(s),st=ledStatus(s),{cur,done,live}=st,bp=s.bp||6;
 const side=t=>{const i=s.innings.find(x=>x.batting===t),has=!!i&&(i.balls>0||(i.live&&live)),ov=i?.ovs||s.overs;
  return{name:t||'Team',logo:s.teamA===t?s.teamALogo:s.teamBLogo,on:live&&cur?.batting===t,win:!!s.winner&&s.winner===t,runs:has?String(i.runs):'',wkts:has?String(i.wickets):'',overs:has?`${i.overs}${ov?` / ${ov}`:''} ov`:'Yet to bat',pct:has?Math.min(1,i.balls/(ov*bp||1)):0}};
 const first=live&&cur?.batting===s.teamB?s.teamB:s.teamA,sides=[first,first===s.teamA?s.teamB:s.teamA].map(side);
 const m={state:done?'done':live?'live':'soon',top:[s.tournament||'Friendly',s.venue].filter(Boolean).join(' · '),sides,status:postponed?'Match postponed':live||done?st.text:'Match not started yet',clutch:st.clutch,asOf:live?asOf:'',stats:[],rows:[],balls:[]};
 if(live&&cur){
  const bt=n=>cur.batters.find(b=>b.name===n),bw=cur.bowlers.find(b=>b.name===cur.bowler);
  m.stats=(st.chasing?[['Target',st.chasing.target],['CRR',f2(cur.runRate)],['RRR',st.rrr]]:[['CRR',f2(cur.runRate)],['Overs',cur.overs]]).filter(x=>x[1]!=='').map(([k,v])=>[k,String(v)]);
  m.rows=[[cur.striker,1],[cur.nonStriker,0]].filter(x=>x[0]).map(([n,on])=>{const b=bt(n);return{label:n+(on?' *':''),value:b?String(b.runs):'–',sub:b?`(${b.balls})`:''}});
  if(cur.bowler)m.rows.push({label:cur.bowler,value:bw?`${bw.wickets}/${bw.runs}`:'–',sub:bw?`(${Math.floor(bw.balls/bp)}.${bw.balls%bp})`:'',dim:true});
  m.balls=(cur.thisOver.length?cur.thisOver:cur.recent.slice(-6)).slice(-10).map(ballFace);
 }else if(done&&started(s)){
  const bat=s.innings.flatMap(i=>i.batters).sort((a,b)=>b.runs-a.runs||a.balls-b.balls)[0],bowl=s.innings.flatMap(i=>i.bowlers).sort((a,b)=>b.wickets-a.wickets||a.runs-b.runs)[0];
  if(bat?.runs)m.rows.push({tag:'Top batter',label:bat.name,value:String(bat.runs),sub:`(${bat.balls})`});
  if(bowl?.wickets)m.rows.push({tag:'Top bowler',label:bowl.name,value:`${bowl.wickets}/${bowl.runs}`,sub:''});
  if(s.pom)m.rows.push({tag:'Player of the match',label:s.pom,value:'',sub:''});
 }else if(!done){
  if(when&&!postponed)m.rows.push({tag:'When',label:when,value:'',sub:''});
  if(s.overs)m.rows.push({tag:'Overs',label:String(s.overs),value:'',sub:''});
  if(st.toss)m.rows.push({tag:'Toss',label:st.toss,value:'',sub:''});
 }
 return m;
}

/* A text size that fits its box without measuring: k is the width of an average letter, on the safe side. */
const fit=(text,w,size,k=.6,min=13)=>Math.max(min,Math.min(size,Math.floor(w/(Math.max(1,String(text).length)*k))));
const short=(t,n)=>t.length>n?t.slice(0,n-1).trimEnd()+'…':t;
/* {box:[x,y,w,h],fill,round} · {box,parts:[[text,color,size?]],size,align,gap} · {box,img} · {box,qr:true} */
export function ledPicture(m,{qr=false}={}){
 const o=[],P=24,W=LED_W-2*P,box=(x,y,w,h,fill,round=0)=>o.push({box:[x,y,w,h],fill,round});
 const txt=(x,y,w,h,text,size,color,align='center',k=.6)=>{const min=13,s=fit(text,w,size,k,min);o.push({box:[x,y,w,h],parts:[[short(String(text),Math.floor(w/(s*k*.92))),color]],size:s,align})};
 box(0,0,LED_W,LED_H,C.bg);
 txt(P,8,150,42,'PHCCL',24,C.gold,'left');
 txt(126,8,LED_W-506,42,m.top.toUpperCase(),21,C.mut,'left',.72);
 if(m.state==='live'){box(LED_W-P-76,14,76,30,C.red,6);txt(LED_W-P-76,14,76,30,'LIVE',18,'#ffffff')}
 if(m.asOf)txt(LED_W-P-76-260,8,248,42,m.asOf,18,C.mut,'right');
 box(P,54,W,2,C.line);
 const rows=m.rows.slice(0,3),foot=rows.length?rows.length*36+20:qr?128:0,mid=m.stats.length||m.balls.length?84:0;
 const bottom=LED_H-P,footY=bottom-(qr?Math.max(foot,128):foot),midY=footY-(foot?12:0)-mid+(mid?0:0),barY=(mid?midY-12:foot||qr?footY-12:bottom)-58,teamY=64,teamH=barY-teamY;
 const cw=(W-68)/2,big=m.state==='soon';
 m.sides.forEach((t,k)=>{const x=P+k*(cw+68),lit=t.on||t.win;
  box(x,teamY,cw,teamH,C.panel);if(lit)box(x,teamY,cw,4,C.gold);
  const av=big?Math.min(150,teamH-96):Math.min(76,Math.max(52,teamH*.26)),nameH=big?54:40,scoreH=big?0:Math.min(128,teamH-av-nameH-50),used=av+nameH+(big?14:scoreH+40),y=teamY+Math.max(8,(teamH-used)/2);
  const ax=x+(cw-av)/2;
  if(t.logo)o.push({box:[ax,y,av,av],img:t.logo});
  else{box(ax,y,av,av,`hsl(${hue(t.name)}, 32%, 36%)`,av/2);txt(ax,y,av,av,initials(t.name),av*.38,'#ffffff')}
  txt(x+16,y+av+(big?14:2),cw-32,nameH,t.name.toUpperCase(),big?40:33,C.text,'center',.74);
  if(big)return;
  const sy=y+av+nameH;
  if(t.runs!=='')o.push({box:[x,sy,cw,scoreH],parts:[[t.runs,lit?C.text:C.dim],['/','#6b7484'],[t.wkts,lit?C.text:C.dim]],size:Math.floor(scoreH*.98),align:'center',gap:6});
  else txt(x,sy,cw,scoreH,'–',scoreH*.7,'#6b7484');
  txt(x,sy+scoreH+2,cw,26,t.overs,20,C.text);
  if(t.on){box(x+cw*.16,sy+scoreH+31,cw*.68,5,'#2b3548',2);if(t.pct>0)box(x+cw*.16,sy+scoreH+31,cw*.68*t.pct,5,C.gold,2)}
 });
 txt(P+cw,teamY,68,teamH,'VS',19,C.gold);
 box(P,barY,W,58,m.clutch?'#c4243f':C.gold,4);
 txt(P+20,barY,W-40,58,m.status.toUpperCase(),32,m.clutch?'#ffffff':C.ink,'center',.7);
 if(mid){
  m.stats.forEach(([k,v],i)=>{const x=P+i*162;box(x,midY,150,mid,C.panel,4);txt(x,midY+7,150,22,k,16,C.mut);txt(x+6,midY+29,138,48,v,34,C.text)});
  const n=m.balls.length,s=52,g=9,x0=LED_W-P-n*s-(n-1)*g;
  if(n)txt(x0-116,midY+16,104,s,'This over',18,C.mut,'right');
  m.balls.forEach((b,i)=>{const x=x0+i*(s+g);box(x,midY+16,s,s,BALL[b.c]||BALL.r,8);txt(x,midY+16,s,s,b.t,24,b.c==='six'?C.ink:'#ffffff')});
 }
 const pw=qr?W-148:W;
 if(rows.length){const h=qr?Math.max(foot,128):foot,rh=(h-20)/rows.length;box(P,footY,pw,h,C.panel,4);
  rows.forEach((r,i)=>{const y=footY+10+i*rh,lx=P+18+(r.tag?230:0);if(i)box(P+18,y,pw-36,1,'#2b3548');
   if(r.tag)txt(P+18,y,220,rh,r.tag,20,C.mut,'left');
   txt(lx,y,pw-(lx-P)-(r.value?190:18),rh,r.label,25,r.dim?C.mut:C.text,'left');
   if(r.value)o.push({box:[P+pw-198,y,180,rh],parts:[[r.value,C.text],...(r.sub?[[r.sub,C.mut,18]]:[])],size:26,align:'right',gap:8})})}
 if(qr)o.push({box:[LED_W-P-128,bottom-128,128,128],qr:true});
 return o;
}

const JUST={left:'flex-start',center:'center',right:'flex-end'};
/* The same list for the server's picture maker, which reads only PNG and JPEG logos */
export function ledTree(m){
 return{type:'div',props:{style:{display:'flex',position:'relative',width:LED_W,height:LED_H,fontFamily:'Manrope',fontWeight:800},children:ledPicture(m).map(p=>{
  const [x,y,w,h]=p.box,st={display:'flex',position:'absolute',left:x,top:y,width:w,height:h};
  if(p.img)return /^data:image\/(?:png|jpe?g);/i.test(p.img)?{type:'img',props:{src:p.img,width:w,height:h,style:{...st,borderRadius:w/2,objectFit:'cover'}}}:{type:'div',props:{style:{...st,borderRadius:w/2,background:C.line}}};
  if(p.fill)return{type:'div',props:{style:{...st,background:p.fill,borderRadius:p.round}}};
  return{type:'div',props:{style:{...st,alignItems:'center',justifyContent:JUST[p.align],fontSize:p.size,whiteSpace:'nowrap',gap:p.gap||0,lineHeight:1},children:p.parts.map(([t,color,size])=>({type:'div',props:{style:{display:'flex',color,...(size?{fontSize:size}:{})},children:t}}))}};
 })}};
}
/* From a database row, with the time in Indian time: the server's own clock is in UTC. */
export const ledOfRow=row=>ledModel(row?.score_snapshot,{asOf:whenIST(row?.updated_at).split(' · ')[1]||'',when:whenIST(row?.score_snapshot?.scheduledAt)});
