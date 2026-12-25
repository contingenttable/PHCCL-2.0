/* A first draft of a match report, written only from the published score. A person edits it, an Admin approves it (migration 018). Pure. */
import {storyOf} from './story.js';
const list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a.at(-1);
export function draftReport(s){
 if(!s||s.status!=='completed')return null;
 const inns=(s.innings||[]).filter(i=>i.balls>0),out=[];
 const title=s.winner?`${s.winner} beat ${s.winner===s.teamA?s.teamB:s.teamA}`:s.tie?`${s.teamA} and ${s.teamB} tie`:`${s.teamA} v ${s.teamB}: no result`;
 const where=[s.venue?`at ${s.venue}`:'',s.tournament?`in the ${s.tournament}`:''].filter(Boolean).join(' ');
 out.push(`${s.result||title}${where?' '+where:''}.${s.toss?.winner?` ${s.toss.winner} won the toss and chose to ${s.toss.elected}.`:''}`);
 for(const i of inns){
  const bat=[...i.batters].sort((a,b)=>b.runs-a.runs||a.balls-b.balls).filter(b=>b.runs>=10).slice(0,2),bowl=[...i.bowlers].filter(b=>b.wickets).sort((a,b)=>b.wickets-a.wickets||a.runs-b.runs).slice(0,2);
  out.push([`${i.batting} made ${i.runs}/${i.wickets} in ${i.overs} overs.`,bat.length?`${list(bat.map(b=>`${b.name} scored ${b.runs}${b.out?'':' not out'} from ${b.balls} balls`))}.`:'',bowl.length?`For ${i.bowling}, ${list(bowl.map(b=>`${b.name} took ${b.wickets} for ${b.runs}`))}.`:''].filter(Boolean).join(' '));
 }
 const turn=storyOf(s,'en').find(x=>/^Turning point/.test(x.text));if(turn)out.push(turn.text);
 if(s.so?.winner)out.push(`The match went to a super over, which ${s.so.winner} won.`);
 if(s.pom)out.push(`Player of the match: ${s.pom}.`);
 return {title:title.slice(0,140),body:out.join('\n\n').slice(0,8000)};
}
