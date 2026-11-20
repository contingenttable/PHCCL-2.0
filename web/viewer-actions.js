/* Click handlers for everything a spectator can tap (data-act="...").
   ONE copy, used by both the lite viewer shell (viewer-app.js) and the full app (app.js), so the two can never drift apart.
   `notice` shows a toast; `swapTab` re-paints just the content area of the current page. */
import * as VW from './viewer.js';
import * as FAN from './fan.js';
import * as RM from './reminder.js';
import {S} from './state.js';
import {friendlyErr} from './util.js';
import {getLang} from './lang.js';

export function makeViewerActions({notice,swapTab}){
 const fixtureOf=el=>({id:el.dataset.id,home:el.dataset.h,away:el.dataset.a,startsAt:el.dataset.s,venue:el.dataset.v,tournament:el.dataset.t});
 return {
  vinn(el){S.pub.inn=+el.dataset.v;swapTab(el)},
  vmtab(el){S.pub.mtab=el.dataset.v;swapTab(el)},
  vcinn(el){S.pub.cInn=+el.dataset.v;swapTab(el)},
  vcfilter(el){S.pub.cFilter=el.dataset.v;swapTab(el)},
  vshare(el){VW.shareMatch(el.dataset.id)},
  vsshare(el){VW.shareRivalry(el.dataset.a,el.dataset.b)},
  fanpick(el){const row=VW.snaps().find(x=>x.id===el.dataset.id);FAN.predict(el.dataset.id,el.dataset.pick,{a:row?.snap.teamA,b:row?.snap.teamB}).catch(err=>notice(friendlyErr(err.message),'bad'))},
  fanreact(el){FAN.react(el.dataset.id,el.dataset.kind)},
  vplayershare(el){VW.sharePlayer(el.dataset.name)},
  vfollow(el){const on=VW.toggleFollow(el.dataset.t);notice(on?`Following ${el.dataset.t}`:`Unfollowed ${el.dataset.t}`,'ok');swapTab(el)},
  vcal(el){const ok=VW.addToCalendar(el);notice(ok?'Calendar file downloaded':'No match time set yet',ok?'ok':'bad')},
  vexport(el){VW.exportMatch(el.dataset.id)},
  vtab(el){
   const v=el.dataset.v;
   if(['all','live','recent','upcoming'].includes(v))S.pub.viewerTab=v==='upcoming'?'live':v;
   else S.pub.tab=v; // stats leaderboards: bat | bowl | six | team
   swapTab(el);
  },
  /* bell: switch an in-app "starting soon" alert on / off for one fixture */
  async vremind(el){
   const fx=fixtureOf(el),on=RM.toggle(fx);
   if(on===null)return notice('This match has already started or has no start time','bad');
   if(on){
    const perm=await RM.askPermission();
    notice(perm==='granted'?`Reminder set — we will alert you ${RM.LEAD_MIN} minutes before the start`:`Reminder set — keep this page open. Allow notifications to get a pop-up alert`,'ok',5200);
    startReminders({notice});
   }else notice('Reminder removed');
   swapTab(el);
  },
  /* WhatsApp: a ready message (Hindi when the viewer uses Hindi) opened in WhatsApp's own share screen */
  vwa(el){
   const fx=fixtureOf(el),url=fx.id?VW.shareUrl(fx.id):`${location.href.split('#')[0]}#/v/live`;
   const text=RM.reminderMessage({...fx,url,lang:getLang()});
   if(!text)return notice('Nothing to share yet','bad');
   const w=window.open(RM.waLink(text),'_blank','noopener');
   if(!w)notice('Could not open WhatsApp — allow pop-ups for this site','bad');
  },
 };
}

/* alerts for saved reminders while the page is open; safe to call many times */
export function startReminders({notice}){
 RM.watch({lang:getLang,notify:text=>{if(!RM.systemNotify(text))notice(text,'ok',9000)}});
}
