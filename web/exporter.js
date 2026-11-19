/* CSV / print export. Pure builders (no DOM) + two tiny browser helpers at the bottom.
   CSV cells that start with = + - @ are prefixed with an apostrophe so a player named "=HYPERLINK(...)" cannot run in Excel. */
import {project,standings,isNR} from './engine.js';
import {careerFor} from './insights.js';
import {phaseStats as getPhaseStats} from './winprob-calc.js';
import {absStr,matchAt,localDay} from './dt.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const cell=v=>{
 if(v===null||v===undefined)return '';
 let s=typeof v==='number'?(Number.isFinite(v)?String(v):''):String(v);
 if(typeof v==='string'&&/^[=+\-@\t\r]/.test(s))s="'"+s;
 return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
};
export const toCsv=rows=>rows.map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
const f2=n=>Number.isFinite(n)?+n.toFixed(2):'';
const oversOf=(balls,bp)=>`${Math.floor(balls/bp)}.${balls%bp}`;
const pname=(db,id)=>db.players.find(p=>p.id===id)?.name||db.teams.find(t=>t.id===id)?.name||'';
const dismissal=(db,o)=>!o?'not out':[o.kind,o.fielderId?'f '+pname(db,o.fielderId):'',o.bowlerId?'b '+pname(db,o.bowlerId):''].filter(Boolean).join(' ');

