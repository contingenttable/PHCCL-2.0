/* Public snapshot: the ONLY shape of data that leaves the scorer's device, plus the read-side helpers the
   viewer arena uses. Pure functions (no DOM, no network) so they can be unit-tested. */
import {outcome,lastOver,overSeries,playerOfMatch,bowlerDots} from './insights.js';
import {soWinner} from './engine.js';
import {playerPid,cleanPid,peopleIndex} from './pubid.js';

const num=(v,d=0)=>Number.isFinite(+v)?+v:d;
const str=(v,max=80)=>String(v??'').slice(0,max);
/* scheduledAt / createdAt may be a Date, an ISO string or a plain 'YYYY-MM-DD HH:mm' (kept as typed so a date-only value stays date-only) */
const atOf=v=>v instanceof Date?(isNaN(v)?'':v.toISOString()):String(v??'').trim().slice(0,40);
const logoData=v=>{const x=String(v??'');return x.length<=120000&&/^data:image\/(?:jpe?g|png|gif|webp|bmp|avif|heif|heic);base64,[a-z0-9+/]+=*$/i.test(x)?x:''};

/* Compact structured form of one ball for the public viewer, so it can write the line in Hindi (hindi-commentary.js). Only non-zero parts are kept.
   b/wd/nb/by/lb/ot = runs off the bat / wide / no-ball / bye / leg-bye / overthrow; k = wicket kind; p = batter out; f = fielder; s = striker (boundaries and
   wickets only); bw = bowler (wickets only); cu = the scorer typed this comment by hand, so it is never auto-translated. */
export function evOf(c,nm){
 const e=c?.event;if(!e)return undefined;const o={};
 for(const [k,f] of [['b','bat'],['wd','wide'],['nb','noBall'],['by','bye'],['lb','legBye'],['ot','overthrow']])if(+e[f]>0)o[k]=+e[f];
 if(e.wicket){o.k=String(e.wicket.kind||'');if(e.wicket.playerId)o.p=nm(e.wicket.playerId);if(e.wicket.fielderId)o.f=nm(e.wicket.fielderId);if(c.bid)o.bw=nm(c.bid)}
 if((e.wicket||+e.bat>=4)&&c.sid)o.s=nm(c.sid);
 if(e.comment)o.cu=1;
 return o;
}

/* Wickets, sixes and fours with the time they were scored, so a viewer can jump to them in the match video: [ball, kind, epoch seconds, player]. */
const keyMoments=(list,nm)=>{const out=[];for(const c of list||[]){const e=c.event,t=Math.floor(Date.parse(e?.at||'')/1000);if(!t)continue;
 if(e.wicket)out.push([c.ball,'w',t,nm(e.wicket.playerId||c.sid)]);else if((+e.bat===6||+e.bat===4)&&!e.overthrow)out.push([c.ball,String(e.bat),t,nm(c.sid)])}
 return out.length?out.slice(-80):undefined};

