/* The published fixture list, for link previews. A fixture has no public row of its own until its match is made and published. */
import {upstream} from './_upstream.js';
export const SCHEDULE_ID='00000000-0000-0000-0000-000000000002';
const get=async(q,ms)=>{const {base,key}=upstream();const r=await fetch(`${base}/rest/v1/phccl_public_scores?${q}`,{headers:{apikey:key,authorization:'Bearer '+key},signal:AbortSignal.timeout(ms)});return r.ok?(await r.json())?.[0]||null:null};
const rowOf=(id,ms)=>get(`select=id,score_snapshot,updated_at&published=eq.true&id=eq.${encodeURIComponent(id)}&limit=1`,ms);

/* One fixture of the list, shaped like a match row with no ball bowled, or null. Pure, so it is unit-tested. */
export function fixtureRow(snap,id){
 const it=(Array.isArray(snap?.items)?snap.items:[]).find(x=>x&&(x.id===id||x.matchId===id));if(!it||!it.home||!it.away)return null;
 const logo=n=>(Array.isArray(snap.teams)?snap.teams:[]).find(t=>t?.name===n)?.logo||'';
 return{id,score_snapshot:{teamA:it.home,teamB:it.away,teamALogo:logo(it.home),teamBLogo:logo(it.away),tournament:it.tournament,venue:it.venue,overs:it.overs,scheduledAt:it.startsAt,status:it.postponed?'postponed':'scheduled',innings:[]}};
}
/* The match itself; else the match made from this fixture; else the fixture. {row,kind:'match'|'fixture'} or null */
export async function findShared(id,ms=5000){
 if(id===SCHEDULE_ID)return null;
 const uuid=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);       // the database refuses any other id shape
 const row=uuid?await rowOf(id,ms):null;if(row)return{row,kind:'match'};
 const sch=await rowOf(SCHEDULE_ID,ms),snap=sch?.score_snapshot;if(snap?.type!=='schedule')return null;
 const to=Object.hasOwn(snap.moved||{},id)?String(snap.moved[id]):'';
 if(to&&to!==SCHEDULE_ID){const m=await rowOf(to,ms);if(m)return{row:m,kind:'match'}}
 const f=fixtureRow(snap,id)||(to?fixtureRow(snap,to):null);
 return f?{row:{...f,updated_at:sch.updated_at},kind:'fixture'}:null;
}
