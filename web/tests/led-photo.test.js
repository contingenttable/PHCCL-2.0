import test from 'node:test';import assert from 'node:assert/strict';
globalThis.localStorage??={getItem:()=>null,setItem(){},removeItem(){}};globalThis.PHCCL_PUBLIC_CLOUD??={};globalThis.location??={origin:'https://x.app',href:'https://x.app/',hash:''};
const {demoDb}=await import('../demo.js'),{buildSnapshot,normalizeRow}=await import('../snapshot.js'),{project}=await import('../engine.js');
const {ledModel,ledPicture,ledTree,ledStatus,LED_W,LED_H}=await import('../api/_led.js'),{scoreKey}=await import('../sharecard.js'),{S}=await import('../state.js'),VW=await import('../viewer.js');
const inn=(batting,runs,wickets,balls,x={})=>({batting,runs,wickets,balls,overs:`${Math.floor(balls/6)}.${balls%6}`,...x});
const chase={teamA:'Gaya Royals',teamB:'Patna Stars',overs:6,bp:6,status:'live',tournament:'Cup',venue:'Moin',innings:[inn('Gaya Royals',50,3,36),inn('Patna Stars',38,2,28,{live:true,target:51,runRate:8.14,striker:'Ravi',nonStriker:'Amit',bowler:'Sunil',batters:[{name:'Ravi',runs:20,balls:11},{name:'Amit',runs:9,balls:8}],bowlers:[{name:'Sunil',runs:12,wickets:1,balls:10}]})]};
const words=m=>ledPicture(m).flatMap(p=>p.parts?[p.parts.map(x=>x[0]).join('')]:[]);

test('live chase: the whole board is in the picture', () => {
  const m=ledModel(chase,{asOf:'3:30 pm'}),w=words(m);
  assert.equal(m.state,'live');assert.equal(m.sides[0].name,'Patna Stars','the batting side comes first, as on the board');
  for(const t of ['LIVE','3:30 pm','PATNA STARS','GAYA ROYALS','38/2','50/3','4.4 / 6 ov','PATNA STARS NEED 13 FROM 8 BALLS','Target','51','RRR','9.75','Ravi *','20(11)','Amit','Sunil','1/12(1.4)'])assert.ok(w.includes(t),t+' in '+w.join('|'));
  assert.equal(m.clutch,true);
});
test('finished: result and best players, no LIVE and no time stamp', () => {
  const s=structuredClone(chase);s.status='completed';s.winner='Patna Stars';s.result='Patna Stars won by 8 wickets';s.innings[1].live=false;
  const m=ledModel(s,{asOf:'3:30 pm'}),w=words(m);
  assert.equal(m.state,'done');assert.ok(w.includes('PATNA STARS WON BY 8 WICKETS')&&w.includes('Top batter')&&w.includes('Top bowler'));assert.ok(!w.includes('LIVE')&&!w.includes('3:30 pm'));
});
test('not started and postponed: both teams, the time, no invented score', () => {
  const s={teamA:'A',teamB:'B',overs:6,status:'scheduled',innings:[]};
  const w=words(ledModel(s,{when:'9 Jan 2027 · 9:00 am'}));assert.ok(w.includes('MATCH NOT STARTED YET')&&w.includes('9 Jan 2027 · 9:00 am'));assert.ok(!w.some(x=>/\d\/\d/.test(x)));
  assert.ok(words(ledModel({...s,status:'postponed'},{when:'9 Jan'})).includes('MATCH POSTPONED'));
});
test('the photo says what the board on screen says', () => {
  S.db=demoDb(11);S.pub.err='';S.pub.rows=S.db.matches.map(m=>({id:m.id,updated_at:new Date().toISOString(),score_snapshot:buildSnapshot(m,S.db,project)})).map(normalizeRow);
  let n=0;for(const {id,snap} of S.pub.rows){const h=VW.led(id);if(!/led-sc/.test(h))continue;n++;const m=ledModel(snap);assert.equal(m.status,ledStatus(snap).text);assert.ok(h.includes(m.status.replace(/&/g,'&amp;')),m.status)}
  assert.ok(n>1);
});
test('nothing leaves the picture, long names included, and a super over limit is respected', () => {
  const s=structuredClone(chase);s.teamA=s.innings[0].batting='Patna High Court Advocates Association Cricket Warriors Eleven';s.venue='A very long ground name in Patna '.repeat(4);s.innings[1].ovs=5;
  for(const qr of [true,false])for(const m of [ledModel(s),ledModel({...s,status:'completed',result:'Won'}),ledModel({...s,innings:[],status:'scheduled'},{when:'x'})])
    for(const p of ledPicture(m,{qr})){const [x,y,w,h]=p.box;assert.ok(x>=0&&y>=0&&w>=0&&h>=0&&x+w<=LED_W+.5&&y+h<=LED_H+.5,JSON.stringify(p));if(p.parts)assert.ok(p.size>=13)}
  assert.ok(words(ledModel(s)).includes('4.4 / 5 ov'));
});
test('server picture takes only png and jpeg logos', () => {
  const t=JSON.stringify(ledTree(ledModel({...chase,teamALogo:'https://evil.example/x.png',teamBLogo:'data:image/svg+xml;base64,PHN2Zz4='})));assert.ok(!/"type":"img"/.test(t));
});
test('a new score makes a new link, no score keeps the plain one', () => {
  const a=scoreKey(chase),b=structuredClone(chase);b.innings[1].runs++;assert.match(a,/^\?s=[0-9r.-]+$/);assert.notEqual(a,scoreKey(b));assert.equal(scoreKey({innings:[]}),'');
});
test('the link preview answers with a real picture', async () => {
  const real=globalThis.fetch;globalThis.fetch=async(u,o)=>String(u).startsWith('http')?new Response(JSON.stringify(String(u).includes('phccl_public_scores')?[{id:'abc',score_snapshot:chase,updated_at:'2026-12-25T10:00:00Z'}]:[])):real(u,o);
  try{const og=(await import('../api/og.js')).default,r=await og(new Request('https://x.app/api/og?id=abc')),b=Buffer.from(await r.arrayBuffer());
    assert.equal(b.subarray(1,4).toString(),'PNG');assert.equal(b.readUInt32BE(16),1200);assert.equal(b.readUInt32BE(20),630);assert.ok(b.length>20000);
  }finally{globalThis.fetch=real}
});