/* Build the public snapshot of one match. Never includes internal ids, tokens or audit data; players carry a one-way public code (pubid.js). */
export function buildSnapshot(m,db,project){
 const nm=id=>db.players.find(p=>p.id===id)?.name||db.teams.find(t=>t.id===id)?.name||'Unknown';
 const teamLogo=id=>logoData(db.teams.find(t=>t.id===id)?.logo);
 const tour=db.tournaments.find(t=>t.id===m.tournamentId),o=outcome(m);
 const squadOf=tid=>(db.teams.find(t=>t.id===tid)?.roster||[]).slice(0,25).map(id=>db.players.find(p=>p.id===id)?.name).filter(Boolean);
 const innings=m.innings.filter((inn,i)=>i===0||inn.events.some(e=>e.type==='ball')).map((inn,i)=>{
  const p=project(inn,m.rules),dots=bowlerDots(inn);
  return {
   batting:nm(inn.batting),bowling:nm(inn.bowling),runs:p.runs,wickets:p.wickets,overs:p.overs,balls:p.balls,nb:inn.events.filter(e=>e.type==='ball').length,
   runRate:+p.runRate.toFixed(2),target:inn.target||null,ovs:inn.revised?inn.revised.overs:undefined,ao:inn.allOut&&(i===0||p.runs<(inn.target||0))||undefined,live:inn.status==='live',fh:inn.status==='live'&&p.freeHit||undefined,extras:p.extras,
   striker:p.striker?nm(p.striker):'',nonStriker:p.nonStriker?nm(p.nonStriker):'',bowler:p.bowler?nm(p.bowler):'',
   batters:Object.entries(p.batters).map(([id,v])=>{const pr=db.players.find(x=>x.id===id);const pnick=(pr?.nickName||'').trim().slice(0,24);return {name:nm(id),pid:playerPid(pr||{id}),nick:pnick||undefined,runs:v.runs,balls:v.balls,fours:v.fours,sixes:v.sixes,out:v.out?v.out.kind:null}}),
   bowlers:Object.entries(p.bowlers).map(([id,v])=>{const pr=db.players.find(x=>x.id===id);const pnick=(pr?.nickName||'').trim().slice(0,24);return {name:nm(id),pid:playerPid(pr||{id}),nick:pnick||undefined,balls:v.balls,runs:v.runs,wickets:v.wickets,dots:dots[id]||undefined}}),
   /* catches, stumpings, run-outs, assists per fielder: the player card rates fielding from them */
   fld:Object.entries(p.fielders).map(([id,v])=>({name:nm(id),pid:playerPid(db.players.find(x=>x.id===id)||{id}),n:[v.catches,v.stumpings,v.runOuts,v.assists]})),
   recent:p.recent.map(x=>({ot:x.overthrow||0,bat:x.bat||0,wide:x.wide||0,noBall:x.noBall||0,bye:x.bye||0,legBye:x.legBye||0,wicket:x.wicket?.kind||null})),
   thisOver:lastOver(inn,m.rules).slice(-12).map(c=>c.e).map(x=>({ot:x.overthrow||0,bat:x.bat||0,wide:x.wide||0,noBall:x.noBall||0,bye:x.bye||0,legBye:x.legBye||0,wicket:x.wicket?.kind||null})),
   fow:p.fow.slice(0,11).map(f=>({r:f.runs,w:f.wicket,n:f.playerId?nm(f.playerId):'',b:f.ball})),
   commentary:p.commentary.slice(-40).map(x=>({ball:x.ball,text:x.text,ev:evOf(x,nm)})),
   km:keyMoments(p.commentary,nm),
   ovr:overSeries(inn,m.rules).slice(0,40).map(o=>[o.runs,o.wickets])};
 });
 return {teamA:nm(m.teamA),teamB:nm(m.teamB),teamALogo:teamLogo(m.teamA),teamBLogo:teamLogo(m.teamB),overs:m.overs,bp:m.rules.ballsPerOver||6,mw:m.rules.maxWickets||10,status:(m.soPending||m.so?.status==='live')?'live':(m.status==='no_result'||m.status==='abandoned')?'completed':m.status,result:m.result||'',nr:m.status==='no_result'||m.status==='abandoned'||undefined,ko:m.stage&&m.stage!=='group'||undefined,fin:m.stage==='final'||undefined,so:soBlock(db,m,project,nm),venue:m.venue||'',scheduledAt:atOf(m.scheduledAt),startedAt:atOf(m.createdAt),
  toss:m.toss?{winner:nm(m.toss.winner),elected:m.toss.elected==='bowl'?'bowl':'bat'}:undefined,
  squads:{a:squadOf(m.teamA),b:squadOf(m.teamB)},xi:(()=>{const a=xiSide(db,m,m.teamA),b=xiSide(db,m,m.teamB);return a||b?{a,b}:undefined})(),tournament:tour?.name||'',winner:o?.winner?nm(o.winner):'',tie:!!o&&!o.winner,led:m.ledView||undefined,pom:m.status==='completed'&&playerOfMatch(m)?nm(playerOfMatch(m).id):undefined,pomPid:m.status==='completed'&&playerOfMatch(m)?playerPid(db.players.find(p=>p.id===playerOfMatch(m).id)):undefined,innings,updatedAt:new Date().toISOString()};
}

