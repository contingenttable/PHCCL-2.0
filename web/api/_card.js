/* Shared by api/og.js (preview image) and api/share.js (link-preview HTML). Pure functions — no network, no DOM — so they are unit-tested.
   Input is a PUBLIC score snapshot (the same data the viewer shows); nothing private can reach the card. */
export const SITE='PHCCL Live';
export const validId=id=>/^[A-Za-z0-9_-]{1,40}$/.test(String(id||''));
const S=(v,n=80)=>String(v??'').slice(0,n);
const N=v=>Number.isFinite(+v)?+v:0;
const pngJpg=v=>{const x=String(v||'');return x.length<=120000&&/^data:image\/(?:png|jpe?g);base64,[a-z0-9+/]+=*$/i.test(x)?x:''};

export function cardModel(row){
  const x=row?.score_snapshot||row||{};
  const inn=(Array.isArray(x.innings)?x.innings:[]).slice(0,6).map(i=>({batting:S(i?.batting),runs:N(i?.runs),wickets:N(i?.wickets),overs:S(i?.overs,8)||'0.0',balls:N(i?.balls),live:!!i?.live,target:i?.target?N(i.target):null,runRate:N(i?.runRate),ovs:i?.ovs?N(i.ovs):0}));
  const teams=[S(x.teamA)||'Team A',S(x.teamB)||'Team B'];
  const logos=[pngJpg(x.teamALogo),pngJpg(x.teamBLogo)];
  const nk=v=>String(v??'').trim().toLowerCase().replace(/\s+/g,' ');
  const started=inn.some(i=>i.balls>0),hasRes=!!S(x.result,120);
  /* No ball bowled and no result text = not started, whatever the status field says (a bad 'completed' must never show as a finished match).
     A recorded winner / tie / result text on a non-live status still means the match is over. */
  const postponed=x.status==='postponed'&&!started;
  const done=(x.status==='completed'&&(started||hasRes))||(hasRes&&(!!x.winner||!!x.tie));
  const live=started&&!done;
  const cur=[...inn].reverse().find(i=>i.live)||inn.at(-1);
  let line=S(x.result,120);
  if(!line){
    if(live&&cur){
      if(cur.target){const need=Math.max(0,cur.target-cur.runs),left=Math.max(0,(cur.ovs||N(x.overs))*(N(x.bp)||6)-cur.balls);line=need>0?`${cur.batting} need ${need} from ${left} balls`:'Target reached'}
      else line=`${cur.batting} batting · CRR ${cur.runRate.toFixed(2)}`;
    }else line=postponed?'Match postponed':done?'Match completed':started?'Live':'Match not started yet';
  }
  /* Pair each team with ITS innings. Match by name (ignoring case / spacing); a team whose name does not match any innings
     (renamed team, odd spacing) takes the next innings nobody else claimed, so a side that batted is never shown as "Yet to bat". */
  const claim=[null,null],used=new Set();
  teams.forEach((name,k)=>{const j=inn.findIndex((z,q)=>!used.has(q)&&nk(z.batting)===nk(name));if(j>=0){claim[k]=j;used.add(j)}});
  teams.forEach((name,k)=>{if(claim[k]!==null)return;const j=inn.findIndex((z,q)=>!used.has(q)&&z.balls>0&&!teams.some(t=>nk(t)===nk(z.batting)));if(j>=0){claim[k]=j;used.add(j)}});
  const sides=teams.map((name,k)=>{const i=claim[k]!==null?inn[claim[k]]:null;return{name,logo:logos[k],win:!!x.winner&&nk(x.winner)===nk(name),batting:!!i&&live&&i.live,score:i&&i.balls>0?`${i.runs}/${i.wickets}`:'—',overs:i&&i.balls>0?`(${i.overs})`:'Yet to bat'}});
  const meta=[S(x.tournament)||'Friendly',N(x.overs)?`${N(x.overs)} ov`:'',S(x.venue)].filter(Boolean).join(' · ');
  const state=done?'RESULT':live?'LIVE':'UPCOMING';
  return{state,sides,line,meta,title:`${teams[0]} vs ${teams[1]}`,asOf:S(x.updatedAt,40),at:postponed?'':S(x.scheduledAt,40)||S(x.startedAt,40)};
}

/* Match date for the server-rendered link preview (the server runs in UTC, so it states the league's own clock explicitly).
   A value with Z / +05:30 is converted to IST; a plain 'YYYY-MM-DD HH:mm' was typed on the scorer's phone and is kept as typed; a date-only value has no time. */
const MONS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
export function whenIST(v){
  const s=String(v??'').trim(),m=/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s);if(!m)return '';
  let Y=+m[1],M=+m[2]-1,D=+m[3],h=m[4]==null?null:+m[4],mi=+(m[5]||0);
  if(/[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?\s*(?:Z|[+-]\d{2}:?\d{2})$/i.test(s)){
    const t=Date.parse(s.replace(' ','T'));if(Number.isNaN(t))return '';
    const k=new Date(t+330*6e4);Y=k.getUTCFullYear();M=k.getUTCMonth();D=k.getUTCDate();h=k.getUTCHours();mi=k.getUTCMinutes();
  }
  if(M<0||M>11||D<1||D>31)return '';
  const day=`${D} ${MONS[M]} ${Y}`;
  return h===null?day:`${day} · ${h%12||12}:${String(mi).padStart(2,'0')} ${h<12?'am':'pm'} IST`;
}

/* plain-text summary for <title> / og:description / WhatsApp */
export function describe(m){
  const sc=m.sides.filter(s=>s.score!=='—').map(s=>`${s.name} ${s.score} ${s.overs}`.trim());
  return{title:`${m.state==='LIVE'?'🔴 LIVE · ':''}${m.title} · ${SITE}`,description:[...sc,m.state==='UPCOMING'&&m.at?'':m.line,whenIST(m.at),m.state==='UPCOMING'?m.meta:''].filter(Boolean).join(' · ')};
}

export const escHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
