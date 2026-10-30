import {blank} from './engine.js';
export const KEY='phccl2-data';
export const S={db:blank(),selected:'',ui:{matchTab:'summary',teamTab:'overview',playerTab:'overview',statsTab:'leaders',statsT:'',matchFilter:'all',playerQ:''},
 pub:{rows:null,err:'',at:0,src:'cloud',tab:'bat',schedule:null}, // viewer arena data (published snapshots + schedule)
 sync:{state:'off',at:0,err:''}};                   // scorer broadcast: off | live | syncing | error
export function load(){try{S.db=JSON.parse(localStorage.getItem(KEY)||'null')||blank()}catch{S.db=blank()}
 S.db.audit??=[];S.db.fixtures??=[];S.db.tournaments??=[];S.selected=S.db.matches.at(-1)?.id||''}
export const hooks={persist:[]}; // listeners run after every successful save (used for live broadcasting)
export function persist(){try{localStorage.setItem(KEY,JSON.stringify(S.db));hooks.persist.forEach(f=>{try{f()}catch{}});return true}catch{return false}}
export const name=id=>S.db.players.find(x=>x.id===id)?.name||S.db.teams.find(x=>x.id===id)?.name||'—';
export const teamById=id=>S.db.teams.find(t=>t.id===id);
export const matchById=id=>S.db.matches.find(m=>m.id===id);
export const current=()=>{const m=matchById(S.selected);return m?{m,inn:m.innings.at(-1),idx:m.innings.length-1}:null};
