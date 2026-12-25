/* What the public API may say. Every answer is built field by field from here: a new field in the database can never leak by itself.
   Left out on purpose: nicknames, photos and logos, scorer names and accounts, device ids, audit history. */
import {aggregate,isDone,isLive,started} from '../snapshot.js';
import {pointsTable} from '../public-table.js';
const ov=(b,bp)=>`${Math.floor(b/bp)}.${b%bp}`;
const state=s=>isDone(s)?'completed':isLive(s)?'live':'upcoming';
const inn=(i,s)=>({team:i.batting,opponent:i.bowling,runs:i.runs,wickets:i.wickets,overs:ov(i.balls,s.bp),balls:i.balls,run_rate:i.runRate,target:i.target||null});
export const matchSummary=({id,snap:s,updatedAt})=>({id,status:state(s),teams:[s.teamA,s.teamB],tournament:s.tournament||null,venue:s.venue||null,overs:s.overs,balls_per_over:s.bp,starts_at:s.scheduledAt||s.startedAt||null,
 toss:s.toss?.winner?{winner:s.toss.winner,elected:s.toss.elected}:null,result:s.result||null,winner:s.winner||null,tie:!!s.tie,player_of_match:s.pom||null,innings:s.innings.map(i=>inn(i,s)),updated_at:updatedAt});
export const matchDetail=r=>{const s=r.snap;return {...matchSummary(r),
 innings:s.innings.map(i=>({...inn(i,s),live:i.live,extras:{...i.extras},striker:i.striker||null,non_striker:i.nonStriker||null,bowler:i.bowler||null,
  batting:i.batters.map(b=>({name:b.name,player_code:b.pid||null,runs:b.runs,balls:b.balls,fours:b.fours,sixes:b.sixes,strike_rate:b.balls?+(b.runs*100/b.balls).toFixed(2):null,dismissal:b.out||null})),
  bowling:i.bowlers.map(b=>({name:b.name,player_code:b.pid||null,overs:ov(b.balls,s.bp),runs:b.runs,wickets:b.wickets,economy:b.balls?+(b.runs*s.bp/b.balls).toFixed(2):null})),
  fall_of_wickets:i.fow.map(f=>({wicket:f.w,runs:f.r,player:f.n||null,over:ov(f.b,s.bp)})),
  overs_summary:i.ovr.map(([runs,wickets],k)=>({over:k+1,runs,wickets}))})),
 super_over:s.so?{status:s.so.status,winner:s.so.winner||null,teams:s.so.teams.map(t=>({team:t.name,runs:t.runs,wickets:t.wickets,overs:t.overs}))}:null}};
export const commentary=r=>r.snap.innings.map((i,k)=>({innings:k+1,team:i.batting,balls:i.commentary.map(c=>({ball:c.ball,text:c.text}))}));
export const FRIENDLY='Friendly matches';
export function tournaments(rows,schedule){
 const m=new Map(),G=n=>m.get(n)||m.set(n,{name:n,teams:new Set(),played:0,live:0,upcoming:0}).get(n);
 for(const {snap:s} of rows){const g=G(s.tournament||FRIENDLY);g.teams.add(s.teamA);g.teams.add(s.teamB);const t=state(s);g[t==='completed'?'played':t]++}
 for(const t of schedule?.tournaments||[]){const g=G(t.name);for(const x of t.groups||[])for(const n of x.teams)g.teams.add(n)}
 return [...m.values()].map(g=>({name:g.name,teams:[...g.teams].filter(Boolean).sort(),matches:{completed:g.played,live:g.live,upcoming:g.upcoming}})).sort((a,b)=>a.name.localeCompare(b.name));
}
export function standings(rows,name,schedule){
 const own=rows.filter(r=>(r.snap.tournament||FRIENDLY)===name),plan=(schedule?.tournaments||[]).find(t=>t.name===name),groups=plan?.groups||[],opt={points:plan?.points,walkovers:plan?.wo};
 if(!own.length&&!groups.length)return null;
 const line=(r,k)=>({position:k+1,team:r.name,played:r.p,won:r.w,lost:r.l,tied:r.t,no_result:r.nr,points:r.pts,net_run_rate:+r.nrr.toFixed(3)});
 const tab=(rs,names)=>pointsTable(rs,names,opt).map(line);
 return {tournament:name,rule:`Win ${plan?.points?.win??2}, tie ${plan?.points?.tie??1}, no result ${plan?.points?.noResult??1}. Ties broken by wins, then net run rate.`,
  groups:groups.length?groups.map(g=>{const set=new Set(g.teams);return{name:g.name,table:tab(own.filter(x=>set.has(x.snap.teamA)&&set.has(x.snap.teamB)),g.teams)}}):[{name:null,table:tab(own,[])}]};
}
export function players(rows){
 const a=aggregate(rows.filter(r=>started(r.snap))),m=new Map(),P=(z)=>m.get(z.ref)||m.set(z.ref,{ref:z.ref,name:z.name,team:z.team,batting:null,bowling:null}).get(z.ref);
 for(const z of a.allBat)P(z).batting={innings:z.inns,runs:z.runs,balls:z.balls,fours:z.fours,sixes:z.sixes,highest:z.best,strike_rate:z.balls?+(z.runs*100/z.balls).toFixed(2):null};
 for(const z of a.allBowl)P(z).bowling={balls:z.balls,runs:z.runs,wickets:z.wickets,economy:z.balls?+(z.runs*6/z.balls).toFixed(2):null};
 return [...m.values()].sort((p,q)=>(q.batting?.runs||0)-(p.batting?.runs||0)||(q.bowling?.wickets||0)-(p.bowling?.wickets||0)||p.ref.localeCompare(q.ref));
}
const t=(v,n=80)=>String(v??'').slice(0,n);
export const fixture=x=>({id:t(x.id,64)||null,home:t(x.home),away:t(x.away),tournament:t(x.tournament,120)||null,starts_at:t(x.startsAt,40)||null,venue:t(x.venue)||null,label:t(x.label)||null,status:x.postponed||x.status==='postponed'?'postponed':'scheduled'});
export const report=r=>({match_id:t(r.match_id,40),title:t(r.title,140),body:t(r.body,8000),approved_at:r.approved_at||null});
