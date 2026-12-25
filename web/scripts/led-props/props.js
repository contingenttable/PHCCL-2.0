/* Things on the field and on the podium, all built from geometry in metres: bat, stumps, bails, pad, gloves, shoe, rope, crest, coin, trophy, metal letters.
   Each function returns a new object; geometry that is used often is kept. */
import * as THREE from 'three';
import {mergeGeometries,toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';
import {Font} from 'three/addons/loaders/FontLoader.js';
import {texture} from './kit.js';
import TYPE from './type.json';

const lathe=(pts,n=48)=>new THREE.LatheGeometry(pts.map(([x,y])=>new THREE.Vector2(x,y)),n);
const mesh=(g,m,shadow=true)=>{const o=new THREE.Mesh(g,m);o.castShadow=o.receiveShadow=shadow;return o};
const kept=new Map(),keep=(k,f)=>{if(!kept.has(k)){const v=f();v.kept=true;kept.set(k,v)}return kept.get(k)};
export const forget=()=>{for(const g of kept.values())g.dispose?.();kept.clear()};

/* ---- metal letters ---- */
const font=new Font(TYPE),CAP=TYPE.cap/TYPE.resolution;
const glyph=(c,depth)=>keep(`g${c}${depth}`,()=>{const g=new THREE.ExtrudeGeometry(font.generateShapes(c,1/CAP),{depth,curveSegments:10,bevelEnabled:true,bevelThickness:.05,bevelSize:.034,bevelOffset:-.02,bevelSegments:4});
 const u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*.6,u.getY(i)*.6);const out=toCreasedNormals(g,.5);out.groups=g.groups.map(x=>({...x}));
 /* the faces are flat, whatever the bevel beside them does */
 const N=out.attributes.normal,q=out.groups[0];for(let i=q.start;i<q.start+q.count;i++)N.setXYZ(i,0,0,out.attributes.position.getZ(i)>depth/2?1:-1);return out});
/* A word in letters one unit tall, centred, standing on y=0. .letters are the parts to animate. */
export function word(text,mats,{depth=.3,track=.05}={}){
 const o=new THREE.Group();o.letters=[];let x=0;const k=1/CAP/TYPE.resolution;
 for(const c of text.toUpperCase()){const gl=TYPE.glyphs[c];if(!gl)continue;if(c!==' '){const m=mesh(glyph(c,depth),mats),w=gl.ha*k,p=new THREE.Group();m.position.x=-w/2;p.position.x=x+w/2;p.userData.x=p.position.x;p.add(m);o.add(p);o.letters.push(p)}x+=gl.ha*k+track}
 x-=track;o.letters.forEach(p=>{p.position.x-=x/2;p.userData.x=p.position.x});o.width=x;return o;
}

