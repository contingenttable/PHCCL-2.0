import {allCss} from './_css.js';
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
globalThis.localStorage??={getItem:()=>null,setItem(){},removeItem(){}};
globalThis.PHCCL_PUBLIC_CLOUD??={};
const {S}=await import('../state.js');const {demoDb}=await import('../demo.js');
const {absStr,matchAt,matchWhenStr}=await import('../dt.js');
const {buildSnapshot,normalizeRow}=await import('../snapshot.js');
const {project}=await import('../engine.js');
const {cardModel,describe,whenIST}=await import('../api/_card.js');
const {captionOf}=await import('../sharecard.js');
const {ledModel,ledOfRow,ledTree}=await import('../api/_led.js');
const {matchCard}=await import('../ui.js');
const V=await import('../views.js'),VW=await import('../viewer.js');
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const flat=n=>JSON.stringify(n);
const reset=()=>{S.db=demoDb(11);S.pub.rows=null;S.pub.err='';S.pub.mtab='summary'};

test('dt: one wording for the match date / time', () => {
  const d=new Date(2026,10,19,16,30);
  assert.equal(absStr(d),'19 Nov 2026 · 4:30 pm');
  assert.equal(absStr('2026-11-19'),'19 Nov 2026');                 // date-only never invents 12:00 am
  assert.equal(absStr('2026-11-19 09:05'),'19 Nov 2026 · 9:05 am');
  assert.equal(absStr('garbage'),'');
  assert.equal(matchAt({scheduledAt:'S',createdAt:'C'}),'S');       // the fixture time wins over the creation time
  assert.equal(matchAt({startedAt:'T'}),'T'); assert.equal(matchAt({}),'');
  const now=new Date(2026,10,19,10,0).getTime();
  assert.equal(matchWhenStr(d,{now}),'Today · 4:30 pm');             // not started: relative, like the upcoming cards
  assert.equal(matchWhenStr(d,{started:true,now}),'19 Nov 2026 · 4:30 pm');
  assert.equal(matchWhenStr('',{}),'');
});

test('public snapshot carries the match date and normalizeRow keeps it', () => {
  reset();const m=db0();m.scheduledAt='2026-11-19T11:00:00.000Z';
  const snap=buildSnapshot(m,S.db,project);
  assert.equal(snap.scheduledAt,'2026-11-19T11:00:00.000Z'); assert.equal(snap.startedAt,m.createdAt);
  const n=normalizeRow({id:m.id,score_snapshot:snap}).snap;
  assert.equal(n.scheduledAt,snap.scheduledAt); assert.equal(n.startedAt,snap.startedAt);
  m.scheduledAt=new Date(Date.UTC(2026,10,19,11,0));
  assert.equal(buildSnapshot(m,S.db,project).scheduledAt,'2026-11-19T11:00:00.000Z');   // a Date object is stored as ISO
  assert.equal(normalizeRow({id:'x',score_snapshot:{scheduledAt:'x'.repeat(99)}}).snap.scheduledAt.length,40);
});
function db0(){return S.db.matches.find(x=>x.innings.some(i=>i.events.some(e=>e.type==='ball')))}

test('card model: at = fixture time, else start time, else empty (old snapshots stay valid)', () => {
  assert.equal(cardModel({score_snapshot:{teamA:'A',teamB:'B',scheduledAt:'S',startedAt:'T',innings:[]}}).at,'S');
  assert.equal(cardModel({score_snapshot:{teamA:'A',teamB:'B',startedAt:'T',innings:[]}}).at,'T');
  assert.equal(cardModel({score_snapshot:{teamA:'A',teamB:'B',innings:[]}}).at,'');
});

test('server date is the league clock (IST), whatever the server time zone', () => {
  assert.equal(whenIST('2026-11-19T11:00:00Z'),'19 Nov 2026 · 4:30 pm IST');
  assert.equal(whenIST('2026-11-19T20:00:00.000Z'),'20 Nov 2026 · 1:30 am IST');   // crosses midnight
  assert.equal(whenIST('2026-11-19T16:30:00+05:30'),'19 Nov 2026 · 4:30 pm IST');
  assert.equal(whenIST('2026-11-19 16:30'),'19 Nov 2026 · 4:30 pm IST');           // typed on the scorer's phone: kept as typed
  assert.equal(whenIST('2026-11-19'),'19 Nov 2026');
  assert.equal(whenIST(''),''); assert.equal(whenIST('nope'),''); assert.equal(whenIST('2026-13-45'),'');
});

