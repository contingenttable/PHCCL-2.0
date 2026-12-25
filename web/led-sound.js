/* Sound for the LED board. Every sound is made here with Web Audio: no recordings, so nothing to download or license.
   Off until someone turns it on with the button on the board; the choice is remembered on that device. Only led-motion.js plays these,
   and only on the LED board, so the scorer's screen stays silent.
   cue(ctx,out,kind,t0) writes one moment onto a time line and works with an OfflineAudioContext too. */
import {HIT} from './led-moments.js';
import {CLASH} from './led-face.js';

const KEY='phccl.ledsound';
let noiseBuf=null,hallBuf=null;
const noise=ctx=>{if(noiseBuf?.sampleRate===ctx.sampleRate)return noiseBuf;noiseBuf=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;return noiseBuf};
const hall=ctx=>{if(hallBuf?.sampleRate===ctx.sampleRate)return hallBuf;const n=ctx.sampleRate*2.2|0;hallBuf=ctx.createBuffer(2,n,ctx.sampleRate);for(let c=0;c<2;c++){const d=hallBuf.getChannelData(c);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n)**3.2}return hallBuf};

/* the instruments */
function kit(ctx,out){
 const env=(t,peak,attack,dur,to=out)=>{const g=ctx.createGain();g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(peak,t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+dur);g.connect(to);return g};
 const hiss=(t,dur,{f=1000,to=f,q=1,peak=.3,attack=.005,type='bandpass'}={})=>{const s=ctx.createBufferSource(),b=ctx.createBiquadFilter();s.buffer=noise(ctx);s.loop=true;b.type=type;b.Q.value=q;b.frequency.setValueAtTime(f,t);b.frequency.exponentialRampToValueAtTime(to,t+dur);s.connect(b).connect(env(t,peak,attack,dur));s.start(t,Math.random()*2);s.stop(t+dur+.05)};
 const tone=(t,f,dur,{to=f,peak=.2,attack=.005,type='sine'}={})=>{const o=ctx.createOscillator();o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+Math.min(dur,.5));o.connect(env(t,peak,attack,dur));o.start(t);o.stop(t+dur+.05)};
 const k={hiss,tone,
  whoosh:(t,d=.6)=>hiss(t,d,{f:350,to:2600,q:.8,peak:.22,attack:d*.6}),
  boom:(t,p=.9)=>{tone(t,120,1.1,{to:34,peak:p});hiss(t,.25,{f:220,to:80,type:'lowpass',peak:p*.6})},
  drum:(t,p=.5)=>{tone(t,150,.35,{to:62,peak:p});hiss(t,.08,{f:900,peak:p*.25})},
  crack:t=>{hiss(t,.09,{f:1900,to:1100,q:1.6,peak:1.1,attack:.001});tone(t,900,.07,{to:420,peak:.5,type:'triangle'});tone(t,210,.12,{to:140,peak:.4})},
  wood:(t,p=.5)=>{for(const [f,g] of [[1,1],[2.42,.5],[4.1,.22]])tone(t,(620+Math.random()*420)*f,.13,{peak:p*g,attack:.001,type:'triangle'});hiss(t,.03,{f:3200,peak:p*.5,attack:.001})},
  thud:(t,p=.8)=>{tone(t,170,.2,{to:70,peak:p});hiss(t,.09,{f:520,q:.7,peak:p*.6,attack:.001})},
  metal:(t,p=.3)=>{for(const f of [523,1307,1871,2790,3920])tone(t,f*(.98+Math.random()*.04),1.3,{peak:p/(1+f/1500),attack:.001})},
  /* a full ground: many voices is close to filtered noise that never sits still */
  crowd:(t,d,p=.35)=>{for(const [f,q,g] of [[480,.8,1],[950,1.1,.8],[1900,1.4,.35]]){const s=ctx.createBufferSource(),b=ctx.createBiquadFilter(),g2=ctx.createGain();s.buffer=noise(ctx);s.loop=true;b.type='bandpass';b.frequency.value=f;b.Q.value=q;g2.gain.setValueAtTime(.0001,t);g2.gain.exponentialRampToValueAtTime(p*g,t+.45);
    for(let x=.6;x<d-1;x+=.22)g2.gain.linearRampToValueAtTime(p*g*(.72+Math.random()*.4),t+x);g2.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(b).connect(g2).connect(out);s.start(t,Math.random()*2);s.stop(t+d+.05)}},
  claps:(t,d,p=.16)=>{for(let x=0;x<d;x+=.028+Math.random()*.03)hiss(t+x,.035,{f:1100+Math.random()*1500,q:1.5,peak:p*(.4+Math.random()*.6)*Math.min(1,(d-x)/.8),attack:.001})},
  brass:(t,notes,dur,p=.13)=>{for(const n of notes)for(const det of [-5,5]){const o=ctx.createOscillator(),b=ctx.createBiquadFilter();o.type='sawtooth';o.frequency.value=440*2**((n-69)/12);o.detune.value=det;b.type='lowpass';b.Q.value=.8;b.frequency.setValueAtTime(300,t);b.frequency.exponentialRampToValueAtTime(2600,t+.09);b.frequency.exponentialRampToValueAtTime(900,t+dur);o.connect(b).connect(env(t,p,.03,dur));o.start(t);o.stop(t+dur+.05)}},
  bell:(t,n,p=.2)=>{const f=440*2**((n-69)/12);tone(t,f,1.4,{peak:p});tone(t,f*2.76,.6,{peak:p*.35});tone(t,f*5.4,.25,{peak:p*.15})}};
 return k;
}
const BROKEN=(k,h)=>{k.wood(h,.8);k.crack(h);[.04,.09,.17,.62,.74,.93].forEach(x=>k.wood(h+x,.45-x*.3));k.boom(h,.6)};
const OUT={
 bowled:(k,t,h)=>{k.hiss(t+.5,.5,{f:900,to:300,peak:.12,attack:.3});k.thud(t+.7,.35);BROKEN(k,h)},
 run_out:(k,t,h)=>{k.hiss(t+.55,.8,{f:420,to:260,q:.6,peak:.25,attack:.1});BROKEN(k,h)},
 stumped:(k,t,h)=>{k.hiss(t+.8,.35,{f:700,to:1700,peak:.15,attack:.2});k.thud(h-.2,.5);BROKEN(k,h)},
 hit_wicket:(k,t,h)=>{k.whoosh(h-.5,.5);BROKEN(k,h)},
 lbw:(k,t,h)=>{k.thud(h,1.1);k.crowd(h+.08,1.3,.4);k.hiss(h+.65,.8,{f:300,to:1500,q:2,peak:.12,attack:.6});k.bell(h+1.45,76,.3);k.bell(h+1.6,83,.25);k.boom(h+1.45,.6)},
 caught:(k,t,h)=>{k.crack(t+.35);k.hiss(t+.5,h-t-.5,{f:1800,to:500,q:3,peak:.07,attack:.5});k.crowd(t+.6,1.6,.13);k.thud(h,1);k.hiss(h,.06,{f:1500,peak:.7,attack:.001})},
 other:(k,t,h)=>{k.wood(h,.5);k.wood(h+.1,.3);k.boom(h,.5)},
};
const CUE={
 six:(k,t,h)=>{k.crack(t+.3);k.hiss(t+.4,1.1,{f:500,to:2400,q:2.5,peak:.12,attack:.9});k.boom(h,1);k.brass(h,[48,55,60,64,67],1.1);k.brass(h+.5,[50,57,62,66,69],2.4,.14);k.crowd(h-.2,3.9,.5);k.claps(h+.7,2.4)},
 four:(k,t,h)=>{k.crack(t+.42);k.hiss(t+.55,1,{f:700,to:260,q:.7,peak:.16,attack:.1});k.thud(h,.9);k.brass(h,[53,60,65,69],1.5);k.crowd(h-.1,2.8,.34);k.claps(h+.3,1.9,.12)},
 wide:(k,t)=>{k.hiss(t+.35,.6,{f:1900,to:600,q:2,peak:.2,attack:.25});k.bell(t+.75,71,.16);k.bell(t+.95,66,.16)},
 nb:(k,t)=>{k.thud(t+.9,.9);for(const x of [1.3,1.56])k.brass(t+x,[58,59],.2,.12)},
 fh:(k,t)=>{CUE.nb(k,t);k.whoosh(t+2.2,.55);[60,64,67,72].forEach((n,i)=>k.brass(t+2.5+i*.13,[n],.3,.17));k.crack(t+3.08);k.boom(t+3.08,.7);k.brass(t+3.1,[60,67,72,76],1.7);k.crowd(t+3,2.4,.3)},
 mile:(k,t)=>{for(let i=0;i<17;i++)k.wood(t+.5+1.6*(i/17)**1.6,.16);k.boom(t+2.1,.5);[[60,64,67],[62,65,69],[64,67,72]].forEach((c,i)=>k.brass(t+2.1+i*.26,c,.4,.14));k.brass(t+2.9,[60,67,72,76],2.2,.13);k.claps(t+2,3.3,.18);k.crowd(t+2,3.4,.26)},
 win:(k,t)=>{k.boom(t+.55,.9);[[60,64,67],[60,64,67],[60,64,67],[65,69,72],[67,71,74]].forEach((c,i)=>k.brass(t+[.55,.8,.95,1.2,1.65][i],c,[.24,.15,.24,.45,.45][i],.14));k.brass(t+2.15,[60,67,72,76,79],3.4,.13);k.boom(t+2.15,1);for(const x of [1.1,1.7,2.5,3.2,4]){k.hiss(t+x,.9,{f:2600,to:400,q:.5,peak:.16,attack:.002});k.drum(t+x,.4)}k.crowd(t+.6,7,.5);k.claps(t+2,5,.17)},
 face:(k,t)=>{const [a,b]=CLASH.map(x=>t+x/1000);k.boom(t+.55,.6);for(let i=0;i<9;i++)k.drum(t+.65+i*.105,.14+i*.04);k.whoosh(a-.35,.35);k.metal(a,.28);k.boom(a,.6);for(let i=0;i<13;i++)k.drum(a+.3+.85*(i/13)**.7,.16+i*.035);k.whoosh(b-.45,.45);k.metal(b,.42);k.boom(b,.72);k.brass(b+.05,[45,52,57],2,.16);k.brass(b+1,[48,55,60,64],3,.13);k.crowd(b,5,.38);k.drum(b+1,.5);k.whoosh(t+8.3,.7)},
 on:(k,t)=>{[72,76,79].forEach((n,i)=>k.bell(t+i*.11,n,.2))},
};
export function cue(ctx,out,kind,t0){
 const f=CUE[kind],w=OUT[kind];if(!f&&!w)return false;
 const dry=ctx.createGain(),wet=ctx.createGain(),rev=ctx.createConvolver();rev.buffer=hall(ctx);wet.gain.value=.22;dry.connect(out);dry.connect(rev).connect(wet).connect(out);
 const k=kit(ctx,dry),h=t0+(HIT[kind]||900)/1000;
 if(!['on','face','nb','wide'].includes(kind))k.whoosh(t0,.6);
 if(w){w(k,t0,h);const s=kind==='lbw'?h+1.5:h+.1;k.crowd(s,3.4,.42);k.brass(s,[41,48,53,56],1.6,.13)}else f(k,t0,h);
 return true;
}

