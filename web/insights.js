/* local analytics: pure functions over the db + engine projections (no DOM). */
import {project,career,chaseResult,ballsFor,soWinner} from './engine.js';
const totalRuns=e=>(e.bat||0)+(e.wide||0)+(e.noBall||0)+(e.bye||0)+(e.legBye||0);
const isLegal=e=>!e.wide&&!e.noBall;
const f1=(n,d=1)=>Number.isFinite(n)?n.toFixed(d):'—';
export const balls=inn=>inn.events.filter(e=>e.type==='ball');

export function overSeries(inn,rules={}){
 const bp=rules.ballsPerOver||6,out=[];let legal=0;
 for(const e of balls(inn)){const i=Math.floor(legal/bp);const o=out[i]??={over:i+1,runs:0,wickets:0,balls:0};o.runs+=totalRuns(e);if(e.wicket)o.wickets++;if(isLegal(e)){legal++;o.balls++}}
 let c=0;return out.map(o=>({...o,total:(c+=o.runs)}));
}
export function commentary(inn,rules={}){
 const bp=rules.ballsPerOver||6,out=[];let legal=0;
 for(const e of balls(inn)){const ov=Math.floor(legal/bp);out.push({e,over:ov+1,label:`${ov}.${legal%bp+1}`,legal:isLegal(e),total:totalRuns(e)});if(isLegal(e))legal++}
 return out;
}
export function partnerships(inn){
 const out=[];let cur=null;
 for(const e of balls(inn)){if(!e.strikerId||!e.nonStrikerId)continue;const key=[e.strikerId,e.nonStrikerId].sort().join('|');
  if(!cur||cur.key!==key){cur={key,a:e.strikerId,b:e.nonStrikerId,runs:0,balls:0,ended:false};out.push(cur)}
  cur.runs+=totalRuns(e);if(isLegal(e))cur.balls++;if(e.wicket)cur.ended=true}
 return out;
}
export function bowlerDots(inn){const d={};for(const e of balls(inn)){if(!isLegal(e)||!e.bowlerId||(e.bat||0)!==0)continue;d[e.bowlerId]=(d[e.bowlerId]||0)+1}return d}
export function runBreakdown(inn){
 const r={dots:0,ones:0,twos:0,threes:0,fours:0,fives:0,sixes:0,extras:0};
 for(const e of balls(inn)){if(isLegal(e)&&!(e.bat>0))r.dots++;const ot=Math.min(+e.overthrow||0,+e.bat||0),b=e.overthrow?(e.bat||0)-ot:(e.bat||0);if(b===1)r.ones++;else if(b===2)r.twos++;else if(b===3)r.threes++;else if(b===4)r.fours++;else if(b===5)r.fives++;else if(b===6)r.sixes++;r.extras+=(e.wide||0)+(e.noBall||0)+(e.bye||0)+(e.legBye||0)+ot}
 return r;
}
export function lastOver(inn,rules){const c=commentary(inn,rules);if(!c.length)return[];const last=c.at(-1).over;return c.filter(x=>x.over===last)}

export function outcome(m){
 if(m.status!=='completed'||m.innings.length<2)return null;
 const [a,b]=m.innings,x=project(a,m.rules),y=project(b,m.rules);
 const res=chaseResult(m,x,y),rev=b.revised?' (revised target)':'';
 if(res==='chase'){const w=Math.max(0,(m.rules.maxWickets??10)-y.wickets);return {winner:b.batting,loser:a.batting,tie:false,by:'wickets',margin:w,text:`won by ${w} wicket${w===1?'':'s'}${rev}`,x,y,revised:!!b.revised}}
 if(res==='defend'){const r=(b.revised?b.target-1:x.runs)-y.runs;return {winner:a.batting,loser:b.batting,tie:false,by:'runs',margin:r,text:`won by ${r} run${r===1?'':'s'}${rev}`,x,y,revised:!!b.revised}}
 const sw=soWinner(m);
 if(sw)return {winner:sw,loser:sw===a.batting?b.batting:a.batting,tie:false,by:'super_over',margin:0,text:'won the Super Over (match tied)',x,y,superOver:true};
 return {winner:null,loser:null,tie:true,text:'Match tied',x,y};
}
export const resultText=(m,name)=>{const o=outcome(m);return !o?'':o.tie?'Match tied':`${name(o.winner)} ${o.text}`};
export function chase(m,inn){
 if(!inn.target)return null;const p=project(inn,m.rules),bp=m.rules.ballsPerOver||6,left=Math.max(0,ballsFor(m,inn)-p.balls),need=Math.max(0,inn.target-p.runs);
 return {target:inn.target,need,left,rrr:left?need*bp/left:0,pct:Math.min(100,100*p.runs/inn.target)};
}
export const projected=(m,p)=>p.balls?Math.round(p.runRate*m.overs):0;

