/* Match-day checklist — pure logic (no DOM). Rows use the same shape as the database Health check
   ({status:'OK'|'WARN'|'FAIL'|'INFO', chk, area, detail}) so both reports look and read the same.
   All text is fixed English (no names / numbers inside) so the Hindi dictionary can translate every line. */
import {needsDownloadReminder} from './backup.js';

export const SNAP_FRESH_MS=24*3600*1000;
const row=(status,area,chk,detail)=>({status,area,chk,detail});

/* ctx: {online, cloud, signedIn, sync:'off'|'live'|'syncing'|'error', teamSizes:number[], matches, lastSnapAt, lastExportAt, now} */
export function preflightChecks(c){
 const now=c.now??Date.now(),sizes=c.teamSizes||[],out=[];
 out.push(c.online
  ?row('OK','Connection','Internet','Online')
  :row('WARN','Connection','Internet','Offline — scoring still works and will sync when you are back online'));
 out.push(!c.cloud
  ?row('INFO','Connection','Cloud account','Cloud is not set up — data stays on this phone')
  :!c.signedIn
   ?row('WARN','Connection','Cloud account','Not signed in — sign in so scores can go live')
   :row('OK','Connection','Cloud account','Signed in'));
 out.push(c.sync==='error'
  ?row('FAIL','Scoring','Live sync','Live sync failed — tap Go live to retry')
  :(c.sync==='live'||c.sync==='syncing')
   ?row('OK','Scoring','Live sync','Live scores are updating')
   :row('INFO','Scoring','Live sync','Not live yet — tap Go live when the match starts'));
 out.push(sizes.length<2
  ?row('FAIL','League','Teams','Add at least two teams before the match')
  :row('OK','League','Teams','Two or more teams are ready'));
 out.push(sizes.some(n=>n<2)
  ?row('FAIL','League','Squads','At least one team has fewer than 2 players — add players in Teams')
  :sizes.length?row('OK','League','Squads','Every team has players'):row('INFO','League','Squads','No teams yet'));
 out.push(c.lastSnapAt&&now-c.lastSnapAt<SNAP_FRESH_MS
  ?row('OK','Safety','Backup copy','A recent backup copy exists on this phone')
  :c.matches?row('WARN','Safety','Backup copy','No recent backup copy on this phone — it is made when you save a match')
   :row('INFO','Safety','Backup copy','Nothing to back up yet'));
 out.push(!c.matches
  ?row('INFO','Safety','Backup file','Nothing to back up yet')
  :needsDownloadReminder(c.lastExportAt,c.matches,now)
   ?row('WARN','Safety','Backup file','No backup file downloaded in 3 days — use Export backup')
   :row('OK','Safety','Backup file','A backup file was downloaded recently'));
 return out;
}
export const summary=rows=>({fail:rows.filter(r=>r.status==='FAIL').length,warn:rows.filter(r=>r.status==='WARN').length});