/* the board's own output */
let ctx=null,master=null,bus=null;
const saved=()=>{try{return localStorage.getItem(KEY)==='1'}catch{return false}};
const ready=()=>{if(ctx)return ctx;const A=globalThis.AudioContext||globalThis.webkitAudioContext;if(!A)return null;ctx=new A();master=ctx.createDynamicsCompressor();master.threshold.value=-14;master.ratio.value=6;const g=ctx.createGain();g.gain.value=.6;master.connect(g).connect(ctx.destination);return ctx};
export const soundOn=()=>saved();
/* on, but the browser is waiting for a tap or a key before it lets a page make noise */
export const soundBlocked=()=>saved()&&(!ready()||ctx.state!=='running');
export function hush(){if(!bus)return;const b=bus,t=ctx.currentTime;bus=null;b.gain.setTargetAtTime(0,t,.08);setTimeout(()=>b.disconnect(),700)}
export function play(kind,late=0){
 if(!saved()||!ready()||ctx.state!=='running')return false;
 hush();bus=ctx.createGain();bus.connect(master);return cue(ctx,bus,kind,ctx.currentTime+.03-Math.min(late,250)/1000);
}
export async function wake(){if(!saved()||!ready())return;try{await ctx.resume()}catch{}paint()}
export async function toggleSound(){
 if(saved()&&!soundBlocked()){hush();try{localStorage.setItem(KEY,'0')}catch{}}
 else{try{localStorage.setItem(KEY,'1')}catch{}if(ready())try{await ctx.resume()}catch{}play('on')}
 paint();
}
/* the button says what a press will do */
export function paint(root=document){
 const b=root.querySelector?.('.led-snd');if(!b)return;const on=saved(),stuck=on&&soundBlocked();
 b.classList.toggle('on',on&&!stuck);b.classList.toggle('ask',stuck);b.setAttribute('aria-label',on&&!stuck?'Turn sound off':'Turn sound on');b.title=b.getAttribute('aria-label');
}