/* MVP: simple transparent points model */
export function matchPoints(m){
 const pts={};const add=(id,k,v)=>{if(id)(pts[id]??={id,bat:0,bowl:0,field:0,total:0})[k]+=v};
 for(const inn of m.innings){const p=project(inn,m.rules),dots=bowlerDots(inn);
  for(const[id,z]of Object.entries(p.batters)){let v=z.runs+z.fours+2*z.sixes;if(z.runs>=100)v+=40;else if(z.runs>=50)v+=20;else if(z.runs>=30)v+=10;if(z.out&&z.runs===0&&z.balls>0)v-=5;add(id,'bat',v)}
  for(const[id,z]of Object.entries(p.bowlers)){let v=z.wickets*25+(dots[id]||0);if(z.wickets>=5)v+=40;else if(z.wickets>=3)v+=15;add(id,'bowl',v)}
  for(const[id,z]of Object.entries(p.fielders))add(id,'field',z.catches*10+z.stumpings*12+z.runOuts*12+z.assists*6)}
 return Object.values(pts).map(z=>({...z,total:z.bat+z.bowl+z.field})).sort((a,b)=>b.total-a.total);
}
export const playerOfMatch=m=>m.status==='completed'?matchPoints(m)[0]||null:null;

export function playerLog(db,id){
 const bat=[],bowl=[];
 for(const m of db.matches)m.innings.forEach(inn=>{const p=project(inn,m.rules),dots=bowlerDots(inn);
  const b=p.batters[id];if(b)bat.push({matchId:m.id,at:m.createdAt,on:m.scheduledAt||m.createdAt,vs:inn.bowling,team:inn.batting,runs:b.runs,balls:b.balls,fours:b.fours,sixes:b.sixes,out:!!b.out,kind:b.out?.kind||null});
  const w=p.bowlers[id];if(w)bowl.push({matchId:m.id,at:m.createdAt,on:m.scheduledAt||m.createdAt,vs:inn.batting,team:inn.bowling,balls:w.balls,runs:w.runs,wickets:w.wickets,dots:dots[id]||0})});
 const by=(a,b)=>a.at<b.at?-1:a.at>b.at?1:0;return {bat:bat.sort(by),bowl:bowl.sort(by)};
}
export const blankRow=id=>({id,runs:0,balls:0,fours:0,sixes:0,outs:0,wickets:0,bowlingRuns:0,bowlingBalls:0,catches:0,stumpings:0,runOuts:0,assists:0,matches:0,average:null,strikeRate:0,economy:0});
export function careerFor(db,tid=''){
 const scoped=tid?{...db,matches:db.matches.filter(m=>m.tournamentId===tid)}:db;const mv={};
 for(const m of scoped.matches)for(const z of matchPoints(m))mv[z.id]=(mv[z.id]||0)+z.total;
 return career(scoped).map(r=>({...r,mvp:mv[r.id]||0}));
}
export function playerProfile(db,id){
 const rec=db.players.find(x=>x.id===id)||{},base=career(db).find(r=>r.id===id)||blankRow(id),log=playerLog(db,id);
 let mvp=0,pom=0;for(const m of db.matches){const pts=matchPoints(m);mvp+=pts.find(z=>z.id===id)?.total||0;if(playerOfMatch(m)?.id===id)pom++}
 const inns=log.bat.length,notOuts=log.bat.filter(x=>!x.out).length;
 const hs=log.bat.reduce((a,x)=>(!a||x.runs>a.runs||(x.runs===a.runs&&!x.out&&a.out))?x:a,null);
 const bb=log.bowl.reduce((a,x)=>(!a||x.wickets>a.wickets||(x.wickets===a.wickets&&x.runs<a.runs))?x:a,null);
 const dots=log.bowl.reduce((s,x)=>s+x.dots,0);
 const fifties=log.bat.filter(x=>x.runs>=50&&x.runs<100).length,hundreds=log.bat.filter(x=>x.runs>=100).length,thirties=log.bat.filter(x=>x.runs>=30&&x.runs<50).length;
 const ducks=log.bat.filter(x=>x.out&&x.runs===0).length;
 const threeW=log.bowl.filter(x=>x.wickets>=3).length;
 const role=rec.role||(
  base.balls+base.bowlingBalls===0?'Player':(base.bowlingBalls>0&&base.balls>0&&base.wickets>0&&base.runs>=20)?'All-rounder':base.bowlingBalls>base.balls?'Bowler':'Batter');
 const teams=db.teams.filter(t=>t.roster.includes(id));
 const nick=(rec.nickName||'').trim(), scoring=rec.name||'Player';
 return {...base,name:scoring,role,teams,log,inns,notOuts,hs,bb,mvp,pom,fifties,hundreds,thirties,ducks,threeW,
  legalName:rec.legalName||'',
  nickName:nick&&nick.toLowerCase()!==scoring.toLowerCase()?nick:'',
  hand:rec.hand||'',
  bowling:rec.bowling||'',
  designation:rec.designation||'',
  photo:rec.photo||'',
  boundaryPct:base.balls?100*(base.fours+base.sixes)/base.balls:0,dotPct:base.bowlingBalls?100*dots/base.bowlingBalls:0,
  bowlAvg:base.wickets?base.bowlingRuns/base.wickets:null,bowlSR:base.wickets?base.bowlingBalls/base.wickets:null,
  form:log.bat.slice(-6).map(x=>({runs:x.runs,out:x.out,balls:x.balls}))};
}
export function leaderboards(db,tid=''){
 const c=careerFor(db,tid);
 const B=(key,title,unit,rows)=>({key,title,unit,rows:rows.slice(0,10)});
 return [
  B('runs','Most runs','Runs',c.filter(r=>r.runs>0).sort((a,b)=>b.runs-a.runs||b.strikeRate-a.strikeRate).map(r=>({id:r.id,value:r.runs,sub:`${r.matches} M · SR ${f1(r.strikeRate)}`}))),
  B('wickets','Most wickets','Wkts',c.filter(r=>r.wickets>0).sort((a,b)=>b.wickets-a.wickets||a.economy-b.economy).map(r=>({id:r.id,value:r.wickets,sub:`${r.matches} M · Eco ${f1(r.economy,2)}`}))),
  B('sixes','Most sixes','6s',c.filter(r=>r.sixes>0).sort((a,b)=>b.sixes-a.sixes).map(r=>({id:r.id,value:r.sixes,sub:`${r.runs} runs`}))),
  B('fours','Most fours','4s',c.filter(r=>r.fours>0).sort((a,b)=>b.fours-a.fours).map(r=>({id:r.id,value:r.fours,sub:`${r.runs} runs`}))),
  B('sr','Best strike rate','SR',c.filter(r=>r.balls>=12).sort((a,b)=>b.strikeRate-a.strikeRate).map(r=>({id:r.id,value:f1(r.strikeRate),sub:`${r.runs} off ${r.balls}`}))),
  B('avg','Best batting average','Avg',c.filter(r=>r.outs>=1&&r.runs>0).sort((a,b)=>b.average-a.average).map(r=>({id:r.id,value:f1(r.average),sub:`${r.runs} runs · ${r.outs} outs`}))),
  B('eco','Best economy','Eco',c.filter(r=>r.bowlingBalls>=12).sort((a,b)=>a.economy-b.economy).map(r=>({id:r.id,value:f1(r.economy,2),sub:`${Math.floor(r.bowlingBalls/6)}.${r.bowlingBalls%6} ov · ${r.wickets} w`}))),
  B('field','Most dismissals (field)','Dis',c.filter(r=>r.catches+r.stumpings+r.runOuts>0).sort((a,b)=>(b.catches+b.stumpings+b.runOuts)-(a.catches+a.stumpings+a.runOuts)).map(r=>({id:r.id,value:r.catches+r.stumpings+r.runOuts,sub:`${r.catches}c ${r.stumpings}st ${r.runOuts}ro`}))),
  B('mvp','MVP points','Pts',c.filter(r=>r.mvp>0).sort((a,b)=>b.mvp-a.mvp).map(r=>({id:r.id,value:r.mvp,sub:`${r.matches} M`})))
 ];
}
export function records(db,tid=''){
 const ms=db.matches.filter(m=>!tid||m.tournamentId===tid);let hi=null,ind=null,bowl=null,six=null,win=null;
 for(const m of ms){m.innings.forEach(inn=>{if(!balls(inn).length)return;const p=project(inn,m.rules);
  if(!hi||p.runs>hi.runs)hi={runs:p.runs,wickets:p.wickets,overs:p.overs,team:inn.batting,m:m.id};
  for(const[id,z]of Object.entries(p.batters)){if(!ind||z.runs>ind.runs)ind={id,runs:z.runs,balls:z.balls,vs:inn.bowling,m:m.id};if(!six||z.sixes>six.sixes)six={id,sixes:z.sixes,m:m.id}}
  for(const[id,z]of Object.entries(p.bowlers)){if(!bowl||z.wickets>bowl.wickets||(z.wickets===bowl.wickets&&z.runs<bowl.runs))bowl={id,wickets:z.wickets,runs:z.runs,vs:inn.batting,m:m.id}}});
  const o=outcome(m);if(o&&!o.tie&&o.by==='runs'&&(!win||o.margin>win.margin))win={team:o.winner,margin:o.margin,m:m.id}}
 return {hi,ind,bowl,six:six?.sixes?six:null,win};
}
export function teamResults(db,tid){
 const out=[];for(const m of db.matches){if(m.teamA!==tid&&m.teamB!==tid)continue;const o=outcome(m);if(!o)continue;out.push({m,opp:m.teamA===tid?m.teamB:m.teamA,r:o.tie?'T':o.winner===tid?'W':'L',o})}
 return out.sort((a,b)=>a.m.createdAt<b.m.createdAt?-1:1);
}
export function teamProfile(db,tid){
 const t=db.teams.find(x=>x.id===tid);if(!t)return null;const res=teamResults(db,tid);
 const won=res.filter(x=>x.r==='W').length,lost=res.filter(x=>x.r==='L').length,tied=res.filter(x=>x.r==='T').length;
 const scores=[];for(const m of db.matches)m.innings.forEach(inn=>{if(inn.batting===tid&&balls(inn).length){const p=project(inn,m.rules);scores.push({runs:p.runs,wickets:p.wickets,overs:p.overs,m:m.id,rr:p.runRate,balls:p.balls})}});
 const hi=scores.reduce((a,x)=>!a||x.runs>a.runs?x:a,null),lo=res.length?scores.reduce((a,x)=>!a||x.runs<a.runs?x:a,null):null;
 const by=Object.fromEntries(careerFor(db).map(r=>[r.id,r]));
 const cr=(t.roster||[]).map(id=>({...(by[id]||blankRow(id))}));
 const h2h={};for(const x of res){const h=h2h[x.opp]??={opp:x.opp,p:0,w:0,l:0,t:0};h.p++;if(x.r==='W')h.w++;else if(x.r==='L')h.l++;else h.t++}
 const played=db.matches.filter(m=>m.teamA===tid||m.teamB===tid);
 return {team:t,res,played,won,lost,tied,winPct:res.length?100*won/res.length:0,form:res.slice(-5).map(x=>x.r),hi,lo,
  avg:scores.length?scores.reduce((s,x)=>s+x.runs,0)/scores.length:0,
  rr:scores.length?scores.reduce((s,x)=>s+x.rr,0)/scores.length:0,
  roster:cr,topBat:[...cr].sort((a,b)=>b.runs-a.runs)[0]?.runs>0?[...cr].sort((a,b)=>b.runs-a.runs)[0]:null,
  topBowl:[...cr].sort((a,b)=>b.wickets-a.wickets)[0]?.wickets>0?[...cr].sort((a,b)=>b.wickets-a.wickets)[0]:null,
  h2h:Object.values(h2h)};
}

