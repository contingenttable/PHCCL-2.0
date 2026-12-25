/* Filmed moments of the LED board: a bowler and a batter in tennis-ball kit on a ground in daylight, the same pictures on every screen.
   The films are made ahead (scripts/led-film/). Each frame holds the picture and, under it, two masks of the players' shirts and caps:
   left the batting side, right the fielding side. This file multiplies the white kit with each team's own colour while it plays and lays the
   crests, names and words over it, so one film serves every match. Without WebGL the kit stays white; without video the last frame is shown. */
import {FILMS} from './led3d/manifest.js';
import {esc} from './util.js';

const SRC={
 face:[new URL('./led3d/film/face.mp4',import.meta.url),new URL('./led3d/film/face.webm',import.meta.url)],
 four:[new URL('./led3d/film/four.mp4',import.meta.url),new URL('./led3d/film/four.webm',import.meta.url)],
 six:[new URL('./led3d/film/six.mp4',import.meta.url),new URL('./led3d/film/six.webm',import.meta.url)],
 bowled:[new URL('./led3d/film/bowled.mp4',import.meta.url),new URL('./led3d/film/bowled.webm',import.meta.url)],
 caught:[new URL('./led3d/film/caught.mp4',import.meta.url),new URL('./led3d/film/caught.webm',import.meta.url)],
 lbw:[new URL('./led3d/film/lbw.mp4',import.meta.url),new URL('./led3d/film/lbw.webm',import.meta.url)],
 run_out:[new URL('./led3d/film/run_out.mp4',import.meta.url),new URL('./led3d/film/run_out.webm',import.meta.url)],
 stumped:[new URL('./led3d/film/stumped.mp4',import.meta.url),new URL('./led3d/film/stumped.webm',import.meta.url)],
 hit_wicket:[new URL('./led3d/film/hit_wicket.mp4',import.meta.url),new URL('./led3d/film/hit_wicket.webm',import.meta.url)],
 other:[new URL('./led3d/film/other.mp4',import.meta.url),new URL('./led3d/film/other.webm',import.meta.url)],
 hattrick:[new URL('./led3d/film/hattrick.mp4',import.meta.url),new URL('./led3d/film/hattrick.webm',import.meta.url)],
 fifty:[new URL('./led3d/film/fifty.mp4',import.meta.url),new URL('./led3d/film/fifty.webm',import.meta.url)],
 wide:[new URL('./led3d/film/wide.mp4',import.meta.url),new URL('./led3d/film/wide.webm',import.meta.url)],
 nb:[new URL('./led3d/film/nb.mp4',import.meta.url),new URL('./led3d/film/nb.webm',import.meta.url)],
 fh:[new URL('./led3d/film/fh.mp4',import.meta.url),new URL('./led3d/film/fh.webm',import.meta.url)],
};
const END=new URL('./led3d/film/face-end.webp',import.meta.url);
export const fileOf=id=>FILMS[id]?.file||id;

/* ---------- the two kits ---------- */
/* a team's own hue, deep enough to look like cloth in the sun. Two teams of nearly the same hue: the second wears the light shade. */
export function kits(a,b){
 const d=Math.abs(((a-b)%360+540)%360-180),A={h:a,s:66,l:36},B={h:b,s:66,l:36};
 if(d<34)Object.assign(B,{s:58,l:68});
 return[A,B];
}
export const css=c=>`hsl(${c.h}, ${c.s}%, ${c.l}%)`;
/* the strap behind white letters is always dark enough to read them */
export const strap=c=>`hsl(${c.h}, ${Math.min(62,c.s)}%, ${Math.min(26,c.l)}%)`;
export function rgb({h,s,l}){s/=100;l/=100;const f=n=>{const k=(n+h/30)%12;return l-s*Math.min(l,1-l)*Math.max(-1,Math.min(k-3,9-k,1))};return[f(0),f(8),f(4)]}

