/* qm-toss.js — Smart Toss (pure functions: no DOM, no network).

   Sides: 'a' = Team A = the HOME team, 'b' = Team B = the visitor. They are fixed when the match is created (m.sides) and never
   change when the toss swaps who bats first. The server (migration 011) owns the coin; this file only reads what it decided and
   applies it to the local match. */
import {countdown,clock} from './qm-time.js';

export const TOSS_DEFAULTS=Object.freeze({open_min:30,grace_min:0,caller:'visitor',policy:'virtual_flip',elect_min:10});
export const POLICIES=[['virtual_flip','Virtual coin flip'],['home_bats','Home team bats first'],['visitor_bats','Visiting team bats first']];
export const CALLERS=[['visitor','Visiting captain calls'],['home','Home captain calls'],['either','Either captain']];
export const WINDOWS=[[0,'Opens at the start'],[15,'15 min before'],[30,'30 min before'],[60,'1 hour before'],[180,'3 hours before'],[1440,'24 hours before']];

export const sidesOf=m=>m.sides&&m.sides.a&&m.sides.b?m.sides:{a:m.teamA,b:m.teamB};
export const sideOfTeam=(m,teamId)=>{const s=sidesOf(m);return s.a===teamId?'a':s.b===teamId?'b':''};
const ballsBowled=m=>(m.innings||[]).some(i=>(i.events||[]).some(e=>e.type==='ball'));

/* Server toss row (jsonb from phccl_match_toss_get) → local m.toss. Returns null while nothing is decided. */
export function tossFromServer(row,m){
 if(!row||!['done_manual','done_remote','auto'].includes(row.state)||!row.winner_side||!row.elected)return null;
 const s=sidesOf(m);
 return {winner:s[row.winner_side],elected:row.elected,mode:row.state==='done_manual'?'manual':row.state==='done_remote'?'remote':'auto',
  policy:row.policy||'',at:row.decided_at||'',side:row.winner_side,note:row.note||'',coin:row.coin||'',call:row.call||''};
}

/* Make the local match reflect the toss: the team that bats first goes to teamA / innings 0. Refuses once a ball is bowled. */
export function applyToss(m,toss){
 if(!toss)return m;
 if(ballsBowled(m)){
  if(m.toss&&m.toss.winner===toss.winner&&m.toss.elected===toss.elected)return m;     // already applied, nothing to do
  throw Error('The toss cannot change after the first ball');
 }
 const s=sidesOf(m);m.sides={a:s.a,b:s.b};
 if(![s.a,s.b].includes(toss.winner))throw Error('The toss winner is not one of the teams');
 const other=toss.winner===s.a?s.b:s.a,first=toss.elected==='bat'?toss.winner:other,second=first===toss.winner?other:toss.winner;
 m.teamA=first;m.teamB=second;
 const inn=m.innings?.[0];if(inn){inn.batting=first;inn.bowling=second}
 m.toss={...toss};
 return m;
}

/* What the match header should say. Names come from the caller so this stays pure. */
export function tossLine(m,nameOf){
 const t=m.toss;if(!t)return 'Toss pending';
 const w=nameOf(t.winner),el=t.elected==='bat'?'bat':'bowl';
 return t.mode==='auto'?`Auto-toss: ${w} to ${el}`:`${w} won the toss and chose to ${el}`;
}

/* The UI state of a server toss row at time `now` (ms). Drives the pill, the coin and the copy. */
export function tossView(row,now=Date.now(),names={a:'Team A',b:'Team B'}){
 if(!row)return {key:'none',label:'Toss not set up',tone:'dim',sub:'',action:''};
 const opens=row.opens_at?new Date(row.opens_at).getTime():null,closes=row.closes_at?new Date(row.closes_at).getTime():null;
 const win=row.winner_side?names[row.winner_side]:'';
 const el=row.elected==='bat'?'bat':'bowl';
 switch(row.state){
  case 'voided':return {key:'voided',label:'Toss voided',tone:'danger',sub:row.note||'',action:''};
  case 'done_manual':return {key:'done',label:'Toss completed',tone:'acc',sub:`${win} won · chose to ${el}`,action:'',badge:'In person'};
  case 'done_remote':return {key:'done',label:'Toss completed',tone:'acc',sub:`${win} won · chose to ${el}`,action:'',badge:'Remote'};
  case 'auto':return {key:'auto',label:'Auto-toss executed',tone:'info',sub:`${win} to ${el}`+(row.note?` — ${row.note}`:''),action:'',badge:'Auto'};
  default:
   if(row.winner_side&&!row.elected){
    const dl=row.elect_deadline?new Date(row.elect_deadline).getTime()-now:null;
    return {key:'choosing',label:'Waiting for the winner',tone:'warn',sub:`${win} won the toss — bat or bowl?`+(dl!==null?` · ${clock(dl)} left`:''),action:'choose'};
   }
   if(opens!==null&&now<opens){const c=countdown(row.opens_at,now);return {key:'not_open',label:'Toss opens soon',tone:'dim',sub:c.text.replace('Starts in','Opens in'),action:''}}
   if(closes!==null&&now>closes)return {key:'overdue',label:'Toss window closed',tone:'warn',sub:'Auto-toss runs the next time the match is opened',action:'resolve'};
   return {key:'pending',label:'Toss pending',tone:'warn',sub:closes!==null?`Closes ${countdown(row.closes_at,now).text.replace('Starts in','in').replace('Started','').trim()||'at the start'}`:'No deadline',action:'toss'};
 }
}

/* Which captain may flip, given the league rule */
export const mayCall=(caller,side)=>caller==='either'||(caller==='home'&&side==='a')||(caller==='visitor'&&side==='b');

/* In-person toss on a device with no server (device-PIN mode): the scorer taps who won and what they chose. Never automatic. */
export function localToss(m,winnerSide,elected){
 if(!['a','b'].includes(winnerSide)||!['bat','bowl'].includes(elected))throw Error('Choose the winner and bat or bowl');
 const s=sidesOf(m);
 return applyToss(m,{winner:s[winnerSide],elected,mode:'manual',policy:'',at:new Date().toISOString(),side:winnerSide,note:'',coin:'',call:''});
}

/* Public link the Coordinator shares with a captain (hash route, works with the static host). */
export const tossLinkUrl=(origin,token)=>`${String(origin).replace(/#.*$/,'')}#/v/toss/${token}`;
export const inviteLinkUrl=(origin,token)=>`${String(origin).replace(/#.*$/,'')}#/v/score-invite/${token}`;
export const tokenFromHash=(hash,kind)=>{const m=String(hash||'').match(new RegExp(`^#?/v/${kind}/([0-9a-f]{48})$`));return m?m[1]:''};