/* Public rows come from an open database: coerce every field to a safe type/length before it is rendered. */
export function normalizeRow(row){
 const x=row?.score_snapshot||{};
 const ints=(a,f)=>(Array.isArray(a)?a:[]).slice(0,40).map(f);
 return {id:str(row?.id,40),updatedAt:str(row?.updated_at||x.updatedAt,40),snap:{
  teamA:str(x.teamA),teamB:str(x.teamB),teamALogo:logoData(x.teamALogo),teamBLogo:logoData(x.teamBLogo),overs:num(x.overs),bp:Math.min(12,Math.max(1,num(x.bp,6)))||6,mw:x.mw?Math.min(11,Math.max(1,num(x.mw))):0,status:x.status==='completed'?'completed':'live',result:str(x.result,160),nr:x.nr===true||x.status==='completed'&&!x.winner&&/^(?:No result|Match abandoned)\b/.test(str(x.result,160)),ko:x.ko===true,fin:x.fin===true||undefined,so:cleanSo(x.so),
  led:['score','intro','break','potm'].includes(x.led)?x.led:'',pom:x.pom?str(x.pom,60):'',pomPid:cleanPid(x.pomPid),
  venue:str(x.venue),scheduledAt:str(x.scheduledAt,40),startedAt:str(x.startedAt,40),tournament:str(x.tournament),winner:str(x.winner),tie:!!x.tie,
  toss:x.toss?{winner:str(x.toss.winner),elected:x.toss.elected==='bowl'?'bowl':'bat'}:null,
  xi:cleanXi(x.xi),
  squads:{a:(Array.isArray(x.squads?.a)?x.squads.a:[]).slice(0,25).map(n=>str(n,60)),b:(Array.isArray(x.squads?.b)?x.squads.b:[]).slice(0,25).map(n=>str(n,60))},
  innings:ints(x.innings,i=>({batting:str(i?.batting),bowling:str(i?.bowling),runs:num(i?.runs),wickets:num(i?.wickets),overs:str(i?.overs,8)||'0.0',
   balls:num(i?.balls),nb:num(i?.nb),runRate:num(i?.runRate),target:i?.target?num(i.target):null,ovs:i?.ovs?num(i.ovs):undefined,ao:i?.ao===true,live:!!i?.live,fh:i?.fh===true||undefined,
   striker:str(i?.striker),nonStriker:str(i?.nonStriker),bowler:str(i?.bowler),
   extras:{wide:num(i?.extras?.wide),noBall:num(i?.extras?.noBall),bye:num(i?.extras?.bye),legBye:num(i?.extras?.legBye),penalty:num(i?.extras?.penalty),overthrow:num(i?.extras?.overthrow)},
   batters:ints(i?.batters,b=>({name:str(b?.name),pid:cleanPid(b?.pid),nick:b?.nick?str(b.nick,24):undefined,runs:num(b?.runs),balls:num(b?.balls),fours:num(b?.fours),sixes:num(b?.sixes),out:b?.out?str(b.out,20):null})),
   bowlers:ints(i?.bowlers,b=>({name:str(b?.name),pid:cleanPid(b?.pid),nick:b?.nick?str(b.nick,24):undefined,balls:num(b?.balls),runs:num(b?.runs),wickets:num(b?.wickets),dots:num(b?.dots)})),
   fld:ints(i?.fld,f=>({name:str(f?.name),pid:cleanPid(f?.pid),n:[0,1,2,3].map(k=>Math.min(99,Math.max(0,num(f?.n?.[k]))))})),
   recent:ints(i?.recent,r=>({ot:num(r?.ot),bat:num(r?.bat),wide:num(r?.wide),noBall:num(r?.noBall),bye:num(r?.bye),legBye:num(r?.legBye),wicket:r?.wicket?str(r.wicket,20):null})),
   thisOver:ints(i?.thisOver,r=>({ot:num(r?.ot),bat:num(r?.bat),wide:num(r?.wide),noBall:num(r?.noBall),bye:num(r?.bye),legBye:num(r?.legBye),wicket:r?.wicket?str(r.wicket,20):null})),
   fow:ints(i?.fow,f=>({r:num(f?.r),w:num(f?.w),n:str(f?.n,60),b:num(f?.b)})),
   commentary:ints(i?.commentary,c=>({ball:str(c?.ball,8),text:str(c?.text,200),ev:cleanEv(c?.ev)})),
   km:(Array.isArray(i?.km)?i.km:[]).slice(0,80).filter(Array.isArray).map(k=>[str(k[0],8),['w','6','4'].includes(k[1])?k[1]:'4',num(k[2]),str(k[3],60)]),
   ovr:(Array.isArray(i?.ovr)?i.ovr:[]).slice(0,40).map(o=>[num(o?.[0]),num(o?.[1])])}))}};
}

