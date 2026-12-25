/* Broadcast graphics: which presets exist, what a valid setting looks like, and what each preset says for a given score. Pure, unit-tested.
   Used by the overlay page that OBS shows (overlay.js) and by the Broadcast Studio (studio-ui.js), so the preview and the stream can never differ. */
import {overlayModel} from './overlay-model.js';
import {momentsBetween} from './moments.js';

/* id, label, one line on when to use it */
export const PRESETS=[
 ['bug','Score panel','Corner panel with batters, bowler and this over'],
 ['strip','Score strip','One slim line across the bottom'],
 ['batters','Batters','Both batters at the crease'],
 ['bowler','Bowler','Current bowler and figures'],
 ['partnership','Partnership','Runs and balls of the current stand'],
 ['target','Chase','Runs needed, balls left and rates'],
 ['card','Scorecard','Full-screen card of the current innings'],
 ['versus','Match title','Teams, venue and toss before play'],
 ['result','Result','Final result and player of the match'],
 ['lower','Name strap','Your own two lines, for a guest or a break'],
 ['clear','Clear','Nothing on screen'],
];
export const PRESET_IDS=PRESETS.map(p=>p[0]);
export const EVENTS=[['wicket','Wickets'],['six','Sixes'],['four','Fours'],['milestone','50s and 100s'],['result','Result']];
export const POSITIONS=[['bl','Bottom left'],['bc','Bottom centre'],['br','Bottom right'],['tl','Top left'],['tr','Top right']];
export const MAX_DELAY=60;
export const DEFAULTS={preset:'bug',pos:'bl',scale:1,delay:0,wp:true,events:{wicket:true,six:true,four:false,milestone:true,result:true},title:'',line:'',play:null};

const one=(v,list,d)=>list.includes(v)?v:d,num=(v,lo,hi,d)=>{const n=v===''||v==null?NaN:+v;return Number.isFinite(n)?Math.min(hi,Math.max(lo,n)):d};
/* "Play now": a graphic the operator fires by hand. n changes each time, so an overlay that has already shown it does not show it again. */
const cleanPlay=p=>p&&typeof p==='object'&&+p.n>0&&HEAD[p.kind]?{n:+p.n,kind:p.kind,line:String(p.line||'').slice(0,90)}:null;
/* Settings arrive from the database, a link or another window: rebuild them field by field. */
export function cleanConfig(x,base=DEFAULTS){
 const c=x&&typeof x==='object'?x:{};
 return {preset:one(c.preset,PRESET_IDS,base.preset),pos:one(c.pos,POSITIONS.map(p=>p[0]),base.pos),scale:num(c.scale,.4,3,base.scale),delay:Math.round(num(c.delay,0,MAX_DELAY,base.delay)),
  wp:typeof c.wp==='boolean'?c.wp:base.wp,events:Object.fromEntries(EVENTS.map(([k])=>[k,typeof c.events?.[k]==='boolean'?c.events[k]:base.events[k]])),
  title:String(c.title??base.title).slice(0,60),line:String(c.line??base.line).slice(0,90),play:cleanPlay(c.play)};
}
/* ?preset=&pos=&scale=&delay=&wp=0&events=0 pin a value for one browser source; everything not in the link follows the studio. */
export function pinned(q){
 const o={};for(const k of ['preset','pos','scale','delay'])if(q.get(k)!=null)o[k]=q.get(k);
 if(q.get('wp')!=null)o.wp=q.get('wp')!=='0';if(q.get('events')==='0')o.events=Object.fromEntries(EVENTS.map(([k])=>[k,false]));
 return o;
}
export const merge=(cloud,pins)=>cleanConfig({...(cloud||{}),...pins});

