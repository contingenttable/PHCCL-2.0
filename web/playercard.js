/* Shared player card — the ONE player tile used by the Teams-tab Player directory AND each team's Squad tab,
   so a player looks identical everywhere. Pure render functions; every dynamic value is escaped. */
import {esc,icon,fx} from './util.js';
import {av} from './ui.js';

export const hue=s=>[...s].reduce((h,c)=>(h*31+c.charCodeAt(0))%360,0);
export const ROLES=['Batter','Bowler','All-rounder','Wicketkeeper','Player'];
export const roleIcon=r=>/keep/i.test(r)?'check':/all/i.test(r)?'zap':/bowl/i.test(r)?'ball':/bat/i.test(r)?'bat':'users';
/* Declared role wins; otherwise infer from what the player has actually done. */
export const roleOf=(p,r)=>p.role||(!r||r.balls+r.bowlingBalls===0?'Player':(r.bowlingBalls>0&&r.balls>0&&r.wickets>0&&r.runs>=20)?'All-rounder':r.bowlingBalls>r.balls?'Bowler':'Batter');

/* One row of card data for a player: {p, r(career), ts(teams), role}. */
export const cardRow=(db,p,by)=>({p,r:by[p.id],ts:db.teams.filter(t=>t.roster.includes(p.id)),role:roleOf(p,by[p.id])});

export const metric=x=>{const r=x.r;if(!r||!r.matches)return null;
 return {avg:r.outs?fx(r.runs/r.outs,1):(r.runs?'n/o':'—'),sr:r.balls?fx(r.runs*100/r.balls,0):'—',eco:r.bowlingBalls?fx(r.bowlingRuns*6/r.bowlingBalls,1):'—'}};

/* opts: i (position), rank (show #n + medals), sort/val/tops/max (progress bar vs the league leader), team (squad context: hide team line) */
export function playerCard(x,{i=0,rank=false,bar='',tops={}}={}){
 const {p,r,ts,role}=x,played=r&&r.matches>0,m=metric(x),h=hue(p.name);
 const medal=rank&&i<3?` medal m${i+1}`:'';
 const tags=[p.designation?`<span class="chip chip-xs gold">${esc(p.designation)}</span>`:'',
  r&&tops.runs>0&&r.runs===tops.runs?`<span class="chip chip-xs gold">${icon('bat','chip-sm-ic')}Top scorer</span>`:'',
  r&&tops.wkts>0&&r.wickets===tops.wkts?`<span class="chip chip-xs gold">${icon('ball','chip-sm-ic')}Top wickets</span>`:''].join('');
 const team=`<span class="pcd-t"><i></i>${esc(ts[0]?.name||'No team')}${ts.length>1?` <em>+${ts.length-1}</em>`:''}</span>`;
 const stats=played?`<div class="pcd-s"><span><b>${r.matches}</b><small>Mat</small></span><span><b>${r.runs}</b><small>Runs</small></span><span><b>${r.wickets}</b><small>Wkts</small></span></div><div class="pcd-m"><span>Avg <b>${m.avg}</b></span><span>SR <b>${m.sr}</b></span><span>Eco <b>${m.eco}</b></span></div>`:`<div class="pcd-new">${icon('clock','chip-sm-ic')}Yet to play a match</div>`;
 return `<a class="pcd${medal}" href="#/player/${esc(p.id)}" style="--h:${h}" aria-label="${esc(p.name)}, ${esc(role)}, ${esc(ts[0]?.name||'no team')}">
   ${rank?`<em class="pcd-rank">${i+1}</em>`:''}
   <div class="pcd-h">${av(p.id,'lg')}<div class="pcd-id"><b class="pcd-n">${esc(p.name)}${p.nickName?` <small class="pcd-nick">“${esc(p.nickName)}”</small>`:''}</b>${team}</div>${icon('next','pcd-go')}</div>
   <div class="pcd-tags"><span class="chip chip-xs role">${icon(roleIcon(role),'chip-sm-ic')}${esc(role)}</span>${tags}</div>
   ${stats}${bar}</a>`;
}
