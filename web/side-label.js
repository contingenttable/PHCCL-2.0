/* "Winner of Semi-final 1", "Seed 2" ... for a side that is not known yet.
   Lives in its own tiny file so the spectator bundle (cloud.js) does not have to download the whole tournament planner for it. */
export function sideLabel(f,side,all){
 const from=f[side+'From'];if(!from)return 'TBD';
 if(from.type==='rank')return from.label||'TBD';
 if(from.type==='seed')return `Qualifier ${from.seed}`;
 const src=all.find(x=>x.id===from.fixtureId);return `${from.type==='winner'?'Winner':'Loser'} of ${src?.label||'earlier match'}`;
}
/* Is this name such a place in the draw, not a team? The public pages get both as plain text. */
export const isPlace=n=>/^(?:TBD$|Qualifier \d+$|(?:Winner|Runner-up|Third|Fourth|Loser) of )/.test(String(n||'').trim());
