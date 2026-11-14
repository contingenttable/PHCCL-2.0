/* Pure helpers: "today at a glance" and a top-performer pick, built only from published match snapshots. */
const num=n=>Number.isFinite(+n)?+n:0;
export function topPerformer(s){
 let best=null;
 for(const i of s?.innings||[]){
  for(const b of i.batters||[]){const pts=num(b.runs)+num(b.sixes)*2+num(b.fours);if(num(b.balls)>0&&(!best||pts>best.pts))best={name:b.name,team:i.batting,pts,line:`${num(b.runs)} (${num(b.balls)})`,kind:'bat'}}
  for(const w of i.bowlers||[]){const pts=num(w.wickets)*25-Math.max(0,num(w.runs)-num(w.balls)/6*6)*.2;if(num(w.balls)>0&&num(w.wickets)>0&&(!best||pts>best.pts))best={name:w.name,team:null,pts,line:`${num(w.wickets)}/${num(w.runs)}`,kind:'bowl'}}
 }
 return best;
}
/** rows: [{id,snap}] -> {bat,bowl,sixes} or null when nothing has been played */
export function dayHighlights(rows,sameDay=()=>true){
 let bat=null,bowl=null,sixes=null,n=0;
 for(const {id,snap} of rows||[]){if(!sameDay(snap))continue;
  for(const i of snap.innings||[]){
   let six=0;
   for(const b of i.batters||[]){six+=num(b.sixes);if(num(b.balls)>0&&(!bat||num(b.runs)>bat.runs||(num(b.runs)===bat.runs&&num(b.balls)<bat.balls)))bat={name:b.name,team:i.batting,runs:num(b.runs),balls:num(b.balls),id}}
    for(const w of i.bowlers||[]){if(num(w.wickets)>0&&(!bowl||num(w.wickets)>bowl.wickets||(num(w.wickets)===bowl.wickets&&num(w.runs)<bowl.runs)))bowl={name:w.name,wickets:num(w.wickets),runs:num(w.runs),id}}
   n+=0}
  for(const i of snap.innings||[]){const six=(i.batters||[]).reduce((a,b)=>a+num(b.sixes),0);if(six>0&&(!sixes||six>sixes.count))sixes={team:i.batting,count:six,id}}
 }
 return bat||bowl||sixes?{bat,bowl,sixes}:null;
}
