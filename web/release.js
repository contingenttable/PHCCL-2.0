/* Release Desk — engine. Release / de-assign a player from a team's squad.
   Pure functions: no DOM, no network. The UI lives in release-ui.js, permissions in perms.js.

   Rules
   - Releasing only removes the player from ONE team's roster. The player record, photo, profile and ALL career stats stay,
     so scorecards never show "—" and the player can be signed again by any team (he shows up as a "Free player").
   - Every release writes a history row to db.releases (snapshot of name, team, reason, designation, who, when).
   - A player who is mid-innings in an unfinished match of that team is LOCKED. Team Admin cannot release him; Super Admin can force it.
   - Upcoming matches / fixtures only produce a warning (the squad is read at match time).
   - Restore (undo) puts the player back into the same team and brings back the Captain / Vice-Captain tag. */
import {uid,teamsOf} from './engine.js';

export const REASONS=[
 ['left','Left the club'],
 ['transfer','Transfer / moved teams'],
 ['inactive','Inactive / not available'],
 ['injury','Injured / long break'],
 ['discipline','Discipline'],
 ['other','Other']
];
const REASON_LABEL=Object.fromEntries(REASONS);
export const reasonLabel=k=>REASON_LABEL[k]||REASON_LABEL.other;

const isOpen=m=>m.status!=='completed'&&m.status!=='cancelled';
const touches=(e,id)=>e.strikerId===id||e.nonStrikerId===id||e.bowlerId===id||e.playerId===id||e.wicket?.playerId===id||e.wicket?.fielderId===id||e.wicket?.assistId===id;
const hasBalls=m=>m.innings.some(i=>i.events.some(e=>e.type==='ball'));

/* What will happen if this player leaves this team? */
export function releaseImpact(db,teamId,playerId){
 const t=db.teams.find(x=>x.id===teamId),p=db.players.find(x=>x.id===playerId);
 const out={ok:!!t&&!!p&&(t.roster||[]).includes(playerId),inTeam:!!t&&(t.roster||[]).includes(playerId),
  locked:[],upcoming:[],fixtures:0,matchesPlayed:0,otherTeams:0,hasLogin:!!p?.email,designation:p?.designation||'',willBeFree:false};
 if(!out.inTeam)return out;
 out.otherTeams=teamsOf(db,playerId).filter(x=>x.id!==teamId).length;
 out.willBeFree=out.otherTeams===0;
 for(const m of db.matches){
  const mine=m.teamA===teamId||m.teamB===teamId;
  if(m.innings.some(i=>i.events.some(e=>e.type==='ball'&&touches(e,playerId))))out.matchesPlayed++;
  if(!mine||!isOpen(m))continue;
  const inPlay=hasBalls(m)&&m.innings.some(i=>i.status==='live'&&(i.batting===teamId||i.bowling===teamId)&&(i.striker===playerId||i.nonStriker===playerId||i.bowler===playerId||i.events.some(e=>touches(e,playerId))));
  if(inPlay)out.locked.push({id:m.id,label:`${db.teams.find(x=>x.id===m.teamA)?.name||'?'} vs ${db.teams.find(x=>x.id===m.teamB)?.name||'?'}`});
  else if(!hasBalls(m))out.upcoming.push(m.id);
 }
 out.fixtures=(db.fixtures||[]).filter(f=>(f.home===teamId||f.away===teamId)&&!f.matchId&&f.status!=='completed'&&f.status!=='cancelled').length;
 return out;
}

/* Release ONE player. opts: {reason, note, by, byRole, force}. Returns the history row. */
export function releasePlayer(db,teamId,playerId,{reason='other',note='',by='',byRole='',force=false}={}){
 const t=db.teams.find(x=>x.id===teamId);if(!t)throw Error('Team not found');
 const p=db.players.find(x=>x.id===playerId);if(!p)throw Error('Player not found');
 if(!(t.roster||[]).includes(playerId))throw Error(`${p.name} is not in ${t.name}`);
 const im=releaseImpact(db,teamId,playerId);
 if(im.locked.length&&!force)throw Error(`${p.name} is in a live match (${im.locked[0].label}) — finish or pause the match first${im.locked.length>1?` (+${im.locked.length-1} more)`:''}`);
 if(!REASON_LABEL[reason])reason='other';
 const row={id:uid(),playerId,playerName:p.name,teamId,teamName:t.name,reason,note:String(note||'').trim().slice(0,200),
  designation:p.designation||'',by:String(by||'').slice(0,120),byRole:String(byRole||'').slice(0,20),forced:!!(force&&im.locked.length),
  matches:im.matchesPlayed,at:new Date().toISOString(),restoredAt:''};
 t.roster=t.roster.filter(x=>x!==playerId);
 if(p.designation&&im.willBeFree)p.designation='';   // a captain tag means nothing for a team-less player
 (db.releases??=[]).push(row);
 (db.audit??=[]).push({id:uid(),action:'release_player',playerId,teamId,reason:row.reason,note:row.note,at:row.at});
 return row;
}

/* Release several players in one go — all-or-nothing: if one is locked, nothing changes. */
export function releaseMany(db,teamId,playerIds,opts={}){
 const ids=[...new Set(playerIds)];if(!ids.length)throw Error('Select at least one player');
 if(!opts.force)for(const id of ids){const im=releaseImpact(db,teamId,id);if(im.locked.length)throw Error(`${db.players.find(x=>x.id===id)?.name||'A player'} is in a live match — nothing was released`)}
 return ids.map(id=>releasePlayer(db,teamId,id,opts));
}

/* Undo a release. Fails if the player has since joined another team (unless force — Super Admin). */
export function restoreRelease(db,releaseId,{force=false}={}){
 const r=(db.releases||[]).find(x=>x.id===releaseId);if(!r)throw Error('Release record not found');
 if(r.restoredAt)throw Error('Already restored');
 const t=db.teams.find(x=>x.id===r.teamId);if(!t)throw Error('The team no longer exists');
 const p=db.players.find(x=>x.id===r.playerId);if(!p)throw Error('The player record no longer exists');
 if((t.roster||[]).includes(p.id))throw Error(`${p.name} is already back in ${t.name}`);
 const elsewhere=teamsOf(db,p.id).filter(x=>x.id!==t.id);
 if(elsewhere.length&&!force)throw Error(`${p.name} now plays for ${elsewhere[0].name} — ask a Super Admin to restore him`);
 t.roster.push(p.id);
 if(r.designation&&!p.designation)p.designation=r.designation;
 r.restoredAt=new Date().toISOString();
 (db.audit??=[]).push({id:uid(),action:'restore_release',playerId:p.id,teamId:t.id,at:r.restoredAt});
 return r;
}

/* History, newest first. teamId '' = every team. */
export const releaseHistory=(db,teamId='',limit=50)=>(db.releases||[]).filter(r=>!teamId||r.teamId===teamId).slice().sort((a,b)=>b.at.localeCompare(a.at)).slice(0,limit);

/* Players with no team at all — the "free agent" pool that any Team Admin can sign from. */
export const freeAgents=db=>db.players.filter(p=>!teamsOf(db,p.id).length);
