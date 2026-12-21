/* Match story: a few plain-language lines about how the match went, built only from the public snapshot. */
const T={
 en:{post:(t,r,w,o,tb)=>`${t} posted ${r}/${w} in ${o} overs${tb?`, led by ${tb.name} (${tb.runs} off ${tb.balls})`:''}.`,
  reply:(t,r,w,o,tb)=>`${t} replied with ${r}/${w} in ${o} overs${tb?`, led by ${tb.name} (${tb.runs} off ${tb.balls})`:''}.`,
  pp:(t,n,r,w)=>`${/s$/i.test(t)?`${t}'`:`${t}'s`} first ${n} overs: ${r}/${w}.`,
  turn:(t,n,r,w)=>`Turning point: over ${n} of ${/s$/i.test(t)?`${t}'`:`${t}'s`} innings went for ${r} run${r===1?'':'s'}${w?` and ${w} wicket${w===1?'':'s'}`:''}.`,
  bowl:(n,w,r)=>`Best bowling: ${n} took ${w}/${r}.`,bound:p=>`${p}% of all runs came in boundaries.`,need:(t,r,b)=>`${t} need ${r} from ${b} balls.`},
 hi:{post:(t,r,w,o,tb)=>`${t} ने ${o} ओवर में ${r}/${w} बनाए${tb?`, ${tb.name} ने ${tb.balls} गेंद में ${tb.runs} रन बनाए`:''}।`,
  reply:(t,r,w,o,tb)=>`${t} ने जवाब में ${o} ओवर में ${r}/${w} बनाए${tb?`, ${tb.name} ने ${tb.balls} गेंद में ${tb.runs} रन बनाए`:''}।`,
  pp:(t,n,r,w)=>`${t} के पहले ${n} ओवर: ${r}/${w}।`,
  turn:(t,n,r,w)=>`टर्निंग पॉइंट: ${t} की पारी का ${n}वाँ ओवर, ${r} रन${w?` और ${w} विकेट`:''}।`,
  bowl:(n,w,r)=>`सर्वश्रेष्ठ गेंदबाज़ी: ${n} ने ${w}/${r}।`,bound:p=>`कुल रनों का ${p}% चौके-छक्कों से आया।`,need:(t,r,b)=>`${t} को ${b} गेंद में ${r} रन चाहिए।`}};
export function storyOf(s,lang='en'){const L=T[lang]||T.en;
 const inns=(s?.innings||[]).filter(i=>i&&(i.balls>0||i.runs>0));if(!inns.length)return [];
 const out=[],bp=s.bp||6,add=(icon,text)=>out.push({icon,text});
 const first=inns[0],second=inns[1];
 const topBat=i=>[...(i.batters||[])].sort((a,b)=>b.runs-a.runs||a.balls-b.balls)[0];
 const topBowl=i=>[...(i.bowlers||[])].filter(b=>b.wickets>0).sort((a,b)=>b.wickets-a.wickets||a.runs-b.runs)[0];
 inns.forEach((i,k)=>{
  const tb=topBat(i);
  add(k?'next':'bat',(k?L.reply:L.post)(i.batting,i.runs,i.wickets,i.overs,tb&&tb.runs>=10?tb:null));
 });
 /* Powerplay: first 2 overs of a short game, first 6 of a long one. */
 const ppN=(s.overs||0)>=10?6:2;
 inns.forEach(i=>{const o=(i.ovr||[]).slice(0,ppN);if(o.length===ppN){const r=o.reduce((a,x)=>a+x[0],0),w=o.reduce((a,x)=>a+x[1],0);add('zap',L.pp(i.batting,ppN,r,w))}});
 /* Turning point: the single over that moved the match most (most wickets, else most runs). */
 let best=null;inns.forEach(i=>(i.ovr||[]).forEach((o,n)=>{const score=o[1]*8+o[0];if(!best||score>best.score)best={score,n,o,team:i.batting}}));
 if(best&&(best.o[1]>=2||best.o[0]>=14))add('zap',L.turn(best.team,best.n+1,best.o[0],best.o[1]));
 const bw=inns.map(topBowl).filter(Boolean).sort((a,b)=>b.wickets-a.wickets||a.runs-b.runs)[0];
 if(bw)add('ball',L.bowl(bw.name,bw.wickets,bw.runs));
 const tot=inns.reduce((a,i)=>a+(i.batters||[]).reduce((x,b)=>x+b.fours*4+b.sixes*6,0),0),runs=inns.reduce((a,i)=>a+i.runs,0);
 if(runs>=20)add('star',L.bound(Math.round(tot*100/runs)));
 if(second&&second.target&&second.live)add('clock',L.need(second.batting,Math.max(0,second.target-second.runs),Math.max(0,(s.overs*bp)-second.balls)));
 return out;
}
