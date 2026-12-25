#!/usr/bin/env node
/* PHCCL end-to-end + visual regression runner.
   Serves dist/ (run `npm run build` first, or use `npm run e2e`), opens the REAL app in a headless browser in local mode
   (no Supabase), seeds the demo league and visits every studio screen on a phone (dark) and a desktop (light).
   Per screen it fails on: uncaught errors, console errors, horizontal overflow, icon-only buttons with no accessible name,
   images with no alt, icons or header buttons out of line, a last row hidden behind the bottom menu, and any visual change against visual/baseline/*.png.
     node scripts/e2e.mjs            compare with the baseline
     node scripts/e2e.mjs --update   accept the current look as the new baseline
     node scripts/e2e.mjs --only=team   run screens whose name contains "team"
   Browser: set CHROME_PATH, or run `npx playwright-core install chromium` once. */
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile,rm} from 'node:fs/promises';
import {existsSync,readdirSync} from 'node:fs';
import {extname,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {PNG} from 'pngjs';
import pixelmatch from 'pixelmatch';
import {demoDb} from '../demo.js';
import {startSim,session} from './sim-cloud.mjs';
import {buildSnapshot,normalizeRow} from '../snapshot.js';
import {project} from '../engine.js';
import {buildArchive} from '../season-archive.js';
import {draftReport} from '../match-report.js';

const ROOT=join(dirname(fileURLToPath(import.meta.url)),'..'),DIST=join(ROOT,'dist'),BASE=join(ROOT,'visual','baseline'),CUR=join(ROOT,'visual','current'),DIFF=join(ROOT,'visual','diff');
const args=process.argv.slice(2),UPDATE=args.includes('--update'),ONLY=(args.find(a=>a.startsWith('--only='))||'').slice(7);
const TOLERANCE=Number(process.env.E2E_TOLERANCE??0.0002);   // share of pixels allowed to differ (0.02%): same browser+OS renders identically, so keep this tight
const MAX_H=2200;               // cap very tall pages so baselines stay small
const NOW=new Date('2026-11-19T10:00:00+05:30');
/* the demo league stamps its balls with the current time: hold this script's clock still too, or the baselines would age by the minute */
const RealDate=Date;globalThis.Date=class extends RealDate{constructor(...a){a.length?super(...a):super(NOW)}static now(){return NOW.getTime()}};
process.env.TZ='Asia/Kolkata';
const VIEWPORTS=[{id:'phone-dark',w:390,h:844,theme:'dark',phone:true},{id:'desk-light',w:1100,h:800,theme:'light'},{id:'small-light',w:360,h:740,theme:'light',phone:true}];
/* small-light covers the pages a phone at the ground uses most, on the narrowest common screen */
const SMALL=/^(home|score|matches|match-live|teams|tournaments|cloud-)/;

/* ── deterministic demo data: the stock demo league plus three upcoming fixtures around the frozen "now" ── */
function seed(){
 const db=demoDb(11),T=db.tournaments[0],[a,b,c]=db.teams;
 const p=n=>String(n).padStart(2,'0'),at=(d,h,m)=>{const x=new Date(NOW.getTime()+d*864e5);return `${x.getFullYear()}-${p(x.getMonth()+1)}-${p(x.getDate())} ${p(h)}:${p(m)}`};
 db.fixtures=db.fixtures||[];
 [[a,b,0,16,30,'scheduled','Gandhi Maidan','Round 2'],[c,a,3,9,0,'scheduled','Moin-ul-Haq Stadium',''],[a,c,6,16,30,'postponed','Kankarbagh Ground','']]
  .forEach(([h,x,d,hh,mm,st,v,l],i)=>db.fixtures.push({id:'e2e-fx-'+i,tournamentId:T.id,home:h.id,away:x.id,status:st,startsAt:at(d,hh,mm),venue:v,label:l,matchId:null,history:[]}));
 return db;
}
const done=db=>db.matches.find(m=>m.status==='completed'),live=db=>db.matches.find(m=>m.status!=='completed');
const screens=db=>[
 ['home','#/home'],['score','#/score'],['teams','#/teams'],['team',`#/team/${db.teams[0].id}`],['matches','#/matches'],
 ['match-result',`#/match/${done(db).id}`],...(live(db)?[['match-live',`#/match/${live(db).id}`]]:[]),
 ['match-scorecard',`#/match/${done(db).id}`,'Scorecard'],['match-commentary',`#/match/${(live(db)||done(db)).id}`,'Commentary'],['match-analysis',`#/match/${(live(db)||done(db)).id}`,'Analysis'],['viewer-match',`#/v/match/${done(db).id}`],['viewer-match-scorecard',`#/v/match/${done(db).id}`,'Scorecard'],['player',`#/player/${db.players[0].id}`],
 ['tournaments','#/tournaments'],['stats','#/stats'],['lineup','#/lineup'],['me','#/me'],
 /* public viewer: without a cloud these show their offline / empty states, which must still render cleanly */
 ['viewer-live','#/v/live'],['viewer-upcoming','#/v/upcoming'],['viewer-stats','#/v/stats']];

/* ── the same app with a (simulated) cloud: what spectators and the broadcast team really see ── */
const enc=encodeURIComponent,iso=d=>new Date(NOW.getTime()+d*864e5).toISOString();
async function cloudData(sim,db){
 const {buildScheduleSnapshot,SCHEDULE_ID}=await import('../cloud.js');
 db.matches.forEach((m,i)=>{m.id=`aaaaaaaa-0000-4000-8000-${String(i).padStart(12,'0')}`;m.startedAt&&=iso(i-db.matches.length+.9)});
 for(const m of db.matches)sim.db.scores.set(m.id,{id:m.id,published:true,updated_at:m.status==='live'?iso(0):iso(-1),score_snapshot:JSON.parse(JSON.stringify(buildSnapshot(m,db,project)))});
 const rows=[...sim.db.scores.values()].map(normalizeRow),d=done(db);
 sim.db.scores.set(SCHEDULE_ID,{id:SCHEDULE_ID,published:true,updated_at:iso(-1),score_snapshot:buildScheduleSnapshot(db)});
 sim.db.archives=[{id:'bbbbbbbb-0000-4000-8000-000000000001',name:'Season 2026',created_at:iso(-1),payload:buildArchive(rows,null)}];
 sim.db.reports.set(d.id,{match_id:d.id,...draftReport(normalizeRow(sim.db.scores.get(d.id)).snap),status:'approved',approved_at:iso(-1),updated_at:iso(-1)});
}
const cloudScreens=db=>{const T=db.tournaments[0].name,P=db.players[0].name,Q=db.players[8].name;return[
 ['cloud-live','#/v/live'],['cloud-match',`#/v/match/${live(db).id}`],['cloud-result',`#/v/match/${done(db).id}`,'.report summary'],['cloud-teams','#/v/teams'],['cloud-team',`#/v/team/${enc(db.teams[0].name)}`],['cloud-player',`#/v/player/${enc(P)}`],
 ['cloud-compare',`#/v/compare/${enc(P+'|'+Q)}`],['cloud-tournaments','#/v/tournaments'],['cloud-tournament',`#/v/tournament/${enc(T)}`],['cloud-chances',`#/v/tournament/${enc(T)}`,'[data-act=vchances]'],['cloud-season','#/v/season/bbbbbbbb-0000-4000-8000-000000000001'],
 ['cloud-stats','#/v/stats'],['cloud-board',`#/v/led/${live(db).id}`],['cloud-led',`#/v/broadcast/${live(db).id}`],['cloud-studio',`#/broadcast/${live(db).id}`],['cloud-me','#/me'],['cloud-settings','#/settings']]};

/* ── tiny static server for dist/ ── */
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.txt':'text/plain'};
const server=createServer(async(req,res)=>{try{let u=decodeURIComponent(req.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const f=await readFile(join(DIST,u));res.writeHead(200,{'content-type':MIME[extname(u)]||'application/octet-stream'});res.end(f)}catch{res.writeHead(404);res.end()}});

/* ── per-page health checks, run inside the page ── */
const audit=()=>{
 const name=el=>(el.getAttribute('aria-label')||el.getAttribute('aria-labelledby')||el.getAttribute('title')||el.textContent||'').trim();
 const vis=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden'};
 const unnamed=[...document.querySelectorAll('button,a[href],[role=button]')].filter(el=>vis(el)&&!name(el)&&!el.querySelector('img[alt]:not([alt=""])')).map(el=>el.outerHTML.slice(0,90));
 const noAlt=[...document.querySelectorAll('img:not([alt])')].map(i=>i.src.slice(0,60));
 /* The app sets overflow-x:clip on html/body, so scrollWidth can never exceed the viewport. Instead measure every element:
    one that sticks out past the right edge is a bug unless an ancestor scroller (a carousel, a table wrapper) contains it. */
 const iw=window.innerWidth,contained=el=>{for(let p=el.parentElement;p&&p!==document.body&&p!==document.documentElement;p=p.parentElement){const o=getComputedStyle(p).overflowX;if(o!=='visible'&&p.getBoundingClientRect().right<=iw+1)return true}return false};
 const wide=[...document.body.querySelectorAll('*')].filter(el=>{if(!vis(el)||el.closest('svg')||getComputedStyle(el).position==='fixed')return false;const r=el.getBoundingClientRect();return r.right>iw+1&&!contained(el)});
 const over=wide.length?Math.round(Math.max(...wide.map(e=>e.getBoundingClientRect().right))-iw):0;
 /* alignment: an icon-only button holds its icon in the middle, and buttons side by side in the header share one centre line and stay on screen */
 const mid=el=>{const r=el.getBoundingClientRect();return[(r.left+r.right)/2,(r.top+r.bottom)/2]},tag=el=>(el.dataset.act||el.getAttribute('aria-label')||el.className).slice(0,40),askew=[];
 for(const b of document.querySelectorAll('.icon-btn,.btn')){const i=b.children;if(!vis(b)||b.textContent.trim()||i.length!==1||i[0].tagName!=='svg')continue;const[x,y]=mid(b),[p,q]=mid(i[0]);if(Math.abs(x-p)>1||Math.abs(y-q)>1)askew.push(`${tag(b)} icon off by ${Math.round(p-x)},${Math.round(q-y)}px`)}
 for(const row of document.querySelectorAll('.top-r,.vtop-r')){const k=[...row.children].filter(vis);for(const b of k)if(Math.abs(mid(b)[1]-mid(k[0])[1])>1||b.getBoundingClientRect().right>iw)askew.push(`${tag(b)} is out of line in the header`)}
 return {askew,overflow:over,overflowEl:wide[0]?wide[0].tagName.toLowerCase()+'.'+String(wide[0].className).split(' ')[0]:'',unnamed,noAlt};
};
const png=async f=>PNG.sync.read(await readFile(f));

if(!existsSync(join(DIST,'index.html'))){console.error('dist/ not found — run `npm run build` first.');process.exit(2)}
await new Promise(r=>server.listen(0,r));const port=server.address().port;
const exe=process.env.CHROME_PATH||undefined;
const browser=await chromium.launch({executablePath:exe,args:process.env.NOSANDBOX?['--no-sandbox','--disable-gpu']:[]});
const db=seed(),list=screens(db).filter(([n])=>!ONLY||n.includes(ONLY));
await Promise.all([mkdir(BASE,{recursive:true}),rm(CUR,{recursive:true,force:true}).then(()=>mkdir(CUR,{recursive:true})),rm(DIFF,{recursive:true,force:true}).then(()=>mkdir(DIFF,{recursive:true}))]);
const failures=[];let checked=0;
const sim=await startSim(),cdb=seed();await cloudData(sim,cdb);const cList=cloudScreens(cdb).filter(([n])=>!ONLY||n.includes(ONLY));
/* every size runs at the same time, each in its own browser context; the pages themselves are checked one after another */
await Promise.all(VIEWPORTS.flatMap(vp=>[[vp,db,`http://localhost:${port}/`,list,false],[vp,cdb,sim.url,cList,true]]).map(async([vp,db,base,screens,cloud])=>{
 const list=vp.id==='small-light'?screens.filter(([n])=>SMALL.test(n)):screens;if(!list.length)return;
 const ctx=await browser.newContext({viewport:{width:vp.w,height:vp.h},locale:'en-IN',timezoneId:'Asia/Kolkata',reducedMotion:'reduce',serviceWorkers:'block',deviceScaleFactor:1,isMobile:!!vp.phone,hasTouch:!!vp.phone});
 if(!cloud)await ctx.route('**/public-config.js',r=>r.fulfill({status:200,contentType:'text/javascript',body:'/* e2e: local mode */'}));
 await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/,r=>r.abort());   // never touch the network
 await ctx.addInitScript(([data,theme,ses])=>{try{localStorage.setItem('phccl2-data',data);localStorage.setItem('phccl-theme',theme);localStorage.setItem('phccl-lang','en');sessionStorage.setItem('phccl-studio-open','1');if(ses)sessionStorage.setItem('phccl-scorer-session',ses)}catch{}},[JSON.stringify(db),vp.theme,cloud?session():'']);
 await ctx.clock.setFixedTime(NOW);
 const page=await ctx.newPage(),errs=[];
 page.on('pageerror',e=>errs.push('pageerror: '+e.message));
 page.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text().slice(0,160))});
 for(const [name,hash,clickText] of list){
  const id=`${name}.${vp.id}`;errs.length=0;
  if(cloud)await page.goto('about:blank');await page.goto(base+hash);await page.waitForTimeout(cloud?1500:900);if(clickText){await(/^[.[]/.test(clickText)?page.locator(clickText):page.getByText(clickText,{exact:true})).first().click();await page.waitForTimeout(400)}
  await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}.led-qrc svg{visibility:hidden}'});
  const a=await page.evaluate(audit),problems=[];let note='';
  if(errs.length)problems.push(...errs.slice(0,3));
  if(a.overflow>1)problems.push(`horizontal overflow by ${a.overflow}px (${a.overflowEl})`);
  if(a.askew.length)problems.push(`${a.askew.length} control(s) out of line, e.g. ${a.askew[0]}`);
  if(a.unnamed.length)problems.push(`${a.unnamed.length} control(s) with no accessible name, e.g. ${a.unnamed[0]}`);
  if(a.noAlt.length)problems.push(`${a.noAlt.length} image(s) without alt`);
  /* scrolled to the very end, the last row of the page must stand clear of the bottom menu */
  for(let i=0;i<2;i++){await page.evaluate(()=>scrollTo(0,1e6));await page.waitForTimeout(60)}
  const hid=await page.evaluate(()=>{
   const bar=[...document.querySelectorAll('.nav,.vnav')].find(n=>n.offsetHeight&&getComputedStyle(n).position==='fixed'&&n.offsetWidth>=innerWidth-1),top=bar?bar.getBoundingClientRect().top:innerHeight;
   const end=Math.max(0,...[...document.querySelectorAll('#view>*')].filter(e=>e.offsetHeight&&getComputedStyle(e).position!=='fixed').map(e=>e.getBoundingClientRect().bottom));scrollTo(0,0);return Math.round(end-top)});
  if(hid>0&&name!=='cloud-board')problems.push(`the last ${hid}px of the page stay behind the bottom menu`);
  await page.waitForTimeout(60);
  const h=Math.min(MAX_H,await page.evaluate(()=>document.documentElement.scrollHeight));
  const shot=join(CUR,id+'.png');await page.screenshot({path:shot,clip:{x:0,y:0,width:vp.w,height:h}});
  if(UPDATE)await writeFile(join(BASE,id+'.png'),await readFile(shot));
  else if(!existsSync(join(BASE,id+'.png')))problems.push('no baseline yet (run with --update)');
  else{
   const A=await png(join(BASE,id+'.png')),B=await png(shot);
   if(A.width!==B.width||A.height!==B.height)problems.push(`size changed ${A.width}x${A.height} → ${B.width}x${B.height}`);
   else{const D=new PNG({width:A.width,height:A.height}),n=pixelmatch(A.data,B.data,D.data,A.width,A.height,{threshold:.12}),r=n/(A.width*A.height);
    if(r>TOLERANCE){problems.push(`${(r*100).toFixed(3)}% of pixels changed`);await writeFile(join(DIFF,id+'.png'),PNG.sync.write(D))}
    else if(r>0)note=` (${(r*100).toFixed(3)}% noise)`}
  }
  checked++;console.log(`${problems.length?'✗':'✓'} ${id}${note}${problems.length?'\n    '+problems.join('\n    '):''}`);
  if(problems.length&&!UPDATE)failures.push(id);
 }
 await ctx.close();
}));
await browser.close();server.close();sim.close();
console.log(`\n${checked} screens checked${UPDATE?' — baseline updated':''}, ${failures.length} failing.`);
if(failures.length){console.log('See visual/diff/ for pixel differences; accept intended changes with `npm run e2e:update`.');process.exit(1)}
