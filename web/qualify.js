/* Who can still qualify? Plays the remaining league matches many times and counts how often each team finishes in the top places.
   Uses the engine's own ranking (points, then the tournament's tie-breakers), so a simulated table is ordered exactly like the real one.
   Pure and seeded: the same table always gives the same answer.
     rows  = standings() rows    left = [[homeId,awayId],…]    fixed = {index of a remaining match: winner id}   ("what if") */
import {rankRows,normalizeTieBreakers,DEFAULT_POINTS} from './engine.js';
export function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
const hash=t=>{let h=2166136261;for(const c of t)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0};
const normal=r=>Math.sqrt(-2*Math.log(1-r()))*Math.cos(2*Math.PI*r());
const nrrOf=z=>z.ballsFor&&z.ballsAgainst?(z.for/z.ballsFor-z.against/z.ballsAgainst)*(z.bp||6):0;
/* a team's record pulled towards 50:50, so two early wins do not look like certainty */
const strength=z=>(z.w+.5*(z.t+z.nr)+2)/(z.p+4);

/* What is already certain on points alone: every combination of win, loss and shared points in the matches left. When there are too many to try them
   all, nothing is claimed. Teams level on points count against a "certain" claim, because the tie-breakers can still go either way. */
const MAX_COMBOS=60000;
function certain(rows,left,spots,P){
 const out=new Map(rows.map(z=>[z.id,'open'])),ends=[[P.win,0],[0,P.win],...[...new Set([P.tie,P.noResult])].map(v=>[v,v])],total=ends.length**left.length;if(total>MAX_COMBOS)return out;
 const ix=new Map(rows.map((z,k)=>[z.id,k])),g=left.map(([a,b])=>[ix.get(a),ix.get(b)]),always=rows.map(()=>true),never=rows.map(()=>true);
 for(let c=0;c<total;c++){
  const p=rows.map(z=>z.pts);let x=c;for(const [a,b] of g){const e=ends[x%ends.length];x=Math.floor(x/ends.length);p[a]+=e[0];p[b]+=e[1]}
  for(let i=0;i<p.length;i++){let level=0,above=0;for(let j=0;j<p.length;j++)if(j!==i){if(p[j]>=p[i])level++;if(p[j]>p[i])above++}
   if(level>=spots)always[i]=false;if(above<spots)never[i]=false}
 }
 rows.forEach((z,i)=>{if(always[i])out.set(z.id,'in');else if(never[i])out.set(z.id,'out')});return out;
}
export function qualify({rows,left=[],spots=2,points={},order,h2h={},fixed={},runs=4000,seed}){
 const P={...DEFAULT_POINTS,...points},n=rows.length;spots=Math.max(1,Math.min(spots,n));if(n<2)return [];
 const by=new Map(rows.map(z=>[z.id,z])),all=left.map((x,k)=>({a:x[0],b:x[1],win:[x[0],x[1]].includes(fixed[k])?fixed[k]:null})).filter(x=>by.has(x.a)&&by.has(x.b)&&x.a!==x.b),keys=normalizeTieBreakers(order);
 const bf=rows.reduce((s,z)=>s+z.ballsFor,0),rf=rows.reduce((s,z)=>s+z.for,0),games=rows.reduce((s,z)=>s+(z.ballsFor?z.p-z.nr:0),0),balls=games?bf/games:60,score=bf?rf/bf*balls:balls*1.3;
 const r=rng(seed??hash(JSON.stringify([rows.map(z=>[z.id,z.pts,z.for,z.against]),all,spots]))),tally=new Map(rows.map(z=>[z.id,{q:0,pos:Array(n).fill(0),pts:0}]));
 const N=all.length?Math.max(1,runs):1;
 for(let k=0;k<N;k++){
  const t=rows.map(z=>({...z})),m=new Map(t.map(z=>[z.id,z])),h=all.length?JSON.parse(JSON.stringify(h2h)):h2h;
  for(const g of all){
   const A=m.get(g.a),B=m.get(g.b),sa=strength(by.get(g.a)),sb=strength(by.get(g.b)),win=g.win?g.win===g.a?A:B:r()<sa/(sa+sb)?A:B,lose=win===A?B:A;
   const x=Math.max(balls*.4,score*(1+.2*normal(r))),d=Math.max(1,Math.abs(normal(r))*score*.22),y=Math.max(0,x-d);
   win.p++;lose.p++;win.w++;lose.l++;win.pts+=P.win;win.for+=x;win.against+=y;lose.for+=y;lose.against+=x;for(const z of [win,lose]){z.ballsFor+=balls;z.ballsAgainst+=balls}
   (h[win.id]??={})[lose.id]=(h[win.id][lose.id]||0)+1;
  }
  if(all.length)for(const z of t)z.nrr=nrrOf(z);
  rankRows(t,h,keys).forEach((z,i)=>{const c=tally.get(z.id);c.pos[i]++;c.pts+=z.pts;if(i<spots)c.q++});
 }
 const now=rows.map(z=>({...z}));for(const g of all)if(g.win){const w=now.find(z=>z.id===g.win);w.pts+=P.win}
 const sure=certain(now,all.filter(g=>!g.win).map(g=>[g.a,g.b]),spots,P),open=all.filter(g=>!g.win);
 return rows.map(z=>{const c=tally.get(z.id),s=all.length?sure.get(z.id):c.q?'in':'out';let pct=100*c.q/N;
  if(s==='in')pct=100;else if(s==='out')pct=0;else pct=Math.min(99,Math.max(1,Math.round(pct)));       // never print 0 or 100 for something still possible
  return {id:z.id,name:z.name,p:z.p,pts:z.pts,nrr:z.nrr,left:open.filter(g=>g.a===z.id||g.b===z.id).length,pct,state:s,avgPts:+(c.pts/N).toFixed(1),pos:c.pos.map(v=>v/N)}}).sort((a,b)=>b.pct-a.pct||b.avgPts-a.avgPts||b.nrr-a.nrr);
}