/* Batting order = order in which players first appear at the crease. */
export function battingOrder(inn){
 const seen=[];const add=id=>{if(id&&!seen.includes(id))seen.push(id)};
 for(const e of inn.events){if(e.type==='set_batter')add(e.playerId);if(e.type==='ball'){add(e.strikerId);add(e.nonStrikerId)}}
 return seen;
}
/* One-pass leaderboard tables (batting + bowling) with innings-level facts. */
export function statTables(db,tid=''){
 const ms=db.matches.filter(m=>!tid||m.tournamentId===tid),bat={},bowl={};
 for(const m of ms)for(const inn of m.innings){const p=project(inn,m.rules),dots=bowlerDots(inn);
  for(const[id,z]of Object.entries(p.batters)){const r=bat[id]??={inns:0,no:0,hs:0,hsNo:false,f50:0,f100:0};r.inns++;if(!z.out)r.no++;if(z.runs>r.hs||(z.runs===r.hs&&!z.out)){r.hs=z.runs;r.hsNo=!z.out}if(z.runs>=100)r.f100++;else if(z.runs>=50)r.f50++}
  for(const[id,z]of Object.entries(p.bowlers)){const r=bowl[id]??={inns:0,bw:-1,br:0,dots:0,w3:0,wides:0,nb:0};r.inns++;r.dots+=dots[id]||0;r.wides+=z.wides;r.nb+=z.noBalls;if(z.wickets>=3)r.w3++;if(z.wickets>r.bw||(z.wickets===r.bw&&z.runs<r.br)){r.bw=z.wickets;r.br=z.runs}}}
 const c=careerFor(db,tid);
 return {
  bat:c.filter(r=>r.balls>0||bat[r.id]).map(r=>({...r,...(bat[r.id]||{inns:0,no:0,hs:0,hsNo:false,f50:0,f100:0})})).sort((a,b)=>b.runs-a.runs),
  bowl:c.filter(r=>r.bowlingBalls>0).map(r=>({...r,...(bowl[r.id]||{}),avg:r.wickets?r.bowlingRuns/r.wickets:null,sr:r.wickets?r.bowlingBalls/r.wickets:null})).sort((a,b)=>b.wickets-a.wickets||a.economy-b.economy)
 };
}