/* ---------- fetching: whole files, one after another, so nothing stalls in the middle of a moment ---------- */
const got=new Map(),bad=new Set();let kind='',chain=Promise.resolve();
function pick(){
 if(kind)return kind;const v=document.createElement('video');
 return kind=v.canPlayType?.('video/mp4; codecs="avc1.64001F"')?'0':v.canPlayType?.('video/webm; codecs="vp9"')?'1':'none';
}
export const filmReady=id=>typeof got.get(fileOf(id))==='string';
export function fetchFilm(id){
 const f=fileOf(id);if(!SRC[f]||bad.has(f)||pick()==='none')return Promise.resolve(false);
 if(got.has(f))return Promise.resolve(got.get(f)).then(Boolean);
 const p=(chain=chain.then(()=>fetch(SRC[f][+kind]).then(r=>{if(!r.ok)throw Error(r.status);return r.blob()}).then(b=>{got.set(f,URL.createObjectURL(b));return true}).catch(()=>{got.delete(f);return false})));
 got.set(f,p);return p;
}
/* the opening first when the match has not begun, then the moments that come most often */
export const ORDER=['four','six','bowled','caught','wide','nb','fh','run_out','lbw','stumped','hit_wicket','fifty','other','hattrick'];
export function fetchAll(soon){if(navigator.connection?.saveData)return soon?fetchFilm('face'):Promise.resolve(false);let p;for(const id of soon?['face',...ORDER]:ORDER)p=fetchFilm(id);return p}

/* ---------- drawing ---------- */
const VS='attribute vec2 p;uniform vec3 s;varying vec2 v;void main(){v=vec2(.5,s.z)+p*.5*s.xy;gl_Position=vec4(p,0.,1.);}';
/* the frame is 3 parts high: 2 of picture, 1 of masks. v.y runs upwards. Colours are multiplied as light, not as code values. */
const FS=`precision mediump float;varying vec2 v;uniform sampler2D t;uniform vec3 a,b;
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
void main(){vec2 q=vec2(v.x,1.-v.y);vec3 c=lin(texture2D(t,vec2(q.x,clamp(q.y,.001,.998)*.6666667)).rgb);
 vec2 m=vec2(clamp(q.x,.004,.996)*.5,.6666667+clamp(q.y,.004,.996)*.3333333);
 float A=smoothstep(.04,.56,texture2D(t,m).r),B=smoothstep(.04,.56,texture2D(t,m+vec2(.5,0.)).r);
 c*=mix(vec3(1.),a,A)*mix(vec3(1.),b,B);gl_FragColor=vec4(pow(c,vec3(.4545455)),1.);}`;
