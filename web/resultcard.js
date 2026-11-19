/* WhatsApp-ready result card. cardData() is pure (unit-tested); drawResultPng() paints it on a canvas (browser only). */
import {project} from './engine.js';
import {buildSnapshot,normalizeRow} from './snapshot.js';
import {cardModel} from './api/_card.js';
<<<<<<< HEAD
import {shareCard,cardArgs,captionOf,matchLink} from './sharecard.js';
=======
import {shareCard,cardArgs,stampText} from './sharecard.js';
import {cloudReady} from './cloud.js';
>>>>>>> 50d9bd538dbe4d6b52e0b11b594e3288ac22d0a5
import {outcome,resultText,playerOfMatch} from './insights.js';
export function cardData(m,db){
 const nm=id=>db.players.find(p=>p.id===id)?.name||db.teams.find(t=>t.id===id)?.name||'—',bp=m.rules?.ballsPerOver||6;
 const tour=db.tournaments.find(t=>t.id===m.tournamentId),o=outcome(m);
 const teams=m.innings.filter((inn,i)=>i===0||inn.events.some(e=>e.type==='ball')).map(inn=>{const p=project(inn,m.rules);
  return {id:inn.batting,name:nm(inn.batting),runs:p.runs,wkts:p.wickets,overs:`${Math.floor(p.balls/bp)}.${p.balls%bp}`,win:!!o&&o.winner===inn.batting,p}});
 let topBat=null,topBowl=null;
 for(const t of teams){for(const [id,z] of Object.entries(t.p.batters))if(!topBat||z.runs>topBat.runs)topBat={name:nm(id),runs:z.runs,balls:z.balls};
  }
 for(const inn of m.innings){const p=project(inn,m.rules);for(const [id,z] of Object.entries(p.bowlers))if(!topBowl||z.wickets>topBowl.wkts||(z.wickets===topBowl.wkts&&z.runs<topBowl.runs))topBowl={name:nm(id),wkts:z.wickets,runs:z.runs}}
 const pom=playerOfMatch(m);
 const result=m.status==='no_result'||m.status==='abandoned'?(m.result||'No result'):(resultText(m,nm)||m.result||'');
 return {tournament:tour?.name||'Friendly',overs:m.overs,teams:teams.map(({p,...t})=>t),result,pom:pom?nm(pom.id):'',topBat:topBat&&topBat.runs>0?topBat:null,topBowl:topBowl&&topBowl.wkts>0?topBowl:null};
}
const fit=(c,t,max)=>{t=String(t);if(c.measureText(t).width<=max)return t;while(t.length>1&&c.measureText(t+'…').width>max)t=t.slice(0,-1);return t+'…'};
export async function drawResultPng(d){
 try{await Promise.all([document.fonts.load('800 80px Manrope'),document.fonts.load('600 30px "DM Sans"')])}catch{}
 const W=1080,H=1350,cv=document.createElement('canvas');cv.width=W;cv.height=H;const c=cv.getContext('2d');
 const g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,'#0b1220');g.addColorStop(1,'#16241a');c.fillStyle=g;c.fillRect(0,0,W,H);
 c.fillStyle='rgba(200,241,105,.10)';c.beginPath();c.arc(W-120,160,380,0,7);c.fill();
 c.textBaseline='alphabetic';c.fillStyle='#c8f169';c.font='800 34px Manrope, system-ui, sans-serif';c.fillText('PHCCL',70,110);
 c.fillStyle='#9fb0c8';c.font='600 30px "DM Sans", system-ui, sans-serif';c.fillText(fit(c,`${d.tournament} · ${d.overs} overs`,W-140),70,160);
 let y=300;
 for(const t of d.teams){
  c.fillStyle=t.win?'rgba(200,241,105,.14)':'rgba(255,255,255,.06)';c.beginPath();c.roundRect(60,y-100,W-120,170,28);c.fill();
  c.fillStyle='#fff';c.font='800 46px Manrope, system-ui, sans-serif';c.fillText(fit(c,t.name,520),90,y-6);
  c.textAlign='right';c.font='800 84px Manrope, system-ui, sans-serif';c.fillText(`${t.runs}/${t.wkts}`,W-90,y+6);
  c.fillStyle='#9fb0c8';c.font='600 28px "DM Sans", system-ui, sans-serif';c.fillText(`${t.overs} ov`,W-90,y+48);c.textAlign='left';
  y+=210;
 }
 c.fillStyle='#c8f169';c.font='800 54px Manrope, system-ui, sans-serif';
 const words=String(d.result||'Match complete').split(' ');let line='',ly=y+40;
 for(const w of words){const test=line?line+' '+w:w;if(c.measureText(test).width>W-140&&line){c.fillText(line,70,ly);ly+=68;line=w}else line=test}
 if(line)c.fillText(line,70,ly);
 ly+=70;c.fillStyle='#fff';c.font='700 34px "DM Sans", system-ui, sans-serif';
 const bits=[d.pom&&`⭐ Player of the match: ${d.pom}`,d.topBat&&`🏏 Top score: ${d.topBat.name} ${d.topBat.runs} (${d.topBat.balls})`,d.topBowl&&`🎯 Best bowling: ${d.topBowl.name} ${d.topBowl.wkts}/${d.topBowl.runs}`].filter(Boolean);
 for(const b of bits){c.fillText(fit(c,b,W-140),70,ly);ly+=56}
 c.fillStyle='#6f819b';c.font='600 28px "DM Sans", system-ui, sans-serif';c.fillText('Scored live on PHCCL',70,H-60);
 return await new Promise((res,rej)=>cv.toBlob(b=>b?res(b):rej(Error('Could not render image')),'image/png'));
}
/* Scorer-side "Share image" / "Result card": built from the SAME public snapshot + card as the viewer, so both sides share an identical card:
   always both teams, LIVE / UPCOMING / RESULT from what really happened, and the time it was made. */