test('caption, photo and link preview all state the same date', () => {
  const snap={teamA:'A',teamB:'B',overs:6,venue:'Rajpur Ground',tournament:'Cup',scheduledAt:'2026-11-19T11:00:00Z',status:'live',innings:[]};
  const c=cardModel({score_snapshot:snap});
  const cap=captionOf(c,{asOf:new Date(2026,10,19,15,30)});
  assert.match(cap,/📅 \d{1,2} Nov 2026 · \d{1,2}:\d{2} (am|pm)/);
  assert.match(cap,/🏆 Cup · 6 ov · Rajpur Ground/);                                // same facts as the image header
  assert.ok(!/Today|Tomorrow/.test(cap),'a shared caption must still be true tomorrow');
  assert.equal(cap.split('\n').find(l=>l.startsWith('📅')),'📅 '+absStr(c.at));   // the photo is given the same words
  assert.ok(flat(ledTree(ledOfRow({score_snapshot:snap}))).includes('19 Nov 2026 · 4:30 pm IST'));
  assert.match(describe(c).description,/19 Nov 2026 · 4:30 pm IST/);
  const old=cardModel({score_snapshot:{teamA:'A',teamB:'B',innings:[]}});
  assert.ok(!captionOf(old).includes('📅')); assert.ok(!ledModel({teamA:'A',teamB:'B',innings:[]}).rows.some(r=>r.tag==='When'));     // old snapshot: no date line, nothing broken
});

test('scorer cards show venue + date for every state, like the viewer cards', () => {
  reset();const m=db0();m.venue='Rajpur Ground';m.scheduledAt='2026-11-19T11:00:00.000Z';
  const h=matchCard(m);
  assert.match(h,/class="mc-sched"/);assert.match(h,/Rajpur Ground/);
  const fresh=S.db.matches.find(x=>x!==m);const noSched=structuredClone(fresh);noSched.innings.forEach(i=>i.events=[]);noSched.status='live';delete noSched.scheduledAt;
  assert.ok(!/mc-sched/.test(matchCard(noSched)),'an unstarted match with no fixture time must not invent one');
  noSched.scheduledAt=new Date(Date.now()+864e5).toISOString();
  assert.match(matchCard(noSched),/mc-sched/);
});

test('every match hero (scorer + public viewer) has the date line', () => {
  reset();
  for(const m of S.db.matches)assert.match(V.match(m.id),/class="mh-when"/,'scorer hero '+m.id);
  for(const {id} of S.db.matches.slice(0,4))assert.match(VW.match(id),/class="mh-when"/,'viewer hero '+id);
  assert.match(VW.recent(),/class="vfx-info"/);                           // result cards: one tidy date · venue block
  const css=allCss();assert.match(css,/\.mh-when\{/);
});

test('scorer and viewer share sheets are the same sheet', () => {
  const a=read('app.js'),v=read('viewer.js');
  assert.match(a,/openSheet\('Share match'/);assert.match(v,/openSheet\('Share match'/);
  for(const k of ['data-photo','data-img','data-link','qr-d'])assert.ok(a.includes(k)&&v.includes(k),k+' on both sides');
  assert.match(read('resultcard.js'),/Photo saved · link copied/);       // same toast as the viewer
});

test('exports state tournament / venue / date, and the summary CSV uses the match day (not the UTC day)', async () => {
  reset();const {scorecardCsv,scorecardHtml,matchSummaryCsv,matchInfo}=await import('../exporter.js');
  const m=db0();m.venue='Rajpur Ground';m.scheduledAt=new Date(2026,10,19,2,30).toISOString();   // 2:30 am local: the UTC day can differ
  const info=matchInfo(m,S.db);assert.deepEqual(info.map(r=>r[0]),['Tournament','Overs','Venue','Date']);
  assert.match(scorecardCsv(m,S.db),/Date,19 Nov 2026 · 2:30 am/);assert.match(scorecardCsv(m,S.db),/Venue,Rajpur Ground/);
  assert.match(scorecardHtml(m,S.db),/class="mi"[^>]*>.*Date: 19 Nov 2026/);
  const row=matchSummaryCsv(S.db).split(/\r?\n/).find(l=>l.startsWith(m.id));assert.ok(row.split(',')[1]==='2026-11-19',row);
  assert.match(read('viewer.js'),/\['Date',absStr\(matchAt\(s\)\)\]/);                          // public export carries the same info
});
test('fixture cards show time too, player logs use the match date', () => {
  assert.match(read('views2.js'),/whenStr\(f\.startsAt\)/);assert.ok(!/dayStr\(f\.startsAt\)/.test(read('views2.js')));
  assert.match(read('insights.js'),/on:m\.scheduledAt\|\|m\.createdAt/);
});
