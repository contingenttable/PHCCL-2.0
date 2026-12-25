/* GET /m/<matchId or fixtureId>  (rewritten to /api/share?id=<...>)
   The link people paste into WhatsApp / Telegram / X. Crawlers cannot read the app's #/ routes, so this returns a tiny HTML page with
   Open Graph tags (title, score summary, the /api/og image) and sends real visitors straight on to the live match page.
   GET /b/<same id>  (rewritten with &to=board): the same preview, but it opens the LED scoreboard of the match. */
import {findShared} from './_schedule.js';
import {validId,cardModel,describe,escHtml as e} from './_card.js';
export const config={runtime:'edge'};

export default async function handler(req){
  const u=new URL(req.url),id=u.searchParams.get('id')||'',origin=u.origin,board=u.searchParams.get('to')==='board',path=board?'/b/':'/m/';
  const home=origin+'/';
  let m=null,v='',kind='fixture',to=id;
  if(validId(id)){
    try{
      const hit=await findShared(id);if(hit){const row=hit.row;kind=hit.kind;to=row.id;m=cardModel(row);v=String(row.updated_at||'').replace(/\D/g,'').slice(0,14)}
    }catch{}
  }
  const target=validId(id)?`${home}#/v/${board?'led':kind}/${encodeURIComponent(to)}`:home;
  const d=m?describe(m):{title:'PHCCL Live · Patna High Court Cricket League',description:'Live ball-by-ball cricket scores, player profiles, team stats and tournament tables.'};
  const sk=/^[0-9r.-]{1,60}$/.test(u.searchParams.get('s')||'')?'?s='+u.searchParams.get('s'):'';   // the score this link was shared at: a chat app asks again for a link it has not seen
  const img=`${origin}/api/og?id=${encodeURIComponent(validId(id)?id:'')}${v?'&v='+v:''}`;   // &v= changes whenever the score changes, so apps refetch the image
  const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${e(d.title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${e(d.description)}">
<link rel="canonical" href="${e(origin+path+id)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="PHCCL Live"><meta property="og:title" content="${e(d.title)}"><meta property="og:description" content="${e(d.description)}">
<meta property="og:url" content="${e(origin+path+id+sk)}"><meta property="og:image" content="${e(img)}"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${e(d.description)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${e(d.title)}"><meta name="twitter:description" content="${e(d.description)}"><meta name="twitter:image" content="${e(img)}">
<meta http-equiv="refresh" content="0;url=${e(target)}"><script>location.replace(${JSON.stringify(target)})</script></head>
<body style="font:16px system-ui;padding:24px"><p><a href="${e(target)}">${e(d.title)}</a></p></body></html>`;
  return new Response(html,{status:m||!validId(id)?200:404,headers:{'content-type':'text/html; charset=utf-8','cache-control':'public, max-age=0, s-maxage=20, stale-while-revalidate=60','x-robots-tag':'noindex'}});
}
