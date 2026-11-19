/* fixture-card.js — one upcoming match for a team page: date block, both crests, countdown, venue, Playing-XI state.
   Pure strings (inputs are passed in) so it renders the same everywhere and can be tested without a DOM.
   Wording stays "Team A / Team B"-neutral: no Home / Away labels. */
import {esc,icon} from './util.js';

const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],DAY=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
/* "YYYY-MM-DD[ HH:mm]" → {d,m,wd,time,ms} in local time, or null. Parsed by hand: Safari rejects the space-separated form. */
export function whenParts(str){
 str=String(str||'');
 /* ISO strings with Z / +05:30 are absolute instants: convert to the viewer's local clock first (else 07:00Z shows as 7:00 am instead of 12:30 pm IST). */
 if(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/i.test(str)){const z=new Date(str.replace(' ','T'));if(!isNaN(z)){const p=n=>String(n).padStart(2,'0');str=`${z.getFullYear()}-${p(z.getMonth()+1)}-${p(z.getDate())}T${p(z.getHours())}:${p(z.getMinutes())}`}}
 const m=/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(String(str||''));if(!m)return null;
 const dt=new Date(+m[1],+m[2]-1,+m[3],+(m[4]||0),+(m[5]||0));if(isNaN(dt))return null;
 const hasTime=m[4]!==undefined,h=dt.getHours(),t=hasTime?`${h%12||12}:${String(dt.getMinutes()).padStart(2,'0')} ${h<12?'am':'pm'}`:'';
 return {d:dt.getDate(),m:MON[dt.getMonth()],wd:DAY[dt.getDay()],time:t,ms:dt.getTime(),hasTime};
}
/* "Today" / "Tomorrow" / "In 3 days" / "Started" — whole calendar days, so 11 pm tonight is still "Today". */
export function dayDistance(parts,now=Date.now()){
 if(!parts)return {text:'Date TBD',tone:'dim',days:null};
 const sod=x=>{const d=new Date(x);return new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime()};
 const days=Math.round((sod(parts.ms)-sod(now))/864e5);
 if(days<0)return {text:'Past due',tone:'danger',days};
 if(days===0)return {text:parts.hasTime&&parts.ms<now?'Due now':'Today',tone:'warn',days};
 if(days===1)return {text:'Tomorrow',tone:'warn',days};
 return {text:`In ${days} days`,tone:'dim',days};
}
/* Calendar tile used by every fixture list (team page, tournament page). */
export function dateBlock(startsAt,cls=''){
 const p=whenParts(startsAt);
 return p?`<time class="fxc-date${cls?' '+cls:''}" datetime="${esc(String(startsAt).replace(' ','T'))}"><b>${p.d}</b><span>${p.m}</span><small>${p.wd}</small></time>`
  :`<div class="fxc-date tbd${cls?' '+cls:''}"><b>TBD</b><small>no date</small></div>`;
}
/* One-line "Today · 4:30 pm" with a tone, for compact rows (home page). */
export function whenLabel(startsAt,now=Date.now()){
 const p=whenParts(startsAt),dd=dayDistance(p,now);
 return {text:p?`${dd.text}${p.time?' · '+p.time:''}`:dd.text,tone:dd.tone};
}
/* Opponent line for a fixture, from this team's point of view. */
export function fixtureCard(f,{teamId,now=Date.now(),ok=false,can=false,name=x=>x,av=()=>''}={}){
 const opp=f.home===teamId?f.away:f.home,me=teamId,p=whenParts(f.startsAt),dd=dayDistance(p,now);
 const postponed=f.status==='postponed',tone=postponed?'danger':dd.tone==='danger'?'danger':dd.days===0&&!ok?'warn':ok?'ok':'';
 const date=dateBlock(f.startsAt);
 const chip=postponed?`<span class="fxc-chip" data-tone="danger">Postponed</span>`:`<span class="fxc-chip" data-tone="${dd.tone}">${esc(dd.text)}</span>`;
 const meta=[p?.time?`${icon('clock')}${esc(p.time)}`:'',f.venue?`${icon('pin')}${esc(f.venue)}`:'',f.label?esc(f.label):''].filter(Boolean).map(x=>`<span>${x}</span>`).join('');
 const xi=`<span class="fxc-xi" data-ok="${ok?1:0}" role="status">${icon(ok?'check':'users')}<span>Playing XI ${ok?'ready':'pending'}</span></span>`;
 const act=can?`<button class="btn sm ${ok?'':'primary'}" data-act="declarexi" data-id="${esc(f.id)}" data-team="${esc(teamId)}">${ok?icon('check'):icon('users')}<span>${ok?'Edit Playing XI':'Declare Playing XI'}</span></button>`:'';
 return `<article class="fxc" data-tone="${tone}" data-fx="${esc(f.id)}" aria-label="${esc(name(me))} versus ${esc(name(opp))}">
  ${date}
  <div class="fxc-main">
   <div class="fxc-top">${chip}</div>
   <div class="fxc-vs"><span class="fxc-t">${av(me,'sm')}<b>${esc(name(me))}</b></span><i class="fxc-x">vs</i><span class="fxc-t opp">${av(opp,'sm')}<b>${esc(name(opp))}</b></span></div>
   ${meta?`<div class="fxc-meta">${meta}</div>`:''}
  </div>
  <div class="fxc-side">${xi}${act}</div>
 </article>`;
}
export const fixtureList=(fixtures,opts)=>`<div class="fxc-list">${fixtures.map(f=>fixtureCard(f,opts)).join('')}</div>`;
