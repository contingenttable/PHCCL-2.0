/* The ground at night: turf with real blades near the camera, the strip and its creases, stands with a crowd, floodlights, and the loose stuff that flies. */
import * as THREE from 'three';
import {seeded,texture,PAL} from './kit.js';

const glowTex=()=>texture(128,128,(g,w)=>{const d=g.createImageData(w,w);for(let y=0;y<w;y++)for(let x=0;x<w;x++){const r=Math.hypot(x-w/2+.5,y-w/2+.5)/(w/2),v=Math.max(0,1-r),i=(y*w+x)*4;d.data[i]=d.data[i+1]=d.data[i+2]=255;d.data[i+3]=255*(v**3*.55+v**14*.45)}g.putImageData(d,0,0)});

export function stadium(M,{crowd=9000}={}){
 const o=new THREE.Group(),r=seeded(11);
 const sky=new THREE.Mesh(new THREE.SphereGeometry(300,32,20),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,vertexShader:'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec3 p;void main(){float h=clamp(p.y,0.,1.);vec3 c=mix(vec3(.030,.055,.125),vec3(.0035,.0055,.014),pow(h,.42));gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'}));o.add(sky);
 /* two tiers of stands */
 const prof=[[70,0],[70,1.6],[71,1.6],[92,12.5],[92,15],[94,15],[112,27],[112,31],[116,33]].map(([x,y])=>new THREE.Vector2(x,y));
 const seats=new THREE.MeshStandardMaterial({color:0x070C17,roughness:1,side:THREE.DoubleSide,envMapIntensity:.08});o.add(new THREE.Mesh(new THREE.LatheGeometry(prof,96),seats));
 const roof=new THREE.Mesh(new THREE.LatheGeometry([[90,34],[118,38],[119,35]].map(([x,y])=>new THREE.Vector2(x,y)),96),new THREE.MeshStandardMaterial({color:0x080D18,roughness:.7,metalness:.4,side:THREE.DoubleSide}));o.add(roof);
 const rim=new THREE.Mesh(new THREE.TorusGeometry(90,.16,6,160),new THREE.MeshBasicMaterial({color:new THREE.Color(PAL.gold).multiplyScalar(.75)}));rim.rotation.x=Math.PI/2;rim.position.y=34;o.add(rim);
 if(crowd){const p=new Float32Array(crowd*3),c=new Float32Array(crowd*3),pal=[[.55,.5,.44],[.2,.3,.55],[.6,.47,.22],[.35,.38,.45],[.5,.5,.55],[.16,.2,.32]];
  for(let i=0;i<crowd;i++){const a=r()*Math.PI*2,up=r()<.55,row=Math.floor(r()*(up?17:15))/(up?17:15),R=up?95+row*16.5:72+row*19.5,y=(up?15.6+row*11:2.4+row*10)+.5;p.set([Math.cos(a)*R,y,Math.sin(a)*R],i*3);const k=pal[Math.floor(r()*6)],b=r()<.012?5:.16+r()*.34;c.set(b>1?[4,4,3.4]:k.map(v=>v*b*1.5),i*3)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('color',new THREE.BufferAttribute(c,3));o.add(o.crowd=new THREE.Points(g,new THREE.PointsMaterial({size:.6,vertexColors:true,sizeAttenuation:true})))}
 /* boards round the boundary */
 const bt=texture(2048,64,(g,w,h)=>{g.fillStyle='#0B1428';g.fillRect(0,0,w,h);g.fillStyle='#E2B866';g.fillRect(0,0,w,3);g.fillRect(0,h-3,w,3);g.font='800 38px Manrope,sans-serif';g.textBaseline='middle';for(let i=0;i<4;i++){g.fillStyle='#F0D9A8';g.fillText('PHCCL',60+i*512,34);g.fillStyle='#8FA0BE';g.font='700 25px Manrope,sans-serif';g.fillText('Patna High Court Cricket',215+i*512,34);g.font='800 38px Manrope,sans-serif'}},{repeat:1});bt.repeat.set(-9,1);
 const boards=new THREE.Mesh(new THREE.CylinderGeometry(66,66,1.05,128,1,true),new THREE.MeshBasicMaterial({map:bt,side:THREE.BackSide,color:0x9a9a9a}));boards.position.y=.55;o.add(boards);
 /* floodlights: eight masts, each a bank of lamps with its bloom painted on */
 const N=8,lampG=new THREE.CircleGeometry(.62,14),lamps=new THREE.InstancedMesh(lampG,new THREE.MeshBasicMaterial({color:new THREE.Color(1,.97,.9).multiplyScalar(3.2),side:THREE.DoubleSide}),N*24),q=new THREE.Object3D(),t=glowTex(),halo=[];let n=0;
 for(let k=0;k<N;k++){const a=(k+.5)/N*Math.PI*2,R=112,x=Math.cos(a)*R,z=Math.sin(a)*R,g=new THREE.Group();g.position.set(x,54,z);g.lookAt(0,4,0);o.add(g);
  const plate=new THREE.Mesh(new THREE.BoxGeometry(11.5,7.6,.4),M.black);plate.position.z=-.4;g.add(plate);const mast=new THREE.Mesh(new THREE.CylinderGeometry(.5,1,54,10),M.black);mast.position.set(x*1.01,26,z*1.01);o.add(mast);g.updateMatrixWorld();
  for(let i=0;i<24;i++){q.position.set((i%6-2.5)*1.75,(Math.floor(i/6)-1.5)*1.7,.1);q.rotation.set(0,0,0);q.updateMatrix();lamps.setMatrixAt(n++,g.matrixWorld.clone().multiply(q.matrix))}
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,color:0xDCE8FF,blending:THREE.AdditiveBlending,depthWrite:false,opacity:.5,fog:false}));s.scale.setScalar(46);s.position.copy(g.position);o.add(s);halo.push(s)}
 lamps.frustumCulled=false;o.add(lamps);
 /* power(f): how bright each of the eight banks burns, 0 to 1. No argument: all on */
 const W=new THREE.Color();let was='';o.power=f=>{const v=halo.map((_,i)=>f?f(i):1),key=v.map(x=>x.toFixed(2)).join();if(key===was)return;was=key;v.forEach((x,i)=>{halo[i].material.opacity=.5*x;halo[i].scale.setScalar(46*(.55+.45*x));W.setScalar(.012+.988*x);for(let j=0;j<24;j++)lamps.setColorAt(i*24+j,W)});lamps.instanceColor.needsUpdate=true};o.power();
 /* shade(k): how much of the stands is seen, 1 as usual */
 o.shade=k=>{seats.color.setHex(0x070C17).multiplyScalar(k);roof.material.color.setHex(0x080D18).multiplyScalar(k);if(o.crowd)o.crowd.material.color.setScalar(.35+.65*k)};return o;
}

