/* Player directory (Teams tab): league pulse, spotlight leaders, search + team/role filters, 5 sort keys, grid / list views.
   Pure render function — all state lives in S.ui (playerQ, playerTeam, playerRole, playerSort, playerView). */
import {esc,icon,fx} from './util.js';
import {S} from './state.js';
import {careerFor} from './insights.js';
import {tabs,av} from './ui.js';

const hue=s=>[...s].reduce((h,c)=>(h*31+c.charCodeAt(0))%360,0);
export const ROLES=['Batter','Bowler','All-rounder','Wicketkeeper','Player'];
const roleIcon=r=>/keep/i.test(r)?'check':/all/i.test(r)?'zap':/bowl/i.test(r)?'ball':/bat/i.test(r)?'bat':'users';
/* Declared role wins; otherwise infer from what the player has actually done. */
export const roleOf=(p,r)=>p.role||(!r||r.balls+r.bowlingBalls===0?'Player':(r.bowlingBalls>0&&r.balls>0&&r.wickets>0&&r.runs>=20)?'All-rounder':r.bowlingBalls>r.balls?'Bowler':'Batter');
const SORTS={name:'A–Z',runs:'Runs',wkts:'Wickets',mvp:'MVP',mat:'Matches'};

export function playerDirectory(){
 const db=S.db,q=(S.ui.playerQ||'').trim().toLowerCase(),tf=S.ui.playerTeam||'all',rf=S.ui.playerRole||'all',sort=SORTS[S.ui.playerSort]?S.ui.playerSort:'name',view=S.ui.playerView==='list'?'list':'grid';
 const cr=careerFor(db),by=Object.fromEntries(cr.map(r=>[r.id,r]));
 const teamsOf=p=>db.teams.filter(t=>t.roster.includes(p.id));
 const val={runs:p=>by[p.id]?.runs||0,wkts:p=>by[p.id]?.wickets||0,mvp:p=>by[p.id]?.mvp||0,mat:p=>by[p.id]?.matches||0};
 const rows=db.players.map(p=>({p,r:by[p.id],ts:teamsOf(p),role:roleOf(p,by[p.id])}));
 const mQ=x=>!q||x.p.name.toLowerCase().includes(q)||(x.p.nickName||'').toLowerCase().includes(q)||x.ts.some(t=>t.name.toLowerCase().includes(q))||x.role.toLowerCase().includes(q);
 const mT=x=>tf==='all'||(tf==='none'?!x.ts.length:x.ts.some(t=>t.id===tf));
 const mR=x=>rf==='all'||x.role===rf;
 const shown=rows.filter(x=>mQ(x)&&mT(x)&&mR(x)).sort((a,b)=>sort==='name'?a.p.name.localeCompare(b.p.name):(val[sort](b.p)-val[sort](a.p))||a.p.name.localeCompare(b.p.name));
 const top=k=>Math.max(0,...db.players.map(p=>val[k](p))),tops={runs:top('runs'),wkts:top('wkts'),mvp:top('mvp')};
 const noTeam=rows.filter(x=>!x.ts.length).length,live=rows.filter(x=>(x.r?.matches||0)>0).length;
 const totRuns=cr.reduce((s,r)=>s+r.runs,0),totWk=cr.reduce((s,r)=>s+r.wickets,0);

 /* league pulse */
 const pulse=[['Players',db.players.length,'users'],['Teams',db.teams.length,'users'],['Have played',live,'check'],['Runs scored',totRuns.toLocaleString(),'bat'],['Wickets',totWk,'ball']]
  .map(([l,v,i])=>`<div class="dp-k"><span>${icon(i)}</span><b>${esc(String(v))}</b><small>${esc(l)}</small></div>`).join('');

 /* spotlight: one leader per category (only when someone has actually scored / taken / earned something) */
 const lead=(k,label,unit,ic)=>{if(tops[k]<=0)return'';const x=rows.filter(y=>val[k](y.p)===tops[k]).sort((a,b)=>a.p.name.localeCompare(b.p.name))[0];
  return `<a class="dp-spot" href="#/player/${esc(x.p.id)}" style="--h:${hue(x.p.name)}"><span class="dp-spot-k">${icon(ic)}${esc(label)}</span>${av(x.p.id,'lg')}<span class="dp-spot-n"><b>${esc(x.p.name)}</b><small>${esc(x.ts[0]?.name||'No team')}</small></span><strong>${val[k](x.p).toLocaleString()}<em>${esc(unit)}</em></strong></a>`};
 const spot=[lead('runs','Orange cap','runs','bat'),lead('wkts','Purple cap','wkts','ball'),lead('mvp','MVP','pts','award')].join('');

 /* filters */
 const chip=(v,l,n)=>`<button type="button" class="pchip${tf===v?' on':''}" data-act="pfilt" data-v="${esc(v)}" aria-pressed="${tf===v}">${esc(l)}<b>${n}</b></button>`;
 const teamChips=chip('all','All players',db.players.length)+db.teams.map(t=>chip(t.id,t.name,rows.filter(x=>x.ts.some(y=>y.id===t.id)).length)).join('')+(noTeam?chip('none','No team',noTeam):'');
 const roleCount=r=>rows.filter(x=>x.role===r).length;
 const roleChips=['all',...ROLES.filter(r=>roleCount(r))].map(r=>`<button type="button" class="rchip${rf===r?' on':''}" data-act="prole" data-v="${esc(r)}" aria-pressed="${rf===r}">${r==='all'?'':icon(roleIcon(r))}${r==='all'?'Any role':esc(r)}</button>`).join('');
 const filtered=q||tf!=='all'||rf!=='all';

 /* cards */
 const medal=i=>sort==='name'||i>2?'':` medal m${i+1}`;
 const metric=x=>{const r=x.r;if(!r||!r.matches)return'';
  const avg=r.outs?fx(r.runs/r.outs,1):(r.runs?'n/o':'—'),sr=r.balls?fx(r.runs*100/r.balls,0):'—',eco=r.bowlingBalls?fx(r.bowlingRuns*6/r.bowlingBalls,1):'—';
  return {avg,sr,eco}};
 const bar=(x)=>{if(sort==='name'||!tops[sort==='mat'?'runs':sort])return'';const v=val[sort](x.p),max=sort==='mat'?Math.max(1,...db.players.map(p=>val.mat(p))):tops[sort];return `<i class="pcd-bar" style="--w:${Math.max(3,Math.round(v/max*100))}%"></i>`};
 const tagsOf=x=>[x.p.designation?`<span class="chip chip-xs gold">${esc(x.p.designation)}</span>`:'',
  x.r&&tops.runs>0&&x.r.runs===tops.runs?`<span class="chip chip-xs gold">${icon('bat','chip-sm-ic')}Top scorer</span>`:'',
  x.r&&tops.wkts>0&&x.r.wickets===tops.wkts?`<span class="chip chip-xs gold">${icon('ball','chip-sm-ic')}Top wickets</span>`:''].join('');
 const card=(x,i)=>{const {p,r,ts,role}=x,played=r&&r.matches>0,m=metric(x),h=hue(p.name);
  const team=`<span class="pcd-t"><i></i>${esc(ts[0]?.name||'No team')}${ts.length>1?` <em>+${ts.length-1}</em>`:''}</span>`;
  const stats=played?`<div class="pcd-s"><span><b>${r.matches}</b><small>Mat</small></span><span><b>${r.runs}</b><small>Runs</small></span><span><b>${r.wickets}</b><small>Wkts</small></span></div><div class="pcd-m"><span>Avg <b>${m.avg}</b></span><span>SR <b>${m.sr}</b></span><span>Eco <b>${m.eco}</b></span></div>`:`<div class="pcd-new">${icon('clock','chip-sm-ic')}Yet to play a match</div>`;
  return `<a class="pcd${medal(i)}" href="#/player/${esc(p.id)}" style="--h:${h}" aria-label="${esc(p.name)}, ${esc(role)}, ${esc(ts[0]?.name||'no team')}">
   ${sort!=='name'?`<em class="pcd-rank">${i+1}</em>`:''}
   <div class="pcd-h">${av(p.id,'lg')}<div class="pcd-id"><b class="pcd-n">${esc(p.name)}${p.nickName?` <small class="pcd-nick">“${esc(p.nickName)}”</small>`:''}</b>${team}</div>${icon('next','pcd-go')}</div>
   <div class="pcd-tags"><span class="chip chip-xs role">${icon(roleIcon(role),'chip-sm-ic')}${esc(role)}</span>${tagsOf(x)}</div>
   ${stats}${bar(x)}</a>`};
 const li=(x,i)=>{const {p,r,ts,role}=x,played=r&&r.matches>0;
  return `<a class="pli${medal(i)}" href="#/player/${esc(p.id)}" style="--h:${hue(p.name)}"><span class="pli-n">${sort==='name'?'':i+1}</span>${av(p.id,'md')}<span class="pli-id"><b>${esc(p.name)}</b><small><i></i>${esc(ts[0]?.name||'No team')}${ts.length>1?` +${ts.length-1}`:''} · ${esc(role)}</small></span>
   <span class="pli-s pli-x${sort==='mat'?' on':''}"><b>${played?r.matches:'—'}</b><small>Mat</small></span><span class="pli-s${sort==='runs'?' on':''}"><b>${played?r.runs:'—'}</b><small>Runs</small></span><span class="pli-s${sort==='wkts'?' on':''}"><b>${played?r.wickets:'—'}</b><small>Wkts</small></span><span class="pli-s pli-x${sort==='mvp'?' on':''}"><b>${played?fx(r.mvp,0):'—'}</b><small>MVP</small></span>${icon('next','pcd-go')}</a>`};
 const body=!db.players.length?`<div class="card emptycard"><div class="eic">${icon('users')}</div><h3>No players yet</h3><p class="muted">Add players to a team and they will appear here.</p></div>`
  :!shown.length?`<div class="card emptycard"><div class="eic">${icon('search')}</div><h3>No players match</h3><p class="muted">Try a different name, team or role.</p><div class="row c"><button class="btn" data-act="pclear">Clear filters</button></div></div>`
  :view==='list'?`<div class="pdir-list" role="list">${shown.map(li).join('')}</div>`:`<div class="pdir-grid">${shown.map(card).join('')}</div>`;

 const viewSw=`<div class="seg pview" role="group" aria-label="Layout"><button type="button" class="${view==='grid'?'on':''}" data-act="pview" data-v="grid" aria-pressed="${view==='grid'}" aria-label="Card view">${icon('list')}Cards</button><button type="button" class="${view==='list'?'on':''}" data-act="pview" data-v="list" aria-pressed="${view==='list'}" aria-label="List view">${icon('sliders')}List</button></div>`;
 return `<section class="pdir"><div class="pdir-top"><div><span class="eyebrow">Everyone in the league</span><h2>Player directory <span class="chip chip-xs">${shown.length}${shown.length!==db.players.length?` / ${db.players.length}`:''}</span></h2></div>
  <label class="pdir-search">${icon('search')}<input class="search" data-input="playerQ" type="search" placeholder="Search name, nickname, team or role" value="${esc(S.ui.playerQ||'')}" aria-label="Search players" maxlength="60" autocomplete="off"></label></div>
  ${db.players.length?`<div class="dp-pulse">${pulse}</div>${spot?`<div class="dp-spots">${spot}</div>`:''}`:''}
  <div class="pdir-tools"><div class="pchips" role="group" aria-label="Filter by team">${teamChips}</div></div>
  <div class="pdir-tools"><div class="pchips" role="group" aria-label="Filter by role">${roleChips}</div><div class="pdir-ctl">${tabs(Object.entries(SORTS),sort,'psort')}${viewSw}</div></div>
  ${filtered?`<div class="pdir-found" role="status">Showing <b>${shown.length}</b> of ${db.players.length} players <button type="button" class="linkbtn" data-act="pclear">Clear filters</button></div>`:''}
  ${body}</section>`;
}
