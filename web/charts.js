/* Dependency-free SVG charts. Colours come from CSS variables so light/dark themes just work. */
import {esc} from './util.js';
const W=640,H=210,P={l:34,r:12,t:14,b:26};
const empty=t=>`<div class="empty-chart">${esc(t)}</div>`;
const grid=(max,steps=4)=>{let s='';for(let i=0;i<=steps;i++){const v=Math.round(max*i/steps),y=H-P.b-(H-P.t-P.b)*i/steps;s+=`<line class="gl" x1="${P.l}" x2="${W-P.r}" y1="${y}" y2="${y}"/><text class="gt" x="${P.l-6}" y="${y+4}" text-anchor="end">${v}</text>`}return s};
export function manhattan(series){
 if(!series.length)return empty('No overs bowled yet');
 const max=Math.max(6,...series.map(o=>o.runs)),iw=W-P.l-P.r,bw=iw/series.length,ih=H-P.t-P.b;let s=grid(max);
 series.forEach((o,i)=>{const h=ih*o.runs/max,x=P.l+i*bw+bw*.16,w=bw*.68,y=H-P.b-h;
  s+=`<rect class="cbar" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(h,1).toFixed(1)}" rx="3"><title>Over ${o.over}: ${o.runs} runs, ${o.wickets} wkts</title></rect>`;
  for(let k=0;k<o.wickets;k++)s+=`<circle class="wk" cx="${(x+w/2).toFixed(1)}" cy="${(y-7-k*10).toFixed(1)}" r="4"/>`;
  if(series.length<=20||i%2===0)s+=`<text class="gt" x="${(x+w/2).toFixed(1)}" y="${H-8}" text-anchor="middle">${o.over}</text>`});
 return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Runs per over (Manhattan)">${s}</svg>`;
}
export function worm(lines,maxOvers){
 const live=lines.filter(l=>l.pts.length);if(!live.length)return empty('No data yet');
 const xmax=Math.max(maxOvers||1,...live.map(l=>l.pts.length)),ymax=Math.max(10,...live.map(l=>l.pts.at(-1)))*1.05;
 const X=i=>P.l+(W-P.l-P.r)*i/xmax,Y=v=>H-P.b-(H-P.t-P.b)*v/ymax;let s=grid(Math.round(ymax));
 for(let i=0;i<=xmax;i+=Math.max(1,Math.ceil(xmax/10)))s+=`<text class="gt" x="${X(i)}" y="${H-8}" text-anchor="middle">${i}</text>`;
 live.forEach((l,li)=>{const pts=[0,...l.pts];s+=`<polyline class="line l${li}" fill="none" points="${pts.map((v,i)=>`${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}"/>`;
  (l.wk||[]).forEach(i=>s+=`<circle class="wk" cx="${X(i+1).toFixed(1)}" cy="${Y(pts[i+1]).toFixed(1)}" r="4.5"/>`)});
 const lg=live.map((l,i)=>`<span class="lgd"><i class="sw l${i}"></i>${esc(l.name)}</span>`).join('');
 return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Run progression (Worm)">${s}</svg><div class="legend">${lg}<span class="lgd"><i class="sw wkd"></i>Wicket</span></div>`;
}
export function donut(parts,centre=''){
 const tot=parts.reduce((a,p)=>a+p.value,0);if(!tot)return empty('No balls yet');
 let a=-Math.PI/2,s='';const R=56,r=36,cx=70,cy=70;
 for(const[i,p]of parts.entries()){if(!p.value)continue;const b=a+2*Math.PI*p.value/tot,big=b-a>Math.PI?1:0;
  const pt=(rad,ang)=>`${(cx+rad*Math.cos(ang)).toFixed(2)},${(cy+rad*Math.sin(ang)).toFixed(2)}`;
  if(p.value===tot)s+=`<circle cx="${cx}" cy="${cy}" r="${(R+r)/2}" fill="none" class="arc c${i}" stroke-width="${R-r}"/>`;
  else s+=`<path class="arc c${i}" d="M${pt(R,a)} A${R},${R} 0 ${big} 1 ${pt(R,b)} L${pt(r,b)} A${r},${r} 0 ${big} 0 ${pt(r,a)}Z"><title>${esc(p.label)}: ${p.value}</title></path>`;a=b}
 const lg=parts.filter(p=>p.value).map(p=>`<li><i class="sw c${parts.indexOf(p)}"></i>${esc(p.label)} <b>${p.value}</b></li>`).join('');
 return `<div class="donut"><svg viewBox="0 0 140 140" role="img" aria-label="Scoring breakdown">${s}<text x="70" y="75" text-anchor="middle" class="dc">${esc(centre)}</text></svg><ul>${lg}</ul></div>`;
}
export function spark(vals,{w=132,h=38}={}){
 if(!vals.length)return '';const max=Math.max(10,...vals.map(v=>v.runs)),bw=w/vals.length;
 return `<svg class="spark" viewBox="0 0 ${w} ${h}" role="img" aria-label="Recent scores">${vals.map((v,i)=>{const bh=Math.max(3,(h-6)*v.runs/max);return `<rect class="${v.out?'sb':'sb no'}" x="${(i*bw+3).toFixed(1)}" y="${(h-bh).toFixed(1)}" width="${(bw-6).toFixed(1)}" height="${bh.toFixed(1)}" rx="3"><title>${v.runs}${v.out?'':'*'} (${v.balls})</title></rect>`}).join('')}</svg>`;
}
export function ring(pct,label,sub=''){
 const R=30,C=2*Math.PI*R,d=C*Math.max(0,Math.min(100,pct))/100;
 return `<div class="ring"><svg viewBox="0 0 76 76" role="img" aria-label="${esc(label)}"><circle class="rb" cx="38" cy="38" r="${R}"/><circle class="rf" cx="38" cy="38" r="${R}" stroke-dasharray="${d.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 38 38)"/><text x="38" y="43" text-anchor="middle">${esc(label)}</text></svg>${sub?`<small>${esc(sub)}</small>`:''}</div>`;
}