/* Rows come from an open database: rebuild `ev` field by field so nothing unexpected ever reaches the page. */
const EVN=['b','wd','nb','by','lb','ot'],EVS=['p','f','s','bw'];
export function cleanEv(v){
 if(!v||typeof v!=='object')return undefined;const o={};
 for(const k of EVN){const n=Math.floor(num(v[k]));if(n>0)o[k]=Math.min(n,99)}
 if(v.k)o.k=str(v.k,20).replace(/[^a-z_]/g,'');
 for(const k of EVS)if(v[k])o[k]=str(v[k],60);
 if(v.cu)o.cu=1;
 return o;
}

export const started=s=>s.innings.some(i=>i.balls>0);
export const isLive=s=>s.status!=='completed'&&started(s);
export const isDone=s=>s.status==='completed';

/* One chip's face + class, shared by scorer and viewer so a ball always looks the same. */
export function ballFace(e){
 if(e.wicket)return{t:'W',c:'w'};
 if(e.wide)return{t:e.wide>1?`Wd${e.wide-1}`:'Wd',c:'x'};
 if(e.noBall)return{t:e.bat?`Nb+${e.bat}`:'Nb',c:'x'};
 if(e.bye)return{t:'B'+e.bye,c:'x'};
 if(e.legBye)return{t:'Lb'+e.legBye,c:'x'};
 if(e.bat===6&&!e.ot)return{t:'6',c:'six'};
 if(e.bat===4&&!e.ot)return{t:'4',c:'four'};
 if(e.bat>0)return{t:e.ot?e.bat+'ot':String(e.bat),c:'r'};
 return{t:'•',c:'dot'};
}

