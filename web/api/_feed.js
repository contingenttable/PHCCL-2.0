/* Reads the live feed from the database: used by api/live.js on this site and by feed-worker.js on Cloudflare. source() gives {base,key}, the public key only. */
import {cleanMode} from '../live-pace.js';
export const CONTROL='00000000-0000-0000-0000-000000000002';               // the schedule row's id: phccl_broadcasts keeps the Admin's switch under it
const RECENT_MS=15*60000,MAX_LIVE=4,MODE_MS=8000;
const base='phccl_public_scores?published=eq.true';

export function makeRead(source){
async function db(path){
 const {base:b,key}=source(),r=await fetch(`${b}/rest/v1/${path}`,{headers:{apikey:key,authorization:'Bearer '+key},signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('HTTP '+r.status);return r.json();
}
let mode={at:0,v:'auto'},full=new Map();
async function readMode(){
 if(Date.now()-mode.at<MODE_MS)return mode.v;
 try{mode={at:Date.now(),v:cleanMode((await db(`phccl_broadcasts?select=overlay&match_id=eq.${CONTROL}`))[0]?.overlay?.liveMode)}}
 catch{mode={at:Date.now(),v:mode.v}}                                      // a failed read keeps the last known setting
 return mode.v;
}
async function read(){
 const [m,rows]=await Promise.all([readMode(),db(`${base}&select=id,updated_at&order=updated_at.desc,id.asc&limit=40`)]);
 const now=Date.now(),recent=rows.filter(r=>r.id!==CONTROL&&now-Date.parse(r.updated_at)<RECENT_MS).slice(0,MAX_LIVE);
 const need=recent.filter(r=>full.get(r.id)?.updated_at!==r.updated_at).map(r=>r.id).sort();
 const next=new Map(recent.map(r=>[r.id,full.get(r.id)]));
 if(need.length)for(const r of await db(`${base}&select=id,score_snapshot,updated_at&id=in.(${need.join(',')})`))next.set(r.id,r);
 const live=recent.map(r=>next.get(r.id)).filter(Boolean),at=new Map(live.map(r=>[r.id,r.updated_at]));
 full=new Map(live.map(r=>[r.id,r]));
 return JSON.stringify({mode:m,rows:rows.map(r=>({id:r.id,updated_at:at.get(r.id)||r.updated_at})),live});
}
return read;
}
