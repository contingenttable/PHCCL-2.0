/* ball-edit.js: correct a ball that is not the last one. Pure (no DOM, no network).
   Nothing here scores cricket: the edited list of events goes back through engine.js, which works out every total again.

   What this module looks after is everything AROUND the edited ball:
     - who was on strike for the later balls. One run instead of two means the other batter faced the next ball; the scorer chooses whether the later
       balls follow the correction (default) or stay with the batters that were recorded. A manual "Swap strike" later on means the scorer had
       already put it right there, so the correction stops at that point
     - wickets added, removed or given to the other batter: the later balls belong to whoever was really at the crease
     - over ends, the target, the end of the innings and the result
   planEdit() changes nothing and returns what WOULD happen; applyPlan() writes it and keeps the original in the audit log. */
import {uid,project,record,isFinal,isNR,inningsState,oversFor,ballsFor,cantPlay,clearRedo} from './engine.js';

const isBall=e=>e?.type==='ball',legal=e=>isBall(e)&&!e.wide&&!e.noBall,bpOf=m=>m.rules?.ballsPerOver||6;
const FREE_HIT_BARRED=['bowled','caught','lbw','stumped','hit_wicket'];      // engine.js: not out on a free hit
const EITHER_BATTER=['run_out','retired_out','obstructing'];                 // the scorer named the batter; every other way out is always the striker
const odd=e=>!!e&&(e.completed||0)%2===1;
const other=p=>p==='striker'?'nonStriker':'striker';
const at=(inn,events,rules)=>project({...inn,events},rules);
const states=(inn,rules)=>Array.from({length:inn.events.length+1},(_,i)=>at(inn,inn.events.slice(0,i),rules));
const ov=(balls,bp)=>`${Math.floor(balls/bp)}.${balls%bp}`;
export const sigOfEvents=m=>JSON.stringify([m.status,m.innings.map(i=>[i.status,i.target,i.events])]);

/* Over number (from 0) of every ball: event id → over */
export function oversOf(inn,rules={}){
 const bp=rules.ballsPerOver||6,out=new Map();let n=0;
 for(const e of inn.events)if(isBall(e)){out.set(e.id,Math.floor(n/bp));if(legal(e))n++}
 return out;
}
const ballLabel=(inn,id,rules)=>{const n=project({...inn,events:inn.events.slice(0,inn.events.findIndex(e=>e.id===id))},rules).balls,bp=rules?.ballsPerOver||6;return `${Math.floor(n/bp)}.${n%bp+1}`};
/* Law 17: nobody bowls any part of two overs in a row, also when a bowler takes over in the middle of an over. */
export function prevOverBowlers(inn,rules={}){
 const now=Math.floor(project(inn,rules).balls/(rules.ballsPerOver||6)),by=oversOf(inn,rules);
 return new Set(inn.events.filter(e=>isBall(e)&&by.get(e.id)===now-1).map(e=>e.bowlerId));
}
/* Balls of the over in progress that `id` has bowled (0 when the over has not started or is complete) */
export function ballsThisOver(inn,id,rules={}){
 const now=Math.floor(project(inn,rules).balls/(rules.ballsPerOver||6)),by=oversOf(inn,rules);
 return inn.events.filter(e=>isBall(e)&&by.get(e.id)===now&&e.bowlerId===id);
}
export const hasBatted=(inn,id)=>inn.events.some(e=>isBall(e)&&[e.strikerId,e.nonStrikerId].includes(id));

/* '' when this person may edit the ball, otherwise the reason why not. A finished match is for Admins only. */
export function editBlock(m,ix,eventId,{perm='any',admin=false}={}){
 if(m.conflict)return 'Two devices scored this match differently. Settle that first';
 if(m.deletePending)return 'This match is waiting to be deleted';
 if(m.status==='postponed')return 'Scoring is locked for this match';
 if(admin)return '';
 if(isFinal(m))return 'The match is finished. Only an Admin can correct a ball now';
 if(perm==='off')return 'Changing earlier balls is switched off for this match';
 if(perm==='over'){
  const last=m.innings.length-1,by=oversOf(m.innings[ix],m.rules),end=[...by.values()].at(-1);
  if(ix!==last||by.get(eventId)!==end)return 'Only balls of the current over can be changed in this match';
 }
 return '';
}

