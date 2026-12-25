/* Click handlers for everything a spectator can tap (data-act="...").
   ONE copy, used by both the lite viewer shell (viewer-app.js) and the full app (app.js), so the two can never drift apart.
   `notice` shows a toast; `swapTab` re-paints just the content area of the current page. */
import * as VW from './viewer.js';
import * as RM from './reminder.js';
import {S} from './state.js';
import {friendlyErr} from './util.js';
import {getLang} from './lang.js';
import {openVideo} from './video-dock.js';
import {openQr} from './qr-share.js';
import {toggleSound} from './led-sound.js';

export function makeViewerActions({notice,swapTab}){
 document.addEventListener('change',e=>{const t=e.target;if(t.dataset?.change!=='vcmp')return;const v=[...document.querySelectorAll('[data-change=vcmp]')].map(x=>x.value);location.hash='#/v/compare/'+encodeURIComponent(v.join('|'))});
 const fixtureOf=el=>({id:el.dataset.id,home:el.dataset.h,away:el.dataset.a,startsAt:el.dataset.s,venue:el.dataset.v,tournament:el.dataset.t});
 return {
  vinn(el){S.pub.inn=+el.dataset.v;swapTab(el)},
  vmtab(el){S.pub.mtab=el.dataset.v;swapTab(el)},
  vcinn(el){S.pub.cInn=+el.dataset.v;swapTab(el)},
  vcfilter(el){S.pub.cFilter=el.dataset.v;swapTab(el)},
  vbtab(el){S.pub.bTab=el.dataset.v;swapTab(el)},    /* Teams | Players */
  ledsnd(){return toggleSound()},                                                                    /* LED board: sound on or off, remembered on this device */
  async ledlook(){(await import('./led-designs.js')).toggleDesigns()},                                /* LED board: pick a look for this screen */
  async ledset(){(await import('./led-panel.js')).togglePanel()},
  async ledfs(){try{if(document.fullscreenElement){await document.exitFullscreen()}else{await document.documentElement.requestFullscreen?.();try{await navigator.wakeLock?.request('screen')}catch{}}}catch{}},   /* LED board: full screen + keep the screen on */
  vftab(el){S.pub.fTab=el.dataset.v;swapTab(el)},   /* pre-match page: Info | Squads | Head to head */
  vptab(el){S.pub.pTab=el.dataset.v;swapTab(el)},   /* player page: Overview | Batting | Bowling | Matches */
  vtmtab(el){S.pub.teamTab=el.dataset.v;swapTab(el)},   /* team page: Overview | Squad | Stats */
  vttab(el){S.pub.tTab=el.dataset.v;swapTab(el)},    /* tournament: Points table | Matches */
  qrshow(el){openQr(el.dataset.k,el.dataset.v,el.dataset.l,{notice})},   /* QR for a match / team / player page */
  async vchances(el){const o=VW.chancesOf(el.dataset.t);if(o)(await import('./chances-ui.js')).openChances(o)},
  vwatch(el){openVideo(el.dataset.v,{start:+el.dataset.s||0,id:el.dataset.id})},   /* YouTube, only after this tap */
  vshare(el){VW.shareMatch(el.dataset.id)},
  vsshare(el){VW.shareRivalry(el.dataset.a,el.dataset.b)},
  vplayershare(el){VW.sharePlayer(el.dataset.name)},
  async vplayercard(el){const c=VW.playerCardOf(el.dataset.name);if(c)(await import('./ultimate-card.js')).showCard(c.profile,{ref:c.ref,notice})},
  vfollow(el){const on=VW.toggleFollow(el.dataset.t);notice(on?`Following ${el.dataset.t}`:`Unfollowed ${el.dataset.t}`,'ok');swapTab(el)},
  vmine(el){const on=VW.toggleMine();if(on===null)return notice('Tap a team first to follow it');swapTab(el)},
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
