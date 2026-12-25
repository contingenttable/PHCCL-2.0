#!/usr/bin/env node
/* Scoring with bad signal and with two phones, in the real app and a real browser against scripts/sim-cloud.mjs.
     node scripts/live.mjs            (after npm run build; or npm run e2e:live)
     node scripts/live.mjs --only=two
   Browser: CHROME_PATH, as in scripts/e2e.mjs. */
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {demoDb} from '../demo.js';
import {applyOps} from '../qm-events.js';
import {startSim,session,USER} from './sim-cloud.mjs';
const ONLY=(process.argv.find(a=>a.startsWith('--only='))||'').slice(7);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:process.env.NOSANDBOX?['--no-sandbox','--disable-gpu']:[]});

const league=()=>{const db=demoDb(11);for(const m of db.matches)m.scorerEmail=USER.email;db.updatedAt=new Date().toISOString();return db};
const liveOf=db=>db.matches.find(m=>m.status==='live');
async function phone(sim,db,{sw=false}={}){
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:sw?'allow':'block'});
 await ctx.addInitScript(([d,s])=>{if(!localStorage.getItem('phccl2-data'))localStorage.setItem('phccl2-data',d);sessionStorage.setItem('phccl-studio-open','1');sessionStorage.setItem('phccl-scorer-session',s)},[JSON.stringify(db),session()]);
 const page=await ctx.newPage(),errs=[];page.on('pageerror',e=>errs.push(e.message));
 await page.goto(sim.url+'#/score');await page.waitForSelector('[data-act=run]');await page.waitForTimeout(700);
 const id=liveOf(db).id;
 return{ctx,page,errs,
  run:async(...v)=>{                                             // slower than the app's own double-tap guard
   for(const x of v){await page.locator(`[data-act=run][data-v="${x}"]`).tap();await page.waitForTimeout(650)}},
  balls:()=>page.evaluate(id=>JSON.parse(localStorage.getItem('phccl2-data')).matches.find(m=>m.id===id)?.innings.at(-1).events.map(e=>e.id),id),
  pill:t=>page.waitForFunction(t=>[...document.querySelectorAll('[data-ballsync]')].some(e=>e.textContent.includes(t)),t,{timeout:12000}).catch(async()=>{throw Error(`expected “${t}”, saw ${JSON.stringify(await page.evaluate(()=>[navigator.onLine,...[...document.querySelectorAll('[data-ballsync],#sheetRoot .sheet-wrap')].map(e=>e.textContent.slice(0,90))]))}`)}),
  net:on=>ctx.setOffline(!on)};
}
/* A browser tab that is signed in with "Keep me signed in" (login=null: not signed in). The session is planted once, so a reload shows what the app itself kept. */
async function tab(sim,login={}){
 const db=league(),ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'}),page=await ctx.newPage(),errs=[];page.on('pageerror',e=>errs.push(e.message));
 await page.goto(sim.url+'robots.txt');await page.evaluate(([d,s])=>{localStorage.setItem('phccl2-data',d);if(s)localStorage.setItem('phccl-scorer-session',s)},[JSON.stringify(db),login&&session(login)]);
 return{ctx,page,errs,db,studio:async(p,what=p)=>{try{await page.waitForFunction(p=>document.body.dataset.mode==='scorer'&&document.body.dataset.page===p,p,{timeout:5000})}
  catch{throw Error(`${what}: expected the ${p} page, saw ${await page.evaluate(()=>document.body.dataset.mode+'/'+document.body.dataset.page+' '+location.hash)}`)}}};
}
const onServer=(sim,id)=>{const m=new Map();for(const[,o]of[...(sim.db.log.get(id)||[])].sort((a,b)=>a[0]-b[0]))o.kind==='del'?m.delete(o.uid):m.set(o.uid,o);return[...m.values()].filter(o=>o.inn===1).map(o=>o.uid)};
const shot=(p,n)=>process.env.SHOTS?p.screenshot({path:process.env.SHOTS+'/'+n+'.png'}):null;
const until=async(f,what,ms=12000)=>{const t=Date.now();while(!await f()){if(Date.now()-t>ms)throw Error('Timed out: '+what);await new Promise(r=>setTimeout(r,100))}};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

const doneOf=db=>db.matches.find(m=>m.status==='completed');
const onPhone=(page,id)=>page.evaluate(id=>JSON.parse(localStorage.getItem('phccl2-data')).matches.some(m=>m.id===id),id);
const inCloud=(sim,id)=>!!sim.db.league?.payload.matches.some(m=>m.id===id);
async function deleteOn(page,sim,id){
 await page.goto(sim.url+'#/match/'+id);const b=page.locator(`[data-act=delmatch][data-id="${id}"]`).first();await b.waitFor({state:'attached'});
 if(!await b.isVisible())await page.locator('details summary').first().tap();await b.tap();await page.locator('#sheetRoot .btn.danger').tap()}

