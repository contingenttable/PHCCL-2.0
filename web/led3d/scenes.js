/* Every event as a short film: a function that sets the scene, writes the camera moves on a GSAP time line, and returns how long it runs and where things
   are at second t. Metres and seconds. The middle stump stands at the origin, the bowler comes from +z, the batter's off side is -x.
   Times that the sound must meet are in manifest.js (HIT); both read the same numbers. */
import {HIT} from './manifest.js';
import {thrown} from './props.js';
import {spray,leaf,trail,pyro,beams} from './world.js';
import {clamp,lerp,smooth} from './kit.js';

const V=(T,a)=>new T.Vector3(...a);
/* metal words. style: which metal. They are scaled to stay inside `max` metres */
function title(k,text,style,{at=[0,0,0],h=1,max=99,rot=0,depth=.3,lead=1.22}={}){
 const {P,M,g,T}=k,mats={gold:[M.gold,M.goldEdge],silver:[M.silver,M.goldEdge],steel:[M.silver,M.silverEdge],navy:[M.navy,M.goldEdge],crimson:[M.crimson,M.silverEdge]}[style],o=new T.Group(),lines=text.split('|').map(t=>P.word(t,mats,{depth}));
 const s=Math.min(h,max/Math.max(...lines.map(l=>l.width)));lines.forEach((l,i)=>{l.position.y=(lines.length-1-i)*lead;o.add(l)});o.scale.setScalar(s);o.position.set(...at);o.rotation.y=rot;g.add(o);o.letters=lines.flatMap(l=>l.letters);o.size=s;return o;
}
/* ways for the letters to arrive; then light runs across them */
const enter={
 rise(k,o,t,d=.75,each=.07){o.letters.forEach((l,i)=>{k.tl.fromTo(l.position,{y:-1.5},{y:0,duration:d,ease:'expo.out'},t+i*each).fromTo(l.scale,{y:.001},{y:1,duration:.01},t+i*each)})},
 slam(k,o,t,d=.42,each=.11,far=9){o.letters.forEach((l,i)=>{k.tl.fromTo(l.position,{z:far,y:far*.16},{z:0,y:0,duration:d,ease:'power4.in'},t+i*each).fromTo(l.rotation,{x:-.5},{x:0,duration:d,ease:'power2.in'},t+i*each).fromTo(l.scale,{x:.001,y:.001,z:.001},{x:1,y:1,z:1,duration:.02},t+i*each).to(l.position,{z:-.14,duration:.07,ease:'power2.out'},t+d+i*each).to(l.position,{z:0,duration:.35,ease:'power2.out'},t+d+.07+i*each)})},
 turn(k,o,t,d=.9,each=.06){o.letters.forEach((l,i)=>{k.tl.fromTo(l.rotation,{y:-Math.PI*.62},{y:0,duration:d,ease:'expo.out'},t+i*each).fromTo(l.scale,{x:.001,y:.001,z:.001},{x:1,y:1,z:1,duration:d*.45,ease:'power3.out'},t+i*each)})},
};
const shine=(k,t,d=2.6,a=-1.5,b=1.1)=>k.tl.fromTo(k.V,{env:a},{env:b,duration:d,ease:'sine.inOut'},t);
/* how far the ball runs while a shutter is open (1/60 s of the scene's own time) */
const speed=(T,f,t)=>{const a=f(t-.008),b=f(t+.008);return new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2])};

/* ---------- bat and ball ---------- */
function four(k){
 const {g,tl,M,P,ball,C,T,st,cut,move}=k,H=HIT.four/1000,E=2.75,X=9,z0=26,z1=-20;
 const bat=P.bat(M),pivot=new T.Group();pivot.position.set(.16,1.12,.02);bat.position.y=.13;pivot.add(bat);g.add(pivot);
 const rp=P.rope(M,14,.045);rp.position.set(X,0,z1);g.add(rp);
 const o=title(k,'FOUR','silver',{at:[X,0,z1-3.4],h:2.2,max:8.8});enter.rise(k,o,E-.05,.8,.09);shine(k,E+.2,2.6);
 const dust=spray({n:150,kind:'grass',power:3,up:1.6,dir:[0,.6,1],cone:.9,life:.8,stagger:E-H-.05,seed:4}),felt=spray({n:46,kind:'felt',power:2.2,up:.8,dir:[0,.2,1],cone:1.2,life:.8}),burst=spray({n:150,kind:'grass',power:3.6,up:2.6,dir:[0,1,-.4],cone:1.1,life:1.3,seed:8});g.add(dust,felt,burst);
 const run=t=>[X+.02*Math.sin(t*9),.034+Math.abs(Math.sin(t*13))*.05*Math.max(0,1-(t-H)*.7),z0+(z1-z0)*(1-(1-clamp((t-H-.12)/(E-H-.12)))**1.25)];
 const inn=t=>[.02,lerp(.62,.36,clamp(t/H)),lerp(9,.075,clamp(t/H))],off=t=>{const s=t-H;return[-.6*s,.36-1.3*s,.075+17*s]};
 cut(0,{x:-1.15,y:.42,z:1.25,tx:.05,ty:.52,tz:.05,fov:34});move(0,H+.12,{x:-.95,y:.36,z:1.1},'none');
 cut(H+.12,{x:X+.5,y:.2,z:z0+1.25,tx:X,ty:.12,tz:z0-1.2,fov:52,roll:.03});
 return{dur:5.6,update(t){
  const a=lerp(-1.75,1.25,t<H?.52*clamp((t-.12)/(H-.12))**2.6:.52+.48*(1-(1-clamp((t-H)/.32))**2.2));pivot.rotation.set(-a,0,.14);pivot.visible=t<H+.12;
  const f=t<H?inn:t<H+.12?off:run,p=f(t),hit=1-clamp(Math.abs(t-H)/.05);ball.position.set(...p);ball.squash(V(T,[0,.1,1]),.42*hit);const v=speed(T,f,t);ball.blur(v,1);
  const roll=t<H?t*9:(t-H)*46;ball.turn(-roll,.3,.25);
  if(t>=H+.12){const e=clamp((t-H-.12)/(E-H-.12)),s=smooth(.72,1,e),near=run(t)[2];C.x=lerp(X+.16,X-.5,s);C.y=lerp(.1,.92,s);C.z=Math.max(near+lerp(.46,.9,e),z1+5.1);C.tx=X;C.ty=lerp(.085,1.12,s);C.tz=lerp(near-1.4,z1-3.4,s);C.fov=lerp(54,46,s);C.roll=.03*(1-s);if(t>E){const h=(t-E);C.x+=h*.13;C.z-=h*.12}}
  if(t>E){const s=t-E;ball.position.set(X-.25*s,.034+Math.max(0,1.5*s-4.6*s*s),z1-1.5*Math.min(s,1.1));ball.blur(new T.Vector3());ball.turn(-(E-H)*46-Math.min(s,1.1)*14,.3,.25)}
  dust.at(t-H-.12,b=>{const q=run(b+H+.12);return[q[0],.01,q[2]]});felt.at(t-H,[0,.36,.08]);burst.at(t-E+.03,[X,.02,z1+.1]);rp.position.z=z1-.16*Math.sin(clamp((t-E)/.5)*Math.PI);
  st.light(t<H+.12?[0,.4,.1]:[C.tx,.1,C.tz+1],t<H+.12?1:3.2,{key:3.3});                       /* last, so the light is where the camera now looks */
 }};
}
function six(k){
 const {g,tl,M,P,ball,C,T,st,cut,move,data}=k,H=HIT.strike/1000,L=HIT.six/1000;
 const bat=P.bat(M),pivot=new T.Group();pivot.position.set(.14,1.08,0);bat.position.y=.13;pivot.add(bat);g.add(pivot);
 const o=title(k,data.word||'SIX',data.word?'silver':'gold',{at:[0,.2,-34],h:9.5,max:25,depth:.36});enter.slam(k,o,L-.42,.42,data.word?.055:.13,3.2);shine(k,L+.5,2.8,-1.2,1.3);
 const felt=spray({n:60,kind:'felt',power:2.4,up:1,dir:[0,1,1],cone:1.1,life:.9}),dust=spray({n:240,kind:'grass',power:9,up:7,dir:[0,1,.5],cone:1.5,life:1.8,size:7,seed:6});g.add(felt,dust);
 const pts=[[0,.45,.1],[1.5,9,-6],[4,20,-17],[5.5,26,-32],[5,23,-49],[2,12,-68],[0,5,-78]].map(p=>V(T,p)),tr=trail(pts,{r:.16,color:0xFFD98A});tr.u.uL.value=.5;g.add(tr);
 const fly=t=>tr.curve.getPointAt(clamp((t-H)/3.3)).toArray(),inn=t=>[.02,lerp(.9,.42,clamp(t/H)),lerp(8,.085,clamp(t/H))];
 cut(0,{x:-.85,y:.09,z:1.15,tx:.04,ty:.62,tz:0,fov:40});move(0,H+.1,{x:-.75,y:.07,z:1.02},'none');
 const cutB=H+.16,cutC=2.55;cut(cutC,{x:-2.6,y:1.15,z:-7.5,tx:.4,ty:6.2,tz:-34,fov:46});tl.to(C,{x:1.4,z:-9.2,y:1.35,ty:5,duration:3.8,ease:'power1.out'},cutC);
 /* the tracking shot: beside the ball, then slowly round behind it, with the ground turning below */
 const mid=t=>{const u=clamp((t-cutB)/(cutC-cutB));return[lerp(-3,5,u),lerp(6,21,1-(1-u)**1.7),lerp(2,-24,u)]};
 return{dur:6.4,update(t){
  const a=t<H?lerp(-1.9,.1,clamp((t-.05)/(H-.05))**2.4):lerp(.1,2.3,1-(1-clamp((t-H)/.4))**2);pivot.rotation.set(-a,0,.16);pivot.visible=t<cutB;const hit=1-clamp(Math.abs(t-H)/.055);
  if(t<cutB){const f=t<H?inn:x=>{const s=x-H;return[.1*s,.42+15*s,.085+9*s]},p=f(t);ball.scale.setScalar(1);ball.position.set(...p);ball.squash(V(T,[0,.7,1]),.45*hit);ball.blur(speed(T,f,t));ball.turn(-t*12,.4,.2);st.light([0,.5,.1],1,{key:3.2});tr.visible=false}
  else if(t<cutC){const p=mid(t),u=(t-cutB)/(cutC-cutB),q=lerp(-.5,1.15,smooth(0,1,u)),r=lerp(.46,.3,smooth(0,.6,u));ball.scale.setScalar(1);ball.press.scale.setScalar(1);ball.position.set(...p);ball.turn(-t*13,.5+t*.8,.3);const v=speed(T,mid,t);ball.blur(v.multiplyScalar(.22),.8);
   C.x=p[0]+Math.sin(q)*r;C.y=p[1]-.1+.06*u;C.z=p[2]+Math.cos(q)*r;C.tx=p[0]+.03;C.ty=p[1]+.02;C.tz=p[2];C.fov=30;C.roll=lerp(.2,-.12,u);st.light(p,.4,{key:2.9,a:4,b:3});tr.visible=false}
  else{C.roll=0;tr.visible=true;tr.u.uH.value=clamp((t-H)/3.3)*1.02+Math.max(0,t-H-3.3)*.5;const p=fly(t);ball.position.set(...p);ball.scale.setScalar(11);ball.press.scale.setScalar(1);ball.blur(new T.Vector3());ball.turn(-t*10,.4,.2);ball.visible=t<H+3.3;st.light([0,3,-31],7,{key:3.3,a:4,b:3});st.field.pool.value.set(0,-28,20,60)}
  if(t<cutC)ball.visible=true;felt.at(t-H,[0,.42,.1]);dust.at(t-L,[0,.1,-32.5]);
 }};
}

