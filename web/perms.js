/* Team & player edit permissions (client side).
   Super Admin : may edit everything.
   Admin       : may create/edit/delete ANY team and edit ANY player (plus tournaments / fixtures / settings).

   Team Admin  : may edit ONLY the team(s) they own, and the players who belong to those teams.
   Scorer / Player / no role : view only.
   Device-PIN mode (no Supabase): the PIN holder is the owner → everything allowed.
   NOTE: this is a UI guard. Real enforcement needs shared server tables with RLS (see audit). */
import {S} from './state.js';
import {cloudReady,loggedIn,myRoles} from './cloud.js';

const owns=(ids,t)=>!!t&&(ids||[]).some(i=>i===t.id||i===t.cloudId);

const top=roles=>roles.includes('super_admin')||roles.includes('admin');
export const mayCreateTeam=roles=>top(roles);
export const mayEditTeam=(roles,ids,team)=>top(roles)||(roles.includes('team_admin')&&owns(ids,team));
export const mayEditPlayer=(roles,ids,teamsOfPlayer)=>top(roles)||(roles.includes('team_admin')&&(teamsOfPlayer||[]).some(t=>owns(ids,t)));
export const mayWipeData=roles=>roles.includes('super_admin');   // Load demo league, Erase all data AND Restore backup (it replaces everything)
/* Splitting a shared player rewrites the records of EVERY team he plays for, so a Team Admin may only do it when all of them are theirs. */
export const maySplitPlayer=(roles,ids,teamsOfPlayer)=>top(roles)||(roles.includes('team_admin')&&(teamsOfPlayer||[]).length>0&&(teamsOfPlayer||[]).every(t=>owns(ids,t)));

const open=()=>!cloudReady();                       // PIN mode
const ctx=()=>({roles:loggedIn()?myRoles():[],ids:S.myTeamIds||[]});
export const canCreateTeam=()=>open()||mayCreateTeam(ctx().roles);
export const canEditTeam=t=>open()||mayEditTeam(ctx().roles,ctx().ids,t);
export const canEditPlayer=pid=>open()||mayEditPlayer(ctx().roles,ctx().ids,S.db.teams.filter(t=>t.roster.includes(pid)));
export const canWipeData=()=>open()||mayWipeData(ctx().roles);
export const canSplitPlayer=pid=>open()||maySplitPlayer(ctx().roles,ctx().ids,S.db.teams.filter(t=>t.roster.includes(pid)));