/* Batters who can be named as the one who came in after a wicket that is added at this ball. id → '' or the reason why not */
export function incomingBlock(m,ix,eventId,id){
 const inn=m.innings[ix],k=inn.events.findIndex(e=>e.id===eventId),p=at(inn,inn.events.slice(0,k+1),m.rules);
 if([p.striker,p.nonStriker].includes(id)||[inn.events[k]?.strikerId,inn.events[k]?.nonStrikerId].includes(id))return 'At the crease';
 if(p.batters[id]?.out)return 'Already out';
 if(inn.events.slice(k+1).some(e=>e.playerId===id&&e.type==='set_batter'||isBall(e)&&[e.strikerId,e.nonStrikerId].includes(id)))return 'Came in later';
 return cantPlay(m,id,'bat');
}
/* Does this change need the name of the next batter? (a wicket where there was none, with balls scored after it) */
export function needsIncoming(m,{op,inn:ix,id,details,where}){
 if(!details?.wicket||!['outcome','add'].includes(op))return false;
 const ev=m.innings[ix].events,k=ev.findIndex(e=>e.id===id);
 return !(op==='outcome'&&ev[k].wicket)&&ev.slice(op==='add'&&where==='before'?k:k+1).some(isBall);
}

/* Index at which a missed ball goes in. After a wicket: once the new batter is in. */
function placeOf(inn,k,where){
 if(where==='before')return k;const ev=inn.events;
 if(ev[k].wicket){const nb=ev.findIndex((e,j)=>j>k&&isBall(e)),f=ev.findIndex((e,j)=>j>k&&e.type==='set_batter');if(f>=0&&(nb<0||f<nb))return f+1}
 return k+1;
}
/* Who was batting and bowling, and was it a free hit, at the moment the edited or added ball is bowled? */
export function stateFor(m,{op,inn:ix,id,where}){
 const inn=m.innings[ix],k=inn.events.findIndex(e=>e.id===id),b=inn.events[k],p=at(inn,inn.events.slice(0,op==='add'?placeOf(inn,k,where):k),m.rules);
 return op==='add'?{striker:p.striker,nonStriker:p.nonStriker,bowler:b.bowlerId,freeHit:p.freeHit}:{striker:b.strikerId,nonStriker:b.nonStrikerId,bowler:b.bowlerId,freeHit:p.freeHit};
}

/* One ball checked and built by the engine's own record(), as if it were being scored at that moment. */
function build(m,ix,prefix,who,details){
 const inn=m.innings[ix],tmp={...inn,status:'live',events:[...prefix]},p=project(tmp,m.rules);
 if(who.striker&&p.striker===who.nonStriker&&p.nonStriker===who.striker)tmp.events.push({id:'tmp',type:'swap'});
 if(who.bowler)tmp.events.push({id:'tmp',type:'set_bowler',position:'bowler',playerId:who.bowler});
 return record(tmp,details,{...m.rules,maxBalls:ballsFor(m,inn)});
}

