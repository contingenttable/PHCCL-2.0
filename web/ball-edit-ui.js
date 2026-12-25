/* ball-edit-ui.js: the sheets for correcting an earlier ball and for changing a player in the middle of an over.
   ctx (from app.js): {notice, commit(m,plan,reason), pickRole(role), newPlayer(name,teamId), retire(id,kind), swap()}. The rules live in ball-edit.js; nothing is saved before the preview is confirmed. */
import {esc,icon} from './util.js';
import {S,name} from './state.js';
import {project,isFinal,cantPlay} from './engine.js';
import {commentary,resultText} from './insights.js';
import {ballText,ballChip} from './ui.js';
import {openSheet,pickPlayer,extrasSheet,overthrowSheet,wicketSheet} from './sheets.js';
import {wicketEvent,mayRetire} from './qm-config.js';
import {squadFor} from './xi.js';
import {planEdit,stateFor,needsIncoming,incomingBlock,hasBatted,ballsThisOver,oversOf} from './ball-edit.js';
import {fixBlock,otherScorer} from './perms.js';

const REASONS=['Wrong runs entered','Wrong batter or bowler','Missed ball','Mis-tap','Umpire changed the decision','Other'];
const USE={submit:'Use this'};
/* A list of choices, one tap each → the key, or null */
function choose(title,rows,{note='',html=''}={}){
 const s=openSheet(title,`${html}${note?`<p class="mini">${esc(note)}</p>`:''}<div class="picklist">${rows.map(([k,ic,b,sub])=>`<button type="button" class="pick" data-k="${esc(k)}">${icon(ic)}<span class="fx-pick"><b>${esc(b)}</b>${sub?`<small class="muted">${esc(sub)}</small>`:''}</span></button>`).join('')}</div>`);
 s.body.addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(b)s.close(b.dataset.k)});return s.done;
}
async function choosePlayer(title,m,teamId,note,ctx,bowling=false){
 const r=await pickPlayer(title,squadFor(S.db,m,teamId).map(id=>{const why=note(id);return{id,disabled:!!why,note:why}}),{bowling,hint:`${name(teamId)} squad`});
 return !r?null:r.id||ctx.newPlayer(r.newName,teamId);
}
const ballLine=(x)=>`<div class="fx-ball"><b>${esc(x.label)}</b>${ballChip(x.e)}<p>${esc(ballText(x.e))}</p></div>`;

/* What happened on the ball: the same keys and sheets as normal scoring → details for the engine, or null */
async function askOutcome(m,inn,st,ctx){
 const k=await new Promise(done=>{
  const s=openSheet('What really happened?',`<div class="opts fx-keys">${[0,1,2,3,4,5,6].map(n=>`<button type="button" class="opt" data-k="${n}" aria-label="${n} run${n===1?'':'s'}">${n}</button>`).join('')}<button type="button" class="opt" data-k="W">Wicket</button></div><div class="opts mt">${[['wide','Wide'],['noBall','No ball'],['bye','Bye'],['legBye','Leg bye'],['ot','Overthrow']].map(([v,l])=>`<button type="button" class="opt" data-k="${v}">${l}</button>`).join('')}</div>`,{cls:'sm'});
  s.body.addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(b)s.close(b.dataset.k)});s.done.then(done)});
 if(k===null)return null;
 if(/^\d$/.test(k))return{bat:+k};
 if(k==='ot')return overthrowSheet(m.rules,USE);
 if(k!=='W')return extrasSheet(k,m.rules,USE);
 const r=await wicketSheet({striker:st.striker,nonStriker:st.nonStriker,bowler:st.bowler,freeHit:st.freeHit,fielders:[...new Set(squadFor(S.db,m,inn.bowling))]});
 return r&&wicketEvent(m.rules,r,r.newFielder?ctx.newPlayer(r.newFielder,inn.bowling):r.fielderId);
}

