/* The event list of the LED board: one line for each thing that can happen, shared by the pictures, the sound, the queue, the settings and the gallery.
   No three.js here, so the board can read it before (or without) the 3D part. docs/LED-SHOW.md explains how to add an event. */
/* the instant that matters in each scene, in ms from its start */
export const HIT={strike:750,four:950,six:2900,bowled:1450,caught:1750,lbw:1150,run_out:1450,stumped:1350,hit_wicket:1300,other:700,hattrick:[700,1150,1600],clash:[1750,3050],open:{cuts:[600,1200,1800,2400],run:3000,ball:4800,bat:6600,a:7800,b:9600,clash:12600},toss:1700,nb:850,fh:1150};
/* the lighter version (led-moments.js) hits at other times; the sound follows it through these */
/* moments that are filmed (led-film.js, scripts/led-film/). len: seconds of film, after which its last frame is held; up: which part a very wide wall keeps, 1 = the top; word: when the big word comes in, 0 = no word;
   hit: only where the film strikes at another time than the 3D scene */
export const FILMS={
 face:{len:14.6,word:0},four:{len:3.88,word:2.7},six:{len:4.0,word:2.85},
 bowled:{len:4.2,word:3.2},caught:{len:4.2,word:3.5},lbw:{len:3.6,word:3.4},run_out:{len:4.0,word:3.2},stumped:{len:3.95,word:3.1},hit_wicket:{len:3.85,word:3.05},other:{len:1.4,word:1.45},
 hattrick:{len:3.35,word:2.3},fifty:{len:3.8,word:.95},hundred:{len:3.8,word:.95,file:'fifty'},wide:{len:1.7,word:1.25,up:.7},nb:{len:1.6,word:1.25,up:.05},fh:{len:3.2,word:1.35,up:.6,hit:2100}};
export const LITE_HIT={six:1550,four:1600,bowled:1350,run_out:1350,stumped:1250,hit_wicket:1150,lbw:1050,caught:1850,other:800};

export const GROUPS={boundary:'Fours and sixes',wicket:'Wickets',milestone:'Milestones',extra:'Extras',match:'Match and ceremony'};

/* Sound files, led3d/audio/<name>.mp3. All made by scripts/make-led-sounds.py. */
export const SOUNDS={bat:'Bat on tennis ball',batbig:'Full-blooded hit',bounce:'Ball bounce',grass:'Ball through grass',stumps:'Stumps knocked over',bails:'Bails off',pad:'Ball on pad',catch:'Ball into hands',step:'Shoe on the crease',coin:'Coin toss',whoosh:'Short whoosh',rise:'Rising air',boom:'Deep impact',metal:'Metal set down',clash:'Two crests meet',gleam:'Light over metal',tick:'Countdown beat',tension:'Heartbeat',roll:'Timpani roll',roar:'Stadium roar',cheer:'Short cheer',ooh:'Crowd gasp',applause:'Applause',achieve:'Achievement theme',triumph:'Trophy theme',opening:'Match opening score'};

