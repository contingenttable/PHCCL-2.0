/* Team & player edit permissions (client side).
   Super Admin : may edit everything.
   Admin       : may create/edit/delete ANY team and edit ANY player (plus tournaments / fixtures / settings).

   Team Admin  : may edit ONLY the team(s) they are TEAM ADMIN of (not teams they merely score for), and the players of those teams.
                 They may also link a login to a player of their own team — themselves included (a Team Admin is often a player too).
   Scorer / Player / no role : view only.
   Roles are global but team rights are per team: `ids` below are the teams the account is Team Admin of (S.myAdminTeamIds).
   Before migration 008 the database cannot say which is which, so S.myAdminTeamIds stays unset and every assigned team counts.
   Device-PIN mode (no Supabase): the PIN holder is the owner → everything allowed.
   NOTE: this is a UI guard. Real enforcement needs shared server tables with RLS (see audit). */
import {S} from './state.js';
import {xiLocked} from './xi.js';
import {cloudReady,loggedIn,myRoles,isAdmin,isScorerRole,myEmail} from './cloud.js';
import {scoringBlock} from './assign.js';
import {clampPerms} from './qm-config.js';
import {isFinal} from './engine.js';
import {editBlock} from './ball-edit.js';

const owns=(ids,t)=>!!t&&(ids||[]).some(i=>i===t.id||i===t.cloudId);

const top=roles=>roles.includes('super_admin')||roles.includes('admin');
export const mayCreateTeam=roles=>top(roles);
export const mayEditTeam=(roles,ids,team)=>top(roles)||(roles.includes('team_admin')&&owns(ids,team));
export const mayEditPlayer=(roles,ids,teamsOfPlayer)=>top(roles)||(roles.includes('team_admin')&&(teamsOfPlayer||[]).length>0&&(teamsOfPlayer||[]).every(t=>owns(ids,t)));
export const mayWipeData=roles=>roles.includes('super_admin');   // Load demo league, Erase all data AND Restore backup (it replaces everything)
/* Splitting a shared player rewrites the records of EVERY team he plays for, so a Team Admin may only do it when all of them are theirs. */
/* Release / de-assign a player from a team: Super Admin + Admin any team, Team Admin only the team(s) they manage.
   Overriding a live-match lock (force) is Super Admin only. */
export const mayReleasePlayer=(roles,ids,team)=>top(roles)||(roles.includes('team_admin')&&owns(ids,team));
export const mayForceRelease=roles=>roles.includes('super_admin');
export const maySplitPlayer=(roles,ids,teamsOfPlayer)=>top(roles)||(roles.includes('team_admin')&&(teamsOfPlayer||[]).length>0&&(teamsOfPlayer||[]).every(t=>owns(ids,t)));

const open=()=>!cloudReady();                       // PIN mode
const ctx=()=>({roles:loggedIn()?myRoles():[],ids:S.myAdminTeamIds||S.myTeamIds||[]});
export const canCreateTeam=()=>open()||mayCreateTeam(ctx().roles);
export const canEditTeam=t=>open()||mayEditTeam(ctx().roles,ctx().ids,t);
export const canEditPlayer=pid=>open()||mayEditPlayer(ctx().roles,ctx().ids,S.db.teams.filter(t=>t.roster.includes(pid)));
export const canWipeData=()=>open()||mayWipeData(ctx().roles);
/* Link a login to a player: admins any player; a Team Admin only through a team they manage (the database re-checks this).
   Returns the team to link on ({} for a free player an admin links), or null when not allowed. */
export const linkTeamFor=(roles,ids,teamsOfPlayer)=>{const ts=teamsOfPlayer||[];const t=ts.find(x=>mayEditTeam(roles,ids,x));return t||(top(roles)?{}:null)};
export const canLinkPlayer=pid=>cloudReady()&&loggedIn()&&!!linkTeamFor(ctx().roles,ctx().ids,S.db.teams.filter(t=>t.roster.includes(pid)));
export const linkTeamOf=pid=>linkTeamFor(ctx().roles,ctx().ids,S.db.teams.filter(t=>t.roster.includes(pid)));
/* Playing XI: admins any time; a Team Admin only for their own team and only until the match has started. */
export const mayDeclareXi=(roles,ids,team,locked)=>top(roles)||(roles.includes('team_admin')&&owns(ids,team)&&!locked);
export const canDeclareXi=(team,f)=>open()||mayDeclareXi(ctx().roles,ctx().ids,team,xiLocked(f));
export const canSplitPlayer=pid=>open()||maySplitPlayer(ctx().roles,ctx().ids,S.db.teams.filter(t=>t.roster.includes(pid)));
export const canReleasePlayer=t=>open()||mayReleasePlayer(ctx().roles,ctx().ids,t);
export const canForceRelease=()=>open()||mayForceRelease(ctx().roles);
/* Broadcast Studio: anyone who may score. The database re-checks that it is this match's scorer, its coordinator or an Admin. */
export const canBroadcast=()=>open()||ctx().roles.some(r=>['super_admin','admin','team_admin','scorer'].includes(r));
/* The score API is public and read-only; this only decides who is shown the page about it. It needs the cloud, so a PIN-only device has none. */
export const canSeeApi=()=>cloudReady()&&loggedIn()&&isAdmin();

/* Correcting an earlier ball: '' or the reason why not. The match setting "Edit past balls" (never above the league's ceiling) decides for the scorer; Admins may always. */
export function fixBlock(m,ix,eventId){
 if(!open()&&!(loggedIn()&&isScorerRole()))return 'Only the scorer of this match can correct a ball';
 const blk=open()?'':scoringBlock(m,myEmail(),ctx().roles);if(blk)return blk;
 if(m.parentId&&isFinal(m))return 'The Super Over is finished';
 return editBlock(m,ix,eventId,{perm:clampPerms(m.permissions||{},S.settings?.perm_ceiling||null).editPastBalls,admin:open()||isAdmin()});
}
/* The person who is scoring this match, when that is somebody else */
export const otherScorer=m=>!open()&&m.scorerEmail&&String(m.scorerEmail).toLowerCase()!==String(myEmail()||'').toLowerCase()?String(m.scorerEmail).split('@')[0]:'';