/* Show what the change does, let the scorer choose how later balls behave, ask why, and save. → true when saved */
async function confirmPlan(m,req,ctx){
 let plan;try{plan=planEdit(m,req)}catch(err){ctx.notice(err.message,'bad');return false}
 const choice=plan.choice;let follow=true;
 const s=openSheet('Check before saving','<div id="fxp"></div>'),root=s.body.querySelector('#fxp');
 const draw=(why=REASONS[req.op==='add'?2:['bowler','batter','ends'].includes(req.op)?1:0])=>{
  const b=plan.before,a=plan.after,rows=[],row=(l,x,y)=>{if(x!==y)rows.push(`<div class="fx-row"><span>${esc(l)}</span><s>${esc(x||'—')}</s><b>${esc(y||'—')}</b></div>`)},sc=z=>`${z.runs}/${z.wickets} (${z.overs})`;
  if(sc(a)===sc(b))rows.push(`<div class="fx-row"><span>Score</span><b>${esc(sc(a))}</b></div>`);else row('Score',sc(b),sc(a));
  if(plan.target)row('Target',String(plan.target.before),String(plan.target.after));
  const inn=m.innings[req.inn],live=inn.status==='live'&&req.inn===m.innings.length-1&&!isFinal(m);
  if(live&&!plan.ends){const nm=(id,l)=>id?name(id):l;row('On strike now',nm(b.striker,'To be chosen'),nm(a.striker,'To be chosen'));row('Non-striker now',nm(b.nonStriker,'To be chosen'),nm(a.nonStriker,'To be chosen'));row('Bowler now',nm(b.bowler,'To be chosen'),nm(a.bowler,'To be chosen'))}
  if(m.status==='completed')row('Result',resultText(m,name),plan.reopen?'Match goes on':resultText(plan.match,name));
  const warn=[...plan.warnings];if(plan.reopen)warn.unshift('The match is not decided any more. It goes back to live scoring');if(plan.ends)warn.unshift('This ends the innings');
  const oth=otherScorer(m);if(oth&&!isFinal(m))warn.push(`${oth} is scoring this match. Tell them before you save, so that both phones do not change it together`);
  root.innerHTML=`<div class="fx-rows">${rows.join('')}</div>
  ${choice?`<h3 class="sh">Batters on the later balls</h3><div class="opts"><button type="button" class="opt${follow?' on':''}" data-f="1" aria-pressed="${follow}">Follow the correction</button><button type="button" class="opt${follow?'':' on'}" data-f="0" aria-pressed="${!follow}">Keep as recorded</button></div><p class="mini">${follow?`The strike changes from this ball on. ${plan.moved?`${plan.moved} later ${plan.moved===1?'ball moves':'balls move'} to the other batter.`:'No later ball changes.'}`:'Only this ball changes. Choose this if the right batters were already on the later balls.'}</p>`:plan.moved&&['outcome','add','remove','ends'].includes(req.op)?`<p class="mini">${plan.moved} later ${plan.moved===1?'ball moves':'balls move'} to another batter.</p>`:''}
  ${warn.map(w=>`<p class="fx-warn">${icon('info')}<span>${esc(w)}</span></p>`).join('')}
  <div class="form"><label for="fxr">Why? (kept with the original ball)</label><select id="fxr">${REASONS.map(x=>`<option${x===why?' selected':''}>${esc(x)}</option>`).join('')}</select></div>
  <div class="sheet-actions"><button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn primary" data-save>Save correction</button></div>`};
 draw();
 s.body.addEventListener('click',e=>{const f=e.target.closest('[data-f]'),why=root.querySelector('#fxr')?.value;
  if(f){const was=follow;follow=f.dataset.f==='1';try{plan=planEdit(m,{...req,follow})}catch(err){follow=was;ctx.notice(err.message,'bad')}draw(why);return}
  if(e.target.closest('[data-save]'))s.close(why)});
 const why=await s.done;if(!why)return false;
 try{await ctx.commit(m,plan,why);return true}catch(err){ctx.notice(err.message,'bad');return false}
}

/* The menu for one ball. */
export async function correctBall(m,ix,id,ctx){
 const inn=m?.innings?.[ix],x=inn&&commentary(inn,m.rules).find(z=>z.e.id===id);if(!x)return ctx.notice('That ball is no longer in the match','bad');
 const blk=fixBlock(m,ix,id);if(blk)return ctx.notice(blk,'bad');
 const e=x.e,k=await choose(`Correct ball ${x.label}`,[['outcome','edit','Runs, extra or wicket','What happened on this ball'],['bat','bat','Batter','Wrong batter, or the two were the other way round'],['bowl','ball','Bowler','This ball or the whole over'],['before','plus','Add a missed ball before this'],['after','plus','Add a missed ball after this'],['remove','trash','Remove this ball','Scored twice or by mistake']],{html:ballLine(x)});
 if(!k)return;
 const base={inn:ix,id};let req=null;
 if(k==='remove')req={...base,op:'remove'};
 else if(['outcome','before','after'].includes(k)){
  req=k==='outcome'?{...base,op:'outcome'}:{...base,op:'add',where:k};const st=stateFor(m,req);
  if(!st.striker||!st.nonStriker)return ctx.notice('Choose the new batter first','bad');
  req.details=await askOutcome(m,inn,st,ctx);if(!req.details)return;
  if(needsIncoming(m,req)){req.incoming=await choosePlayer('Who came in after this wicket?',m,inn.batting,z=>incomingBlock(m,ix,id,z),ctx);if(!req.incoming)return}
 }else if(k==='bowl')return wrongBowler(m,ix,id,ctx);
 else{
  const later=inn.events.slice(inn.events.indexOf(e)+1).some(z=>z.type==='ball');
  const w=await choose('Which batter is wrong?',[['ball','swap','The two were the other way round','On this ball only'],...(later?[['on','swap','The other way round from here on','This ball and the later ones']]:[]),['s','user',`${name(e.strikerId)} is the wrong player`,'Moves the whole innings to the right player'],['n','user',`${name(e.nonStrikerId)} is the wrong player`,'Moves the whole innings to the right player']]);
  if(!w)return;if(w==='s'||w==='n')return wrongBatter(m,ix,w==='s'?e.strikerId:e.nonStrikerId,ctx,id);
  req={...base,op:'ends',scope:w};
 }
 return confirmPlan(m,req,ctx);
}
async function wrongBowler(m,ix,id,ctx,scope=''){
 const inn=m.innings[ix],e=inn.events.find(z=>z.id===id),by=oversOf(inn,m.rules),same=inn.events.filter(z=>z.type==='ball'&&z.bowlerId===e.bowlerId&&by.get(z.id)===by.get(id)),from=same.slice(same.indexOf(e)).length;
 const to=await choosePlayer('Who really bowled?',m,inn.bowling,z=>z===e.bowlerId?'Recorded now':cantPlay(m,z,'bowl'),ctx,true);if(!to)return;
 if(!scope)scope=same.length<2?'ball':await choose('Which balls?',[['over','ball',`All ${same.length} balls of this over`],...(from>1&&from<same.length?[['rest','ball',`This ball and the ${from-1} after it`]]:[]),['ball','ball','This ball only']]);
 return scope&&confirmPlan(m,{op:'bowler',inn:ix,id,to,scope},ctx);
}
async function wrongBatter(m,ix,from,ctx,id=''){
 const inn=m.innings[ix],to=await choosePlayer(`Who batted instead of ${name(from)}?`,m,inn.batting,z=>hasBatted(inn,z)||inn.events.some(q=>q.type==='set_batter'&&q.playerId===z)?'Already in this innings':cantPlay(m,z,'bat'),ctx);
 return to&&confirmPlan(m,{op:'batter',inn:ix,from,to,...(id?{id}:{})},ctx);
}

