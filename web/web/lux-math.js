/* lux-math.js — pure helpers for the premium scoring / live layer. No DOM, no state: unit-tested in tests/lux.test.js. */

/* What just happened between two {r,w} marks of the same innings?  wicket beats everything; otherwise judge by runs added. */
export function eventOf(prev,next,last){
 if(!prev||!next)return null;
 if(next.w>prev.w)return 'wicket';
 const d=next.r-prev.r;
 /* `last` = what the newest ball really was ('six' | 'four' | 'run' | 'wicket' | ''). When known, a 4 or 6 banner needs a real boundary off the bat:
    4 byes, 2+2 with an overthrow, a wide + 3 … add up to 4 or 6 runs but are NOT boundaries. */
 if(last)return d>0?(last==='six'||last==='four'?last:'run'):null;
 return d===6?'six':d===4?'four':d>0?'run':null;
}

export const EVENT_TEXT={six:'SIX!',four:'FOUR!',wicket:'WICKET!',run:''};

/* Chase meter: a transparent, rule-of-thumb estimate (NOT a bookmaker prediction) of how the chase is going for the batting side.
   Compares the runs the side is on course to add (current rate × balls left, scaled by wickets in hand) with what it still needs. */
export function chaseMeter({target=0,runs=0,balls=0,total=0,wickets=0,maxWickets=10,bp=6}={}){
 if(!target||total<=0)return null;
 const need=target-runs,left=Math.max(0,total-balls);
 if(need<=0)return {pct:100,need:0,left,label:'Target reached',tone:'win'};
 if(left<=0||wickets>=maxWickets)return {pct:0,need,left,label:'Chase over',tone:'lose'};
 const rrr=need*bp/left,crr=balls?runs*bp/balls:rrr,inHand=Math.max(0,maxWickets-wickets)/maxWickets;
 const onCourse=(crr/bp)*left*Math.sqrt(inHand)+(left?Math.min(1,left/total)*need*.1:0);
 const z=2.2*((onCourse-need)/Math.max(need,6));
 const pct=Math.max(3,Math.min(97,Math.round(100/(1+Math.exp(-z)))));
 const tone=pct>=65?'good':pct>=40?'even':'tough';
 return {pct,need,left,rrr,crr,label:tone==='good'?'Chasing side ahead':tone==='even'?'Neck and neck':'Bowlers on top',tone};
}

/* Viewer announcements: only a SINGLE new delivery may raise a banner — a 5-second poll can hide several balls, and 1+3 must never read as FOUR. */
export const decideEvent=(prevNb,nb,ev)=>prevNb!=null&&nb-prevNb===1&&(ev==='six'||ev==='four'||ev==='wicket')?ev:null;

/* Fours + sixes for a batting-order map {id:{fours,sixes}}. */
export const boundaries=bm=>Object.values(bm||{}).reduce((a,z)=>({fours:a.fours+(z.fours||0),sixes:a.sixes+(z.sixes||0)}),{fours:0,sixes:0});

/* Latest (current) partnership of an innings, or null. */
export const currentPartnership=ps=>{const p=ps&&ps.at(-1);return p&&!p.ended?p:null};
