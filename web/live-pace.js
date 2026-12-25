/* How often a spectator's page asks for the score. Pure rules, no DOM; used by viewer-app.js and app.js.
   The hosting plan counts every request, also the ones its cache answers, so speed is spent where it is seen: on a page that shows a live match, and
   more slowly the more people are watching. An Admin can also slow it down for everybody, or pause it (live-control.js). */
export const MODES=['auto','slow','off'];
export const cleanMode=v=>MODES.includes(v)?v:'auto';
/* The LED board shows the ball while the ground is still cheering, so it asks every two seconds: always on a screen signed in for scoring (the ground's own), and for
   everybody while only a few people watch. */
export const BOARD_MS=2000,BOARD_FEW=5,BOARD_IDLE=10000;
export const IDLE_MS=30000,SLOW_MS=30000,OFF_MS=60000,REST_MS=10000,QUIET_AFTER=180000,QUIET_MS=20000,ASLEEP_AFTER=30*60000;
/* [people online up to, milliseconds between two requests] */
export const STEPS=[[30,5000],[100,10000],[300,20000],[Infinity,30000]];
export const stepFor=online=>STEPS.find(([n])=>(online??0)<=n)[1];
/* hot: the page on screen shows a live match. since: milliseconds since this page last saw a new ball. */
export function paceMs({loaded=true,mode='auto',hot=false,led=false,ground=false,online=null,since=60000}={}){
 if(!loaded)return 3000;
 if(mode==='off')return OFF_MS;
 if(since>ASLEEP_AFTER)return IDLE_MS;                                // no ball for half an hour: a page or a board that was left open
 const board=led&&(ground||mode!=='slow'&&online!=null&&online<=BOARD_FEW);
 if(board)return !hot?BOARD_IDLE:since>QUIET_AFTER?BOARD_MS*2:BOARD_MS;
 if(!hot)return IDLE_MS;
 if(mode==='slow')return SLOW_MS;
 const step=stepFor(online);
 if(since>QUIET_AFTER)return Math.max(step,QUIET_MS);               // drinks, innings break, rain
 return since<REST_MS?Math.max(step,REST_MS-since):step;            // the next ball is never bowled within seconds of the last one
}
/* What one spectator costs in an hour of live play, for the Admin's estimate: score requests plus the "who is watching" heartbeat. */
const HEARTBEAT_MS=40000;                                                 // presence.js WATCH_MS
export const perHour=(online,mode='auto')=>Math.round(3600000/(mode==='off'?OFF_MS:mode==='slow'?SLOW_MS:stepFor(online))+3600000/HEARTBEAT_MS);