/* ---------- wickets ---------- */
/* one set-up for all of them: time runs fast to the ball, almost stops, and lets go. w(t) is the time in the scene, hit at 0 */
const WORD={bowled:'BOWLED',caught:'CAUGHT',lbw:'LBW',run_out:'RUN OUT',stumped:'STUMPED',hit_wicket:'HIT WICKET',other:'WICKET'};
const warp=H=>t=>t<H-.42?t-H+.33:t<H?lerp(-.09,0,(t-H+.42)/.42):t<H+.9?(t-H)*.3:.27+(t-H-.9)*.9;
function fall(k,o,{mid=0,lean=[0,0,0],bails=1,push=[0,0,-1]}={}){       /* what the stumps do w seconds after the hit */
 const L=o.stumps.map((s,i)=>i===1&&mid?null:lean[i]);
 return w=>{o.stumps.forEach((s,i)=>{if(i===1&&mid){thrown(s,w,{p:[0,0,0],v:[.5,2.1,-2.6],w:[-9,1.2,3.4],floor:.02});return}const a=L[i]*(1-Math.exp(-Math.max(0,w)*16))*(1+.12*Math.sin(Math.max(0,w)*30)*Math.exp(-Math.max(0,w)*7));s.rotation.set(push[2]*a,0,-push[0]*a)});
  if(bails)o.bails.forEach((b,i)=>thrown(b,w,{p:[b.userData.x,.7185,0],v:[(i?1:-1)*.75+push[0]*.7,2.5+i*.45,push[2]*1.5],w:[i?13:-15,5,i?-19:17],floor:.01}))};
}
function endTitle(k,kind,t){const o=title(k,WORD[kind],'silver',{at:[0,.9,-1.9],h:1.02,max:5.3,depth:.32,lead:1.2});enter.turn(k,o,t,.85,.05);shine(k,t+.1,2.8);return o}
const wk=(kind,build)=>k=>{
 const {g,M,P,ball,T,st}=k,H=HIT[kind]/1000,w=warp(H),o=P.wicket(M);g.add(o);
 const chips=spray({n:60,kind:'wood',power:2.6,up:1.4,dir:[0,.6,-1],cone:1.4,life:1.1}),felt=spray({n:46,kind:'felt',power:1.8,up:.7,dir:[0,.3,.6],cone:1.4,life:1});g.add(chips,felt);
 const b=build({...k,H,w,o,chips,felt}),tt=b.title??H+1.7;endTitle(k,kind,tt);
 return{dur:6.4,update(t){st.light(b.lit||[0,.42,.1],b.size||1.05,{key:3,a:3.6,b:2.8});b.update(t,w(t));if(b.path&&t<H+3){const s=w(t),p=b.path(s);ball.position.set(...p);const v=speed(T,b.path,s);ball.blur(v,1);ball.turn(-s*(b.spin||34),.3,.4)}}};
};
const end=(k,t,d=2.4)=>k.move(t,d,{x:.35,y:.62,z:3.55,tx:0,ty:.92,tz:-.9,fov:42,roll:0},'power3.inOut');
const bowled=wk('bowled',k=>{
 const {T,H,o,ball,chips,felt,cut,move}=k,f=fall(k,o,{mid:1,lean:[.2,0,.27]});
 cut(0,{x:-.74,y:.26,z:1.5,tx:0,ty:.4,tz:0,fov:34});move(0,H,{x:-.62,y:.24,z:1.25,roll:-.03},'none');move(H,.9,{x:-.35,y:.3,z:1.5,roll:0},'power1.out');end(k,H+.8,2);
 const vz=24,pz=3.6;return{path:s=>s<0?(()=>{const z=.055-vz*s,q=z>pz?(z-pz)/8:0;return z>pz?[.02+.1*q,.034+2.3*q-1.05*q*q,z]:[lerp(-.005,.02,z/pz),.034+.375*Math.sin((1-z/pz)*Math.PI/2),z]})():[-.55*s,.41+1.6*s-4.9*s*s>0.034?.41+1.6*s-4.9*s*s:.034,.055+1.1*s],
  update(t,s){f(s);ball.squash(V(T,[0,0,1]),.4*(1-clamp(Math.abs(s)/.012)));chips.at(s,[0,.42,0]);felt.at(s,[0,.41,.04])}};
});
const runOut=wk('run_out',k=>{
 const {T,H,o,g,M,P,ball,chips,felt,cut,move,st}=k,f=fall(k,o,{lean:[.24,.3,.38],push:[1,0,-.15]}),b=P.bat(M);b.rotation.set(Math.PI/2-.13,0,0);g.add(b);
 const line=new T.Mesh(new T.BoxGeometry(3.66,.004,.05),new T.MeshBasicMaterial({color:new T.Color(1,.72,.3).multiplyScalar(1.7),transparent:true,opacity:0}));line.position.set(0,.006,1.22);g.add(line);k.tl.to(line.material,{opacity:.95,duration:.35},H+.12);
 const dust=spray({n:120,kind:'grass',power:1.6,up:.9,dir:[0,.5,-1],cone:1,life:.9,stagger:.5,seed:12});g.add(dust);
 cut(0,{x:1.75,y:.34,z:2.55,tx:.05,ty:.26,tz:.72,fov:38});move(0,H,{x:1.55,y:.28,z:2.35},'none');move(H,1,{x:1.6,y:.36,z:2.6},'power1.out');end(k,H+1.15,2);
 const toe=s=>1.31+Math.max(0,-s)*5.2;return{title:H+1.85,lit:[0,.3,.6],size:1.25,path:s=>s<0?[-.12+s*22,.5-s*.7,.0]:[-.12-.8*s,Math.max(.034,.5+.4*s-4.9*s*s),.25*s],spin:26,
  update(t,s){f(s);const z=s<0?toe(s):1.31-.045*(1-Math.exp(-s*9));b.position.set(.42,.135,z+.845);ball.squash(V(T,[1,0,0]),.38*(1-clamp(Math.abs(s)/.012)));chips.at(s,[-.09,.5,0]);felt.at(s,[-.12,.5,0]);dust.at(s+.5,q=>[.42,.01,toe(Math.min(0,q-.5))])}};
});
const stumped=wk('stumped',k=>{
 const {T,H,o,g,M,P,ball,chips,cut,move,tl}=k,f=fall(k,o,{lean:[.03,.05,.02],push:[0,0,1]}),h=P.hands(M,{gloves:true}),sh=P.shoe(M);h.rotation.set(1.25,0,0);g.add(h);sh.rotation.y=Math.PI/2+.25;g.add(sh);h.left.position.x=.018;h.right.position.x=-.018;
 cut(0,{x:-.8,y:.86,z:1.3,tx:.04,ty:.56,tz:.1,fov:38});move(0,H,{x:-.66,y:.8,z:1.12},'none');move(H,1,{x:-.7,y:.82,z:1.35},'power1.out');tl.to(sh.position,{x:2.6,duration:.7,ease:'power2.in'},H+.7);end(k,H+.95,2.1);
 tl.fromTo(sh.position,{x:.5,y:.13,z:1.05},{x:.46,y:.05,z:1.52,duration:H+.1,ease:'power1.inOut'},0).fromTo(sh.rotation,{z:-.35},{z:-.12,duration:H,ease:'power1.inOut'},0);
 const at=s=>s<0?[.02+.5*Math.min(1,-s*2.6),.665+.28*Math.min(1,-s*2.6)**1.4,-.2-.5*Math.min(1,-s*2.6)]:[.02-.16*(1-Math.exp(-s*7)),.67+.05*(1-Math.exp(-s*5)),-.2+.13*(1-Math.exp(-s*9))-.22*(1-Math.exp(-s*1.6))];
 return{update(t,s){f(s);const p=at(s);h.position.set(...p);ball.position.set(p[0],p[1]+.052,p[2]+.13);ball.press.scale.setScalar(1);ball.blur(new T.Vector3());ball.turn(.5,.7+s*.4,.2);chips.at(s,[0,.715,0])}};
});
const hitWicket=wk('hit_wicket',k=>{
 const {T,H,o,g,M,P,ball,chips,cut,move}=k,f=fall(k,o,{lean:[.12,.17,.3],push:[-.5,0,-1]}),b=P.bat(M),p=new T.Group();p.position.set(.42,.93,.34);b.position.y=.1;p.add(b);g.add(p);
 k.tl.to(p.position,{y:.05,x:.95,z:.7,duration:.55,ease:'power2.in'},H+.6);cut(0,{x:-1.05,y:.42,z:1.6,tx:.1,ty:.5,tz:.05,fov:37});move(0,H,{x:-.9,y:.38,z:1.45},'none');move(H,1,{x:-.85,y:.46,z:1.7},'power1.out');end(k,H+.9,2.1);
 return{path:s=>[-.9,Math.max(.034,.5+s*.9),-1.2-(s+.33)*7],update(t,s){f(s);ball.press.scale.setScalar(1);const a=s<0?lerp(0,1,clamp(1+s/.33)**1.7):1+.18*(1-Math.exp(-s*8));const d=smooth(H+.6,H+1.15,t);p.rotation.set(lerp(lerp(-1.9,.46,a),1.52,d),lerp(.7,0,a),lerp(lerp(.9,-.42,a),.5,d));chips.at(s,[.1,.55,.02])}};
});
const lbw=wk('lbw',k=>{
 const {T,H,o,g,M,P,ball,cut,move,tl,felt}=k,pd=P.pad(M);pd.position.set(-.03,0,.62);g.add(pd);const mats=new Set();pd.traverse(m=>{if(m.material){m.material=m.material.clone();m.material.transparent=true;mats.add(m.material)}});for(const m of mats)tl.to(m,{opacity:.16,duration:.5},H+.75).set(m,{depthWrite:false},H+.75);
 const A=[.12,.034,4.4],B=[-.03,.33,.74],D=[.004,.5,.03],ribbon=(a,b,c)=>{const q=[],n=26,s=[];for(let i=0;i<=n;i++){const u=i/n,x=lerp(a[0],b[0],u),y=lerp(a[1],b[1],u)+.05*Math.sin(u*Math.PI),z=lerp(a[2],b[2],u);q.push(x-.034,y,z,x+.034,y,z);if(i<n){const j=i*2;s.push(j,j+1,j+2,j+2,j+1,j+3)}}const G=new T.BufferGeometry();G.setAttribute('position',new T.Float32BufferAttribute(q,3));G.setIndex(s);const m=new T.Mesh(G,new T.MeshBasicMaterial({color:c,transparent:true,opacity:.82,side:T.DoubleSide,depthTest:false}));m.renderOrder=3;g.add(m);G.setDrawRange(0,0);return m};
 const r1=ribbon(A,B,new T.Color(.95,.72,.3)),r2=ribbon(B,D,new T.Color(1,.88,.6)),n=26*6,p={a:0,b:0};tl.to(p,{a:1,duration:.45,ease:'none'},H+.45).to(p,{b:1,duration:.55,ease:'power2.inOut'},H+.95);
 const hot=new T.MeshStandardMaterial({color:0xE2B866,metalness:.3,roughness:.4,emissive:0xFFB84A,emissiveIntensity:0});tl.to(hot,{emissiveIntensity:1.1,duration:.18},H+1.5).to(hot,{emissiveIntensity:.35,duration:1},H+1.8);o.stumps.forEach(s=>s.children.at(-1).material=hot);
 cut(0,{x:.36,y:1.06,z:6.1,tx:-.02,ty:.4,tz:0,fov:12.5});move(0,H,{z:5.8,y:1},'none');move(H+.3,1.5,{x:.1,y:.98,z:5.1,fov:12.5},'power2.inOut');move(H+2.1,1.5,{x:.35,y:.86,z:5.6,tx:0,ty:.86,tz:-.9,fov:31},'power3.inOut');
 return{title:H+2.85,lit:[0,.4,.5],size:1.2,update(t,s){r1.geometry.setDrawRange(0,Math.round(p.a*26)*6);r2.geometry.setDrawRange(0,Math.round(p.b*26)*6);
  const z=.74-24*s;let q;if(t<H)q=z>4.4?[.12,.034+(z-4.4)*.28,z]:[lerp(-.03,.12,(z-.74)/3.66),lerp(.33,.034,((z-.74)/3.66)**.8),z];else if(t<H+.95)q=B;else q=[lerp(B[0],D[0],p.b),lerp(B[1],D[1],p.b)+.05*Math.sin(p.b*Math.PI),lerp(B[2],D[2],p.b)];
  ball.position.set(...q);ball.squash(V(T,[0,0,1]),.4*(1-clamp(Math.abs(t-H)/.05)));ball.blur(t<H?new T.Vector3(0,0,-24*.016*(t<H-.42?1:.2)):new T.Vector3());ball.turn(-Math.min(s,0)*34,.4,.3);felt.at(t-H,[-.03,.33,.72]);pd.rotation.x=-.05*Math.exp(-Math.max(0,t-H)*7)*(t>H?1:0)}};
});
function caught(k){
 const {g,M,P,ball,T,st,cut,move,tl,C}=k,H=HIT.caught/1000,h=P.hands(M);g.add(h);const o=title(k,'CAUGHT','silver',{at:[0,1.5,-2.1],h:.72,max:3.3});enter.turn(k,o,H+.6,.85,.05);shine(k,H+.7,2.8);
 const felt=spray({n:40,kind:'felt',power:1,up:.5,dir:[0,1,.3],cone:1.3,life:.9});g.add(felt);
 const p=t=>{const s=H-t;return s>0?[.5*s*s*.4+.25*s,1.128+7.5*s-1.15*s*s,-3.2*s-.01]:[0,0,0]};
 cut(0,{x:-.12,y:.95,z:.62,tx:.02,ty:1.42,tz:-1,fov:44});move(0,H,{x:-.04,y:1.0,z:.58,ty:1.13,tz:0},'power1.in');move(H+.15,1.9,{x:.08,y:1.1,z:.98,tx:0,ty:1.3,tz:-.3,fov:46},'power2.inOut');
 return{dur:5.8,update(t){const s=t-H,dip=s>0?-.075*Math.sin(clamp(s/.34)*Math.PI)*Math.exp(-s*1.5)+.055*smooth(.45,1.1,s):-.05+.05*smooth(-.8,-.1,s),c=smooth(-.05,.07,s);h.position.set(0,1+dip,0);h.left.rotation.set(-.1,0,lerp(.2,-.1,c));h.right.rotation.set(-.1,0,lerp(-.2,.1,c));h.left.position.x=lerp(-.022,.006,c);h.right.position.x=lerp(.022,-.006,c);
  const q=p(t);if(s>0){q[0]=0;q[1]=1.122+dip;q[2]=.028}ball.position.set(...q);ball.squash(V(T,[0,1,.2]),.3*(1-clamp(Math.abs(s)/.06)));ball.blur(s<0?speed(T,p,t):new T.Vector3());ball.turn(-Math.min(s,0)*13,.5,.3+Math.min(s,0)*4);felt.at(s,[0,1.12,.03]);st.light([0,1.1,0],.6,{key:1.7,a:5,b:4.4})}};
}
const other=wk('other',k=>{const {H,o,cut,move,ball}=k;cut(0,{x:-1.1,y:.2,z:2,tx:0,ty:.42,tz:0,fov:36});move(0,H+.9,{x:-.7,y:.24,z:1.8},'power1.out');end(k,H+.8,2);return{title:H+.9,update(){ball.position.set(-.42,.034,.34);ball.press.scale.setScalar(1);ball.turn(.4,.6,.2)}}});

