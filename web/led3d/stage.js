/* The camera, the lights and the clock of the 3D layer. A scene (scenes.js) says what is in the picture and where everything is at a given second;
   the stage draws that second. Nothing depends on the frame before it, so a slow machine skips frames and never falls behind the score. */
import * as THREE from 'three';
import {gsap} from 'gsap';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {arenaLight,makeMaterials,disposeAll} from './kit.js';
import {Ball} from './ball.js';
import {stadium,field} from './world.js';
import * as P from './props.js';
import {SCENES} from './scenes.js';

/* width: the most pixels drawn across; a 4K wall shows the same picture enlarged, which nobody can see from the stands */
export const QUALITY={high:{width:2560,fuzz:22,blades:14000,crowd:12000,shadow:2048,bloom:true,samples:4},medium:{width:1600,fuzz:12,blades:6000,crowd:6000,shadow:1024,bloom:false,samples:0},low:{width:1120,fuzz:6,blades:0,crowd:2500,shadow:0,bloom:false,samples:0}};
const WIDE=16/9;

export class Stage{
 constructor(canvas,quality='high'){
  this.q=QUALITY[quality]||QUALITY.high;this.scale=1;this.canvas=canvas;const q=this.q;
  const R=this.R=new THREE.WebGLRenderer({canvas,antialias:!q.bloom,powerPreference:'high-performance',stencil:false});
  R.setPixelRatio(1);R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.12;R.shadowMap.enabled=!!q.shadow;R.shadowMap.type=THREE.PCFShadowMap;R.info.autoReset=true;
  const S=this.S=new THREE.Scene();S.environment=arenaLight(R);S.fog=new THREE.Fog(0x060B18,30,190);
  this.M=makeMaterials();this.cam=new THREE.PerspectiveCamera(34,WIDE,.03,620);S.add(this.cam);
  const key=this.key=new THREE.DirectionalLight(0xfff1dc,3);key.castShadow=!!q.shadow;if(q.shadow){key.shadow.mapSize.set(q.shadow,q.shadow);key.shadow.bias=-.0004;key.shadow.normalBias=.004;key.shadow.radius=3}
  this.rimA=new THREE.DirectionalLight(0xb7ccff,3);this.rimB=new THREE.DirectionalLight(0xffd39a,2.2);S.add(key,key.target,this.rimA,this.rimA.target,this.rimB,this.rimB.target);
  this.arena=stadium(this.M,q);this.field=field(this.M,q);S.add(this.arena,this.field);
  this.ball=new Ball({r:.034,fuzz:q.fuzz});this.ball.visible=false;S.add(this.ball);
  if(q.bloom){const rt=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:q.samples});this.post=new EffectComposer(R,rt);this.post.addPass(new RenderPass(S,this.cam));this.post.addPass(this.glow=new UnrealBloomPass(new THREE.Vector2(4,4),.13,.5,1.05));this.post.addPass(new OutputPass())}
  this.C={x:0,y:1,z:5,tx:0,ty:.5,tz:0,fov:34,roll:0};this.V={env:0,envK:.8,sweep:0,exp:1.12};this.scene=null;this.resize(1280,720);
 }
 resize(w,h){if(!w||!h)return;const k=Math.min(1,this.q.width/w,(this.q.width*.62)/h)*this.scale;this.w=Math.round(w*k);this.h=Math.round(h*k);this.aspect=w/h;this.R.setSize(this.w,this.h,false);if(this.post){this.post.setSize(this.w,this.h)}}
 /* the light follows the subject: at = where it is, size = how much round it can throw a shadow */
 light(at=[0,0,0],size=2,{key=3,a=3,b=2.2,from=[-2.2,3.6,2.8]}={}){
  const k=this.key;k.intensity=key;k.position.set(at[0]+from[0]*size,at[1]+from[1]*size,at[2]+from[2]*size);k.target.position.set(...at);const c=k.shadow.camera;c.left=c.bottom=-size*1.5;c.right=c.top=size*1.5;c.near=.1;c.far=size*11;c.updateProjectionMatrix();
  this.rimA.intensity=a;this.rimA.position.set(at[0]+3*size,at[1]+2.4*size,at[2]-4*size);this.rimA.target.position.set(...at);this.rimB.intensity=b;this.rimB.position.set(at[0]-4*size,at[1]+1.6*size,at[2]-3*size);this.rimB.target.position.set(...at);
  this.field.pool.value.set(at[0],at[2],size*2.2,size*11);
 }
 /* put a scene on. data: names, crests and figures from the event */
 load(id,data={}){
  this.clear();const make=SCENES[id];if(!make)return false;this.jolt=[0,0];this.arena.power();this.arena.shade(1);this.rimA.color.set(0xb7ccff);this.rimB.color.set(0xffd39a);
  const g=this.G=new THREE.Group();this.S.add(g);Object.assign(this.V,{env:0,envK:.8,exp:1.12});this.C.roll=0;this.ball.press.scale.setScalar(1);this.ball._inv=null;this.ball.blur(new THREE.Vector3());this.ball.visible=true;this.ball.scale.setScalar(1);this.arena.visible=true;this.field.visible=true;this.light();
  const tl=this.tl=gsap.timeline({paused:true,defaults:{ease:'power2.out'}});
  const s=make({st:this,g,tl,C:this.C,V:this.V,M:this.M,P,ball:this.ball,data,T:THREE,cut:(t,o)=>tl.set(this.C,o,t),move:(t,d,o,ease='power2.inOut')=>tl.to(this.C,{...o,duration:d,ease},t)});
  this.scene={id,...s};this.at(0);return true;
 }
 clear(){this.tl?.kill();this.tl=null;this.scene=null;if(this.G){this.S.remove(this.G);this.G.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry&&!o.geometry.kept)o.geometry.dispose();for(const m of [o.material].flat())if(m&&!Object.values(this.M).includes(m)){if(m.map&&!m.map.kept)m.map.dispose();m.dispose()}});this.G=null}}
 /* draw second t of the scene */
 at(t){
  if(!this.scene)return;this.tl.time(t,true);this.scene.update?.(t);const {C,V,cam}=this;
  if(this.field.wind)this.field.wind.value=t;if(this.field.at)this.field.at.value.set(lerpTo(C.x,C.tx,.45),lerpTo(C.z,C.tz,.45));
  /* what fits a 16:9 picture always fits: a narrower screen sees more above and below, a wider one more at the sides */
  const base=this.scene.wide||WIDE,f=C.fov*Math.PI/180;cam.fov=(this.aspect<base?2*Math.atan(Math.tan(f/2)*base/this.aspect):f)*180/Math.PI;cam.aspect=this.aspect;cam.position.set(C.x+this.jolt[0],C.y+this.jolt[1],C.z);cam.lookAt(C.tx+this.jolt[0]*.6,C.ty+this.jolt[1]*.6,C.tz);if(C.roll)cam.rotateZ(C.roll);cam.updateProjectionMatrix();
  this.S.environmentRotation.set(V.env*.3,V.env,0);this.S.environmentIntensity=V.envK;this.R.toneMappingExposure=V.exp;
  this.post?this.post.render():this.R.render(this.S,cam);
 }
 /* build every shader once, before the first event needs it */
 async warm(){for(const id of ['bowled','six','fh','victory']){this.load(id,{});this.at(1.2);await new Promise(r=>setTimeout(r,30))}this.clear()}
 dispose(){this.clear();disposeAll(this.S);P.forget();this.post?.dispose?.();this.S.environment?.dispose();this.R.dispose();this.R.forceContextLoss?.()}
}
const lerpTo=(a,b,k)=>a+(b-a)*k;
