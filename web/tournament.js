/* tournament.js — groups, knockout brackets, auto-scheduling and clash detection. Pure functions: no DOM, no network.
   Data it works on (all plain objects in the league db):
     tournament  { id, teamIds, groups:[{id,name,teamIds}], knockout:{size,perGroup,thirdPlace}, tieBreakers:[...] }
     fixture     { id, tournamentId, home, away, status, startsAt:'YYYY-MM-DD HH:mm', venue, matchId, history,
                   stage:'group'|'r16'|'qf'|'sf'|'third'|'final', groupId, round, slot, label, homeFrom, awayFrom, winner }
   A knockout fixture starts with home/away = '' and homeFrom/awayFrom describing where each side comes from:
     {type:'seed',seed:n}  → the n-th qualifier from the league / group stage
     {type:'winner'|'loser',fixtureId}  → the winner / loser of an earlier fixture
   resolveBracket() fills them in as results arrive. */
import {uid,standings} from './engine.js';
import {outcome} from './insights.js';

const nowIso=()=>new Date().toISOString();
const DONE=['played','cancelled'];

/* ───────────── fixtures ───────────── */
export const newFixture=(t,f={})=>({id:uid(),tournamentId:t.id,home:'',away:'',status:'scheduled',startsAt:'',venue:'',matchId:null,history:[],...f});

/* Circle method. Every team plays every other once (twice when double); odd team counts get a bye.
   The home side of each pair is whichever team has had fewer home games so far, which keeps home/away close to even (an odd number of teams cannot be perfectly even). */
export function roundRobin(ids,{double=false}={}){
 const list=[...ids];if(list.length<2)return [];if(list.length%2)list.push(null);
 const n=list.length,out=[],hc={};
 for(let r=0;r<n-1;r++){
  for(let i=0;i<n/2;i++){let a=list[i],b=list[n-1-i];if(!a||!b)continue;if((hc[a]||0)>(hc[b]||0))[a,b]=[b,a];hc[a]=(hc[a]||0)+1;out.push({round:r+1,home:a,away:b})}
  list.splice(1,0,list.pop());
 }
 if(double)out.push(...out.slice().map(x=>({round:x.round+n-1,home:x.away,away:x.home})));
 return out;
}

/* ───────────── groups ───────────── */
/* Snake distribution of the teams (given in seed order) into `count` groups, so groups are as even as possible. */
export function makeGroups(teamIds,{count=2,names}={}){
 const n=Number(count);
 if(!Number.isInteger(n)||n<1||n>8)throw Error('Groups must be a whole number from 1 to 8');
 if(teamIds.length<n*2)throw Error(`${n} groups need at least ${n*2} teams`);
 if(new Set(teamIds).size!==teamIds.length)throw Error('A team is listed twice');
 const groups=Array.from({length:n},(_,i)=>({id:uid(),name:names?.[i]||`Group ${String.fromCharCode(65+i)}`,teamIds:[]}));
 teamIds.forEach((id,i)=>{const row=Math.floor(i/n),col=i%n;groups[row%2?n-1-col:col].teamIds.push(id)});
 return groups;
}
export function groupFixtures(t,{double=false}={}){
 const out=[];
 for(const g of t.groups||[])for(const x of roundRobin(g.teamIds,{double}))out.push(newFixture(t,{...x,stage:'group',groupId:g.id,label:`${g.name} · Round ${x.round}`}));
 return out;
}

/* ───────────── knockout brackets ───────────── */
/* Standard seeding for a bracket of p slots (p a power of two): [1,8,4,5,2,7,3,6] for 8, so 1 meets 8, 4 meets 5, ... and 1 and 2 can only meet in the final. */
export const seedOrder=p=>{let o=[1,2];while(o.length<p){const n=o.length*2+1;o=o.flatMap(s=>[s,n-s])}return o.slice(0,p)};
const STAGE_BY_TEAMS={2:'final',4:'sf',8:'qf',16:'r16'};
export const STAGE_LABEL={group:'Group',r16:'Round of 16',qf:'Quarter-final',sf:'Semi-final',third:'Third place',final:'Final'};

/* First round when the places come from groups: no two teams of one group meet, and the winners are kept apart. [[group, rank], [group, rank]] per match,
   in bracket order. Other shapes go by overall seeding. */
