/* Rivalry "VS" card: two crests, head-to-head record, last-5 form, today's match line and standout players — one premium PNG for WhatsApp.
   vsModel() is pure (unit-tested); vsBlob() paints it on a canvas (browser only). */
import {rivalryOf} from './viewstats.js';
import {cardModel} from './api/_card.js';
import {FONT,GOLD,clip,fitFont,rr,spaced,goldGrad,loadImg,stampText,stage,header,crest,vsBadge,glassPanel,footer,wrap,shareBlob} from './sharecard.js';

/** rows = normalized public rows ({id,snap}); snap = the match this card is about. */
export function vsModel(rows,snap,{id='',url='',now=new Date()}={}){
 const m=cardModel({score_snapshot:snap}),a=snap.teamA,b=snap.teamB;
 /* the match being shared is left out of "previous meetings" so a finished match is not counted inside its own card */
 const others=(rows||[]).filter(r=>r?.snap&&(!id||r.id!==id));
 const r=rivalryOf(others,a,b);
 const started=m.sides.some(s=>s.score!=='—');
 return{
  state:m.state,meta:m.meta,line:m.line,url,asOf:now,
  a:{name:a,logo:m.sides[0].logo,wins:r.aWins,form:r.formA,score:m.sides[0].score==='—'?'':m.sides[0].score,overs:m.sides[0].overs,win:m.sides[0].win},
  b:{name:b,logo:m.sides[1].logo,wins:r.bWins,form:r.formB,score:m.sides[1].score==='—'?'':m.sides[1].score,overs:m.sides[1].overs,win:m.sides[1].win},
  played:r.played,ties:r.ties,topBat:r.topBat,topBowl:r.topBowl,started,
  tagline:r.played?`${r.played} previous meeting${r.played>1?'s':''}`:'First ever meeting'
 };
}

const FORM={W:['#34d399','#0f9d58'],L:['#fb7185','#be123c'],T:['#fbbf24','#b45309']};
function formRow(x,form,cx,y){
 const n=5,s=48,g=10,w=n*s+(n-1)*g;let X=cx-w/2;
 for(let i=0;i<n;i++){
  const f=form[i];
  if(f){const c=FORM[f]||FORM.T,gr=x.createLinearGradient(X,y,X,y+s);gr.addColorStop(0,c[0]);gr.addColorStop(1,c[1]);x.fillStyle=gr;rr(x,X,y,s,s,16);x.fill();
   x.fillStyle='#fff';x.font=`900 24px ${FONT}`;x.textAlign='center';x.fillText(f,X+s/2,y+33)}
  else{x.strokeStyle='rgba(255,255,255,.18)';x.lineWidth=2;x.setLineDash([6,6]);rr(x,X,y,s,s,16);x.stroke();x.setLineDash([])}
  X+=s+g;
 }
 x.textAlign='left';
}