/* Tournament statistics computed from every published snapshot. Players are keyed by their public code; matches published before codes existed fall back to the name (pubid.js). */
export function aggregate(snaps,roster){
 const who=peopleIndex(snaps,roster),bat=new Map(),bowl=new Map(),team=new Map();let runs=0,wkts=0,fours=0,sixes=0,matches=0;
 const T=n=>{if(!team.has(n))team.set(n,{name:n,played:0,won:0,lost:0,tied:0,runs:0,balls:0,conceded:0,wkts:0});return team.get(n)};
 for(const {snap:s} of snaps){
  if(!started(s))continue;matches++;
  for(const i of s.innings){
   runs+=i.runs;wkts+=i.wickets;
   const tb=T(i.batting),tw=T(i.bowling);tb.runs+=i.runs;tb.balls+=i.balls;tw.conceded+=i.runs;tw.wkts+=i.wickets;
   for(const b of i.batters){fours+=b.fours;sixes+=b.sixes;const k=who.key(b.name,i.batting,b.pid),z=bat.get(k)||{key:k,name:b.name,ref:who.ref(b.name,k),team:i.batting,runs:0,balls:0,fours:0,sixes:0,inns:0,best:0};
    z.runs+=b.runs;z.balls+=b.balls;z.fours+=b.fours;z.sixes+=b.sixes;z.inns++;z.best=Math.max(z.best,b.runs);bat.set(k,z)}
   for(const b of i.bowlers){const k=who.key(b.name,i.bowling,b.pid),z=bowl.get(k)||{key:k,name:b.name,ref:who.ref(b.name,k),team:i.bowling,balls:0,runs:0,wickets:0};z.balls+=b.balls;z.runs+=b.runs;z.wickets+=b.wickets;bowl.set(k,z)}
  }
  if(isDone(s)){const a=T(s.teamA),b=T(s.teamB);a.played++;b.played++;
   if(s.winner){const w=T(s.winner),l=s.winner===s.teamA?b:a;w.won++;l.lost++}else if(s.tie){a.tied++;b.tied++}}
 }
 const by=(m,k,asc=false)=>[...m.values()].sort((p,q)=>asc?p[k]-q[k]:q[k]-p[k]);
 return {
  totals:{matches,runs,wickets:wkts,fours,sixes},
  allBat:[...bat.values()],allBowl:[...bowl.values()],
  batters:by(bat,'runs').filter(x=>x.runs>0).slice(0,10),
  sixers:by(bat,'sixes').filter(x=>x.sixes>0).slice(0,10),
  bowlers:[...bowl.values()].sort((p,q)=>q.wickets-p.wickets||p.runs-q.runs).filter(x=>x.wickets>0).slice(0,10),
  teams:[...team.values()].map(t=>({...t,rr:t.balls?+(t.runs*6/t.balls).toFixed(2):0})).sort((p,q)=>q.won-p.won||q.runs-p.runs)
 };
}

/* Monotonic delivery counter for viewers. recent[] is capped at 8, so its length stops changing after the 8th ball. */
export const dcOf=i=>(i.balls||0)+(i.extras?.wide||0)+(i.extras?.noBall||0);

/* Declared Playing XI (names only) so viewers can see who is in the team. */
const xiSide=(db,m,tid)=>{const d=m.xi?.[tid];if(!d?.ids?.length)return null;const n=id=>db.players.find(p=>p.id===id)?.name||'';return{names:d.ids.map(n).filter(Boolean),captain:n(d.captain),keeper:n(d.keeper)}};
const cleanXi=x=>{const side=v=>v&&Array.isArray(v.names)&&v.names.length?{names:v.names.slice(0,15).map(n=>String(n).slice(0,60)),captain:String(v.captain||'').slice(0,60),keeper:String(v.keeper||'').slice(0,60)}:null;const a=side(x?.a),b=side(x?.b);return a||b?{a,b}:undefined};

/* Super Over summary for viewers: two short lines and who won. */
const soBlock=(db,m,project,nm)=>{const s=m.so;if(!s?.innings?.length)return undefined;
 const w=soWinner(m);
 return{round:s.round||1,status:s.status==='completed'?'completed':'live',winner:w?nm(w):'',teams:s.innings.map(i=>{const p=project(i,s.rules);return{name:nm(i.batting),runs:p.runs,wickets:p.wickets,overs:String(p.overs)}})};
};
const cleanSo=x=>{if(!x||!Array.isArray(x.teams)||!x.teams.length)return undefined;
 return{round:Math.max(1,Math.min(9,+x.round||1)),status:x.status==='completed'?'completed':'live',winner:String(x.winner||'').slice(0,60),teams:x.teams.slice(0,2).map(t=>({name:String(t?.name||'').slice(0,60),runs:Math.max(0,+t?.runs||0),wickets:Math.max(0,+t?.wickets||0),overs:String(t?.overs??'').slice(0,8)}))};};
