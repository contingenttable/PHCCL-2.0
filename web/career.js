/* Player career built only from published match snapshots (pure, no DOM). A player is matched by public code, and by name in matches published before codes existed. */
import {peopleIndex,parseRef} from './pubid.js';
const n=x=>Number.isFinite(+x)?+x:0;
export function careerOf(rows,ref,roster){
 const who=peopleIndex(rows,roster),{name:asked,pid}=parseRef(ref),mixed=!pid&&who.shared(asked),want=pid||who.key(asked,'');let name=asked;
 const is=(x,team)=>mixed?x.name===asked:x.name===asked&&!pid||who.key(x.name,team,x.pid)===want;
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
