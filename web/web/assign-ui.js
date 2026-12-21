/* assign-ui.js — the "Matches assigned to you" section (home, scoring page, My account). Rendering lives in qm-ui.js. */
import {S} from './state.js';
import {icon} from './util.js';
import {assignedSection,skeletonCards,emptyState} from './qm-ui.js';
import {isScorerRole,cloudReady,loggedIn} from './cloud.js';

export function assignedCard(){
 if(!cloudReady()||!loggedIn()||!isScorerRole())return '';
 const a=S.assigned,queueBtn=`<button class="btn" data-act="queue">${icon('radio')}Find a match to score</button>`;
 if(!a)return `<section class="card assigned-card"><h3>${icon('check')} Matches assigned to you</h3>${skeletonCards(1)}</section>`;
 const rows=a.rows||[];
 if(!rows.length)return `<section class="card assigned-card"><h3>${icon('check')} Matches assigned to you</h3>${emptyState('assigned',queueBtn)}</section>`;
 const html=assignedSection(rows,{localIds:new Set(S.db.matches.map(m=>m.id)),logoFor:n=>(S.db.teams.find(t=>t.name===n)?.logo)||''});
 return html.replace('</section>',`<div class="qm-actions" style="margin-top:12px">${queueBtn}</div></section>`);
}