/* Player comparison - detailed head-to-head comparison */
export function playerComparison(db,idA,idB,tid=''){
 const stats=careerFor(db,tid);
 const a=stats.find(x=>x.id===idA)||{id:idA,runs:0,balls:0,fours:0,sixes:0,outs:0,wickets:0,bowlingRuns:0,bowlingBalls:0,catches:0,stumpings:0,runOuts:0,assists:0,matches:0};
 const b=stats.find(x=>x.id===idB)||{id:idB,runs:0,balls:0,fours:0,sixes:0,outs:0,wickets:0,bowlingRuns:0,bowlingBalls:0,catches:0,stumpings:0,runOuts:0,assists:0,matches:0};
 
 const metrics=['runs','average','strikeRate','fours','sixes','wickets','economy','catches','matches'];
 const comparison={};
 
 for(const m of metrics){
  const va=a[m]||0;
  const vb=b[m]||0;
  const reversed=['economy'].includes(m);
  let winner='equal';
  if(va>vb)winner=reversed?'b':'a';
  else if(vb>va)winner=reversed?'a':'b';
  comparison[m]={a:va,b:vb,winner};
 }
 
 return {playerA:a,playerB:b,comparison};
}

/* Head-to-head between two teams */
export function headToHead(db,teamA,teamB){
 const matches=db.matches.filter(m=>(m.teamA===teamA&&m.teamB===teamB)||(m.teamA===teamB&&m.teamB===teamA));
 const results={total:0,aWins:0,bWins:0,ties:0,noResults:0};
 
 for(const m of matches){
  results.total++;
  if(m.status==='no_result'||m.status==='abandoned'){results.noResults++;continue}
  if(m.status!=='completed'||m.innings.length<2)continue;
  
  const o=outcome(m);
  if(!o)continue;
  if(o.tie)results.ties++;
  else if(o.winner===teamA)results.aWins++;
  else if(o.winner===teamB)results.bWins++;
 }
 
 return results;
}