/* ---- bat: 85 cm, the origin is the top of the handle, the blade hangs down -y and its face looks at +z ---- */
export function bat(M,{label=true}={}){
 const o=new THREE.Group(),rows=34,cols=26,pos=[],uv=[],idx=[];
 for(let j=0;j<=rows;j++){const v=j/rows,y=-.29-.56*v,sh=Math.min(1,v/.09),toe=v>.95?Math.sqrt(1-((v-.95)/.05)**2*.75):1,w=(.018+.036*Math.sin(sh*Math.PI/2))*toe,back=(.011+.029*Math.sin(Math.min(1,v*1.25)*Math.PI*.62))*(v>.93?toe:1)*Math.min(1,.45+sh*.55);
  for(let i=0;i<=cols;i++){const a=i/cols*Math.PI*2,cx=Math.cos(a),sx=Math.sin(a),px=Math.sign(cx)*Math.abs(cx)**.42*w,edge=Math.abs(px)/w,pz=sx>=0?.0125*(1-.35*edge*edge)*Math.abs(sx)**.3:-(.009+back*(1-edge)**1.15)*Math.abs(sx)**.35;pos.push(px,y,pz);uv.push(sx>=0?.5+px/.108:.5+px/.2,1-v)}}
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const a=j*(cols+1)+i,b=a+cols+1;idx.push(a,a+1,b,b,a+1,b+1)}
 for(const [row,flip] of [[0,1],[rows,0]]){const c=pos.length/3,b=row*(cols+1);pos.push(0,pos[b*3+1],0);uv.push(.5,row?0:1);for(let i=0;i<cols;i++)flip?idx.push(c,b+i+1,b+i):idx.push(c,b+i,b+i+1)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);
 const bl=mesh(toCreasedNormals(g,.7),M.willow);o.add(bl);
 if(label){const t=keep('label',()=>texture(256,640,(c,w,h)=>{c.fillStyle='#0B1428';c.beginPath();c.moveTo(20,60);c.lineTo(w-20,10);c.lineTo(w-20,h-60);c.lineTo(20,h-10);c.fill();c.strokeStyle='#E2B866';c.lineWidth=9;c.stroke();c.save();c.translate(w/2,h/2);c.rotate(-Math.PI/2);c.fillStyle='#F0D9A8';c.font='800 118px Manrope,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText('PHCCL',0,6);c.restore()}));
  const s=new THREE.Mesh(new THREE.PlaneGeometry(.074,.2),new THREE.MeshStandardMaterial({map:t,transparent:true,roughness:.35,metalness:.2,polygonOffset:true,polygonOffsetFactor:-2}));s.position.set(0,-.45,.0131);o.add(s)}
 const grip=[];for(let i=0;i<=46;i++){const y=-i/46*.27;grip.push([.0166+(i%2?.0013:0)+(i<2?.003:0),y])}
 o.add(mesh(lathe([[0,.004],...grip,[.0135,-.272],[.0135,-.33],[0,-.36]].reverse(),24),M.rubber));
 const ring=mesh(lathe([[.0176,-.262],[.0186,-.267],[.0176,-.272]].reverse(),24),M.goldEdge);o.add(ring);return o;
}

/* ---- stumps and bails: 71 cm tall, the middle one stands at the origin ---- */
const stumpG=()=>keep('stump',()=>lathe([[0,0],[.008,0],[.0185,.06],[.019,.2],[.019,.655],[.0182,.66],[.0182,.665],[.019,.67],[.0186,.694],[.0155,.706],[.0085,.7105],[0,.711]],28));
const bailG=()=>keep('bail',()=>{const g=lathe([[0,-.0545],[.0055,-.0545],[.006,-.036],[.0092,-.031],[.0098,-.022],[.0078,-.014],[.0098,0],[.0078,.014],[.0098,.022],[.0092,.031],[.006,.036],[.0055,.0545],[0,.0545]],18);g.rotateZ(Math.PI/2);return g});
export function wicket(M){
 const o=new THREE.Group();o.stumps=[-.095,0,.095].map(x=>{const p=new THREE.Group(),s=mesh(stumpG(),M.ash);for(const y of [.6,.12]){const b=mesh(keep('band'+y,()=>new THREE.CylinderGeometry(.0194,.0194,.02,28,1,true)),M.goldEdge,false);b.position.y=y;p.add(b)}p.add(s);p.position.x=x;p.userData.x=x;o.add(p);return p});
 o.bails=[-.0475,.0475].map(x=>{const b=mesh(bailG(),M.ash);b.position.set(x,.7185,0);b.userData.x=x;o.add(b);return b});return o;
}
/* where a loose stump or bail is t seconds after it was struck: thrown, tumbling, one bounce, then at rest on the grass. floor: its half thickness */
export function thrown(o,t,{p,v,w,floor=.02,g=9.8,rest=.34}){
 let x=p[0],y=p[1],z=p[2];if(t<=0){o.position.set(x,y,z);o.rotation.set(0,0,0);return}
 let [vx,vy,vz]=v,left=t,a=0;for(let i=0;i<4;i++){const T=(vy+Math.sqrt(Math.max(0,vy*vy+2*g*(y-floor))))/g;if(left<T){x+=vx*left;z+=vz*left;y+=vy*left-g*left*left/2;a+=left*(.5**i);left=0;break}x+=vx*T;z+=vz*T;y=floor;vy=(g*T-vy)*rest;vx*=.55;vz*=.55;a+=T*(.5**i);left-=T;if(vy<.25)break}
 o.position.set(x,y,z);o.rotation.set(w[0]*a,w[1]*a,w[2]*a);
}

/* ---- pad: seven cane ribs, knee rolls, straps ---- */
export function pad(M){
 const o=new THREE.Group(),cap=(r,l)=>new THREE.CapsuleGeometry(r,l,6,14);
 for(let i=0;i<7;i++){const a=(i-3)*.32,m=mesh(cap(.02,.5-Math.abs(i-3)*.02),M.white);m.position.set(Math.sin(a)*.098,.36,Math.cos(a)*.075-.02);m.scale.z=.8;o.add(m)}
 for(let i=0;i<3;i++){const g=new THREE.TorusGeometry(.094,.026,12,28,Math.PI*1.05),m=mesh(g,M.white);m.rotation.set(Math.PI/2,0,-.08);m.position.set(0,.55+i*.052,-.018);m.scale.set(1.05,.86,1);m.rotation.z=.0;o.add(m)}
 for(let i=0;i<5;i++){const a=(i-2)*.42,m=mesh(cap(.024,.13),M.white);m.position.set(Math.sin(a)*.092,.77-Math.abs(i-2)*.016,Math.cos(a)*.07-.02);o.add(m)}
 for(const y of [.2,.42]){const m=mesh(new THREE.TorusGeometry(.098,.008,8,32),M.navy);m.rotation.x=Math.PI/2;m.position.set(0,y,-.02);m.scale.y=.82;o.add(m)}
 const shoe_=shoe(M);shoe_.rotation.y=-Math.PI/2;shoe_.position.set(0,0,-.07);o.add(shoe_);return o;
}
/* a cricket shoe: 28 cm, toe towards +x, sole on y=0 */
export function shoe(M){
 const o=new THREE.Group(),S=new THREE.Shape();S.moveTo(-.075,.02);S.lineTo(-.078,.12);S.quadraticCurveTo(-.03,.135,.006,.118);S.quadraticCurveTo(.04,.078,.1,.064);S.quadraticCurveTo(.185,.055,.198,.02);S.lineTo(-.075,.02);
 const up=new THREE.ExtrudeGeometry(S,{depth:.052,bevelEnabled:true,bevelThickness:.018,bevelSize:.014,bevelSegments:6,curveSegments:16});up.translate(0,0,-.026);o.add(mesh(toCreasedNormals(up,.9),M.white));
 const L=new THREE.Shape();L.moveTo(-.09,0);L.lineTo(.19,0);L.quadraticCurveTo(.215,.012,.21,.026);L.lineTo(-.094,.026);const so=new THREE.ExtrudeGeometry(L,{depth:.066,bevelEnabled:true,bevelThickness:.01,bevelSize:.005,bevelSegments:3});so.translate(0,0,-.033);o.add(mesh(toCreasedNormals(so,.6),M.navy));
 for(let i=0;i<4;i++){const l=mesh(new THREE.CapsuleGeometry(.0035,.05,4,8),M.gold);l.rotation.x=Math.PI/2;l.position.set(.024+i*.018,.112-i*.0125,0);l.rotation.z=.1;o.add(l)}
 const leg=mesh(new THREE.CylinderGeometry(.058,.05,.62,24),M.cloth);leg.position.set(-.036,.42,0);leg.rotation.z=.12;o.add(leg);return o;
}
/* a pair of hands, cupped, with sleeves; .left and .right open and close about the wrist. gloves: wicketkeeper's */
export function hands(M,{gloves=false}={}){
 const o=new THREE.Group(),skin=gloves?M.glove:M.skin,k=gloves?1.45:1;
 const seg=(a,b,r,m)=>{const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A),c=mesh(new THREE.CapsuleGeometry(r*k,d.length(),6,14),m);c.position.copy(A).add(B).multiplyScalar(.5);c.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());return c};
 const one=s=>{const h=new THREE.Group();
  for(let i=0;i<4;i++){const x=s*(.014+i*.021),l=[.036,.043,.046,.041][i],y0=.085,a=[x*1.05,y0,.004],b=[x*1.35,y0+l,-.012+i*.001],c=[x*1.42,y0+l*1.75,.006],d=[x*1.36,y0+l*2.25,.026];h.add(seg(a,b,.0096,skin),seg(b,c,.009,skin),seg(c,d,.0082,skin))}
  const p=mesh(new THREE.SphereGeometry(.05,24,18),skin);p.scale.set(.92*k,1.05*k,.42*k);p.position.set(s*.046,.052,-.004);h.add(p);
  h.add(seg([s*.082,.03,.006],[s*.098,.075,.024],.0128,skin),seg([s*.098,.075,.024],[s*.088,.112,.043],.0108,skin));
  const cu=mesh(new THREE.CylinderGeometry(.034*k,.04*k,.045,24),M.white);cu.position.set(s*.048,-.022,-.006);cu.rotation.z=s*-.1;h.add(cu);
  const sl=mesh(new THREE.CylinderGeometry(.043,.07,.5,28),M.cloth);sl.position.set(s*.072,-.28,-.02);sl.rotation.z=s*.1;h.add(sl);o.add(h);return h};
 o.left=one(-1);o.right=one(1);return o;
}

