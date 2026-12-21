/* Player directory (Teams tab): search, team filter and 5 sort keys.
   Pure render function — all state lives in S.ui (playerQ, playerTeam, playerRole, playerSort, playerView). */
import {esc,icon,fx} from './util.js';
import {S} from './state.js';
import {careerFor} from './insights.js';
import {tabs,av} from './ui.js';
import {hue,ROLES,roleIcon,roleOf,cardRow,playerCard,playerRow} from './playercard.js';
export {ROLES,roleOf};

const SORTS={name:'A–Z',runs:'Runs',wkts:'Wickets',mvp:'MVP',mat:'Matches'};

export function playerDirectory(){
 const db=S.db,q=(S.ui.playerQ||'').trim().toLowerCase(),tf=S.ui.playerTeam||'all',rf=S.ui.playerRole||'all',sort=SORTS[S.ui.playerSort]?S.ui.playerSort:'name',view=S.ui.playerView==='list'?'list':'grid';
 const cr=careerFor(db),by=Object.fromEntries(cr.map(r=>[r.id,r]));
 const val={runs:p=>by[p.id]?.runs||0,wkts:p=>by[p.id]?.wickets||0,mvp:p=>by[p.id]?.mvp||0,mat:p=>by[p.id]?.matches||0};
 const rows=db.players.map(p=>cardRow(db,p,by));
 const mQ=x=>!q||x.p.name.toLowerCase().includes(q)||(x.p.nickName||'').toLowerCase().includes(q)||x.ts.some(t=>t.name.toLowerCase().includes(q))||x.role.toLowerCase().includes(q);
 const mT=x=>tf==='all'||(tf==='none'?!x.ts.length:x.ts.some(t=>t.id===tf));
 const mR=x=>rf==='all'||x.role===rf;
 const shown=rows.filter(x=>mQ(x)&&mT(x)&&mR(x)).sort((a,b)=>sort==='name'?a.p.name.localeCompare(b.p.name):(val[sort](b.p)-val[sort](a.p))||a.p.name.localeCompare(b.p.name));
 const top=k=>Math.max(0,...db.players.map(p=>val[k](p))),tops={runs:top('runs'),wkts:top('wkts'),mvp:top('mvp')};
const noTeam=rows.filter(x=>!x.ts.length).length;

 /* filters */
 const chip=(v,l,n)=>`<button type="button" class="pchip${tf===v?' on':''}" data-act="pfilt" data-v="${esc(v)}" aria-pressed="${tf===v}">${esc(l)}<b>${n}</b></button>`;
 const teamChips=chip('all','All players',db.players.length)+db.teams.map(t=>chip(t.id,t.name,rows.filter(x=>x.ts.some(y=>y.id===t.id)).length)).join('')+(noTeam?chip('none','No team',noTeam):'');
 const filtered=q||tf!=='all'||rf!=='all';

 /* cards */
 const bar=(x)=>{if(sort==='name'||!tops[sort==='mat'?'runs':sort])return'';const v=val[sort](x.p),max=sort==='mat'?Math.max(1,...db.players.map(p=>val.mat(p))):tops[sort];return `<i class="pcd-bar" style="--w:${Math.max(3,Math.round(v/max*100))}%"></i>`};

 const card=(x,i)=>playerCard(x,{i,rank:sort!=='name',bar:bar(x),tops});
 const li=(x,i)=>playerRow(x,{i,sort});
 const body=!db.players.length?`<div class="card emptycard"><div class="eic">${icon('users')}</div><h3>No players yet</h3><p class="muted">Add players to a team and they will appear here.</p></div>`
  :!shown.length?`<div class="card emptycard"><div class="eic">${icon('search')}</div><h3>No players match</h3><p class="muted">Try a different name, team or role.</p><div class="row c"><button class="btn" data-act="pclear">Clear filters</button></div></div>`
  :view==='list'?`<div class="pdir-list" role="list">${shown.map(li).join('')}</div>`:`<div class="pdir-grid">${shown.map(card).join('')}</div>`;

 return `<section class="pdir"><div class="pdir-top"><div><span class="eyebrow">Everyone in the league</span><h2>Player directory <span class="chip chip-xs">${shown.length}${shown.length!==db.players.length?` / ${db.players.length}`:''}</span></h2></div>
  <label class="pdir-search">${icon('search')}<input class="search" data-input="playerQ" type="search" placeholder="Search name, nickname, team or role" value="${esc(S.ui.playerQ||'')}" aria-label="Search players" maxlength="60" autocomplete="off"></label></div>
  <div class="pdir-tools"><div class="pchips" role="group" aria-label="Filter by team">${teamChips}</div></div>
  <div class="pdir-tools"><div class="pdir-ctl">${tabs(Object.entries(SORTS),sort,'psort')}</div></div>
  ${filtered?`<div class="pdir-found" role="status">Showing <b>${shown.length}</b> of ${db.players.length} players <button type="button" class="linkbtn" data-act="pclear">Clear filters</button></div>`:''}
  ${body}</section>`;
}
