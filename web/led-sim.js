/* A pretend match for testing the LED show. It exists only in this tab's memory: no database, no network, no saved league, and its score is counted here,
   not by the scoring engine. The board reads it exactly as it reads a published match. */
const NAMES={a:['Aarav Singh','Vikram Rao','Imran Khan','Rohit Sinha','Deepak Jha','Sameer Ali','Nitin Raj','Ajay Verma','Karan Das','Manoj Roy','Farhan Ahmed'],b:['Suresh Kumar','Ankit Mishra','Rahul Dev','Faisal Noor','Gaurav Sen','Harsh Vardhan','Ishaan Gupta','Tarun Bose','Omkar Nath','Prem Lal','Zaid Anwar']};
export const TEAMS=[{name:'Riverside Eagles',logo:''},{name:'Capital Falcons',logo:''}];
const over=b=>`${Math.floor(b/6)}.${b%6}`,copy=x=>JSON.parse(JSON.stringify(x));
export class Sim{
 constructor({overs=5}={}){this.o=overs;this.past=[];this.s={toss:null,xi:null,done:false,winner:'',result:'',tie:false,so:null,pom:'',fin:false,inns:[]};this.innings('a')}
 innings(k,target=null){this.s.inns.push({k,target,live:true,runs:0,w:0,balls:0,log:[],fow:[],ex:{wide:0,noBall:0,bye:0,legBye:0,penalty:0,overthrow:0},bat:NAMES[k].slice(0,2).map(this.fresh),bowl:[],st:0,ns:1,fh:false})}
 fresh=name=>({name,runs:0,balls:0,fours:0,sixes:0,out:null});
 save(){this.past.push(copy(this.s));if(this.past.length>60)this.past.shift()}
 undo(){if(this.past.length)this.s=this.past.pop()}
 get cur(){return this.s.inns.at(-1)}
 bowlerOf(i){const n=NAMES[i.k==='a'?'b':'a'][10-Math.floor(i.balls/6)%4];let b=i.bowl.find(x=>x.name===n);if(!b)i.bowl.push(b={name:n,balls:0,runs:0,wickets:0});return b}
 /* one delivery. e: {b,wd,nb,by,lb,ot,k} as in the public snapshot */
 ball(e={}){
  if(this.s.done)return;this.save();let i=this.cur;if(!i.live){this.innings('b',i.runs+1);i=this.cur}
  const legal=!e.wd&&!e.nb,bw=this.bowlerOf(i),p=i.bat[i.st],bat=e.b||0,all=bat+(e.wd||0)+(e.nb||0)+(e.by||0)+(e.lb||0),ev={...e};
  i.runs+=all;bw.runs+=bat+(e.wd||0)+(e.nb||0);for(const [k,f] of [['wd','wide'],['nb','noBall'],['by','bye'],['lb','legBye']])i.ex[f]+=e[k]||0;
  if(!e.wd)p.balls++;p.runs+=bat;if(!e.ot){if(bat===4)p.fours++;if(bat===6)p.sixes++}
  const tag=over(i.balls+(legal?1:0));if(legal){i.balls++;bw.balls++}
  if(bat>=4||e.k)ev.s=p.name;
  if(e.k){ev.p=p.name;ev.bw=bw.name;if(['caught','stumped','run_out'].includes(e.k))ev.f=e.f||NAMES[i.k==='a'?'b':'a'][e.k==='stumped'?0:3];p.out=e.k;i.w++;if(e.k!=='run_out')bw.wickets++;i.fow.push({r:i.runs,w:i.w,n:p.name,b:i.balls});
   const next=NAMES[i.k][i.bat.length];if(next)i.bat.push(this.fresh(next)),i.st=i.bat.length-1}
  i.log.push({ball:tag,text:'',ev});i.fh=!!e.nb||i.fh&&!legal;
  if((bat+(e.by||0)+(e.lb||0))%2)[i.st,i.ns]=[i.ns,i.st];if(legal&&i.balls%6===0)[i.st,i.ns]=[i.ns,i.st];
  if(i.w>=10||i.balls>=this.o*6||i.target&&i.runs>=i.target){i.live=false;i.fh=false;if(i.target)this.finish()}
 }
 finish(){const [a,b]=this.s.inns;const x=b.runs-a.runs;this.s.done=x!==0;if(x===0){this.s.level=true;return}this.end(x>0?TEAMS[1].name:TEAMS[0].name,x>0?`${TEAMS[1].name} won by ${10-b.w} wickets`:`${TEAMS[0].name} won by ${-x} runs`)}
 end(winner,result,{fin=this.s.fin}={}){Object.assign(this.s,{done:true,winner,result,tie:!winner,fin,pom:winner?this.s.inns.flatMap(i=>i.bat).sort((p,q)=>q.runs-p.runs)[0].name:''});for(const i of this.s.inns)i.live=false}
 /* jumps to a place in the match, as if the scorer had played up to there */
 set(f){this.save();f(this.s,this.cur)}
 toss(){this.set(s=>{s.toss={winner:TEAMS[0].name,elected:'bat'}})}
 xi(){this.set(s=>{s.xi=Object.fromEntries(['a','b'].map(k=>[k,{names:NAMES[k],captain:NAMES[k][2],keeper:NAMES[k][0]}]))})}
 near(runs){this.set((s,i)=>{const p=i.bat[i.st],d=runs-p.runs;p.runs=runs;p.balls+=Math.max(1,Math.round(Math.abs(d)*.6));p.fours=Math.floor(runs/12);p.sixes=Math.floor(runs/20);i.runs+=d})}
 lateOver(){this.set((s,i)=>{const d=(this.o-1)*6-1-i.balls;if(d>0){i.balls+=d;i.skip=(i.skip||0)+d}})}
 close(){this.set((s,i)=>{i.live=false;i.fh=false})}
 superOver(){this.set(s=>{s.so={round:(s.so?.round||0)+1,status:'live',winner:'',teams:TEAMS.map(t=>({name:t.name,runs:0,wickets:0,overs:'0.0'}))}})}
 win(fin=false){this.save();this.end(TEAMS[0].name,`${TEAMS[0].name} won by 24 runs`,{fin})}
 tied(){this.save();this.end('','Match tied')}
 snap(){
  const s=this.s,inn=s.inns.map(i=>{const T=i.k==='a'?0:1,log=i.log,cut=log.findLastIndex((c,x)=>x<log.length-1&&/\.6$|\.0$/.test(c.ball)&&!c.ev.wd&&!c.ev.nb),mini=c=>({ot:c.ev.ot||0,bat:c.ev.b||0,wide:c.ev.wd||0,noBall:c.ev.nb||0,bye:c.ev.by||0,legBye:c.ev.lb||0,wicket:c.ev.k||null});
   return{batting:TEAMS[T].name,bowling:TEAMS[1-T].name,runs:i.runs,wickets:i.w,overs:over(i.balls),balls:i.balls,nb:log.length,runRate:i.balls?+(i.runs*6/i.balls).toFixed(2):0,target:i.target,live:i.live&&!s.done,fh:i.fh||undefined,extras:i.ex,
    striker:i.live?i.bat[i.st]?.name||'':'',nonStriker:i.live?i.bat[i.ns]?.name||'':'',bowler:i.live?this.bowlerOf(i).name:'',batters:i.bat,bowlers:i.bowl,recent:log.slice(-8).map(mini),thisOver:log.slice(cut+1).slice(-12).map(mini),fow:i.fow,commentary:log.slice(-40),km:[],ovr:[]}});
  return copy({teamA:TEAMS[0].name,teamB:TEAMS[1].name,teamALogo:TEAMS[0].logo,teamBLogo:TEAMS[1].logo,overs:this.o,bp:6,mw:10,status:s.done?'completed':'live',result:s.result,nr:false,ko:false,fin:s.fin,so:s.so||undefined,led:'',pom:s.pom,venue:'Test match',scheduledAt:'',startedAt:'',tournament:'LED test',winner:s.winner,tie:s.tie,toss:s.toss,xi:s.xi||undefined,squads:{a:NAMES.a,b:NAMES.b},innings:inn});
 }
 row(){return{id:'sim',updatedAt:new Date().toISOString(),snap:this.snap()}}
}
/* a short match that meets every kind of moment once, for "Play a whole match" */
export const SCRIPT=[x=>x.toss(),x=>x.xi(),x=>x.ball({b:1}),x=>x.ball({b:4}),x=>x.ball({b:6}),x=>x.ball({b:6}),x=>x.ball({wd:1}),x=>x.ball({nb:1}),x=>x.ball({b:4}),x=>x.ball({}),x=>x.ball({k:'bowled'}),x=>x.ball({k:'caught'}),x=>x.ball({k:'lbw'}),x=>x.near(47),x=>x.ball({b:6}),x=>x.near(97),x=>x.ball({b:4}),x=>x.ball({k:'run_out'}),
 x=>x.lateOver(),x=>x.ball({b:1}),x=>x.ball({k:'stumped'}),x=>x.close(),x=>x.ball({}),x=>x.ball({}),x=>x.ball({}),x=>x.ball({}),x=>x.ball({}),x=>x.ball({}),x=>x.ball({k:'hit_wicket'}),x=>x.win(true)];

