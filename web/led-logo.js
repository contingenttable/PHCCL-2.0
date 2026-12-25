/* Team logos on the LED board stand on their own: no ring, no box. A logo saved on a plain background (most are, as JPEG) has that background taken away
   here, on the device; the stored picture is not touched. A logo whose edge is not one colour is left as it is and shown as a plain round picture. */
const TOL=34,SOFT=64,done=new Map();
/* px: RGBA bytes, changed in place. Returns the box of what is left and the logo's own strongest hue, or null when the background is not plain. */
export function cutOut(px,w,h){
 const n=w*h,edge=[];for(let x=0;x<w;x++)edge.push(x,(h-1)*w+x);for(let y=1;y<h-1;y++)edge.push(y*w,y*w+w-1);
 const clear=edge.filter(i=>px[i*4+3]<24).length>edge.length*.6,mid=c=>edge.map(i=>px[i*4+c]).sort((a,b)=>a-b)[edge.length>>1],B=[mid(0),mid(1),mid(2)];
 const far=i=>Math.hypot(px[i*4]-B[0],px[i*4+1]-B[1],px[i*4+2]-B[2]);
 if(!clear){
  if(edge.filter(i=>far(i)<=TOL).length<edge.length*.9)return null;
  /* everything of that colour that can be reached from the edge goes; the first pixels of the logo itself fade in */
  const out=new Uint8Array(n),q=edge.filter(i=>far(i)<=TOL);for(const i of q)out[i]=1;
  while(q.length){const i=q.pop(),x=i%w;for(const j of[x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<n&&!out[j]&&far(j)<=TOL){out[j]=1;q.push(j)}}
  let gone=0;for(let i=0;i<n;i++)gone+=out[i];if(gone<n*.05||gone>n*.92)return null;
  for(let i=0;i<n;i++){if(out[i]){px[i*4+3]=0;continue}const x=i%w;if((x&&out[i-1])||(x<w-1&&out[i+1])||out[i-w]||out[i+w])px[i*4+3]=Math.round(255*Math.min(1,Math.max(.15,(far(i)-TOL*.5)/SOFT)))}
 }
 let x0=w,y0=h,x1=-1,y1=-1;const bins=new Float64Array(36);
 for(let i=0;i<n;i++){if(px[i*4+3]<40)continue;const x=i%w,y=(i-x)/w;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
  const r=px[i*4],g=px[i*4+1],b=px[i*4+2],a=Math.max(r,g,b),d=a-Math.min(r,g,b);if(a<50||d<a*.35)continue;bins[Math.floor(((a===r?(g-b)/d+6:a===g?(b-r)/d+2:(r-g)/d+4)%6)*6)%36]+=d/a}
 if(x1<x0)return null;const top=bins.indexOf(Math.max(...bins));
 return{box:[x0,y0,x1-x0+1,y1-y0+1],hue:bins[top]>n*.004?top*10+5:null};
}
/* {src, img, round, hue} once it is ready, null while the picture is still loading */
export function logoOf(src){
 if(!src||typeof document==='undefined')return null;const old=done.get(src);if(old)return old.ready?old:null;
 const e={ready:false,src,img:null,round:true,hue:null};done.set(src,e);if(done.size>24)done.delete(done.keys().next().value);
 const im=new Image();im.onerror=()=>{};im.onload=()=>{e.img=im;try{
  const k=Math.min(1,512/Math.max(im.naturalWidth,im.naturalHeight)),w=Math.max(1,Math.round(im.naturalWidth*k)),h=Math.max(1,Math.round(im.naturalHeight*k)),c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,w,h);
  const d=g.getImageData(0,0,w,h),r=cutOut(d.data,w,h);
  if(r){g.putImageData(d,0,0);const [x,y,bw,bh]=r.box,s=Math.max(bw,bh),o=document.createElement('canvas');o.width=o.height=s;o.getContext('2d').drawImage(c,x,y,bw,bh,(s-bw)/2,(s-bh)/2,bw,bh);Object.assign(e,{src:o.toDataURL('image/png'),img:o,round:false,hue:r.hue})}
 }catch{/* a picture from another site cannot be read: it is shown as it is */}
  e.ready=true;globalThis.dispatchEvent?.(new CustomEvent('phccl:ledlogo'))};im.src=src;
 return null;
}
/* swap the pictures inside part of the page for the clean ones */
export function cleanLogos(root){for(const i of root?.querySelectorAll?.('.team-mark.photo img')||[]){const k=i.dataset.of||i.getAttribute('src'),l=logoOf(k);if(!l||i.dataset.of)continue;i.dataset.of=k;if(!l.round){i.src=l.src;i.parentElement.classList.add('cut')}const t=i.closest('.led-team');if(t&&l.hue!=null)t.style.setProperty('--h',l.hue)}}
