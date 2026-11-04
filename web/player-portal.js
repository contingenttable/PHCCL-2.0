/* Read-only career view for a linked player account.
   This intentionally uses only matches explicitly published through Go Live; private local league data stays private. */
import {normalizeRow} from './snapshot.js';
import {norm} from './identity.js';

const SCHEDULE_ID='00000000-0000-0000-0000-000000000002';
const zero=()=>({matches:0,innings:0,runs:0,ballsFaced:0,fours:0,sixes:0,outs:0,bowlingBalls:0,bowlingRuns:0,wickets:0});

export function playerPortal(rows,profile){
 const playerName=norm(profile?.player_name||'');
 const teamName=norm(profile?.team_name||'');
 const stats=zero(),history=[];
 if(!playerName)return {linked:false,stats,history};
 for(const raw of Array.isArray(rows)?rows:[]){
  if(String(raw?.id||'')===SCHEDULE_ID)continue;
  const {id,updatedAt,snap}=normalizeRow(raw);
  if(!id||!snap.teamA||!snap.teamB)continue;
  if(teamName&&teamName!==norm(snap.teamA)&&teamName!==norm(snap.teamB))continue;
  const match={id,updatedAt,snap,bat:{runs:0,balls:0,fours:0,sixes:0,outs:0},bowl:{balls:0,runs:0,wickets:0}};
  for(const inn of snap.innings){
   if((!teamName||norm(inn.batting)===teamName))for(const b of inn.batters){
    if(norm(b.name)!==playerName)continue;
    match.bat.runs+=b.runs;match.bat.balls+=b.balls;match.bat.fours+=b.fours;match.bat.sixes+=b.sixes;
    if(b.out)match.bat.outs++;
   }
   if((!teamName||norm(inn.bowling)===teamName))for(const b of inn.bowlers){
    if(norm(b.name)!==playerName)continue;
    match.bowl.balls+=b.balls;match.bowl.runs+=b.runs;match.bowl.wickets+=b.wickets;
   }
  }
  const appeared=match.bat.balls+match.bat.runs+match.bat.outs+match.bowl.balls+match.bowl.runs+match.bowl.wickets>0;
  if(!appeared)continue;
  stats.matches++;
  if(match.bat.balls||match.bat.runs||match.bat.outs){stats.innings++;stats.runs+=match.bat.runs;stats.ballsFaced+=match.bat.balls;stats.fours+=match.bat.fours;stats.sixes+=match.bat.sixes;stats.outs+=match.bat.outs}
  stats.bowlingBalls+=match.bowl.balls;stats.bowlingRuns+=match.bowl.runs;stats.wickets+=match.bowl.wickets;
  const own=(teamName&&[snap.teamA,snap.teamB].find(t=>norm(t)===teamName))||[snap.teamA,snap.teamB].find(t=>[...snap.innings].some(i=>norm(i.batting)===norm(t)&&i.batters.some(b=>norm(b.name)===playerName))||[...snap.innings].some(i=>norm(i.bowling)===norm(t)&&i.bowlers.some(b=>norm(b.name)===playerName)))||'';
  history.push({id,updatedAt,opponent:own===snap.teamA?snap.teamB:snap.teamA,result:snap.result||'',teamScore:snap.innings.filter(i=>norm(i.batting)===norm(own)).map(i=>`${i.runs}/${i.wickets}`).join(', '),bat:match.bat,bowl:match.bowl});
 }
 history.sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
 return {linked:true,stats,history};
}
