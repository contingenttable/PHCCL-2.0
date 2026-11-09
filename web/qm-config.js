/* qm-config.js — Qwick Match 2.0: per-match scoring rules and scorer permissions (pure functions: no DOM, no network).
   The validation here mirrors phccl_private.check_rules / check_permissions in migration 011, so the form can say "no" before
   the database does. The database is the authority; this only saves a round trip. */

export const PRESETS=[['T5',5],['T6',6],['T10',10],['T20',20]];

export const DEFAULT_RULES=Object.freeze({
 overs:10,ballsPerOver:6,maxWickets:10,wideRuns:1,noBallRuns:1,freeHit:true,maxOversPerBowler:null,
 powerplay:[],superOver:{enabled:false,overs:1,maxWickets:2,tie:'boundaries'}});

export const DEFAULT_PERMS=Object.freeze({
 editPastBalls:'any',overrideUmpire:'off',retireHurt:true,retireOut:true,outOfOrderBowler:'warn'});

export const PERM_LEVELS={editPastBalls:['off','over','any'],overrideUmpire:['off','reason'],outOfOrderBowler:['off','warn']};
export const PERM_LABELS={
 editPastBalls:{label:'Edit past balls',off:'Not allowed',over:'Current over only',any:'Any ball, with a reason'},
 overrideUmpire:{label:'Override an umpire decision',off:'Ask a Coordinator',reason:'Allowed, with a reason'},
 outOfOrderBowler:{label:'Bowler out of order',off:'Blocked',warn:'Allowed after a warning'},
 retireHurt:{label:'Retired hurt (may return)'},retireOut:{label:'Retired out'}};
const RANK={off:0,over:1,any:2,reason:1,warn:1};

const int=(v,lo,hi,name)=>{const n=Number(v);if(!Number.isInteger(n)||n<lo||n>hi)throw Error(`${name} must be a whole number from ${lo} to ${hi}`);return n};

/* Merge defaults, validate, return a clean rules object. Throws Error(message) on the first problem. */
export function normalizeRules(input={}){
 const r={...DEFAULT_RULES,powerplay:[],superOver:{...DEFAULT_RULES.superOver},...input};
 const out={};
 out.overs=int(r.overs,1,99,'Overs');
 out.ballsPerOver=int(r.ballsPerOver,1,12,'Balls per over');
 out.maxWickets=int(r.maxWickets,1,14,'Wickets');
 // a wide / no-ball of 0 runs would be scored as a legal ball by the engine, so the minimum is 1
 out.wideRuns=int(r.wideRuns,1,5,'Wide penalty');
 out.noBallRuns=int(r.noBallRuns,1,5,'No-ball penalty');
 out.freeHit=!!r.freeHit;
 out.maxOversPerBowler=r.maxOversPerBowler===null||r.maxOversPerBowler===''||r.maxOversPerBowler===undefined?null:int(r.maxOversPerBowler,1,99,'Max overs per bowler');
 const pp=Array.isArray(r.powerplay)?r.powerplay:[];
 if(pp.length>4)throw Error('At most 4 powerplay phases');
 let prev=0;
 out.powerplay=pp.map(p=>{
  const from=int(p?.from,1,99,'Powerplay from'),to=int(p?.to,from,99,'Powerplay to');
  if(to>out.overs)throw Error(`Powerplay phases must sit inside the innings (1–${out.overs})`);
  if(from<=prev)throw Error('Powerplay phases must not overlap');
  prev=to;
  const label=String(p?.label??'').trim().slice(0,24);
  return {from,to,label:label||'Powerplay'};
 });
 const so=r.superOver||{};
 out.superOver={enabled:!!so.enabled,overs:int(so.overs??1,1,5,'Super over overs'),maxWickets:int(so.maxWickets??2,1,10,'Super over wickets'),tie:so.tie??'boundaries'};
 if(!['boundaries','repeat','share'].includes(out.superOver.tie))throw Error('Super over tie-break must be boundaries, repeat or share');
 if(out.maxOversPerBowler&&out.maxOversPerBowler*Math.max(1,out.maxWickets)<out.overs&&out.maxOversPerBowler*11<out.overs)throw Error('Max overs per bowler is too low to finish the innings');
 return out;
}

/* The shape the scoring engine's match() expects as its `rules` argument (overs are passed separately). */
export function toEngineRules(rules){
 const r=normalizeRules(rules),{overs,maxOversPerBowler,...rest}=r;
 const e={...rest};if(maxOversPerBowler)e.maxOversPerBowler=maxOversPerBowler;else delete e.maxOversPerBowler;
 return e;
}

export function checkPermissions(p,ceiling=null){
 if(!p||typeof p!=='object'||Array.isArray(p))throw Error('Permissions must be an object');
 for(const [k,v] of Object.entries(p)){
  if(k in PERM_LEVELS){
   if(!PERM_LEVELS[k].includes(v))throw Error(`${PERM_LABELS[k].label}: choose ${PERM_LEVELS[k].join(', ')}`);
   if(ceiling&&RANK[v]>(RANK[ceiling[k]]??2))throw Error(`${PERM_LABELS[k].label} is above the league ceiling`);
  }else if(k==='retireHurt'||k==='retireOut'){
   if(typeof v!=='boolean')throw Error(`${PERM_LABELS[k].label} must be on or off`);
   if(ceiling&&v&&ceiling[k]===false)throw Error(`${PERM_LABELS[k].label} is switched off for the whole league`);
  }else throw Error(`Unknown permission ${k}`);
 }
 return p;
}
export const normalizePerms=(p={})=>({...DEFAULT_PERMS,...p});

