/* The event list of the LED board: one line for each thing that can happen, shared by the animations (led-gfx.js), the sound, the queue, the settings and the gallery.
   docs/LED-SHOW.md explains how to add an event. */
/* the instants that matter in each animation, in ms from its start; picture and sound both go by them. strike: the bat meets the ball */
export const STRIKE={four:500,six:500,caught:450,fh:850};
export const HIT={four:1450,six:2150,bowled:1300,caught:1900,lbw:1300,run_out:1350,stumped:1150,hit_wicket:1150,other:900,hattrick:[700,1150,1600],duck:900,fifty:900,hundred:900,maiden:1700,toss:1700,wide:800,nb:800,fh:850,
 open:{day:600,ball:2700,a:3700,b:6100,clash:8500}};

export const GROUPS={boundary:'Fours and sixes',wicket:'Wickets',milestone:'Milestones',extra:'Extras',match:'Match and ceremony'};

/* Sound files, ledfx/audio/<name>.mp3. The crowd is real (scripts/make-led-crowd.py), bat, ball and stumps are made by scripts/make-led-sounds.py. */
export const SOUNDS={bat:'Bat on tennis ball',batbig:'Full-blooded hit',bounce:'Ball bounce',stumps:'Stumps knocked over',bails:'Bails off',pad:'Ball on leg',catch:'Ball into hands',step:'Shoe on the crease',coin:'Coin toss',whoosh:'Short whoosh',tick:'Countdown beat',roar:'Stadium roar',cheer:'Short cheer',ooh:'Crowd gasp',applause:'Applause',achieve:'Crowd celebrating',triumph:'Crowd at the trophy',opening:'Crowd at the match opening'};

/* id: [title, length ms, caption ms, priority 1-9, group, cues].  A cue is [sound, anchor, seconds from it, loudness]; anchor 0 = start, 's' = the strike, 'h' = the hit. */
const O=HIT.open,rows={
 four:['Four',4800,2100,4,'boundary',[['bat','s',0,1],['cheer','h',-.2,.9],['applause','h',.5,.7]]],
 six:['Six',5600,2900,5,'boundary',[['batbig','s',0,1],['ooh','s',.4,.5],['roar','h',0,1],['applause','h',1.2,.7]]],
 bowled:['Bowled',5600,2400,6,'wicket',[['stumps','h',0,1],['roar','h',.12,.95]]],
 caught:['Caught',5800,2900,6,'wicket',[['bat','s',0,.7],['ooh','s',.2,.6],['catch','h',0,1],['roar','h',.1,.95]]],
 lbw:['LBW',5600,2600,6,'wicket',[['pad','h',0,1],['cheer','h',.08,.8],['roar','h',.9,.8]]],
 run_out:['Run out',5600,2500,6,'wicket',[['stumps','h',0,1],['roar','h',.12,.95]]],
 stumped:['Stumped',5600,2300,6,'wicket',[['bails','h',0,1],['roar','h',.15,.9]]],
 hit_wicket:['Hit wicket',5600,2300,6,'wicket',[['stumps','h',0,.95],['ooh','h',.12,.9],['cheer','h',.5,.7]]],
 other:['Wicket',4800,2000,6,'wicket',[['bails','h',0,.7],['cheer','h',.1,.85]]],
 hattrick:['Hat-trick',6200,3000,8,'wicket',[['stumps',0,.7,.8],['stumps',0,1.15,.9],['stumps',0,1.6,1],['roar',0,1.7,1],['applause',0,3,.8]]],
 duck:['Golden duck',4800,2000,5,'wicket',[['ooh','h',-.1,.7],['cheer','h',.6,.6]]],
 fifty:['Fifty',5800,2300,6,'milestone',[['achieve',0,.4,.9],['applause',0,1,.8]]],
 hundred:['Hundred',6400,2500,7,'milestone',[['achieve',0,.3,1],['roar',0,.9,.8],['applause',0,2,.8]]],
 partnership:['Partnership',5000,2000,4,'milestone',[['bat',0,.9,.6],['applause',0,1.1,.75]]],
 maiden:['Maiden over',5000,2300,3,'milestone',[...[0,1,2,3,4,5].map(i=>['bounce',0,.5+i*.2,.35]),['applause',0,1.8,.6]]],
 lastover:['Last over',4400,1700,4,'match',[['cheer',0,.4,.8]]],
 superover:['Super over',5200,2200,7,'match',[['roar',0,.6,.9],['applause',0,2,.6]]],
 tie:['Match tied',5400,2200,8,'match',[['ooh',0,.6,.8],['applause',0,1.6,.8]]],
 innings:['Innings break',5800,2300,6,'match',[['applause',0,.4,.9]]],
 victory:['Victory',8000,2600,9,'match',[['roar',0,.5,.9],['achieve',0,1,.85],['applause',0,3,.7]]],
 champion:['Champions',10000,3600,9,'match',[['triumph',0,.1,.9],['roar',0,1.2,.8],['applause',0,5,.6]]],
 potm:['Player of the match',6200,2300,8,'match',[['achieve',0,.5,.7],['applause',0,1.4,.7]]],
 toss:['Toss',5000,2200,3,'match',[['coin',0,.3,.9],['cheer','h',0,.5]]],
 lineup:['Playing XI',9000,900,3,'match',[['applause',0,.6,.6]]],
 countdown:['Countdown',10000,400,9,'match',[...Array(10)].map((_,i)=>['tick',0,i+.12,i>6?.95:.7]).concat([['cheer',0,7.5,.7]])],
 face:['Match opening',13600,10200,2,'match',[['opening',0,0,1],['whoosh',0,O.day/1000,.5],['stumps',0,O.ball/1000,1],['whoosh',0,O.a/1000-.3,.6],['whoosh',0,O.b/1000-.3,.6]]],
 wide:['Wide',2900,900,1,'extra',[['ooh','h',-.2,.6]]],
 nb:['No ball',2900,1100,2,'extra',[['step','h',0,.7],['ooh','h',.12,.6]]],
 fh:['Free hit',3400,1300,4,'extra',[['batbig','s',0,.85],['cheer','s',.1,.9]]],
};
const point=v=>Array.isArray(v)?v.at(-1):v;
export const EVENTS=Object.fromEntries(Object.entries(rows).map(([id,[label,ms,cap,pr,group,cues]])=>[id,{id,label,ms,cap,pr,group,cues,band:group==='extra',full:id==='face',hit:point(HIT[id])??1000}]));
/* when each sound of an event plays, in seconds from the start */
export function cuesOf(id){const e=EVENTS[id];return e?e.cues.map(([s,a,at,g])=>({s,at:Math.max(0,(a==='s'?STRIKE[id]:a==='h'?e.hit:0)/1000+at),g})):[]}