/* The innings' events with `drop` events at index `k` replaced by `ball`. → {events, moved} (moved = later balls whose batters changed) */
function rebuild(m,ix,{k,drop=0,ball=null,old=null,incoming='',follow=true,force=false,over}){
 const inn=m.innings[ix],rules=m.rules,ev=inn.events,bp=bpOf(m),S=states(inn,rules),n=ev.length,tail=k+drop;
 const out=ev.slice(0,k),now=()=>at(inn,out,rules);
 while(out.at(-1)?.type==='swap'&&out.at(-1).auto)out.pop();
 const align=(a,b)=>{const r=now();if(a&&b&&r.striker===b&&r.nonStriker===a)out.push({id:uid(),type:'swap',auto:true})};
 const lastBall=ev.findLastIndex(isBall),later=lastBall>=tail,sameOver=over===Math.floor(S[lastBall].balls/bp);
 if(ball){align(ball.strikerId,ball.nonStrikerId);out.push(ball)}

 /* a different batter is out than before: who owns the later balls? */
 const out0=old?.wicket?.playerId||'',out1=ball?.wicket?.playerId||'';let skip=-1,from='',to='';
 if(out0&&!out1){
  skip=ev.findIndex((e,i)=>i>=tail&&e.type==='set_batter'&&!S[i][e.position]);
  if(skip>=0){from=ev[skip].playerId;to=out0}
 }else if(!out0&&out1&&later){
  if(!incoming)throw Error('Choose the batter who came in after this wicket');
  const r=now();out.push({id:uid(),type:'set_batter',position:r.striker?'nonStriker':'striker',playerId:incoming});from=out1;to=incoming;
 }else if(out0&&out1&&out0!==out1){from=out1;to=out0}
 const own=id=>from&&id===from?to:id;

 /* the two batters at the crease exchange places on the later balls, up to the point where the scorer swapped them by hand */
 let active=follow&&(force||odd(old)!==odd(ball)),pair=null,moved=0;
 const who=id=>{const x=own(id);return active&&pair?(x===pair[0]?pair[1]:x===pair[1]?pair[0]:x):x};
 for(let i=tail;i<n;i++){
  const e=ev[i];if(i===skip||e.type==='swap'&&e.auto)continue;
  const a=own(S[i].striker),b=own(S[i].nonStriker);
  if(active&&!pair&&a&&b&&a!==b)pair=[a,b];
  if(e.type==='swap'){if(active&&(!pair||pair.includes(a)&&pair.includes(b))){active=false;continue}out.push(e);continue}
  if(isBall(e)){
   const s=who(e.strikerId),t=who(e.nonStrikerId),w=e.wicket?.playerId?who(e.wicket.playerId):null;
   if(s!==e.strikerId||t!==e.nonStrikerId){moved++;const x={...e,strikerId:s,nonStrikerId:t};if(w)x.wicket={...e.wicket,playerId:w};align(s,t);out.push(x)}
   else{align(s,t);out.push(e)}
  }else if(e.type==='set_batter'){
   const id=who(e.playerId),r=now(),gone=S[i][e.position];let pos=e.position;
   if(gone?r[other(pos)]===who(gone)&&r[pos]!==who(gone):r[pos]&&!r[other(pos)])pos=other(pos);
   if(r[other(pos)]===id)continue;
   out.push(pos===e.position&&id===e.playerId?e:{...e,position:pos,playerId:id});
  }else if(e.type==='retire'||e.type==='timed_out'){const id=who(e.playerId);out.push(id===e.playerId?e:{...e,playerId:id})}
  else out.push(e);
 }

 if(later&&!sameOver)align(who(S[n].striker),who(S[n].nonStriker));     // an earlier over: the players on the field now are where they are
 else{                                                                 // the over in progress: it may have become complete, or no longer be complete
  const li=out.findLastIndex(isBall),L=out[li],q=now();
  if(L){const ended=legal(L)&&q.balls%bp===0;
   if(!ended){const z=out.findIndex((e,i)=>i>li&&e.type==='set_bowler'&&!e.playerId);if(z>=0)for(let i=out.length-1;i>=z;i--)if(out[i].type==='set_bowler')out.splice(i,1)}
   else if(q.bowler&&q.bowler===L.bowlerId&&inn.status==='live')out.push({id:uid(),type:'set_bowler',position:'bowler',playerId:''})}
 }
 return {events:out,moved,later:later?ev.slice(tail).filter(isBall).length:0,flip:odd(old)!==odd(ball),sameOver};
}

/* What is wrong with an innings. `stop` = the scorecard would be impossible, `warn` = allowed, but the scorer should know. */
function inspect(m,ix){
 const inn=m.innings[ix],bp=bpOf(m),stop=[],warn=[],by=oversOf(inn,m.rules),max=m.rules.maxOversPerBowler,overs=new Map();
 inn.events.forEach((e,i)=>{
  if(!isBall(e))return;const p=at(inn,inn.events.slice(0,i),m.rules),label=ov(p.balls,bp);
  if(p.wickets>=(m.rules.maxWickets||10))stop.push('The side would be all out before the last ball that was scored. Remove the balls after that first');
  else if(p.balls>=ballsFor(m,inn))stop.push(`The innings would be longer than ${oversFor(m,inn)} overs. Remove the extra ball first`);
  if(e.strikerId&&e.strikerId===e.nonStrikerId)stop.push('The same batter would be at both ends');
  if([e.strikerId,e.nonStrikerId].some(id=>id&&p.batters[id]?.out))stop.push('A batter who is already out would face or run on a later ball');
  if(inn.target&&p.runs>=inn.target)warn.push('The target would be reached before the last ball that was scored');
  if(p.freeHit&&e.wicket&&FREE_HIT_BARRED.includes(e.wicket.kind))warn.push(`Ball ${label} becomes a free hit, but a batter was given out on it in a way that is not allowed`);
  const o=by.get(e.id);(overs.get(o)||overs.set(o,new Set()).get(o)).add(e.bowlerId);
 });
 for(const [o,s] of overs)for(const id of s)if(id&&overs.get(o+1)?.has(id))warn.push(`One bowler would have bowled in over ${o+1} and over ${o+2}, one after the other`);
 if(max)for(const z of Object.values(project(inn,m.rules).bowlers))if(z.balls>max*bp)warn.push(`A bowler would have more than ${max} overs`);
 return {stop,warn};
}

