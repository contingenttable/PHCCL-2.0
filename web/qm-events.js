/* qm-events.js — lossless failover: turn a match's ball-by-ball event list into idempotent operations for the server's
   append-only log (phccl_push_events, keyed by seq), and rebuild a match's innings from those operations on another device.
   Pure: no network. An "op" is {seq, kind, uid, ev?}: kind 'add' carries the whole event, 'del' removes a uid, 'set' replaces it.
   An 'add' in the middle of an innings (a missed ball put in later) names the event it comes after. */

import {stable} from './league-merge.js';
import {emptyInnings,project} from './engine.js';

export const BATCH=200;

const flat=m=>(m.innings||[]).flatMap((inn,i)=>(inn.events||[]).map(ev=>({inn:i,ev})));
const keyOf=x=>x.ev.id||x.ev.uid||'';
/* A short fingerprint of an event, so the device stores a few bytes per ball instead of a second copy of the match. */
export const fp=ev=>{const t=JSON.stringify(ev);let h=5381;for(let i=0;i<t.length;i++)h=((h<<5)+h+t.charCodeAt(i))|0;return (h>>>0).toString(36)+t.length.toString(36)};

/* Compare what the server last acknowledged (a map uid → event JSON) with the current match.
   Returns ops that, applied in order, make the server log equal to the match. `seq` continues from `lastSeq`. */
export function diffOps(m,acked={},lastSeq=0){
 const ops=[];let seq=lastSeq;const now=new Set(),all=flat(m),end={},prev={};
 all.forEach((x,i)=>{if(keyOf(x) in acked)end[x.inn]=i});
 for(const [i,x] of all.entries()){
  const k=keyOf(x);if(!k)continue;now.add(k);
  if(!(k in acked))ops.push({seq:++seq,kind:'add',uid:k,inn:x.inn,ev:x.ev,...(i<end[x.inn]?{after:prev[x.inn]||''}:{})});     // `after`: put in between, not at the end
  else if(acked[k]!==fp(x.ev))ops.push({seq:++seq,kind:'set',uid:k,inn:x.inn,ev:x.ev});
  prev[x.inn]=k;
 }
 for(const k of Object.keys(acked))if(!now.has(k))ops.push({seq:++seq,kind:'del',uid:k});
 return ops;
}

/* the acked map (uid → fingerprint) after the given ops were accepted */
export function ackOps(acked,ops){
 const out={...acked};
 for(const o of ops){if(o.kind==='del')delete out[o.uid];else out[o.uid]=fp(o.ev)}
 return out;
}

export const batches=(ops,n=BATCH)=>{const out=[];for(let i=0;i<ops.length;i+=n)out.push(ops.slice(i,i+n));return out};

/* Replay ops (any order, duplicates allowed) into per-innings event arrays. Idempotent by seq. */
export function applyOps(ops,base={}){
 const seen=new Set(),sorted=[...ops].sort((a,b)=>a.seq-b.seq),byUid=new Map(),order=[];
 let max=0;
 for(const o of sorted){
  if(seen.has(o.seq))continue;seen.add(o.seq);max=Math.max(max,o.seq);
  if(o.kind==='del'){if(byUid.delete(o.uid))order.splice(order.indexOf(o.uid),1);continue}
  if(!byUid.has(o.uid)){
   const inn=o.inn||0,p=o.after===undefined?-1:o.after===''?order.findIndex(u=>byUid.get(u).inn===inn):order.indexOf(o.after)+1;
   if(p>=0&&(o.after===''||p>0))order.splice(p,0,o.uid);else order.push(o.uid);
  }
  byUid.set(o.uid,{inn:o.inn||0,ev:o.ev});
 }
 const innings=[];
 for(const uid of order){const r=byUid.get(uid);(innings[r.inn]??=[]).push(r.ev)}
 for(let i=0;i<innings.length;i++)innings[i]??=[];
 return {innings,lastSeq:max,...base};
}

/* Put rebuilt events into a match shell without losing local fields (names, setup, toss). */
export function restoreInto(m,rebuilt){
 (rebuilt.innings||[]).forEach((evs,i)=>{if(m.innings[i])m.innings[i].events=evs});
 return m;
}

/* wire format of phccl_push_events / phccl_pull_events */
export const toWire=ops=>ops.map(o=>({seq:o.seq,op:o}));
export const fromWire=rows=>(rows||[]).map(r=>({...r.op,seq:r.seq}));

/* ---- two devices, one match ------------------------------------------------------------------------------------
   The server keeps the first operation it receives for each number and silently ignores a second one with the same number. A device that
   took over, or came back from a dead zone, could therefore believe its balls were stored when they were not. After such an answer the
   device downloads the log and compares three things: what the server has, what is here, and what both agreed on last time (m.qmAck).
     same      nothing to do                         ahead     only this device changed: send the rest
     behind    only the other device changed: take it diverged  both changed: a person must choose */
export function reconcile(m,rows){
 const rebuilt=applyOps(fromWire(rows)),srv=new Map(),loc=new Map(),ack=m.qmAck||{};
 rebuilt.innings.forEach((evs,i)=>evs.forEach(ev=>{const k=ev.id||ev.uid;if(k)srv.set(k,{inn:i,ev})}));
 for(const x of flat(m)){const k=keyOf(x);if(k)loc.set(k,x)}
 let mine=0,theirs=0,onlyHere=0,onlyThere=0;const nextAck={};
 for(const [k,s] of srv){
  const l=loc.get(k);
  if(!l){if(k in ack)mine++;else{theirs++;onlyThere++}nextAck[k]='srv';continue}
  if(stable(l.ev)===stable(s.ev)){nextAck[k]=fp(l.ev);continue}
  nextAck[k]='srv';if(ack[k]===fp(l.ev))theirs++;else mine++;
 }
 for(const k of loc.keys())if(!srv.has(k)){if(k in ack)theirs++;else{mine++;onlyHere++}}
 const state=!mine&&!theirs?'same':!theirs?'ahead':!mine?'behind':'diverged';
 return{state,ack:nextAck,seq:rebuilt.lastSeq,rebuilt,onlyHere,onlyThere};
}
/* Take the server's balls. If the other device had already started the second innings, that innings is created here too. */
export function takeServer(m,r){
 const evs=r.rebuilt.innings;
 if(m.innings[0])m.innings[0].events=evs[0]||[];
 if(evs.length>1&&m.innings.length===1){const a=m.innings[0],nx=emptyInnings(a.bowling,a.batting);a.status='completed';nx.target=project(a,m.rules).runs+1;m.innings.push(nx)}
 m.innings.forEach((inn,i)=>{if(i)inn.events=evs[i]||[]});
 const c=m.innings[1];if(c?.target&&!c.revised)c.target=project(m.innings[0],m.rules).runs+1;      // a ball of the first innings may have been corrected there
 m.qmAck=Object.fromEntries(flat(m).map(x=>[keyOf(x),fp(x.ev)]));m.qmSeq=r.seq;
 return m;
}
