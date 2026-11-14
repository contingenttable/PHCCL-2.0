/* Playing XI declaration (pure helpers, no DOM).
   A team admin names the players for ONE fixture before it starts. Stored on the fixture:  f.xi[teamId]={ids,captain,keeper,by,at}.
   When the match starts the declaration is copied to m.xi and scoring only offers those players. */
export const DEFAULT_SIZE=11;
export const sizeFor=(db,f)=>{const t=(db.tournaments||[]).find(x=>x.id===f?.tournamentId);return Math.max(2,Math.min(15,+(t?.defaultRules?.players)||DEFAULT_SIZE))};

/** Throws a plain-language Error when the declaration is not valid; returns the clean record otherwise. */
export function validateXi(roster,{ids,captain='',keeper=''},size=DEFAULT_SIZE){
 const list=[...new Set(ids||[])];
 if(list.length!==size)throw Error(`Pick exactly ${size} players (you picked ${list.length})`);
 const set=new Set(roster||[]);
 if(list.some(id=>!set.has(id)))throw Error('Only players of this team can be picked');
 if(!captain)throw Error('Choose a captain');
 if(!list.includes(captain))throw Error('The captain must be in the Playing XI');
 if(keeper&&!list.includes(keeper))throw Error('The wicket-keeper must be in the Playing XI');
 return {ids:list,captain,keeper:keeper||''};
}
export const xiOf=(f,teamId)=>f?.xi?.[teamId]||null;
/** After the match has been created the lineup is frozen (only an admin may override). */
export const xiLocked=f=>!!(f&&(f.matchId||['live','played','cancelled'].includes(f.status)));
export function setXi(db,f,teamId,{ids,captain,keeper},by=''){
 if(teamId!==f.home&&teamId!==f.away)throw Error('This team is not in the fixture');
 const team=db.teams.find(t=>t.id===teamId);if(!team)throw Error('Team not found');
 const rec=validateXi(team.roster,{ids,captain,keeper},sizeFor(db,f));
 f.xi={...(f.xi||{}),[teamId]:{...rec,by:String(by).slice(0,60),at:new Date().toISOString()}};
 return f.xi[teamId];
}
export const clearXi=(f,teamId)=>{if(f?.xi)delete f.xi[teamId]};
export const xiStatus=(f)=>({home:!!xiOf(f,f?.home),away:!!xiOf(f,f?.away)});
/** Copy a fixture's declarations onto the match that was created from it. Teams without a declaration stay "any player". */
export function copyXiToMatch(m,f){
 if(!f?.xi)return;
 const out={};for(const id of [m.teamA,m.teamB]){const x=f.xi[id];if(x)out[id]={ids:[...x.ids],captain:x.captain,keeper:x.keeper||''}}
 if(Object.keys(out).length)m.xi=out;
}
/** Players the scorer may pick for a team in this match: the declared XI, or the whole roster when nothing was declared. */
export function squadFor(db,m,teamId){
 const roster=db.teams.find(t=>t.id===teamId)?.roster||[];
 const x=m?.xi?.[teamId]?.ids;
 return x?.length?x.filter(id=>roster.includes(id)):roster;
}
