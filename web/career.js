/* Player career built only from published match snapshots (pure, no DOM). A player is matched by public code, and by name in matches published before codes existed. */
import {peopleIndex,parseRef} from './pubid.js';
const n=x=>Number.isFinite(+x)?+x:0;
/* Finds one person in the published matches: is(row,team) says whether a scorecard row is theirs. */
function finder(rows,ref,roster){
 const who=peopleIndex(rows,roster),{name:asked,pid}=parseRef(ref),mixed=!pid&&who.shared(asked),want=pid||who.key(asked,'');
 return{who,asked,mixed,want,is:(x,team)=>mixed?x.name===asked:x.name===asked&&!pid||who.key(x.name,team,x.pid)===want};
}
export function careerOf(rows,ref,roster){
 const {who,asked,mixed,want,is}=finder(rows,ref,roster);let name=asked;
 const bat={inns:0,runs:0,balls:0,fours:0,sixes:0,notOut:0,hs:0,hsNo:false,fifties:0,hundreds:0};
 const bowl={inns:0,balls:0,runs:0,wkts:0,best:null,threeW:0,bp:6};
 const log=[];const teams=new Set();let matches=0;
 for(const {id,snap:s} of rows||[]){
  if(!s||!(s.innings||[]).some(i=>n(i.balls)>0))continue;
  let played=false;
  for(const i of s.innings){
   const b=(i.batters||[]).find(x=>is(x,i.batting)&&(n(x.balls)>0||x.out));
   if(b){played=true;teams.add(i.batting);bat.inns++;bat.runs+=n(b.runs);bat.balls+=n(b.balls);bat.fours+=n(b.fours);bat.sixes+=n(b.sixes);
    if(!b.out)bat.notOut++;if(n(b.runs)>bat.hs||(n(b.runs)===bat.hs&&!b.out&&!bat.hsNo)){bat.hs=n(b.runs);bat.hsNo=!b.out}
    if(n(b.runs)>=100)bat.hundreds++;else if(n(b.runs)>=50)bat.fifties++;
    log.push({id,kind:'bat',vs:i.bowling,runs:n(b.runs),balls:n(b.balls),out:!b.out,done:s.status==='completed'})}
   const w=(i.bowlers||[]).find(x=>is(x,i.bowling)&&n(x.balls)>0);
   if(w){played=true;teams.add(i.bowling);bowl.inns++;bowl.balls+=n(w.balls);bowl.runs+=n(w.runs);bowl.wkts+=n(w.wickets);bowl.bp=n(s.bp)||6;
    if(n(w.wickets)>=3)bowl.threeW++;
    if(!bowl.best||n(w.wickets)>bowl.best.w||(n(w.wickets)===bowl.best.w&&n(w.runs)<bowl.best.r))bowl.best={w:n(w.wickets),r:n(w.runs)};
    log.push({id,kind:'bowl',vs:i.batting,wkts:n(w.wickets),runs:n(w.runs),balls:n(w.balls),done:s.status==='completed'})}
  }
  if(played)matches++;
 }
 if(!matches)return null;
 const now=(rows||[]).flatMap(({snap:s})=>(s?.innings||[]).flatMap(i=>[...(i.batters||[]).map(x=>[x,i.batting]),...(i.bowlers||[]).map(x=>[x,i.bowling])])).find(([x,t])=>is(x,t));if(now&&!mixed)name=now[0].name;   // latest spelling first
 const outs=bat.inns-bat.notOut;
 return{name,ref:who.ref(name,want),shared:mixed,matches,teams:[...teams],
  bat:{...bat,avg:outs>0?+(bat.runs/outs).toFixed(1):null,sr:bat.balls?+(bat.runs*100/bat.balls).toFixed(1):null},
  bowl:{...bowl,econ:bowl.balls?+(bowl.runs*bowl.bp/bowl.balls).toFixed(2):null,avg:bowl.wkts?+(bowl.runs/bowl.wkts).toFixed(1):null},
  log:log.slice(-12).reverse()};
}
/* The figures the Player card is rated from, in the same shape and by the same rules as playerProfile() (insights.js), so a player has ONE rating
   on the public page and in the studio. Matches published before dot balls and fielding were sent count without them. */
export function cardProfile(rows,ref,roster,{name,role='',designation='',team='',logo=''}={}){
 const {asked,is}=finder(rows,ref,roster);
 const p={name:name||asked,designation,photo:'',teams:team?[{name:team,logo}]:[],matches:0,inns:0,runs:0,balls:0,fours:0,sixes:0,outs:0,fifties:0,hundreds:0,thirties:0,ducks:0,
  wickets:0,bowlingRuns:0,bowlingBalls:0,threeW:0,catches:0,stumpings:0,runOuts:0,mvp:0,pom:0};let dots=0;
 for(const {snap:s} of rows||[]){
  let played=false;
  for(const i of s?.innings||[]){
   const b=(i.batters||[]).find(x=>is(x,i.batting)),w=(i.bowlers||[]).find(x=>is(x,i.bowling)),f=(i.fld||[]).find(x=>is(x,i.bowling));
   if(b){const r=n(b.runs);played=true;p.inns++;p.runs+=r;p.balls+=n(b.balls);p.fours+=n(b.fours);p.sixes+=n(b.sixes);if(b.out)p.outs++;
    if(r>=100)p.hundreds++;else if(r>=50)p.fifties++;else if(r>=30)p.thirties++;if(b.out&&!r)p.ducks++;
    p.mvp+=r+n(b.fours)+2*n(b.sixes)+(r>=100?40:r>=50?20:r>=30?10:0)-(b.out&&!r&&n(b.balls)>0?5:0)}
   if(w){const k=n(w.wickets);played=true;p.wickets+=k;p.bowlingRuns+=n(w.runs);p.bowlingBalls+=n(w.balls);dots+=n(w.dots);if(k>=3)p.threeW++;
    p.mvp+=k*25+n(w.dots)+(k>=5?40:k>=3?15:0)}
   if(f){const [c,st,ro,as]=f.n||[];played=true;p.catches+=n(c);p.stumpings+=n(st);p.runOuts+=n(ro);p.mvp+=n(c)*10+n(st)*12+n(ro)*12+n(as)*6}
  }
  if(played){p.matches++;if(s.pom&&[s.teamA,s.teamB].some(t=>is({name:s.pom,pid:s.pomPid},t)))p.pom++}
 }
 p.role=role||(p.balls+p.bowlingBalls===0?'Player':p.bowlingBalls>0&&p.balls>0&&p.wickets>0&&p.runs>=20?'All-rounder':p.bowlingBalls>p.balls?'Bowler':'Batter');
 return {...p,average:p.outs?p.runs/p.outs:null,strikeRate:p.balls?100*p.runs/p.balls:0,boundaryPct:p.balls?100*(p.fours+p.sixes)/p.balls:0,
  dotPct:p.bowlingBalls?100*dots/p.bowlingBalls:0,bowlAvg:p.wickets?p.bowlingRuns/p.wickets:null};
}
