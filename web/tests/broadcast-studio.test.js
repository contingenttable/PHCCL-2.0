/* Broadcast Studio: presets, delay, event graphics, YouTube links, video sync, and the OBS client against a fake obs-websocket 5 server. */
import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {readFileSync} from 'node:fs';
import {demoDb} from '../demo.js';import {project} from '../engine.js';import {buildSnapshot,normalizeRow} from '../snapshot.js';
import {PRESET_IDS,cleanConfig,pinned,merge,panel,partnership,delayLine,eventGraphic,youtubeId,embedUrl,videoSecond,clockToSec,secToClock,DEFAULTS} from '../overlay-presets.js';
import {obsClient,authString,EVENT} from '../obs-client.js';
const db=demoDb(11),done=db.matches.find(m=>m.status==='completed'),live=db.matches.find(m=>m.status!=='completed');
const row=m=>normalizeRow({id:m.id,score_snapshot:JSON.parse(JSON.stringify(buildSnapshot(m,db,project)))});

test('every preset is either a drawable panel or nothing, live and finished',()=>{
 for(const m of [done,live])for(const preset of PRESET_IDS){const p=panel(cleanConfig({preset,title:'Guest'}),row(m).snap);if(p)assert.ok(p.kind,preset);assert.doesNotMatch(JSON.stringify(p||{}),/undefined|NaN/,preset)}
 assert.equal(panel(cleanConfig({preset:'target'}),row(live).snap).kind,'target');
 assert.equal(panel(cleanConfig({preset:'batters'}),row(done).snap),null,'no batters at the crease after the match');
 assert.equal(panel(cleanConfig({preset:'result'}),row(done).snap).title,row(done).snap.result);
 assert.equal(panel(cleanConfig({preset:'result'}),row(live).snap),null);
 assert.equal(panel(cleanConfig({preset:'bug'}),null),null);
});
test('partnership counts from the last wicket',()=>{
 assert.equal(partnership({innings:[{runs:57,wickets:2,fow:[{r:10},{r:41}],striker:'A',nonStriker:'B'}]}).runs,16);
 assert.equal(partnership({innings:[{runs:12,wickets:0,fow:[],striker:'A',nonStriker:'B'}]}).runs,12);
 assert.equal(partnership({innings:[{runs:12,wickets:1,fow:[],striker:'A',nonStriker:'B'}]}),null,'unknown stays empty, never wrong');
});
test('settings are rebuilt field by field; a link pins only what it names',()=>{
 const c=cleanConfig({preset:'<x>',pos:'zz',scale:99,delay:999,events:{six:'yes'},title:'x'.repeat(200),evil:1,play:{n:1,kind:'nope'}});
 assert.equal(c.preset,DEFAULTS.preset);assert.equal(c.pos,'bl');assert.equal(c.scale,3);assert.equal(c.delay,60);assert.equal(c.title.length,60);assert.equal(c.evil,undefined);assert.equal(c.play,null);assert.equal(c.events.six,true);
 const p=pinned(new URLSearchParams('m=x&preset=strip&wp=0'));const m=merge({preset:'card',pos:'tr',wp:true},p);assert.deepEqual([m.preset,m.pos,m.wp],['strip','tr',false]);
 assert.ok(JSON.stringify(cleanConfig({title:'ब'.repeat(60),line:'ब'.repeat(90),play:{n:1e13,kind:'six',line:'ब'.repeat(90)}})).length<1500);
 for(const k of Object.keys(c))assert.match(k,/^[a-zA-Z]{1,16}$/);
});
test('the delay holds a score back and shows the first one at once',()=>{
 const d=delayLine();d.push('a',0);assert.equal(d.read(0,10),'a');d.push('b',1000);d.push('c',4000);
 assert.equal(d.read(5000,10),'a');assert.equal(d.read(11000,10),'b');assert.equal(d.read(14000,10),'c');d.push('d',15000);assert.equal(d.read(15000,0),'d');
});
test('event graphics follow the switches',()=>{
 const a=row(live),b=structuredClone(a),i=b.snap.innings.at(-1);i.runs+=6;i.balls+=1;i.recent.push({bat:6,ot:0,wide:0,noBall:0,bye:0,legBye:0,wicket:null});
 for(const x of i.batters)x.runs=a.snap.innings.at(-1).batters.find(y=>y.name===x.name).runs;
 const all={wicket:true,six:true,four:true,milestone:true,result:true};
 assert.equal(eventGraphic(a,b,all).kind,'six');assert.equal(eventGraphic(a,b,{...all,six:false}),null);assert.equal(eventGraphic(a,a,all),null);assert.equal(eventGraphic(null,b,all),null);
 const w=structuredClone(a),j=w.snap.innings.at(-1);j.wickets++;j.balls++;assert.equal(eventGraphic(a,w,all).head,'Wicket');
});
test('YouTube: real links give an id, everything else is refused',()=>{
 const id='dQw4w9WgXcQ';for(const u of [id,`https://youtu.be/${id}?si=x`,`https://www.youtube.com/watch?v=${id}&t=3`,`youtube.com/live/${id}`,`https://m.youtube.com/embed/${id}`,`https://studio.youtube.com/video/${id}/livestreaming`])assert.equal(youtubeId(u),id,u);
 for(const u of ['','abcd-efgh-ijkl-mnop-qrst','https://evil.example/watch?v='+id,'https://youtube.com.evil.example/watch?v='+id,'rtmp://a.rtmp.youtube.com/live2/key','javascript:alert(1)'])assert.equal(youtubeId(u),'',u);
 assert.match(embedUrl(id,12.7),/^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?.*start=12$/);
});
test('video time of a ball',()=>{
 const z='2026-11-19T10:00:00Z';assert.equal(videoSecond('2026-11-19T10:01:40Z',z,10),90);assert.equal(videoSecond('2026-11-19T10:00:03Z',z,10),0);assert.equal(videoSecond('2026-11-19T09:00:00Z',z),null);assert.equal(videoSecond('',z),null);
 assert.equal(clockToSec('12:05'),725);assert.equal(clockToSec('1:02:33'),3753);assert.equal(clockToSec('95'),95);assert.equal(clockToSec('soon'),null);assert.equal(secToClock(3753),'1:02:33');assert.equal(secToClock(65),'1:05');
});