const TESTS={
 /* a spectator, not signed in: the Player card opens from the public player page, before and after a player's first match */
 async 'a spectator opens the Player card, and a new player has a Rookie card'(){
  const sim=await startSim(),db=league(),{buildScheduleSnapshot,SCHEDULE_ID}=await import('../cloud.js'),{buildSnapshot}=await import('../snapshot.js'),{project}=await import('../engine.js'),{playerProfile}=await import('../insights.js'),{rate}=await import('../ultimate-card.js');
  const p=db.players.find(x=>playerProfile(db,x.id).matches),ovr=rate(playerProfile(db,p.id)).ovr;
  db.players.push({...p,id:'new-1',cid:undefined,name:'Naya Khiladi',role:'Bowler',designation:'Vice-Captain',phone:'SECRET'});db.teams[0].roster.push('new-1');
  for(const m of db.matches)sim.db.scores.set(m.id,{id:m.id,published:true,updated_at:new Date().toISOString(),score_snapshot:buildSnapshot(m,db,project)});
  sim.db.scores.set(SCHEDULE_ID,{id:SCHEDULE_ID,published:true,updated_at:new Date().toISOString(),score_snapshot:buildScheduleSnapshot(db)});
  for(const [lang,width] of [['en',390],['hi',360]]){
   const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block',deviceScaleFactor:2}),page=await ctx.newPage(),errs=[];page.on('pageerror',e=>errs.push(e.message));
   await page.addInitScript(l=>localStorage.setItem('phccl-lang',l),lang);
   for(const [name,want,tier] of [[p.name,ovr,''],['Naya Khiladi',50,'ROOKIE']]){
    await page.goto(sim.url+'#/v/player/'+encodeURIComponent(name));await page.locator('[data-act=vplayercard]').waitFor();await page.waitForTimeout(400);await shot(page,`card-page-${lang}-${want}`);
    await page.locator('[data-act=vplayercard]').tap();await page.locator('.ucard').waitFor();await page.locator('.qr-box svg').waitFor();await page.waitForTimeout(500);await shot(page,`card-open-${lang}-${want}`);
    assert.equal(await page.locator('.uc-ovr b').textContent(),String(want));assert.equal((await page.locator('.uc-name').textContent()).trim(),name);if(tier)assert.equal(await page.locator('.uc-tier').textContent(),tier);
    assert.ok(await page.evaluate(()=>{const b=s=>document.querySelector(s).getBoundingClientRect();return b('.uc-stats').bottom<=b('.uc-foot').top}),'the figures stay clear of the bottom line');
    const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('[data-uc=save]').tap()]);assert.match(dl.suggestedFilename(),/-PHCCL-card\.png$/);if(process.env.SHOTS)await dl.saveAs(process.env.SHOTS+`/png-${lang}-${want}.png`);
    await page.goto(sim.url+'robots.txt')}
   assert.deepEqual(errs,[]);await ctx.close()}
  sim.close();
 },
 /* two boards that have nothing in common, and a second turn on each: one opening, in the colours of the two teams */
 async 'LED board: every screen plays the same opening every time, with the names and crests of the match'(){
  const sim=await startSim(),db=league(),{buildScheduleSnapshot,SCHEDULE_ID}=await import('../cloud.js'),[h,x]=db.teams;
  db.fixtures=[{id:'open-1',tournamentId:db.tournaments[0].id,home:h.id,away:x.id,status:'scheduled',startsAt:'2099-01-01 10:00',venue:'',label:'',matchId:null,history:[]}];
  sim.db.scores.set(SCHEDULE_ID,{id:SCHEDULE_ID,published:true,updated_at:new Date().toISOString(),score_snapshot:buildScheduleSnapshot(db)});
  const board=async viewport=>{const ctx=await browser.newContext({viewport,serviceWorkers:'block'}),page=await ctx.newPage(),errs=[];page.on('pageerror',e=>errs.push(e.message));
   await page.addInitScript(()=>{globalThis.PHCCL_LED_DEBUG=1});await page.goto(sim.url+'#/v/led/open-1');
   const turn=async n=>{await until(()=>page.evaluate(n=>{const s=phcclLed.state();return s.now==='face'&&s.log.length===n&&phcclLed.clock()>0},n),`turn ${n} of the opening at ${viewport.width}`,20000);
    return page.evaluate(()=>{const o=document.querySelector('.ls-gfx .x-face');return{text:o.textContent,html:o.innerHTML,heavy:document.querySelectorAll('.ls video,.ls canvas').length}})};
   const one=await turn(1);await page.evaluate(()=>{const n=Date.now;Date.now=()=>n()+80000;phcclLed.skip()});const two=await turn(2);assert.deepEqual(errs,[]);await ctx.close();return[one,two]};
  const [a,b]=await Promise.all([board({width:1280,height:720}),board({width:640,height:360})]),all=[...a,...b];
  for(const t of all){assert.equal(t.heavy,0);assert.ok(t.text.includes(h.name)&&t.text.includes(x.name)&&t.text.includes('VS'),t.text);assert.equal(t.html,all[0].html)}
 },
 async 'LED board: a viewer picks a design for this screen only, and it stays after a refresh'(){
  const sim=await startSim(),a=await tab(sim,null),b=await tab(sim,null),look=t=>t.page.evaluate(()=>document.querySelector('.led-root')?.dataset.design);
  for(const t of[a,b]){await t.page.goto(sim.url+'#/v/led/sim');await t.page.waitForSelector('.led-dsn',{state:'attached'});await t.page.evaluate(()=>document.querySelector('.lp-x')?.click())}
  await a.page.locator('.led-dsn').click();await a.page.locator('[data-look=pavilion]').click();await until(async()=>await look(a)==='pavilion','the design is put on');
  assert.equal(await a.page.locator('[data-look=pavilion]').getAttribute('aria-pressed'),'true');await a.page.keyboard.press('Escape');assert.equal(await a.page.locator('.ldp').count(),0);
  await a.page.reload();await until(async()=>await look(a)==='pavilion','the design is kept');assert.equal(await look(b),'midnight','another screen keeps its own');
  assert.equal(sim.db.scores.size,(await startSim()).db.scores.size,'nothing is written to a match');assert.deepEqual([...a.errs,...b.errs],[]);await a.ctx.close();await b.ctx.close();
 },
 async 'LED board: left open, it shows every new ball within seconds, and its animation'(){
  const sim=await startSim(),db=league(),m=liveOf(db),{buildSnapshot}=await import('../snapshot.js'),{project}=await import('../engine.js'),inn=m.innings.at(-1);
  const put=()=>sim.db.scores.set(m.id,{id:m.id,published:true,score_snapshot:JSON.parse(JSON.stringify(buildSnapshot(m,db,project))),updated_at:new Date().toISOString()});put();
  for(const [who,signedIn,limit] of[['a spectator',null,6000],['the ground, signed in',{},3500]]){const {ctx,page,errs}=await tab(sim,signedIn);await page.addInitScript(()=>{globalThis.PHCCL_LED_DEBUG=1});
  await page.goto(sim.url+'#/v/led/'+m.id);await page.waitForSelector('.led-root[data-state=live]');await page.waitForTimeout(1500);
  for(const bat of[1,6,2]){const p=project(inn,m.rules);inn.events.push({id:who+bat,type:'ball',strikerId:p.striker,nonStrikerId:p.nonStriker,bowlerId:p.bowler||Object.keys(p.bowlers)[0],bat});const want=project(inn,m.rules).runs,t=Date.now();put();
   await page.waitForFunction(n=>document.querySelector('.led-team.on .led-sc')?.innerHTML.replace(/<span class="led-d"><span[^>]*>.<\/span><span[^>]*>(.)<\/span><\/span>/g,'$1').startsWith(n+'<'),want,{timeout:limit});console.log(`   ${who}, ${bat}: on the board after ${((Date.now()-t)/1000).toFixed(1)} s`)}
  assert.ok((await page.evaluate(()=>phcclLed.state().log.map(x=>x.id))).includes('six'));assert.deepEqual(errs,[]);await ctx.close()}
  sim.close();
 },
 async 'viewers: a ball arrives, an Admin pauses and resumes'(){
  const sim=await startSim(),db=league(),m=liveOf(db),{buildSnapshot}=await import('../snapshot.js'),{project}=await import('../engine.js');
  const put=runs=>{const s=JSON.parse(JSON.stringify(buildSnapshot(m,db,project)));s.innings.at(-1).runs=runs;sim.db.scores.set(m.id,{id:m.id,published:true,score_snapshot:s,updated_at:new Date().toISOString()})};put(101);
  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'}),page=await ctx.newPage(),errs=[];page.on('pageerror',e=>errs.push(e.message));
  const sees=async(n,ms)=>{const t=Date.now();await page.waitForFunction(n=>[...document.querySelectorAll('#view .roll')].some(e=>(e.dataset.roll||'').startsWith(n+'/')||e.dataset.roll===String(n)),n,{timeout:ms}).catch(async()=>{throw Error(`expected ${n}, saw ${await page.evaluate(()=>location.hash+[...document.querySelectorAll('#view .roll')].map(e=>e.dataset.roll)+document.querySelector('#view').innerText.slice(0,300))}`)});return Date.now()-t};
  await page.goto(sim.url+'#/v/match/'+m.id);await sees(101,8000);
  put(102);const took=await sees(102,8000);console.log(`   new ball on screen after ${(took/1000).toFixed(1)} s`);
  const a=await tab(sim,{});await a.page.goto(sim.url+'#/home');await a.studio('home');await a.page.locator('[data-act=livectl]').first().tap().catch(()=>a.page.locator('[data-act=livectl]').first().click());
  await a.page.locator('[data-mode=off]').waitFor();await shot(a.page,'live-control');await a.page.locator('[data-mode=off]').click();await until(()=>sim.db.mode==='off','the pause reaches the server');
  await page.getByText('Live updates are paused').waitFor({timeout:15000});await shot(page,'viewer-paused');put(155);await page.waitForTimeout(7000);assert.ok(!(await page.evaluate(()=>[...document.querySelectorAll('#view .roll')].some(e=>e.dataset.roll.startsWith('155')))),'no new score while paused');
  await a.page.locator('[data-mode=auto]').click();await until(()=>sim.db.mode==='auto','resumed');
  await page.evaluate(()=>dispatchEvent(new CustomEvent('phccl:refresh')));await sees(155,8000);assert.equal(await page.getByText('Live updates are paused').count(),0);
  assert.deepEqual(errs,[]);assert.deepEqual(a.errs,[]);await ctx.close();await a.ctx.close();sim.close();
 },
 async 'offline scoring, reload without signal, then reconnect'(){
  const sim=await startSim(),db=league(),id=liveOf(db).id;sim.db.assign.set(id,{session:null,at:0});
  const a=await phone(sim,db,{sw:true}),start=(await a.balls()).length;
  await a.page.evaluate(()=>navigator.serviceWorker.ready);await a.page.reload();await a.pill('All balls sent');assert.equal(onServer(sim,id).length,start,'balls left from before are sent when the app opens');
  await a.run(1);await a.pill('Sending 1');await a.pill('All balls sent');assert.equal(onServer(sim,id).length,start+1);
  await a.net(false);await a.run(1,1);await a.pill('2 waiting for internet');
  assert.equal(onServer(sim,id).length,start+1,'nothing reaches the server without signal');
  await a.page.reload();await a.page.waitForSelector('[data-act=run]');await a.page.waitForTimeout(700);        // phone restarted in the dead zone
  assert.equal((await a.balls()).length,start+3,'balls survive a reload with no signal');
  await a.run(2);await a.net(true);await a.pill('All balls sent');
  assert.deepEqual(onServer(sim,id),await a.balls(),'the server has every ball once, in order');
  assert.deepEqual(a.errs,[]);await a.ctx.close();sim.close();
 },
 async 'two phones: the second cannot write while the first is scoring'(){
  const sim=await startSim({ttl:90}),db=league(),id=liveOf(db).id;sim.db.assign.set(id,{session:null,at:0});
  const a=await phone(sim,db),b=await phone(sim,db);
  await a.run(1);await until(async()=>same(onServer(sim,id),await a.balls()),'first phone sent');
  const before=onServer(sim,id);await b.run(4);await until(()=>sim.db.errors.some(e=>/Another device/.test(e)),'second phone refused');
  assert.deepEqual(onServer(sim,id),before);assert.equal((await b.balls()).length,before.length,'its own ball stays on the second phone');
  await a.ctx.close();await b.ctx.close();sim.close();
 },
 async 'two phones scored different balls: a person chooses, nothing is lost silently'(){
  for(const pick of['there','here']){
   const sim=await startSim({ttl:0}),db=league(),id=liveOf(db).id;sim.db.assign.set(id,{session:null,at:0});
   const a=await phone(sim,db),b=await phone(sim,db);
   await a.run(1);await until(async()=>same(onServer(sim,id),await a.balls()),'first phone sent');
   await a.net(false);await a.run(2,2);                                          // A in a dead zone
   await b.page.waitForTimeout(300);await b.run(4);                              // B carries on from the older score
   const mineA=await a.balls();
   await until(async()=>!!await b.page.$('[data-act=fixconflict]')||same(onServer(sim,id),await b.balls()),'second phone settled');
   if(await b.page.$('[data-act=fixconflict]')){await b.page.tap('[data-act=fixconflict]');await b.page.tap('[data-k=here]')}
   await until(async()=>same(onServer(sim,id),await b.balls()),'second phone sent');
   const srv=onServer(sim,id);await a.net(true);
   await a.page.waitForSelector('[data-act=fixconflict]',{timeout:15000});
   assert.deepEqual(onServer(sim,id),srv,'the server copy is untouched until someone chooses');
   await a.page.tap('[data-act=fixconflict]');await a.page.tap(`[data-k=${pick}]`);
   if(pick==='there')await until(async()=>same(await a.balls(),srv),'first phone took the other version');
   else{await until(async()=>same([...onServer(sim,id)].sort(),[...mineA].sort()),'server took the first phone');assert.deepEqual(await a.balls(),mineA)}
   assert.deepEqual([...a.errs,...b.errs],[]);await a.ctx.close();await b.ctx.close();sim.close();
  }
 },
 async 'delete: kept when the server refuses, waits when offline, gone only when confirmed'(){
  const sim=await startSim(),db=league(),id=db.matches.find(m=>m.status==='completed').id;
  sim.db.assign.set(id,{session:null,at:0});sim.db.scores.set(id,{id,published:true,score_snapshot:{status:'completed',innings:[]},updated_at:'2026-01-01'});
  const a=await phone(sim,db),has=()=>a.page.evaluate(id=>JSON.parse(localStorage.getItem('phccl2-data')).matches.some(m=>m.id===id),id);
  const del=async()=>{await a.page.goto(sim.url+'#/match/'+id);const b=a.page.locator(`[data-act=delmatch][data-id="${id}"]`).first();if(!await b.isVisible())await a.page.locator('details summary').first().tap();await b.tap();await a.page.locator('#sheetRoot .btn.danger').tap()};
  sim.db.failDelete=true;await del();await a.page.getByText('The server did not delete this match').waitFor();
  await a.page.locator('#sheetRoot .btn:not(.danger)').first().tap();assert.ok(await has());assert.ok(sim.db.scores.has(id));
  sim.db.failDelete=false;await a.net(false);await a.page.waitForTimeout(500);await del();await a.page.waitForTimeout(400);assert.ok(await has(),'kept, marked as waiting');assert.ok(sim.db.scores.has(id));
  await a.net(true);await until(()=>!sim.db.scores.has(id),'server deleted');await until(async()=>!await has(),'gone from the phone');
  await a.ctx.close();sim.close();
 },
 /* A deleted match must stay deleted, whichever copy of the league is saved next. */
 async 'deleted match stays deleted: a second tab that was open all along'(){
  const sim=await startSim(),db=league(),id=doneOf(db).id;sim.db.assign.set(id,{session:null,at:0});sim.db.assign.set(liveOf(db).id,{session:null,at:0});
  const a=await phone(sim,db),p2=await a.ctx.newPage();await p2.goto(sim.url+'#/score');await p2.waitForSelector('[data-act=run]');
  await until(()=>inCloud(sim,id),'league saved to the cloud');await p2.waitForTimeout(1500);
  await deleteOn(a.page,sim,id);await until(()=>!inCloud(sim,id),'removed from the cloud');
  await p2.locator('[data-act=run][data-v="1"]').tap();await p2.waitForTimeout(800);assert.ok(!await onPhone(p2,id),'the second tab did not write it back on the phone');
  await a.page.goto('about:blank');await p2.reload();await p2.waitForTimeout(2500);
  assert.ok(!await onPhone(p2,id),'still gone after a reload');assert.ok(!inCloud(sim,id),'still gone from the cloud');
  await a.ctx.close();sim.close();
 },
 async 'deleted match stays deleted: another phone scores a ball in it afterwards'(){
  const sim=await startSim({ttl:0}),db=league(),id=liveOf(db).id;sim.db.assign.set(id,{session:null,at:0});
  const a=await phone(sim,db),b=await phone(sim,db);await until(()=>inCloud(sim,id),'league saved to the cloud');
  await b.net(false);await deleteOn(a.page,sim,id);await until(()=>!inCloud(sim,id),'removed from the cloud');
  await b.run(1);await b.net(true);await until(async()=>!await onPhone(b.page,id),'gone from the other phone');
  await b.page.waitForTimeout(2500);assert.ok(!inCloud(sim,id),'still gone from the cloud');
  await a.ctx.close();await b.ctx.close();sim.close();
 },
 async 'delete without signal, app closed, another phone saves: still deleted when the app opens again'(){
  const sim=await startSim(),db=league(),id=doneOf(db).id;for(const m of db.matches)sim.db.assign.set(m.id,{session:null,at:0});
  sim.db.scores.set(id,{id,published:true,score_snapshot:{status:'completed',innings:[]},updated_at:'2026-01-01'});
  const a=await phone(sim,db,{sw:true});await a.page.evaluate(()=>navigator.serviceWorker.ready);await until(()=>inCloud(sim,id),'league saved to the cloud');
  await a.net(false);await deleteOn(a.page,sim,id);await a.page.waitForTimeout(400);assert.ok(await onPhone(a.page,id),'waiting for the server');
  await a.page.goto('about:blank');
  const at=sim.db.league.updated_at,b=await phone(sim,db);await b.run(1);await b.page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true});document.dispatchEvent(new Event('visibilitychange'))});
  await until(()=>sim.db.league.updated_at!==at,'the other phone saved');
  await a.net(true);await a.page.goto(sim.url+'#/matches');await until(()=>!sim.db.scores.has(id),'server deleted');
  await until(async()=>!await onPhone(a.page,id)&&!inCloud(sim,id),'gone from the phone and the cloud');
  await a.ctx.close();await b.ctx.close();sim.close();
 },
 async 'cancelling a match offers to remove its scorecard too'(){
  const sim=await startSim(),db=league(),id=doneOf(db).id;sim.db.assign.set(id,{session:null,at:0});const a=await phone(sim,db);
  const cancel=async()=>{await a.page.evaluate(id=>{const b=document.createElement('button');b.dataset.act='cancelassign';b.dataset.id=id;b.dataset.t='A v B';document.body.append(b);b.click();b.remove()},id);
   await a.page.locator('#sheetRoot [name=reason]').fill('Duplicate entry');await a.page.locator('#sheetRoot .btn.danger').tap();await a.page.getByText('Remove it from your matches too?').waitFor()};
  await cancel();await shot(a.page,'cancel');await a.page.getByText('Keep the scorecard').tap();await a.page.waitForTimeout(700);assert.ok(await onPhone(a.page,id),'kept');
  await a.page.goto(sim.url+'#/matches');await a.page.reload();await a.page.waitForTimeout(700);
  await cancel();await a.page.getByText('Delete the match',{exact:true}).tap();await until(async()=>!await onPhone(a.page,id)&&!inCloud(sim,id),'removed');
  assert.deepEqual(a.errs,[]);await a.ctx.close();sim.close();
 },
 async 'match report: draft, approve, public page'(){
  const sim=await startSim(),db=league(),m=db.matches.find(m=>m.status==='completed');const {buildSnapshot}=await import('../snapshot.js'),{project}=await import('../engine.js');
  sim.db.scores.set(m.id,{id:m.id,published:true,score_snapshot:JSON.parse(JSON.stringify(buildSnapshot(m,db,project))),updated_at:'2026-01-01T00:00:00Z'});
  const a=await phone(sim,db);await a.page.goto(sim.url+'#/match/'+m.id);
  const open=()=>a.page.evaluate(id=>{const b=document.createElement('button');b.dataset.act='matchreport';b.dataset.id=id;document.body.append(b);b.click();b.remove()},m.id);
  assert.ok(await a.page.locator('[data-act=matchreport]').count());
  await open();await a.page.fill('#repT','A fine win');await a.page.locator('.rep [type=submit]').tap();await a.page.locator('[data-ok]').waitFor();
  await a.page.goto(sim.url+'#/v/match/'+m.id);await a.page.waitForTimeout(1200);assert.equal(await a.page.getByText('A fine win').count(),0,'a draft is never public');
  await a.page.goto(sim.url+'#/match/'+m.id);await a.page.reload();await a.page.locator('[data-act=matchreport]').first().waitFor({state:'attached'});await open();await a.page.locator('[data-ok]').tap();await until(()=>[...sim.db.reports.values()][0].status==='approved','approved');
  const v=await phone(sim,db);await v.page.goto(sim.url+'#/v/match/'+m.id);await v.page.locator('.report').getByText('A fine win').waitFor();
  assert.deepEqual([...a.errs,...v.errs],[]);await a.ctx.close();await v.ctx.close();sim.close();
 },
 async 'find: Broadcast Studio and the score API are reachable by tapping, for the right roles'(){
  await Promise.all(['super_admin','admin','team_admin','scorer','player'].map(async role=>{
   const sim=await startSim({roles:[role]}),t=await tab(sim,{role,roles:[role]}),tap=async s=>{const l=t.page.locator(s).filter({visible:true}).first();await l.scrollIntoViewIfNeeded();await l.click()},n=s=>t.page.locator(s).filter({visible:true}).count();
   await t.page.goto(sim.url+'#/home');await t.studio('home');await t.page.waitForTimeout(400);
   const may=role!=='player',api=/admin$/.test(role)&&role!=='team_admin';
   for(const w of[390,360]){await t.page.setViewportSize({width:w,height:844});assert.equal(await n('#nav [data-nav=broadcast]'),+may,'bottom bar, '+role);if(api)await shot(t.page,'nav'+w)}
   for(const p of['score','matches','teams','stats','me']){await t.page.goto(sim.url+'#/'+p);if(p==='score'&&!may)continue;await t.studio(p);assert.equal(await n('#nav [data-nav=broadcast]'),+may,'bottom bar on '+p)}
   await t.page.goto(sim.url+'#/home');await t.studio('home');
   assert.equal(await n('#view a[href="#/broadcast"]'),+may);assert.equal(await n('#view [data-act=scoreapi]'),+api);
   await t.page.setViewportSize({width:1280,height:800});assert.equal(await n('#nav [data-nav=broadcast]'),+may,'desktop menu');await t.page.setViewportSize({width:390,height:844});
   await tap('[data-act=navmore]');await t.page.waitForTimeout(400);assert.equal(await n('#sheetRoot [data-act=scoreapi]'),+api);
   if(api){await tap('#sheetRoot [data-act=scoreapi]');await t.page.locator('#apiBase').waitFor();assert.equal(await t.page.inputValue('#apiBase'),sim.url+'api/v1');await shot(t.page,'api');await t.page.goto(sim.url+'#/home');await t.page.reload();await t.studio('home')}
   else if(may){await t.page.goto(sim.url+'#/home');await t.page.reload();await t.studio('home')}
   if(may){await t.page.locator('#view a[href="#/broadcast"]').scrollIntoViewIfNeeded();if(api)await shot(t.page,'home');await tap('#view a[href="#/broadcast"]');await t.studio('broadcast');await t.page.locator('#bsRoot').waitFor()}
   if(api){await t.page.setViewportSize({width:1280,height:800});await t.page.goto(sim.url+'#/home');await t.page.waitForTimeout(500);await shot(t.page,'desk')}
   assert.deepEqual(t.errs,[]);await t.ctx.close();sim.close()}));
 },
 /* ---- correcting an earlier ball ---- */
 async 'correct: an earlier ball, a missed ball and a change of bowler in mid-over reach the server in the right order'(){
  const sim=await startSim(),db=league(),id=liveOf(db).id;sim.db.assign.set(id,{session:null,at:0});const a=await phone(sim,db),P=a.page;
  const evs=()=>P.evaluate(id=>JSON.parse(localStorage.getItem('phccl2-data')).matches.find(m=>m.id===id).innings.map(i=>i.events),id),k=async v=>{await P.locator(`#sheetRoot .sheet-wrap:last-child [data-k="${v}"]`).tap();await P.waitForTimeout(300)};
  const sent=what=>until(async()=>{const s=applyOps([...(sim.db.log.get(id)||[])].map(([seq,op])=>({...op,seq}))).innings,e=await evs();return same(s.map(x=>x.map(z=>z.id)),e.map(x=>x.map(z=>z.id)))&&s.flat().every((z,i)=>z.bat===e.flat()[i].bat&&z.strikerId===e.flat()[i].strikerId&&z.bowlerId===e.flat()[i].bowlerId)},what);
  const row=async i=>{const r=P.locator('.cm-fix').nth(i);await r.evaluate(e=>{e.scrollIntoView();scrollBy(0,-190)});await r.tap({timeout:5000})};      // not under the fixed bars
  await sent('start');const n=(await evs())[1].length;
  await row(1);await P.waitForTimeout(300);await k('outcome');await k('5');await P.locator('[data-save]').tap();await sent('corrected ball');
  await P.waitForTimeout(400);await row(2);await P.waitForTimeout(300);await k('before');await k('0');await shot(P,'fix');await P.locator('[data-save]').tap();await sent('missed ball in its place');assert.ok((await evs())[1].length>n);
  await P.waitForTimeout(400);if(await P.locator('#sheetRoot .pp-pick:not([disabled])').count()){await P.locator('#sheetRoot .pp-pick:not([disabled])').first().tap();await P.waitForTimeout(400)}
  const was=(await evs())[1].findLast(e=>e.type==='ball').bowlerId;await P.locator('[data-act=pick][data-role=bowler]').tap();await P.waitForTimeout(400);if(await P.locator('[data-k=new]').count())await k('new');
  await P.locator('#sheetRoot .pp-pick:not([disabled])').first().tap();await P.waitForTimeout(400);await a.run(0);const now=(await evs())[1].findLast(e=>e.type==='ball').bowlerId;assert.notEqual(now,was);await sent('new bowler');
  assert.deepEqual(a.errs,[]);await a.ctx.close();sim.close();
 },
 async 'correct: a finished match, by an Admin only; the public card follows, a match that is not public stays private'(){
  for(const [role,pub] of[['super_admin',true],['admin',false],['scorer',true]]){
   const sim=await startSim({roles:[role]}),t=await tab(sim,{role,roles:[role]}),id=doneOf(t.db).id,P=t.page;for(const m of t.db.matches)sim.db.assign.set(m.id,{session:null,at:0});
   if(pub)sim.db.scores.set(id,{id,published:true,score_snapshot:{status:'completed',innings:[]},updated_at:'2026-01-01'});
   await P.goto(sim.url+'#/match/'+id);await P.getByRole('tab',{name:'Commentary'}).click();await P.waitForTimeout(400);
   if(role==='scorer'){assert.equal(await P.locator('.cm-fix').count(),0,'a scorer cannot change a finished match');await t.ctx.close();sim.close();continue}
   await P.locator('.cm-fix').last().click();await P.waitForTimeout(300);await P.locator('[data-k=outcome]').click();await P.waitForTimeout(300);await P.locator('.fx-keys [data-k="5"]').click();await P.waitForTimeout(300);await shot(P,'final-'+role);await P.locator('[data-save]').click();
   const score=await P.evaluate(id=>JSON.parse(localStorage.getItem('phccl2-data')).matches.find(m=>m.id===id).editedAt,id);assert.ok(score);
   if(pub){await until(()=>sim.db.scores.get(id).score_snapshot.innings.length>0,'public card corrected');await until(()=>P.evaluate(id=>!JSON.parse(localStorage.getItem('phccl2-data')).matches.find(m=>m.id===id).pubStale,id),'marked as sent')}
   else{await until(()=>P.evaluate(id=>!JSON.parse(localStorage.getItem('phccl2-data')).matches.find(m=>m.id===id).pubStale,id),'checked');assert.ok(!sim.db.scores.has(id),'still private')}
   assert.deepEqual(t.errs,[]);await t.ctx.close();sim.close();
  }
 },
 /* ---- staying signed in, on the same page, through a refresh ---- */
 async 'refresh: every role stays signed in, on the same page'(){
  const PAGES={super_admin:['home','score','matches','teams','tournaments','stats','me','broadcast'],admin:['home','score','matches','teams','tournaments','stats','me','broadcast'],
   team_admin:['home','score','matches','teams','lineup','stats','me','broadcast'],scorer:['home','score','matches','teams','stats','me','broadcast'],player:['home','matches','teams','stats','me']};
  await Promise.all(Object.entries(PAGES).map(async([role,pages])=>{
   const sim=await startSim({roles:[role]}),t=await tab(sim,{role,roles:[role]});
   for(const p of pages){await t.page.goto(sim.url+'#/'+p);await t.page.waitForTimeout(250);await t.page.reload();await t.studio(p,role+' / '+p)}
   assert.deepEqual(t.errs,[]);await t.ctx.close();sim.close()}));
 },
 async 'refresh: opening the bare address while signed in returns to the last studio page'(){
  const sim=await startSim(),t=await tab(sim);await t.page.goto(sim.url+'#/matches');await t.studio('matches');
  await t.page.goto('about:blank');await t.page.goto(sim.url);await t.studio('matches','bare address');
  await t.page.goto(sim.url+'#/v/live');await t.page.reload();await t.page.waitForTimeout(500);assert.equal(await t.page.evaluate(()=>document.body.dataset.mode),'viewer','a public link still opens the public page');
  await t.page.goto(sim.url+'#/home');await t.studio('home');await t.page.evaluate(()=>{const b=document.createElement('button');b.dataset.act='signout';document.body.append(b);b.click();b.remove()});
  await t.page.goto('about:blank');await t.page.goto(sim.url);await t.page.waitForTimeout(500);assert.equal(await t.page.evaluate(()=>document.body.dataset.mode),'viewer','after signing out the public page opens');
  await t.ctx.close();sim.close();
 },
 async 'refresh: signing in with the form survives closing the tab'(){
  const sim=await startSim(),t=await tab(sim,null);await t.page.goto(sim.url+'#/login');await t.page.fill('#g-em','scorer@example.test');await t.page.fill('#g-pw','x-test-only');
  await t.page.locator('[data-form=signin] [type=submit]').click();await t.studio('home');
  await t.page.close();const p2=await t.ctx.newPage();await p2.goto(sim.url);await p2.waitForTimeout(700);assert.equal(await p2.evaluate(()=>document.body.dataset.mode),'scorer');
  await t.ctx.close();sim.close();
 },
 async 'refresh: an old sign-in is renewed, and weak signal or a busy server never signs anyone out'(){
  const sim=await startSim(),t=await tab(sim,{exp:Date.now()-5000});
  sim.db.authDown=true;await t.page.goto(sim.url+'#/matches');await t.page.waitForTimeout(1200);await t.page.reload();await t.page.waitForTimeout(1200);await t.studio('matches','server busy');
  sim.db.authDown=false;await t.page.reload();await t.page.waitForTimeout(1200);await t.studio('matches','renewed');assert.equal(sim.db.renewals,1,'renewed once, not once per request');
  await t.ctx.close();sim.close();
 },
 async 'refresh: two tabs share one sign-in, and sign out together'(){
  const sim=await startSim(),t=await tab(sim,{exp:Date.now()+61500}),p2=await t.ctx.newPage();
  await t.page.goto(sim.url+'#/matches');await p2.goto(sim.url+'#/teams');await t.page.waitForTimeout(2000);
  await t.page.reload();await t.page.waitForTimeout(900);await p2.reload();await p2.waitForTimeout(900);
  await t.studio('matches','first tab');assert.equal(await p2.evaluate(()=>document.body.dataset.page),'teams','second tab');assert.equal(sim.db.renewals,1);
  await p2.evaluate(()=>{const b=document.createElement('button');b.dataset.act='signout';document.body.append(b);b.click();b.remove()});
  await until(()=>t.page.evaluate(()=>document.body.dataset.page==='gate'),'first tab signed out too');
  await t.ctx.close();sim.close();
 },
 async 'refresh: a sign-in the server has ended goes to the sign-in page, with a reason'(){
  const sim=await startSim(),t=await tab(sim,{exp:Date.now()-5000,refresh:'ended'});await t.page.goto(sim.url+'#/matches');
  await until(()=>t.page.evaluate(()=>document.body.dataset.page==='gate'),'sign-in page');await t.ctx.close();sim.close();
 },
 async 'refresh: the match being scored and the open tab stay chosen'(){
  const sim=await startSim(),t=await tab(sim),first=t.db.matches[0].id;await t.page.goto(sim.url+'#/score');
  await t.page.locator('[data-change=selectMatch]').selectOption(first);await t.page.waitForTimeout(300);await t.page.reload();await t.studio('score');
  assert.equal(await t.page.locator('[data-change=selectMatch]').inputValue(),first);
  await t.page.goto(sim.url+'#/settings');await t.page.waitForTimeout(400);const on=()=>t.page.evaluate(()=>[...document.querySelectorAll('#view [aria-selected=true]')].map(e=>e.textContent.trim()).join('|'));
  const was=await on();assert.ok(was);await t.page.reload();await t.page.waitForTimeout(700);assert.equal(await on(),was);
  await t.ctx.close();sim.close();
 },
};
let bad=0;
await Promise.all(Object.entries(TESTS).filter(([n])=>n.includes(ONLY)).map(async([n,f])=>{try{await f();console.log('✓ '+n)}catch(e){bad++;console.log(`✗ ${n}\n    ${String(e.stack||e).split('\n').slice(0,6).join('\n    ')}`)}}));
await browser.close();console.log(bad?`\n${bad} failing.`:'\nAll passed.');process.exit(bad?1:0);