export function scorecardRows(m,db){
 const bp=m.rules?.ballsPerOver||6,rows=[['Innings','Team','Batter','Runs','Balls','4s','6s','Strike rate','Dismissal']];
 const bow=[['Innings','Team','Bowler','Overs','Runs','Wickets','Economy','Wides','No balls']];
 m.innings.forEach((inn,i)=>{const p=project(inn,m.rules);
  for(const [id,z] of Object.entries(p.batters))rows.push([i+1,pname(db,inn.batting),pname(db,id),z.runs,z.balls,z.fours,z.sixes,z.balls?f2(z.runs*100/z.balls):'',dismissal(db,z.out)]);
  rows.push([i+1,pname(db,inn.batting),'TOTAL',p.runs,p.balls,'','','',`${p.wickets} wkts · ${oversOf(p.balls,bp)} ov`]);
  for(const [id,z] of Object.entries(p.bowlers))bow.push([i+1,pname(db,inn.bowling),pname(db,id),oversOf(z.balls,bp),z.runs,z.wickets,z.balls?f2(z.runs*bp/z.balls):'',z.wides,z.noBalls]);
 });
 return {batting:rows,bowling:bow};
}
/* Who / where / when, for the top of every scorecard export (CSV and print): same facts as the match card. */
export function matchInfo(m,db){
 const t=db.tournaments.find(x=>x.id===m.tournamentId);
 return [['Tournament',t?.name||'Friendly'],['Overs',m.overs],...(m.venue?[['Venue',m.venue]]:[]),...(matchAt(m)?[['Date',absStr(matchAt(m))]]:[])];
}
export function scorecardCsv(m,db){
 const {batting,bowling}=scorecardRows(m,db),head=[[`${pname(db,m.teamA)} vs ${pname(db,m.teamB)}`],...matchInfo(m,db),['Result',m.result||(isNR(m)?'No result':m.status)],[]];
 return toCsv([...head,['BATTING'],...batting,[],['BOWLING'],...bowling]);
}
export function ballByBallCsv(m,db){
 const bp=m.rules?.ballsPerOver||6,rows=[['Innings','Over.Ball','Bowler','Striker','Non-striker','Bat','Wide','No ball','Bye','Leg bye','Wicket','Out player','Comment']];
 m.innings.forEach((inn,i)=>{let legal=0;
  for(const e of inn.events){if(e.type!=='ball')continue;const isL=!e.wide&&!e.noBall,ov=Math.floor(legal/bp),bl=legal%bp+1;
   rows.push([i+1,isL?`${ov}.${bl}`:`${ov}.${bl}*`,pname(db,e.bowlerId),pname(db,e.strikerId),pname(db,e.nonStrikerId),e.bat||0,e.wide||0,e.noBall||0,e.bye||0,e.legBye||0,e.wicket?.kind||'',e.wicket?pname(db,e.wicket.playerId):'',e.comment||'']);
   if(isL)legal++}
 });
 return toCsv(rows);
}
export function standingsCsv(db,tournamentId){
 const t=db.tournaments.find(x=>x.id===tournamentId),rows=[['Pos','Team','P','W','L','T','NR','Pts','NRR']];
 standings(db,tournamentId).forEach((r,i)=>rows.push([i+1,pname(db,r.id),r.p,r.w,r.l,r.t,r.nr,r.pts,f2(r.nrr)]));
 return toCsv([[t?.name||'Tournament'],[],...rows]);
}
export function playersCsv(db,tid=''){
 const rows=[['Player','Team','Matches','Runs','Balls','Strike rate','4s','6s','Dismissals','Average','Wickets','Bowling runs','Overs','Economy','Catches','Stumpings','Run outs']];
 const teamOf=id=>db.teams.filter(t=>(t.roster||[]).includes(id)).map(t=>t.name).join(' / ');
 for(const r of careerFor(db,tid).sort((a,b)=>b.runs-a.runs||b.wickets-a.wickets)){
  const nm=db.players.find(p=>p.id===r.id)?.name;if(!nm)continue;
  rows.push([nm,teamOf(r.id),r.matches?.size??r.matches??0,r.runs,r.balls,r.balls?f2(r.runs*100/r.balls):'',r.fours,r.sixes,r.outs,r.outs?f2(r.runs/r.outs):'',r.wickets,r.bowlingRuns,oversOf(r.bowlingBalls,6),r.bowlingBalls?f2(r.bowlingRuns*6/r.bowlingBalls):'',r.catches,r.stumpings,r.runOuts]);
 }
 return toCsv(rows);
}
/* Phase-wise stats export (powerplay / middle / death) */
export function phaseStatsCsv(m,db){
 const rows=[['Innings','Team','Phase','Runs','Wickets','Balls','Overs','Run rate','4s','6s']];
 m.innings.forEach((inn,i)=>{
  const phases=getPhaseStats(inn,m.rules);
  for(const [name,stats] of Object.entries(phases)){
   const bp=m.rules?.ballsPerOver||6;
   rows.push([
    i+1,
    pname(db,inn.batting),
    name.charAt(0).toUpperCase()+name.slice(1),
    stats.runs,
    stats.wickets,
    stats.balls,
    oversOf(stats.balls,bp),
    f2(stats.runRate),
    stats.fours,
    stats.sixes
   ]);
  }
 });
 return toCsv([[`${pname(db,m.teamA)} vs ${pname(db,m.teamB)} - Phase-wise Statistics`],[],...rows]);
}
/* Match summary CSV - comprehensive single-row export */
export function matchSummaryCsv(db,tournamentId=''){
 const matches=tournamentId?db.matches.filter(m=>m.tournamentId===tournamentId):db.matches;
 const rows=[['Match ID','Date','Team A','Team B','Overs','Team A Runs','Team A Wickets','Team A Overs','Team B Runs','Team B Wickets','Team B Overs','Result','Winner','Tournament']];
 for(const m of matches){
  const stats=m.innings.map(i=>project(i,m.rules));
  const a=stats[0]||{runs:0,wickets:0,balls:0};
  const b=stats[1]||{runs:0,wickets:0,balls:0};
  const bp=m.rules?.ballsPerOver||6;
  const winner=m.result.includes(pname(db,m.teamA))?pname(db,m.teamA):
               m.result.includes(pname(db,m.teamB))?pname(db,m.teamB):'';
  const t=db.tournaments.find(x=>x.id===m.tournamentId);
  rows.push([
   m.id,
   localDay(matchAt(m))||'',   // the match's own date on the device clock (the old UTC slice was a day early before 5:30 am IST)
   pname(db,m.teamA),
   pname(db,m.teamB),
   m.overs,
   a.runs,
   a.wickets,
   oversOf(a.balls,bp),
   b.runs,
   b.wickets,
   oversOf(b.balls,bp),
   m.result||m.status,
   winner,
   t?.name||''
  ]);
 }
 return toCsv(rows);
}
/* Printable scorecard (Save as PDF from the print dialog). Every value is HTML-escaped. */
export function scorecardHtml(m,db){
 const {batting,bowling}=scorecardRows(m,db),tbl=r=>`<table>${r.map((x,i)=>`<tr>${x.map(c=>i?`<td>${esc(c)}</td>`:`<th>${esc(c)}</th>`).join('')}</tr>`).join('')}</table>`;
 return `<h1>${esc(pname(db,m.teamA))} vs ${esc(pname(db,m.teamB))}</h1><p class="res">${esc(m.result||'')}</p><p class="mi">${matchInfo(m,db).map(r=>esc(r.join(': '))).join(' · ')}</p><h2>Batting</h2>${tbl(batting)}<h2>Bowling</h2>${tbl(bowling)}<p class="ft">PHCCL · scored on PHCCL</p>`;
}
/* ---- browser helpers (not unit-tested) ---- */
export function downloadText(filename,text,mime='text/csv;charset=utf-8'){
 const blob=new Blob([mime.startsWith('text/csv')?'\ufeff'+text:text],{type:mime}),u=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);
}
export function openPrint(title,bodyHtml){
 const w=window.open('','_blank');if(!w)return false;
 w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>body{font:14px system-ui,sans-serif;margin:24px;color:#111}h1{margin:0 0 4px}.res{margin:0 0 16px;font-weight:700}table{border-collapse:collapse;width:100%;margin-bottom:18px}th,td{border:1px solid #ccc;padding:4px 8px;text-align:left}th{background:#f1f1f1}.ft{color:#777;font-size:12px}</style>${bodyHtml}`);
 w.document.close();w.focus();setTimeout(()=>w.print(),300);return true;
}

/* Printable team sheet: both Playing XIs for one fixture (for the umpires / match referee). */
export function teamSheetHtml(db,f,nameOf=id=>id){
 const esc2=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const pn=id=>db.players.find(p=>p.id===id)?.name||id;
 const side=tid=>{const t=db.teams.find(x=>x.id===tid),x=f.xi?.[tid];
  const rows=x?x.ids.map((id,i)=>`<tr><td>${i+1}</td><td>${esc2(pn(id))}${id===x.captain?' (C)':''}${id===x.keeper?' (WK)':''}</td></tr>`).join(''):'<tr><td colspan="2">Not declared yet</td></tr>';
  return `<h2>${esc2(t?.name||nameOf(tid))}</h2><table><tr><th>#</th><th>Player</th></tr>${rows}</table>`};
 const tn=db.tournaments.find(t=>t.id===f.tournamentId);
 return `<h1>${esc2(nameOf(f.home))} vs ${esc2(nameOf(f.away))}</h1><p class="res">${esc2(tn?.name||'')}${f.label?' · '+esc2(f.label):''}${f.venue?' · '+esc2(f.venue):''}</p>${side(f.home)}${side(f.away)}<p class="ft">Playing XI · PHCCL</p>`;
}
