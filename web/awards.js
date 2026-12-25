/* Tournament awards computed from public stats (aggregate()). Pure, no DOM. */
const MIN_BALLS_SR=12,MIN_BALLS_ECON=12;
const top=(arr,f,asc=false)=>arr.slice().sort((a,b)=>asc?f(a)-f(b):f(b)-f(a))[0];
export function awardsOf(a){
 const bat=a?.allBat||[],bowl=a?.allBowl||[];if(!bat.length&&!bowl.length)return null;
 const sr=x=>x.balls?x.runs*100/x.balls:0,econ=x=>x.balls?x.runs*6/x.balls:99;
 const orange=top(bat.filter(x=>x.runs>0),x=>x.runs),
  purple=top(bowl.filter(x=>x.wickets>0),x=>x.wickets*1000-x.runs),
  sixer=top(bat.filter(x=>x.sixes>0),x=>x.sixes),
  hs=top(bat.filter(x=>x.best>0),x=>x.best),
  blaster=top(bat.filter(x=>x.balls>=MIN_BALLS_SR&&x.runs>0),sr),
  miser=top(bowl.filter(x=>x.balls>=MIN_BALLS_ECON),x=>econ(x),true);
 const list=[];
 if(orange)list.push({key:'orange',emoji:'🟠',title:'Orange Cap',name:orange.name,ref:orange.ref,team:orange.team,stat:`${orange.runs} runs`});
 if(purple)list.push({key:'purple',emoji:'🟣',title:'Purple Cap',name:purple.name,ref:purple.ref,team:purple.team,stat:`${purple.wickets} wickets`});
 if(sixer)list.push({key:'sixer',emoji:'💥',title:'Sixer King',name:sixer.name,ref:sixer.ref,team:sixer.team,stat:`${sixer.sixes} sixes`});
 if(blaster)list.push({key:'blaster',emoji:'⚡',title:'Fastest Blaster',name:blaster.name,ref:blaster.ref,team:blaster.team,stat:`SR ${sr(blaster).toFixed(1)}`});
 if(miser)list.push({key:'miser',emoji:'🧊',title:'Mr. Economy',name:miser.name,ref:miser.ref,team:miser.team,stat:`Econ ${econ(miser).toFixed(2)}`});
 if(hs)list.push({key:'hs',emoji:'🚀',title:'Highest Score',name:hs.name,ref:hs.ref,team:hs.team,stat:`${hs.best} runs in an innings`});
 /* Team of the Tournament: best 6 by runs and best 5 by wickets, nobody twice (an all-rounder counts once). */
 const used=new Set(),xi=[];
 for(const x of bat.filter(x=>x.runs>0).sort((p,q)=>q.runs-p.runs)){if(xi.filter(y=>y.role==='bat').length>=6)break;used.add(x.key||x.name);xi.push({name:x.name,ref:x.ref,team:x.team,role:'bat',stat:`${x.runs} runs`})}
 for(const x of bowl.filter(x=>x.wickets>0).sort((p,q)=>q.wickets-p.wickets||p.runs-q.runs)){if(xi.filter(y=>y.role==='bowl').length>=5)break;if(used.has(x.key||x.name))continue;used.add(x.key||x.name);xi.push({name:x.name,ref:x.ref,team:x.team,role:'bowl',stat:`${x.wickets} wkts`})}
 return {list,xi};
}