/* a minimal obs-websocket 5 server */
const log=[];class FakeObs{
 constructor(url,proto){this.url=url;assert.equal(proto,'obswebsocket.json');setTimeout(()=>this.say(0,{obsWebSocketVersion:'5.5',rpcVersion:1,authentication:{challenge:'chal',salt:'salt'}}))}
 say(op,d){this.onmessage?.({data:JSON.stringify({op,d})})}
 send(t){const {op,d}=JSON.parse(t);log.push({op,d});
  if(op===1){const h=s=>createHash('sha256').update(s).digest('base64');if(d.authentication===h(h('pw'+'salt')+'chal'))this.say(2,{negotiatedRpcVersion:1});else this.close(4009)}
  if(op===6){const r={GetSceneList:{currentProgramSceneName:'Main',scenes:[{sceneName:'Break'},{sceneName:'Main'}]},GetInputList:{inputs:[{inputName:'PHCCL overlay'}]},GetVideoSettings:{baseWidth:1280,baseHeight:720}}[d.requestType];this.say(7,{requestId:d.requestId,requestStatus:{result:true,code:100},responseData:r||{}})}}
 close(code=1000){this.onclose?.({code})}
}
test('OBS: signs in, lists scenes, adds a source, pushes the score; never touches stream settings',async()=>{
 const c=obsClient({password:'pw',Socket:FakeObs});await c.connect();
 assert.deepEqual(await c.scenes(),{current:'Main',list:['Main','Break']});await c.switchScene('Break');
 assert.equal(await c.addOverlay('https://x.test/overlay.html?m=1','Main'),'PHCCL overlay 2');await c.push({row:{id:1}});
 const sent=log.filter(x=>x.op===6).map(x=>x.d);assert.equal(sent.at(-1).requestData.requestData.event_name,EVENT);assert.equal(sent.at(-1).requestData.vendorName,'obs-browser');
 assert.doesNotMatch(JSON.stringify(log),/"pw"|StreamServiceSettings/);
 assert.equal(log[0].d.authentication,await authString('pw','salt','chal'));
});
test('OBS: wrong password and other computers are refused in plain words',async()=>{
 await assert.rejects(obsClient({password:'no',Socket:FakeObs}).connect(),/Wrong OBS password/);
 await assert.rejects(obsClient({Socket:FakeObs}).connect(),/asks for a password/);
 assert.throws(()=>obsClient({host:'192.168.1.5',Socket:FakeObs}),/this computer/);assert.throws(()=>obsClient({port:'x'}),/valid port/);
 const src=readFileSync(new URL('../obs-client.js',import.meta.url),'utf8');assert.doesNotMatch(src,/GetStreamServiceSettings|localStorage|sessionStorage/);
});
