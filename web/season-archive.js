/* A finished season as one frozen document: final tables, leaders and every result. Built only from published matches, so it holds nothing that was not already public. Pure. */
import {matchSummary,tournaments,standings,players,FRIENDLY} from './api/_shape.js';
export function buildArchive(rows,schedule,{from='',to=''}={}){
 const at=r=>String(r.snap.scheduledAt||r.snap.startedAt||r.updatedAt).slice(0,10),own=rows.filter(r=>(!from||at(r)>=from)&&(!to||at(r)<=to)),done=own.filter(r=>r.snap.status==='completed');
 if(!done.length)throw Error('There is no finished, published match in that period');
 const pl=players(done),inn=done.flatMap(r=>r.snap.innings);
 const top=(k,f,n=20)=>pl.filter(p=>p[k]&&f(p[k])>0).sort((a,b)=>f(b[k])-f(a[k])).slice(0,n);
 return {v:1,from:from||done.map(at).sort()[0],to:to||done.map(at).sort().at(-1),
  totals:{matches:done.length,runs:inn.reduce((a,i)=>a+i.runs,0),wickets:inn.reduce((a,i)=>a+i.wickets,0),players:pl.length},
  tournaments:tournaments(done,null).map(t=>({name:t.name,teams:t.teams,matches:t.matches.completed,groups:t.name===FRIENDLY?[]:standings(done,t.name,schedule)?.groups||[],
   final:done.filter(r=>(r.snap.tournament||FRIENDLY)===t.name).sort((a,b)=>at(b).localeCompare(at(a)))[0]?.snap.result||''})),
  leaders:{batting:top('batting',b=>b.runs).map(p=>({name:p.name,team:p.team,...p.batting})),bowling:top('bowling',b=>b.wickets).map(p=>({name:p.name,team:p.team,...p.bowling}))},
  matches:done.slice(0,2000).map(r=>{const m=matchSummary(r);return{id:m.id,date:at(r),teams:m.teams,tournament:m.tournament,result:m.result,scores:m.innings.map(i=>`${i.runs}/${i.wickets} (${i.overs})`)}}).sort((a,b)=>b.date.localeCompare(a.date))};
}