export async function shareResultCard(m,db,notice=()=>{}){
 const snap=normalizeRow({id:m.id,updated_at:new Date().toISOString(),score_snapshot:buildSnapshot(m,db,project)}).snap;
<<<<<<< HEAD
 const model=cardModel({score_snapshot:snap}),url=matchLink(m.id),asOf=new Date(),text=captionOf(model,{url,asOf});
 const r=await shareCard(cardArgs(model,{url,text,asOf}),`PHCCL-${model.sides.map(t=>t.name.replace(/\W+/g,'-')).join('-vs-')}.png`);
 if(r==='saved')notice('Result card saved as an image','ok');
}

/** Caption text for a match on the scorer's device (same words as the image caption). */
export function captionForMatch(m,db){
 const snap=normalizeRow({id:m.id,updated_at:new Date().toISOString(),score_snapshot:buildSnapshot(m,db,project)}).snap;
 return captionOf(cardModel({score_snapshot:snap}),{url:matchLink(m.id),asOf:new Date()});
=======
 const model=cardModel({score_snapshot:snap}),url=cloudReady()&&/^[0-9a-f-]{36}$/i.test(m.id||'')?`${location.origin}/m/${encodeURIComponent(m.id)}`:'';
 const text=`🏏 ${model.title}\n${model.sides.filter(t=>t.score!=='—').map(t=>`${t.name} ${t.score} ${t.overs}`).join('\n')}\n${model.line}\n⏱ As of ${stampText()}${url?`\n${url}`:''}`;
 const r=await shareCard(cardArgs(model,{url,text,asOf:new Date()}),`PHCCL-${model.sides.map(t=>t.name.replace(/\W+/g,'-')).join('-vs-')}.png`);
 if(r==='saved')notice('Result card saved as an image','ok');
>>>>>>> 50d9bd538dbe4d6b52e0b11b594e3288ac22d0a5
}
