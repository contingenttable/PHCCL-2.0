/* Public player identity. A player keeps one stable id for life (db.players[].id, or .cid when the shared league already knew them); the public
   never sees that id, only a one-way short code of it (pid). With it a renamed player keeps their season record and two players who share a name
   stay apart. Matches published before codes existed are matched by name, inside the same team first. Pure: no DOM, no network. */
const h32=(t,seed)=>{let h=seed>>>0;for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619)>>>0}h^=h>>>15;h=Math.imul(h,2246822507)>>>0;h^=h>>>13;return h>>>0};
export const pubId=id=>{id=String(id||'');return id?(h32('phccl:'+id,2166136261).toString(36).padStart(7,'0')+h32(id+':pub',3735928559).toString(36).padStart(7,'0')).slice(0,14):undefined};
export const playerPid=p=>p?pubId(p.cid||p.id):undefined;
export const cleanPid=v=>/^[a-z0-9]{14}$/.test(String(v||''))?String(v):undefined;
const nk=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');

/* Index of who is who over a set of published matches. key(name,team,pid) → one key per person.
   roster = the published squads as [{name,team,pid}]: it also tells apart namesakes who have not played yet. */
export function peopleIndex(snaps,roster=[]){
 const inTeam=new Map(),any=new Map(),add=(m,k,p)=>(m.get(k)||m.set(k,new Set()).get(k)).add(p);
 for(const {snap:s} of snaps||[])for(const i of s?.innings||[]){
  for(const [list,team] of [[i.batters,i.batting],[i.bowlers,i.bowling]])for(const b of list||[])if(b.pid){add(inTeam,nk(team)+'|'+nk(b.name),b.pid);add(any,nk(b.name),b.pid)}}
 const squads=new Map();for(const p of roster){if(p.pid){add(inTeam,nk(p.team)+'|'+nk(p.name),p.pid);add(any,nk(p.name),p.pid)}add(squads,nk(p.name),nk(p.team))}
 /* squads published before codes existed: the same name in two squads is two people, known by their team */
 for(const p of roster){const n=nk(p.name),k=nk(p.team)+'|'+n;if(!p.pid&&squads.get(n).size>1&&!inTeam.has(k)){add(inTeam,k,'n:'+n+'|'+nk(p.team));add(any,n,'n:'+n+'|'+nk(p.team))}}
 const only=s=>s&&s.size===1?[...s][0]:'';
 return{
  key:(name,team,pid)=>pid||only(inTeam.get(nk(team)+'|'+nk(name)))||only(any.get(nk(name)))||'n:'+nk(name),
  shared:name=>(any.get(nk(name))?.size||0)>1,
  /* what a link to this player carries: the plain name, plus the code only when two people share the name */
  ref(name,key){return this.shared(name)&&!String(key).startsWith('n:')?`${name}~${key}`:name}};
}
export const parseRef=ref=>{const m=/^(.*)~([a-z0-9]{14})$/.exec(String(ref||''));return m?{name:m[1],pid:m[2]}:{name:String(ref||''),pid:''}};
