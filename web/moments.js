/* Live moments: compares two public snapshots of the same match and says what just happened
   (wicket, six, milestone, result). Pure functions, so they are easy to test. */
import {dcOf} from './snapshot.js';

const PRI={result:0,wicket:1,fifty:2,hundred:2,six:3,team:4,four:5,so:1};
export function momentsBetween(oldRows,newRows){
 const old=new Map((oldRows||[]).map(r=>[r.id,r.snap])),out=[];
 for(const r of newRows||[]){
  const a=old.get(r.id),b=r.snap;if(!a||!b)continue;                     // brand-new match: nothing to compare
  const vs=`${b.teamA} v ${b.teamB}`;
  const add=(kind,emoji,text)=>out.push({id:`${r.id}:${kind}:${text}`,kind,emoji,text,match:r.id,vs});
  b.innings.forEach((ib,n)=>{
   const ia=a.innings[n];if(!ia)return;
   if(ib.wickets>ia.wickets){
    const gone=ib.batters.find(x=>x.out&&!(ia.batters.find(y=>y.name===x.name)?.out));
    add('wicket','☝️',gone?`WICKET! ${gone.name} out for ${gone.runs} (${gone.balls})`:`WICKET! ${ib.batting} ${ib.runs}/${ib.wickets}`);
   }
   for(const x of ib.batters){const y=ia.batters.find(z=>z.name===x.name),before=y?y.runs:0;
    if(before<100&&x.runs>=100)add('hundred','💯',`CENTURY! ${x.name} reaches ${x.runs}`);
    else if(before<50&&x.runs>=50)add('fifty','🔥',`FIFTY! ${x.name} reaches ${x.runs} off ${x.balls}`)}
   for(const m of [50,100,150,200])if(ia.runs<m&&ib.runs>=m)add('team','📈',`${ib.batting} cross ${m}`);
   const d=dcOf(ib)-dcOf(ia);
   if(d>0&&d<=2&&ib.wickets===ia.wickets){const e=ib.recent.at(-1);
    if(e&&e.bat===6&&!e.ot)add('six','💥',`SIX! ${ib.batting} ${ib.runs}/${ib.wickets}`);
    else if(e&&e.bat===4&&!e.ot)add('four','⚡',`FOUR! ${ib.batting} ${ib.runs}/${ib.wickets}`)}
  });
  if(b.so&&!a.so)add('so','⚔️','SUPER OVER! The match is tied');
  if(b.result&&!a.result&&b.status==='completed')add('result','🏆',b.result);
 }
 return out.sort((p,q)=>PRI[p.kind]-PRI[q.kind]).slice(0,3);
}

/* ---------- toast UI (viewer pages only) ---------- */
const KEY='phccl-moments';
export const momentsOn=()=>{try{return sessionStorage.getItem(KEY)!=='off'}catch{return true}};
export const setMoments=on=>{try{sessionStorage.setItem(KEY,on?'on':'off')}catch{}};
export function showMoments(list){
 if(!list.length||!momentsOn()||typeof document==='undefined')return;
 let box=document.getElementById('moments');
 if(!box){box=document.createElement('div');box.id='moments';box.setAttribute('role','status');box.setAttribute('aria-live','polite');document.body.append(box)}
 for(const m of list){
  const el=document.createElement('a');el.className=`moment ${m.kind}`;el.href=`#/v/match/${encodeURIComponent(m.match)}`;
  const em=document.createElement('span');em.className='mo-e';em.textContent=m.emoji;
  const t=document.createElement('span');t.className='mo-t';const b=document.createElement('b');b.textContent=m.text;const s=document.createElement('small');s.textContent=m.vs;t.append(b,s);
  const x=document.createElement('button');x.type='button';x.className='mo-x';x.title='Mute live alerts';x.setAttribute('aria-label','Mute live alerts');x.textContent='🔕';
  x.onclick=e=>{e.preventDefault();e.stopPropagation();setMoments(false);box.replaceChildren()};
  el.append(em,t,x);box.append(el);
  try{navigator.vibrate?.(m.kind==='wicket'||m.kind==='result'?[80,40,80]:40)}catch{}
  setTimeout(()=>{el.classList.add('out');setTimeout(()=>el.remove(),400)},5200);
 }
 while(box.children.length>3)box.firstChild.remove();
}
