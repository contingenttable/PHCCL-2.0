/* Optional link to OBS on this computer (obs-websocket 5, built into OBS 28 and later). Optional: every overlay works without it.
   What it may do is fixed by ALLOW: read scene names, switch scene, add our browser source, and hand the overlay its score directly.
   It never asks OBS for stream settings, so the stream key is not read. It connects only to this computer, and the password stays in memory. */
const ALLOW=new Set(['GetSceneList','SetCurrentProgramScene','GetInputList','CreateInput','GetVideoSettings','GetStreamStatus','CallVendorRequest']);
const HOSTS=['127.0.0.1','localhost'];
const b64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf)));
const sha=async s=>b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
export const authString=async(password,salt,challenge)=>sha(await sha(password+salt)+challenge);
export const EVENT='phccl_overlay';

export function obsClient({host='127.0.0.1',port=4455,password='',onScenes=()=>{},onClose=()=>{},Socket=globalThis.WebSocket,timeout=6000}={}){
 if(!HOSTS.includes(host))throw Error('OBS must run on this computer');
 port=Math.floor(+port);if(!(port>0&&port<65536))throw Error('Enter a valid port (OBS uses 4455)');
 const wait=new Map();let ws,n=0,ready=false,closed=false;
 const send=(op,d)=>ws.send(JSON.stringify({op,d}));
 const call=(type,data)=>{
  if(!ALLOW.has(type))return Promise.reject(Error('Not allowed: '+type));
  if(!ready)return Promise.reject(Error('OBS is not connected'));
  return new Promise((ok,no)=>{const id='p'+(++n),t=setTimeout(()=>{wait.delete(id);no(Error('OBS did not answer'))},timeout);wait.set(id,{ok,no,t});send(6,{requestType:type,requestId:id,...(data?{requestData:data}:{})})});
 };
 const scenes=async()=>{const r=await call('GetSceneList');return {current:r.currentProgramSceneName||'',list:(r.scenes||[]).map(s=>s.sceneName).reverse()}};
 const connect=()=>new Promise((ok,no)=>{
  const fail=m=>{if(!closed){closed=true;no(Error(m))}try{ws.close()}catch{}};
  const t=setTimeout(()=>fail('OBS did not answer. Check that OBS is open and its WebSocket server is on'),timeout);
  try{ws=new Socket(`ws://${host}:${port}`,'obswebsocket.json')}catch{clearTimeout(t);no(Error('This browser blocked the connection to OBS'));return}
  ws.onmessage=async e=>{
   let m;try{m=JSON.parse(e.data)}catch{return}const d=m.d||{};
   if(m.op===0){
    if(d.authentication&&!password)return clearTimeout(t),fail('OBS asks for a password');
    send(1,{rpcVersion:1,eventSubscriptions:4,...(d.authentication?{authentication:await authString(password,d.authentication.salt,d.authentication.challenge)}:{})});password='';   // 4 = scene events only
   }else if(m.op===2){clearTimeout(t);ready=true;ok()}
   else if(m.op===5&&/^(CurrentProgramSceneChanged|SceneListChanged)$/.test(d.eventType))scenes().then(onScenes).catch(()=>{});
   else if(m.op===7){const w=wait.get(d.requestId);if(!w)return;wait.delete(d.requestId);clearTimeout(w.t);d.requestStatus?.result?w.ok(d.responseData||{}):w.no(Error(d.requestStatus?.comment||'OBS refused the request'))}
  };
  ws.onclose=e=>{clearTimeout(t);const was=ready;ready=false;for(const w of wait.values()){clearTimeout(w.t);w.no(Error('OBS disconnected'))}wait.clear();
   if(was)onClose();else fail(e.code===4009?'Wrong OBS password':'Could not reach OBS on this computer')};
 });
 return {connect,scenes,close(){closed=true;try{ws?.close()}catch{}},get ready(){return ready},
  switchScene:name=>call('SetCurrentProgramScene',{sceneName:name}),
  /* Hand the overlay its score and settings directly: instant, and it works with no internet at the ground. */
  push:data=>call('CallVendorRequest',{vendorName:'obs-browser',requestType:'emit_event',requestData:{event_name:EVENT,event_data:data}}),
  streaming:async()=>!!(await call('GetStreamStatus')).outputActive,
  async addOverlay(url,sceneName,label='PHCCL overlay'){
   const v=await call('GetVideoSettings').catch(()=>({})),have=((await call('GetInputList')).inputs||[]).map(i=>i.inputName);
   let name=label,k=2;while(have.includes(name))name=`${label} ${k++}`;
   await call('CreateInput',{sceneName,inputName:name,inputKind:'browser_source',inputSettings:{url,width:v.baseWidth||1920,height:v.baseHeight||1080,css:'',shutdown:false,restart_when_active:false},sceneItemEnabled:true});return name;
  }};
}
