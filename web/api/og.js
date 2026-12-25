/* GET /api/og?id=<matchId>  ->  1200x630 PNG scorecard for link previews (WhatsApp, Telegram, X, Facebook, iMessage...). */
import {ImageResponse} from '@vercel/og';
import {findShared} from './_schedule.js';
import {validId,cardModel,cardTree} from './_card.js';
export const config={runtime:'edge'};

/* Team names in Devanagari need a font the default build lacks. Giving any font replaces the built-in one, so the Latin letters are fetched with it;
   if either cannot be had, the built-in font is used alone. */
async function face(family,name,text){
  const css=await (await fetch(`https://fonts.googleapis.com/css2?family=${family}:wght@700&text=${encodeURIComponent(text)}`,{signal:AbortSignal.timeout(2500)})).text();
  const u=/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/.exec(css)?.[1];if(!u)throw Error('no font');
  return {name,data:await (await fetch(u,{signal:AbortSignal.timeout(2500)})).arrayBuffer(),weight:700,style:'normal'};
}
const LATIN=Array.from({length:95},(_,i)=>String.fromCharCode(32+i)).join('')+'·—';
async function devanagari(text){
  if(!/[\u0900-\u097F]/.test(text))return null;
  try{return await Promise.all([face('Noto+Sans','Noto Sans',LATIN),face('Noto+Sans+Devanagari','Noto Sans Devanagari',text)])}catch{return null}
}
export default async function handler(req){
  const id=new URL(req.url).searchParams.get('id')||'';
  let model;
  if(validId(id)){try{const hit=await findShared(id,6000);if(hit)model=cardModel(hit.row)}catch{}}
  const fallback=!model;
  if(fallback)model={state:'LIVE',sides:[{name:'PHCCL Live',logo:'',win:false,score:'—',overs:''},{name:'Patna High Court Cricket League',logo:'',win:false,score:'—',overs:''}],line:'Live ball-by-ball scores, stats and tables',meta:'',title:'PHCCL Live'};
  const fonts=await devanagari([...model.sides.map(s=>s.name),model.line,model.meta].join(' '));   // never pass an empty list: that leaves the image with no font at all, and an empty file
  const live=model.state!=='RESULT';   // LIVE and UPCOMING can change any minute (toss, first ball) - only a finished card is cached long
  return new ImageResponse(cardTree(model),{width:1200,height:630,...(fonts?{fonts}:{}),headers:{
    // live scores: short cache so a re-share shows the new score; finished/upcoming cards change rarely
    'cache-control':fallback?'public, max-age=60':live?'public, max-age=0, s-maxage=20, stale-while-revalidate=60':'public, max-age=300, s-maxage=600, stale-while-revalidate=3600'}});
}