const line=(m,ix)=>{const p=project(m.innings[ix],m.rules);return{runs:p.runs,wickets:p.wickets,overs:p.overs,striker:p.striker,nonStriker:p.nonStriker,bowler:p.bowler}};

/* req: {op, inn, id, follow}
     outcome  {details, incoming?}                       what happened on the ball
     add      {details, where:'before'|'after', incoming?}
     remove   {}
     ends     {scope:'ball'|'on'}                         the two batters were the other way round
     batter   {from, to}                                  the wrong person was chosen: the whole innings moves to the right one
     bowler   {to, scope:'ball'|'rest'|'over'}
   → {match, original, revised, moved, choice, warnings, before, after, reopen, ends, sig, ...}. Throws Error(message) when the change is impossible. */
export function planEdit(m,req){
 const ix=req.inn,inn=m.innings[ix],ev=inn?.events||[],k=ev.findIndex(e=>e.id===req.id&&isBall(e)),old=ev[k],follow=req.follow!==false;
 if(k<0&&req.op!=='batter')throw Error('That ball is no longer in the match');
 const by=oversOf(inn,m.rules),over=by.get(req.id),bp=bpOf(m),inOver=ev.filter(e=>isBall(e)&&by.get(e.id)===over);
 const next={...m,innings:m.innings.map(i=>({...i}))},N=next.innings[ix],warnings=[];let r={moved:0,later:0,flip:false},revised=null;
 if(req.op==='outcome'){
  const e=build(m,ix,ev.slice(0,k),{striker:old.strikerId,nonStriker:old.nonStrikerId,bowler:old.bowlerId},req.details);
  revised={...e,id:old.id,at:old.at};
  if(['bat','wide','noBall','bye','legBye','completed','overthrow'].every(f=>(+old[f]||0)===(+revised[f]||0))&&JSON.stringify(old.wicket||null)===JSON.stringify(revised.wicket||null))throw Error('Nothing has changed');
  r=rebuild(m,ix,{k,drop:1,ball:revised,old,incoming:req.incoming,follow,over});
 }else if(req.op==='add'){
  const i=placeOf(inn,k,req.where);
  const p=at(inn,ev.slice(0,i),m.rules);
  revised=build(m,ix,ev.slice(0,i),{striker:p.striker,nonStriker:p.nonStriker,bowler:old.bowlerId},req.details);revised.at=old.at;
  if(legal(revised)&&inOver.filter(legal).length>=bp)warnings.push(`That over already has ${bp} legal balls. The next over would start one ball early`);
  r=rebuild(m,ix,{k:i,ball:revised,incoming:req.incoming,follow,over});
 }else if(req.op==='remove')r=rebuild(m,ix,{k,drop:1,old,follow,over});
 else if(req.op==='ends'){
  if(!old.strikerId||!old.nonStrikerId)throw Error('This ball has no record of the two batters');
  revised={...old,strikerId:old.nonStrikerId,nonStrikerId:old.strikerId};
  const strikerOut=old.wicket&&!EITHER_BATTER.includes(old.wicket.kind);
  if(strikerOut)revised.wicket={...old.wicket,playerId:revised.strikerId};
  r=rebuild(m,ix,{k,drop:1,ball:revised,old,over,follow:req.scope==='on',force:req.scope==='on'&&!strikerOut});
 }else if(req.op==='batter'){
  const {from,to}=req;if(!from||!to||from===to)throw Error('Choose a different player');
  if(ev.some(e=>e.type==='set_batter'&&e.playerId===to)||hasBatted(inn,to))throw Error('That player has already batted in this innings');
  const bad=cantPlay(m,to,'bat');if(bad)throw Error(bad);
  const sw=id=>id===from?to:id;
  r.events=ev.map(e=>{
   if(isBall(e)&&[e.strikerId,e.nonStrikerId].includes(from)){r.moved++;return{...e,strikerId:sw(e.strikerId),nonStrikerId:sw(e.nonStrikerId),...(e.wicket?{wicket:{...e.wicket,playerId:sw(e.wicket.playerId)}}:{})}}
   return ['set_batter','retire','timed_out'].includes(e.type)&&e.playerId===from?{...e,playerId:to}:e});
 }else if(req.op==='bowler'){
  const {to,scope='ball'}=req;if(!to||to===old.bowlerId)throw Error('Choose a different bowler');
  const bad=cantPlay(m,to,'bowl');if(bad)throw Error(bad);
  const ids=new Set((scope==='ball'?[old]:inOver.filter(e=>e.bowlerId===old.bowlerId&&(scope==='over'||ev.indexOf(e)>=k))).map(e=>e.id));
  r.events=ev.map(e=>ids.has(e.id)?{...e,bowlerId:to}:e);r.moved=ids.size;
  if(scope!=='ball'&&ids.has(ev.findLast(isBall).id)&&project(inn,m.rules).bowler===old.bowlerId)r.events.push({id:uid(),type:'set_bowler',position:'bowler',playerId:to});
 }else throw Error('Unknown correction');
 N.events=r.events;

 const last=next.innings.length-1,second=next.innings[1];
 if(ix===0&&second?.target){
  if(second.revised){if(project(N,m.rules).runs!==project(inn,m.rules).runs)warnings.push('The revised target was set by hand, so it does not change')}
  else second.target=project(N,m.rules).runs+1;
 }
 const seen=m.innings.map((_,i)=>inspect(m,i));
 next.innings.forEach((_,i)=>{const z=inspect(next,i),bad=z.stop.find(x=>!seen[i].stop.includes(x));if(bad)throw Error(bad);warnings.push(...z.warn.filter(x=>!seen[i].warn.includes(x)))});
 if(old&&['outcome','add','remove'].includes(req.op)&&r.later&&!r.sameOver&&project(N,m.rules).balls!==project(inn,m.rules).balls)warnings.push('Later balls get a new number, because this over now has a different count');

 let reopen=false,ends=false;const was=inningsState(m,m.innings[last]).over,is=inningsState(next,next.innings[last]).over;
 if(ix<last&&inningsState(m,inn).over&&!inningsState(next,N).over)warnings.push('That innings would no longer be complete, but it stays closed');
 if(isNR(m)){/* a match without a result stays that way */}
 else if(isFinal(m)){if(was&&!is){reopen=true;next.status='live';next.result='';next.innings[last].status='live'}}
 else ends=next.innings[last].status==='live'&&is;
 return {match:next,op:req.op,inn:ix,eventId:req.id||'',ball:old?ballLabel(inn,req.id,m.rules):'',original:old||null,revised,change:req.to?{from:req.op==='bowler'?old.bowlerId:req.from,to:req.to,scope:req.scope||''}:null,moved:r.moved,choice:['outcome','add','remove'].includes(req.op)&&r.flip&&r.later>0,
  warnings:[...new Set(warnings)],before:line(m,ix),after:line(next,ix),target:second?{before:m.innings[1].target,after:second.target}:null,reopen,ends,sig:sigOfEvents(m)};
}

/* Write a plan into the match. The original ball, the reason and the person stay in db.audit. */
export function applyPlan(db,m,plan,{reason='',by=''}={}){
 if(!String(reason).trim())throw Error('Correction reason required');
 if(sigOfEvents(m)!==plan.sig)throw Error('The score changed while you were correcting it. Please try again');
 plan.match.innings.forEach((n,i)=>{const x=m.innings[i];x.events=n.events;x.status=n.status;if(n.status==='live')delete x.allOut;if(n.target!==undefined)x.target=n.target});
 m.status=plan.match.status;m.result=plan.match.result;
 const now=new Date().toISOString(),s=z=>`${z.runs}/${z.wickets} (${z.overs})`;
 m.editedAt=now;delete m.qmSynced;clearRedo(m);
 const row={id:uid(),matchId:m.id,eventId:plan.eventId,action:'edit_ball',kind:plan.op,inn:plan.inn,ball:plan.ball,original:plan.original,revised:plan.revised,...(plan.change?{change:plan.change}:{}),moved:plan.moved,
  score:{before:s(plan.before),after:s(plan.after)},reason:String(reason).trim().slice(0,150),by:String(by||'').slice(0,120),at:now};
 (db.audit??=[]).push(row);return row;
}
