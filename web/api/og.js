/* GET /api/og?id=<matchId>  ->  1200x630 PNG of the LED scoreboard for link previews (WhatsApp, Telegram, X, Facebook, iMessage...). */
import {ImageResponse} from '@vercel/og';
import {findShared} from './_schedule.js';
import {validId} from './_card.js';
import {ledModel,ledOfRow,ledTree} from './_led.js';
import {MANROPE} from './_font.js';
export const config={runtime:'edge'};

/* The board's own font travels with this file. Names in Devanagari need a second one; best-effort, skipped when it cannot be fetched. */
const manrope={name:'Manrope',data:Uint8Array.from(atob(MANROPE),c=>c.charCodeAt(0)).buffer,weight:800,style:'normal'};
async function devanagari(text){
  if(!/[\u0900-\u097F]/.test(text))return [];
  try{
    const css=await (await fetch(`https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@800&text=${encodeURIComponent(text)}`,{signal:AbortSignal.timeout(2500)})).text();
    const u=/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/.exec(css)?.[1];if(!u)return [];
    return [{name:'Noto Sans Devanagari',data:await (await fetch(u,{signal:AbortSignal.timeout(2500)})).arrayBuffer(),weight:800,style:'normal'}];
  }catch{return []}
}
export default async function handler(req){
  const id=new URL(req.url).searchParams.get('id')||'';
  let model;
  if(validId(id)){try{const hit=await findShared(id,6000);if(hit)model=ledOfRow(hit.row)}catch{}}
  const fallback=!model;
  if(fallback)model={...ledModel({teamA:'PHCCL Live',teamB:'Patna High Court Cricket League'}),top:'Patna High Court Cricket League',status:'Live scores, stats and tables'};
  const fonts=[manrope,...await devanagari(JSON.stringify([model.top,model.status,model.sides.map(t=>t.name),model.rows]))];
  const live=model.state!=='done';   // LIVE and UPCOMING can change any minute (toss, first ball) - only a finished card is cached long
  return new ImageResponse(ledTree(model),{width:1200,height:630,fonts,headers:{
    // live scores: short cache so a re-share shows the new score; finished/upcoming cards change rarely
    'cache-control':fallback?'public, max-age=60':live?'public, max-age=0, s-maxage=20, stale-while-revalidate=60':'public, max-age=300, s-maxage=600, stale-while-revalidate=3600'}});
}
