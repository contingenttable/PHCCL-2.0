/* Live win-probability ESTIMATE for the chasing side. Pure: works on the public snapshot shape
   ({innings:[{runs,wickets,balls,target,batting,bowling}],overs,bp,mw,status}) so the scorer, the viewer
   and the OBS overlay all show the same number. It is a simple resource model (runs needed vs. balls and wickets in hand),
   NOT official DLS and not a betting tool: it is only meant to make a chase feel alive. */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const logistic=z=>1/(1+Math.exp(-1.702*z));
export function winProbability(snap){
 const inns=snap?.innings||[];
 if(!snap||snap.status==='completed'||inns.length<2)return null;
 const [a,b]=inns,bp=snap.bp||6,total=(b.ovs||snap.overs||0)*bp,mw=snap.mw||10;
 const target=b.target||(a.runs+1),need=target-b.runs,left=Math.max(0,total-b.balls),wl=Math.max(0,mw-b.wickets);
 const out=pct=>({batting:b.batting,bowling:a.batting===b.batting?b.bowling:a.batting,batPct:pct,bowlPct:100-pct,need,left,target});
 if(need<=0)return out(100);
 if(left<=0||wl<=0)return out(0);
 const r0=a.balls?a.runs/a.balls:1;                                   // first-innings pace, runs per ball
 const rc=b.balls?b.runs/b.balls:r0;                                  // this chase so far
 const w=clamp(b.balls/Math.max(1,total*.5),0,1);
 const rate=(1-w)*r0+w*rc;
 const wf=.25+.75*Math.pow(wl/mw,.8);                                  // fewer wickets in hand = harder to score
 const expected=rate*left*wf,sd=1.5*Math.sqrt(left);
 return out(clamp(Math.round(100*logistic((expected-need)/sd)),1,99));
}