export function field(M,{blades=12000,spread=3.2}={}){
 const o=new THREE.Group(),r=seeded(5);
 const mat=new THREE.MeshLambertMaterial({color:0xffffff,envMapIntensity:.25});
 const pool=o.pool={value:new THREE.Vector4(0,0,2.5,15)};      /* where the light falls: x, z, full until, dark from */
 mat.onBeforeCompile=s=>{s.uniforms.uPool=pool;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
   varying vec3 vW;uniform vec4 uPool;float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`)
   .replace('#include <color_fragment>',`float st=smoothstep(-.12,.12,sin(vW.x*.9)),d=length(vW-cameraPosition),fine=mix(n2(vW.xz*170.)*.6+n2(vW.xz*61.)*.4,.5,smoothstep(1.5,14.,d));
   vec3 gr=mix(vec3(.013,.040,.010),vec3(.024,.062,.015),st)*(.55+.9*fine)*(.8+.4*n2(vW.xz*.7));
   vec3 cl=vec3(.155,.112,.064)*(.72+.28*n2(vW.xz*9.)+.2*fine);cl=mix(cl,gr*1.9,.30*n2(vW.xz*3.1));
   float e=.09*(n2(vW.xz*7.)-.5),pi=smoothstep(1.56,1.44,abs(vW.x)+e)*smoothstep(-2.7,-2.5,vW.z)*smoothstep(22.8,22.6,vW.z);diffuseColor.rgb=mix(gr,cl,pi)*mix(.2,1.,smoothstep(uPool.w,uPool.z,length(vW.xz-uPool.xy)));`)};
 const g=new THREE.Mesh(new THREE.CircleGeometry(70,96),mat);g.rotation.x=-Math.PI/2;g.receiveShadow=true;o.add(g);
 const line=(x,z,w,d)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshLambertMaterial({color:0x9A978E,transparent:true,opacity:.92,polygonOffset:true,polygonOffsetFactor:-2}));m.rotation.x=-Math.PI/2;m.position.set(x,.004,z);m.receiveShadow=true;o.add(m);return m};
 line(0,0,2.64,.05);o.crease=line(0,1.22,3.66,.05);line(-1.32,0,.05,2.44);line(1.32,0,.05,2.44);
 /* blades: bent triangles, thickest round the middle of the picture; o.tuft moves the patch under the camera */
 if(blades){const bg=new THREE.BufferGeometry(),w=.0032;bg.setAttribute('position',new THREE.Float32BufferAttribute([-w,0,0,w,0,0,-w*.7,.5,.12,w*.7,.5,.12,0,1,.42],3));bg.setIndex([0,1,2,2,1,3,2,3,4]);bg.setAttribute('normal',new THREE.Float32BufferAttribute([0,1,.2,0,1,.2,0,1,.2,0,1,.2,0,1,.2],3));
  const gm=new THREE.MeshLambertMaterial({color:0xffffff,side:THREE.DoubleSide,envMapIntensity:.25});/* the patch follows the camera, but every blade stays where it grows: it only leaves on one side to come back on the other. None on the strip. */
  o.at={value:new THREE.Vector2()};gm.onBeforeCompile=s=>{Object.assign(s.uniforms,{uT:o.wind={value:0},uC:o.at,uL:{value:spread*2},uPool:pool});
   s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float uT,uL;uniform vec2 uC;uniform vec4 uPool;varying float vY,vK;').replace('#include <begin_vertex>','vY=position.y;vec3 transformed=position;transformed.z+=position.y*position.y*.16*sin(uT*2.2+float(gl_InstanceID)*.37);')
    .replace('#include <project_vertex>',`vec2 at=instanceMatrix[3].xz,to=mod(at-uC+uL*.5,uL)-uL*.5+uC;float bare=step(abs(to.x),1.5)*step(-2.6,to.y)*step(to.y,22.7);vec2 e=abs(to-uC)/(uL*.5);transformed*=(1.-bare)*smoothstep(1.,.8,max(e.x,e.y));
     vK=mix(.2,1.,smoothstep(uPool.w,uPool.z,length(to-uPool.xy)));vec4 mvPosition=instanceMatrix*vec4(transformed,1.);mvPosition.xz+=to-at;mvPosition=modelViewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;`);
   s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <common>','#include <common>\nvarying float vY,vK;').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=(.12+.62*vY)*vK;')};
  const im=new THREE.InstancedMesh(bg,gm,blades),q=new THREE.Object3D(),c=new THREE.Color();for(let i=0;i<blades;i++){q.position.set((r()-.5)*spread*2,0,(r()-.5)*spread*2);q.rotation.set((r()-.5)*.5,r()*6.283,(r()-.5)*.5);const h=.014+r()*.024;q.scale.set(1,h,h*1.1);q.updateMatrix();im.setMatrixAt(i,q.matrix);im.setColorAt(i,c.setHSL(.23+r()*.05,.5,.17+r()*.15))}
  im.frustumCulled=false;o.tuft=im;o.add(im)}
 return o;
}

/* Bits thrown out of one point: grass, dust, sparks. Position is worked out from the time alone, so any instant can be drawn on its own. */
export function spray({n=120,kind='grass',seed=3,power=2,up=1,dir=[0,1,0],cone=1,size=1,life=1.4,g=9.8,stagger=0}={}){
 const r=seeded(seed),K={grass:{geo:new THREE.PlaneGeometry(.004,.022),mat:new THREE.MeshStandardMaterial({color:0x5C9C32,roughness:.9,side:THREE.DoubleSide})},wood:{geo:new THREE.BoxGeometry(.004,.022,.003),mat:new THREE.MeshStandardMaterial({color:0xD9B27C,roughness:.7})},
  gold:{geo:new THREE.PlaneGeometry(.012,.02),mat:new THREE.MeshStandardMaterial({color:PAL.gold,metalness:1,roughness:.22,side:THREE.DoubleSide,envMapIntensity:2})},spark:{geo:new THREE.BoxGeometry(.004,.004,.05),mat:new THREE.MeshBasicMaterial({color:new THREE.Color(1,.78,.42).multiplyScalar(2.6)})},
  felt:{geo:new THREE.PlaneGeometry(.003,.01),mat:new THREE.MeshStandardMaterial({color:PAL.green,roughness:1,side:THREE.DoubleSide})}}[kind];
 const im=new THREE.InstancedMesh(K.geo,K.mat,n),q=new THREE.Object3D(),D=new THREE.Vector3(...dir).normalize(),v=new THREE.Vector3();im.frustumCulled=false;im.visible=false;
 const P=Array.from({length:n},()=>{v.set(r()-.5,r()-.5,r()-.5).normalize().multiplyScalar(cone).add(D).normalize().multiplyScalar(power*(.25+.75*r()));v.y+=up*r();return{v:v.clone(),w:[(r()-.5)*24,(r()-.5)*24,(r()-.5)*24],b:stagger*r(),l:life*(.5+.5*r()),s:size*(.6+.8*r()),drag:kind==='spark'?.6:kind==='gold'?1.6:2.6}});
 /* o: the point it comes from, or a function of the moment each bit was thrown (a ball that throws up grass as it runs) */
 im.at=(T,from=[0,0,0])=>{im.visible=T>0&&T<life+stagger;if(!im.visible)return;for(let i=0;i<n;i++){const p=P[i],t=Math.max(0,T-p.b),o=typeof from==='function'?from(p.b):from,k=(1-Math.exp(-p.drag*t))/p.drag,y=o[1]+p.v.y*k-g*(t/p.drag-k/p.drag);q.position.set(o[0]+p.v.x*k,Math.max(.004,y),o[2]+p.v.z*k);if(kind==='spark'){q.lookAt(q.position.x+p.v.x,q.position.y+p.v.y-g*t*.5,q.position.z+p.v.z)}else{const s=y<.004?Math.max(0,t-.3)*.2:t;q.rotation.set(p.w[0]*s,p.w[1]*s,p.w[2]*s)}const f=T<p.b?0:Math.min(1,Math.max(0,(p.l-t)/(.3*p.l)));q.scale.setScalar(p.s*f+1e-5);q.updateMatrix();im.setMatrixAt(i,q.matrix)}im.instanceMatrix.needsUpdate=true};
 return im;
}
/* gold leaf that drifts down through the lights: slow, sparse, never a storm of paper */
export function leaf({n=150,w=7,h=5,d=4,seed=9,size=1.6}={}){
 const r=seeded(seed),im=new THREE.InstancedMesh(new THREE.PlaneGeometry(.018,.03),new THREE.MeshStandardMaterial({color:PAL.gold,metalness:1,roughness:.2,side:THREE.DoubleSide,envMapIntensity:2.2}),n),q=new THREE.Object3D(),P=Array.from({length:n},()=>[(r()-.5)*w,r()*h,(r()-.5)*d,.25+r()*.35,r()*6.28,.6+r()*1.8,size*(.5+r())]);im.frustumCulled=false;
 im.at=(t,o=[0,0,0],k=1)=>{im.visible=k>0;for(let i=0;i<n;i++){const [x,y,z,v,a,s,c]=P[i],Y=((y-v*t)%h+h)%h;q.position.set(o[0]+x+Math.sin(t*s+a)*.12,o[1]+Y,o[2]+z+Math.cos(t*s*.8+a)*.1);q.rotation.set(t*s*1.7+a,t*s+a*2,a);q.scale.setScalar(c*k*Math.min(1,Y*3,(h-Y)*3)+1e-5);q.updateMatrix();im.setMatrixAt(i,q.matrix)}im.instanceMatrix.needsUpdate=true};return im;
}
/* the lit path of a ball: a thin ribbon through points, bright at the head */
export function trail(points,{r=.02,color=PAL.champagne}={}){
 const curve=new THREE.CatmullRomCurve3(points),g=new THREE.TubeGeometry(curve,160,r,8,false),u={uH:{value:0},uL:{value:.4},uC:{value:new THREE.Color(color)},uA:{value:1}};
 const m=new THREE.Mesh(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:u,vertexShader:'varying float v;varying vec3 n,e;void main(){v=uv.x;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader:'uniform float uH,uL,uA;uniform vec3 uC;varying float v;varying vec3 n,e;void main(){float d=(uH-v)/uL;if(d<0.||d>1.)discard;float k=pow(1.-d,1.6)*pow(abs(dot(normalize(n),normalize(e))),1.5);gl_FragColor=vec4(uC*k*uA,k*uA);}'}));m.frustumCulled=false;m.u=u;m.curve=curve;return m;
}
/* Flame jets, as at the players' entrance: every spark's place follows from the time alone. at(T): seconds since the valve opened; px: height of the picture */
export function pyro(places,{n=700,h=3.6,life=.62,on=.7,color=0xFF8A2B}={}){
 const r=seeded(21),N=n*places.length,pos=new Float32Array(N*3),a=new Float32Array(N*4);places.forEach(([x,y,z],k)=>{for(let i=0;i<n;i++){const j=k*n+i;pos.set([x,y,z],j*3);a.set([r()*on,r()*Math.PI*2,r(),.6+.4*r()],j*4)}});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('a',new THREE.BufferAttribute(a,4));const u={uT:{value:0},uH:{value:h},uL:{value:life},uP:{value:720},uC:{value:new THREE.Color(color)}};
 const m=new THREE.Points(g,new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  vertexShader:'attribute vec4 a;uniform float uT,uH,uL,uP;varying float k;void main(){k=(uT-a.x)/(uL*a.w);float q=1.-pow(1.-clamp(k,0.,1.),1.7),w=.05+.34*q*a.z;vec3 p=position+vec3(cos(a.y)*w+.12*sin(uT*9.+a.y*3.)*q,uH*q*(.55+.45*a.z*a.w),sin(a.y)*w);vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=(k<0.||k>1.)?0.:uP*(.3+.8*sin(3.1416*min(1.,k*.9+.12)))*(.6+.6*a.z)/-v.z;}',
  fragmentShader:'uniform vec3 uC;varying float k;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.||k<0.||k>1.)discard;float s=pow(1.-d,1.8)*(1.-k)*.34;vec3 c=mix(vec3(1.,.8,.42)*1.1,uC,smoothstep(0.,.32,k));c=mix(c,uC*vec3(.75,.3,.2),smoothstep(.5,1.,k));gl_FragColor=vec4(c*s,s);\n#include <colorspace_fragment>\n}'}));
 m.frustumCulled=false;m.visible=false;m.at=(t,px)=>{m.visible=t>0&&t<on+life;u.uT.value=t;u.uP.value=px*1.15};return m;
}
/* searchlights from the ground: long thin cones that only add light. aim(i,t) gives the lean of beam i */
export function beams(places,{len=26,r=1.5,color=0xBFD2FF,power=.2}={}){
 const o=new THREE.Group(),g=new THREE.CylinderGeometry(r,.05,len,28,1,true);g.translate(0,len/2,0);o.u={uC:{value:new THREE.Color(color)},uA:{value:power}};
 const m=new THREE.ShaderMaterial({uniforms:o.u,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,vertexShader:'varying vec3 n,e;varying float h;void main(){h=uv.y;vec4 v=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-v.xyz);gl_Position=projectionMatrix*v;}',
  fragmentShader:'uniform vec3 uC;uniform float uA;varying vec3 n,e;varying float h;void main(){float f=pow(abs(dot(normalize(n),normalize(e))),2.2)*pow(1.-h,1.6)*uA;gl_FragColor=vec4(uC*f,f);\n#include <colorspace_fragment>\n}'});
 places.forEach(p=>{const c=new THREE.Mesh(g,m);c.position.set(...p);c.frustumCulled=false;o.add(c)});
 o.at=(t,f)=>o.children.forEach((c,i)=>{const [x,z]=f(i,t);c.rotation.set(x,0,z)});return o;
}
