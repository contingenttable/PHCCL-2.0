/* identity.js — who is this account, really?  Pure functions (no network, no DOM) so they can be tested.

   An account holds three INDEPENDENT things and the old code treated them as one:
     ROLES       what it may do in general           (player / scorer / team_admin / admin / super_admin)
     MEMBERSHIP  which team(s) it manages / scores   (phccl_my_teams → team_id + team_role 'team_admin' | 'scorer')
     IDENTITY    which squad player it is            (phccl_my_profile → player_name + team)
   A Team Admin / owner is very often also a player; a Scorer for team B is not an admin of team B. */

export const norm=s=>String(s==null?'':s).trim().toLowerCase().replace(/\s+/g,' ');

/* phccl_my_teams() → ids + which of them the account is TEAM ADMIN of.
   `adminIds` is null when the database has no team_role column yet (migration 008 not run) — callers then keep the old behaviour. */
export function parseTeamRows(rows){
 const list=(Array.isArray(rows)?rows:[]).map(r=>r&&typeof r==='object'?{id:String(r.team_id??''),role:String(r.team_role||'')}:{id:String(r??''),role:''}).filter(r=>r.id);
 const typed=list.some(r=>r.role);
 return {rows:list,ids:list.map(r=>r.id),adminIds:typed?list.filter(r=>r.role==='team_admin').map(r=>r.id):null};
}

export const teamForId=(db,id)=>(db?.teams||[]).find(t=>t.id===id||t.cloudId===id)||null;

/* The squad player a linked account IS. Matches the link's team first (two teams can both have a "Vikash"); if several
   players share the name and none is in the linked team we return null rather than show another person's career. */
export function resolveLinkedPlayer(db,profile){
 if(!profile||!db)return null;
 const nm=norm(profile.player_name);if(!nm)return null;
 const cands=(db.players||[]).filter(p=>norm(p.name)===nm);if(!cands.length)return null;
 const tid=String(profile.team_id||''),tn=norm(profile.team_name);
 const isLinkedTeam=t=>!!((tid&&(t.id===tid||t.cloudId===tid))||(tn&&norm(t.name)===tn));
 const linkedTeams=(db.teams||[]).filter(isLinkedTeam);
 const inLinkedTeam=cands.find(p=>linkedTeams.some(t=>t.roster.includes(p.id)));
 if(inLinkedTeam)return inLinkedTeam;
 // the linked team is not on this device (yet) or the link names no team: a single same-name player is the only safe guess
 if(!linkedTeams.length&&cands.length===1)return cands[0];
 return null;
}

/* One line per team: what the account is THERE (Team Admin of A, Scorer for B). */
export function teamCapacities(db,rows,roles){
 const isTA=(roles||[]).includes('team_admin');
 const typed=(rows||[]).some(r=>r.role);
 return (rows||[]).map(r=>{
  const t=teamForId(db,r.id);if(!t)return null;
  const admin=typed?r.role==='team_admin':isTA;           // old database: role is global, so fall back to it
  return {team:t,capacity:admin&&isTA?'team_admin':'scorer'};
 }).filter(Boolean);
}

/* Players a Team Admin could pick as "this is me": the rosters of the teams they manage. */
export function selfLinkChoices(db,adminIds){
 const out=[];
 for(const id of adminIds||[]){const t=teamForId(db,id);if(!t)continue;
  for(const pid of t.roster){const p=db.players.find(x=>x.id===pid);if(p)out.push({team:t,player:p})}}
 return out;
}