/* ---------- landmarks: metal, light and one clear idea each ---------- */
/* a dark podium with its own light, used wherever the subject is an object rather than a piece of play */
function podium(k,{grass=true}={}){const {T,M,g,st}=k,o=new T.Group(),a=new T.Mesh(new T.CylinderGeometry(2.1,2.25,.16,96),M.black),b=new T.Mesh(new T.TorusGeometry(2.12,.018,8,140),M.goldEdge);a.position.y=.08;b.rotation.x=Math.PI/2;b.position.y=.16;a.receiveShadow=true;o.add(a,b);g.add(o);st.ball.visible=false;return o}
const bats=(k,y,z,s=1)=>[-1,1].map(d=>{const b=k.P.bat(k.M),p=new k.T.Group();b.position.y=.43;p.add(b);p.position.set(0,y,z);p.scale.setScalar(s);p.userData.d=d;k.g.add(p);return p});
function hatTrick(k){
 const {g,M,P,ball,T,st,cut,move}=k,H=HIT.hattrick.map(x=>x/1000),W=[-.62,0,.62].map(x=>{const o=P.wicket(M);o.position.set(x,0,0);g.add(o);return{o,f:fall(k,o,{mid:1,lean:[.2,0,.26]}),x}}),C3=H.map((_,i)=>{const s=spray({n:46,kind:'wood',power:2.4,up:1.4,dir:[0,.6,-1],cone:1.4,life:1,seed:i+2});g.add(s);return s});
 const o=title(k,'HAT-TRICK','gold',{at:[0,.92,-1.6],h:.95,max:5});enter.slam(k,o,H[2]+.35,.4,.045,3);shine(k,H[2]+.7,2.8);
 cut(0,{x:-1.7,y:.3,z:1.9,tx:-.5,ty:.4,tz:0,fov:38});move(0,H[2]+.1,{x:1.1,z:2.3,tx:.3},'sine.inOut');move(H[2]+.1,1.6,{x:.25,y:.62,z:3.4,tx:0,ty:.86,tz:-.8,fov:43},'power3.inOut');
 return{dur:6,update(t){st.light([0,.45,.1],1.4,{key:3,a:3.6,b:2.8});let n=H.findIndex(h=>t<h+.22);if(n<0)n=2;W.forEach((w,i)=>{w.f((t-H[i])*.55);C3[i].at((t-H[i])*.7,[w.x,.42,0])});const s=t-H[n],f=u=>u<0?[W[n].x,.41+Math.abs(u)*.5,.055-22*u]:[W[n].x-.4*u,Math.max(.034,.41+1.2*u-4.9*u*u),.055+1.6*u];ball.position.set(...f(s));ball.blur(speed(T,f,s));ball.squash(V(T,[0,0,1]),.4*(1-clamp(Math.abs(s)/.04)));ball.turn(-s*30,.3,.3)}};
}
function duck(k){
 const {g,M,T,st,cut,move,tl}=k;podium(k);const o=title(k,'0','gold',{at:[0,.17,0],h:1.75,depth:.34}),n=title(k,'GOLDEN DUCK','silver',{at:[0,.62,-2.4],h:1.1,max:6.1});
 tl.fromTo(o.rotation,{y:-9.5},{y:0,duration:2.1,ease:'power3.out'},.35).fromTo(o.position,{y:-2},{y:.17,duration:.9,ease:'power3.out'},.35).to(o.scale,{x:.62,y:.62,z:.62,duration:.9,ease:'power3.inOut'},2).to(o.position,{y:.17,z:.7,duration:.9,ease:'power3.inOut'},2);enter.rise(k,n,2.25,.8,.05);tl.to(n.position,{y:1.02,duration:.9,ease:'power3.inOut'},2.2);shine(k,2.3,2.4);
 cut(0,{x:-1.4,y:.75,z:5.2,tx:0,ty:.95,tz:0,fov:32});move(0,5,{x:.7,y:.95,z:5.5,ty:1.02},'sine.inOut');return{dur:5,update(){st.light([0,.9,0],1.6,{key:2.6,a:5,b:4.5})}};
}
function maiden(k){
 const {g,T,st,cut,move,tl,M}=k;const B=[...Array(6)].map((_,i)=>{const b=i?new st.ball.constructor({r:.034,fuzz:Math.min(10,st.q.fuzz)}):st.ball;if(i)g.add(b);return b}),o=title(k,'MAIDEN','silver',{at:[0,.07,-.86],h:.42,max:2.5});enter.rise(k,o,2.2,.8,.06);shine(k,2.3,2.6);
 cut(0,{x:-.62,y:.1,z:.72,tx:-.2,ty:.05,tz:0,fov:36});move(0,1.9,{x:.1,y:.13,z:.9,tx:.05},'sine.inOut');move(1.7,1.2,{x:.12,y:.2,z:1.42,tx:0,ty:.2,tz:-.3,fov:40},'power3.inOut');
 return{dur:5.4,update(t){st.light([0,.1,0],.55,{key:3});B.forEach((b,i)=>{const s=clamp((t-.12-i*.2)/.75),e=1-(1-s)**3,x=-.375+i*.15;b.visible=s>0;b.position.set(x,.034,1.6*(1-e));b.turn(-(1-e)*1.6/.034*-1+.5+i*.9,.4+i*.5,.2);b.press.scale.setScalar(1);b.blur(new T.Vector3(0,0,-.06*(1-s)**2))})},done(){B.slice(1).forEach(b=>b.traverse(m=>m.geometry?.dispose()))}};
}
const landmark=(num,style='gold')=>k=>{
 const {g,M,P,T,st,cut,move,tl,data,V:v}=k,N=String(num||data.count||50);podium(k);const o=title(k,N,style,{at:[0,.17,0],h:1.62,max:3.6,depth:.4}),b=bats(k,.62,-.62,2.9),lf=leaf({n:N>=100?190:110,w:7,h:4.6,d:3.4});g.add(lf);
 o.letters.forEach((l,i)=>tl.fromTo(l.rotation,{y:Math.PI*2.5},{y:0,duration:1.5,ease:'expo.out'},.5+i*.14).fromTo(l.scale,{x:.001,y:.001,z:.001},{x:1,y:1,z:1,duration:.5,ease:'power3.out'},.5+i*.14));
 b.forEach(p=>tl.fromTo(p.rotation,{z:p.userData.d*2.9},{z:p.userData.d*.86,duration:1.1,ease:'power3.out'},.95).fromTo(p.position,{y:-1.6},{y:1.32,duration:1.1,ease:'power3.out'},.95));tl.fromTo(v,{exp:.35},{exp:1.12,duration:1,ease:'power2.out'},.35);shine(k,1.3,3.4,-1.6,1.4);
 cut(0,{x:-2.6,y:.5,z:4.3,tx:0,ty:1,tz:0,fov:35});move(0,2.2,{x:-.6,y:.7,z:5.2},'power2.out');move(2,4,{x:.8,y:.95,z:5.35},'sine.inOut');return{dur:6,update(t){st.light([0,1,0],1.7,{key:2.8,a:5.5,b:4.6});lf.at(t,[0,.1,-.2],smooth(1.3,2,t))}};
};
function partnership(k){
 const {g,M,T,st,cut,move,tl,data}=k,N=String(data.count||50);podium(k);const o=title(k,N,'silver',{at:[0,.17,.15],h:1.25,max:3.2,depth:.36}),b=bats(k,1.2,-.5,2.8);
 b.forEach(p=>tl.fromTo(p.position,{x:-p.userData.d*4.6},{x:0,duration:.95,ease:'power3.in'},.35).fromTo(p.rotation,{z:p.userData.d*1.7},{z:p.userData.d*.72,duration:.95,ease:'power2.in'},.35).to(p.rotation,{z:p.userData.d*.82,duration:.5,ease:'elastic.out(1,.4)'},1.3));const sp=spray({n:70,kind:'spark',power:4,up:1.2,dir:[0,1,.4],cone:2,life:.8,size:1.4});g.add(sp);
 o.letters.forEach((l,i)=>tl.fromTo(l.position,{y:-1.5},{y:0,duration:.8,ease:'expo.out'},1.35+i*.1));shine(k,1.4,3);
 cut(0,{x:1.6,y:.8,z:5,tx:0,ty:1,tz:0,fov:35});move(0,5,{x:-.6,y:.95,z:5.3},'sine.inOut');return{dur:5.2,update(t){st.light([0,1,0],1.7,{key:2.7,a:5,b:4.4});sp.at(t-1.3,[0,1.5,-.35])}};
}
function lastOver(k){
 const {g,T,st,cut,move,tl,ball,M,P}=k,o=title(k,'LAST OVER','silver',{at:[0,.05,-.95],h:.36,max:2.3}),w=P.wicket(M);w.position.set(.0,0,-2.4);g.add(w);enter.rise(k,o,1.05,.8,.05);shine(k,1.2,2.6);
 cut(0,{x:.13,y:.05,z:.24,tx:0,ty:.04,tz:0,fov:30});move(0,1,{x:.16,y:.055,z:.3},'none');move(.9,1.3,{x:.18,y:.2,z:1.5,tx:0,ty:.2,tz:-.35,fov:40},'power3.inOut');tl.fromTo(k.V,{exp:.3},{exp:1.12,duration:1.3},.1);
 return{dur:4.6,update(t){ball.position.set(0,.034,0);ball.turn(.3,.4+t*1.1,.1);st.light([0,.08,0],.5,{key:2.4,a:4.6,b:4})}};
}
/* two crests, one light: the face-off, a tie, a super over */
const medal=(k,c,x)=>{const o=k.P.crest(k.M,c||{initials:'?',color:'#1b2b4d'});o.position.set(x,1.35,0);o.scale.setScalar(.72);k.g.add(o);return o};
/* The match opening, cut like a television title: the lights come on bank by bank, the ball comes down the strip, stumps fly, a bat swings through,
   both sides are slammed on to the screen, and then they meet. Its times sit on a beat of .6 s that the music (audio/opening.mp3) keeps. */
