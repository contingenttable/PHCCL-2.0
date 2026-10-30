package in.phccl.score

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import java.util.UUID

private val bg=Color(0xFF08111F);private val lime=Color(0xFFC6EB77)
private fun id()=UUID.randomUUID().toString()
class MainActivity:ComponentActivity(){override fun onCreate(savedInstanceState:Bundle?){super.onCreate(savedInstanceState);val dao=CricketDb.open(this).dao();setContent { MaterialTheme(colorScheme=darkColorScheme(primary=lime,background=bg,surface=Color(0xFF162438))) { PHCCLApp(dao) } }}}
@Composable fun PHCCLApp(dao:CricketDao){
 val scope= rememberCoroutineScope();val teams by dao.teams().collectAsState(initial=emptyList());val players by dao.players().collectAsState(initial=emptyList());val matches by dao.matches().collectAsState(initial=emptyList());var tab by remember{mutableStateOf("Home")};var selected by remember{mutableStateOf("")};var teamName by remember{mutableStateOf("")};var playerName by remember{mutableStateOf("")};var teamChoice by remember{mutableStateOf("")};var matchA by remember{mutableStateOf("")};var matchB by remember{mutableStateOf("")};var striker by remember{mutableStateOf("")};var nonstriker by remember{mutableStateOf("")};var bowler by remember{mutableStateOf("")};var wickets by remember{mutableStateOf("bowled")};var dismissed by remember{mutableStateOf("")};var fielder by remember{mutableStateOf("")};var msg by remember{mutableStateOf("")};var overs by remember{mutableStateOf("10")}
 val m=matches.firstOrNull{it.id==selected};val events by (if(selected.isNotBlank())dao.deliveries(selected) else kotlinx.coroutines.flow.flowOf(emptyList())).collectAsState(initial=emptyList());val inningsEvents=events.filter{it.inningsNo==(m?.inningsNo?:1)};val score=CricketEngine.calculate(inningsEvents);
 val currentBatting=m?.battingTeam?.ifBlank{m.teamA};val currentBowling=if(currentBatting==m?.teamA)m?.teamB else m?.teamA
 val battingPlayers=players.filter{it.teamId==currentBatting};val bowlingPlayers=players.filter{it.teamId==currentBowling};
 fun deliver(bat:Int=0,wide:Int=0,noBall:Int=0,bye:Int=0,legBye:Int=0,wicket:String=""){
  if(m==null||m.status!="LIVE"){msg="Select a live match";return};if(striker.isBlank()||nonstriker.isBlank()||bowler.isBlank()){msg="Select striker, non-striker and bowler";return};if(striker==nonstriker){msg="Select two different batters";return}
  val dismissal=if(wicket.isNotEmpty())dismissed.ifBlank{striker} else "";if(wicket in listOf("caught","run_out","stumped")&&fielder.isBlank()){msg="Select fielder for dismissal";return};
  val e=DeliveryEntity(id(),m.id,m.inningsNo,striker,nonstriker,bowler,bat,wide,noBall,bye,legBye,bat+bye+legBye,wicket,dismissal,fielder)
  scope.launch{dao.addDelivery(e);if((e.completed%2)==1){val old=striker;striker=nonstriker;nonstriker=old};val s=CricketEngine.calculate(inningsEvents+e);if(s.legalBalls%6==0&&wide==0&&noBall==0){val old=striker;striker=nonstriker;nonstriker=old};if(wicket.isNotEmpty()){if(striker==dismissal)striker="";if(nonstriker==dismissal)nonstriker=""};msg="Recorded"}
 }
 Column(Modifier.fillMaxSize().background(bg)) {
  Text("PHCCL 2.0",Modifier.padding(16.dp),color=lime,fontSize=26.sp,fontWeight=FontWeight.Bold)
  Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal=10.dp),horizontalArrangement=Arrangement.spacedBy(8.dp)){listOf("Home","Scoring","Matches","Teams","Players").forEach{Button(onClick={tab=it}){Text(it)}}}
  LazyColumn(Modifier.fillMaxSize().padding(14.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
   item {if(msg.isNotBlank())Text(msg,color=lime)}
   when(tab){
   "Home"->{item{Text("OFFLINE CRICKET CENTRE",color=lime)};item{Text("${matches.size} matches  ·  ${teams.size} teams  ·  ${players.size} players")};item{Text("Create a match",fontWeight=FontWeight.Bold)};item{Picker("Team A",teams.map{it.id to it.name},matchA){matchA=it}};item{Picker("Team B",teams.map{it.id to it.name},matchB){matchB=it}};item{OutlinedTextField(overs,{overs=it},label={Text("Overs")})};item{Button(onClick={if(matchA.isNotBlank()&&matchB.isNotBlank()&&matchA!=matchB){val new=id();scope.launch{dao.putMatch(MatchEntity(new,matchA,matchB,overs.toIntOrNull()?.coerceAtLeast(1)?:10,battingTeam=matchA))};selected=new;tab="Scoring"}else msg="Select different teams"}){Text("Start match")}}}
   "Teams"->{item{OutlinedTextField(teamName,{teamName=it},label={Text("Team name")})};item{Button(onClick={if(teamName.isNotBlank()){scope.launch{dao.putTeam(TeamEntity(id(),teamName.trim()))};teamName=""}}){Text("Save team")}};items(teams.size){i->Text(teams[i].name,Modifier.padding(8.dp))}}
   "Players"->{item{Picker("Team",teams.map{it.id to it.name},teamChoice){teamChoice=it}};item{OutlinedTextField(playerName,{playerName=it},label={Text("Player name")})};item{Button(onClick={if(playerName.isNotBlank()&&teamChoice.isNotBlank()){scope.launch{dao.putPlayer(PlayerEntity(id(),playerName.trim(),teamChoice))};playerName=""}}){Text("Register player")}};items(players.size){i->Text("${players[i].name} · ${teams.find{it.id==players[i].teamId}?.name}")}}
   "Matches"->{items(matches.size){i->val x=matches[i];val a=teams.find{it.id==x.teamA}?.name?:"Team A";val b=teams.find{it.id==x.teamB}?.name?:"Team B";Button(onClick={selected=x.id;tab="Scoring"}){Text("$a vs $b · ${x.status}")}}}
   "Scoring"->{item{Picker("Match",matches.map{it.id to "${teams.find{t->t.id==it.teamA}?.name} vs ${teams.find{t->t.id==it.teamB}?.name}"},selected){selected=it}};if(m!=null){item{Text("${teams.find{it.id==currentBatting}?.name} ${score.runs}/${score.wickets}",fontSize=34.sp,color=lime,fontWeight=FontWeight.Bold)};item{Text("${score.overs} / ${m.oversLimit} overs")};item{Picker("Striker",battingPlayers.map{it.id to it.name},striker){striker=it}};item{Picker("Non-striker",battingPlayers.map{it.id to it.name},nonstriker){nonstriker=it}};item{Picker("Bowler",bowlingPlayers.map{it.id to it.name},bowler){bowler=it}};item{Row(horizontalArrangement=Arrangement.spacedBy(6.dp)){listOf(0,1,2,3,4,6).forEach{n->OutlinedButton(onClick={deliver(bat=n)},modifier=Modifier.weight(1f),contentPadding=PaddingValues(1.dp)){Text("$n")}}}};item{Row(horizontalArrangement=Arrangement.spacedBy(7.dp)){Button(onClick={deliver(wide=1)}){Text("Wide")};Button(onClick={deliver(noBall=1)}){Text("NB")};Button(onClick={deliver(bye=1)}){Text("Bye")};Button(onClick={deliver(legBye=1)}){Text("LB")}}};item{Picker("Dismissal",listOf("bowled","caught","run_out","stumped","lbw","hit_wicket","retired_out").map{it to it},wickets){wickets=it}};item{Picker("Batter out",battingPlayers.map{it.id to it.name},dismissed){dismissed=it}};item{Picker("Fielder (for catch/run-out/stumping)",bowlingPlayers.map{it.id to it.name},fielder){fielder=it}};item{Button(onClick={deliver(wicket=wickets)}){Text("WICKET")}};item{Row{Button(onClick={scope.launch{val last=dao.events(m.id).lastOrNull{it.inningsNo==m.inningsNo};if(last!=null){dao.addAudit(AuditEntity(id(),m.id,last.id,last.toString(),"Undo last delivery"));dao.removeDelivery(last.id)}}}){Text("Undo ball")};Spacer(Modifier.width(10.dp));Button(onClick={scope.launch{dao.putMatch(m.copy(inningsNo=if(m.inningsNo==1)2 else 2,battingTeam=if(m.inningsNo==1)m.teamB else m.battingTeam,status=if(m.inningsNo==2)"COMPLETED" else "LIVE"));striker="";nonstriker="";bowler=""}}){Text("End innings")}}};item{Text("BATTING",color=lime)};items(score.batting.size){i->val x=score.batting.entries.toList()[i];Text("${players.find{it.id==x.key}?.name}  ${x.value.runs} (${x.value.balls}) · ${x.value.dismissal}")};item{Text("BOWLING",color=lime)};items(score.bowling.size){i->val x=score.bowling.entries.toList()[i];Text("${players.find{it.id==x.key}?.name}  ${x.value.balls/6}.${x.value.balls%6}-${x.value.runs}-${x.value.wickets}")}}}}
   }
  }
 }
}
@Composable private fun Picker(label:String,values:List<Pair<String,String>>,selected:String,onSelect:(String)->Unit){var expanded by remember{mutableStateOf(false)};Column{Text(label,color=Color.LightGray);Box{OutlinedButton(onClick={expanded=true}){Text(values.find{it.first==selected}?.second?:"Choose $label")};DropdownMenu(expanded=expanded,onDismissRequest={expanded=false}){values.forEach{(id,name)->DropdownMenuItem(text={Text(name)},onClick={onSelect(id);expanded=false})}}}}}