const curInn=s=>s.innings.at(-1);
/* The stand since the last wicket, from the public snapshot (fall of wickets carries the score at each wicket). */
export function partnership(s){
 const i=curInn(s);if(!i)return null;const last=(i.fow||[]).at(-1);
 if(i.wickets&&!last)return null;
 return {runs:Math.max(0,i.runs-(last?.r||0)),pair:[i.striker,i.nonStriker].filter(Boolean),wicket:i.wickets+1};
}
/* → {kind, …plain text and numbers} or null when there is nothing sensible to show (then the overlay stays empty rather than wrong). */
export function panel(cfg,snap){
 const p=cfg.preset;
 if(p==='clear')return null;
 if(p==='lower')return cfg.title||cfg.line?{kind:'lower',title:cfg.title,line:cfg.line}:null;
 if(!snap)return null;
 if(p==='versus')return {kind:'versus',a:snap.teamA,b:snap.teamB,logoA:snap.teamALogo,logoB:snap.teamBLogo,top:snap.tournament||'Friendly',line:[snap.venue,snap.overs?`${snap.overs} overs`:''].filter(Boolean).join(' · '),
  toss:snap.toss?.winner?`${snap.toss.winner} won the toss and chose to ${snap.toss.elected==='bowl'?'bowl':'bat'}`:''};
 if(p==='result')return snap.status==='completed'&&snap.result?{kind:'result',title:snap.result,scores:snap.innings.map(i=>({team:i.batting,score:`${i.runs}/${i.wickets}`,overs:i.overs})),pom:snap.pom||''}:null;
 const m=overlayModel(snap,{wp:cfg.wp});if(!m)return null;
 const i=curInn(snap),live=!m.done;
 if(p==='bug')return {kind:'bug',m};
 if(p==='strip')return {kind:'strip',m};
 if(p==='card')return {kind:'card',m,batters:i.batters.map(b=>({name:b.name,runs:b.runs,balls:b.balls,fours:b.fours,sixes:b.sixes,out:!!b.out})).slice(0,11),bowlers:i.bowlers.filter(b=>b.balls||b.runs).map(b=>({name:b.name,fig:`${b.wickets}/${b.runs}`,overs:`${Math.floor(b.balls/(snap.bp||6))}.${b.balls%(snap.bp||6)}`})).slice(0,6)};
 if(!live)return null;
 if(p==='batters')return m.bats.length?{kind:'batters',m,bats:m.bats.map(b=>{const f=i.batters.find(x=>x.name===b.name);return {...b,fours:f?.fours||0,sixes:f?.sixes||0,sr:b.balls?Math.round(b.runs*100/b.balls):0}})}:null;
 if(p==='bowler')return m.bowler?{kind:'bowler',m}:null;
 if(p==='partnership'){const s=partnership(snap);return s&&s.pair.length?{kind:'partnership',m,...s}:null}
 if(p==='target'){
  if(!i.target||snap.innings.length<2)return null;
  const need=Math.max(0,i.target-i.runs),left=Math.max(0,((i.ovs||snap.overs||0)*(snap.bp||6))-i.balls);
  return {kind:'target',m,need,left,target:i.target};
 }
 return null;
}

/* Delay line: scores wait here so a graphic never appears before the ball is seen on a delayed video. The first score is shown at once. */
export function delayLine(){
 let q=[],shown=null;
 return {
  push(v,now){q.push({v,at:now});if(q.length>400)q.splice(0,q.length-400)},
  read(now,delaySec=0){
   const cut=now-delaySec*1000;
   while(q.length&&(q[0].at<=cut||shown===null))shown=q.shift().v;
   return shown;
  },
  reset(){q=[];shown=null},
  waiting:()=>q.length,
 };
}

const HEAD={wicket:'Wicket',six:'Six',four:'Four',fifty:'Fifty',hundred:'Century',result:'Result'},SWITCH={fifty:'milestone',hundred:'milestone'};
export const eventHead=k=>HEAD[k]||'';
export const eventMs=k=>k==='result'?9000:k==='four'?3500:5500;
/* The one graphic to play when the score on air changes from a to b, or null. */
export function eventGraphic(a,b,events=DEFAULTS.events){
 if(!a||!b||a.id!==b.id)return null;
 const hit=momentsBetween([a],[b]).find(x=>HEAD[x.kind]&&events[SWITCH[x.kind]||x.kind]);
 if(!hit)return null;
 return {kind:hit.kind,head:HEAD[hit.kind],line:hit.text.replace(/^[A-Z ]+! /,''),id:hit.id};
}

/* A pasted YouTube address → the 11-character public video id, or ''. Anything else (a stream key, another site) is refused. */
export function youtubeId(text){
 const t=String(text||'').trim();
 if(/^[A-Za-z0-9_-]{11}$/.test(t))return t;
 let u;try{u=new URL(/^https?:\/\//i.test(t)?t:'https://'+t)}catch{return ''}
 const h=u.hostname.toLowerCase().replace(/^(www|m|music)\./,'');
 const id=h==='youtu.be'?u.pathname.split('/')[1]:h==='youtube.com'||h==='youtube-nocookie.com'?(u.searchParams.get('v')||/^\/(?:live|embed|shorts|v)\/([^/?#]+)/.exec(u.pathname)?.[1]):h==='studio.youtube.com'?/^\/video\/([^/?#]+)/.exec(u.pathname)?.[1]:'';
 return /^[A-Za-z0-9_-]{11}$/.test(id||'')?id:'';
}
export const embedUrl=(id,start=0)=>`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?rel=0&modestbranding=1&playsinline=1&autoplay=1${start>0?'&start='+Math.floor(start):''}`;

/* Video ↔ ball: the video is at 0:00 at `zero`; a ball stamped `at` is shown a few seconds before it was recorded, because scorers tap after the ball. */
export const LEAD=12;
export function videoSecond(at,zero,lead=LEAD){
 const a=Date.parse(at||''),z=Date.parse(zero||'');if(!Number.isFinite(a)||!Number.isFinite(z))return null;
 const s=(a-z)/1000;return s<-5||s>12*3600?null:Math.max(0,Math.round(s-lead));
}
/* "1:02:33" / "12:05" / "95" → seconds, or null */
export function clockToSec(t){const m=/^\s*(?:(\d{1,2}):)?(\d{1,3}):([0-5]?\d)\s*$/.exec(String(t||''));if(m)return (+m[1]||0)*3600+ +m[2]*60+ +m[3];return /^\s*\d{1,5}\s*$/.test(String(t||''))?+t:null}
export const secToClock=s=>{s=Math.max(0,Math.floor(s));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=String(s%60).padStart(2,'0');return h?`${h}:${String(m).padStart(2,'0')}:${x}`:`${m}:${x}`};