export async function vsBlob(v){
 try{await document.fonts?.ready}catch{}
 const W=1080,H=1350,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
 const [ia,ib]=await Promise.all([loadImg(v.a.logo),loadImg(v.b.logo)]);
 stage(x,W,H);
 /* diagonal split tint: team A (green) left, team B (rose) right */
 x.save();x.beginPath();x.moveTo(0,300);x.lineTo(W/2+90,300);x.lineTo(W/2-90,900);x.lineTo(0,900);x.closePath();
 let g=x.createLinearGradient(0,0,W/2,0);g.addColorStop(0,'rgba(34,197,94,.20)');g.addColorStop(1,'rgba(34,197,94,0)');x.fillStyle=g;x.fill();x.restore();
 x.save();x.beginPath();x.moveTo(W,300);x.lineTo(W/2+90,300);x.lineTo(W/2-90,900);x.lineTo(W,900);x.closePath();
 g=x.createLinearGradient(W,0,W/2,0);g.addColorStop(0,'rgba(244,63,94,.22)');g.addColorStop(1,'rgba(244,63,94,0)');x.fillStyle=g;x.fill();x.restore();
 header(x,W,v.state);
 x.textAlign='center';x.fillStyle=goldGrad(x,300,200,780,200);x.font=`900 30px ${FONT}`;spaced(x,10);x.fillText('R I V A L R Y',W/2,222);spaced(x,0);
 x.fillStyle='rgba(255,255,255,.6)';x.font=`600 25px ${FONT}`;x.fillText(clip(x,v.meta,W-200),W/2,262);

 /* crests + names */
<<<<<<< HEAD
 const cy=384,lx=250,rx=W-250,R=100;
 crest(x,ia,v.a.name,lx,cy,R,'#22c55e');crest(x,ib,v.b.name,rx,cy,R,'#f43f5e');
 vsBadge(x,W/2,cy,60);
 x.textAlign='center';x.fillStyle='#fff';
 for(const [t,cx] of [[v.a,lx],[v.b,rx]]){const s=fitFont(x,t.name,400,44,'900',26);x.font=`900 ${s}px ${FONT}`;x.fillText(clip(x,t.name,400),cx,cy+R+54)}

 /* head-to-head */
 const hp=560,hh=300;
=======
 const cy=388,lx=250,rx=W-250,R=100;
 crest(x,ia,v.a.name,lx,cy,R,'#22c55e');crest(x,ib,v.b.name,rx,cy,R,'#f43f5e');
 vsBadge(x,W/2,cy,60);
 x.textAlign='center';x.fillStyle='#fff';
 for(const [t,cx] of [[v.a,lx],[v.b,rx]]){const s=fitFont(x,t.name,400,44,'900',26);x.font=`900 ${s}px ${FONT}`;x.fillText(clip(x,t.name,400),cx,cy+R+62)}

 /* head-to-head */
 const hp=578,hh=306;
>>>>>>> 50d9bd538dbe4d6b52e0b11b594e3288ac22d0a5
 glassPanel(x,80,hp,W-160,hh,40);
 x.textAlign='center';x.fillStyle=GOLD[1];x.font=`900 20px ${FONT}`;spaced(x,5);x.fillText('HEAD TO HEAD',W/2,hp+42);spaced(x,0);
 x.fillStyle=goldGrad(x,0,hp+60,0,hp+160);x.font=`900 116px ${FONT}`;
 x.fillText(String(v.a.wins),lx,hp+158);x.fillText(String(v.b.wins),rx,hp+158);
 x.fillStyle='rgba(255,255,255,.8)';x.font=`700 26px ${FONT}`;x.fillText(v.ties?`${v.ties} tied`:'wins',W/2,hp+112);
 x.fillStyle='rgba(255,255,255,.5)';x.font=`600 22px ${FONT}`;x.fillText(v.tagline,W/2,hp+148);
<<<<<<< HEAD
 const bx=130,bw=W-260,by=hp+184,tot=v.a.wins+v.b.wins+v.ties;
=======
 const bx=130,bw=W-260,by=hp+188,tot=v.a.wins+v.b.wins+v.ties;
>>>>>>> 50d9bd538dbe4d6b52e0b11b594e3288ac22d0a5
 x.fillStyle='rgba(255,255,255,.1)';rr(x,bx,by,bw,20,10);x.fill();
 if(tot){
  const wa=bw*v.a.wins/tot,wt=bw*v.ties/tot,wb=bw*v.b.wins/tot;
  x.save();rr(x,bx,by,bw,20,10);x.clip();
  x.fillStyle='#22c55e';x.fillRect(bx,by,wa,20);x.fillStyle='#fbbf24';x.fillRect(bx+wa,by,wt,20);x.fillStyle='#f43f5e';x.fillRect(bx+wa+wt,by,wb,20);x.restore();
 }
 x.textAlign='center';x.fillStyle='rgba(255,255,255,.5)';x.font=`800 18px ${FONT}`;spaced(x,4);x.fillText('LAST 5',W/2,by+66);spaced(x,0);
 formRow(x,v.a.form,lx,by+36);formRow(x,v.b.form,rx,by+36);

 /* today's match */
<<<<<<< HEAD
 const ty=hp+hh+18,th=168;
=======
 const ty=hp+hh+22,th=172;
>>>>>>> 50d9bd538dbe4d6b52e0b11b594e3288ac22d0a5
 glassPanel(x,80,ty,W-160,th,36);
 x.textAlign='center';x.fillStyle=GOLD[1];x.font=`900 20px ${FONT}`;spaced(x,5);x.fillText(v.state==='RESULT'?'MATCH RESULT':v.state==='LIVE'?'TODAY · LIVE':'TODAY · UP NEXT',W/2,ty+40);spaced(x,0);
 if(v.started){
  x.font=`900 58px ${FONT}`;x.fillStyle=goldGrad(x,0,ty+50,0,ty+104);
  x.fillText(v.a.score||'–',lx,ty+98);x.fillText(v.b.score||'–',rx,ty+98);
  x.fillStyle='rgba(255,255,255,.55)';x.font=`700 22px ${FONT}`;
  x.fillText(v.a.score&&v.a.overs?`${v.a.overs} ov`.replace(/[()]/g,''):'',lx,ty+126);x.fillText(v.b.score?`${v.b.overs} ov`.replace(/[()]/g,''):'Yet to bat',rx,ty+126);
  x.fillStyle='rgba(255,255,255,.4)';x.font=`800 30px ${FONT}`;x.fillText('vs',W/2,ty+92);
 }
 x.fillStyle='#fff';const sz=fitFont(x,v.line,W-240,v.started?30:38,'800',22);x.font=`800 ${sz}px ${FONT}`;
 x.fillText(clip(x,v.line,W-240),W/2,ty+(v.started?th-16:112));

 /* stars of the rivalry */
<<<<<<< HEAD
 const sy=ty+th+18,sh=90;
=======
 const sy=ty+th+20,sh=92;
>>>>>>> 50d9bd538dbe4d6b52e0b11b594e3288ac22d0a5
 if(v.topBat||v.topBowl){
  const half=(W-160-24)/2;x.textAlign='left';
  [[v.topBat&&{k:'TOP RUN-SCORER',n:v.topBat.name,d:`${v.topBat.runs} runs`},80],[v.topBowl&&{k:'TOP WICKET-TAKER',n:v.topBowl.name,d:`${v.topBowl.wkts} wickets`},80+half+24]].forEach(([it,X])=>{
   if(!it)return;glassPanel(x,X,sy,half,sh,26);
   x.fillStyle='rgba(255,196,64,.9)';x.font=`900 16px ${FONT}`;spaced(x,3);x.fillText(it.k,X+26,sy+28);spaced(x,0);
   x.fillStyle='#fff';x.font=`800 28px ${FONT}`;const nm=clip(x,it.n,half-190);x.fillText(nm,X+26,sy+66);
   x.textAlign='right';x.fillStyle=GOLD[0];x.font=`800 24px ${FONT}`;x.fillText(it.d,X+half-24,sy+66);x.textAlign='left'});
 }
 x.textAlign='left';
 footer(x,W,H,{stamp:stampText(v.asOf),url:v.url,label:'Status as of'});
 return new Promise(r=>c.toBlob(b=>r(b),'image/png'));
}
export async function shareVs(v,filename='rivalry.png'){
<<<<<<< HEAD
 const text=[`⚔️ ${v.a.name} vs ${v.b.name}`,`${v.a.wins}–${v.b.wins}${v.ties?` (${v.ties} tied)`:''} · ${v.tagline}`,v.line,`⏱ As of ${stampText(v.asOf)}`,v.url&&`🔗 Open live match: ${v.url}`].filter(Boolean).join('\n');
 return shareBlob(await vsBlob(v),{title:`${v.a.name} vs ${v.b.name}`,text,filename});
=======
 return shareBlob(await vsBlob(v),{title:`${v.a.name} vs ${v.b.name}`,text:`⚔️ ${v.a.name} vs ${v.b.name} — ${v.tagline}\n${v.line}\n${v.url||''}`.trim(),filename});
>>>>>>> 50d9bd538dbe4d6b52e0b11b594e3288ac22d0a5
}