const CROSS={'2/4':[[[0,1],[1,2]],[[1,1],[0,2]]],'2/8':[[[0,1],[1,4]],[[1,2],[0,3]],[[1,1],[0,4]],[[0,2],[1,3]]],'4/8':[[[0,1],[2,2]],[[1,1],[3,2]],[[2,1],[0,2]],[[3,1],[1,2]]]};
const RANK_NAME=['','Winner','Runner-up','Third','Fourth'];
const rankSource=(g,rank)=>({type:'rank',groupId:g.id,rank,label:`${RANK_NAME[rank]} of ${g.name}`});
function crossOf(t,size){
 const g=t.groups||[],c=CROSS[`${g.length}/${size}`];
 return c&&c.flat().every(([i,rank])=>(g[i].teamIds||[]).length>=rank)?c.flat().map(([i,rank])=>rankSource(g[i],rank)):null;
}
/* size = number of teams that qualify (2 to 16). Top seeds get byes when size is not a power of two. */
export function buildKnockout(t,{size=4,thirdPlace=false}={}){
 const N=Number(size);if(!Number.isInteger(N)||N<2||N>16)throw Error('A knockout needs 2 to 16 teams');
 let p=2;while(p<N)p*=2;
 let entrants=crossOf(t,N)||seedOrder(p).map(s=>s<=N?{type:'seed',seed:s}:null);
 const out=[];let round=0,semis=[];
 while(entrants.length>1){
  round++;const teams=entrants.length,stage=STAGE_BY_TEAMS[teams]||`r${teams}`,next=[],made=[];
  for(let i=0;i<teams;i+=2){
   const x=entrants[i],y=entrants[i+1];
   if(!x||!y){next.push(x||y);continue}
   const f=newFixture(t,{stage,round,slot:made.length+1,homeFrom:x,awayFrom:y});made.push(f);next.push({type:'winner',fixtureId:f.id});
  }
  made.forEach(f=>{f.label=made.length>1?`${STAGE_LABEL[stage]||stage} ${f.slot}`:STAGE_LABEL[stage]||stage});
  out.push(...made);if(teams===4)semis=made;entrants=next;
 }
 if(thirdPlace&&semis.length===2)out.push(newFixture(t,{stage:'third',round:round,slot:1,label:STAGE_LABEL.third,homeFrom:{type:'loser',fixtureId:semis[0].id},awayFrom:{type:'loser',fixtureId:semis[1].id}}));
 return out;
}
export const isKnockout=f=>!!f.stage&&f.stage!=='group';

/* ───────────── ready-made custom formats ─────────────
   league17: 17 teams in 4 groups (4+4+4+5, filled in the order the teams were picked), single round robin in each group,
   top two of every group go through. Quarter-finals cross the groups (A1 v C2, B1 v D2, C1 v A2, D1 v B2), then two
   semi-finals, a third-place match and the Final = 28 + 8 = 36 matches. Teams are just "Team A v Team B" — no home / visitor. */
export const CUSTOM_FORMATS={
 league17:{label:'17 teams · 4 groups, then QF, SF, 3rd place & Final',teams:17,groupSizes:[4,4,4,5],
  qf:CROSS['4/8']}
};
export function buildCustomFormat(key,t,teamIds){
 const c=CUSTOM_FORMATS[key];if(!c)throw Error('Unknown tournament format');
 if(teamIds.length!==c.teams)throw Error(`This format needs exactly ${c.teams} teams`);
 if(new Set(teamIds).size!==teamIds.length)throw Error('A team is listed twice');
 let i=0;const groups=c.groupSizes.map((n,gi)=>{const g={id:uid(),name:`Group ${String.fromCharCode(65+gi)}`,teamIds:teamIds.slice(i,i+n)};i+=n;return g});
 t.groups=groups;
 const league=groupFixtures(t),src=([gi,rank])=>rankSource(groups[gi],rank);
 const qf=c.qf.map(([a,b],k)=>newFixture(t,{stage:'qf',round:1,slot:k+1,label:`Quarter-final ${k+1}`,homeFrom:src(a),awayFrom:src(b)}));
 const sf=[0,1].map(k=>newFixture(t,{stage:'sf',round:2,slot:k+1,label:`Semi-final ${k+1}`,homeFrom:{type:'winner',fixtureId:qf[2*k].id},awayFrom:{type:'winner',fixtureId:qf[2*k+1].id}}));
 const third=newFixture(t,{stage:'third',round:3,slot:1,label:STAGE_LABEL.third,homeFrom:{type:'loser',fixtureId:sf[0].id},awayFrom:{type:'loser',fixtureId:sf[1].id}});
 const fin=newFixture(t,{stage:'final',round:3,slot:1,label:STAGE_LABEL.final,homeFrom:{type:'winner',fixtureId:sf[0].id},awayFrom:{type:'winner',fixtureId:sf[1].id}});
 return {groups,fixtures:[...league,...qf,...sf,third,fin],knockout:{size:8,perGroup:2,thirdPlace:true,custom:key}};
}

