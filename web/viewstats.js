/* viewstats.js — pure helpers for two viewer cards, both built only from the public snapshot (unit-tested in tests/viewstats.test.js). */

/* Head to head between the two teams of `cur`, from every OTHER finished match of the same pair (any home/away order). */
export function headToHead(rows,cur,curId){
 const a=cur.teamA,b=cur.teamB,r={a,b,aWins:0,bWins:0,ties:0,played:0,last:[]};
 if(!a||!b||a===b)return r;
 for(const x of rows||[]){
  const s=x?.snap;if(!s||x.id===curId||s.status!=='completed')continue;
  if(!((s.teamA===a&&s.teamB===b)||(s.teamA===b&&s.teamB===a)))continue;
  if(!s.winner&&!s.tie)continue; // abandoned / no result is not a meeting
  r.played++;if(s.tie)r.ties++;else if(s.winner===a)r.aWins++;else if(s.winner===b)r.bWins++;
  r.last.push({id:x.id,winner:s.tie?'':s.winner,result:s.result||''});
 }
 r.last=r.last.slice(0,5);return r;
}

/* Partnership runs per wicket, derived from fall-of-wickets: [{wkt,runs}] plus the unbroken last stand when the innings is not all out. */
export function partnershipRuns(inn,maxWickets=10){
 const f=Array.isArray(inn?.fow)?inn.fow:[],out=[];let prev=0;
 f.forEach((x,i)=>{out.push({wkt:i+1,runs:Math.max(0,x.r-prev),unbroken:false});prev=x.r});
 if(inn&&(inn.balls>0)&&(inn.wickets||0)<maxWickets&&f.length===(inn.wickets||0)){const tail=Math.max(0,(inn.runs||0)-prev);if(tail>0||!f.length)out.push({wkt:f.length+1,runs:tail,unbroken:true})}
 return out;
}