/* one example of each event, for the gallery */
const A=TEAMS[0].name,B=TEAMS[1].name,T=[A,'128/4'];
export const SAMPLE={
 four:{word:'Four',name:'Aarav Singh',facts:[['34','(21)'],['5','fours']]},six:{word:'Six',name:'Imran Khan',facts:[['47','(26)'],['3','sixes']]},
 bowled:{word:'Bowled',name:'Rohit Sinha',note:'b Zaid Anwar',facts:[['18','(14)']]},caught:{word:'Caught',name:'Vikram Rao',note:'c Faisal Noor b Prem Lal',facts:[['31','(22)']]},lbw:{word:'LBW',name:'Sameer Ali',note:'b Omkar Nath',facts:[['9','(11)']]},
 run_out:{word:'Run out',name:'Deepak Jha',note:'by Faisal Noor',facts:[['12','(8)']]},stumped:{word:'Stumped',name:'Nitin Raj',note:'st Suresh Kumar b Tarun Bose',facts:[['6','(7)']]},hit_wicket:{word:'Hit wicket',name:'Ajay Verma',note:'b Zaid Anwar',facts:[['4','(6)']]},other:{word:'Wicket',name:'Karan Das',note:'Obstructing the field',facts:[['2','(3)']]},
 hattrick:{word:'Hat-trick',name:'Zaid Anwar',note:'Three wickets in three balls',facts:[['4/18','']]},duck:{word:'Golden duck',name:'Manoj Roy',note:'Bowled, b Prem Lal'},
 fifty:{count:50,name:'Imran Khan',note:'52 off 28 balls',pips:['4','4','4','4','6','6','6']},hundred:{count:100,name:'Aarav Singh',note:'101 off 58 balls',pips:['4','4','4','4','4','4','4','4','6','6','6','6','6']},partnership:{count:50,name:'Aarav Singh & Imran Khan',note:'53 run partnership'},
 maiden:{word:'Maiden',name:'Omkar Nath',note:'1/4',pips:Array(6).fill('•')},lastover:{word:'Last over',name:'11 to win',note:'from 6 balls'},superover:{word:'Super over',name:`${A} v ${B}`,note:'Scores level'},tie:{word:'Match tied',note:'Match tied'},
 innings:{word:'Innings break',count:129,name:`${A} 128/6`,note:'Target 129'},victory:{name:A,note:`${A} won by 24 runs`,side:A},champion:{name:A,note:`${A} won the final by 24 runs`,side:A},potm:{word:'Player of the match',name:'Imran Khan',note:'78 (41) and 2/19'},
 toss:{word:'Toss',name:A,note:'won the toss, chose to bat',side:A},lineup:{word:'Playing XI',name:A,side:A,xi:{names:NAMES.a,captain:NAMES.a[2],keeper:NAMES.a[0]}},countdown:{count:10,name:`${A} v ${B}`,note:'Match starts now'},face:{name:`${A} v ${B}`,note:`${A} 3, ${B} 2`},
 wide:{word:'Wide',name:'+1',note:'4 wides so far'},nb:{word:'No ball',name:'+5',note:'4 off the bat'},fh:{word:'Free hit',name:'Imran Khan',note:'on strike'},
};
for(const [k,v] of Object.entries(SAMPLE)){v.id=k;v.facts??=[];v.word??='';if(!['superover','toss','lineup','countdown','face','innings','victory','champion','tie','potm'].includes(k)&&!['wide','nb','fh'].includes(k))v.total=T}