/* Lower anything above the league ceiling instead of failing — used to pre-fill the form. */
export function clampPerms(p,ceiling){
 const out={...normalizePerms(p)};if(!ceiling)return out;
 for(const k of Object.keys(PERM_LEVELS))if(RANK[out[k]]>(RANK[ceiling[k]]??2))out[k]=ceiling[k];
 for(const k of ['retireHurt','retireOut'])if(ceiling[k]===false)out[k]=false;
 return out;
}

/* One plain-language line for the top of the panel. */
export function summarizeRules(rules){
 const r=normalizeRules(rules),bits=[`${r.overs} over${r.overs>1?'s':''}`,`${r.maxWickets} wicket${r.maxWickets>1?'s':''}`];
 if(r.maxOversPerBowler)bits.push(`${r.maxOversPerBowler} per bowler`);
 if(r.powerplay.length)bits.push('powerplay '+r.powerplay.map(p=>p.from===p.to?`over ${p.from}`:`overs ${p.from}–${p.to}`).join(', '));
 bits.push(r.wideRuns===r.noBallRuns?`wide and no-ball ${r.wideRuns} run${r.wideRuns>1?'s':''}`:`wide ${r.wideRuns}, no-ball ${r.noBallRuns}`);
 bits.push(r.freeHit?'free hit on':'free hit off');
 if(r.superOver.enabled)bits.push('super over on');
 return bits.join(', ');
}

/* Powerplay phase that covers over number n (1-based), or null. */
export const powerplayAt=(rules,n)=>(rules?.powerplay||[]).find(p=>n>=p.from&&n<=p.to)||null;

/* May the scorer change a ball bowled in over `eventOver` while the innings is in over `currentOver` (both 1-based)? */
export function mayEditBall(perms,{eventOver,currentOver}){
 const lvl=normalizePerms(perms).editPastBalls;
 if(lvl==='off')return {ok:false,reason:'Editing past balls is switched off for this match. Ask a Coordinator.'};
 if(lvl==='over'&&eventOver!==currentOver)return {ok:false,reason:'Only the current over can be edited. Ask a Coordinator for older balls.'};
 return {ok:true,reason:lvl==='any'?'A reason is required and is kept in the audit log.':''};
}
export const mayOverrideUmpire=perms=>normalizePerms(perms).overrideUmpire==='reason';
export const mayRetire=(perms,kind)=>kind==='hurt'?normalizePerms(perms).retireHurt:normalizePerms(perms).retireOut;
export const outOfOrderBowler=perms=>normalizePerms(perms).outOfOrderBowler;

/* The spec's wide / no-ball penalty helpers: what the engine event should carry. */
export function wideEvent(rules,extraRuns){
 const p=Math.max(1,Number(rules?.wideRuns)||1),n=Number(extraRuns)||0;
 return n===4?{wide:p+4,completed:0}:{wide:p+n,completed:n};
}
export function noBallEvent(rules,runs,src='bat'){
 const p=Math.max(1,Number(rules?.noBallRuns)||1),n=Number(runs)||0;
 return n&&src!=='bat'?{noBall:p,[src]:n}:{noBall:p,bat:n};
}
/* Overthrows. `ran` = runs the batters physically ran, `ot` = overthrow runs (>=1), `boundary` = the overthrows went to the boundary (awarded, NOT run).
   Strike rotation follows the runs PHYSICALLY RUN (ran + ot when the overthrows were run, ran only when they were a boundary).
   Wide / no-ball penalty comes from the match rules (never hard-coded). Overthrow runs are never a batter's FOUR/SIX (event.overthrow marks them). */
export function overthrowEvent({delivery='none',ran=0,ot=1,boundary=false,src='bat'}={},rules={}){
 ran=Number(ran);ot=Number(ot);
 if(!Number.isInteger(ran)||ran<0||ran>20)throw Error('Runs ran must be a whole number from 0 to 20');
 if(!Number.isInteger(ot)||ot<1||ot>20)throw Error('Enter at least 1 overthrow run');
 const total=ran+ot,phys=ran+(boundary?0:ot);let d;
 if(delivery==='wide')d={wide:Math.max(1,Number(rules?.wideRuns)||1)+total};
 else if(delivery==='noBall'){const p=Math.max(1,Number(rules?.noBallRuns)||1);d=src==='bye'||src==='legBye'?{noBall:p,[src]:total}:{noBall:p,bat:total}}
 else if(delivery==='bye'||delivery==='legBye')d={[delivery]:total};
 else d={bat:total};
 d.completed=phys;d.overthrow=ot;d.comment=`Overthrow: ${ot} run${ot>1?'s':''}${boundary?' (boundary)':''}`;
 return d;
}