/* Who qualifies, in seed order. With groups: all group winners first (best first), then all runners-up, and so on, so
   with 2 groups and 4 qualifiers the bracket is A1 v B2 and B1 v A2. `ready` is true when every league / group fixture is finished. */
export function qualifiers(db,t,{size,perGroup}={}){
 const league=db.fixtures.filter(f=>f.tournamentId===t.id&&(!f.stage||f.stage==='group'));
 const ready=league.length>0&&league.every(f=>DONE.includes(f.status));
 let seeds=[];
 if(t.groups?.length){
  const per=perGroup||Math.ceil((size||t.knockout?.size||4)/t.groups.length),tables=t.groups.map(g=>standings(db,t.id,g.id));
  for(let r=0;r<per;r++)seeds.push(...tables.map(tb=>tb[r]).filter(Boolean).sort((a,b)=>b.pts-a.pts||b.w-a.w||b.nrr-a.nrr).map(x=>x.id));
 }else seeds=standings(db,t.id).map(r=>r.id);
 return {ready,seeds:seeds.slice(0,size||t.knockout?.size||seeds.length)};
}

/* Result of one fixture, or null while undecided. A manual winner (super over, toss, walkover) overrides; a tied match needs one. */
export function fixtureResult(db,f){
 if(!f?.home||!f?.away)return null;
 if(f.winner&&[f.home,f.away].includes(f.winner))return {winner:f.winner,loser:f.winner===f.home?f.away:f.home,decided:'manual'};
 const m=f.matchId&&db.matches.find(x=>x.id===f.matchId);if(!m||m.status!=='completed')return null;
 const o=outcome(m);return o&&!o.tie?{winner:o.winner,loser:o.loser,decided:'match'}:null;
}
/* Knockout fixtures whose match finished level, or was washed out, and nobody has been named the winner yet. */
export const pendingTies=(db,t)=>db.fixtures.filter(f=>f.tournamentId===t.id&&isKnockout(f)&&f.matchId&&!fixtureResult(db,f)&&['completed','no_result','abandoned'].includes(db.matches.find(m=>m.id===f.matchId)?.status));
export function setKnockoutWinner(db,fixtureId,teamId,reason){
 const f=db.fixtures.find(x=>x.id===fixtureId);if(!f)throw Error('Fixture not found');
 if(!f.home||!f.away)throw Error('Both teams must be known first');
 if(![f.home,f.away].includes(teamId))throw Error('The winner must be one of the two teams');
 if(!String(reason||'').trim())throw Error('Reason required (for example super over, toss, walkover)');
 f.winner=teamId;if(f.status!=='live')f.status='played';
 (f.history??=[]).push({at:nowIso(),reason:String(reason).trim().slice(0,150),old:{winner:null}});
 db.audit?.push({id:uid(),fixtureId:f.id,action:'knockout_winner',reason:String(reason).trim().slice(0,150),at:nowIso()});
 return f;
}

/* One side did not turn up. Only before the match has been started; the fixture then counts as played, with a winner and no score. */
export function setWalkover(db,fixtureId,teamId,reason){
 const f=db.fixtures.find(x=>x.id===fixtureId);if(!f)throw Error('Fixture not found');
 if(!f.home||!f.away)throw Error('Both teams must be known first');
 if(f.matchId||!['scheduled','postponed'].includes(f.status))throw Error('A walkover can only be given before the match starts');
 if(![f.home,f.away].includes(teamId))throw Error('The winner must be one of the two teams');
 const r=String(reason||'').trim().slice(0,150);if(!r)throw Error('Reason is required');
 (f.history??=[]).push({at:nowIso(),reason:'Walkover: '+r,old:{status:f.status,winner:null}});
 f.winner=teamId;f.walkover=true;f.status='played';
 db.audit?.push({id:uid(),fixtureId:f.id,action:'walkover',reason:r,at:nowIso()});
 return f;
}
/* Take a walkover back. Teams it had sent on are taken out of the next round again; refused once that match has started. */
export function undoWalkover(db,fixtureId){
 const f=db.fixtures.find(x=>x.id===fixtureId);if(!f?.walkover)throw Error('This is not a walkover');
 if(db.fixtures.some(x=>(x.matchId||x.winner)&&['home','away'].some(s=>x[s+'From']?.fixtureId===f.id)))throw Error('The next round match has already started');
 const {home,away}=f,out=changingResult(db,()=>{
  f.status='scheduled';delete f.winner;delete f.walkover;
  (f.history??=[]).push({at:nowIso(),reason:'Walkover removed',old:{status:'played'}});
  db.audit?.push({id:uid(),fixtureId:f.id,action:'walkover_removed',reason:'Walkover removed',at:nowIso()});
 });
 f.home=home;f.away=away;return out;
}
/* Do something that takes a result away, and take the teams it had sent on out of the later rounds */
export function changingResult(db,fn){const before=bracketSides(db);fn();return followCorrection(db,before)}

