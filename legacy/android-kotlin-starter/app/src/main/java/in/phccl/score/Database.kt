package in.phccl.score

import android.content.Context
import androidx.room.*
import kotlinx.coroutines.flow.Flow

@Entity(tableName="teams") data class TeamEntity(@PrimaryKey val id:String, val name:String)
@Entity(tableName="players") data class PlayerEntity(@PrimaryKey val id:String,val name:String,val teamId:String)
@Entity(tableName="matches") data class MatchEntity(@PrimaryKey val id:String,val teamA:String,val teamB:String,val oversLimit:Int=10,val status:String="LIVE",val battingTeam:String="",val inningsNo:Int=1)
@Entity(tableName="deliveries", indices=[Index("matchId")]) data class DeliveryEntity(@PrimaryKey val id:String,val matchId:String,val inningsNo:Int,val strikerId:String,val nonStrikerId:String,val bowlerId:String,val bat:Int=0,val wide:Int=0,val noBall:Int=0,val bye:Int=0,val legBye:Int=0,val completed:Int=0,val wicketType:String="",val dismissedId:String="",val fielderId:String="",val createdAt:Long=System.currentTimeMillis())
@Entity(tableName="audit") data class AuditEntity(@PrimaryKey val id:String,val matchId:String,val originalDeliveryId:String,val detail:String,val reason:String,val createdAt:Long=System.currentTimeMillis())
@Dao interface CricketDao {
 @Query("SELECT * FROM teams ORDER BY name") fun teams():Flow<List<TeamEntity>>
 @Query("SELECT * FROM players ORDER BY name") fun players():Flow<List<PlayerEntity>>
 @Query("SELECT * FROM matches ORDER BY rowid DESC") fun matches():Flow<List<MatchEntity>>
 @Query("SELECT * FROM deliveries WHERE matchId=:id ORDER BY createdAt,id") fun deliveries(id:String):Flow<List<DeliveryEntity>>
 @Query("SELECT * FROM deliveries WHERE matchId=:id ORDER BY createdAt,id") suspend fun events(id:String):List<DeliveryEntity>
 @Query("SELECT * FROM matches WHERE id=:id LIMIT 1") suspend fun getMatch(id:String):MatchEntity?
 @Insert(onConflict=OnConflictStrategy.REPLACE) suspend fun putTeam(v:TeamEntity)
 @Insert(onConflict=OnConflictStrategy.REPLACE) suspend fun putPlayer(v:PlayerEntity)
 @Insert(onConflict=OnConflictStrategy.REPLACE) suspend fun putMatch(v:MatchEntity)
 @Insert(onConflict=OnConflictStrategy.ABORT) suspend fun addDelivery(v:DeliveryEntity)
 @Insert suspend fun addAudit(v:AuditEntity)
 @Query("DELETE FROM deliveries WHERE id=:id") suspend fun removeDelivery(id:String)
}
@Database(entities=[TeamEntity::class,PlayerEntity::class,MatchEntity::class,DeliveryEntity::class,AuditEntity::class],version=1,exportSchema=false)
abstract class CricketDb:RoomDatabase(){abstract fun dao():CricketDao;companion object{fun open(context:Context)=Room.databaseBuilder(context.applicationContext,CricketDb::class.java,"phccl2.sqlite").build()}}
