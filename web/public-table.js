/* Points table from published matches only. Shared by the viewer, the public API and season archives, so all three always agree. */
import {isDone,started} from './snapshot.js';
/* points table from finished published matches: win 2 · tie / no result 1 · ties broken by wins, then net run rate */
/* points: the tournament's own points. walkovers: [[winner, loser]] of league matches nobody played. Knockout matches (ko) never count here. */
export function pointsTable(rows,names=[],{points={},walkovers=[]}={}){
 const W=points.win??2,T=points.tie??1,N=points.noResult??1;
 const t=new Map(),R=n=>{if(!t.has(n))t.set(n,{name:n,p:0,w:0,l:0,t:0,nr:0,pts:0,rf:0,of:0,ra:0,oa:0});return t.get(n)};
 names.forEach(R);
 for(const {snap:s} of rows){if(!isDone(s)||s.ko)continue;const a=R(s.teamA),b=R(s.teamB);
  if(s.nr||!started(s)){a.p++;b.p++;a.nr++;b.nr++;a.pts+=N;b.pts+=N;continue}
  a.p++;b.p++;
  for(const i of s.innings){const bp=s.bp||6,full=(i.ovs||s.overs||0)*bp,balls=(i.wickets>=(s.mw||10)||i.ao)&&full?full:i.balls,ov=balls/bp,bt=R(i.batting),bw=R(i.bowling);bt.rf+=i.runs;bt.of+=ov;bw.ra+=i.runs;bw.oa+=ov}
  if(s.winner){const w=R(s.winner),l=s.winner===s.teamA?b:a;w.w++;w.pts+=W;l.l++}else{a.t++;b.t++;a.pts+=T;b.pts+=T}
 }
 for(const [x,y] of walkovers){if(names.length&&!(t.has(x)&&t.has(y)))continue;const w=R(x),l=R(y);w.p++;l.p++;w.w++;w.pts+=W;l.l++}
 return [...t.values()].map(z=>({...z,nrr:z.of&&z.oa?z.rf/z.of-z.ra/z.oa:0})).sort((a,b)=>b.pts-a.pts||b.w-a.w||b.nrr-a.nrr||a.name.localeCompare(b.name));
}