export class Film{
 constructor(canvas){
  this.c=canvas;this.v=document.createElement('video');Object.assign(this.v,{muted:true,playsInline:true,preload:'auto'});this.v.setAttribute('playsinline','');this.gl=null;this.id='';this.pic=null;
  const gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,powerPreference:'low-power'});if(!gl){this.d=canvas.getContext('2d');return}
  const sh=(k,s)=>{const x=gl.createShader(k);gl.shaderSource(x,s);gl.compileShader(x);return x},P=gl.createProgram();
  gl.attachShader(P,sh(gl.VERTEX_SHADER,VS));gl.attachShader(P,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(P);gl.useProgram(P);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.bindAttribLocation(P,0,'p');gl.vertexAttribPointer(gl.getAttribLocation(P,'p'),2,gl.FLOAT,false,0,0);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());for(const [k,x] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,x);
  this.u=Object.fromEntries(['s','a','b'].map(k=>[k,gl.getUniformLocation(P,k)]));this.gl=gl;
 }
 /* true once the first frame is there. The opening has its last frame as a picture for machines that play no video. */
 async load(id){
  this.id=id;this.pic=null;this.len=FILMS[id].len;this.last=-1;const f=fileOf(id),v=this.v;
  if(await fetchFilm(id)&&this.id===id)try{
   v.src=got.get(f);v.currentTime=0;
   await new Promise((ok,no)=>{const t=setTimeout(()=>no(Error('slow')),4000);v.onloadeddata=()=>{clearTimeout(t);ok()};v.onerror=()=>{clearTimeout(t);no(Error('video'))};v.load()});return true;
  }catch(e){if(this.id!==id)return false;console.warn('LED film',id,e);if(v.error)bad.add(f)}
  return id==='face'?this.still():false;
 }
 async still(){const im=new Image();im.src=END;try{await im.decode()}catch{return false}this.id='face';this.pic=im;this.len=0;this.last=-1;return true}
 tint(a,b){this.kit=[rgb(a),rgb(b)].map(c=>c.map(x=>x**2.2));this.last=-1}
 play(){if(!this.pic)return this.v.play().catch(()=>{})}
 stop(){this.v.pause()}
 /* t: seconds since the moment began. A wall wider than the film cuts more off the grass than off the heads (up: 1 = keep the top, 0 = the foot).
    After its last frame the picture keeps closing in, slowly, until the moment is over. */
 draw(t){
  const s=this.pic||this.v,{gl,c,d}=this,w=c.width,h=c.height,z=1+.013*Math.max(0,t-this.len),A=w/h/(16/9),x=(A<1?A:1)/z,y=(A>1?1/A:1)/z,m=.5+(1-y)*((FILMS[this.id]?.up??.72)-.5);
  if(!this.pic&&this.v.readyState<2)return;const now=this.pic?0:this.v.currentTime,fresh=now!==this.last;this.last=now;
  if(!gl){const W=s.videoWidth||s.naturalWidth,H=(s.videoHeight||s.naturalHeight)*2/3;d.drawImage(s,W*(1-x)/2,H*(1-m-y/2),W*x,H*y,0,0,w,h);return}
  if(fresh)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,s);
  gl.viewport(0,0,w,h);gl.uniform3f(this.u.s,x,y,m);gl.uniform3fv(this.u.a,this.kit[0]);gl.uniform3fv(this.u.b,this.kit[1]);gl.drawArrays(gl.TRIANGLES,0,3);
 }
 seek(t){return new Promise(ok=>{if(this.pic)return ok();const v=this.v,to=Math.min(t,this.len-.03);if(Math.abs(v.currentTime-to)<.005)return ok();v.onseeked=()=>{v.onseeked=null;ok()};v.pause();v.currentTime=to})}
 dispose(){this.id='';this.v.pause();this.v.removeAttribute('src');this.gl?.getExtension('WEBGL_lose_context')?.loseContext()}
}

/* ---------- crests, names and words over the film ---------- */
const crest=t=>`<span class="fm-crest${t.src?t.round?' round':'':' ini'}">${t.src?`<img src="${esc(t.src)}" alt="">`:esc(t.initials)}</span>`;
/* sizes a name so its longest word fits: the board shows names of any length */
const name=t=>`<b class="fm-name" style="--n:${Math.max(6,...t.name.split(/\s+/).map(w=>w.length))}">${esc(t.name)}</b>`;
/* a, b: {name, src, round, initials, strap} */
export function openingHtml(a,b){
 const side=(t,c)=>`<div class="fm-hero ${c}" style="--team:${t.strap}"><div>${crest(t)}${name(t)}</div></div>`,half=(t,c)=>`<div class="fm-half ${c}" style="--team:${t.strap}">${crest(t)}${name(t)}</div>`;
 return `${side(a,'a')}${side(b,'b')}<div class="fm-duel">${half(a,'a')}${half(b,'b')}<b class="fm-vs">VS</b></div>`;
}
/* the word of a moment, in the colour of the side that did it */
export const wordHtml=(word,t,at)=>`<div class="fm-word" style="--team:${t.strap};--at:${at}s;--n:${Math.max(4,word.length)}">${crest(t)}<b>${esc(word)}</b></div>`;
