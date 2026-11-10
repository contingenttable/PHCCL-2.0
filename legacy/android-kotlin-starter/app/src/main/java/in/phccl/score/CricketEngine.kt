package in.phccl.score

/** Stateless score projection. Wides/no-balls do not consume legal deliveries. */
data class Score(val runs:Int,val wickets:Int,val legalBalls:Int,val overs:String,val batting:Map<String,Batting>,val bowling:Map<String,Bowling>,val fielding:Map<String,Fielding>)
data class Batting(val runs:Int=0,val balls:Int=0,val fours:Int=0,val sixes:Int=0,val dismissal:String="")
data class Bowling(val balls:Int=0,val runs:Int=0,val wickets:Int=0)
data class Fielding(val catches:Int=0,val stumpings:Int=0,val runOuts:Int=0)
object CricketEngine {
 fun calculate(events:List<DeliveryEntity>,ballsPerOver:Int=6):Score {
   val batting=mutableMapOf<String,Batting>();val bowling=mutableMapOf<String,Bowling>();val fielding=mutableMapOf<String,Fielding>();var runs=0;var wickets=0;var balls=0
   for(e in events){
     require(e.bat>=0&&e.wide>=0&&e.noBall>=0&&e.bye>=0&&e.legBye>=0) {"Runs cannot be negative"}
     require(!(e.wide>0&&e.noBall>0)) {"Wide and no-ball cannot both apply"}
     runs+=e.bat+e.wide+e.noBall+e.bye+e.legBye
     val legal=e.wide==0&&e.noBall==0;if(legal)balls++
     val p=batting[e.strikerId]?:Batting();batting[e.strikerId]=p.copy(runs=p.runs+e.bat,balls=p.balls+if(e.wide>0)0 else 1,fours=p.fours+if(e.bat==4)1 else 0,sixes=p.sixes+if(e.bat==6)1 else 0)
     val b=bowling[e.bowlerId]?:Bowling();bowling[e.bowlerId]=b.copy(balls=b.balls+if(legal)1 else 0,runs=b.runs+e.bat+e.wide+e.noBall,wickets=b.wickets+if(e.wicketType in setOf("bowled","caught","stumped","lbw","hit_wicket"))1 else 0)
     if(e.wicketType.isNotEmpty()){
       wickets++
       val out=e.dismissedId.ifBlank{e.strikerId};val previous=batting[out]?:Batting();batting[out]=previous.copy(dismissal=e.wicketType)
       if(e.fielderId.isNotBlank()){val f=fielding[e.fielderId]?:Fielding();fielding[e.fielderId]=f.copy(catches=f.catches+if(e.wicketType=="caught")1 else 0,stumpings=f.stumpings+if(e.wicketType=="stumped")1 else 0,runOuts=f.runOuts+if(e.wicketType=="run_out")1 else 0)}
     }
   }
   return Score(runs,wickets,balls,"${balls/ballsPerOver}.${balls%ballsPerOver}",batting,bowling,fielding)
 }
}
