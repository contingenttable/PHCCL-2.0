#!/usr/bin/env node
/* Scoring with bad signal and with two phones, in the real app and a real browser against scripts/sim-cloud.mjs.
     node scripts/live.mjs            (after npm run build; or npm run e2e:live)
     node scripts/live.mjs --only=two
   Browser: CHROME_PATH, as in scripts/e2e.mjs. */
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {demoDb} from '../demo.js';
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
const onServer=(sim,id)=>{const m=new Map();for(const[,o]of[...(sim.db.log.get(id)||[])].sort((a,b)=>a[0]-b[0]))o.kind==='del'?m.delete(o.uid):m.set(o.uid,o);return[...m.values()].filter(o=>o.inn===1).map(o=>o.uid)};
const until=async(f,what,ms=12000)=>{const t=Date.now();while(!await f()){if(Date.now()-t>ms)throw Error('Timed out: '+what);await new Promise(r=>setTimeout(r,100))}};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

const TESTS={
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
};
let bad=0;
await Promise.all(Object.entries(TESTS).filter(([n])=>n.includes(ONLY)).map(async([n,f])=>{try{await f();console.log('✓ '+n)}catch(e){bad++;console.log(`✗ ${n}\n    ${String(e.stack||e).split('\n').slice(0,6).join('\n    ')}`)}}));
await browser.close();console.log(bad?`\n${bad} failing.`:'\nAll passed.');process.exit(bad?1:0);