/* Awards calculation - top performers */
export function matchAwards(m,db){
 const points=matchPoints(m);
 const sorted=Object.values(points).sort((a,b)=>b.total-a.total);
 
 return {
  playerOfMatch:sorted[0]||null,
  topBatter:sorted.sort((a,b)=>b.bat-a.bat)[0]||null,
  topBowler:sorted.sort((a,b)=>b.bowl-a.bowl)[0]||null,
  topFielder:sorted.sort((a,b)=>b.field-a.field)[0]||null
 };
}

/* Tournament awards */
export function tournamentAwards(db,tid){
 const stats=careerFor(db,tid).filter(s=>s.matches>0);
 const players=db.players.filter(p=>stats.some(s=>s.id===p.id));
 
 return {
  orangeCap:stats.sort((a,b)=>b.runs-a.runs)[0]||null, // Most runs
  purpleCap:stats.sort((a,b)=>b.wickets-a.wickets)[0]||null, // Most wickets
  bestAverage:stats.filter(s=>s.outs>=3).sort((a,b)=>b.average-a.average)[0]||null,
  bestStrikeRate:stats.filter(s=>s.balls>=30).sort((a,b)=>b.strikeRate-a.strikeRate)[0]||null,
  bestEconomy:stats.filter(s=>s.bowlingBalls>=12).sort((a,b)=>a.economy-b.economy)[0]||null,
  mostSixes:stats.sort((a,b)=>b.sixes-a.sixes)[0]||null,
  mostCatches:stats.sort((a,b)=>b.catches-a.catches)[0]||null
 };
}
