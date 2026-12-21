import test from 'node:test';
import assert from 'node:assert/strict';
import {winProbability} from '../winprob.js';
import {toCsv,cell,scorecardCsv,ballByBallCsv,standingsCsv,playersCsv,scorecardHtml} from '../exporter.js';
import {overlayModel} from '../overlay-model.js';
import {cardData} from '../resultcard.js';
import {match,player,team,record,setPosition,project,uid,blank,emptyInnings} from '../engine.js';

const inn=(batting,bowling,runs,wickets,balls,extra={})=>({batting,bowling,runs,wickets,balls,runRate:balls?runs*6/balls:0,target:null,batters:[],bowlers:[],thisOver:[],striker:'',nonStriker:'',bowler:'',...extra});
const snap=(b,over={})=>({status:'live',overs:10,bp:6,mw:10,teamA:'A',teamB:'B',innings:[inn('A','B',100,5,60),inn('B','A',b.runs,b.wkts,b.balls,{target:101})],...over});

test('win probability: edge cases and direction',()=>{
 assert.equal(winProbability({status:'completed',innings:[1,2]}),null);
 assert.equal(winProbability({status:'live',innings:[inn('A','B',50,2,30)]}),null);
 assert.equal(winProbability(snap({runs:101,wkts:3,balls:40})).batPct,100);
 assert.equal(winProbability(snap({runs:50,wkts:10,balls:40})).batPct,0);
 assert.equal(winProbability(snap({runs:50,wkts:3,balls:60})).batPct,0);
 const mid=winProbability(snap({runs:0,wkts:0,balls:0}));assert.ok(mid.batPct>30&&mid.batPct<70,String(mid.batPct));
 const easy=winProbability(snap({runs:90,wkts:2,balls:48})).batPct,hard=winProbability(snap({runs:50,wkts:6,balls:48})).batPct;
 assert.ok(easy>hard);assert.ok(easy>=90);assert.ok(hard<=10);
 const r=winProbability(snap({runs:30,wkts:2,balls:30}));assert.equal(r.batPct+r.bowlPct,100);
 assert.ok(winProbability(snap({runs:60,wkts:2,balls:40})).batPct>winProbability(snap({runs:60,wkts:5,balls:40})).batPct);
});

test('csv cells: quoting and formula-injection guard, numbers untouched',()=>{
 assert.equal(cell('a,b'),'"a,b"');assert.equal(cell('say "hi"'),'"say ""hi"""');
 assert.equal(cell('=HYPERLINK("x")'),`"'=HYPERLINK(""x"")"`);assert.equal(cell('@cmd'),"'@cmd");assert.equal(cell('+1'),"'+1");
 assert.equal(cell(-1.5),'-1.5');assert.equal(cell(NaN),'');assert.equal(cell(null),'');assert.equal(cell('नमस्ते'),'नमस्ते');
 assert.equal(toCsv([[1,'a'],[2,'b,c']]),'1,a\r\n2,"b,c"\r\n');
});

function played(){
 const db=blank(),a=team(db,'Alpha',['Ann','Ben']),b=team(db,'Bravo',['Cal','=Evil']);
 const t={id:'T',name:'Cup',teamIds:[a.id,b.id]};db.tournaments.push(t);
 const m=match(db,a.id,b.id,2);m.tournamentId='T';
 const i0=m.innings[0];setPosition(i0,'striker',a.roster[0]);setPosition(i0,'nonStriker',a.roster[1]);setPosition(i0,'bowler',b.roster[0]);
 record(i0,{bat:4},m.rules);record(i0,{bat:1},m.rules);record(i0,{wide:1},m.rules);record(i0,{bat:0,wicket:{kind:'bowled',playerId:a.roster[0]}},m.rules);
 i0.status='completed';const i1=emptyInnings(b.id,a.id);i1.target=6;m.innings.push(i1);
 setPosition(i1,'striker',b.roster[1]);setPosition(i1,'nonStriker',b.roster[0]);setPosition(i1,'bowler',a.roster[1]);
 record(i1,{bat:6},m.rules);record(i1,{bat:1},m.rules);i1.status='completed';m.status='completed';m.result='Bravo won by 10 wickets';
 db.matches.push(m);return {db,m,a,b};
}
test('exports: scorecard, ball-by-ball, standings, players',()=>{
 const {db,m}=played();
 const sc=scorecardCsv(m,db);assert.match(sc,/BATTING/);assert.match(sc,/TOTAL/);assert.match(sc,/BOWLING/);assert.match(sc,/Alpha vs Bravo/);
 assert.match(sc,/'=Evil/);assert.ok(!/,=Evil/.test(sc));
 const bb=ballByBallCsv(m,db).split('\r\n');assert.equal(bb[0].split(',')[0],'Innings');assert.ok(bb.some(l=>l.includes('bowled')));assert.ok(bb.some(l=>/\*,/.test(l)),'wide marked with *');
 assert.match(standingsCsv(db,'T'),/Pos,Team,P,W,L,T,NR,Pts,NRR/);
 assert.match(playersCsv(db),/^Player,Team,Matches,Runs/);
 assert.match(scorecardHtml(m,db),/<table>/);
 db.players.find(p=>p.name==='Ann').name='<script>alert(1)</script>';
 assert.ok(!scorecardHtml(m,db).includes('<script>'));
});

test('result card data and overlay model',()=>{
 const {db,m}=played(),d=cardData(m,db);
 assert.equal(d.teams.length,2);assert.equal(d.tournament,'Cup');assert.ok(d.result.length>0);assert.equal(d.teams[1].win,true);
 assert.ok(d.topBat===null||d.topBat.runs>0);
 const s=snap({runs:40,wkts:2,balls:30},{innings:[inn('A','B',100,5,60),inn('B','A',40,2,30,{target:101,striker:'Cal',nonStriker:'Dan',bowler:'Ann',batters:[{name:'Cal',runs:25,balls:18,out:null},{name:'Dan',runs:10,balls:9,out:null}],bowlers:[{name:'Ann',balls:12,runs:20,wickets:1}],thisOver:[{bat:4,wicket:null},{bat:0,wicket:'bowled'}]})]});
 const o=overlayModel(s);assert.equal(o.batting,'B');assert.equal(o.runs,40);assert.match(o.sub,/Target 101 · need 61 from 30 balls/);
 assert.equal(o.bats[0].star,true);assert.equal(o.bats[0].runs,25);assert.equal(o.bowler.fig,'1-20 (2.0)');assert.equal(o.thisOver[1].t,'W');assert.ok(o.wp.pct>=1&&o.wp.pct<=99);
 assert.equal(overlayModel(s,{wp:false}).wp,null);assert.equal(overlayModel(null),null);
 assert.equal(overlayModel({...s,status:'completed',result:'B won'}).sub,'B won');
});
