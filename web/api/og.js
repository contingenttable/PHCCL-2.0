/* GET /api/og?id=<matchId>  ->  1200x630 PNG scorecard for link previews (WhatsApp, Telegram, X, Facebook, iMessage...). */
import {ImageResponse} from '@vercel/og';
import {upstream} from './_upstream.js';
import {validId,cardModel,cardTree} from './_card.js';
export const config={runtime:'edge'};

async function loadRow(id){
  const {base,key}=upstream();
  const r=await fetch(`${base}/rest/v1/phccl_public_scores?select=id,score_snapshot,updated_at&published=eq.true&id=eq.${encodeURIComponent(id)}&limit=1`,{headers:{apikey:key,authorization:'Bearer '+key},signal:AbortSignal.timeout(6000)});
  if(!r.ok)return null;const a=await r.json();return a?.[0]||null;
}
/* Team names in Devanagari need a font the default build lacks; best-effort fetch, silently skipped if unreachable. */
async function devanagari(text){
  if(!/[\u0900-\u097F]/.test(text))return null;
  try{
    const css=await (await fetch(`https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@700&text=${encodeURIComponent(text)}`,{signal:AbortSignal.timeout(2500)})).text();
    const u=/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/.exec(css)?.[1];if(!u)return null;
    return {name:'Noto Sans Devanagari',data:await (await fetch(u,{signal:AbortSignal.timeout(2500)})).arrayBuffer(),weight:700,style:'normal'};
  }catch{return null}
}
export default async function handler(req){
  const id=new URL(req.url).searchParams.get('id')||'';
  let model;
  if(validId(id)){try{const row=await loadRow(id);if(row)model=cardModel(row)}catch{}}
  const fallback=!model;
  if(fallback)model={state:'LIVE',sides:[{name:'PHCCL Live',logo:'',win:false,score:'—',overs:''},{name:'Premier Hindi Cricket Club League',logo:'',win:false,score:'—',overs:''}],line:'Live ball-by-ball scores, stats and tables',meta:'',title:'PHCCL Live'};
  const fonts=[];const dv=await devanagari(model.sides.map(s=>s.name).join(' '));if(dv)fonts.push(dv);
  const live=model.state!=='RESULT';   // LIVE and UPCOMING can change any minute (toss, first ball) - only a finished card is cached long
  return new ImageResponse(cardTree(model),{width:1200,height:630,fonts,headers:{
    // live scores: short cache so a re-share shows the new score; finished/upcoming cards change rarely
    'cache-control':fallback?'public, max-age=60':live?'public, max-age=0, s-maxage=20, stale-while-revalidate=60':'public, max-age=300, s-maxage=600, stale-while-revalidate=3600'}});
}