const nameOf=(d,x)=>{const w=String(d?.name||'').toUpperCase().replace(/[^A-Z0-9\-+&/.'! ]/g,' ').replace(/-(?= |$)/g,' ').trim().split(/\s+/).filter(Boolean);if(!w.length)return d?.initials||x;const t=w.join(' ');if(t.length<11||w.length<2)return t;let b=1,m=1e9;for(let i=1;i<w.length;i++){const n=Math.max(w.slice(0,i).join(' ').length,w.slice(i).join(' ').length);if(n<m){m=n;b=i}}return w.slice(0,b).join(' ')+'|'+w.slice(b).join(' ')};
function face(k){
 const {g,T,st,cut,move,tl,data,V:v,M,P,ball,C}=k,O=HIT.open,s=x=>x/1000,LAMP=O.lamps.map(s),RUN=s(O.run),HS=s(O.stumps),HB=s(O.bat),A=s(O.a),B=s(O.b),X=s(O.clash);
 const part=()=>{const o=new T.Group();g.add(o);return o},S1=part(),S3=part(),S4=part(),SA=part(),SB=part(),SX=part(),tint=d=>new T.Color().setHSL((d?.hue??215)/360,.75,.56);
 /* 1: the stumps against the dark */
 const w1=P.wicket(M);S1.add(w1);
 /* 3: stumps hit; the pieces come at the camera */
 const w3=P.wicket(M),f3=fall(k,w3,{mid:1,lean:[.2,0,.26]}),wood=spray({n:120,kind:'wood',power:4.2,up:1.6,dir:[0,.5,-1],cone:1.3,life:1.1,seed:12}),spk=spray({n:130,kind:'spark',power:5,up:1.4,dir:[0,.4,-1],cone:1.7,life:.8,size:1.3,seed:4});S3.add(w3,wood,spk);
 const in3=u=>u<0?[0,.41-u*.5,.055-22*u]:[-.5*u,.41+1.1*u-2.6*u*u,.055-3.1*u];
 /* 4: the bat goes through it */
 const bat=P.bat(M),pv=new T.Group();pv.position.set(.16,1.1,0);bat.position.y=.13;pv.add(bat);S4.add(pv);const felt=spray({n:70,kind:'felt',power:3,up:.8,dir:[0,.4,1],cone:1.3,life:.8}),sp4=spray({n:54,kind:'spark',power:6,up:1,dir:[-.3,.2,1],cone:1.8,life:.5,size:1,seed:9});S4.add(felt,sp4);
 const in4=t=>t<HB?[.02,lerp(.78,.42,clamp((t-RUN)/(HB-RUN))),.085+(HB-t)*18]:[.02-1.5*(t-HB),.42-.2*(t-HB),.085+6.1*(t-HB)];
 /* 5, 6: one side, its name in metal, flames either side, searchlights in its colour */
 const side=(G,d,at,m)=>{const c=P.crest(M,d||{initials:'?',color:'#1b2b4d'}),n=nameOf(d,'HOME'),two=n.includes('|'),o=title(k,n,'gold',{at:[0,two?.3:.42,.35],h:two?.5:.66,max:4.5,lead:1.2,depth:.34}),fl=pyro([[-2.75,.02,-.9],[2.75,.02,-.9]]),bm=beams([[-4.4,0,-7],[-2.2,0,-8],[2.2,0,-8],[4.4,0,-7]],{color:tint(d),power:.42}),sp=spray({n:150,kind:'spark',power:6,up:2,dir:[0,.6,1],cone:2.4,life:.9,size:1.7,seed:at*10|0});
  G.add(c,o,fl,bm,sp);c.scale.setScalar(.92);tl.fromTo(c.position,{x:m*1.2,y:3.4,z:7},{x:0,y:2.28,z:0,duration:.3,ease:'power3.in'},at-.3).fromTo(c.rotation,{y:m*2.6,z:m*.5},{y:0,z:0,duration:.3,ease:'power2.in'},at-.3).to(c.position,{z:-.22,duration:.06},at).to(c.position,{z:0,duration:.4},at+.06).to(c.rotation,{y:m*-.3,duration:1.8,ease:'none'},at+.1);
  o.letters.forEach((l,i)=>{const t=at+.12+i*.028;tl.fromTo(l.position,{z:6,y:1.2},{z:0,y:0,duration:.26,ease:'power4.in'},t).fromTo(l.scale,{x:.001,y:.001,z:.001},{x:1,y:1,z:1,duration:.02},t)});shine(k,at+.45,1.4,m*-1.6,m*1.2);
  return t=>{fl.at(t-at,st.h);bm.at(t,(i,u)=>[-.42+.1*Math.sin(u*2.1+i),(i-1.5)*-.2+.2*Math.sin(u*1.9+i*1.7)]);sp.at(t-at,[0,2.2,.2])}};
 const upA=side(SA,data.a,A,-1),upB=side(SB,data.b,B,1);
 /* 7: they meet */
 k.g=SX;podium(k);k.g=g;const mk=d=>{const o=P.crest(M,d||{initials:'?',color:'#1b2b4d'});SX.add(o);return o},a=mk(data.a),b=mk(data.b),vs=title(k,'VS','gold',{at:[0,.86,.1],h:1,depth:.36}),x1=spray({n:300,kind:'spark',power:9,up:2,dir:[0,.5,1],cone:2.7,life:1.2,size:2.1,seed:5}),x2=spray({n:120,kind:'gold',power:6,up:3.4,dir:[0,1,.2],cone:1.2,life:2.4,size:2}),flX=pyro([[-3.6,.02,-1.6],[-2.5,.02,-2.1],[2.5,.02,-2.1],[3.6,.02,-1.6]],{h:4,on:1.1}),bX=beams([[-6,0,-7],[-3.6,0,-8.4],[-1.2,0,-9],[1.2,0,-9],[3.6,0,-8.4],[6,0,-7]],{power:.34});SX.add(vs,x1,x2,flX,bX);
 for(const [o,d] of [[a,-1],[b,1]]){o.scale.setScalar(.86);tl.fromTo(o.position,{x:d*8.4,y:1.6},{x:d*2.5,duration:.55,ease:'power3.out'},X-1.2).fromTo(o.rotation,{y:d*3,z:0},{y:d*.5,z:d*-.14,duration:.55,ease:'power3.out'},X-1.2).to(o.position,{x:d*3.1,duration:.35,ease:'sine.inOut'},X-.65).to(o.position,{x:d*.84,duration:.28,ease:'power4.in'},X-.28).to(o.rotation,{y:0,z:0,duration:.28,ease:'power3.in'},X-.28).to(o.position,{x:d*2.35,y:1.62,duration:1.1,ease:'expo.out'},X+.02).to(o.rotation,{y:d*-.26,duration:1.3,ease:'power2.out'},X+.02)}
 tl.fromTo(vs.scale,{x:.001,y:.001,z:.001},{x:vs.size,y:vs.size,z:vs.size,duration:.36,ease:'back.out(2.4)'},X+.14).fromTo(vs.position,{z:3.4},{z:.1,duration:.34,ease:'power3.in'},X+.14);shine(k,X+.5,4,-1.4,1.3);
 /* cameras */
 const A2=LAMP[2];cut(0,{x:.42,y:.13,z:-1.25,tx:-.1,ty:.95,tz:4,fov:46,roll:.05});move(0,A2,{x:.12,y:.2,z:-1.5,tx:0,roll:-.02},'none');
 cut(A2,{x:-16,y:30,z:-74,tx:0,ty:4,tz:10,fov:52,roll:-.12});move(A2,RUN-A2,{x:0,y:2.2,z:-9,tx:0,ty:1,tz:8,roll:0},'power2.in');
 cut(RUN,{x:-.3,y:.2,z:16,tx:0,ty:.3,tz:18,fov:58,roll:.1});
 cut(HS-.12,{x:.34,y:.26,z:-1.55,tx:0,ty:.47,tz:.1,fov:44,roll:-.06});move(HS,1.2,{x:.16,z:-1.9,y:.34,roll:.02},'power2.out');
 cut(HB-.6,{x:-.75,y:.3,z:1.75,tx:.06,ty:.62,tz:0,fov:40,roll:-.05});move(HB-.6,.6,{x:-.6,z:1.6},'none');move(HB,.6,{x:-.42,y:.24,z:1.86,ty:.7},'power2.out');
 for(const [t,m] of [[A,-1],[B,1]]){cut(t-.3,{x:m*1.7,y:.42,z:7.2,tx:0,ty:1.62,tz:0,fov:36,roll:m*.05});move(t-.3,.3,{z:6.9},'none');move(t,1.6,{x:m*-.3,y:.6,z:6.3,roll:m*-.015},'power1.out')}
 cut(X-1.2,{x:0,y:.5,z:8.3,tx:0,ty:1.5,tz:0,fov:32,roll:0});move(X-1.2,1.2,{z:7.2,y:.7},'power1.in');move(X,1.2,{y:1,z:7.9,ty:1.32},'expo.out');move(X+1.2,4.2,{x:-.6,z:7.2,y:1.2},'sine.inOut');
 /* exposure: black, up with the lights, and a flash on each blow */
 tl.fromTo(v,{exp:.9},{exp:1.12,duration:.1},0);for(const t of [HS,HB,A,B,X])tl.fromTo(v,{exp:t===X?3.4:2.3},{exp:1.12,duration:.32,ease:'power2.out',immediateRender:false},t);
 const blows=[...LAMP.map(t=>[t,.012]),[HS,.05],[HB,.05],[A,.11],[B,.11],[X,.2]],dark={key:0,a:0,b:0};
 return{dur:17.6,update(t){
  const i=t<RUN?0:t<HS-.12?1:t<HB-.6?2:t<A-.3?3:t<B-.3?4:t<X-1.2?5:6;[S1,null,S3,S4,SA,SB,SX].forEach((o,n)=>{if(o)o.visible=n===i});ball.visible=i>0&&i<4;ball.scale.setScalar(1);ball.press.scale.setScalar(1);vs.visible=t>X+.13;
  let jx=0,jy=0;for(const [h,p] of blows){const u=t-h;if(u>0&&u<.7){const e=p*Math.exp(-u*7);jx+=e*Math.sin(u*71);jy+=e*Math.cos(u*83)}}st.jolt=[jx,jy];
  const bank=[LAMP[2],LAMP[0],LAMP[1],LAMP[2],LAMP[3],LAMP[4],LAMP[4],LAMP[3]],lit=n=>{const u=t-bank[n];return u<0?0:Math.min(1,u<.09?1:u<.15?.35:.55+.45*clamp((u-.15)/.2))};st.arena.power(lit);
  const on=[0,1,2,3,4,5,6,7].reduce((q,n)=>q+lit(n),0)/8;v.envK=lerp(.03,i>3?.62:.8,on);st.rimA.color.set(0xb7ccff);st.arena.shade(i>3?.22:.6);
  if(i===0){t<LAMP[2]?st.light([0,.4,0],1,{key:.05,a:4*lit(1),b:4*lit(2),from:[-1,3,-2]}):st.light([0,0,0],6,{key:2.4*on,a:3*on,b:3*on});st.rimA.position.set(43,54,103);st.rimB.position.set(-43,54,103);if(t<LAMP[2]){st.field.pool.value.set(0,0,.2+2*on,2+22*on)}else st.field.pool.value.set(0,8,10+30*on,20+60*on)}
  else if(i===1){const u=(t-RUN)/(HS-.12-RUN),f=q=>{const e=(q-RUN)/(HS-.12-RUN);return[.02,.2+.12*Math.sin(e*Math.PI),lerp(19,1.4,e)]},p=f(t);ball.position.set(...p);ball.blur(speed(T,f,t).multiplyScalar(.2),.8);ball.turn(t*15,.5+t*.7,.3);Object.assign(C,{x:lerp(-.2,.1,u),y:p[1]+lerp(-.07,.03,u),z:p[2]-lerp(.36,.17,smooth(0,1,u)),tx:p[0]+.03,ty:p[1]+.03,tz:p[2]+.2,fov:58,roll:lerp(.16,-.1,u)});st.light(p,1,{key:3.2,a:5,b:4,from:[-2,3,-2.6]})}
  else if(i===2){const q=t-HS,u=q<.05?q:.05+(q-.05)*.3;f3(u);wood.at(u*1.2,[0,.42,0]);spk.at(u*1.5,[0,.42,0]);ball.position.set(...in3(u));ball.blur(speed(T,in3,u).multiplyScalar(q<0?1:.25));ball.squash(V(T,[0,0,1]),.45*(1-clamp(Math.abs(q)/.05)));ball.turn(-u*30,.3,.3);st.light([0,.45,-.2],1.2,{key:2.6,a:6,b:5,from:[-1.6,2.6,-2.8]});st.rimA.position.set(3,2.6,4);st.rimB.position.set(-3,1.8,4)}
  else if(i===3){const q=t-HB,u=HB+(q<.04?q:.04+(q-.04)*.3);pv.rotation.set(-(u<HB?lerp(-1.9,.1,clamp((u-HB+.55)/.55)**2.3):lerp(.1,2.2,1-(1-clamp((u-HB)/.34))**2)),0,.16);const p=in4(u);ball.position.set(...p);ball.squash(V(T,[0,.5,1]),.5*(1-clamp(Math.abs(q)/.06)));ball.blur(speed(T,in4,u).multiplyScalar(q<0?1:.35));ball.turn(-u*14,.4,.2);felt.at((u-HB)*1.4,[.02,.42,.1]);sp4.at((u-HB)*1.8,[.02,.42,.1]);st.light([0,.5,.2],1.1,{key:3,a:6,b:5})}
  else if(i<6){const d=i===4?data.a:data.b,at=i===4?A:B;(i===4?upA:upB)(t);st.light([0,1.5,0],2.1,{key:2.4,a:6,b:5});st.rimA.color.copy(tint(d)).lerp(new T.Color(1,1,1),.25);st.field.pool.value.set(0,-1,2.4,13+10*clamp(1-(t-at)*1.2))}
  else{st.light([0,1.3,0],2.3,{key:2.5,a:6,b:5.4});x1.at(t-X,[0,1.6,.2]);x2.at(t-X-.05,[0,.9,0]);flX.at(t-X-.05,st.h);bX.at(t,(n,u)=>[-.4+.12*Math.sin(u*1.7+n),(n-2.5)*-.16+.18*Math.sin(u*1.5+n*1.3)]);st.field.pool.value.set(0,-1,3,17)}
 }};
}
const duo=(text,style,dur)=>k=>{
 const {st,cut,move,tl,data}=k;podium(k);const a=medal(k,data.a,-2.12),b=medal(k,data.b,2.12),o=title(k,text,style,{at:[0,text.includes('|')?.92:1.12,-.1],h:.6,max:2.45,lead:1.3});for(const [m,d] of [[a,-1],[b,1]]){tl.fromTo(m.position,{y:4.6},{y:1.45,duration:.9,ease:'bounce.out'},.35+(d>0?.14:0)).fromTo(m.rotation,{y:d*4},{y:d*-.25,duration:1.3,ease:'power3.out'},.35)}
 enter.slam(k,o,1.25,.4,.05,3);shine(k,1.6,3);cut(0,{x:0,y:.6,z:7.4,tx:0,ty:1.3,tz:0,fov:30});move(0,dur,{x:.4,y:1.05,z:6.9,ty:1.12},'power2.out');return{dur,update(){st.light([0,1.2,0],2.1,{key:2.7,a:5,b:4.5})}};
};
function innings(k){
 const {st,cut,move,data,V:v,tl,g}=k;st.ball.visible=false;const n=data.count?title(k,String(data.count),'gold',{at:[0,.2,-30],h:7.4,max:20}):null,o=title(k,data.count?'TARGET':'INNINGS BREAK','silver',{at:[0,data.count?8.6:2.4,-30],h:data.count?2.3:3.4,max:22});enter.rise(k,o,1.6,.9,.05);if(n)enter.rise(k,n,1.85,1,.14);shine(k,2,3.4);
 cut(0,{x:34,y:30,z:26,tx:0,ty:4,tz:-14,fov:48});move(0,2.6,{x:-1.6,y:2.1,z:-6.5,tx:0,ty:5.1,tz:-30,fov:46},'power3.inOut');move(2.6,4,{x:1.4,z:-7.6},'sine.inOut');return{dur:6.4,update(){st.light([0,4,-28],7,{key:3,a:4,b:3});st.field.pool.value.set(0,-22,30,72)}};
}
function victory(k){
 const {st,cut,move,data,V:v,tl,g}=k;podium(k);const m=medal(k,data.a,0),o=title(k,'VICTORY','gold',{at:[0,.42,1],h:.72,max:3.7}),lf=leaf({n:260,w:8,h:5.4,d:4,size:1.8}),sp=spray({n:160,kind:'gold',power:6.5,up:5,dir:[0,1,.2],cone:.8,life:2.6,size:2.2});g.add(lf,sp);m.position.set(0,2.2,-.3);
 tl.fromTo(m.position,{y:-1.4},{y:2.2,duration:1.2,ease:'power3.out'},.4).fromTo(m.rotation,{y:-Math.PI*4},{y:0,duration:2,ease:'power3.out'},.4).fromTo(m.scale,{x:.5,y:.5,z:.5},{x:.98,y:.98,z:.98,duration:1.2,ease:'power3.out'},.4);enter.slam(k,o,1.45,.42,.07,3);tl.fromTo(v,{exp:.3},{exp:1.15,duration:1.1},.25);shine(k,1.9,4.2,-1.6,1.5);
 cut(0,{x:-2.4,y:.5,z:5.4,tx:0,ty:1.5,tz:0,fov:36});move(0,2,{x:-.5,y:.95,z:6.3,ty:1.5},'power2.out');move(2,6,{x:.9,y:1.3,z:6.1},'sine.inOut');return{dur:8,update(t){st.light([0,1.4,0],2,{key:2.9,a:5.5,b:4.8});lf.at(t,[0,.1,-.4],smooth(1.6,2.6,t));sp.at(t-1.5,[0,.25,-.2])}};
}
function champion(k){
 const {st,cut,move,data,V:v,tl,g,P,M,T}=k;podium(k);const c=P.trophy(M);c.scale.setScalar(2.15);c.position.y=.16;g.add(c);const m=medal(k,data.a,0);m.scale.setScalar(.42);const o=title(k,'CHAMPIONS','gold',{at:[0,.2,1.5],h:.6,max:3.9}),lf=leaf({n:320,w:9,h:6,d:4.4,size:1.9});g.add(lf);
 tl.fromTo(v,{exp:.05,env:-2.6},{exp:.5,duration:1.6,ease:'power1.in'},.1).to(v,{exp:1.15,duration:.25,ease:'power4.in'},1.95).to(v,{env:1.6,duration:7,ease:'sine.inOut'},1.7);tl.fromTo(c.rotation,{y:-2.4},{y:.12,duration:9,ease:'power2.out'},0).fromTo(m.position,{x:0,y:1.05,z:-1.2},{x:1.62,y:1.55,z:-.1,duration:1.2,ease:'power3.out'},3.3).fromTo(m.rotation,{y:5},{y:-.32,duration:1.6,ease:'power3.out'},3.3);enter.rise(k,o,2.55,1,.07);
 cut(0,{x:.7,y:1.95,z:2,tx:0,ty:1.95,tz:0,fov:32});move(0,2.1,{x:-.5,y:.95,z:2.7,ty:1.3},'sine.inOut');move(2.1,1.6,{x:0,y:1.05,z:5.9,ty:1.16,tz:-.3,fov:35},'power3.inOut');move(3.7,6,{x:.7,z:5.6},'sine.inOut');return{dur:10,update(t){st.light([0,1.3,0],1.9,{key:2.7,a:6,b:5.4});lf.at(t,[0,.1,-.4],smooth(2.2,3.4,t));m.visible=t>3.3}};
}
function potm(k){
 const {st,cut,move,data,V:v,tl,g,P,M}=k;podium(k);const c=P.trophy(M);c.scale.setScalar(1.15);c.position.set(0,.16,.75);g.add(c);const o=title(k,'PLAYER OF|THE MATCH','silver',{at:[0,1.32,-1.5],h:.74,max:5.4,lead:1.24}),lf=leaf({n:120});g.add(lf);tl.fromTo(c.position,{y:-1.5},{y:.16,duration:1.1,ease:'power3.out'},.35).fromTo(c.rotation,{y:-6},{y:.25,duration:5.6,ease:'power3.out'},.35).fromTo(v,{exp:.3},{exp:1.12,duration:1},.25);enter.turn(k,o,1.1,.9,.035);shine(k,1.4,3.6);
 cut(0,{x:1.5,y:.9,z:4.4,tx:0,ty:1.15,tz:0,fov:36});move(0,6,{x:-.4,y:1.05,z:5.5,ty:1.34},'power2.out');return{dur:6.4,update(t){st.light([0,1.1,0],1.8,{key:2.7,a:5,b:4.6});lf.at(t,[0,.1,-.4],smooth(1.4,2.4,t))}};
}
function toss(k){
 const {st,cut,move,data,tl,g,P,M,T}=k,L=HIT.toss/1000;st.ball.visible=false;const c=P.crest(M,data.a||{initials:'H',color:'#1b2b4d'},{back:data.b||{initials:'T',color:'#5a1a2a'},coin:true}),q=new T.Group();c.scale.setScalar(.12);q.add(c);g.add(q);const o=title(k,'TOSS','gold',{at:[0,.06,-.86],h:.38,max:1.9}),d=spray({n:70,kind:'grass',power:1.1,up:.9,dir:[0,1,0],cone:1.4,life:.8,size:.8});g.add(d);enter.rise(k,o,L+.35,.8,.08);shine(k,L+.4,2.8);
 cut(0,{x:.1,y:.1,z:1.35,tx:0,ty:.5,tz:0,fov:40});move(0,L*.5,{ty:1.45},'power2.out');move(L*.5,L*.5,{ty:.16,y:.2},'power2.in');move(L,1.2,{x:.14,y:.27,z:1.42,ty:.23,tz:-.3},'power3.inOut');
 return{dur:5,update(t){const s=clamp(t/L),y=.014+Math.sin(s*Math.PI)*1.75,b=t>L?Math.abs(Math.sin((t-L)*13))*.05*Math.exp(-(t-L)*6):0;q.position.set(.02,y+b,.12);q.rotation.x=t<L?-Math.PI/2-(1-s)*Math.PI*12:-Math.PI/2+.32*Math.exp(-(t-L)*6)*Math.sin((t-L)*24);q.rotation.z=(1-s)*.4;st.light([0,y,0],.7,{key:3.6,a:4,b:3.6});d.at(t-L,[0,.01,.12])}};
}
/* quiet pictures behind a list of names */
function lineup(k){const {st,cut,move,data,tl,g,V:v}=k;const m=medal(k,data.a,0);m.scale.setScalar(1.18);m.position.set(-2.15,1.5,-.4);tl.fromTo(m.rotation,{y:-Math.PI*2.4},{y:.3,duration:1.9,ease:'power3.out'},.2).fromTo(m.position,{y:-1.6},{y:1.5,duration:1,ease:'power3.out'},.2);shine(k,1,6,-1.4,1.4);cut(0,{x:-1,y:.8,z:7,tx:0,ty:1.35,tz:0,fov:37});move(0,9,{x:.4,y:1.2,z:6.6},'sine.inOut');return{dur:9,update(){st.light([-1,1.2,0],2.1,{key:2.4,a:4.8,b:4.4})}}}
function countdown(k){
 const {st,cut,move,tl,data,V:v}=k,n=data.count||10;podium(k);const N=[...Array(n)].map((_,i)=>title(k,String(n-i),n-i<=3?'gold':'silver',{at:[0,.17,0],h:1.85,depth:.42}));N.forEach((o,i)=>{o.visible=false;tl.set(o,{visible:true},i).fromTo(o.rotation,{y:-1.25},{y:0,duration:.42,ease:'expo.out'},i).fromTo(o.scale,{x:.6,y:.6,z:.6},{x:1.85,y:1.85,z:1.85,duration:.36,ease:'back.out(1.6)'},i).to(o.rotation,{y:1.4,duration:.16,ease:'power3.in'},i+.84).set(o,{visible:false},i+1);tl.fromTo(v,{env:-.9},{env:.7,duration:.95,ease:'none'},i)});
 cut(0,{x:0,y:.8,z:5.4,tx:0,ty:1.1,tz:0,fov:35});move(0,n,{z:4.5},'none');return{dur:n,update(){st.light([0,1,0],1.7,{key:2.8,a:5.4,b:4.6})}};
}

/* ---------- the strip under the score: wide, no ball, free hit. Its picture is five times as wide as it is high ---------- */
const strip=5.3;
function wide(k){
 const {g,M,P,ball,T,st,cut,move,tl}=k,o=title(k,'WIDE','silver',{at:[-.88,.1,-.3],h:.42,max:1.6}),w=P.wicket(M);w.position.set(.62,0,-.3);w.scale.setScalar(.82);g.add(w);o.letters.forEach(l=>tl.fromTo(l.position,{x:0},{x:l.userData.x,duration:.75,ease:'back.out(1.5)'},.4));shine(k,.6,2);
 const ln=new T.Mesh(new T.BoxGeometry(.012,.62,.004),new T.MeshBasicMaterial({color:new T.Color(1,.76,.36).multiplyScalar(1.5)}));ln.position.set(1.08,.31,-.3);g.add(ln);tl.fromTo(ln.scale,{y:.001},{y:1,duration:.4},.35);
 const f=t=>[lerp(.95,1.5,clamp((t-.3)/.8)),lerp(.4,.3,clamp((t-.3)/.8)),lerp(2.4,-1.3,clamp((t-.3)/.8))];cut(0,{x:-0.16,y:.36,z:2.55,tx:-0.16,ty:.29,tz:-.3,fov:13.4});
 return{dur:2.9,wide:strip,update(t){const u=t<.95?t:.95+(t-.95)*.12;ball.position.set(...f(u));ball.scale.setScalar(1.5);ball.blur(speed(T,f,u).multiplyScalar(t<.95?1:.1));ball.turn(-u*26,.4,.3);ball.press.scale.setScalar(1);st.light([0,.3,0],1.2,{key:3,a:3.4,b:2.6})}};
}
function noBall(k){
 const {g,M,P,T,st,cut,tl}=k,H=HIT.nb/1000,o=title(k,'NO BALL','silver',{at:[-.74,.12,-.3],h:.36,max:1.75}),s=P.shoe(M);st.ball.visible=false;g.add(s);s.scale.setScalar(1.42);enter.turn(k,o,H-.15,.6,.03);shine(k,H,2);
 const ln=new T.Mesh(new T.BoxGeometry(.05,.006,1.6),M.white),hot=new T.Mesh(new T.PlaneGeometry(.34,.34),new T.MeshBasicMaterial({color:new T.Color(1,.12,.08).multiplyScalar(1.5),transparent:true,opacity:0,depthWrite:false}));ln.position.set(.93,.005,0);hot.rotation.x=-Math.PI/2;hot.position.set(1.14,.008,.05);g.add(ln,hot);tl.to(hot.material,{opacity:.85,duration:.08},H).to(hot.material,{opacity:.4,duration:.5},H+.2);
 tl.fromTo(s.position,{x:-.1,y:.5,z:.02},{x:1.12,y:0,z:.02,duration:H-.25,ease:'power2.in'},.25).fromTo(s.rotation,{z:.9},{z:0,duration:H-.25,ease:'power2.in'},.25);const d=spray({n:70,kind:'grass',power:1.3,up:.7,dir:[1,.7,0],cone:1.2,life:.8});g.add(d);cut(0,{x:-0.16,y:.42,z:2.55,tx:-0.16,ty:.25,tz:-.05,fov:13.4});
 return{dur:2.9,wide:strip,update(t){st.light([.2,.3,0],1.2,{key:3,a:3.4,b:2.6});d.at(t-H,[1.2,.02,.05])}};
}
function freeHit(k){
 const {g,M,P,ball,T,st,cut,tl}=k,H=HIT.fh/1000,o=title(k,'FREE HIT','gold',{at:[-.72,.12,-.3],h:.36,max:1.8}),b=P.bat(M),p=new T.Group();b.position.y=.12;b.scale.setScalar(.8);p.add(b);p.position.set(1.02,.63,-.1);g.add(p);enter.slam(k,o,.35,.35,.045,2);shine(k,.8,2.4);
 cut(0,{x:-0.16,y:.36,z:2.55,tx:-0.16,ty:.29,tz:-.1,fov:13.4});const f=t=>t<H?[lerp(2.3,1.24,t/H),lerp(.5,.16,t/H),.02]:[1.24+4.2*(t-H),.16+1.9*(t-H),.02],sp=spray({n:40,kind:'felt',power:1.6,up:.7,dir:[1,.6,.3],cone:1,life:.7,size:1.4});g.add(sp);
 return{dur:3.3,wide:strip,update(t){const a=t<H?lerp(-1.5,.2,clamp((t-.5)/(H-.5))**2.3):lerp(.2,1.7,1-(1-clamp((t-H)/.4))**2);p.rotation.set(0,0,a);b.rotation.y=Math.PI/2;ball.scale.setScalar(1.4);ball.position.set(...f(t));ball.squash(V(T,[1,.4,0]),.4*(1-clamp(Math.abs(t-H)/.05)));ball.blur(speed(T,f,t));ball.turn(0,.3,-t*16);sp.at(t-H,[1.24,.16,.02]);st.light([0,.3,0],1.2,{key:3,a:3.6,b:2.8})}};
}

export const SCENES={four,six,bowled,caught,lbw,run_out:runOut,stumped,hit_wicket:hitWicket,other,hattrick:hatTrick,duck,maiden,fifty:landmark(50),hundred:landmark(100),partnership,lastover:lastOver,superover:duo('SUPER|OVER','gold',5.4),tie:duo('MATCH|TIED','silver',7),
 innings,victory,champion,potm,toss,lineup,countdown,face,wide,nb:noBall,fh:freeHit};
