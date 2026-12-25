/* The event list of the LED board: one line for each thing that can happen, shared by the pictures, the sound, the queue, the settings and the gallery.
   No three.js here, so the board can read it before (or without) the 3D part. docs/LED-SHOW.md explains how to add an event. */
/* the instant that matters in each scene, in ms from its start */
export const HIT={strike:750,four:950,six:2900,bowled:1450,caught:1750,lbw:1150,run_out:1450,stumped:1350,hit_wicket:1300,other:700,hattrick:[700,1150,1600],clash:[1750,3050],open:{cuts:[600,1200,1800,2400],run:3000,ball:4800,bat:6600,a:7800,b:9600,clash:12600},toss:1700,nb:850,fh:1150};
/* the lighter version (led-moments.js) hits at other times; the sound follows it through these */
/* moments that are filmed (led-film.js, scripts/led-film/). len: seconds of film, after which its last frame is held; up: which part a very wide wall keeps, 1 = the top; word: when the big word comes in, 0 = no word;
   hit: only where the film strikes at another time than the 3D scene */
export const FILMS={
 face:{len:14.6,word:0},four:{len:3.85,word:2.2},six:{len:4.0,word:2.4},
 bowled:{len:4,word:2.55,hit:2400,file:'wicket'},caught:{len:4,word:2.55,hit:2400,file:'wicket'},lbw:{len:4,word:2.55,hit:2400,file:'wicket'},run_out:{len:4,word:2.55,hit:2400,file:'wicket'},stumped:{len:4,word:2.55,hit:2400,file:'wicket'},hit_wicket:{len:4,word:2.55,hit:2400,file:'wicket'},other:{len:4,word:2.55,hit:2400,file:'wicket'},hattrick:{len:4,word:2.55,hit:2400,file:'wicket'},
 fifty:{len:3.8,word:.95,up:.4},hundred:{len:3.8,word:.95,file:'fifty',up:.4},wide:{len:1.68,word:1.25,up:.6},nb:{len:1.68,word:1.25,up:.2},fh:{len:3.2,word:1.35,up:.6,hit:2100}};
export const LITE_HIT={six:1550,four:1600,bowled:1350,run_out:1350,stumped:1250,hit_wicket:1150,lbw:1050,caught:1850,other:800};

export const GROUPS={boundary:'Fours and sixes',wicket:'Wickets',milestone:'Milestones',extra:'Extras',match:'Match and ceremony'};

/* Sound files, led3d/audio/<name>.mp3. The crowd is real (scripts/make-led-crowd.py), the rest is made by scripts/make-led-sounds.py. */
export const SOUNDS={bat:'Bat on tennis ball',batbig:'Full-blooded hit',bounce:'Ball bounce',grass:'Ball through grass',stumps:'Stumps knocked over',bails:'Bails off',pad:'Ball on pad',catch:'Ball into hands',step:'Shoe on the crease',coin:'Coin toss',whoosh:'Short whoosh',rise:'Rising air',boom:'Deep impact',metal:'Metal set down',clash:'Two crests meet',gleam:'Light over metal',tick:'Countdown beat',tension:'Heartbeat',roll:'Timpani roll',roar:'Stadium roar',cheer:'Short cheer',ooh:'Crowd gasp',applause:'Applause',achieve:'Crowd celebrating',triumph:'Crowd at the trophy',opening:'Crowd at the match opening'};

/* id: [title, length ms, caption ms, priority 1-9, group, cues].  A cue is [sound, anchor, seconds from it, loudness]; anchor 0 = start, 's' = the strike, 'h' = the hit. */
const rows={
 four:['Four',5600,3000,4,'boundary',[['bat','s',0,1],['cheer','s',.25,.9],['applause',0,2,.7]]],
 six:['Six',6400,3500,5,'boundary',[['batbig','s',0,1],['roar','s',.2,1],['applause',0,3.2,.7]]],
 bowled:['Bowled',6400,3200,6,'wicket',[['stumps','h',0,1],['roar','h',.12,.95]]],
 caught:['Caught',6400,3400,6,'wicket',[['bat','h',-.9,.6],['ooh','h',-.8,.6],['catch','h',0,1],['roar','h',.1,.95]]],
 lbw:['LBW',6400,3500,6,'wicket',[['pad','h',0,1],['cheer','h',.08,.8],['roar','h',.9,.8]]],
 run_out:['Run out',6400,3300,6,'wicket',[['stumps','h',0,1],['roar','h',.12,.95]]],
 stumped:['Stumped',6400,3100,6,'wicket',[['bails','h',0,1],['roar','h',.15,.9]]],
 hit_wicket:['Hit wicket',6400,3000,6,'wicket',[['stumps','h',0,.95],['ooh','h',.12,.9],['cheer','h',.5,.7]]],
 other:['Wicket',4600,2000,6,'wicket',[['bails','h',0,.7],['cheer','h',.1,.85]]],
 hattrick:['Hat-trick',6000,2700,8,'wicket',[['stumps','h',0,1],['roar','h',.1,1],['applause','h',1.4,.8]]],
 duck:['Golden duck',5000,1900,5,'wicket',[['boom',0,.45,.4],['metal',0,.5,.45],['ooh',0,.7,.55]]],
 fifty:['Fifty',6000,2300,6,'milestone',[['achieve',0,.4,.9],['applause',0,1,.8]]],
 hundred:['Hundred',6400,2300,7,'milestone',[['achieve',0,.3,1],['roar',0,.9,.8],['applause',0,2,.8]]],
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
 face:['Match opening',17600,13500,2,'match',[['opening',0,0,1],['step',0,3.15,.4],['step',0,3.45,.45],['step',0,3.75,.5],['batbig',0,6.6,1]]],
 wide:['Wide',2900,700,1,'extra',[['ooh',0,.5,.5]]],
 nb:['No ball',2900,1000,2,'extra',[['step','h',0,.6],['ooh','h',.12,.6]]],
 fh:['Free hit',3300,900,4,'extra',[['cheer',0,.4,.6],['batbig','h',0,.85],['cheer','h',.1,.8]]],
};
const LITE={bowled:'wkt',caught:'wkt',lbw:'wkt',run_out:'wkt',stumped:'wkt',hit_wicket:'wkt',other:'wkt',hattrick:'wkt',four:'four',six:'six',wide:'wide',nb:'nb',fh:'fh',victory:'win',champion:'win',tie:'win',face:'',lineup:'',countdown:''};
export const EVENTS=Object.fromEntries(Object.entries(rows).map(([id,[label,ms,cap,pr,group,cues]])=>[id,{id,label,ms,cap,pr,group,cues,band:group==='extra',full:id==='face',lite:LITE[id]??'mile',
 hit:({wide:900,hattrick:1600,toss:HIT.toss}[id]??(typeof HIT[id]==='number'?HIT[id]:1000))}]));
/* when each sound of an event plays, in seconds from the start. lite: the times of the lighter picture; film: those of the film, where the metal falls with the word */
export function cuesOf(id,lite=false,film=false){
 const e=EVENTS[id];if(!e)return[];const strike=lite?.32:HIT.strike/1000,full=(typeof HIT[id]==='number'?HIT[id]:e.hit)/1000,hit=lite&&LITE_HIT[id]?LITE_HIT[id]/1000:film&&FILMS[id]?.hit?FILMS[id].hit/1000:full;
 return e.cues.map(([s,a,at,g])=>({s,at:Math.max(0,film&&s==='metal'&&FILMS[id]?.word?FILMS[id].word:a==='s'?strike+at:a==='h'?hit+at:lite&&LITE_HIT[id]&&at>1?at+hit-full:at),g}));
}