/* id: [title, length ms, caption ms, priority 1-9, group, cues].  A cue is [sound, anchor, seconds from it, loudness]; anchor 0 = start, 's' = the strike, 'h' = the hit. */
const rows={
 four:['Four',5600,3000,4,'boundary',[['whoosh',0,.15,.3],['bat','s',0,1],['grass','s',.2,.75],['whoosh',0,2.45,.4],['metal',0,2.78,.55],['boom',0,2.78,.45],['cheer',0,2.6,.62],['applause',0,3,.4]]],
 six:['Six',6400,3500,5,'boundary',[['whoosh',0,.15,.35],['batbig','s',0,1],['rise','s',.15,.45],['roar','h',-.75,.8],['boom','h',0,.85],['metal','h',.03,.55],['applause','h',.9,.45]]],
 bowled:['Bowled',6400,3200,6,'wicket',[['bounce',0,.72,.4],['stumps','h',0,1],['boom','h',0,.55],['roar','h',.12,.7],['metal','h',1.8,.3]]],
 caught:['Caught',6400,3400,6,'wicket',[['bat',0,.02,.6],['ooh',0,.25,.35],['catch','h',0,1],['boom','h',0,.35],['roar','h',.1,.7],['metal','h',1.8,.3]]],
 lbw:['LBW',6400,3500,6,'wicket',[['pad','h',0,1],['cheer','h',.08,.55],['boom','h',1.05,.5],['ooh','h',1.1,.45],['metal','h',2.95,.3]]],
 run_out:['Run out',6400,3300,6,'wicket',[['grass',0,.15,.5],['stumps','h',0,1],['boom','h',0,.5],['roar','h',.12,.7],['metal','h',1.8,.3]]],
 stumped:['Stumped',6400,3100,6,'wicket',[['whoosh','h',-.6,.3],['bails','h',0,1],['boom','h',0,.45],['roar','h',.15,.65],['metal','h',1.8,.3]]],
 hit_wicket:['Hit wicket',6400,3000,6,'wicket',[['whoosh','h',-.6,.45],['stumps','h',0,.95],['boom','h',0,.45],['ooh','h',.12,.7],['metal','h',1.8,.3]]],
 other:['Wicket',4600,2000,6,'wicket',[['bails','h',0,.7],['boom','h',0,.5],['cheer','h',.1,.6],['metal','h',.8,.3]]],
 hattrick:['Hat-trick',6000,2700,8,'wicket',[['stumps',0,.7,.75],['stumps',0,1.15,.85],['stumps',0,1.6,1],['boom',0,1.6,.8],['roar',0,1.7,.85],['metal',0,2.35,.45],['applause',0,2.7,.5]]],
 duck:['Golden duck',5000,1900,5,'wicket',[['boom',0,.45,.4],['metal',0,.5,.45],['ooh',0,.7,.55]]],
 fifty:['Fifty',6000,2300,6,'milestone',[['whoosh',0,.2,.35],['metal',0,1,.55],['boom',0,1,.5],['achieve',0,.9,.7],['applause',0,1.4,.7]]],
 hundred:['Hundred',6400,2300,7,'milestone',[['whoosh',0,.2,.35],['clash',0,1,.6],['boom',0,1,.6],['achieve',0,.9,.8],['roar',0,1.1,.55],['applause',0,2,.7]]],
 partnership:['Partnership',5200,2100,4,'milestone',[['whoosh',0,.55,.35],['bat',0,1.3,.7],['metal',0,1.7,.45],['applause',0,1.9,.65]]],
 maiden:['Maiden over',5400,2700,3,'milestone',[['bounce',0,.5,.3],['bounce',0,.7,.3],['bounce',0,.9,.3],['bounce',0,1.1,.3],['bounce',0,1.3,.3],['bounce',0,1.5,.35],['metal',0,2.4,.35],['applause',0,2.6,.5]]],
 lastover:['Last over',4600,1700,4,'match',[['tension',0,.1,.8],['metal',0,1.3,.35]]],
 superover:['Super over',5400,2400,7,'match',[['roll',0,.1,.55],['clash',0,1.1,.5],['roar',0,1.7,.5],['tension',0,2.4,.5]]],
 tie:['Match tied',5800,2400,8,'match',[['whoosh',0,.4,.35],['clash',0,1.1,.55],['ooh',0,1.4,.55],['applause',0,2.2,.6]]],
 innings:['Innings break',6400,2700,6,'match',[['rise',0,.2,.35],['metal',0,2,.55],['boom',0,2.05,.5],['applause',0,2.4,.55]]],
 victory:['Victory',8000,2600,9,'match',[['rise',0,0,.35],['boom',0,1.3,.7],['roar',0,1.1,.8],['achieve',0,1.35,.85],['applause',0,3,.6]]],
 champion:['Champions',10000,4300,9,'match',[['triumph',0,.1,.9],['gleam',0,.7,.5],['boom',0,3.75,.6],['roar',0,3.7,.8],['applause',0,5,.6]]],
 potm:['Player of the match',6400,2200,8,'match',[['gleam',0,.5,.5],['metal',0,1.1,.45],['achieve',0,.7,.6],['applause',0,1.6,.6]]],
 toss:['Toss',5000,2300,3,'match',[['coin',0,0,.9],['metal',0,2.2,.4]]],
 lineup:['Playing XI',9000,900,3,'match',[['whoosh',0,.2,.4],['metal',0,1,.45],['applause',0,1.3,.35]]],
 countdown:['Countdown',10000,400,9,'match',[...Array(10)].map((_,i)=>['tick',0,i+.12,i>6?.95:.7]).concat([['rise',0,7.6,.5]])],
 face:['Match opening',17600,13500,2,'match',[['opening',0,0,1],['step',0,.72,.5],['step',0,1,.5],['bat',0,1.5,.35],['tension',0,1.8,.4],['step',0,3.15,.4],['step',0,3.45,.45],['step',0,3.75,.5],['step',0,4.35,.6],['whoosh',0,4.8,.7],['ooh',0,5.3,.25],['batbig',0,6.6,1],['whoosh',0,7.0,.6],['boom',0,7.8,.5],['whoosh',0,9.45,.5],['boom',0,9.6,.5],['whoosh',0,11.9,.55],['clash',0,12.6,.9],['boom',0,12.6,.8],['roar',0,12.7,.75],['applause',0,14.2,.4]]],
 wide:['Wide',2900,700,1,'extra',[['whoosh',0,.45,.5],['step',0,.9,.25]]],
 nb:['No ball',2900,1000,2,'extra',[['step','h',0,.9],['boom','h',.02,.25],['ooh','h',.12,.25]]],
 fh:['Free hit',3300,900,4,'extra',[['whoosh',0,.3,.35],['metal',0,.8,.4],['batbig','h',0,.85],['cheer','h',.1,.45]]],
};
const LITE={bowled:'wkt',caught:'wkt',lbw:'wkt',run_out:'wkt',stumped:'wkt',hit_wicket:'wkt',other:'wkt',hattrick:'wkt',four:'four',six:'six',wide:'wide',nb:'nb',fh:'fh',victory:'win',champion:'win',tie:'win',face:'',lineup:'',countdown:''};
export const EVENTS=Object.fromEntries(Object.entries(rows).map(([id,[label,ms,cap,pr,group,cues]])=>[id,{id,label,ms,cap,pr,group,cues,band:group==='extra',full:id==='face',lite:LITE[id]??'mile',
 hit:({wide:900,hattrick:1600,toss:HIT.toss}[id]??(typeof HIT[id]==='number'?HIT[id]:1000))}]));
/* when each sound of an event plays, in seconds from the start. lite: the times of the lighter picture; film: those of the film, where the metal falls with the word */
export function cuesOf(id,lite=false,film=false){
 const e=EVENTS[id];if(!e)return[];const strike=lite?.32:HIT.strike/1000,full=(typeof HIT[id]==='number'?HIT[id]:e.hit)/1000,hit=lite&&LITE_HIT[id]?LITE_HIT[id]/1000:film&&FILMS[id]?.hit?FILMS[id].hit/1000:full;
 return e.cues.map(([s,a,at,g])=>({s,at:Math.max(0,film&&s==='metal'&&FILMS[id]?.word?FILMS[id].word:a==='s'?strike+at:a==='h'?hit+at:lite&&LITE_HIT[id]&&at>1?at+hit-full:at),g}));
}