/* The last two overs or so, newest first: the way in from "More". */
export async function chooseBall(m,ctx){
 const list=m.innings.flatMap((inn,ix)=>commentary(inn,m.rules).map(x=>({...x,ix}))).filter(x=>!fixBlock(m,x.ix,x.e.id)).slice(-18).reverse();
 if(!list.length){const e=m.innings.at(-1).events.findLast(z=>z.type==='ball');return ctx.notice(e?fixBlock(m,m.innings.length-1,e.id):'No balls yet','bad')}
 const s=openSheet('Which ball is wrong?',`<div class="picklist">${list.map(x=>`<button type="button" class="pick fx-pickball" data-e="${esc(x.e.id)}" data-i="${x.ix}">${ballLine(x)}</button>`).join('')}</div><p class="mini">For older balls open the match centre, Commentary, and tap the ball.</p>`);
 s.body.addEventListener('click',e=>{const b=e.target.closest('[data-e]');if(b)s.close({id:b.dataset.e,ix:+b.dataset.i})});
 const r=await s.done;if(r)return correctBall(m,r.ix,r.id,ctx);
}

/* Tapping a player who is already bowling or batting. A change on the field and a wrong name are different things: ask which. → true when handled here */
export async function changePlayer(m,role,ctx){
 const inn=m.innings.at(-1),ix=m.innings.length-1,p=project(inn,m.rules),id=p[role];if(!id)return false;
 if(role==='bowler'){
  const mine=ballsThisOver(inn,id,m.rules);if(!mine.length)return false;
  const n=mine.length,k=await choose(`Change ${name(id)}`,[['new','swap','Another bowler finishes the over',`Injured or cannot go on. The ${n} ${n===1?'ball stays':'balls stay'} with ${name(id)}`],['wrong','edit','Wrong bowler was chosen',`Moves the ${n} ${n===1?'ball':'balls'} of this over to the right bowler`]]);
  if(k==='new')await ctx.pickRole('bowler');
  if(k==='wrong'){const last=mine.at(-1).id,blk=fixBlock(m,ix,last);if(blk)ctx.notice(blk,'bad');else await wrongBowler(m,ix,last,ctx,'over')}
  return true;
 }
 if(!hasBatted(inn,id))return false;
 const k=await choose(`Change ${name(id)}`,[...(mayRetire(m.permissions,'hurt')?[['hurt','clock','Retired hurt','Not out. May come back later']]:[]),...(mayRetire(m.permissions,'out')?[['out','flag','Retired out','Counts as a wicket']]:[]),['swap','swap','Batters are at the wrong ends','Swaps the strike from the next ball'],['wrong','edit','Wrong batter was chosen',`Moves the runs of ${name(id)} to the right player`]]);
 if(k==='hurt'||k==='out')await ctx.retire(id,k);
 if(k==='swap')ctx.swap();
 if(k==='wrong'){const last=inn.events.findLast(z=>z.type==='ball').id,blk=fixBlock(m,ix,last);if(blk)ctx.notice(blk,'bad');else await wrongBatter(m,ix,id,ctx)}
 return true;
}
