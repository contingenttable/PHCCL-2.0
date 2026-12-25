/* Which moment of the LED board plays next. Pure: no DOM, no clock of its own, so every rule here is tested (tests/led-events.test.js).
   Moments play in the order they happened. When play runs ahead of the show, the small ones give way: a wide from two balls ago is not news, a wicket is. */
import {EVENTS} from './ledfx/manifest.js';
export const pr=e=>EVENTS[e.id]?.pr||1;
const TTL=[0,9000,14000,22000,26000,35000,60000,120000,180000,300000];   // how long a moment of each priority may wait, in ms
const MAX=6,BUSY=19000;
export class LedQueue{
 constructor(){this.list=[];this.now=null}
 get size(){return this.list.length}
 push(events,at){for(const e of events)if(!this.list.some(x=>x.key===e.key)&&this.now?.key!==e.key)this.list.push({...e,at});this.trim(at)}
 trim(at){
  this.list=this.list.filter(e=>at-e.at<=TTL[pr(e)]);
  const wait=()=>this.list.reduce((n,e)=>n+(EVENTS[e.id]?.ms||3000),0),drop=()=>{const low=Math.min(...this.list.map(pr));if(low>4)return false;this.list.splice(this.list.findIndex(e=>pr(e)===low),1);return true};
  while((this.list.length>MAX||wait()>BUSY&&this.list.length>1)&&drop());
  if(this.list.length>MAX)this.list=this.list.slice(-MAX);
 }
 next(at){this.trim(at);const e=this.now=this.list.shift()||null;if(e)e.began=at;return e}
 /* something much bigger is waiting and the moment on screen has already made its point */
 cut(at){const e=this.now;return !!e&&this.list.some(x=>pr(x)-pr(e)>=3)&&at-e.began>(EVENTS[e.id]?.hit||1000)+1200}
 /* the umpire's signal was entered wrongly: forget those moments. true = the one on screen is among them */
 cancel(keys){const k=new Set(keys);this.list=this.list.filter(e=>!k.has(e.key));return !!this.now&&k.has(this.now.key)}
 clear(){this.list=[]}
}
