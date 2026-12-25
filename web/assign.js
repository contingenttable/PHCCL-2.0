import {friendlyErr} from './util.js';
/* assign.js — "one assigned scorer per match" (pure functions: no network, no DOM, so they can be tested).

   The creator registers a match with the server and names ONE scorer (migration 010).  The server then lets only that
   account publish that match, from one device at a time.  This file holds the client side of that idea:
     buildSetup        what the scorer's device needs to open the match (teams, squads, overs, rules)
     applyAssignment   turn an assigned-match row into a local match with the SAME id
     classify          server error text → what the screen should do about it
     mayAssignOthers   who sees the "Who will score?" picker */
import {team,player,match,normalized} from './engine.js';

const clip=(s,n)=>String(s??'').trim().replace(/\s+/g,' ').slice(0,n);

/* Which server message is this?  The page reacts differently to each. */
export function classify(err){
 const m=String(err?.message||err||'');
 if(/Could not find the function|schema cache|PGRST202/i.test(m))return {kind:'missing-migration',text:'A database update is needed — ask the administrator to apply the latest update first'};
 if(/Another device is scoring/i.test(m))return {kind:'other-device',text:m};
 if(/no assigned scorer/i.test(m))return {kind:'unassigned',text:'This match has no assigned scorer yet — the match creator or an Admin must assign one'};
 if(/not the assigned scorer/i.test(m))return {kind:'not-assigned',text:'This match is assigned to a different scorer. You can watch it, but only the assigned scorer can score it'};
 if(/final and locked|result is final/i.test(m))return {kind:'final',text:'The result is final. Ask an Admin or the Team Admin to re-open the match to correct it'};
 if(/cancelled/i.test(m))return {kind:'cancelled',text:'This match was cancelled by an Admin'};
 if(/not a scorer|Scorer role required/i.test(m))return {kind:'no-role',text:'Your account is not a Scorer — ask an Admin to grant the role'};
 if(/already registered/i.test(m))return {kind:'already',text:'This match already has an assigned scorer'};
 return {kind:'other',text:friendlyErr(m)||'Something went wrong'};
}
/* Kinds after which this device must stop broadcasting the match. */
export const stopsBroadcast=kind=>['other-device','not-assigned','final','cancelled','no-role','unassigned'].includes(kind);

/* Admin and Team Admin may name someone else; a plain Scorer only ever scores their own match. */
export const mayAssignOthers=roles=>(roles||[]).some(r=>['admin','super_admin','team_admin'].includes(r));

/* Names plus stable ids, same order. Ball events point at player ids, so a second device must know each player by the same id. */
const squadOf=(db,t)=>{const ps=(t.roster||[]).map(pid=>db.players.find(p=>p.id===pid)).filter(p=>p&&clip(p.name,60)).slice(0,30);return {players:ps.map(p=>clip(p.name,60)),playerIds:ps.map(p=>p.id)}};

/* What the scorer's device needs. Public-safe: no photos, no e-mails. */
export function buildSetup(db,m){
 const side=id=>{const t=db.teams.find(x=>x.id===id);if(!t)return null;
  return {id:t.id,cloudId:t.cloudId||'',name:clip(t.name,60),...squadOf(db,t)}};
 const first=side(m.innings?.[0]?.batting||m.teamA),second=side(m.innings?.[0]?.bowling||m.teamB);
 if(!first||!second)throw Error('Match teams are missing');
 const tour=db.tournaments?.find(t=>t.id===m.tournamentId);
 return {v:1,teamIds:[...new Set([first.id,first.cloudId,second.id,second.cloudId].filter(Boolean))],
  battingFirst:first,bowlingFirst:second,overs:m.overs,rules:{...m.rules},
  venue:clip(m.venue,80),tournament:clip(tour?.name,80),toss:m.toss?{winner:m.toss.winner===first.id?'first':'second',elected:m.toss.elected}:null,
  scheduledAt:m.scheduledAt||''};
}
export const matchTitle=(db,m)=>{const a=db.teams.find(t=>t.id===m.teamA)?.name||'?',b=db.teams.find(t=>t.id===m.teamB)?.name||'?';return `${a} v ${b}`};

/* Is this player already part of a squad or a match here? Then the id must stay as it is. */
const used=(db,id)=>db.teams.some(t=>(t.roster||[]).includes(id))||JSON.stringify(db.matches||[]).includes(JSON.stringify(id));
/* Find the team on this device (same cloud id, same id, or same name) or create it with the squad from the setup. */
function localTeam(db,s){
 let t=db.teams.find(x=>(s.cloudId&&x.cloudId===s.cloudId)||x.id===s.id)||db.teams.find(x=>normalized(x.name)===normalized(s.name));
 if(!t){t=team(db,s.name,[])}
 (s.players||[]).forEach((n,k)=>{
  const want=String(s.playerIds?.[k]||''),known=want&&db.players.find(p=>p.id===want);
  const here=t.roster.map(id=>db.players.find(p=>p.id===id)).find(p=>p&&normalized(p.name)===normalized(n));
  let pid=known?.id||here?.id;
  if(!pid){pid=player(db,n,t.id);const p=db.players.find(x=>x.id===pid);if(want&&!t.roster.includes(pid)&&!used(db,pid)){p.id=want;pid=want}}
  if(!t.roster.includes(pid))t.roster.push(pid);
 });
 return t;
}

/* Open an assigned match on THIS device. Same match id as the server's, so every publish lands on the right row.
   Returns the local match (existing one if this device already has it). Throws on a row without usable setup. */
export function applyAssignment(db,row,me=''){
 const id=String(row?.match_id||'');
 if(!/^[0-9a-f-]{36}$/i.test(id))throw Error('Invalid match id');
 const have=db.matches.find(m=>m.id===id);
 if(have){if(me)have.scorerEmail=me;return have}
 const su=row.setup||{};
 if(!su.battingFirst||!su.bowlingFirst)throw Error('This match was registered without team details — ask the creator to register it again');
 const a=localTeam(db,su.battingFirst),b=localTeam(db,su.bowlingFirst);
 const overs=Number(su.overs||row.overs||10);
 const m=match(db,a.id,b.id,overs,su.rules&&typeof su.rules==='object'?su.rules:{});
 m.id=id;                                   // the server's id — NOT a fresh one
 if(su.sides&&su.sides.a){const homeFirst=su.sides.a===su.battingFirst.id;m.sides=homeFirst?{a:a.id,b:b.id}:{a:b.id,b:a.id}}else m.sides={a:a.id,b:b.id};
 if(su.venue)m.venue=clip(su.venue,80);
 if(su.toss)m.toss={winner:su.toss.winner==='first'?a.id:b.id,elected:su.toss.elected==='bowl'?'bowl':'bat'};
 if(su.scheduledAt)m.scheduledAt=su.scheduledAt;
 if(me)m.scorerEmail=me;
 return m;
}

/* May THIS device score this match? Server is the authority; this only saves a wasted tap. */
export function scoringBlock(m,me,roles){
 if(!m?.scorerEmail)return '';
 if((roles||[]).some(r=>r==='admin'||r==='super_admin'))return '';
 if(normalized(m.scorerEmail)===normalized(me||''))return '';
 return `This match is assigned to ${m.scorerEmail}. Only the assigned scorer can score it`;
}