/* Fill the home / away of knockout fixtures from the league table and earlier results. Idempotent. Fixtures whose match has started are never touched.
   Returns the changes made: [{fixtureId, side, teamId}]. */
/* A corrected result can send a different team through. Take bracketSides() before the correction and followCorrection() after it:
   places that were filled from a result or a table are filled again, matches that have already started, and walkovers, are left alone and returned. */
const autoSides=db=>{
 const c={...db,fixtures:db.fixtures.map(f=>f.matchId||f.walkover||!isKnockout(f)?f:{...f,...(f.homeFrom?{home:''}:{}),...(f.awayFrom?{away:''}:{})})};
 for(const t of db.tournaments)if(c.fixtures.some(f=>f.tournamentId===t.id&&isKnockout(f)))resolveBracket(c,t);
 return new Map(c.fixtures.map(f=>[f.id,{home:f.home,away:f.away}]));
};
const playedWrong=db=>new Set(db.fixtures.filter(f=>(f.matchId||f.walkover)&&['home','away'].some(s=>{const q=f[s+'From'];if(!['winner','loser'].includes(q?.type))return false;const r=fixtureResult(db,db.fixtures.find(x=>x.id===q.fixtureId));return r&&r[q.type]!==f[s]})).map(f=>f.id));
export const bracketSides=db=>({auto:autoSides(db),wrong:playedWrong(db)});
export function followCorrection(db,before){
 const now=autoSides(db),changed=[];
 for(const f of db.fixtures){if(f.matchId||f.walkover)continue;for(const s of['home','away']){const a=before.auto.get(f.id)?.[s],b=now.get(f.id)?.[s];if(f[s+'From']&&a!==b&&f[s]===a){f[s]=b||'';changed.push(f.id)}}}
 return {changed,started:[...playedWrong(db)].filter(id=>!before.wrong.has(id))};
}
export function resolveBracket(db,t){
 const fx=db.fixtures.filter(f=>f.tournamentId===t.id&&isKnockout(f)),byId=new Map(fx.map(f=>[f.id,f])),changes=[];
 const q=t.knockout?qualifiers(db,t,{size:t.knockout.size,perGroup:t.knockout.perGroup}):{ready:false,seeds:[]};
 const tables=new Map();
 const rankTeam=({groupId,rank})=>{
  const own=db.fixtures.filter(f=>f.tournamentId===t.id&&f.groupId===groupId&&(!f.stage||f.stage==='group'));
  if(!own.length||!own.every(f=>DONE.includes(f.status)))return '';
  if(!tables.has(groupId))tables.set(groupId,standings(db,t.id,groupId));
  return tables.get(groupId)[rank-1]?.id||'';
 };
 for(let pass=0;pass<8;pass++){
  let moved=false;
  for(const f of fx){
   if(f.matchId)continue;
   for(const side of ['home','away']){
    const from=f[side+'From'];if(!from||f[side])continue;
    let team='';
    if(from.type==='rank')team=rankTeam(from);
    else if(from.type==='seed')team=q.ready?q.seeds[from.seed-1]||'':'';
    else{const r=fixtureResult(db,byId.get(from.fixtureId));team=r?(from.type==='winner'?r.winner:r.loser):''}
    if(team){f[side]=team;changes.push({fixtureId:f.id,side,teamId:team});moved=true}
   }
  }
  if(!moved)break;
 }
 return changes;
}
export function champion(db,t){const f=db.fixtures.find(x=>x.tournamentId===t.id&&x.stage==='final');const r=f&&fixtureResult(db,f);return r?r.winner:null}
export {sideLabel} from './side-label.js';

