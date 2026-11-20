/* Hindi dates and times (pure, no DOM, same inputs as dt.js).
     "आज शाम 4:30 बजे"      "कल सुबह 9 बजे"      "शनिवार दोपहर 12 बजे"      "19 नवंबर 2026"
   Part of the day follows everyday Hindi: सुबह 4-11, दोपहर 12-3, शाम 4-7, रात 8 pm-3 am. Digits stay Western (as in the English UI). */
import {toDate,relDay,WDAY,MON} from './dt.js';

export const MON_HI=['जनवरी','फ़रवरी','मार्च','अप्रैल','मई','जून','जुलाई','अगस्त','सितंबर','अक्टूबर','नवंबर','दिसंबर'];
export const WDAY_HI=['रविवार','सोमवार','मंगलवार','बुधवार','गुरुवार','शुक्रवार','शनिवार'];

export function partOfDayHi(hour){
 return hour>=4&&hour<12?'सुबह':hour>=12&&hour<16?'दोपहर':hour>=16&&hour<20?'शाम':'रात';
}
/** 16:30 -> "शाम 4:30 बजे", 9:00 -> "सुबह 9 बजे", 00:15 -> "रात 12:15 बजे" */
export const clockHi=(h24,min=0)=>`${partOfDayHi(h24)} ${h24%12||12}${min?':'+String(min).padStart(2,'0'):''} बजे`;
export function timeHi(v){
 const d=toDate(v);return d?clockHi(d.getHours(),d.getMinutes()):'';
}
export const dayHi=v=>{const d=toDate(v);return d?`${d.getDate()} ${MON_HI[d.getMonth()]}`:''};
export const dateHi=v=>{const d=toDate(v);return d?`${d.getDate()} ${MON_HI[d.getMonth()]} ${d.getFullYear()}`:''};
/** "आज" / "कल" / weekday inside the coming week / "19 नवंबर" - same calendar-day rule as dt.relDay */
export function relDayHi(v,now=Date.now()){
 const d=toDate(v);if(!d)return '';
 const r=relDay(d,now);
 if(r==='Today')return 'आज';
 if(r==='Tomorrow')return 'कल';
 const i=WDAY.indexOf(r);
 return i>=0?WDAY_HI[i]:dayHi(d);
}
/** "आज शाम 4:30 बजे"; a date-only value ("2026-11-19") gives just the day, never an invented time */
export function whenHi(v,now=Date.now()){
 const d=toDate(v);if(!d)return '';
 const hasTime=typeof v!=='string'||/[T ]\d{2}:\d{2}/.test(v);
 return hasTime?`${relDayHi(d,now)} ${timeHi(d)}`:relDayHi(d,now);
}
/* sanity: the tables must line up with dt.js */
export const _aligned=MON.length===MON_HI.length&&WDAY.length===WDAY_HI.length;
