/* OBS / YouTube scorebug: turn a public snapshot into plain display data (pure, unit-tested). The page only ever uses textContent. */
import {ballFace} from './snapshot.js';
import {winProbability} from './winprob.js';
const oversOf=(balls,bp)=>`${Math.floor(balls/bp)}.${balls%bp}`;
export function overlayModel(snap,{wp=true}={}){
 if(!snap||!snap.innings?.length)return null;
 const bp=snap.bp||6,cur=snap.innings.at(-1),total=(cur.ovs||snap.overs||0)*bp,first=snap.innings[0],done=snap.status==='completed';
 const bats=[cur.striker&&{name:cur.striker,star:true},cur.nonStriker&&{name:cur.nonStriker,star:false}].filter(Boolean).map(x=>{
  const b=cur.batters.find(z=>z.name===x.name&&!z.out)||cur.batters.find(z=>z.name===x.name);return {name:x.name,star:x.star,runs:b?.runs??0,balls:b?.balls??0}});
 const bw=cur.bowlers.find(z=>z.name===cur.bowler);
 let sub='';
 if(done)sub=snap.result||'Match complete';
 else if(cur.target&&cur!==first){const need=Math.max(0,cur.target-cur.runs),left=Math.max(0,total-cur.balls);sub=`Target ${cur.target} · need ${need} from ${left} ball${left===1?'':'s'}`}
 else if(snap.innings.length===1&&cur.balls>0)sub=`Projected ${Math.round(cur.runRate*(snap.overs||0))}`;
 const left=Math.max(0,total-cur.balls),need=cur.target?Math.max(0,cur.target-cur.runs):0;
 const w=wp&&!done?winProbability(snap):null;
 return {tournament:snap.tournament||'',batting:cur.batting,bowling:cur.bowling,logoBat:cur.batting===snap.teamA?snap.teamALogo:snap.teamBLogo,
  runs:cur.runs,wkts:cur.wickets,overs:oversOf(cur.balls,bp),maxOvers:snap.overs,crr:cur.runRate?cur.runRate.toFixed(2):'0.00',rrr:cur.target&&left?(need*bp/left).toFixed(2):'',
  first:snap.innings.length>1?{team:first.batting,score:`${first.runs}/${first.wickets}`}:null,sub,done,
  bats,bowler:cur.bowler?{name:cur.bowler,fig:bw?`${bw.wickets}-${bw.runs} (${oversOf(bw.balls,bp)})`:'0-0 (0.0)'}:null,
  thisOver:(cur.thisOver||[]).map(ballFace),wp:w?{team:w.batting,pct:w.batPct,other:w.bowling,otherPct:w.bowlPct}:null};
}
