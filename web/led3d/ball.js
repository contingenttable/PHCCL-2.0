/* The green soft tennis ball this tournament plays with: a felt sphere with the curved tennis seam, real fibres (thin shells, each cut to strands),
   and a soft streak behind it when it moves fast. */
import * as THREE from 'three';
import {PAL} from './kit.js';

/* distance to the seam for every direction, kept in a small texture; the seam is the curve (a cos t + b cos 3t, a sin t - b sin 3t, c sin 2t) */
let seamTex=null;
function seam(){
 if(seamTex)return seamTex;const W=512,H=256,a=.75,b=.25,c=2*Math.sqrt(a*b),P=[];for(let i=0;i<360;i++){const t=i/360*Math.PI*2;P.push([a*Math.cos(t)+b*Math.cos(3*t),a*Math.sin(t)-b*Math.sin(3*t),c*Math.sin(2*t)])}
 const d=new Uint8Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const th=(y+.5)/H*Math.PI,ph=(x+.5)/W*Math.PI*2-Math.PI,X=Math.sin(th)*Math.cos(ph),Y=Math.cos(th),Z=Math.sin(th)*Math.sin(ph);let m=9;for(const p of P){const q=(p[0]-X)**2+(p[1]-Y)**2+(p[2]-Z)**2;if(q<m)m=q}d[y*W+x]=Math.min(255,Math.sqrt(m)*510)}
 seamTex=new THREE.DataTexture(d,W,H,THREE.RedFormat);seamTex.minFilter=seamTex.magFilter=THREE.LinearFilter;seamTex.wrapS=THREE.RepeatWrapping;seamTex.needsUpdate=true;return seamTex;
}
const COMMON=`uniform sampler2D uSeam;varying vec3 vO;varying float vH;
float h31(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float seamD(vec3 d){return texture2D(uSeam,vec2(atan(d.z,d.x)/6.2831853+.5,acos(clamp(d.y,-1.,1.))/3.14159265)).r*.5;}`;

export class Ball extends THREE.Group{
 /* fuzz: how many fibre shells; 0 for a slow machine */
 constructor({r=1,fuzz=18,color=PAL.green}={}){
  super();this.r=r;const u=this.u={uSeam:{value:seam()},uWind:{value:new THREE.Vector3()},uShells:{value:Math.max(1,fuzz)}};
  const m=new THREE.MeshStandardMaterial({color,roughness:.95,metalness:0,envMapIntensity:.55});
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);
   s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vO;varying float vH;uniform float uShells;uniform vec3 uWind;')
    .replace('#include <begin_vertex>','vO=normalize(position);vH=float(gl_InstanceID)/uShells;vec3 transformed=position*(1.+vH*.062)+uWind*vH*vH*.05;');
   s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n'+COMMON)
    .replace('#include <color_fragment>',`#include <color_fragment>
     vec3 dir=normalize(vO);float sd=seamD(dir);float groove=smoothstep(.052,.034,sd);
     float lump=n3(dir*7.),mat=n3(dir*26.);
     if(vH>0.){if(sd<.045)discard;vec3 q=dir*74.+vec3(n3(dir*19.),n3(dir*19.+7.),n3(dir*19.+13.))*1.6;vec3 c=floor(q);float k=h31(c);vec3 o=fract(q)-.5-(vec3(h31(c+3.),h31(c+5.),h31(c+9.))-.5)*.5;
      float len=.35+.65*k*(.55+.6*lump);if(vH>len||length(o)>.52*(1.-vH/len*.72))discard;}
     diffuseColor.rgb*=(.44+.72*vH)*(.8+.34*lump)*(.88+.24*mat);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.8,.66)*(.82+.2*mat),groove);`)};
  this.core=new THREE.InstancedMesh(new THREE.SphereGeometry(r,72,48),m,Math.max(1,fuzz));const I=new THREE.Matrix4();for(let i=0;i<this.core.count;i++)this.core.setMatrixAt(i,I);this.core.frustumCulled=false;
  const sh=new THREE.Mesh(new THREE.SphereGeometry(r*1.02,24,16),new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false}));sh.castShadow=true;           // one plain sphere casts the shadow
  this.spin=new THREE.Group();this.spin.add(this.core);this.press=new THREE.Group();this.press.add(this.spin,sh);
  /* the streak: a sphere drawn out along the path, solid at the ball and clear at the tail and the edges */
  this.streak=new THREE.Mesh(new THREE.SphereGeometry(1,32,20),new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uC:{value:new THREE.Color(color)},uA:{value:0}},
   vertexShader:'varying float vZ;varying vec3 vN,vV;void main(){vZ=position.z;vec4 p=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
   fragmentShader:'uniform vec3 uC;uniform float uA;varying float vZ;varying vec3 vN,vV;void main(){float e=pow(abs(dot(normalize(vN),normalize(vV))),1.4);float t=smoothstep(-1.,.75,vZ);gl_FragColor=vec4(uC*(.6+.4*t),uA*e*t*t);\n#include <colorspace_fragment>\n}'}));
  this.streak.visible=false;this.add(this.press,this.streak);this._a=new THREE.Vector3();this._q=new THREE.Quaternion();
 }
 /* v: how far the ball travels while the shutter is open */
 blur(v,k=1){const L=v.length();this.streak.visible=L>this.r*.25;if(!this.streak.visible){this.u.uWind.value.set(0,0,0);return}
  const n=this._a.copy(v).normalize();this.streak.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),n);this.streak.scale.set(this.r*.99,this.r*.99,this.r+L*.5);this.streak.position.copy(n).multiplyScalar(-L*.5);this.streak.material.uniforms.uA.value=Math.min(.85,L/(this.r*3))*k;
  this.u.uWind.value.copy(n).multiplyScalar(-Math.min(1,L/this.r)).applyQuaternion(this._q.copy(this.spin.quaternion).invert())}
 /* flattened by k (0 to .5) along direction n: the soft ball gives when it is hit */
 squash(n,k){const q=this.press.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),this._a.copy(n).normalize());this.press.scale.set(1+k*.42,1+k*.42,1-k);if(!this._s)this._s=new THREE.Quaternion();this._inv=q.clone().invert()}
 turn(x,y,z){const q=this.spin.quaternion.setFromEuler(new THREE.Euler(x,y,z));if(this._inv)q.premultiply(this._inv)}
}
