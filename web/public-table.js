/* Points table from published matches only. Shared by the viewer, the public API and season archives, so all three always agree. */
import {isDone,started} from './snapshot.js';
/* points table from finished published matches: win 2 · tie / no result 1 · ties broken by wins, then net run rate */
export function pointsTable(rows,names=[]){
 const t=new Map(),R=n=>{if(!t.has(n))t.set(n,{name:n,p:0,w:0,l:0,t:0,nr:0,pts:0,rf:0,of:0,ra:0,oa:0});return t.get(n)};
 names.forEach(R);
 for(const {snap:s} of rows){if(!isDone(s))continue;const a=R(s.teamA),b=R(s.teamB);
  if(!started(s)){a.p++;b.p++;a.nr++;b.nr++;a.pts++;b.pts++;continue}
  a.p++;b.p++;
  for(const i of s.innings){const bp=s.bp||6,full=(s.overs||0)*bp,balls=i.wickets>=(s.mw||10)&&full?full:i.balls,ov=balls/bp,bt=R(i.batting),bw=R(i.bowling);bt.rf+=i.runs;bt.of+=ov;bw.ra+=i.runs;bw.oa+=ov}
  if(s.winner){const w=R(s.winner),l=s.winner===s.teamA?b:a;w.w++;w.pts+=2;l.l++}else{a.t++;b.t++;a.pts++;b.pts++}
 }
 return [...t.values()].map(z=>({...z,nrr:z.of&&z.oa?z.rf/z.of-z.ra/z.oa:0})).sort((a,b)=>b.pts-a.pts||b.w-a.w||b.nrr-a.nrr||a.name.localeCompare(b.name));
}
