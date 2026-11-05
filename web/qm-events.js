/* qm-events.js — lossless failover: turn a match's ball-by-ball event list into idempotent operations for the server's
   append-only log (phccl_push_events, keyed by seq), and rebuild a match's innings from those operations on another device.
   Pure: no network. An "op" is {seq, kind, uid, ev?}: kind 'add' carries the whole event, 'del' removes a uid, 'set' replaces it. */

export const BATCH=200;

const flat=m=>(m.innings||[]).flatMap((inn,i)=>(inn.events||[]).map(ev=>({inn:i,ev})));
const keyOf=x=>x.ev.id||x.ev.uid||'';
/* A short fingerprint of an event, so the device stores a few bytes per ball instead of a second copy of the match. */
export const fp=ev=>{const t=JSON.stringify(ev);let h=5381;for(let i=0;i<t.length;i++)h=((h<<5)+h+t.charCodeAt(i))|0;return (h>>>0).toString(36)+t.length.toString(36)};

/* Compare what the server last acknowledged (a map uid → event JSON) with the current match.
   Returns ops that, applied in order, make the server log equal to the match. `seq` continues from `lastSeq`. */
export function diffOps(m,acked={},lastSeq=0){
 const ops=[];let seq=lastSeq;const now=new Set();
 for(const x of flat(m)){
  const k=keyOf(x);if(!k)continue;now.add(k);
  if(!(k in acked))ops.push({seq:++seq,kind:'add',uid:k,inn:x.inn,ev:x.ev});
  else if(acked[k]!==fp(x.ev))ops.push({seq:++seq,kind:'set',uid:k,inn:x.inn,ev:x.ev});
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
  if(o.kind==='del'){byUid.delete(o.uid);continue}
  if(!byUid.has(o.uid))order.push(o.uid);
  byUid.set(o.uid,{inn:o.inn||0,ev:o.ev});
 }
 const innings=[];
 for(const uid of order){const r=byUid.get(uid);if(!r)continue;(innings[r.inn]??=[]).push(r.ev)}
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