/* ───────────── date / time helpers ───────────── */
const pad=n=>String(n).padStart(2,'0');
/* 'YYYY-MM-DD HH:mm' (or with a T) → minutes since the epoch (naive local time). Anything else, or an impossible date, → null. */
export function parseWhen(str){
 const m=/^\s*(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})/.exec(String(str||''));if(!m)return null;
 const [y,mo,d,h,mi]=m.slice(1).map(Number),dt=new Date(Date.UTC(y,mo-1,d,h,mi));
 if(h>23||mi>59||dt.getUTCFullYear()!==y||dt.getUTCMonth()!==mo-1||dt.getUTCDate()!==d)return null;
 return dt.getTime()/60000;
}
export const fmtWhen=min=>{const d=new Date(min*60000);return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`};
/* rough time a match occupies the ground: two innings, about 4.5 minutes an over, plus the break */
export const matchMinutes=(overs=10)=>Math.round(2*overs*4.5+25);

const live=f=>!['cancelled','postponed','played'].includes(f.status);
const norm=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
const teamsOf=f=>[f.home,f.away].filter(Boolean);

/* ───────────── clash detection ───────────── */
/* Two kinds: a ground booked twice at overlapping times, and a team that plays two matches closer together than restMin minutes (or at the same time).
   Only fixtures with a readable startsAt and a status of scheduled / live are compared. Returns [{type:'ground'|'team', fixtureIds:[a,b], venue?, teamId?, minutes}]
   where minutes is the overlap for a ground clash and the gap (negative = overlap) for a team clash. */
export function findClashes(fixtures,{durationMin=120,restMin=0}={}){
 const items=fixtures.filter(live).map(f=>{const s=parseWhen(f.startsAt);return s===null?null:{f,s,e:s+(f.durationMin||durationMin)}}).filter(Boolean).sort((a,b)=>a.s-b.s);
 const out=[];
 for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){
  const a=items[i],b=items[j];
  if(b.s>=a.e+Math.max(0,restMin))break;      // sorted by start: nothing later can clash with a
  const ids=[a.f.id,b.f.id],overlap=Math.min(a.e,b.e)-b.s;
  if(overlap>0&&norm(a.f.venue)&&norm(a.f.venue)===norm(b.f.venue))out.push({type:'ground',fixtureIds:ids,venue:a.f.venue.trim(),minutes:overlap});
  const gap=b.s-a.e;
  for(const t of teamsOf(a.f))if(teamsOf(b.f).includes(t)&&gap<restMin)out.push({type:'team',fixtureIds:ids,teamId:t,minutes:gap});
 }
 return out;
}

/* ───────────── auto-scheduling ───────────── */
/* Put fixtures into ground / date / time-slot cells, earliest first, without creating a clash:
     grounds       ['Sector 21 Ground', ...]       at least one
     dates         ['2026-11-14', ...]             at least one
     slots         ['08:00', '13:00', ...]         at least one, HH:mm
     durationMin   how long a match occupies a ground (default from the fixtures' overs, else 120)
     restMin       minimum gap between two matches of the same team (default 60)
     maxPerDay     matches one team may play on one date (default 1)
     existing      other fixtures that already hold ground time (e.g. other tournaments)
     reschedule    also move fixtures that already have a time (default false: only fixtures with no readable time)
   Knockout fixtures are placed after the fixtures they depend on. Returns {assigned:[{fixtureId,startsAt,venue}], unscheduled:[{fixtureId,reason}]}.
   Nothing is changed until you call applySchedule(). */
export function scheduleFixtures(fixtures,opts={}){
 const grounds=(opts.grounds||[]).map(g=>String(g).trim()).filter(Boolean),dates=[...new Set(opts.dates||[])].sort(),slots=[...new Set(opts.slots||[])].sort();
 if(!grounds.length)throw Error('Add at least one ground');
 if(!dates.length)throw Error('Add at least one date');
 if(!slots.length)throw Error('Add at least one time slot');
 for(const d of dates)for(const s of slots)if(parseWhen(`${d} ${s}`)===null)throw Error(`"${d} ${s}" is not a valid date and time (use YYYY-MM-DD and HH:mm)`);
 const dur=Number(opts.durationMin)||120,rest=opts.restMin===undefined?60:Math.max(0,Number(opts.restMin)),perDay=Math.max(1,Number(opts.maxPerDay)||1),existing=opts.existing||[];
 const cells=[];for(const d of dates)for(const s of slots)grounds.forEach((g,gi)=>cells.push({date:d,ground:g,gi,start:parseWhen(`${d} ${s}`)}));
 cells.sort((a,b)=>a.start-b.start||a.gi-b.gi);
 const todo=fixtures.filter(f=>!f.matchId&&['scheduled'].includes(f.status)&&(opts.reschedule||parseWhen(f.startsAt)===null));
 const moving=new Set(todo.map(f=>f.id));
 const book=[];for(const f of [...fixtures,...existing]){if(moving.has(f.id)||!live(f))continue;const s=parseWhen(f.startsAt);if(s!==null)book.push({id:f.id,s,e:s+(f.durationMin||dur),venue:norm(f.venue),teams:teamsOf(f)})}
 const all=new Map([...fixtures,...existing].map(f=>[f.id,f])),endOf=new Map(),assigned=[],unscheduled=[];
 const key=f=>(isKnockout(f)?1000:0)+(f.round||0);   // every league / group fixture is placed before any knockout fixture
 const order=todo.map((f,i)=>({f,i})).sort((a,b)=>key(a.f)-key(b.f)||a.i-b.i).map(x=>x.f);
 for(const f of order){
  let earliest=-Infinity,blocked='';
  for(const from of [f.homeFrom,f.awayFrom]){
   if(!from)continue;
   if(from.type==='seed'||from.type==='rank'){   // qualifiers are only known when the whole league stage is over
    for(const lf of fixtures.filter(x=>x.tournamentId===f.tournamentId&&!isKnockout(x)&&live(x))){
     if(endOf.has(lf.id))earliest=Math.max(earliest,endOf.get(lf.id)+rest);
     else if(moving.has(lf.id))blocked='The league matches could not all be scheduled';
     else{const st=parseWhen(lf.startsAt);if(st!==null)earliest=Math.max(earliest,st+(lf.durationMin||dur)+rest)}
    }
    continue;
   }
   const dep=all.get(from.fixtureId);if(!dep)continue;
   if(endOf.has(dep.id))earliest=Math.max(earliest,endOf.get(dep.id)+rest);
   else if(moving.has(dep.id))blocked='It follows a match that could not be scheduled';
   else{const s=parseWhen(dep.startsAt);if(s!==null&&live(dep))earliest=Math.max(earliest,s+(dep.durationMin||dur)+rest)}
  }
  if(blocked){unscheduled.push({fixtureId:f.id,reason:blocked});continue}
  const teams=teamsOf(f),d=f.durationMin||dur;
  const cell=cells.find(c=>{
   if(c.start<earliest)return false;
   const e=c.start+d;
   for(const b of book){
    if(b.venue===norm(c.ground)&&c.start<b.e&&b.s<e)return false;
    for(const t of teams)if(b.teams.includes(t)){if(c.start<b.e+rest&&b.s<e+rest)return false}
   }
   for(const t of teams)if(book.filter(b=>b.teams.includes(t)&&fmtWhen(b.s).slice(0,10)===c.date).length>=perDay)return false;
   return true;
  });
  if(!cell){unscheduled.push({fixtureId:f.id,reason:'No free ground and slot is left that avoids a clash'});continue}
  book.push({id:f.id,s:cell.start,e:cell.start+d,venue:norm(cell.ground),teams});endOf.set(f.id,cell.start+d);
  assigned.push({fixtureId:f.id,startsAt:fmtWhen(cell.start),venue:cell.ground});
 }
 return {assigned,unscheduled};
}
export function applySchedule(fixtures,assigned,reason='Auto-scheduled'){
 for(const a of assigned){const f=fixtures.find(x=>x.id===a.fixtureId);if(!f)continue;(f.history??=[]).push({at:nowIso(),reason,old:{startsAt:f.startsAt,venue:f.venue}});f.startsAt=a.startsAt;f.venue=a.venue}
 return assigned.length;
}

/* Clashes that involve one tournament's fixtures, checked against every fixture in the league (grounds are shared between tournaments). */
export function tourClashes(db,t,{restMin=60}={}){
 const durationMin=matchMinutes(t.defaultRules?.overs||10);
 return findClashes(db.fixtures,{durationMin,restMin}).filter(c=>c.fixtureIds.some(id=>db.fixtures.find(f=>f.id===id)?.tournamentId===t.id));
}
