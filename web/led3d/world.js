/* The ground by day: turf with real blades near the camera, the strip and its creases, what stands round it, and the loose stuff that flies. */
import * as THREE from 'three';
import {seeded,PAL} from './kit.js';

/* What lies round the field: sky, trees, pavilion, canopies and boards of the same ground as in the films, one picture made with them (scripts/led-film/).
   The rows of the picture are closer together near the horizon, where the camera looks. It moves with the camera, so it always stays far away. */
export function surround(){
 const t=new THREE.TextureLoader().load(new URL('./ground/day.webp',import.meta.url).href);t.wrapS=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;
 const m=new THREE.Mesh(new THREE.SphereGeometry(300,48,32),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{t:{value:t}},vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 p;uniform sampler2D t;void main(){vec3 d=normalize(p);float e=degrees(asin(d.y)),v=sqrt(clamp((e+6.)/96.,.0001,1.)),u=atan(d.x,-d.z)/6.2831853+.5;vec3 c=vec3(0.);
   for(int i=-2;i<=2;i++)for(int j=-1;j<=1;j++)c+=texture2D(t,vec2(u+float(i)*.00028,v+float(j)*.0012)).rgb;gl_FragColor=vec4(pow(c/15.,vec3(1.18))*.92,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`}));
 m.frustumCulled=false;m.renderOrder=-1;m.onBeforeRender=(r,s,cam)=>{m.matrixWorld.setPosition(cam.matrixWorld.elements[12],cam.matrixWorld.elements[13],cam.matrixWorld.elements[14]);m.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse,m.matrixWorld)};return m;
}

export function field(M,{blades=12000,spread=3.2}={}){
 const o=new THREE.Group(),r=seeded(5);
 const mat=new THREE.MeshLambertMaterial({color:0xffffff,envMapIntensity:.25});
 const pool=o.pool={value:new THREE.Vector4(0,0,2.5,15)};      /* where the light falls: x, z, full until, dark from */
 mat.onBeforeCompile=s=>{s.uniforms.uPool=pool;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
   varying vec3 vW;uniform vec4 uPool;float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`)
   .replace('#include <color_fragment>',`float st=smoothstep(-.12,.12,sin(vW.x*.9)),d=length(vW-cameraPosition),fine=mix(n2(vW.xz*170.)*.6+n2(vW.xz*61.)*.4,.5,smoothstep(1.5,14.,d));
   vec3 gr=mix(vec3(.022,.068,.011),vec3(.038,.100,.017),st)*(.55+.9*fine)*(.8+.4*n2(vW.xz*.7));
   vec3 cl=vec3(.27,.195,.12)*(.72+.28*n2(vW.xz*9.)+.2*fine);cl=mix(cl,gr*1.9,.30*n2(vW.xz*3.1));
   float e=.09*(n2(vW.xz*7.)-.5),pi=smoothstep(1.56,1.44,abs(vW.x)+e)*smoothstep(-2.7,-2.5,vW.z)*smoothstep(22.8,22.6,vW.z);diffuseColor.rgb=mix(gr,cl,pi)*mix(.86,1.,smoothstep(uPool.w,uPool.z,length(vW.xz-uPool.xy)));`)};
 const g=new THREE.Mesh(new THREE.CircleGeometry(70,96),mat);g.rotation.x=-Math.PI/2;g.receiveShadow=true;o.add(g);
 const line=(x,z,w,d)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshLambertMaterial({color:0x9A978E,transparent:true,opacity:.92,polygonOffset:true,polygonOffsetFactor:-2}));m.rotation.x=-Math.PI/2;m.position.set(x,.004,z);m.receiveShadow=true;o.add(m);return m};
 line(0,0,2.64,.05);o.crease=line(0,1.22,3.66,.05);line(-1.32,0,.05,2.44);line(1.32,0,.05,2.44);
 /* blades: bent triangles, thickest round the middle of the picture; o.tuft moves the patch under the camera */
 if(blades){const bg=new THREE.BufferGeometry(),w=.0032;bg.setAttribute('position',new THREE.Float32BufferAttribute([-w,0,0,w,0,0,-w*.7,.5,.12,w*.7,.5,.12,0,1,.42],3));bg.setIndex([0,1,2,2,1,3,2,3,4]);bg.setAttribute('normal',new THREE.Float32BufferAttribute([0,1,.2,0,1,.2,0,1,.2,0,1,.2,0,1,.2],3));
  const gm=new THREE.MeshLambertMaterial({color:0xffffff,side:THREE.DoubleSide,envMapIntensity:.25});/* the patch follows the camera, but every blade stays where it grows: it only leaves on one side to come back on the other. None on the strip. */
  o.at={value:new THREE.Vector2()};gm.onBeforeCompile=s=>{Object.assign(s.uniforms,{uT:o.wind={value:0},uC:o.at,uL:{value:spread*2},uPool:pool});
   s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float uT,uL;uniform vec2 uC;uniform vec4 uPool;varying float vY,vK;').replace('#include <begin_vertex>','vY=position.y;vec3 transformed=position;transformed.z+=position.y*position.y*.16*sin(uT*2.2+float(gl_InstanceID)*.37);')
    .replace('#include <project_vertex>',`vec2 at=instanceMatrix[3].xz,to=mod(at-uC+uL*.5,uL)-uL*.5+uC;float bare=step(abs(to.x),1.5)*step(-2.6,to.y)*step(to.y,22.7);vec2 e=abs(to-uC)/(uL*.5);transformed*=(1.-bare)*smoothstep(1.,.8,max(e.x,e.y));
     vK=mix(.86,1.,smoothstep(uPool.w,uPool.z,length(to-uPool.xy)));vec4 mvPosition=instanceMatrix*vec4(transformed,1.);mvPosition.xz+=to-at;mvPosition=modelViewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;`);
   s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <common>','#include <common>\nvarying float vY,vK;').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=(.2+.9*vY)*vK;')};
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
