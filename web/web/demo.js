/* Demo league generator: simulates ball-by-ball matches through the real engine. */
import {uid,blank,team,match,record,setPosition,project,emptyInnings} from './engine.js';
import {resultText} from './insights.js';
const rng=seed=>{let s=seed>>>0;return()=>(s=(s*1664525+1013904223)>>>0)/4294967296};
const SQUADS={
 'Khaata Warriors':['Rohit Kumar','Aman Singh','Vikas Yadav','Sandeep Rawat','Manish Patel','Deepak Joshi','Naveen Sharma','Arjun Meena'],
 'Panthers XI':['Ravi Verma','Karan Thakur','Imran Khan','Sumit Dahiya','Pankaj Gill','Harsh Vyas','Tarun Bisht','Faizan Ali'],
 'Rajpur Rockets':['Ankit Tiwari','Yash Chauhan','Gaurav Mishra','Nitin Saini','Shubham Dubey','Rahul Nagar','Mohit Kasana','Lalit Bhati'],
 'Sector 9 Strikers':['Abhishek Rana','Dev Malhotra','Kunal Arora','Parth Soni','Vishal Goyal','Sagar Bansal','Irfan Pathan Jr','Tushar Kohli']};
function ball(r,p,wk){
 const x=r();if(x<.27)return{bat:0};if(x<.52)return{bat:1};if(x<.62)return{bat:2};if(x<.64)return{bat:3};if(x<.77)return{bat:4};if(x<.85)return{bat:6};
 if(x<.89)return{wide:1,completed:0};if(x<.91)return{noBall:1,bat:+(r()<.5)*4};
 return wk;
}
function play(db,m,inn,r,{target=null,stopAfter=null}={}){
 const bat=db.teams.find(t=>t.id===inn.batting).roster,bowl=db.teams.find(t=>t.id===inn.bowling).roster,bowlers=bowl.slice(-5),bp=m.rules.ballsPerOver;let next=2;
 setPosition(inn,'striker',bat[0]);setPosition(inn,'nonStriker',bat[1]);
 for(;;){let p=project(inn,m.rules);
  if(p.wickets>=m.rules.maxWickets||p.balls>=m.overs*bp||(target&&p.runs>=target)||(stopAfter!==null&&p.balls>=stopAfter))break;
  const want=bowlers[Math.floor(p.balls/bp)%bowlers.length];if(p.bowler!==want)setPosition(inn,'bowler',want);
  const kinds=['bowled','caught','caught','lbw','run_out','stumped'],kind=kinds[Math.floor(r()*kinds.length)];
  const wk={bat:0,wicket:{kind,playerId:p.striker,fielderId:bowl[Math.floor(r()*bowl.length)],assistId:null}};
  const d=ball(r,p,wk);
  try{record(inn,d,m.rules)}catch{record(inn,{bat:0},m.rules)}
  p=project(inn,m.rules);
  if(p.wickets<m.rules.maxWickets&&p.balls<m.overs*bp&&!(target&&p.runs>=target)&&(stopAfter===null||p.balls<stopAfter)&&(!p.striker||!p.nonStriker))setPosition(inn,!p.striker?'striker':'nonStriker',bat[next++]);
 }
}
export function demoDb(seed=11){
 const r=rng(seed),db=blank(),ids=[];
 for(const[n,sq]of Object.entries(SQUADS))ids.push(team(db,n,sq).id);
 const t={id:uid(),name:'PHCCL Premier Cup',teamIds:ids,format:'round-robin'};db.tournaments.push(t);
 const day=864e5,now=Date.now();let k=0;
 for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
  const m=match(db,ids[i],ids[j],6,{maxWickets:7});m.tournamentId=t.id;m.createdAt=new Date(now-(8-k)*day).toISOString();k++;
  m.toss={winner:r()<.5?ids[i]:ids[j],elected:r()<.6?'bat':'bowl'};m.venue='Rajpur Ground';
  play(db,m,m.innings[0],r);m.innings[0].status='completed';const s=project(m.innings[0],m.rules);
  const two=emptyInnings(ids[j],ids[i]);two.target=s.runs+1;m.innings.push(two);play(db,m,two,r,{target:two.target});two.status='completed';m.status='completed';m.result=resultText(m,id=>db.teams.find(x=>x.id===id)?.name||'');
  db.fixtures.push({id:uid(),tournamentId:t.id,home:ids[i],away:ids[j],status:'played',matchId:m.id,startsAt:m.createdAt.slice(0,10),venue:'Rajpur Ground',history:[]})}
 // one live match, mid second innings
 const live=match(db,ids[0],ids[3],6,{maxWickets:7});live.tournamentId=null;live.venue='Sector 9 Park';live.toss={winner:ids[3],elected:'bowl'};
 play(db,live,live.innings[0],r);live.innings[0].status='completed';const ls=project(live.innings[0],live.rules);
 const two=emptyInnings(ids[3],ids[0]);two.target=ls.runs+1;live.innings.push(two);play(db,live,two,r,{target:two.target,stopAfter:19});
 return db;
}