/* ---- the podium ---- */
/* a team's logo, two units tall, with nothing round it. A clean logo (led-logo.js) is cut out of solid metal along its own outline; any other picture is a plain
   disc of itself; a team without a logo gets its initials in metal, in its own colour. coin: struck on a gold coin, for the toss. */
export function crest(M,{img=null,round=false,initials='',color='#234'},{back=null,coin=false}={}){
 const o=new THREE.Group(),C=color,ink=(g,w,x)=>{g.font=`800 ${x.initials.length>2?190:236}px Manrope,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(x.initials,w/2,w/2+12)};
 const fit=(g,w,x,k)=>{const s=w*k/Math.max(x.img.width,x.img.height);g.drawImage(x.img,(w-x.img.width*s)/2,(w-x.img.height*s)/2,x.img.width*s,x.img.height*s)};
 const std=o=>new THREE.MeshStandardMaterial({roughness:.36,metalness:.2,envMapIntensity:.7,...o}),disc=()=>keep('disc',()=>new THREE.CircleGeometry(1,96)),plate=()=>keep('plate',()=>new THREE.PlaneGeometry(2,2));
 if(coin){
  const b=mesh(keep('coin',()=>{const g=new THREE.CylinderGeometry(1,1,.14,96);g.rotateX(Math.PI/2);return g}),M.gold);o.add(b);
  for(const [s,x] of [[1,{img,round,initials}],[-1,back||{img,round,initials}]]){const d=mesh(disc(),std({map:texture(512,512,(g,w)=>{if(x.img){if(x.round){g.beginPath();g.arc(w/2,w/2,w*.36,0,7);g.clip()}fit(g,w,x,.74)}else{g.fillStyle='#241806';ink(g,w,x)}}),transparent:true,alphaTest:.02}),false);d.position.z=s*.074;if(s<0)d.rotation.y=Math.PI;o.add(d)}
  return o;
 }
 if(img&&!round){
  /* the outline, stacked into a solid 12 cm thick; the sides are the logo's own colours in shadow */
  const map=texture(512,512,(g,w)=>fit(g,w,{img},1)),edge=std({map,color:0x6d6d78,metalness:.6,alphaTest:.55,side:THREE.DoubleSide}),n=9;map.kept=false;
  for(let i=0;i<n;i++){const m=mesh(plate(),edge);m.position.z=(i/(n-1)-.5)*.11;m.castShadow=i===0;o.add(m)}
  for(const s of [1,-1]){const f=mesh(plate(),std({map,transparent:true,alphaTest:.08}),false);f.position.z=s*.058;if(s<0)f.rotation.y=Math.PI;o.add(f)}
  return o;
 }
 /* no logo: the initials themselves, in metal, enamelled in the team's colour */
 if(!img&&[...initials].every(c=>TYPE.glyphs[c])&&initials.trim()){const c=new THREE.Color(C),h={};c.getHSL(h);c.setHSL(h.h,Math.min(.8,h.s*1.5),.3);const l=word(initials,[std({color:c,metalness:.45,roughness:.3,envMapIntensity:1.2}),M.goldEdge],{depth:.26,track:.04}),k=Math.min(1.45,1.95/l.width);l.scale.setScalar(k);l.position.set(0,-k/2,-.13*k);o.add(l);return o}
 const face=texture(512,512,(g,w)=>{g.fillStyle=C;g.fillRect(0,0,w,w);if(img){const s=w/Math.min(img.width,img.height);g.drawImage(img,(w-img.width*s)/2,(w-img.height*s)/2,img.width*s,img.height*s)}else{g.fillStyle='#fff';ink(g,w,{initials})}});
 const side=mesh(keep('puck',()=>{const g=new THREE.CylinderGeometry(1,1,.11,96,1,true);g.rotateX(Math.PI/2);return g}),std({color:new THREE.Color(C).multiplyScalar(.6),metalness:.6}));o.add(side);
 for(const s of [1,-1]){const d=mesh(disc(),std({map:face}));d.position.z=s*.055;if(s<0)d.rotation.y=Math.PI;o.add(d)}
 return o;
}
/* the cup: 1 unit tall on a two-step plinth */
export function trophy(M){
 const o=new THREE.Group();
 o.add(mesh(lathe([[0,.2],[.13,.2],[.135,.215],[.1,.235],[.042,.26],[.03,.3],[.046,.33],[.05,.35],[.032,.375],[.036,.41],[.09,.46],[.17,.54],[.212,.64],[.222,.76],[.232,.9],[.252,.965],[.262,.975],[.258,.985],[.244,.975],[.224,.9],[.212,.76],[.2,.65],[.15,.55],[.06,.49],[0,.48]],96),M.goldEdge));
 for(const y of [.6,.7]){const t=mesh(new THREE.TorusGeometry(y>.65?.2185:.202,.006,10,80),M.silverEdge);t.position.y=y;t.rotation.x=Math.PI/2;o.add(t)}
 for(const s of [-1,1]){const c=new THREE.CatmullRomCurve3([[.225,.86],[.33,.9],[.375,.8],[.33,.66],[.24,.585],[.19,.57]].map(([x,y])=>new THREE.Vector3(s*x,y,0)));o.add(mesh(new THREE.TubeGeometry(c,48,.0135,14),M.goldEdge))}
 const base=mesh(new THREE.CylinderGeometry(.19,.215,.14,64),M.black);base.position.y=.13;o.add(base);const b2=mesh(new THREE.CylinderGeometry(.235,.245,.055,64),M.black);b2.position.y=.03;o.add(b2);
 for(const [y,r] of [[.06,.236],[.2,.191]]){const t=mesh(new THREE.TorusGeometry(r,.006,10,80),M.goldEdge);t.rotation.x=Math.PI/2;t.position.y=y;o.add(t)}
 return o;
}
/* the boundary rope: three strands twisted, running along x */
export function rope(M,len=9,r=.035){
 const G=[];for(let s=0;s<3;s++){const p=[];for(let i=0;i<=len*40;i++){const x=i/40-len/2,a=x*22+s*Math.PI*2/3;p.push(new THREE.Vector3(x,r+Math.cos(a)*r*.52,Math.sin(a)*r*.52))}G.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p),Math.round(len*44),r*.6,8))}
 const g=mergeGeometries(G);G.forEach(x=>x.dispose());return mesh(g,M.white);
}
