/* The pictures of ball, stumps, bails, bat, cup and coin that the LED animations move about (ledfx/img/). They are made once, here, from geometry,
   so a board only ever moves finished pictures. Run: node scripts/led-props/make.mjs */
import * as THREE from 'three';
import {arenaLight,makeMaterials} from './kit.js';
import {Ball} from './ball.js';
import * as P from './props.js';
/* name: what stands in front of the camera, height of the view in metres, its middle, how far above it the camera is */
const THINGS={
 ball:()=>{const o=new Ball({r:.5,fuzz:26});o.turn(.35,.5,-.35);return[o,1.1,0,0]},
 stump:M=>{const o=P.wicket(M).stumps[1];return[o,.735,.3555,0]},
 bail:M=>{const o=P.wicket(M).bails[0];o.position.set(0,0,0);return[o,.0262,0,0]},
 bat:M=>{const o=P.bat(M);o.rotation.y=-.42;return[o,.9,-.424,0]},
 trophy:M=>[P.trophy(M),1.1,.495,.12],
 coin:M=>[P.crest(M,{initials:''},{coin:true}),2.06,0,0],
};
globalThis.shot=async(name,w,h)=>{
 await document.fonts.load('800 100px Manrope');
 const c=document.createElement('canvas'),R=new THREE.WebGLRenderer({canvas:c,alpha:true,antialias:true,preserveDrawingBuffer:true});R.setPixelRatio(1);R.setSize(w,h,false);R.setClearColor(0,0);R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.15;R.shadowMap.enabled=true;
 const S=new THREE.Scene();S.environment=arenaLight(R);S.environmentIntensity=.95;const M=makeMaterials();M.gold.color.set(0xD9B878);M.goldEdge.color.set(0xE6CB95);
 const k=new THREE.DirectionalLight(0xfff1dc,3.2);k.position.set(-2.2,3.6,3.4);k.castShadow=true;k.shadow.mapSize.set(2048,2048);Object.assign(k.shadow.camera,{left:-1.2,right:1.2,top:1.2,bottom:-1.2,near:.1,far:12});k.shadow.bias=-.0004;k.shadow.normalBias=.004;
 const a=new THREE.DirectionalLight(0xb7ccff,2.6),b=new THREE.DirectionalLight(0xffd39a,1.8);a.position.set(3,2.4,-4);b.position.set(-4,1.6,-3);S.add(k,a,b);
 const [o,H,y,up]=THINGS[name](M);S.add(o);const d=name==='ball'?8:H/2/Math.tan(12*Math.PI/180),cam=new THREE.PerspectiveCamera(2*Math.atan(H/2/d)*180/Math.PI,w/h,.001,60);cam.position.set(0,y+up,d);cam.lookAt(0,y,0);
 R.render(S,cam);return c.toDataURL('image/png')};
