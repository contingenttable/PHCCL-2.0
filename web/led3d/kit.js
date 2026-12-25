/* Shared parts of the LED board's 3D world: random numbers that repeat, textures drawn in code, the light that metal reflects, and the materials.
   Everything is made here at run time. There are no image files, models or remote addresses. */
import * as THREE from 'three';

/* the same picture every time it is played, so a preview and the real thing match and a film can be stepped frame by frame */
export const seeded=(s=1)=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
export const lerp=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};

const canvas=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);return c};
export function texture(w,h,draw,{srgb=true,repeat=0,aniso=8}={}){
 const t=new THREE.CanvasTexture(canvas(w,h,draw));t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=aniso;if(repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}
/* fine lines, for brushed metal and for wood */
const strokes=(g,w,h,n,rnd,vertical,ink)=>{for(let i=0;i<n;i++){g.strokeStyle=ink(rnd());g.lineWidth=.4+rnd()*1.3;const a=rnd()*(vertical?w:h),b=a+(rnd()-.5)*6,s=rnd()*(vertical?h:w)*.6,l=(vertical?h:w)*(.2+rnd()*.8);g.beginPath();if(vertical){g.moveTo(a,s);g.bezierCurveTo(a+3,s+l*.3,b-3,s+l*.6,b,s+l)}else{g.moveTo(s,a);g.lineTo(s+l,a)}g.stroke()}};

export const PAL={black:0x05070C,navy:0x0B1428,deep:0x101F3F,gold:0xE2B866,champagne:0xF0D9A8,silver:0xD5DBE4,green:0x9CCB3B,ivory:0xF3E9D2,crimson:0x7A1022};

/* What polished metal sees: a dark arena with banks of floodlights and one warm strip. Turning scene.environmentRotation makes light run along the letters. */
export function arenaLight(renderer){
 const s=new THREE.Scene(),pm=new THREE.PMREMGenerator(renderer);s.background=new THREE.Color(0x141B2C);
 const panel=(x,y,z,w,h,color,k)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(k),side:THREE.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)};
 panel(-6,5,5,3.2,1.6,0xffffff,16);panel(6.5,4.5,3.5,2.4,1.6,0xfff1da,13);panel(0,8,1,9,1.1,0xffffff,7);panel(-7,1,-3,1,6,0xbcd2ff,6);panel(7,1.5,-4,1.1,6,0xffe2b0,6);panel(1.5,1.2,9,10,.5,0xfff6e6,3.2);panel(0,-6,2,14,8,0x16233f,.9);panel(0,3,-9,12,2.2,0x9fb7e8,2);panel(-3.4,2.2,8,2.6,4.4,0xfff3dc,4.2);panel(4.2,-1.2,8,1.6,3,0xdfe8ff,2.2);panel(0,-2.6,8,9,.7,0xffe3b4,2.4);
 const t=pm.fromScene(s,.025).texture;pm.dispose();s.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});return t;
}

export function makeMaterials(){
 const r=seeded(7);
 const brushed=texture(512,512,(g,w,h)=>{g.fillStyle='#8a8a8a';g.fillRect(0,0,w,h);strokes(g,w,h,2600,r,false,v=>`rgba(${v>.5?255:20},${v>.5?255:20},${v>.5?255:20},.12)`)},{srgb:false,repeat:1});brushed.repeat.set(.9,.9);
 const willow=texture(512,1024,(g,w,h)=>{g.fillStyle='#d9b27c';g.fillRect(0,0,w,h);strokes(g,w,h,500,r,true,v=>v>.45?'rgba(120,74,30,.13)':'rgba(255,232,190,.2)');for(let i=0;i<11;i++){const x=w*(.06+i*.09)+r()*12;g.strokeStyle='rgba(112,66,26,.34)';g.lineWidth=2.2;g.beginPath();g.moveTo(x,0);g.bezierCurveTo(x+9*r(),h*.3,x-9*r(),h*.7,x+5*r(),h);g.stroke()}},{});
 const ash=texture(256,1024,(g,w,h)=>{g.fillStyle='#d8b98a';g.fillRect(0,0,w,h);strokes(g,w,h,380,r,true,v=>v>.4?'rgba(112,72,32,.2)':'rgba(255,240,205,.22)')},{repeat:1});
 const M=(o)=>new THREE.MeshStandardMaterial(o);
 return{
  gold:M({color:PAL.gold,metalness:1,roughness:.34,roughnessMap:brushed,envMapIntensity:1.25}),goldEdge:M({color:0xFFD98A,metalness:1,roughness:.16,envMapIntensity:1.6}),
  silver:M({color:PAL.silver,metalness:1,roughness:.4,roughnessMap:brushed,envMapIntensity:1.2}),silverEdge:M({color:0xF4F7FC,metalness:1,roughness:.14,envMapIntensity:1.5}),
  steel:M({color:0x55607A,metalness:1,roughness:.36,envMapIntensity:1.1}),navy:M({color:PAL.deep,metalness:.55,roughness:.38,envMapIntensity:.9}),black:M({color:0x06080D,metalness:.3,roughness:.58,envMapIntensity:.45}),glove:M({color:0xC99A4B,roughness:.55,envMapIntensity:.6}),
  crimson:M({color:0x9A1226,metalness:.65,roughness:.32,envMapIntensity:1.2}),
  willow:M({map:willow,roughness:.5,envMapIntensity:.5}),ash:M({map:ash,roughness:.46,envMapIntensity:.6}),
  cloth:M({color:0x101B36,roughness:.9}),white:M({color:0xE9E6DC,roughness:.72}),rubber:M({color:0x0D1526,roughness:.75}),skin:M({color:0x6B4632,roughness:.62}),
  willowMap:willow};
}
export const disposeAll=o=>o.traverse(x=>{x.geometry?.dispose?.();for(const m of [x.material].flat())if(m){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose()}});
