/* PHCCL app shell: router, theme, event delegation, scoring flows. */
import {mergeLeague,tombstone,removeForGood,isDeleted} from './league-merge.js';
import {paintBallSync,watchBoard} from './score-context.js';
import {watchUpdates} from './update.js';
import {initInstall} from './install.js';
import {autoSnapshot,listSnaps,getSnap,needsDownloadReminder,lastExport,markExported} from './backup.js';
import {preflightChecks,summary as pfSummary} from './preflight.js';
import {uid,blank,teamsOf,splitPlayer,player,team,match,project,record,correct,setPosition,emptyInnings,updatePlayer,updateTeam,deletePlayer,isFinal,isNR,carryPenalties,retire,timedOut,awardPenalty,substitute,cantPlay,reviseTarget,clearRevisedTarget,inningsState,oversFor,ballsFor,undoBall,redoBall,canRedo} from './engine.js';
import {initI18n,getLang,setLang} from './i18n.js';
import {HOOKS} from './lang.js';
import {makeViewerActions,startReminders} from './viewer-actions.js';
import {snapLineHi} from './hindi-commentary.js';
HOOKS.commentary=snapLineHi;   /* Hindi ball-by-ball lines in the viewer's Commentary tab */
import {S,load,persist,name,teamById,matchById,current,hooks,leagueEmpty,migrateDb,hydrateOverflow,rememberPlace,KEY,diskIsOurs,followOtherTab} from './state.js';
import {buildSnapshot,normalizeRow} from './snapshot.js';
import {LAST_PAGE} from './route-mode.js';
import {$,esc,icon,oversStr,friendlyErr} from './util.js';
import {fixHeadings} from './a11y.js';
import {outcome,resultText,playerOfMatch} from './insights.js';
import {shareText} from './ui.js';
import {matchLink} from './sharecard.js';
import {ledPhoto} from './ledcard.js';
import {shareDataOf,afterShare} from './resultcard.js';
import {fullStr,timeStr,localDay} from './dt.js';
import * as V from './views.js';
import * as W from './views2.js';
import {setAccent} from './accent.js';
import {openSheet,confirmSheet,formSheet,pickPlayer,wicketSheet,extrasSheet,overthrowSheet,searchSheet} from './sheets.js';
/* rarely used pieces load on demand to keep the first load small */
const lazy=(load,fn)=>(...a)=>load().then(m=>m[fn](...a));
const demoDb=lazy(()=>import('./demo.js'),'demoDb'),openUltimateCard=lazy(()=>import('./ultimate-card.js'),'openUltimateCard'),shareResultCard=lazy(()=>import('./resultcard.js'),'shareResultCard');
const EX=()=>import('./exporter.js');
import {leagueDirectory,syncTeams,getCloud,putCloud,loggedIn,publish,unpublish,deletePublished,deleteTeamRecord,fetchPublicOne,listPublic,hasFeed,feedBackup,syncPublic,scheduleOf,listPlayerPublic,cloudReady,restoreSession,onSessionChange,grantScorer,revokeScorer,listScorers,loadRole,isAdmin,isSuperAdmin,isTeamAdmin,isPlayerRole,publishSchedule,fetchSchedule,SCHEDULE_ID,pullLeague,pushLeague,ensureAuthUser,assignScorerTeam,unassignScorerTeam,myTeams,grantRole,linkPlayer,unlinkPlayer,myProfile,listAllUsers,listTeams,createTeamRecord,updateTeamRecord,myRoles,hasRole,isScorerRole} from './cloud.js';
import {fx as FX} from './fx.js';
import * as VW from './viewer.js';
import {ledMotion} from './led-motion.js';
import {momentsBetween,showMoments} from './moments.js';
import * as BC from './broadcast.js';
import * as TOUCH from './touch.js';
import {startSO,needsSO,soWinner,standings,chaseResult} from './engine.js';
import {xiSheet} from './xi-ui.js';
import {setXi,clearXi,xiOf,xiLocked,sizeFor,copyXiToMatch,squadFor} from './xi.js';
import {canSeeApi,canDeclareXi,canCreateTeam,canEditTeam,canEditPlayer,canWipeData,canSplitPlayer,canLinkPlayer,linkTeamOf,canReleasePlayer} from './perms.js';
import {releaseDesk,doRestore} from './release-ui.js';
import {presenceRoute} from './presence-ui.js';
import {P} from './presence.js';
import {paceMs} from './live-pace.js';
import './luxe.js';
import './lux-pro.js';
import './luxe-max.js';
import {parseTeamRows,selfLinkChoices,teamForId,norm as normName} from './identity.js';
import {assignTeamAdmin} from './cloud.js';
import {playerPortal as buildPlayerPortal} from './player-portal.js';
import {registerMatch,reassignMatch,cancelMatch,reopenMatch,myAssignedMatches,listMatchAssignments,claimScoring,releaseScoring,getSettings,setSetting,systemHealth,listAdminLog,toEmail,shortName} from './cloud.js';
import {classify,stopsBroadcast,mayAssignOthers,buildSetup,matchTitle,applyAssignment,scoringBlock} from './assign.js';
import * as C2 from './cloud.js';
import {listLeagueHistory,restoreLeagueHistory} from './cloud.js';
const openWizard=lazy(()=>import('./qm-wizard.js'),'openWizard');
import {makeActions} from './qm-actions.js';
import {tossPage,mountToss,invitePage,mountInvite} from './qm-pages.js';
import {normalizeRules,toEngineRules,wideEvent,wicketEvent,mayRetire} from './qm-config.js';
import {tossFromServer,applyToss,tokenFromHash,inviteLinkUrl,localToss,sidesOf} from './qm-toss.js';
import {applyPlan,prevOverBowlers} from './ball-edit.js';
import {correctBall,chooseBall,changePlayer} from './ball-edit-ui.js';
import {diffOps,ackOps,batches,toWire,reconcile,takeServer} from './qm-events.js';
import {qrSvg} from './qm-ui.js';
import {mountQr} from './qr-share.js';
import {TIEBREAK_PRESETS,presetOf} from './engine.js';
import {CUSTOM_FORMATS,buildCustomFormat,makeGroups,groupFixtures,buildKnockout,newFixture,roundRobin,resolveBracket,bracketSides,followCorrection,changingResult,setKnockoutWinner,setWalkover,undoWalkover,tourClashes,scheduleFixtures,applySchedule,matchMinutes,parseWhen,fmtWhen,sideLabel} from './tournament.js';
const deny=(what)=>{notice(`Your role cannot ${what}`,'bad');return false};
import {changeMyPassword,adminSetPassword,adminCreateUser,adminDeleteUser,revokeRole,myEmail,ALLOW_SELF_PASSWORD,mustChangePassword,loginUser} from './cloud.js';
import {accountMenuHtml,openPasswordSheet,wireAccountUi} from './account-ui.js';
import {initialsOf} from './account.js';
const ROLE_OPTS=[['player','Player — read-only'],['scorer','Scorer — can score'],['team_admin','Team Admin — manages a team'],['admin','Admin — manages the league'],['super_admin','Super Admin — full control']];
const need005=err=>/Could not find the function|schema cache|PGRST202|404/i.test(err?.message||'')?Error('A database update is needed — ask the administrator to apply the latest update first'):err;
const need008=err=>/Could not find the function|schema cache|PGRST202|404/i.test(err?.message||'')?Error('A database update is needed — ask the administrator to apply the latest update first'):err;
const need009=err=>/Could not find the function|schema cache|PGRST202|404/i.test(err?.message||'')?Error('A database update is needed — ask the administrator to apply the latest update first'):err;
const UM={sheet:null};
import {gateView,submit as gateSubmit,isScorer,isSignedIn,who,lock,G,pinLen,pinSet,pinIsDefault,changePin,portalFromHash} from './gate.js';

/* ---------- theme ---------- */
const mq=matchMedia('(prefers-color-scheme: dark)');
export function applyTheme(){const pref=localStorage.getItem('phccl-theme')||'auto',t=pref==='auto'?(mq.matches?'dark':'light'):pref;document.documentElement.dataset.theme=t;
 document.querySelector('meta[name=theme-color]')?.setAttribute('content',t==='dark'?'#060b16':'#f4f0e6');document.querySelectorAll('[data-act=themetoggle]').forEach(b=>{b.innerHTML=icon(t==='dark'?'sun':'moon');b.setAttribute('aria-label',t==='dark'?'Switch to light theme':'Switch to dark theme')})}
mq.addEventListener?.('change',applyTheme);

/* ---------- notices ---------- */
let toastT;export const notice=(msg,kind='',ms=3600)=>{const t=$('#toast');t.replaceChildren(friendlyErr(msg));t.className='toast show '+kind;clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('show'),ms)};
/* A message with one thing to do about it (the button works while the message is on screen) */
const noticeAct=(msg,label,fn)=>{notice(msg,'ok',6000);const t=$('#toast'),b=document.createElement('button');b.type='button';b.className='btn sm';b.textContent=label;b.onclick=()=>{t.classList.remove('show');fn()};t.append(b)};

/* ---------- routing / rendering ----------
   Three worlds share one page:  #/v/…  public viewer arena (read-only, no login)
                                 #/login  scorer gate
                                 #/home, #/score, …  scorer studio (requires sign-in) */
/* Broadcast Studio loads on demand; until then the page shows a placeholder. It keeps its own preview running, so a saved ball refreshes the score in it instead of redrawing it. */
let STUDIO=null;
const studioPage=arg=>{if(!STUDIO){import('./studio-ui.js').then(m=>{STUDIO=m;if(route().page==='broadcast'){lastKey='';render()}}).catch(()=>notice('Could not load the studio. Check the connection and try again','bad'));return '<div class="boot" role="status" aria-label="Loading"><i></i><i></i><i></i></div>'}return STUDIO.shell(arg)};
const PAGES={broadcast:studioPage,me:()=>W.me(),home:()=>V.home(),score:()=>V.score(),matches:()=>V.matches(),match:a=>V.match(a),teams:()=>W.teams(),team:a=>W.team(a),player:a=>W.player(a),lineup:()=>W.lineup(),tournaments:()=>W.tournaments(),stats:()=>W.stats(),settings:()=>W.settings()};
const NAVKEY={match:'matches',team:'teams',player:'teams',lineup:'teams'};
const TITLE={broadcast:'Broadcast Studio',me:'My account',home:'Home',score:'Live scoring',matches:'Matches',match:'Match centre',teams:'Teams',team:'Team',player:'Player',lineup:'Playing XI',tournaments:'Tournaments',stats:'Statistics',settings:'Settings'};

/* Role-based page access — returns true if the current user can see this page */
function canAccessPage(page){
 // No Supabase → device-PIN mode: the PIN holder is the owner, everything is open.
 if(!cloudReady())return true;
 // A user may hold several roles; access = union of what each role allows.
 const rs=myRoles();
 if(!rs.length)return page==='me'; // fail closed: an account with no role sees only its own account page
 if(page==='settings') return rs.some(r=>['admin','super_admin'].includes(r));
 if(page==='score'||page==='broadcast') return rs.some(r=>['admin','super_admin','scorer','team_admin'].includes(r));
 if(page==='tournaments') return rs.some(r=>['admin','super_admin'].includes(r));
 if(page==='lineup') return rs.some(r=>['admin','super_admin','team_admin'].includes(r));
 return true; // home, matches, teams, stats, me …
}

/* Nav items per role */
function navItems(){
 const role=G._cachedRole||'';
 const all=[
  {page:'home',label:'Home',ic:'home'},
  {page:'score',label:'Score',ic:'pulse'},
  {page:'matches',label:'Matches',ic:'calendar'},
  {page:'teams',label:'Teams',ic:'users'},
  {page:'lineup',label:'Playing XI',ic:'users'},
  {page:'tournaments',label:'Tournaments',ic:'award'},
  {page:'stats',label:'Stats',ic:'chart'},
  {page:'broadcast',label:'Broadcast',ic:'radio'},
  {page:'settings',label:'Settings',ic:'settings'},
 ];
 const top=(myRoles()||[]).some(r=>['admin','super_admin'].includes(r));
 return all.filter(n=>canAccessPage(n.page)&&!(n.page==='lineup'&&top));
}

let lastKey='',lastRoute=null,lastMode='';
const route=()=>{
 const parts=(location.hash.replace(/^#\/?/,'')||'v/live').split('/');
 if(parts[0]==='v'){
  if(parts[1]==='broadcast'){const mid=decodeURIComponent(parts.slice(2).join('/'));return{mode:'broadcast',page:'broadcast',arg:mid}}
   if(parts[1]==='toss'){return{mode:'qm-toss',page:'toss',arg:tokenFromHash(location.hash,'toss')}}
  if(parts[1]==='score-invite'){return{mode:'qm-invite',page:'invite',arg:tokenFromHash(location.hash,'score-invite')}}
  const page=VW.PAGES[parts[1]]?parts[1]:'live';return{mode:'viewer',page,arg:decodeURIComponent(parts.slice(2).join('/'))}
 }
 if(parts[0]==='live')return{mode:'viewer',page:'live',arg:''};
 if(parts[0]==='login'||parts[0]==='studio'){
  // Detect portal from hash and store in G
  G.portal=portalFromHash(location.hash);
  return{mode:'gate',page:'gate',arg:''};
 }
 const[page,...rest]=parts;return{mode:'scorer',page:PAGES[page]?page:'home',arg:decodeURIComponent(rest.join('/'))};
};
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
/* --navh = real height of the fixed bottom bar (0 when the nav is a rail / tray), so the scoring dock can pin right above it. */
{const nav=document.getElementById('nav'),set=()=>{const bar=nav&&getComputedStyle(nav).position==='fixed'&&nav.offsetWidth>=document.documentElement.clientWidth-1;document.documentElement.style.setProperty('--navh',(bar?nav.offsetHeight:0)+'px')};
 const toph=()=>{const h=document.querySelector(document.body.dataset.mode==='viewer'?'.vtop':'.top');document.documentElement.style.setProperty('--toph',(h?h.offsetHeight:0)+'px')};toph();addEventListener('resize',toph,{passive:true});new MutationObserver(toph).observe(document.body,{attributes:true,attributeFilter:['data-mode']});set();addEventListener('resize',set,{passive:true});addEventListener('orientationchange',set);if(window.ResizeObserver&&nav)new ResizeObserver(set).observe(nav);document.fonts?.ready?.then(set)}
let origin={x:innerWidth/2,y:innerHeight};
addEventListener('pointerdown',e=>{origin={x:e.clientX,y:e.clientY}},{capture:true,passive:true});

/* Premium transitions (View Transitions API; plain swap where unsupported or when reduced motion is on):
   slide = tab changes, shared = a match card growing into its full page, morph = a liquid circle from the tap point when crossing into / out of the studio. */
function transition(fn,r){
 const key=`${r.mode}/${r.page}/${r.arg}`,first=lastRoute===null,same=key===lastRoute,cross=!first&&(lastMode==='scorer')!==(r.mode==='scorer');
 const from=lastRoute||'';lastRoute=key;lastMode=r.mode;
 if(first||same||!document.startViewTransition||reduced()){fn();return}
 const root=document.documentElement,kind=cross?'morph':(r.mode==='viewer'&&(r.page==='match'||from.includes('/match/')))?'shared':'slide';
 root.dataset.vt=kind;
 const ORD=['v/live','v/recent','v/teams','v/tournaments','v/stats','scorer/home','scorer/score','scorer/matches','scorer/teams','scorer/tournaments','scorer/stats','scorer/settings'],ix=k=>ORD.indexOf(k.split('/').slice(0,2).join('/').replace(/^viewer/,'v')),a0=ix(from.replace(/^viewer\//,'v/')),a1=ix(key.replace(/^viewer\//,'v/'));
 root.dataset.dir=(a0>-1&&a1>-1&&a1<a0)?'back':'fwd';
 const t=document.startViewTransition(()=>{fn()});t.ready.catch(()=>{});t.updateCallbackDone?.catch(()=>{});
 if(kind==='morph')t.ready.then(()=>{const{x,y}=origin,rad=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
  root.animate({clipPath:[`circle(0px at ${x}px ${y}px)`,`circle(${rad}px at ${x}px ${y}px)`]},{duration:760,easing:'cubic-bezier(.7,0,.2,1)',pseudoElement:'::view-transition-new(root)'})}).catch(()=>{});
 t.finished.catch(()=>{}).finally(()=>{delete root.dataset.vt;delete root.dataset.dir;document.querySelectorAll('[data-vt]').forEach(el=>{el.style.viewTransitionName=''})});
}

/* In-place tab switch. Re-rendering the whole page for every tab tap rebuilt the hero (logos reloaded, layout jumped, the tab bar
   lost its scroll position) and that is what made tabs feel laggy on phones. Here only the content area (.mt) is swapped and the
   other tab bars just get their active state copied, so the hero, scroll position and bar stay exactly where they are. */
function swapTab(el){
 const r=route(),view=$('#view'),mt=view?.querySelector('.mt');
 const page=r.mode==='viewer'?VW.PAGES[(r.page==='recent'||r.page==='upcoming')?'live':r.page]:r.mode==='scorer'?PAGES[r.page]:null;
 if(!mt||!page||!el?.isConnected){render();return}
 let tmp,nmt;
 try{tmp=document.createElement('div');tmp.innerHTML=page(r.arg);nmt=tmp.querySelector('.mt')}catch(err){console.error(err);render();return}
 if(!nmt){render();return}
 const barsOld=[...view.querySelectorAll('.seg,.vseg')].filter(b=>!mt.contains(b)),barsNew=[...tmp.querySelectorAll('.seg,.vseg')].filter(b=>!nmt.contains(b));
 if(barsOld.length!==barsNew.length){render();return}
 view.setAttribute('data-stable','');
 const sy=window.scrollY;
 mt.replaceWith(nmt);
 {const oh=view.querySelector('.mhero'),nh=tmp.querySelector('.mhero');if(oh&&nh&&oh.className!==nh.className)oh.className=nh.className}   /* match-centre hero shrinks once you leave Summary */
 barsOld.forEach((b,i)=>{const nb=barsNew[i],ob=[...b.children],nn=[...nb.children];
  if(ob.length!==nn.length){b.innerHTML=nb.innerHTML;return}
  ob.forEach((x,k)=>{x.className=nn[k].className;x.setAttribute('aria-selected',nn[k].getAttribute('aria-selected'))})});
 const bar=el.closest('.seg,.vseg'),on=bar?.querySelector('[aria-selected="true"]');
 if(on&&bar.scrollWidth>bar.clientWidth+2){const left=Math.max(0,Math.min(bar.scrollWidth-bar.clientWidth,on.offsetLeft-(bar.clientWidth-on.offsetWidth)/2));bar.scrollTo?.({left,behavior:'smooth'})}
 if(r.mode==='viewer')VW.initRolls(view);
 /* Scroll rule shared by every tabbed page: a tab always opens at its own top. If the bar is stuck to the header (the user had scrolled
    into the old tab) jump to where the new content starts, otherwise keep the position. 'instant' because html has scroll-behavior:smooth,
    which made every programmatic jump a slow glide. */
 const gap=(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--toph'))||0)+8;
 if(bar&&bar.matches('.stick')&&bar.getBoundingClientRect().top<=gap+1){
  const start=nmt.getBoundingClientRect().top+window.scrollY-bar.offsetHeight-gap-14;
  window.scrollTo({top:Math.max(0,Math.min(sy,start)),behavior:'instant'});
 }else window.scrollTo({top:sy,behavior:'instant'});
 fixHeadings();
}

export function render(){
 const r=route();
 if(r.mode==='scorer'&&!isSignedIn()){S.next=location.hash;location.replace('#/login');return}
 // Signed in but NO league role → only the account page; nothing else in the studio. Fails CLOSED: it does not wait for the
 // role lookup, so an account is never shown studio screens (or labelled 'Scorer') just because it is signed in.
 if(r.mode==='scorer'&&cloudReady()&&loggedIn()&&!myRoles().length&&r.page!=='me'){location.replace('#/me');return}
 if(r.mode==='scorer'&&cloudReady()&&loggedIn()&&myRoles().length&&!canAccessPage(r.page)){notice('Your account does not have access to that page','bad');location.replace('#/home');return}
 if(r.mode==='scorer'&&r.page==='settings'){S.ui.meTab='settings';location.replace('#/me');return} // Settings now lives inside My account
 if(r.mode==='gate'&&isSignedIn()){const n=S.next;S.next='';location.replace(n&&!/^#\/(login|studio)/.test(n)?n:'#/home');return}
 transition(()=>paint(r),r);
 if(r.mode==='scorer'){rememberPlace();try{localStorage.setItem(LAST_PAGE,location.hash)}catch{}}
}function paint(r){
 const{page,arg}=r,view=$('#view'),key=r.mode+'/'+page+'/'+arg,keep=key===lastKey?window.scrollY:0;view?.removeAttribute('aria-busy');
 if(r.mode==='viewer'&&page==='live'&&key!==lastKey)S.pub.viewerTab='live';   // opening #/v/live must show Live, not whichever tab was open last
 const inStudio=r.mode==='scorer'&&page==='broadcast'&&!!STUDIO;
 if(inStudio&&key===lastKey&&view.querySelector('#bsRoot')){STUDIO.refresh();paintConn();return}
 STUDIO?.unmount();
 const ae=document.activeElement,refocus=ae?.dataset?.input?{k:ae.dataset.input,s:ae.selectionStart}:null;
 view.toggleAttribute('data-stable',key===lastKey);document.body.dataset.mode=r.mode==='scorer'?'scorer':'viewer';document.body.dataset.page=r.page;document.body.classList.toggle('is-gate',r.mode==='gate');
 
 /* Update nav visibility based on role */
 if(r.mode==='scorer'){
  const navEl=document.getElementById('nav');
  if(navEl){
   const gl=document.getElementById('golive');if(gl)gl.style.display=(!cloudReady()||isScorerRole())?'':'none';
   const items=navItems();
   navEl.querySelectorAll('[data-nav]').forEach(a=>{
    const pg=a.dataset.nav;
    const visible=items.some(n=>n.page===pg);
    a.style.display=visible?'':'none';
   });
  }
 }

 try{
  if(r.mode==='broadcast'){
   view.innerHTML=BC.broadcastView(arg);
   BC.mountBroadcast(arg);
  }else if(r.mode==='qm-toss'){
   view.innerHTML=arg?tossPage():`<div class="card"><h3>This toss link is not valid</h3><p class="muted">Ask the Coordinator for a new link.</p></div>`;
   if(arg)mountToss(arg);
  }else if(r.mode==='qm-invite'){
   view.innerHTML=arg?invitePage():`<div class="card"><h3>This invite link is not valid</h3><p class="muted">Ask for a new invite.</p></div>`;
   if(arg)mountInvite(arg,{onDone:()=>refreshAssigned().catch(()=>{}),goLogin:()=>{S.next=location.hash;location.hash='#/login'}});
  }else{
   view.innerHTML=r.mode==='viewer'?VW.PAGES[page](arg):r.mode==='gate'?gateView():PAGES[page](arg);
  }
 }
 catch(err){console.error(err);view.innerHTML=`<div class="card pad"><h3>Something went wrong</h3><p class="muted">${esc(friendlyErr(err.message))}</p><a class="btn" href="#/v/live">Go home</a></div>`}
 document.querySelectorAll('[data-nav]').forEach(a=>{const on=r.mode==='scorer'&&a.dataset.nav===(NAVKEY[page]||page);a.classList.toggle('on',on);on?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')});
 document.querySelector('.more-btn')?.classList.toggle('on',r.mode==='scorer'&&['teams','tournaments'].includes(NAVKEY[page]||page));   // on a phone these two live under More
 document.querySelectorAll('[data-vnav]').forEach(a=>{const on=(r.mode==='viewer'||r.mode==='broadcast')&&a.dataset.vnav===({recent:'live',upcoming:'live',team:'teams',tournament:'tournaments'}[page]||page);a.classList.toggle('on',on);on?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')});
 document.title=r.mode==='qm-toss'?'Match toss · PHCCL':r.mode==='qm-invite'?'Scoring invite · PHCCL':r.mode==='broadcast'?`Live · PHCCL`:r.mode==='viewer'?`${VW.TITLES[page]} · PHCCL Live`:r.mode==='gate'?'Scorer sign-in · PHCCL':`${TITLE[page]} · PHCCL`;
 if(key!==lastKey){FX.progress();window.scrollTo({top:0,behavior:'instant'})}else window.scrollTo({top:keep,behavior:'instant'});lastKey=key;fixHeadings();
 if(refocus){const el=document.querySelector(`[data-input="${refocus.k}"]`);if(el){el.focus();try{el.setSelectionRange(refocus.s,refocus.s)}catch{}}}
 paintConn();
 if(r.mode==='viewer'||r.mode==='broadcast'){
  VW.initRolls(view);ledMotion(view);badge();
  if(S.vtId)view.querySelector(`[data-vt="${CSS.escape(S.vtId)}"]`)?.style.setProperty('view-transition-name','vt-card');
  if(cloudReady()&&S.pub.rows===null&&!S.pub.err)refreshPub();
 }
 updateGoLive();presenceRoute(r.mode);paintAccount(r);if(r.mode==='scorer'&&r.page==='score')watchBoard();
 if(inStudio){const b=view.querySelector('#bsRoot');if(b)STUDIO.mount(b,{notice,go:id=>{location.hash='#/broadcast/'+encodeURIComponent(id)}})}
}
function paintConn(){const c=$('#connection');if(!c)return;const on=navigator.onLine;const st=S.league?.state;
 let txt=on?(isSignedIn()?(cloudReady()?'Online':`Scorer · ${who()||'online'}`):'Online'):'Offline';
 let cls='';
 if(!on){cls='off';if(isSignedIn()&&cloudReady())txt='Offline · saved on device'}
 else if(isSignedIn()&&cloudReady()){if(st==='syncing'){txt='Syncing…';cls='sync'}else if(st==='error'){txt='Not synced';cls='off'}}
 if(c.textContent!==txt)c.textContent=txt;c.classList.toggle('off',cls==='off');c.classList.toggle('sync',cls==='sync');c.setAttribute('role','status')}
setInterval(()=>{paintConn();if(route().page==='score')paintBallSync(current()?.m)},1500);
initInstall(()=>route().mode==='viewer');
let nudged=false;
/* Account button initials, the viewer's Sign-in/Studio link, and a one-time nudge when an admin gave this account a temporary password. */
function paintAccount(r){
 const av=document.getElementById('acctAv');if(av)av.textContent=initialsOf(cloudReady()?(loginUser()||'?'):'Device');
 const vs=document.getElementById('vStudio');if(vs){const on=isSignedIn();vs.href=on?'#/home':'#/login';vs.setAttribute('aria-label',on?'Open studio':'Sign in');const sp=vs.querySelector('span');if(sp)sp.textContent=on?'Studio':'Sign in'}
 if(cloudReady()&&loggedIn()&&mustChangePassword()&&r.mode==='scorer'&&!nudged&&!document.querySelector('#sheetRoot .sheet-wrap')){nudged=true;setTimeout(()=>{if(mustChangePassword())openPasswordSheet({forced:true}).then(ok=>{if(ok){notice('Password updated','ok');if(route().page==='me')render()}})},450)}
}
const badge=()=>{const n=VW.liveCount(),b=$('#liveBadge');if(b){b.hidden=!n;b.textContent=n||''}};
const save=()=>{if(!persist())notice('Storage full — export a backup now','bad');render()};
addEventListener('hashchange',()=>{BC.stopMesh();render()});addEventListener('online',render);addEventListener('offline',render);

/* ---------- viewer data (public, read-only) ---------- */
let pubFull=0,pubBusy=false,pubCache=new Map();
/* A pause is for spectators. Signed-in scorers and Admins, and a ground screen they are signed in on, keep getting every ball. */
const heeds=mode=>mode==='off'&&!(loggedIn()&&isScorerRole());
async function refreshPub(){
 if(!cloudReady()||pubBusy)return;pubBusy=true;lastPoll=Date.now();
 const prev=VW.marks(),oldSig=VW.sigOf(),oldErr=S.pub.err,oldMode=S.pub.mode,first=S.pub.rows===null,oldRows=first?null:VW.snaps();
 try{
  // Only changed matches are downloaded in full; the schedule row rides along in the same list.
  const full=!pubFull||!heeds(S.pub.mode)&&Date.now()-pubFull>(hasFeed()?300000:60000);   // the whole season now and then, the live feed in between
  const all=await syncPublic(pubCache,{quick:!full,heeds,onMode:m=>{S.pub.mode=m;S.pub.paused=heeds(m)},onPart:first?part=>{S.pub.rows=part.filter(r=>r.id!==SCHEDULE_ID);S.pub.schedule=scheduleOf(part);S.pub.at=Date.now();const r=route();if(r.mode==='viewer')paint(r)}:null});
  if(full)pubFull=Date.now();
  if(all.some(r=>pubCache.get(r.id)?.updated_at!==r.updated_at))S.pub.changedAt=Date.now();
  pubCache=new Map(all.map(r=>[r.id,r]));
  S.pub.rows=all.filter(r=>r.id!==SCHEDULE_ID);
  S.pub.schedule=scheduleOf(all);
  S.pub.err='';if(!heeds(S.pub.mode))S.pub.okAt=Date.now();
 }catch(err){S.pub.err=err.message;S.pub.rows??=[];S.pub.schedule??=null}
 if(!S.pub.paused)S.pub.at=Date.now();pubBusy=false;
 const r=route();if(r.mode!=='viewer'&&r.mode!=='broadcast')return;
 if(r.mode==='viewer'&&oldRows&&!S.pub.err){try{showMoments(momentsBetween(oldRows,VW.snaps()))}catch{}}
 const sync=$('#vsync');if(sync)sync.dataset.state=S.pub.err?'error':S.pub.paused?'idle':'live';
 if(first||oldErr!==S.pub.err||heeds(oldMode)!==heeds(S.pub.mode)){paint(r);return}
 if(VW.sigOf()===oldSig)return;
 badge();
 if(r.mode==='broadcast'){
  if(!BC.patchBroadcast(r.arg))paint(r);
  return;
 }
 if(!VW.patch(r.page,r.arg,prev))paint(r);
}
setInterval(()=>{const a=$('#vago');if(a)a.textContent=VW.ago(S.pub.at);VW.tickCountdowns()},1000);
/* Ask for the score as often as the page and the audience call for (live-pace.js). */
let lastPoll=0;
const hot=r=>r.page==='live'||r.page==='led'||r.page==='match'&&VW.isLiveId(r.arg);
setInterval(()=>{if(document.hidden||!navigator.onLine||route().mode!=='viewer')return;const r=route();
 const want=paceMs({loaded:S.pub.rows!==null,mode:heeds(S.pub.mode)||S.pub.mode==='slow'?S.pub.mode:feedBackup()?'slow':'auto',hot:VW.liveCount()>0&&hot(r),led:r.page==='led',ground:loggedIn()&&isScorerRole(),online:P.online,since:Date.now()-(S.pub.changedAt||0)});
 if(Date.now()-lastPoll<want-400)return;refreshPub()},1000);
setInterval(()=>{if(document.hidden||route().mode!=='scorer'||document.querySelector('#sheetRoot .sheet-wrap'))return;if(['home','score'].includes(route().page)&&cloudReady()&&loggedIn()&&isScorerRole())refreshAssigned().catch(()=>{})},45000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&route().mode==='viewer')refreshPub()});

/* ---------- live broadcast (scorer → public) ---------- */
const BCKEY='phccl-broadcast';let bcId='',bcTimer=0;try{bcId=localStorage.getItem(BCKEY)||''}catch{}
const setBc=id=>{bcId=id;try{id?localStorage.setItem(BCKEY,id):localStorage.removeItem(BCKEY)}catch{}};
function setSync(state,err=''){S.sync={state,at:Date.now(),err};const b=$('#syncbar');if(b)b.dataset.state=state;updateGoLive()}
function updateGoLive(){
 const el=$('#golive');if(!el)return;const on=!!bcId&&bcId===S.selected,any=!!bcId;
 el.classList.toggle('on',any);el.setAttribute('aria-pressed',String(on));el.dataset.state=S.sync.state;
 el.querySelector('span').textContent=any?(S.sync.state==='syncing'?'Syncing…':S.sync.state==='error'?'Retry live':on?'LIVE':'Live (other)'):(autoLiveOn()?'Auto-live':'Go live');
 const b=$('#syncbar');if(b)b.dataset.state=any?S.sync.state:'off';
}
/* One upload at a time, and always the newest score last: a ball entered while the previous one is still on its way goes out right after it. */
let pushing=null,pushAgain=false;
function pushNow(){
 if(pushing){pushAgain=true;return pushing}
 return pushing=pushOnce().finally(()=>{pushing=null;if(pushAgain){pushAgain=false;return pushNow()}});
}
async function pushOnce(){
 const m=matchById(bcId);if(!m){setBc('');return setSync('off')}
 if(!navigator.onLine)return setSync('syncing','Offline — will sync when back online');
 const pm=m.parentId?S.db.matches.find(x=>x.id===m.parentId):null;           // a Super Over is published inside its match
 try{await publish(pm||m,S.db,project);setSync('live');if(isFinal(m)){setBc('');setTimeout(()=>setSync('off'),2500)}}
 catch(err){const c=classify(err);
  if(stopsBroadcast(c.kind)){                                      // not ours any more / finished / another device took over → stop publishing, keep scoring locally
   clearTimeout(bcTimer);setBc('');setSync('off');
   if(c.kind==='not-assigned'&&!isAdmin()){m.scorerEmail='another scorer';persist({touch:false})}
   notice(c.text,'bad');if(route().page==='score')render();
  }else{setSync('error',c.text);notice('Live sync failed: '+c.text,'bad')}}
}
function scheduleBroadcast(){if(!bcId||!loggedIn()||!cloudReady()||!isScorerRole())return;clearTimeout(bcTimer);setSync('syncing');bcTimer=setTimeout(pushNow,300)}
hooks.persist.push(scheduleBroadcast);
/* ---- Auto-live (opt-in, per device, OFF by default): goes live on the first ball of a match ---- */
const ALKEY='phccl-autolive';
const autoLiveOn=()=>{try{return localStorage.getItem(ALKEY)==='1'}catch{return false}};
const alTried=new Set();
function maybeAutoLive(){
 if(!autoLiveOn()||bcId||!loggedIn()||!cloudReady()||!isScorerRole())return;
 const c=current();if(!c||c.m.parentId||isFinal(c.m)||alTried.has(c.m.id))return;
 if(!c.inn||!c.inn.events.length)return;                      // wait for the first ball
 alTried.add(c.m.id);A.golive(null,true).catch(()=>{});
}
hooks.persist.push(()=>setTimeout(maybeAutoLive,0));
// Auto-publish schedule (fixtures + unstarted matches) to Supabase on every save so viewers on other devices see upcoming matches.
// Debounced 1.5s — silently ignored if scorer is not signed in or cloud is not configured.
let schedTimer=0,leagueTimer=0,skipCloud=false,leagueNotice=false;
hooks.persist.push(()=>{clearTimeout(schedTimer);schedTimer=setTimeout(()=>publishSchedule(S.db,{quiet:true}).catch(()=>{}),1500)});
/* Cloud copy of the whole league. While a match is being scored every ball would upload the entire league (megabytes late in the season),
   so a live match saves to the cloud every 20 s instead of 1.2 s. The copy on this device is still written on EVERY ball, and the cloud copy is
   sent at once when the app goes to the background / the tab closes, and when the match finishes. */
const pushLeagueNow=()=>{clearTimeout(leagueTimer);leagueTimer=0;if(skipCloud||!cloudReady()||!loggedIn()||!isScorerRole())return Promise.resolve();
 return syncLeague().then(r=>{if(r?.deferred)return;S.league={state:'ok',at:Date.now(),err:''};if(!leagueNotice){leagueNotice=true;notice('League saved to the cloud','ok')}if(['settings','me'].includes(route().page))render()}).catch(err=>{S.league={state:'error',at:Date.now(),err:err.message};notice('Cloud save failed: '+err.message,'bad');if(['settings','me'].includes(route().page))render()})};
hooks.persist.push(()=>{if(skipCloud||!cloudReady()||!loggedIn()||!isScorerRole())return;clearTimeout(leagueTimer);S.league={state:'syncing',at:Date.now(),err:''};
 const scoring=S.db.matches.some(m=>m.status==='live'&&!m.parentId);
 leagueTimer=setTimeout(pushLeagueNow,scoring?20000:1200)});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&leagueTimer)pushLeagueNow()});
addEventListener('pagehide',()=>{if(leagueTimer)pushLeagueNow()});
let dirAt=0;document.addEventListener('visibilitychange',()=>{if(document.hidden||!cloudReady()||!loggedIn()||isScorerRole()||Date.now()-dirAt<60000)return;dirAt=Date.now();mergeServerTeams().catch(()=>{})});
addEventListener('online',()=>{if(bcId)scheduleBroadcast();publishSchedule(S.db).catch(()=>{});queueEventSync();if(loggedIn())hydrateLeague().catch(()=>{})});

/* ---- League sync. Two copies are JOINED (league-merge.js), never swapped: a match scored offline here survives a newer save from another phone.
   A save only goes through if the cloud still holds the copy this device last saw; otherwise the two are joined first, then saved. ---- */
const SEENKEY='phccl-league-seen';
/* Each tab remembers which cloud copy ITS league came from; the stored stamp always belongs to the stored league. With one shared stamp, a tab left
   open in the background passed for up to date and wrote its old league over the cloud, deleted matches included. */
let seen=null;try{seen=JSON.parse(localStorage.getItem(SEENKEY)||'null')}catch{}
const getSeen=()=>seen&&seen.u===loginUser()?seen.at:'';
const storeSeen=()=>{try{if(seen)localStorage.setItem(SEENKEY,JSON.stringify(seen))}catch{}};
const setSeen=at=>{seen={u:loginUser(),at};if(diskIsOurs())storeSeen()};
hooks.persist.push(storeSeen);
addEventListener('storage',e=>{if(e.key===KEY&&followOtherTab()&&!sheetOpen())render()});
const sheetOpen=()=>!!document.querySelector('#sheetRoot .sheet-wrap');
function adoptLeague(db){                                   // the copy being replaced goes to the on-device backups first (Settings → Automatic backups)
 autoSnapshot(JSON.parse(JSON.stringify(S.db)),{force:true,tag:'before-sync'}).then(ok=>ok&&refreshSnaps());
 const sel=S.selected;skipCloud=true;S.db={...blank(),...db};S.db.audit??=[];S.db.releases??=[];S.db.fixtures??=[];S.db.tournaments??=[];
 S.selected=matchById(sel)?sel:S.db.matches.at(-1)?.id||'';persist({touch:false});skipCloud=false;
}
let syncRun=null,deferT=0;
function syncLeague(){return syncRun??=joinAndPush().finally(()=>{syncRun=null})}
async function joinAndPush(){
 const total={changed:false,added:0,conflicts:[]};
 for(let i=0;i<4;i++){
  if(!(leagueEmpty(S.db)&&!S.db.epoch)){
   const sent=S.db.updatedAt,r=await pushLeague(S.db,{seen:getSeen()});
   if(r.skipped)return total;
   if(r.ok){setSeen(r.at);if(S.db.updatedAt!==sent&&!leagueTimer)leagueTimer=setTimeout(pushLeagueNow,1500);return total}
  }
  const remote=await pullLeague();
  if(!remote){if(leagueEmpty(S.db))return total;setSeen('');continue}
  if(sheetOpen()){clearTimeout(deferT);deferT=setTimeout(()=>pushLeagueNow().then(render),4000);return{...total,deferred:true}}   // never swap data under an open form
  const j=mergeLeague(S.db,remote.payload);
  setSeen(remote.updatedAt);
  if(j.changed){adoptLeague(j.db);total.changed=true;total.added+=j.added;total.conflicts.push(...j.conflicts)}
  if(!j.ahead)return total;
 }
 throw Error('Another device keeps saving at the same time. Trying again shortly.');
}

/* roles + team membership (typed) + linked player identity — always loaded together so the three can never disagree on screen */
async function loadIdentity(){
 await syncRoles();
 const [prof,rows]=await Promise.all([myProfile().catch(()=>[]),myTeams().catch(()=>[])]);
 S.profile=Array.isArray(prof)?(prof[0]||null):null;
 const t=parseTeamRows(rows);S.myTeamRows=t.rows;S.myTeamIds=t.ids;S.myAdminTeamIds=t.adminIds;
 refreshAssigned().catch(()=>{});
}
/* Matches the server has assigned to THIS account + the league's match rules (migration 010; silently empty on an older database). */
async function refreshAssigned(){
 if(!cloudReady()||!loggedIn()||!isScorerRole()){S.assigned={rows:[],at:0};S.settings=null;return}
 const [rows,settings]=await Promise.all([myAssignedMatches().catch(()=>null),getSettings().catch(()=>null)]);
 S.assigned={rows:Array.isArray(rows)?rows:[],at:Date.now()};S.settings=settings&&typeof settings==='object'?settings:null;
 const me=myEmail();let touched=false;
 for(const r of S.assigned.rows){const m=S.db.matches.find(x=>x.id===r.match_id);if(m&&m.scorerEmail!==me){m.scorerEmail=me;touched=true}}
 if(touched)persist({touch:false});
 if(['home','score','me','settings'].includes(route().page))render();
}
/* Register a freshly created match with the server and name its ONE scorer.
   Admin / Team Admin are asked who; a plain Scorer scores their own match. Returns the scorer e-mail, or '' when not registered. */
async function registerForMatch(m){
 if(!cloudReady()||!loggedIn()||!isScorerRole())return '';          // device-PIN mode / viewer: nothing to register
 if(m.scorerEmail)return m.scorerEmail;
 let who=myEmail();
 if(mayAssignOthers(myRoles())){
  const v=await formSheet('Who will score this match?',[{name:'email',label:'Scorer account (username or e-mail)',required:true,value:shortName(who),maxlength:120,autocomplete:'off'}],
   {submit:'Assign scorer',note:'Only this account can score this match, and only from one device at a time — nobody else can publish it. Keep your own name to score it yourself. You can change the scorer later in Settings → Match assignments.'});
  if(!v){notice('Saved on this device — assign a scorer before it can go live');return ''}
  who=v.email;
 }
 try{
  await registerMatch(m.id,who,buildSetup(S.db,m),{title:matchTitle(S.db,m),teamA:name(m.teamA),teamB:name(m.teamB),overs:m.overs});
  m.scorerEmail=toEmail(who);persist({touch:false});
  notice(toEmail(who)===toEmail(myEmail())?'You are the scorer for this match':`${shortName(toEmail(who))} is the only scorer for this match — it appears in their app`,'ok');
  refreshAssigned().catch(()=>{});return m.scorerEmail;
 }catch(err){const c=classify(err);
  if(c.kind==='missing-migration')return 'legacy';                   // database without 010: old behaviour, nothing to enforce
  notice(c.text,'bad');return '';}
}
async function refreshPlayerPortal(){
 if(!S.profile){S.playerPortal=null;return}
 S.playerPortal={loading:true};
 try{S.playerPortal=buildPlayerPortal(await listPlayerPublic(),S.profile)}
 catch(err){S.playerPortal={linked:true,error:err?.message||'Could not load published player stats',stats:null,history:[]}}
 if(route().page==='me')render();
}
async function syncRoles(){G._cachedRole=await loadRole();G._roles=myRoles();G._rolesLoaded=true;return G._cachedRole}
async function syncTeamRecord(t,{create=false}={}){
 if(!t||!cloudReady()||!loggedIn()||!isScorerRole())return;
 const roster=squadWire(t);
 try{
  if(create&&!t.cloudId){await createTeamRecord(t.id,t.name,roster);t.cloudId=t.id;save()}
  else await updateTeamRecord(t.cloudId||t.id,t.name,roster);
 }catch(err){notice('Saved on this device, but the shared team update failed: '+need009(err).message,'bad')}
}
/* Teams created server-side by approvals → local league (shared by every admin / assigned scorer).
   Matching: same cloudId → skip; same name → just link; otherwise create team + players locally. */
/* A squad on the wire: stable id + name, so a renamed player stays the same person on every device. */
const squadWire=t=>(t.roster||[]).map(id=>S.db.players.find(p=>p.id===id)).filter(Boolean).map(p=>({id:p.cid||p.id,name:p.name}));
async function mergeServerTeams(){
 if(!cloudReady()||!loggedIn())return false;
 // admins / assigned scorers read the full server list; everybody else (Player accounts) reads the read-only league directory (migration 015)
 let rows;S.dirState='loading';
 try{rows=isScorerRole()?await listTeams():await leagueDirectory();S.dirErr=''}
 catch(err){
  S.dirState='error';if(!isScorerRole()){S.dirErr=/does not exist|schema cache|PGRST202|404/i.test(String(err?.message))?'missing':String(err?.message||'error');if(route().page==='teams')render()}
  throw err}
 if(isScorerRole()){ // scorers also learn the OTHER teams' squads from the directory (opponents), best effort
  try{const all=await leagueDirectory();if(Array.isArray(all)){const seen=new Set((rows||[]).map(r=>r.id));rows=[...(rows||[]),...all.filter(r=>!seen.has(r.id))]}}catch{}}
 S.dirState='ok';
 if(!Array.isArray(rows)||!rows.length){if(['teams','team'].includes(route().page))render();return false}
 let changed=false;const norm=x=>String(x||'').trim().toLowerCase().replace(/\s+/g,' ');
 for(const r of rows){
  let t=S.db.teams.find(x=>x.cloudId===r.id)||S.db.teams.find(x=>norm(x.name)===norm(r.name));
  if(isDeleted(S.db,'cloudTeams',r.id))continue;
  const squad=(Array.isArray(r.players)?r.players:[]).map(p=>typeof p==='string'?{name:p}:{name:p?.name,id:p?.id}).filter(p=>p.name),names=squad.map(p=>p.name);
  if(!t){
   try{t=team(S.db,r.name,names)}catch{continue}
   changed=true;
  }
  {
   if(t.name!==r.name){try{updateTeam(S.db,t.id,{name:r.name});markRenamed(m=>m.teamA===t.id||m.teamB===t.id);changed=true}catch{}}
   if(Array.isArray(r.players)){
    const mine=t.roster.map(id=>S.db.players.find(p=>p.id===id)).filter(Boolean);
    const roster=squad.map(q=>{                                  // the id decides who it is; the name only when the server has no id for this player
     let p=q.id&&(S.db.players.find(x=>x.id===q.id||x.cid===q.id))||mine.find(x=>norm(x.name)===norm(q.name))||S.db.players.find(x=>x.id===player(S.db,q.name,t.id));
     if(q.id&&p.id!==q.id&&p.cid!==q.id){p.cid=q.id;changed=true}
     if(norm(p.name)!==norm(q.name)){p.name=q.name;markRenamed(m=>JSON.stringify(m.innings).includes(JSON.stringify(p.id)));changed=true}
     return p.id});
    if(roster.length!==t.roster.length||roster.some((id,i)=>id!==t.roster[i])){t.roster=[...new Set(roster)];changed=true}
   }
  }
  if(t.cloudId!==r.id){t.cloudId=r.id;changed=true}
 }
 if(changed){persist()}
 if(['teams','team','home','settings'].includes(route().page))render();
 return changed;
}
/* Admin: teams that exist only in the private backup are copied to the shared table so Player accounts can see them. */
async function backfillTeams(){
 if(!isAdmin()||!S.db.teams.length)return;
 const missing=S.db.teams.filter(t=>!t.cloudId);if(!missing.length)return;
 try{
  await syncTeams(missing.map(t=>({id:t.id,name:t.name,players:squadWire(t)})));
  await mergeServerTeams().catch(()=>{});
 }catch(err){console.warn('team backfill',err?.message)}
}
async function hydrateLeague({announce=false,replace=false}={}){
 if(!cloudReady()||!loggedIn()){S.league={state:'off',at:0,err:''};S.myTeamIds=[];S.myAdminTeamIds=null;S.myTeamRows=[];S.profile=null;S.playerPortal=null;return}
 clearTimeout(leagueTimer);
 S.dirState='loading';if(['teams','team'].includes(route().page))render();
 try{
  await ensureAuthUser();
  S.league={state:'syncing',at:Date.now(),err:''};
  // Load and cache role for UI display
  // roles, team membership and linked player together, in parallel with the league pull
  await loadIdentity();                      // roles first: pullLeague / pushLeague do nothing without a scoring role
  await refreshPlayerPortal();                // linked players can still see public match history without scorer rights
  if(route().page==='me')render();
  if(replace){const remote=await pullLeague();if(remote){adoptLeague({...remote.payload,epoch:Date.now(),updatedAt:new Date().toISOString()});setSeen(remote.updatedAt)}}
  const wasEmpty=leagueEmpty(S.db),j=await syncLeague();
  await mergeServerTeams().catch(e=>console.warn('team merge',e.message));
  await backfillTeams();
  if(j.changed){
   if(announce||j.added||j.conflicts.length)notice(j.conflicts.length?`Two copies of ${j.conflicts.length===1?'a match':j.conflicts.length+' matches'} had different balls. The later one is used; the other is kept under Settings, Automatic backups`:wasEmpty?'League restored from the cloud':'Joined with the changes from your other device','ok');
   render();
  }
  publishSchedule(S.db).catch(e=>console.warn('schedule publish',e.message));
  queueEventSync(300);                       // balls left over from the last time the app was open
  S.league={state:'ok',at:Date.now(),err:''};if(announce&&!leagueNotice){leagueNotice=true;notice('League saved to the cloud','ok')}
  finishDeletes().catch(()=>{});
 }catch(err){skipCloud=false;S.league={state:'error',at:Date.now(),err:err.message};if(announce)notice('Cloud save failed: '+err.message,'bad')}
 if(['settings','me'].includes(route().page))render();
}

/* ---------- scoring helpers ---------- */
const bpOf=m=>m.rules.ballsPerOver||6;
const rosterOf=id=>teamById(id)?.roster||[];
function addToRoster(teamId,pid){const t=teamById(teamId);if(t&&!t.roster.includes(pid))t.roster.push(pid)}
async function pickRole(role){
 const c=current();if(!c)return false;const{m,inn}=c,p=project(inn,m.rules),bp=bpOf(m),isBowl=role==='bowler';
 const other=role==='striker'?p.nonStriker:role==='nonStriker'?p.striker:null;
 const prevBowlers=prevOverBowlers(inn,m.rules),max=m.rules.maxOversPerBowler;
 const cands=squadFor(S.db,m,isBowl?inn.bowling:inn.batting).map(id=>{
  if(isBowl){const z=p.bowlers[id],used=z?z.balls:0;let dis=false,note='';if(prevBowlers.has(id)){dis=true;note='Bowled the previous over'}else if(max&&used>=max*bp){dis=true;note=`Already bowled ${max} overs`}else if(cantPlay(m,id,'bowl')){dis=true;note=cantPlay(m,id,'bowl')}
   return{id,today:!!used,sub:z?`${oversStr(used,bp)}-${z.runs}-${z.wickets}`:'Yet to bowl',disabled:dis,note}}
  const z=p.batters[id];let dis=false,note='';if(z?.out){dis=true;note='Already out'}else if(id===other){dis=true;note='At the crease'}else if(cantPlay(m,id,'bat')){dis=true;note=cantPlay(m,id,'bat')}else if(z?.retired){note='Retired hurt · may return'}
  return{id,sub:z?`${z.runs} (${z.balls})`:'Yet to bat',disabled:dis,note}});
 const label={striker:'Select striker',nonStriker:'Select non-striker',bowler:'Select bowler'}[role];
 const r=await pickPlayer(label,cands,{bowling:isBowl,hint:`${isBowl?name(inn.bowling):name(inn.batting)} squad`});
 if(!r)return false;let id=r.id;if(r.newName){id=player(S.db,r.newName,isBowl?inn.bowling:inn.batting);addToRoster(isBowl?inn.bowling:inn.batting,id)}
 try{setPosition(inn,role,id,m)}catch(err){notice(err.message,'bad');return false}
 persist();render();return true;
}
async function ensurePlayers(){
 for(const role of['striker','nonStriker','bowler']){const c=current();if(!c)return false;const p=project(c.inn,c.m.rules);if(!p[role]&&!(await pickRole(role)))return false}return true;
}
function closeInnings(){
 const c=current();if(!c)return;const{m,inn}=c;
 if(m.innings.length===1){inn.status='completed';const s=project(inn,m.rules),nx=emptyInnings(inn.bowling,inn.batting);nx.target=s.runs+1;m.innings.push(nx);carryPenalties(m,nx);save();notice(`Innings break · ${name(inn.batting)} ${s.runs}/${s.wickets} · target ${nx.target}`);setTimeout(()=>A.setup(),350)}
 else if(m.isSuperOver){                                              // the Super Over itself finished
  inn.status='completed';m.status='completed';
  const pm=S.db.matches.find(x=>x.id===m.parentId);
  if(pm){pm.result=resultText(pm,name);const w=soWinner(pm);if(w)pm.soPending=false;
   const f=S.db.fixtures.find(x=>x.matchId===pm.id),tt=f&&S.db.tournaments.find(x=>x.id===f.tournamentId);if(w&&f){f.status='played';if(tt)resolveBracket(S.db,tt)}
   save();notice(w?`${name(w)} won the Super Over`:'Super Over tied too','ok');if(!w)setTimeout(()=>askSO(pm),400)}
  else save()}
 else{inn.status='completed';m.status='completed';m.result=resultText(m,name);const f=S.db.fixtures.find(x=>x.matchId===m.id);if(needsSO(m))m.soPending=true;if(f&&!m.soPending){f.status='played';const tt=S.db.tournaments.find(x=>x.id===f.tournamentId);if(tt)resolveBracket(S.db,tt)}save();autoSnapshot(S.db,{force:true}).then(ok=>ok&&refreshSnaps());if(needsDownloadReminder(lastExport(),S.db.matches.length))setTimeout(()=>notice('Match saved — download a backup file from Settings','ok'),4500);const pom=playerOfMatch(m);notice(`${m.result||'Match complete'}${pom?` · POM ${name(pom.id)}`:''}`,'ok');if(m.soPending)setTimeout(()=>askSO(m),700)}
}
/* Tied match: offer a Super Over (the public result stays "live" until the scorer decides, because finished results are locked on the server). */
async function askSO(m){
 if(!needsSO(m)&&!m.soPending)return;
 const go=await confirmSheet('Match tied',`${name(m.teamA)} and ${name(m.teamB)} finished level. Play a Super Over to decide the winner?`,{ok:'Start Super Over',cancel:'Keep as tie'});
 if(go)return A.startso({dataset:{id:m.id}});
 m.soPending=false;const f=S.db.fixtures.find(x=>x.matchId===m.id);if(f){f.status='played';const tt=S.db.tournaments.find(x=>x.id===f.tournamentId);if(tt)resolveBracket(S.db,tt)}save();notice('Match kept as a tie','ok');
}
async function addBall(d){
 const c=current();if(!c)return;const{m,inn}=c;if(isFinal(m)||inn.status!=='live')return notice('Scoring is locked for this match');
 if(cloudReady()&&loggedIn()){const blk=scoringBlock(m,myEmail(),myRoles());if(blk)return notice(blk,'bad')}
 let p=project(inn,m.rules);if(!p.striker||!p.nonStriker||!p.bowler){if(!(await ensurePlayers()))return;p=project(inn,m.rules)}
 try{record(inn,d,{...m.rules,maxBalls:ballsFor(m,inn)})}catch(err){return notice(err.message,'bad')}
 const q=project(inn,m.rules),bp=bpOf(m),end=inningsState(m,inn).over;
 if(end){persist();return closeInnings()}
 const legal=!d.wide&&!d.noBall,overDone=legal&&q.balls%bp===0;
 if(overDone)inn.events.push({id:uid(),type:'set_bowler',position:'bowler',playerId:''});
 save();
 if(d.wicket){const role=!q.striker?'striker':!q.nonStriker?'nonStriker':null;if(role)await pickRole(role)}
 if(overDone)await pickRole('bowler');
}

/* ---------- correcting an earlier ball (rules: ball-edit.js, sheets: ball-edit-ui.js) ---------- */
const fixCtx={notice,pickRole,
 newPlayer(n,teamId){const id=player(S.db,n,teamId);addToRoster(teamId,id);return id},
 swap(){A.swap()},
 async retire(id,kind){const c=current();if(!c)return;const{m,inn}=c;
  try{retire(inn,{playerId:id,kind},m.rules)}catch(err){return notice(err.message,'bad')}
  if(inningsState(m,inn).over){persist();return closeInnings()}
  save();const q=project(inn,m.rules),role=!q.striker?'striker':!q.nonStriker?'nonStriker':null;if(role)await pickRole(role)},
 async commit(m,plan,reason){
  const was=isFinal(m),sides=bracketSides(S.db),f=S.db.fixtures.find(x=>x.matchId===m.id);
  applyPlan(S.db,m,plan,{reason,by:loggedIn()?myEmail():''});
  if(plan.reopen){m.soPending=false;if(f)f.status='live'}
  else if(m.status==='completed'){if(!needsSO(m))m.soPending=false;if(m.so&&chaseResult(m,project(m.innings[0],m.rules),project(m.innings[1],m.rules))!=='tie'){m.soHistory=[...(m.soHistory||[]),m.so];delete m.so}m.result=resultText(m,name)}
  const br=followCorrection(S.db,sides);
  if(was&&bcId!==m.id)m.pubStale=true;                       // finished: nothing else would send the corrected card to the public page
  save();
  if(plan.ends){S.selected=m.id;closeInnings();return}
  notice(br.started.length?`Correction saved. ${br.started.length} later knockout ${br.started.length===1?'match has':'matches have'} already started with the old result; check the fixtures`:plan.reopen?'Correction saved. The match is live again':'Correction saved · original kept','ok',br.started.length?9000:undefined);
  if(route().page==='score'&&current()?.m===m&&!isFinal(m))await ensurePlayers();
 }};
/* Only a match that is already public is published again: a correction must not make a private match public. */
async function republish(m){
 const pub=await fetchPublicOne(m.id,{fresh:true}),renamed=m.pubStale==='name';
 /* after a new name only the names may differ: if the public score is not the one on this device, leave it alone */
 const same=()=>{const a=normalizeRow(pub).snap.innings,b=buildSnapshot(m,S.db,project).innings;return a.length===b.length&&a.every((x,i)=>x.runs===b[i].runs&&x.wickets===b[i].wickets&&x.balls===b[i].balls)};
 if(pub&&(!renamed||same()))await publish(m,S.db,project);
 delete m.pubStale;persist({touch:renamed});
}
/* A published match carries the names it was played under. After a team, player or tournament gets a new name its finished matches are published again,
   or the public table and statistics would count the old and the new name as two. The server lets only an Admin do that, so the mark waits for one. */
function markRenamed(test){for(const m of S.db.matches)if(!m.pubStale&&m.innings.some(i=>i.events.some(e=>e.type==='ball'))&&test(m))m.pubStale='name'}

/* ---------- actions ---------- */

/* ---------- Qwick Match 2.0: build a match from the wizard spec, register it, set up toss + scorers ---------- */
async function createFromSpec(v){
 const db=S.db,find=n=>db.teams.find(t=>t.name.toLowerCase()===n.toLowerCase())||(canCreateTeam()?team(db,n,[]):null);
 const ta=find(v.a),tb=find(v.b);
 if(!ta||!tb){deny('create new teams here — pick existing teams');return null}
 let m;
 try{
  const rules=toEngineRules(normalizeRules({overs:v.overs,maxWickets:v.players-1,wideRuns:v.wide,noBallRuns:v.noBall,freeHit:v.freeHit,maxOversPerBowler:v.maxb||null}));
  m=match(db,ta.id,tb.id,v.overs,rules);
 }catch(err){notice(err.message,'bad');return null}
 m.sides={a:ta.id,b:tb.id};                       // home / visitor never change, even when the toss swaps who bats
 if(v.venue)m.venue=v.venue;
 if(v.at&&v.when!=='now')m.scheduledAt=v.at;
 persist();
 if(!(v.connected&&cloudReady()&&loggedIn()&&isScorerRole())){save();return m}           // device-PIN mode: in-person toss at the ground
 const me=myEmail(),setup={...buildSetup(S.db,m),sides:{a:ta.id,b:tb.id}};
 let scorer=me,open=false;
 try{
  if(v.scorer==='email')scorer=toEmail(v.scorerEmail);
  else if(v.scorer==='open'||v.scorer==='invite'){scorer='';open=true}
  else if(v.scorer==='nominee'){
   const rows=await C2.teamNominees([ta.cloudId||ta.id,tb.cloudId||tb.id]).catch(()=>[]);
   const n=(rows||[]).find(r=>r.slot==='primary'&&(r.team_id===(ta.cloudId||ta.id)))||(rows||[]).find(r=>r.slot==='primary');
   if(n?.email)scorer=n.email;else{scorer='';open=true;notice('No team scorer is nominated yet — the match is open to claim')}
  }
  await C2.registerMatchV2(m.id,scorer,setup,{title:matchTitle(S.db,m),teamA:ta.name,teamB:tb.name,overs:m.overs,scheduledAt:m.scheduledAt?new Date(m.scheduledAt).toISOString():null,open});
  if(!open)m.scorerEmail=toEmail(scorer);
  if(v.toss!=='manual')await C2.setTossRules(m.id,{openMin:v.tossWindow,caller:v.toss==='remote'?v.tossCaller:null,policy:v.tossPolicy,inPerson:false}).catch(err=>notice('Toss rules not saved: '+err.message,'bad'));
  if(v.backupEmail&&!open)await C2.setBackupScorer(m.id,v.backupEmail).catch(err=>notice('Backup scorer not saved: '+err.message,'bad'));
  if(v.scorer==='invite'){
   const r=await C2.createInvite(m.id,'primary',48),url=inviteLinkUrl(location.origin+location.pathname,r.token);
   const sh=openSheet('Send this to your scorer',`<p class="muted">The link works once and expires in 48 hours.</p><div class="qm-link"><input readonly value="${esc(url)}"><button class="btn" id="cpy">Copy</button></div>${qrSvg(url)}`);
   sh.body.querySelector('#cpy').onclick=async()=>{try{await navigator.clipboard.writeText(url);notice('Link copied','ok')}catch{notice('Select the link and copy it','bad')}};
  }
  if(open){db.matches=db.matches.filter(x=>x.id!==m.id);S.selected=db.matches.at(-1)?.id||''}   // it comes back to whoever claims it
  persist({touch:false});refreshAssigned().catch(()=>{});
  if(open)notice('Match created — it is waiting for a scorer','ok');
 }catch(err){
  const c=classify(err);
  db.matches=db.matches.filter(x=>x.id!==m.id);S.selected=db.matches.at(-1)?.id||'';persist({touch:false});
  notice(/Could not find the function|schema cache/i.test(String(err?.message))?'A database update is needed — ask the administrator to apply the latest update first':c.text,'bad');return null;
 }
 return m;
}

/* ---------- lossless failover: push every ball to the server log in small idempotent batches ---------- */
let evTimer=0,evBusy=false;
function queueEventSync(ms=2500){
 if(!cloudReady()||!loggedIn()||!isScorerRole())return;
 clearTimeout(evTimer);evTimer=setTimeout(syncEvents,ms);
}
async function syncEvents(){
 if(evBusy)return queueEventSync();evBusy=true;let again=0;
 try{
  for(const m of [...S.db.matches]){
   if(m.pubStale&&!m.deletePending&&(m.pubStale!=='name'||isAdmin()&&isFinal(m)&&m.id!==bcId))try{await republish(m)}catch(err){if(isNetErr(err))again=15000;else{delete m.pubStale;persist({touch:false});notice('The public page still shows the old score: '+classify(err).text,'bad')}}
   if(!m.scorerEmail||m.conflict||m.deletePending||isFinal(m)&&m.qmSynced)continue;
   try{for(let i=0;i<4;i++)if(await sendBalls(m)!=='again')break}
   catch(err){                                                       // one match the server refuses must not hold back the others
    if(isNetErr(err)||/timed out|unavailable/i.test(String(err?.message))){again=15000;break}      // one bar of signal: the phone says it is online, so no event will wake us
    if(!/Could not find the function|schema cache|not the assigned|not registered|Another device|final and locked/i.test(String(err?.message)))console.warn('event sync',err.message)}
  }
 }
 finally{evBusy=false;paintBallSync(current()?.m);if(again&&navigator.onLine)queueEventSync(again)}
}
/* Send the balls the server does not have. The server ignores an operation whose number it already holds, so an answer that stored fewer than we sent,
   or that is ahead of us, means another device wrote in between: compare the two before believing anything was saved. */
async function sendBalls(m){
 let seq=m.qmSeq||0;const ops=diffOps(m,m.qmAck||{},seq);if(!ops.length)return 'done';
 for(const b of batches(ops)){
  let r;try{r=await C2.pushEvents(m.id,toWire(b))}catch(err){if(/arrived before event/i.test(String(err?.message)))return settleBalls(m);throw err}
  if(r&&(Number(r.stored)<b.length||Number(r.last_seq)>b.at(-1).seq))return settleBalls(m);
  m.qmAck=ackOps(m.qmAck||{},b);m.qmSeq=b.at(-1).seq;persist({touch:false});
 }
 if(isFinal(m)){m.qmSynced=true;persist({touch:false})}
 return 'done';
}
async function settleBalls(m){
 const rows=await C2.pullEvents(m.id,0),r=reconcile(m,rows);
 if(r.state==='same'||r.state==='ahead'){m.qmAck=r.ack;m.qmSeq=r.seq;persist({touch:false});return r.state==='ahead'?'again':'done'}
 if(r.state==='behind'){
  autoSnapshot(JSON.parse(JSON.stringify(S.db)),{force:true,tag:'before-sync'});
  takeServer(m,r);persist({touch:false});notice(`Updated with ${r.onlyThere||'the'} ${r.onlyThere===1?'ball':'balls'} from the other device`,'ok');render();return 'done'}
 m.conflict={at:new Date().toISOString(),here:r.onlyHere,there:r.onlyThere};persist({touch:false});
 notice('Two devices scored this match differently. Choose which balls to keep','bad');render();return 'done';
}
hooks.persist.push(()=>queueEventSync());

const fxName=f=>`${f.home?name(f.home):'TBD'} v ${f.away?name(f.away):'TBD'}`;
const clashText=c=>{const [a,b]=c.fixtureIds.map(id=>S.db.fixtures.find(f=>f.id===id)),when=x=>`${fxName(x)} (${x.startsAt})`;return c.type==='ground'?`${c.venue}: ${when(a)} overlaps ${when(b)} by ${c.minutes} min.`:`${name(c.teamId)} plays ${when(a)} and ${when(b)} with only ${Math.max(0,c.minutes)} min between them.`};
/* one report layout for BOTH the database Health check and the Match-day checklist */
const COLS={OK:'#34e5a0',WARN:'#ff9f43',FAIL:'#ff5d6c',INFO:'#4d7cff'};
const checkRowsHtml=rows=>(rows||[]).map(r=>`<div class="pick" style="flex-direction:column;align-items:stretch;gap:4px"><span><span class="status-badge" style="background:color-mix(in srgb,${COLS[r.status]||'#666'} 18%,transparent);color:${COLS[r.status]||'var(--dim)'};border-color:color-mix(in srgb,${COLS[r.status]||'#666'} 38%,transparent)">${esc(r.status)}</span> <b>${esc(r.chk)}</b><small style="display:block">${esc(r.area)} · ${esc(r.detail||'')}</small></span></div>`).join('');
const isNetErr=err=>err instanceof TypeError||/failed to fetch|networkerror|load failed|network request/i.test(String(err?.message));
function markDelete(id){const m=matchById(id);if(!m)return;m.deletePending=new Date().toISOString();save();render();notice('You are offline. The match will be deleted as soon as the server confirms it','ok')}
function removeMatch(id){
 if(bcId===id){clearTimeout(bcTimer);setBc('');setSync('off')}
 if(S.pub.rows)S.pub.rows=S.pub.rows.filter(r=>r.id!==id);pubCache.delete(id);
 S.db.matches=S.db.matches.filter(x=>x.id!==id);removeForGood(S.db,id);
 for(const f of S.db.fixtures)if(f.matchId===id){f.matchId=null;f.status='scheduled';delete f.winner}
 if(S.selected===id)S.selected=S.db.matches.at(-1)?.id||'';
 save();if(leagueTimer)pushLeagueNow();                       // at once: a live match would otherwise hold the save back for 20 s
}
/* Confirmed by the person already; now by the server. */
async function deleteMatch(id){
 const online=cloudReady();
 if(online){
  if(!navigator.onLine)return markDelete(id);
  try{await deletePublished(id)}
  catch(err){
   if(isNetErr(err))return markDelete(id);
   if(!await confirmSheet('The server did not delete this match',`${classify(err).text}. Nothing has been removed. You can take it off this device only; other people may still see it.`,{ok:'Remove from this device only',danger:true}))return;
  }
 }
 removeMatch(id);location.hash='#/matches';notice(online?'Match deleted. The server confirmed it':'Match deleted','ok');
}
/* Cancelling a match on the server leaves its scorecard on this phone, so it kept showing up after being cancelled as a duplicate. Ask. */
async function offerRemoval(id){
 if(!S.db.matches.some(x=>x.id===id))return;
 if(await confirmSheet('Remove it from your matches too?','The match is cancelled. Its scorecard is still in your match list. Delete it if it was a duplicate or a test; keep it for a match that was really called off.',{ok:'Delete the match',cancel:'Keep the scorecard',danger:true}))await deleteMatch(id);
}
/* Runs whenever the league was joined with the cloud: signal is back, the app was opened, or somebody signed in. */
async function finishDeletes(){
 if(!loggedIn()||!isScorerRole())return;
 for(const m of S.db.matches.filter(x=>x.deletePending)){
  try{await deletePublished(m.id);removeMatch(m.id);notice('Match deleted. The server confirmed it','ok');render()}
  catch(err){if(isNetErr(err))return;const now=matchById(m.id);if(now)delete now.deletePending;save();render();notice('The server did not delete the match: '+classify(err).text,'bad')}
 }
}
const VA=makeViewerActions({notice,swapTab});   /* every spectator tap (tabs, share, follow, calendar, reminder...) lives in viewer-actions.js, shared with the lite viewer */
const A={
 async releaseplayer(el){const t=teamById(el.dataset.t||el.dataset.id);if(!t)return;if(!canReleasePlayer(t))return deny('release players from this team');
  S.ui.teamTab='squad';await releaseDesk(t,el.dataset.p||'',{save,sync:syncTeamRecord,notice,by:(typeof myEmail==='function'?myEmail():'')})},
 async restorerelease(el){try{const t=doRestore(el.dataset.id,{save});await syncTeamRecord(t);notice('Player restored to the squad','ok')}catch(err){notice(err.message,'bad')}},
 async quick(){
  const spec=await openWizard({teams:S.db.teams.map(t=>t.name),connected:cloudReady()&&loggedIn()&&isScorerRole(),mayAssign:mayAssignOthers(myRoles()),mayOpen:isScorerRole(),settings:S.settings||{}});
  if(!spec)return;
  const m=await createFromSpec(spec);if(!m)return;
  if(spec.at&&spec.when!=='now'){notice(spec.scorer==='open'?'Match posted — scorers can claim it':'Match scheduled — it is under Matches and in the scorer\u2019s list','ok');render();return}
  if(S.db.matches.some(x=>x.id===m.id)){
   if(spec.toss==='manual'&&!m.toss){                       // "In person": ask who won the toss at the ground BEFORE the match starts
    const sd=sidesOf(m),nm=id=>S.db.teams.find(t=>t.id===id)?.name||'Team';
    const v=await formSheet('Toss',[
     {name:'w',label:'Toss won by',type:'select',options:[['a',nm(sd.a)],['b',nm(sd.b)]],required:true},
     {name:'e',label:'Chose to',type:'select',options:[['bat','Bat first'],['bowl','Bowl first']],required:true}
    ],{submit:'Record toss & start',note:'Enter the result after checking at the ground.'});
    if(!v){                                                    // closed the sheet: keep the match, do not start it
     S.selected=m.id;save();location.hash='#/score';render();notice('Toss not recorded yet — the first team listed bats first by default','bad');return}
    try{localToss(m,v.w,v.e);save()}catch(err){notice(err.message,'bad')}
    if(spec.connected&&cloudReady()&&loggedIn()&&m.scorerEmail){
     try{await C2.setTossRules(m.id,{inPerson:true}).catch(()=>{});await C2.recordToss(m.id,v.w,v.e)}catch(err){notice('Toss saved on this device only: '+err.message,'bad')}}
   }
   S.selected=m.id;save();location.hash='#/score';render();setTimeout(()=>A.setup(),250)}
 },
 async setup(){await ensurePlayers()},
 async pick(el){const c=current();if(!c)return;const role=el.dataset.role;if(c.inn.status==='live'&&await changePlayer(c.m,role,fixCtx))return;return pickRole(role)},
 /* Correct an earlier ball: from a line of commentary, or from More (no ball given: choose one) */
 fixball(el){const m=matchById(el.dataset.id)||current()?.m;if(!m)return;return el.dataset.ev?correctBall(m,+el.dataset.inn,el.dataset.ev,fixCtx):chooseBall(m,fixCtx)},
 /* The scorer's screen stays calm: no celebration on a four, six, wicket or win. Those play on the LED scoreboard (led-gfx.js). */
 run(el){return addBall({bat:+el.dataset.v})},
 /* A plain wide is the commonest extra, so it is scored on the tap. Runs taken on it are added from the message, while it is still the last ball. */
 async extra(el){
  const c=current(),rules=c?.m.rules;
  if(el.dataset.v!=='wide'){const d=await extrasSheet(el.dataset.v,rules);if(d)await addBall(d);return}
  const lastId=()=>current()?.inn.events.filter(e=>e.type==='ball').at(-1)?.id,before=lastId();
  await addBall(wideEvent(rules,0));
  const id=lastId();if(!id||id===before||current().inn!==c.inn||c.inn.status!=='live')return;
  noticeAct('Wide added','Add runs',async()=>{
   if(current()?.inn!==c.inn||lastId()!==id)return notice('The next ball is already scored. Use Undo to change the wide');
   const d=await extrasSheet('wide',rules);if(!d||lastId()!==id||(d.wide===wideEvent(rules,0).wide))return;
   try{undoBall(S.db,c.m,'Runs taken on the wide')}catch(err){return notice(err.message,'bad')}
   await addBall(d)});
 },
 async overthrow(el){const d=await overthrowSheet(current()?.m.rules);if(d)await addBall(d)},
 async wicket(){
  const c=current();if(!c||c.inn.status!=='live')return;const p=project(c.inn,c.m.rules);if(!p.striker||!p.nonStriker||!p.bowler){if(!(await ensurePlayers()))return}
  const q=project(c.inn,c.m.rules),roster=[...new Set([...squadFor(S.db,c.m,c.inn.bowling)])];
  const r=await wicketSheet({striker:q.striker,nonStriker:q.nonStriker,fielders:roster,freeHit:q.freeHit,bowler:q.bowler});if(!r)return;
  let fid=r.fielderId;if(r.newFielder){fid=player(S.db,r.newFielder,c.inn.bowling);addToRoster(c.inn.bowling,fid)}
  await addBall(wicketEvent(c.m.rules,r,fid));
 },
 swap(){const c=current();if(c&&c.inn.status==='live'&&!isFinal(c.m)){c.inn.events.push({id:uid(),type:'swap'});save()}},
 async endinn(){
  const c=current();if(!c)return;const{m,inn}=c,last=m.innings.length>1,p=project(inn,m.rules);
  /* A side with fewer players is out of batters before the match's wicket limit. That is all out, which matters for net run rate. */
  const short=p.wickets>0&&p.wickets>=squadFor(S.db,m,inn.batting).length-1;
  const v=await formSheet(last?'End the match?':'End this innings?',[{name:'why',label:'Why is it ending now?',type:'select',value:short?'out':'other',options:[['other','Other reason'],['out',`${name(inn.batting)} have no batters left (all out)`]]}],{submit:last?'End match':'End innings',danger:true,note:last?'The result will be calculated from the current scores.':`${name(inn.batting)} will stop batting and ${name(inn.bowling)} will chase.`});
  if(!v)return;if(v.why==='out')inn.allOut=true;else delete inn.allOut;closeInnings();
 },
 async undo(){
  const c=current();if(!c)return;const{m}=c;let ix=c.idx,inn=c.inn;
  if(!inn.events.some(e=>e.type==='ball')&&ix>0){ix--;inn=m.innings[ix]}
  const last=[...inn.events].reverse().find(e=>e.type==='ball');if(!last)return notice('No delivery to undo');
  const v=await formSheet('Undo last ball',[{name:'reason',label:'Why? (kept in the audit log)',type:'select',value:'Wrong runs entered',options:['Wrong runs entered','Wrong batter or bowler','Mis-tap','Umpire changed the decision','Other'].map(x=>[x,x])}],{submit:'Undo ball',danger:true,note:`Removes: ${last.wicket?'wicket':last.wide?'wide':last.noBall?'no ball':(last.bat||0)+' run(s)'} · ${name(last.bowlerId)} to ${name(last.strikerId)}`});
  if(!v)return;
  try{const r=undoBall(S.db,m,v.reason);if(r.reopened){const f=S.db.fixtures.find(x=>x.matchId===m.id);if(f)f.status='live'}save();notice('Ball removed · original kept in audit log')}catch(err){notice(err.message,'bad')}
 },

 /* Redo: puts back the ball the last Undo removed (only until something else changes). */
 async redo(){
  const c=current();if(!c)return;const{m,inn}=c;
  try{redoBall(S.db,m)}catch(err){return notice(err.message,'bad')}
  if(inningsState(m,inn).over){persist();return closeInnings()}
  save();notice('Ball restored');
 },
 /* Retirements, timed out, penalty runs, substitutes and a manual revised target. */
 async more(){
  const c=current();if(!c)return;const{m,inn}=c;if(isFinal(m)||inn.status!=='live')return notice('Scoring is locked for this match');
  const chasing=m.innings.length>1&&inn===m.innings[1];
  const opts=[['fix','Correct an earlier ball'],['retire_hurt','Batter retired hurt'],['retire_out','Batter retired out'],['timed_out','Batter timed out'],['penalty','Penalty runs'],['sub','Substitute player']];
  if(chasing){opts.push(['revise',inn.revised?'Change revised target':'Revised target (rain / DLS)']);if(inn.revised)opts.push(['unrevise','Remove revised target'])}
  const v=await formSheet('More scoring options',[{name:'what',label:'What happened?',type:'select',options:opts}],{submit:'Next'});if(!v)return;
  if(v.what==='fix')return chooseBall(m,fixCtx);
  const done=async()=>{if(inningsState(m,inn).over){persist();return closeInnings()}save();const q=project(inn,m.rules),role=!q.striker?'striker':!q.nonStriker?'nonStriker':null;if(role)await pickRole(role)};
  const teams=[[m.teamA,name(m.teamA)],[m.teamB,name(m.teamB)]];
  try{
   if(['retire_hurt','retire_out','timed_out'].includes(v.what)){
    const p=project(inn,m.rules),at=[p.striker,p.nonStriker].filter(Boolean);if(!at.length)return notice('No batter at the crease','bad');
    const kind=v.what==='retire_out'?'out':'hurt';
    if(v.what!=='timed_out'&&!mayRetire(m.permissions,kind))return notice('Retirements are switched off for this match','bad');
    const w=await formSheet(v.what==='timed_out'?'Who is timed out?':'Who is retiring?',[{name:'who',label:'Batter',type:'select',options:at.map(id=>[id,name(id)])}],{submit:'Confirm',danger:true,note:v.what==='retire_hurt'?'Not a wicket. He may come back later.':'This counts as a wicket (no credit to the bowler).'});if(!w)return;
    if(v.what==='timed_out')timedOut(inn,{playerId:w.who},m.rules);else retire(inn,{playerId:w.who,kind},m.rules);
    return done();
   }
   if(v.what==='penalty'){
    const w=await formSheet('Penalty runs',[{name:'team',label:'Runs awarded to',type:'select',options:teams},{name:'runs',label:'Runs',type:'number',value:5,min:1,max:20,inputmode:'numeric',required:true},{name:'reason',label:'Reason',maxlength:120}],{submit:'Add penalty',note:'Added to the team total. Not credited to any batter or bowler.'});if(!w)return;
    awardPenalty(m,{teamId:w.team,runs:w.runs,reason:w.reason});notice(`${w.runs} penalty runs to ${name(w.team)}`,'ok');return done();
   }
   if(v.what==='sub'){
    const w=await formSheet('Substitute',[{name:'team',label:'Team',type:'select',options:teams},{name:'kind',label:'Type',type:'select',options:[['fielding','Fielding only (cannot bat, bowl or keep)'],['concussion','Concussion replacement (can bat and bowl)']]}],{submit:'Next'});if(!w)return;
    const cands=rosterOf(w.team).map(id=>({id,sub:'',disabled:!!cantPlay(m,id,'field'),note:cantPlay(m,id,'field')}));
    const r=await pickPlayer('Who is coming on?',cands,{hint:`${name(w.team)} squad`});if(!r)return;
    const inId=r.id||player(S.db,r.newName,w.team);let outId='';
    if(w.kind==='concussion'){const o=await pickPlayer('Who is he replacing?',rosterOf(w.team).filter(x=>x!==inId).map(id=>({id,sub:''})),{allowNew:false});if(!o)return;outId=o.id}
    substitute(S.db,m,{teamId:w.team,inId,outId,kind:w.kind});save();return notice(`${name(inId)} is a ${w.kind==='concussion'?'concussion replacement':'substitute fielder'} for ${name(w.team)}`,'ok');
   }
   if(v.what==='revise'){
    const w=await formSheet('Revised target',[{name:'target',label:'New target (runs to win)',type:'number',value:inn.target||'',min:1,inputmode:'numeric',required:true},{name:'overs',label:'Overs available to the chasing side',type:'number',value:oversFor(m,inn),min:1,max:m.overs,inputmode:'numeric',required:true},{name:'reason',label:'Reason (kept in the audit log)',value:'Rain',required:true,maxlength:150}],{submit:'Set revised target',note:'Enter the figures the umpires or committee worked out. The app does not calculate DLS.'});if(!w)return;
    reviseTarget(S.db,m,{target:w.target,overs:w.overs,reason:w.reason});notice(`Revised target ${w.target} from ${w.overs} overs`,'ok');return done();
   }
   if(v.what==='unrevise'){
    if(!(await confirmSheet('Remove revised target?','The original target and overs will be used again.',{ok:'Remove'})))return;
    clearRevisedTarget(S.db,m);save();return notice('Original target restored','ok');
   }
  }catch(err){notice(err.message,'bad')}
 },
 async share(el){const m=matchById(el.dataset.id);if(!m)return;const text=shareText(m);
  const link=matchLink(m.id),s=openSheet('Share match',`<div class="led-photo-box" data-photo role="status">Making the photo…</div><pre class="sharebox">${esc(text)}</pre><div class="sheet-actions"><button class="btn primary" data-img>Share photo</button>${link?'<button class="btn" data-link>Copy link</button>':''}</div>${link?`<details class="qr-d" open><summary>Show QR code</summary><div class="qr-box"></div><p class="muted c">Scan to follow this match live</p><p class="mini muted c">Tap the QR code to share it</p></details>`:''}`,{cls:'sm'});
  if(link)mountQr(s.body.querySelector('.qr-box'),link,{kind:'match',title:`${name(m.teamA)} vs ${name(m.teamB)}`,sub:'Scan to follow this match',text,notice}).catch(()=>{});
  const cl=s.body.querySelector('[data-link]');if(cl)cl.onclick=async()=>{try{await navigator.clipboard.writeText(shareDataOf(m,S.db).url);notice('Link copied — it shows the scoreboard when pasted','ok')}catch{notice('Copy failed — select the text manually','bad')}};
  const photo=ledPhoto(s.body.querySelector('[data-photo]'),async()=>shareDataOf(m,S.db));
  s.body.querySelector('[data-img]').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{await afterShare(await photo.share(),notice)}catch(err){notice(friendlyErr(err.message),'bad')}b.disabled=false};
 },
 openscorer(el){S.selected=el.dataset.id},
 openbc(el){location.hash='#/v/broadcast/'+encodeURIComponent(el.dataset.id)},
 resume(el){S.selected=el.dataset.id;save();location.hash='#/score'},
 startscheduled(el){S.selected=el.dataset.id;save();location.hash='#/score';render();setTimeout(()=>A.setup(),250)},
 /* Deleting is confirmed by the server before anything disappears here. Offline: the match is marked and removed when the server confirms. */
 async delmatch(el){
  const id=el.dataset.id,m=matchById(id);if(!m)return;
  if(m.deletePending){delete m.deletePending;save();render();return notice('The match will be kept','ok')}
  const online=cloudReady(),live=!isFinal(m);
  const msg=(live?'This match is still in progress. ':'')+(online?'The scorecard and every ball will be removed from the live scoreboard, from the cloud copy and from this device.':'The scorecard and every ball will be removed from this device.');
  if(await confirmSheet('Delete this match?',msg,{ok:'Delete',danger:true}))await deleteMatch(id);
 },
 async fixconflict(el){
  const m=matchById(el.dataset.id);if(!m?.conflict)return;
  let r;try{r=reconcile(m,await C2.pullEvents(m.id,0))}catch(err){return notice(friendlyErr(err.message),'bad')}
  if(r.state!=='diverged'){delete m.conflict;persist({touch:false});render();queueEventSync();return notice('The two devices agree again','ok')}
  const there=takeServer(JSON.parse(JSON.stringify(m)),r),line=x=>x.innings.map(i=>{const p=project(i,m.rules);return `${name(i.batting)} ${p.runs}/${p.wickets} (${p.overs})`}).join(' · ');
  const sh=openSheet('Which balls are right?',`<p class="muted">Two devices scored this match at the same time. Pick one version. The other is kept in Settings, Automatic backups.</p>
   <button class="pick conflict-pick" data-k="here"><span><b>This device</b><small>${esc(line(m))}</small><small>${r.onlyHere} ${r.onlyHere===1?'ball':'balls'} the server does not have</small></span></button>
   <button class="pick conflict-pick" data-k="there"><span><b>The other device</b><small>${esc(line(there))}</small><small>${r.onlyThere} ${r.onlyThere===1?'ball':'balls'} this device does not have</small></span></button>`,{cls:'sm'});
  sh.body.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{
   autoSnapshot(JSON.parse(JSON.stringify(S.db)),{force:true,tag:'before-sync'}).then(ok=>ok&&refreshSnaps());
   if(b.dataset.k==='there')takeServer(m,r);else{m.qmAck=r.ack;m.qmSeq=r.seq}
   delete m.conflict;save();sh.close?.();render();notice('Match settled','ok')});
 },
 async resultcard(el){const m=matchById(el.dataset.id);if(!m)return;if(!isFinal(m))return notice('Result card is available after the match ends','bad');
  try{await shareResultCard(m,S.db,notice)}catch(e){notice('Could not make the card: '+(e?.message||e),'bad')}
 },
 async matchexport(el){
  const m=matchById(el.dataset.id);if(!m)return;
  const v=await formSheet('Export match',[{name:'k',label:'Format',type:'select',value:'scorecard',options:[['scorecard','Scorecard (CSV, opens in Excel)'],['bbb','Ball-by-ball (CSV)'],['pdf','Print / save as PDF']]}],{submit:'Export'});
  if(!v)return;
  const slug=(name(m.teamA)+'-vs-'+name(m.teamB)).replace(/[^\w\u0900-\u097F]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'match';
  const {scorecardCsv,ballByBallCsv,scorecardHtml,downloadText,openPrint}=await EX();
  if(v.k==='bbb')downloadText(`${slug}-ball-by-ball.csv`,ballByBallCsv(m,S.db));
  else if(v.k==='pdf'){if(!openPrint(`${name(m.teamA)} vs ${name(m.teamB)}`,scorecardHtml(m,S.db)))notice('Allow pop-ups to print or save as PDF','bad')}
  else downloadText(`${slug}-scorecard.csv`,scorecardCsv(m,S.db));
 },
 async standingscsv(el){const {standingsCsv,downloadText}=await EX();const t=S.db.tournaments.find(x=>x.id===el.dataset.id);if(!t)return;downloadText(`${t.name.replace(/[^\w\u0900-\u097F]+/g,'-')}-points-table.csv`,standingsCsv(S.db,t.id))},
 async playerscsv(el){const {playersCsv,downloadText}=await EX();const tid=el.dataset.id||'';downloadText(`phccl-players${tid?'-'+tid.slice(0,6):''}.csv`,playersCsv(S.db,tid))},
 async matchreport(el){if(!cloudReady()||!loggedIn())return notice('Sign in first. Reports are saved in the cloud','bad');await (await import('./report-ui.js')).openReport(el.dataset.id,{notice})},
 async reportqueue(){await (await import('./report-ui.js')).openReportQueue({notice})},
 async archives(){await (await import('./report-ui.js')).openArchives({notice})},
 async chances(el){
  const t=S.db.tournaments.find(x=>x.id===el.dataset.id);if(!t)return;const {openChances}=await import('./chances-ui.js');
  const open=S.db.fixtures.filter(f=>f.tournamentId===t.id&&(!f.stage||f.stage==='group')&&f.home&&f.away&&['scheduled','postponed','live'].includes(f.status)).map(f=>[f.home,f.away]);
  const h2h={};for(const m of S.db.matches)if(m.tournamentId===t.id&&(!m.stage||m.stage==='group')&&m.status==='completed'){const w=outcome(m)?.winner;if(w)(h2h[w]??={})[w===m.teamA?m.teamB:m.teamA]=(h2h[w]?.[w===m.teamA?m.teamB:m.teamA]||0)+1}
  for(const f of S.db.fixtures)if(f.tournamentId===t.id&&f.walkover&&f.winner&&(!f.stage||f.stage==='group')){const l=f.winner===f.home?f.away:f.home;(h2h[f.winner]??={})[l]=(h2h[f.winner][l]||0)+1}
  const part=(g,ids)=>{const rows=standings(S.db,t.id,g?.id||null).map(z=>({...z,name:name(z.id)})),set=new Set(ids);return{name:g?.name||'',rows,left:open.filter(([a,b])=>set.has(a)&&set.has(b)),h2h,spots:(g?t.knockout?.perGroup:t.knockout?.size)||Math.max(1,Math.min(4,Math.floor(rows.length/2)))}};
  openChances({title:t.name,points:t.points,order:t.tieBreakers,groups:t.groups?.length?t.groups.map(g=>part(g,g.teamIds)):[part(null,t.teamIds)]});
 },
 async noresult(el){
  const id=el.dataset.id;const m=matchById(id);if(!m)return;
  if(isFinal(m))return notice('This match is already finished','bad');
  if(m.status==='postponed')return notice('Match is postponed. Start it first','bad');
  const v=await formSheet('Mark as No result',[{name:'k',label:'Outcome',type:'select',value:'no_result',options:[['no_result','No result (rain / light / ground)'],['abandoned','Abandoned']]},{name:'r',label:'Reason (kept in audit log)',required:true,maxlength:160,placeholder:'e.g. Rain stopped play, ground unfit…'}],{submit:'Mark no result',danger:true,note:'Both teams get the tournament\u2019s "no result" points. No runs or balls count towards NRR. You can reopen the match later from its match page.'});
  if(!v)return;if(!v.r)return notice('Reason is required','bad');
  const kind=v.k==='abandoned'?'abandoned':'no_result';
  m.status=kind;m.result=(kind==='abandoned'?'Match abandoned':'No result')+' \u00b7 '+v.r;m.noResultAt=new Date().toISOString();
  S.db.audit.push({id:uid(),matchId:id,action:kind,reason:v.r,at:new Date().toISOString()});
  for(const f of S.db.fixtures)if(f.matchId===id){f.status='played';(f.history=f.history||[]).push({at:new Date().toISOString(),reason:v.r,old:{status:'live'}})}
  save();notice(m.result,'ok')
 },
 async reopenmatch(el){
  const id=el.dataset.id;const m=matchById(id);if(!m)return;
  if(!isNR(m))return notice('Only no-result / abandoned matches can be reopened','bad');
  if(!await confirmSheet('Reopen this match?','The no-result mark will be removed and the match goes back to live scoring. Points table will update.',{ok:'Reopen'}))return;
  m.status='live';m.result='';delete m.noResultAt;
  S.db.audit.push({id:uid(),matchId:id,action:'reopen',reason:'No-result mark removed',at:new Date().toISOString()});
  /* someone may already have been named to go through: the match decides again */
  changingResult(S.db,()=>{for(const f of S.db.fixtures)if(f.matchId===id){f.status='live';delete f.winner}});
  save();notice('Match reopened','ok')
 },
 async postponematch(el){
  const id=el.dataset.id;const m=matchById(id);if(!m)return;
  if(isFinal(m))return notice('Cannot postpone a finished match','bad');
  const v=await formSheet('Postpone match',[{name:'r',label:'Reason (kept in audit log)',required:true,maxlength:160,placeholder:'e.g. Rain, ground not available…'},{name:'d',label:'New date / time (optional)',placeholder:'e.g. 2026-11-15 10:00'}],{submit:'Postpone',note:'The match will appear as Postponed on the upcoming fixtures board.'});
  if(!v)return;if(!v.r)return notice('Reason is required','bad');
  m.status='postponed';m.postponedAt=new Date().toISOString();m.postponedReason=v.r;
  if(v.d)m.scheduledAt=v.d;
  S.db.audit.push({id:uid(),matchId:id,action:'postpone',reason:v.r,at:new Date().toISOString()});
  // Reset linked fixture back to scheduled so it can be re-started
  for(const f of S.db.fixtures)if(f.matchId===id){f.matchId=null;f.status='postponed';delete f.winner;f.history.push({at:new Date().toISOString(),reason:v.r,old:{status:'live'}})}
  if(S.selected===id)S.selected='';
  save();notice('Match postponed','ok')
 },
 /* teams & players */
 ucard(el){openUltimateCard(el.dataset.id,notice)},
 async newteam(){if(!canCreateTeam())return deny('create teams');const v=await formSheet('New team',[{name:'n',label:'Team name',required:true,maxlength:60,placeholder:'e.g. Rajpur Rockets'},{name:'logo',label:'Team logo (optional)',type:'file'},{name:'r',label:'Players (one per line)',type:'textarea',placeholder:'Rohit Kumar\nAman Singh'}],{submit:'Create team',note:'With cloud sync on, the team name and squad are shared with league accounts. Team logos stay on this device unless published with a match.'});
  if(!v)return;try{const t=team(S.db,v.n,v.r.split(/\r?\n|,/).map(x=>x.trim()).filter(Boolean));if(v.logo)updateTeam(S.db,t.id,{logo:v.logo});save();await syncTeamRecord(t,{create:true});location.hash='#/team/'+t.id}catch(err){notice(err.message,'bad')}},
 async addplayer(el){const t=teamById(el.dataset.id);if(!t)return;if(!canEditTeam(t))return deny('change this team\u2019s squad');const cands=S.db.players.filter(p=>!t.roster.includes(p.id)).map(p=>({id:p.id,sub:S.db.teams.find(x=>x.roster.includes(p.id))?.name||'Free player'}));
  const r=await pickPlayer('Add to '+t.name,cands,{hint:'Same name as someone in another team? Type it under "Not listed" to create a separate person.'});if(!r)return;
  if(r.id){const other=S.db.teams.filter(x=>x.id!==t.id&&x.roster.includes(r.id));if(other.length&&!(await confirmSheet('Already in another team',`${name(r.id)} already plays for ${other.map(x=>x.name).join(', ')}. Add the SAME person to ${t.name} too? If it is a different person with the same name, cancel and type the name under "Not listed".`,{ok:'Same person — add'})))return}
  const id=r.newName?player(S.db,r.newName,t.id):r.id;addToRoster(t.id,id);S.ui.teamTab='squad';save();await syncTeamRecord(t);notice('Player added','ok')},
 async renameteam(el){const t=teamById(el.dataset.id);if(!canEditTeam(t))return deny('edit this team');const v=await formSheet('Edit team',[{name:'n',label:'Team name',value:t.name,required:true,maxlength:60},{name:'logo',label:'Team logo',type:'file',current:t.logo||'',previewName:t.name}],{submit:'Save team',note:'Team name and squad changes are shared with assigned league accounts when cloud sync is on.'});if(!v||!v.n)return;const was=t.name;try{updateTeam(S.db,t.id,{name:v.n,...(v.logo!==undefined?{logo:v.logo}:{})});if(t.name!==was)markRenamed(m=>m.teamA===t.id||m.teamB===t.id);save();await syncTeamRecord(t)}catch(err){notice(err.message,'bad')}},
 async delteam(el){const t=teamById(el.dataset.id);if(!canEditTeam(t))return deny('delete this team');if(S.db.tournaments.some(x=>x.teamIds.includes(t.id)))return notice('Remove the team from tournaments first','bad');
  const played=S.db.matches.filter(m=>m.teamA===t.id||m.teamB===t.id).length;if(played)return notice(`${t.name} has ${played} ${played===1?'match':'matches'} in the season history, so it cannot be deleted`,'bad');
  if(!await confirmSheet('Delete team?',`${t.name} will be removed. Players stay in the directory.`,{ok:'Delete',danger:true}))return;
  if(t.cloudId&&cloudReady()&&loggedIn()){
   try{if(!navigator.onLine)throw TypeError('Failed to fetch');await deleteTeamRecord(t.cloudId)}
   catch(err){if(isNetErr(err))return notice('You are offline. The team was not deleted; try again when you are connected','bad');
    if(!await confirmSheet('The server did not delete this team',`${classify(err).text}. Nothing has been removed. You can take it off this device only; other people will still see it.`,{ok:'Remove from this device only',danger:true}))return}
   tombstone(S.db,'cloudTeams',t.cloudId);
  }
  S.db.teams=S.db.teams.filter(x=>x.id!==t.id);location.hash='#/teams';save();notice('Team deleted','ok')},
 async renameplayer(el){return A.editplayer(el)},
 async editplayer(el){
  const p=S.db.players.find(x=>x.id===el.dataset.id);if(!p)return;if(!canEditPlayer(p.id))return deny('edit this player');
  const ROLES=[['','— inferred from stats —'],['Batter','Batter'],['Bowler','Bowler'],['All-rounder','All-rounder'],['Wicket-keeper','Wicket-keeper']];
  const HANDS=[['','— not set —'],['Right-hand bat','Right-hand bat'],['Left-hand bat','Left-hand bat']];
  const BOWL=[['','— not set —'],['Right-arm fast','Right-arm fast'],['Right-arm medium','Right-arm medium'],['Right-arm off-spin','Right-arm off-spin'],['Right-arm leg-spin','Right-arm leg-spin'],['Left-arm fast','Left-arm fast'],['Left-arm medium','Left-arm medium'],['Left-arm orthodox','Left-arm orthodox'],['Left-arm wrist-spin','Left-arm wrist-spin'],['N/A','N/A']];
  const DESIG=[['','— none —'],['Captain','Captain'],['Vice-Captain','Vice-Captain'],['Wicket-keeper','Wicket-keeper']];
  const v=await formSheet('Edit player profile',[
   {name:'name',   label:'Scoring name',         value:p.name,       required:true,  maxlength:80, placeholder:'As shown on scorecard', autocomplete:'off'},
   {name:'email',   label:'E-mail / login (optional)',value:p.email||'',maxlength:120,type:'email',placeholder:'player@example.com',autocomplete:'off'},
   {name:'legalName',label:'Full legal name',     value:p.legalName||'', maxlength:120,placeholder:'e.g. Rahul Kumar Sharma', autocomplete:'name'},
   {name:'nickName', label:'Nick name (optional)',value:p.nickName||'',  maxlength:40, placeholder:'Only if different from scoring name', autocomplete:'nickname'},
   {name:'photo',  label:'Player picture',       type:'file', current:p.photo||'', previewName:p.name},
   {name:'role',    label:'Player role',          type:'select', value:p.role||'',    options:ROLES},
   {name:'hand',    label:'Batting hand',         type:'select', value:p.hand||'',    options:HANDS},
   {name:'bowling', label:'Bowling style',        type:'select', value:p.bowling||'', options:BOWL},
   {name:'designation',label:'Team designation',  type:'select', value:p.designation||'', options:DESIG},
  ],{submit:'Save profile',note:'Scoring name is what appears on the scorecard. Nick name is optional; if it matches the scoring name it won\u2019t be shown. Nicknames are published when a match goes live \u2014 use a broadcast-safe alias. Pictures are compressed on this device.'});
  if(!v)return;
  const before=p.email||'',requested=String(v.email||'').trim().toLowerCase(),lt=linkTeamOf(p.id);
  const remoteLink=cloudReady()&&loggedIn()&&!!lt&&requested!==before;
  const was=p.name;try{updatePlayer(S.db,p.id,{...v,email:remoteLink?before:requested})}catch(err){return notice(err.message,'bad')}
  if(p.name!==was)markRenamed(m=>JSON.stringify(m.innings).includes(JSON.stringify(p.id)));
  save();await Promise.all(teamsOf(S.db,p.id).map(t=>syncTeamRecord(t)));notice('Profile updated','ok');
  // Migration 009 performs relinking in one database transaction; keep the old e-mail locally until it succeeds.
  if(remoteLink){
   try{
    let res='linked';
    if(requested){const t=lt.id?lt:teamsOf(S.db,p.id)[0];res=await linkPlayer(requested,p.name,t?(t.cloudId||t.id):'',t?.name||'')}
    else if(before)await unlinkPlayer(before);
    updatePlayer(S.db,p.id,{email:requested});save();
    notice(requested?(String(res).includes('pending')?`Saved. ${requested} gets the Player role after confirming this e-mail.`:`${requested} is linked — they can sign in and see their profile`):'Player login unlinked','ok');
    if(normName(requested)===normName(myEmail())||normName(before)===normName(myEmail())){await loadIdentity();await refreshPlayerPortal()}
   }catch(err){notice('Profile saved, but the login link was not changed: '+need009(err).message,'bad')}
  }else if(requested!==before&&requested)notice('E-mail saved on this device only. A league admin or the Team Admin of this player\'s team must link the login.');
 },
 /* one record that is really two different people → split it */
 async splitplayer(el){
  const p=S.db.players.find(x=>x.id===el.dataset.id);if(!p)return;if(!canEditPlayer(p.id))return deny('split this player');if(!canSplitPlayer(p.id))return deny('split a player who also plays for another team — ask an admin');const ts=teamsOf(S.db,p.id);if(ts.length<2)return;
  const v=await formSheet('Split into separate players',[{name:'keep',label:`Which team is the ORIGINAL ${p.name} (keeps this record and its career stats)?`,type:'select',value:ts[0].id,options:ts.map(t=>[t.id,t.name])}],
   {submit:'Split players',note:'Every other team gets its own new player with the same name. Their past innings in those teams move to the new player. This cannot be merged back automatically — export a backup first if unsure.'});
  if(!v)return;
  try{const made=splitPlayer(S.db,p.id,v.keep);save();notice(`Split done — ${made.length} new player${made.length>1?'s':''} created`,'ok')}catch(err){notice(err.message,'bad')}
 },
 async addtoteam(el){const p=S.db.players.find(x=>x.id===el.dataset.id);if(!p||!canEditPlayer(p.id))return deny('edit this player');const v=await formSheet('Add to team',[{name:'t',label:'Team',type:'select',options:S.db.teams.filter(t=>!t.roster.includes(p.id)&&canEditTeam(t)).map(t=>[t.id,t.name])}]);if(!v?.t)return notice('No team selected');const t=teamById(v.t);if(!canEditTeam(t))return deny('add players to that team');addToRoster(t.id,p.id);S.ui.teamTab='squad';save();await syncTeamRecord(t);notice('Added to team','ok')},
 /* tournaments */
 async newtour(){if(S.db.teams.length<2)return notice('Create at least two teams first','bad');
  const v=await formSheet('New tournament',[
   {name:'n',label:'Tournament name',required:true,maxlength:60,placeholder:'e.g. PHCCL Premier Cup'},
   {name:'fmt',label:'Format',type:'select',value:'single',options:[['single','Single round robin'],['double','Double round robin'],['league17',CUSTOM_FORMATS.league17.label]]},
   {name:'ids',label:'Teams (pick 2 or more — 17 for the 17-team format, in group order)',type:'checks',options:S.db.teams.map(t=>[t.id,t.name]),value:[]},
   {name:'overs',label:'Default overs per innings',type:'number',value:10,min:1,max:50,required:true},
   {name:'players',label:'Default players per side',type:'number',value:11,min:2,max:15,required:true},
   {name:'maxb',label:'Max overs per bowler (optional)',type:'number',min:1,max:50,placeholder:'No limit'},
  {name:'groups',label:'Groups (1 = one table for everyone)',type:'number',value:1,min:1,max:8,required:true},
   {name:'ko',label:'Knockouts after the league',type:'select',value:'none',options:[['none','None'],['final','Final only (top 2)'],['sf','Semi-finals + final (top 4)'],['sf3','Semi-finals + third place + final'],['qf','Quarter-finals onward (top 8)'],['qf3','QF, SF, third place + final (top 8)']]},
   {name:'tb',label:'Table tie-breakers',type:'select',value:'default',options:Object.entries(TIEBREAK_PRESETS).map(([k,x])=>[k,x.label])},
   {name:'pw',label:'Points for a win',type:'number',value:2,min:1,max:10,required:true},
  {name:'pt',label:'Points each for a tie',type:'number',value:1,min:0,max:10,required:true},
  {name:'pn',label:'Points each for no result',type:'number',value:1,min:0,max:10,required:true},
  ],{submit:'Create & generate fixtures',note:'Overs and player rules are defaults shown when starting each fixture — override per fixture anytime.'});
  if(!v)return;if(!v.n||v.ids.length<2)return notice('Enter a name and choose 2+ teams','bad');
  const t={id:uid(),name:v.n,teamIds:v.ids,format:v.fmt==='double'?'double-round-robin':'round-robin',
   defaultRules:{overs:+v.overs||10,players:+v.players||11,...(v.maxb?{maxOversPerBowler:+v.maxb}:{})},
  points:{win:Math.max(1,+v.pw||2),tie:Math.max(0,Number.isFinite(+v.pt)?+v.pt:1),noResult:Math.max(0,Number.isFinite(+v.pn)?+v.pn:1)}};
  try{
    if(v.fmt==='league17'){   // ready-made format: groups, quarter-finals, semi-finals, 3rd place and final are all built for you
     t.tieBreakers=[...TIEBREAK_PRESETS[v.tb||'default'].order];t.custom='league17';
     const c=buildCustomFormat('league17',t,v.ids);t.knockout=c.knockout;
     S.db.tournaments.push(t);S.db.fixtures.push(...c.fixtures);save();notice('Tournament created','ok');return}
    const groups=Math.max(1,Math.round(+v.groups||1)),ko={none:0,final:2,sf:4,sf3:4,qf:8,qf3:8}[v.ko]||0,dbl=v.fmt==='double';
    t.tieBreakers=[...TIEBREAK_PRESETS[v.tb||'default'].order];
    if(groups>1)t.groups=makeGroups(v.ids,{count:groups});
    const fixtures=groups>1?groupFixtures(t,{double:dbl}):roundRobin(v.ids,{double:dbl}).map(x=>newFixture(t,x));
    if(ko){if(v.ids.length<ko)throw Error(`A ${ko}-team knockout needs at least ${ko} teams`);t.knockout={size:ko,perGroup:Math.ceil(ko/groups),thirdPlace:/3$/.test(v.ko)};fixtures.push(...buildKnockout(t,{size:ko,thirdPlace:/3$/.test(v.ko)}))}
    S.db.tournaments.push(t);S.db.fixtures.push(...fixtures);save();notice('Tournament created','ok')
   }catch(err){notice(err.message,'bad')}},
 async startso(el){
  const m=S.db.matches.find(x=>x.id===el.dataset.id);if(!m)return;
  if(cloudReady()&&loggedIn()){const blk=scoringBlock(m,myEmail(),myRoles());if(blk)return notice(blk,'bad')}
  if(!needsSO(m))return notice('This match does not need a Super Over','bad');
  try{const so=startSO(m);m.soPending=true;S.selected=so.id;save();location.hash='#/score';render();notice(`Super Over${so.round>1?' #'+so.round:''} · ${name(so.teamA)} bat first`,'ok');setTimeout(()=>A.setup(),350)}catch(err){notice(friendlyErr(err.message),'bad')}
 },
 openmain(el){S.selected=el.dataset.id;save();render()},
 openso(el){const m=S.db.matches.find(x=>x.id===el.dataset.id);if(!m?.so)return;S.selected=m.so.id;save();location.hash='#/score';render()},
 keeptie(el){const m=S.db.matches.find(x=>x.id===el.dataset.id);if(m)askSO(m)},
 async printxi(el){const f=S.db.fixtures.find(x=>x.id===el.dataset.id);if(!f)return;const {teamSheetHtml,openPrint}=await EX();if(!openPrint(`${name(f.home)} vs ${name(f.away)}`,teamSheetHtml(S.db,f,name)))notice('Allow pop-ups to print or save as PDF','bad')},
 async declarexi(el){
  const f=S.db.fixtures.find(x=>x.id===el.dataset.id),t=teamById(el.dataset.team);if(!f||!t)return;
  if(!canDeclareXi(t,f))return deny(xiLocked(f)?'change the Playing XI after the match has started':'declare this team\u2019s Playing XI');
  const cur=xiOf(f,t.id),players=t.roster.map(id=>({id,name:name(id)})).filter(p=>p.name!=='—');
  const r=await xiSheet({team:t.name,players,initial:cur,size:sizeFor(S.db,f),locked:xiLocked(f)});if(!r)return;
  try{if(r==='clear'){clearXi(f,t.id);save();return notice('Playing XI removed','ok')}
   setXi(S.db,f,t.id,r,who());save();notice(`${t.name} Playing XI saved`,'ok')}catch(err){notice(friendlyErr(err.message),'bad')}
 },
 async startfix(el){const f=S.db.fixtures.find(x=>x.id===el.dataset.id);if(!f)return;
  if(!f.home||!f.away)return notice('The teams are not known yet — this match waits for earlier results','bad');
  const noXi=[f.home,f.away].filter(id=>!xiOf(f,id)).map(id=>name(id));
  if(noXi.length===1&&!(await confirmSheet('Playing XI not declared',`${noXi.join(' and ')} ${noXi.length>1?'have':'has'} not declared a Playing XI yet. If you start now, any player of the team can be picked while scoring.`,{ok:'Start anyway'})))return;
  const t=S.db.tournaments.find(x=>x.id===f.tournamentId);
  const dr=t?.defaultRules||{};
  const small=Math.min(rosterOf(f.home).length,rosterOf(f.away).length);
  const xiN=[xiOf(f,f.home),xiOf(f,f.away)].filter(Boolean)[0]?.ids.length;
  const defPlayers=xiN||dr.players||(small>=2?small:11);
  const v=await formSheet(`${name(f.home)} vs ${name(f.away)}`,[
   {name:'overs',label:'Overs per innings',type:'number',value:dr.overs||10,min:1,max:50,required:true},
   {name:'players',label:'Players per side',type:'number',value:defPlayers,min:2,max:15,required:true},
   {name:'toss',label:'Toss won by',type:'select',options:[['','Skip toss (Home bats first)'],['home',name(f.home)],['away',name(f.away)]]},
   {name:'elected',label:'Elected to',type:'select',options:[['bat','Bat first'],['bowl','Bowl first']]},
   {name:'maxb',label:'Max overs per bowler (optional)',type:'number',value:dr.maxOversPerBowler||'',min:1,max:50,placeholder:'No limit'},
   {name:'venue',label:'Venue',value:f.venue||'',maxlength:80,placeholder:'e.g. Sector 21 Ground'},
  ],{submit:'Start match',note:'These settings apply to this match only. Change tournament defaults via Edit tournament.'});
  if(!v)return;
  try{
   const rules={maxWickets:+v.players-1};
   if(v.maxb)rules.maxOversPerBowler=+v.maxb;
   let homeId=f.home,awayId=f.away;
   if(v.toss){const winner=v.toss==='home'?f.home:f.away,loser=winner===f.home?f.away:f.home;
    if(v.elected==='bowl'){homeId=loser;awayId=winner}else{homeId=winner;awayId=loser}}
   const m=match(S.db,homeId,awayId,+v.overs,rules);
   m.tournamentId=f.tournamentId;if(f.stage){m.stage=f.stage;m.groupId=f.groupId||''}
   m.venue=(v.venue||f.venue||'').trim().slice(0,80);
   if(v.toss)m.toss={winner:v.toss==='home'?f.home:f.away,elected:v.elected};
   copyXiToMatch(m,f);f.matchId=m.id;f.status='live';S.selected=m.id;save();await registerForMatch(m);location.hash='#/score';render();setTimeout(()=>A.setup(),250)
  }catch(err){notice(err.message,'bad')}},
 async editfix(el){const f=S.db.fixtures.find(x=>x.id===el.dataset.id);if(!f)return;
  /* A knockout place nobody has reached yet stays open: picking the first team in the list by itself would put a wrong team in the draw. */
  const ids=S.db.tournaments.find(x=>x.id===f.tournamentId)?.teamIds||[],teamsFor=s=>[...(f[s]?[]:[['',sideLabel(f,s,S.db.fixtures)]]),...ids.map(id=>[id,name(id)])];
  const v=await formSheet('Edit fixture',[
   {name:'home',label:'Team A',type:'select',options:teamsFor('home'),value:f.home,required:!!f.home},
   {name:'away',label:'Team B',type:'select',options:teamsFor('away'),value:f.away,required:!!f.away},
   {name:'d',label:'Date / time',value:f.startsAt,placeholder:'e.g. 2026-11-10 10:00'},
   {name:'venue',label:'Venue',value:f.venue,maxlength:80,placeholder:'e.g. Sector 21 Ground'},
   {name:'s',label:'Status',type:'select',value:f.status,options:[['scheduled','Scheduled'],['postponed','Postponed'],['cancelled','Cancelled']]},
   {name:'r',label:'Reason for change (required)',required:true},
  ]);
  if(!v)return;if(!v.r)return notice('Reason is required','bad');
  if(v.home&&v.home===v.away)return notice('Home and away must be different teams','bad');
  f.history.push({at:new Date().toISOString(),reason:v.r,old:{home:f.home,away:f.away,startsAt:f.startsAt,venue:f.venue,status:f.status}});
  S.db.audit.push({id:uid(),fixtureId:f.id,action:'edit',reason:v.r,at:new Date().toISOString()});
  f.home=v.home;f.away=v.away;f.startsAt=v.d;f.venue=v.venue||'';f.status=v.s;save();
   const tt=S.db.tournaments.find(x=>x.id===f.tournamentId),cl=tt&&tourClashes(S.db,tt).find(c=>c.fixtureIds.includes(f.id));if(cl)notice('Clash: '+clashText(cl),'bad')},
 async edittour(el){
  const t=S.db.tournaments.find(x=>x.id===el.dataset.id);if(!t)return;
  const dr=t.defaultRules||{};
  const v=await formSheet('Edit tournament',[
   {name:'n',label:'Tournament name',value:t.name,required:true,maxlength:60},
   {name:'ids',label:'Teams',type:'checks',options:S.db.teams.map(x=>[x.id,x.name]),value:t.teamIds},
   {name:'overs',label:'Default overs per innings',type:'number',value:dr.overs||10,min:1,max:50,required:true},
   {name:'players',label:'Default players per side',type:'number',value:dr.players||11,min:2,max:15,required:true},
   {name:'maxb',label:'Max overs per bowler (optional)',type:'number',value:dr.maxOversPerBowler||'',min:1,max:50,placeholder:'No limit'},
    {name:'tb',label:'Table tie-breakers',type:'select',value:presetOf(t),options:Object.entries(TIEBREAK_PRESETS).map(([k,x])=>[k,x.label])},
  ],{submit:'Save tournament'});
  if(!v||!v.n)return;
  if(v.ids.length<2)return notice('Choose at least 2 teams','bad');
  if(t.name!==v.n.trim())markRenamed(m=>m.tournamentId===t.id);
  t.name=v.n.trim();t.teamIds=v.ids;
  t.defaultRules={overs:+v.overs||10,players:+v.players||11,...(v.maxb?{maxOversPerBowler:+v.maxb}:{})};
  if(v.tb&&TIEBREAK_PRESETS[v.tb])t.tieBreakers=[...TIEBREAK_PRESETS[v.tb].order];
   save();notice('Tournament updated','ok')},
 /* Auto-fixtures: grounds × days × time slots, never double-booking a ground or a team. */
 async autosched(el){
  const t=S.db.tournaments.find(x=>x.id===el.dataset.id);if(!t)return;
  const fx_=S.db.fixtures.filter(f=>f.tournamentId===t.id),open=fx_.filter(f=>f.status==='scheduled'&&!f.matchId&&parseWhen(f.startsAt)===null);
  if(!open.length)return notice('Every open fixture already has a time','bad');
  const v=await formSheet('Auto-schedule',[
   {name:'grounds',label:'Grounds (one per line)',type:'textarea',rows:3,value:[...new Set(S.db.fixtures.map(f=>f.venue).filter(Boolean))].join('\n'),placeholder:'Sector 21 Ground',required:true},
   {name:'start',label:'First match day (YYYY-MM-DD)',placeholder:'2026-11-14',required:true},
   {name:'days',label:'Number of days',type:'number',value:7,min:1,max:90,required:true},
   {name:'slots',label:'Start times (comma separated)',value:'09:00, 14:00',required:true},
   {name:'dur',label:'Minutes a match occupies the ground',type:'number',value:matchMinutes(t.defaultRules?.overs||10),min:20,max:600,required:true},
   {name:'rest',label:'Minimum rest between a team\u2019s matches (minutes)',type:'number',value:60,min:0,max:1440,required:true},
   {name:'perday',label:'Most matches one team plays in a day',type:'number',value:1,min:1,max:3,required:true},
  ],{submit:'Schedule',note:`${open.length} fixture${open.length===1?'':'s'} without a time will be placed. Fixtures that already have a time are left alone.`});
  if(!v)return;
  try{
   const first=parseWhen(`${String(v.start).trim()} 00:00`);if(first===null)throw Error('Enter the first day as YYYY-MM-DD');
   const dates=Array.from({length:Math.max(1,+v.days||1)},(_,i)=>fmtWhen(first+i*1440).slice(0,10));
   const r=scheduleFixtures(fx_,{grounds:String(v.grounds).split(/\r?\n|,/),dates,slots:String(v.slots).split(/[,\s]+/).filter(Boolean),durationMin:+v.dur,restMin:+v.rest,maxPerDay:+v.perday,existing:S.db.fixtures.filter(f=>f.tournamentId!==t.id)});
   applySchedule(fx_,r.assigned);save();
   notice(r.unscheduled.length?`${r.assigned.length} scheduled, ${r.unscheduled.length} could not fit — add days, time slots or grounds`:`${r.assigned.length} fixtures scheduled with no clashes`,r.unscheduled.length?'bad':'ok');
  }catch(err){notice(err.message,'bad')}
 },
 clashes(el){
  const t=S.db.tournaments.find(x=>x.id===el.dataset.id);if(!t)return;
  const list=tourClashes(S.db,t);
  openSheet('Schedule clashes',list.length?`<div class="stack">${list.map(c=>`<div class="card in pad"><b>${c.type==='ground'?'Ground booked twice':'Team too close together'}</b><p class="muted">${esc(clashText(c))}</p></div>`).join('')}</div>`:'<p class="muted pad">No clashes. Every ground and every team is free at its time.</p>');
 },
 /* Knockouts: bracket fixtures with placeholder sides that fill in from the league table and from each result. */
 async makeko(el){
  const t=S.db.tournaments.find(x=>x.id===el.dataset.id);if(!t)return;
  if(S.db.fixtures.some(f=>f.tournamentId===t.id&&f.stage&&f.stage!=='group'))return notice('This tournament already has knockout fixtures','bad');
  const v=await formSheet('Add knockouts',[{name:'ko',label:'Format',type:'select',value:t.groups?.length===4?'qf3':'sf',options:[['final','Final only (top 2)'],['sf','Semi-finals + final (top 4)'],['sf3','Semi-finals + third place + final'],['qf','Quarter-finals onward (top 8)'],['qf3','QF, SF, third place + final (top 8)']]}],{submit:'Add knockouts',note:'The teams fill in by themselves once the league finishes, and again after each round.'});
  if(!v)return;
  const size={final:2,sf:4,sf3:4,qf:8,qf3:8}[v.ko],groups=t.groups?.length||1;
  if(t.teamIds.length<size)return notice(`Not enough teams for a ${size}-team knockout`,'bad');
  t.knockout={size,perGroup:Math.ceil(size/groups),thirdPlace:/3$/.test(v.ko)};
  S.db.fixtures.push(...buildKnockout(t,{size,thirdPlace:/3$/.test(v.ko)}));resolveBracket(S.db,t);save();notice('Knockout fixtures added','ok');
 },
 updatebracket(el){
  const t=S.db.tournaments.find(x=>x.id===el.dataset.id);if(!t)return;
  const n=resolveBracket(S.db,t).length;save();notice(n?`${n} team${n===1?'':'s'} placed in the bracket`:'Nothing new to place yet — the league or an earlier round is still open');
 },
 async walkover(el){
  const f=S.db.fixtures.find(x=>x.id===el.dataset.id);if(!f?.home||!f.away)return;
  const v=await formSheet('Walkover',[{name:'w',label:'Which team was there (gets the win)?',type:'select',options:[['','Choose the team'],[f.home,name(f.home)],[f.away,name(f.away)]],required:true},{name:'r',label:'Reason (kept in audit log)',required:true,maxlength:150,value:'Other team did not turn up'}],{submit:'Give walkover',note:'The team gets the points for a win. Net run rate does not change. You can remove the walkover later from the same menu.'});
  if(!v)return;if(!v.w)return notice('Choose the team that gets the win','bad');
  try{setWalkover(S.db,f.id,v.w,v.r);const t=S.db.tournaments.find(x=>x.id===f.tournamentId);if(t)resolveBracket(S.db,t);save();notice(`Walkover · ${name(v.w)} won`,'ok')}catch(err){notice(err.message,'bad')}
 },
 async walkoverundo(el){
  if(!await confirmSheet('Remove this walkover?','The points are taken back and the match is scheduled again.',{ok:'Remove'}))return;
  try{undoWalkover(S.db,el.dataset.id);save();notice('Walkover removed','ok')}catch(err){notice(err.message,'bad')}
 },
 async kowinner(el){
  const f=S.db.fixtures.find(x=>x.id===el.dataset.id);if(!f||!f.home||!f.away)return;const km=matchById(f.matchId),washed=!!km&&isNR(km);
  const v=await formSheet(`Who won ${fxName(f)}?`,[{name:'w',label:'Winner',type:'select',options:[[f.home,name(f.home)],[f.away,name(f.away)]],required:true},{name:'r',label:'How was it decided?',value:washed?'Higher place in the league table':'Super over',required:true,maxlength:150}],{submit:'Confirm winner',note:washed?'The match had no result. Choose who goes through; your answer is kept in the audit log.':'The match was level. Your answer is kept in the audit log.'});
  if(!v)return;
  try{setKnockoutWinner(S.db,f.id,v.w,v.r);const t=S.db.tournaments.find(x=>x.id===f.tournamentId);if(t)resolveBracket(S.db,t);save();notice('Winner recorded','ok')}catch(err){notice(err.message,'bad')}
 },
 async deltour(el){
  const t=S.db.tournaments.find(x=>x.id===el.dataset.id);if(!t)return;
  const hasPlayed=S.db.fixtures.some(f=>f.tournamentId===t.id&&f.status==='played');
  const msg=hasPlayed?`"${t.name}" has played fixtures. Deleting removes the tournament and its fixtures but keeps the match scorecards.`:`Delete "${t.name}" and all its fixtures?`;
  if(!await confirmSheet('Delete tournament?',msg,{ok:'Delete',danger:true}))return;
  S.db.tournaments=S.db.tournaments.filter(x=>x.id!==t.id);
  S.db.fixtures=S.db.fixtures.filter(f=>f.tournamentId!==t.id);
  save();notice('Tournament deleted')},
 async addfix(el){
  const t=S.db.tournaments.find(x=>x.id===el.dataset.id);if(!t)return;
  const teamOpts=t.teamIds.map(id=>[id,name(id)]);
  if(teamOpts.length<2)return notice('Tournament needs at least 2 teams','bad');
  const v=await formSheet('Add fixture',[
   {name:'home',label:'Team A',type:'select',options:teamOpts,required:true},
   {name:'away',label:'Team B',type:'select',options:teamOpts,required:true},
   {name:'d',label:'Date / time (optional)',placeholder:'e.g. 2026-11-20 10:00'},
   {name:'venue',label:'Venue (optional)',maxlength:80,placeholder:'e.g. Sector 21 Ground'},
  ],{submit:'Add fixture'});
  if(!v)return;if(v.home===v.away)return notice('Home and away must be different teams','bad');
  const nf=newFixture(t,{home:v.home,away:v.away,startsAt:v.d||'',venue:v.venue||''});S.db.fixtures.push(nf);
  save();const cl=tourClashes(S.db,t).find(c=>c.fixtureIds.includes(nf.id));notice(cl?'Added — but there is a clash: '+clashText(cl):'Fixture added',cl?'bad':'ok')},
 async swapfix(el){
  const f=S.db.fixtures.find(x=>x.id===el.dataset.id);if(!f||f.matchId)return notice('Cannot swap — match already started','bad');
  [f.home,f.away]=[f.away,f.home];
  f.history.push({at:new Date().toISOString(),reason:'Swapped home/away',old:{home:f.away,away:f.home}});
  save();notice('Home and away swapped','ok')},
 async delfix(el){
  const f=S.db.fixtures.find(x=>x.id===el.dataset.id);if(!f)return;
  if(f.matchId)return notice('Delete the match first before removing the fixture','bad');
  if(!await confirmSheet('Delete fixture?',`${name(f.home)} vs ${name(f.away)} will be removed.`,{ok:'Delete',danger:true}))return;
  S.db.fixtures=S.db.fixtures.filter(x=>x.id!==f.id);
  save();notice('Fixture deleted')},
 /* data */
 async demo(){if(!canWipeData())return deny('replace league data');if(S.db.matches.length||S.db.teams.length){if(!(await confirmSheet('Replace current data?','Loading the demo league replaces everything stored on this device. Export a backup first if you need it.',{ok:'Load demo',danger:true})))return}
  S.db=await demoDb();S.selected=S.db.matches.at(-1).id;save();location.hash='#/home';notice('Demo league loaded — explore every screen','ok')},
 async wipe(){if(!canWipeData())return deny('erase league data');if(await confirmSheet('Erase all data?','Teams, players, matches and tournaments will be permanently removed from this device.',{ok:'Erase everything',danger:true})){S.db={...blank(),epoch:Date.now()};S.selected='';save();location.hash='#/home';notice('All data erased')}},
 async deleteunassigned(){
  if(!canWipeData())return deny('delete players');
  const unassigned=S.db.players.filter(p=>teamsOf(S.db,p.id).length===0);
  if(!unassigned.length)return notice('No unassigned players — every player is in a team','ok');
  // Warn if any unassigned player has match history (their events remain in match data)
  const hasHistory=unassigned.some(p=>S.db.matches.some(m=>m.innings.some(i=>i.events.some(e=>e.strikerId===p.id||e.nonStrikerId===p.id||e.bowlerId===p.id||(e.wicket?.playerId===p.id)||(e.wicket?.fielderId===p.id)))));
  const msg=hasHistory
   ?`${unassigned.length} player${unassigned.length>1?'s':''} with no team will be removed. Some have match history — their past ball events stay in the scorecard but names will show as "—".`
   :`${unassigned.length} player${unassigned.length>1?'s':''} with no team will be permanently removed from the directory.`;
  if(!(await confirmSheet(`Delete ${unassigned.length} unassigned player${unassigned.length>1?'s':''}?`,msg,{ok:'Delete',danger:true})))return;
  const ids=new Set(unassigned.map(p=>p.id));
  unassigned.forEach(p=>{try{deletePlayer(S.db,p.id)}catch{}});
  save();notice(`${ids.size} player${ids.size>1?'s':''} deleted`,'ok');render()
 },
 async deleteplayer(el){
  if(!canWipeData())return deny('delete players');
  const p=S.db.players.find(x=>x.id===el.dataset.id);if(!p)return;
  if(teamsOf(S.db,p.id).length>0)return notice(`${p.name} is still in a team — remove them from the squad first`,'bad');
  const hasHistory=S.db.matches.some(m=>m.innings.some(i=>i.events.some(e=>e.strikerId===p.id||e.nonStrikerId===p.id||e.bowlerId===p.id||(e.wicket?.playerId===p.id)||(e.wicket?.fielderId===p.id))));
  const msg=hasHistory
   ?`${p.name} has match history — their past ball events stay in existing scorecards but the name will show as "—".`
   :`${p.name} will be permanently removed from the directory.`;
  if(!(await confirmSheet(`Delete ${p.name}?`,msg,{ok:'Delete player',danger:true})))return;
  try{deletePlayer(S.db,p.id);save();location.hash='#/teams';notice(`${p.name} deleted`,'ok')}catch(err){notice(err.message,'bad')}
 },
 retrypub(){dispatchEvent(new CustomEvent('phccl:refresh'))},
 async cloudhist(){try{S.cloudHist=await listLeagueHistory()||[];render()}catch(err){notice(friendlyErr(err.message),'bad')}},
 async cloudrestore(el){if(!canWipeData())return deny('roll back the cloud copy (it replaces all league data)');if(!(await confirmSheet('Roll back to this cloud version?','The league on this device and in the cloud becomes the copy from '+el.dataset.label+'. The current copy is kept as another cloud version.',{ok:'Roll back',danger:true})))return;
  try{await restoreLeagueHistory(+el.dataset.id);S.cloudHist=null;await hydrateLeague({announce:true,replace:true});notice('Rolled back to the cloud copy from '+el.dataset.label,'ok')}catch(err){notice(friendlyErr(err.message),'bad')}},
 async snaprestore(el){if(!canWipeData())return deny('restore a backup (it replaces all league data)');if(!(await confirmSheet('Restore this backup?','This replaces all data on this device with the automatic backup from '+el.dataset.label+'.',{ok:'Restore',danger:true})))return;const r=await getSnap(el.dataset.id);try{if(!r?.data)throw Error('Backup not found');applyBackup({format:'phccl-backup',data:r.data})}catch(err){notice(friendlyErr(err.message),'bad')}},
 async snapdl(el){const r=await getSnap(el.dataset.id);if(!r?.data)return notice('Backup not found','bad');const blob=new Blob([JSON.stringify({format:'phccl-backup',schemaVersion:2,generatedAt:new Date(r.at).toISOString(),data:r.data},null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`backup-${r.id}.json`;a.click();markExported();setTimeout(()=>URL.revokeObjectURL(a.href),1000)},
 export(){const blob=new Blob([JSON.stringify({format:'phccl-backup',schemaVersion:2,generatedAt:new Date().toISOString(),data:S.db},null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`local-backup-${localDay()}.json`;a.click();markExported();setTimeout(()=>URL.revokeObjectURL(a.href),1000)},
 theme(el){localStorage.setItem('phccl-theme',el.dataset.v);applyTheme();render()},
 accent(el){setAccent(el.dataset.v);render()},
 ledview:el=>{const m=S.db.matches.find(x=>x.id===el.dataset.id);if(!m)return;m.ledView=el.dataset.v||undefined;m.updatedAt=new Date().toISOString();save();const d=$('.mh-more');if(d)d.open=true}   /* the list stays open, so the new choice shows */,
 langtoggle(){setLang(getLang()==='hi'?'en':'hi');location.reload()},
 themetoggle(el){const cur=document.documentElement.dataset.theme,go=()=>{localStorage.setItem('phccl-theme',cur==='dark'?'light':'dark');applyTheme();if(['settings','me'].includes(route().page))render()};
  if(!document.startViewTransition||reduced()||!el?.getBoundingClientRect)return go();
  const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,rad=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y)),root=document.documentElement;
  root.dataset.vt='theme';const t=document.startViewTransition(go);
  t.ready.then(()=>root.animate({clipPath:[`circle(0px at ${x}px ${y}px)`,`circle(${rad}px at ${x}px ${y}px)`]},{duration:650,easing:'cubic-bezier(.65,0,.2,1)',pseudoElement:'::view-transition-new(root)'})).catch(()=>{});
  t.finished.catch(()=>{}).finally(()=>delete root.dataset.vt)},
 /* PIN pad (device lock) */
 pinkey(el){pinPush(el.dataset.v)},pinback(){G.pin=G.pin.slice(0,-1);pinDots()},pinclear(){G.pin='';pinDots()},pingo(){pinTry()},
 async changepin(){
  const v=await formSheet('Change PIN',[{name:'cur',label:'Current PIN',type:'password',inputmode:'numeric',maxlength:8,required:true},{name:'n1',label:'New PIN (4–8 digits)',type:'password',inputmode:'numeric',maxlength:8,required:true},{name:'n2',label:'Repeat new PIN',type:'password',inputmode:'numeric',maxlength:8,required:true}],{submit:'Update PIN',note:'This PIN only locks the scorer studio on this device.'});
  if(!v)return;try{await changePin(v.cur,v.n1,v.n2);notice('PIN updated','ok');if(['settings','me'].includes(route().page))render()}catch(err){notice(err.message,'bad')}},
 search(){return searchSheet()},
 async livectl(){(await import('./live-control.js')).openLiveControl({notice})},
 async scoreapi(){(await import('./api-ui.js')).openApi({notice})},
 navmore(){const items=[['teams','users','Teams & players'],...(canAccessPage('tournaments')?[['tournaments','trophy','Tournaments']]:[])];
  const dark=document.documentElement.dataset.theme!=='light';
  const s=openSheet('More',`<div class="picklist">${items.map(([h,i,l])=>`<a class="pick" href="#/${h}" data-close>${icon(i)}<span><b>${l}</b></span>${icon('next','chev')}</a>`).join('')}${canSeeApi()?`<button type="button" class="pick" data-act="livectl" data-close>${icon('eye')}<span><b>Live score for viewers</b><small>Automatic, slow or paused</small></span>${icon('next','chev')}</button><button type="button" class="pick" data-act="scoreapi" data-close>${icon('link')}<span><b>Score API</b><small>Live scores for other websites and apps</small></span>${icon('next','chev')}</button>`:''}<button type="button" class="pick" data-act="toviewer" data-close>${icon('eye')}<span><b>Public viewer</b></span>${icon('next','chev')}</button><button type="button" class="pick" data-act="themetoggle" data-close>${icon(dark?'sun':'moon')}<span><b>${dark?'Light theme':'Dark theme'}</b></span></button></div>`,{cls:'sm'})},
 /* tabs & filters */
 mtab:el=>{S.ui.matchTab=el.dataset.v;swapTab(el)},settab:el=>{S.ui.setTab=el.dataset.v;render()},metab:el=>{S.ui.meTab=el.dataset.v;render()},ttab:el=>{S.ui.teamTab=el.dataset.v;swapTab(el)},tourtab:el=>{const [id,tb]=String(el.dataset.v).split('|');S.ui.tourTab={...(S.ui.tourTab||{}),[id]:tb};render()},tmtab:el=>{S.ui.teamsTab=el.dataset.v;render()},ptab:el=>{S.ui.playerTab=el.dataset.v;swapTab(el)},pfilt:el=>{S.ui.playerTeam=el.dataset.v;render()},psort:el=>{S.ui.playerSort=el.dataset.v;render()},prole:el=>{S.ui.playerRole=el.dataset.v;render()},pview:el=>{S.ui.playerView=el.dataset.v;try{localStorage.setItem('phccl-pview',el.dataset.v)}catch{}render()},pclear:()=>{S.ui.playerQ='';S.ui.playerTeam='all';S.ui.playerRole='all';render()},stab:el=>{S.ui.statsTab=el.dataset.v;swapTab(el)},
 mfilter:el=>{S.ui.matchFilter=el.dataset.v;render()},cinn:el=>{S.ui.cInn=+el.dataset.v;swapTab(el)},cfilter:el=>{S.ui.cFilter=el.dataset.v;swapTab(el)},
 /* admin: approve / revoke scorers (database enforces that only admins can do this) */
 async addscorer(){const v=await formSheet('Approve a scorer',[{name:'e',label:'Username or email',required:true,maxlength:120,placeholder:'e.g. rahul  or  rahul@gmail.com'},{name:'r',label:'Role',type:'select',value:'scorer',options:[['scorer','Scorer — can score and go live'],['admin','Admin — can also approve scorers']]}],{submit:'Approve',note:'The account must already exist.'});
  if(!v)return;try{await grantScorer(v.e,v.r);notice('Approved','ok');FX.burst()}catch(err){notice(err.message,'bad')}},
 async listscorers(){let rows;try{rows=await listScorers()}catch(err){return notice(err.message,'bad')}
  const s=openSheet('Approved scorers',`<div class="picklist">${(rows||[]).map(r=>`<div class="pick"><span><b>${esc(r.email)}</b><small>${esc(r.role)}</small></span><button type="button" class="btn sm danger" data-act="revokescorer" data-e="${esc(r.email)}" data-close>Remove</button></div>`).join('')||'<p class="muted">No scorers yet.</p>'}</div>`,{cls:'sm'})},
 async revokescorer(el){try{await revokeScorer(el.dataset.e);notice('Removed','ok')}catch(err){notice(err.message,'bad')}},
 async assignscorer(){
  if(!S.db.teams.length)return notice('Create teams first','bad');
  const v=await formSheet('Assign someone to a team',[
   {name:'email',label:'Account e-mail',required:true,maxlength:120,placeholder:'scorer@example.com'},
   {name:'team',label:'Team',type:'select',options:S.db.teams.map(t=>[t.id,t.name]),required:true},
   {name:'as',label:'As',type:'select',value:'scorer',options:[['scorer','Scorer — scores matches for this team (cannot edit it)'],['team_admin','Team Admin — manages this team and its squad']]},
  ],{submit:'Assign',note:'Rights are per team: someone can be Team Admin of one team and only a Scorer for another. The account must exist and have confirmed its e-mail.'});
  if(!v)return;
  const tt=S.db.teams.find(x=>x.id===v.team);
  try{
   if(v.as==='team_admin'){try{await assignTeamAdmin(v.email,tt?.cloudId||v.team)}catch(e){throw need008(e)}}
   else await assignScorerTeam(v.email,tt?.cloudId||v.team);
   notice(v.as==='team_admin'?'Team Admin assigned':'Scorer assigned to team','ok')}catch(err){notice(err.message,'bad')}
 },
 async linkplayer(){
  if(!S.db.teams.length)return notice('Create teams first','bad');
  const teamOpts=S.db.teams.map(t=>[t.id,t.name]);
  const v=await formSheet('Link player account',[
   {name:'email',label:'Player email',required:true,maxlength:120,placeholder:'player@example.com'},
   {name:'team',label:'Team',type:'select',options:teamOpts,required:true},
   {name:'player',label:'Player name (as on scorecard)',required:true,maxlength:80,placeholder:'Exact name from squad'},
  ],{submit:'Link account',note:'The player will be able to sign in at #/login/player and see their own stats.'});
  if(!v)return;
  const t=S.db.teams.find(x=>x.id===v.team);
  try{const res=await linkPlayer(v.email,v.player,t?.cloudId||v.team,t?.name||'');notice(String(res).includes('pending')?'Saved — they get the Player role on first sign-in with that e-mail':'Player account linked','ok')}catch(err){notice(err.message,'bad')}
 },
 /* A Team Admin / owner who also plays: link MY account to my squad slot (no league admin needed) */
 async linkme(){
  if(!cloudReady()||!loggedIn())return;
  const ids=isAdmin()?S.db.teams.map(t=>t.id):(S.myAdminTeamIds||S.myTeamIds||[]);
  const ch=selfLinkChoices(S.db,ids);
  if(!ch.length)return notice('No squad players found in the teams you manage — add yourself to the squad first','bad');
  const v=await formSheet('Link my account to a player',[{name:'pick',label:'Which player are you?',type:'select',required:true,options:ch.map((c,i)=>[String(i),`${c.player.name} — ${c.team.name}`])}],
   {submit:'This is me',note:'Your account keeps every role it has (Team Admin, Scorer …) and also becomes this player, so you see your own stats on My account.'});
  if(!v)return;const c=ch[+v.pick];if(!c)return;
  try{await linkPlayer(myEmail(),c.player.name,c.team.cloudId||c.team.id,c.team.name);
   if(!c.player.email){try{updatePlayer(S.db,c.player.id,{email:myEmail().toLowerCase()});save()}catch{}}
   await loadIdentity();await refreshPlayerPortal();notice(`You are linked as ${c.player.name}`,'ok');FX.burst();render()}
  catch(err){notice(need009(err).message,'bad')}
 },
 async unlinkme(){
  if(!cloudReady()||!loggedIn())return;
  if(!(await confirmSheet('Unlink my player?','Your account stops being linked to a squad player. Your other roles stay as they are.',{ok:'Unlink'})))return;
  try{await unlinkPlayer(myEmail());await loadIdentity();await refreshPlayerPortal();notice('Unlinked','ok');render()}catch(err){notice(err.message,'bad')}
 },
 /* from a player profile: a league admin, or the Team Admin of that player's team, links a login */
 async linkthisplayer(el){
  const p=S.db.players.find(x=>x.id===el.dataset.id);if(!p)return;
  const lt=linkTeamOf(p.id);if(!lt)return deny('link a login to this player');
  const t=lt.id?lt:teamsOf(S.db,p.id)[0];
  const v=await formSheet(`Link a login to ${p.name}`,[{name:'email',label:'Account e-mail',required:true,type:'email',maxlength:120,value:p.email||'',autocomplete:'off'}],
   {submit:'Link account',note:'If the account does not exist yet, the link is kept and applied when that e-mail is confirmed and signs in. The e-mail is never shown publicly.'});
  if(!v)return;const em=String(v.email||'').trim().toLowerCase();
  try{const res=await linkPlayer(em,p.name,t?(t.cloudId||t.id):'',t?.name||'');
   if(p.email!==em){try{updatePlayer(S.db,p.id,{email:em});save()}catch{}}
   notice(String(res).includes('pending')?`Saved — ${em} gets the Player role once it is confirmed and signs in`:`${em} is linked to ${p.name}`,'ok');
   if(em===normName(myEmail())){await loadIdentity();await refreshPlayerPortal()}render()}
  catch(err){notice(need009(err).message,'bad')}
 },
 async grantrole(){
  const v=await formSheet('Grant role',[
   {name:'email',label:'Account email',required:true,maxlength:120,placeholder:'user@example.com'},
   {name:'role',label:'Add role (an account can hold several)',type:'select',required:true,options:[
    ['scorer','Scorer — can score matches and go live'],
    ['team_admin','Team Admin — manages a team'],
    ['player','Player — read-only portal'],
    ['admin','Admin — manages a league'],
    ['super_admin','Super Admin — full system access'],
   ]},
  ],{submit:'Add role',note:'Adds to the account\'s existing roles — it never replaces them. The account must already exist.'});
  if(!v)return;
  try{await grantRole(v.email,v.role);notice(`Role "${v.role}" granted to ${v.email}`,'ok');FX.burst()}catch(err){notice(err.message,'bad')}
 },
 /* ═══ Super Admin portal: manage users ═══ */
 async listallusers(){
  if(!isSuperAdmin())return deny('manage users');
  let rows;try{rows=await listAllUsers()}catch(err){return notice(err.message,'bad')}
  UM.sheet?.close();
  const COL={super_admin:'#ff9f43',admin:'#d9b76a',team_admin:'#4d7cff',scorer:'#34e5a0',player:'#a77bff',none:'var(--dim)'};
  const chip=(ro,em)=>`<span class="status-badge" style="background:color-mix(in srgb,${COL[ro]||'#666'} 18%,transparent);color:${COL[ro]||'var(--dim)'};border-color:color-mix(in srgb,${COL[ro]||'#666'} 38%,transparent)">${esc(ro)}${ro==='none'?'':`<button type="button" data-act="rmrole" data-e="${esc(em)}" data-r="${esc(ro)}" aria-label="Remove role ${esc(ro)}" title="Remove ${esc(ro)}" style="all:unset;cursor:pointer;margin-left:7px;opacity:.85">×</button>`}</span>`;
  const me=myEmail();
  const row=r=>{const roles=(r.roles&&r.roles.length)?r.roles:[],self=r.email===me;
   return `<div class="pick um-row" data-q="${esc(r.email.toLowerCase())}" style="flex-direction:column;align-items:stretch;gap:8px"><span><b>${esc(r.email)}</b>${self?' <small>(you)</small>':''}<small style="display:block">${r.last_sign_in_at?'Last sign-in '+esc(fullStr(r.last_sign_in_at)):'Never signed in'}</small></span><span style="display:flex;gap:4px;flex-wrap:wrap">${(roles.length?roles:['none']).map(x=>chip(x,r.email)).join('')}</span><span style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn sm" data-act="addrole" data-e="${esc(r.email)}">${icon('plus')}Role</button><button type="button" class="btn sm" data-act="userpw" data-e="${esc(r.email)}">${icon('lock')}Set password</button>${self?'':`<button type="button" class="btn sm danger" data-act="userdel" data-e="${esc(r.email)}">${icon('trash')}Delete</button>`}</span></div>`};
  const s2=openSheet(`Manage users (${(rows||[]).length})`,`<div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:10px"><button type="button" class="btn primary" data-act="createuser">${icon('plus')}Create user</button></div><input class="search" data-um-q placeholder="Search users" aria-label="Search users" maxlength="60" style="margin-bottom:10px"><div class="picklist" id="umList">${(rows||[]).map(row).join('')||'<p class="muted">No users found.</p>'}</div>`,{cls:'wide'});
  UM.sheet=s2;s2.done.then(()=>{if(UM.sheet===s2)UM.sheet=null});
  s2.body.querySelector('[data-um-q]').oninput=e=>{const q=e.target.value.trim().toLowerCase();s2.body.querySelectorAll('.um-row').forEach(el=>{el.hidden=!!q&&!el.dataset.q.includes(q)})};
 },
 async createuser(){
  if(!isSuperAdmin())return deny('create users');
  const v=await formSheet('Create user',[
   {name:'e',label:'Username or e-mail',required:true,maxlength:120,placeholder:'e.g. rahul  or  rahul@gmail.com'},
   {name:'p',label:'Temporary password (8–72 characters)',type:'password',required:true,maxlength:72,autocomplete:'new-password'},
   {name:'r',label:'Roles',type:'checks',options:ROLE_OPTS,value:['player']}],
   {submit:'Create user',note:'The account is created confirmed, so they can sign in straight away. Give them the password privately.'});
  if(!v)return;
  try{await adminCreateUser(v.e,v.p,v.r.length?v.r:['player']);notice('User created','ok');FX.burst();if(UM.sheet)await A.listallusers()}catch(err){notice(need005(err).message,'bad')}},
 async addrole(el){
  if(!isSuperAdmin())return deny('change roles');
  const v=await formSheet('Add role',[{name:'r',label:el.dataset.e,type:'select',value:'player',options:ROLE_OPTS}],{submit:'Add role',note:'Adds to the roles this account already has.'});
  if(!v)return;try{await grantRole(el.dataset.e,v.r);notice('Role added','ok');await A.listallusers()}catch(err){notice(err.message,'bad')}},
 async rmrole(el){
  if(!isSuperAdmin())return deny('change roles');
  if(!(await confirmSheet('Remove role?',`Remove "${el.dataset.r}" from ${el.dataset.e}?`,{ok:'Remove',danger:true})))return;
  try{await revokeRole(el.dataset.e,el.dataset.r);notice('Role removed','ok');await A.listallusers()}catch(err){notice(need005(err).message,'bad')}},
 async userpw(el){
  if(!isSuperAdmin())return deny('set passwords');
  const v=await formSheet('Set password',[
   {name:'n1',label:`New password for ${el.dataset.e}`,type:'password',required:true,maxlength:72,autocomplete:'new-password'},
   {name:'n2',label:'Repeat new password',type:'password',required:true,maxlength:72,autocomplete:'new-password'}],
   {submit:'Set password',note:'8–72 characters. They are signed out on every device and must use the new password.'});
  if(!v)return;if(v.n1!==v.n2)return notice('The two passwords do not match','bad');
  try{await adminSetPassword(el.dataset.e,v.n1);notice('Password updated — user signed out everywhere','ok')}catch(err){notice(need005(err).message,'bad')}},
 async userdel(el){
  if(!isSuperAdmin())return deny('delete users');
  if(!(await confirmSheet('Delete user?',`${el.dataset.e} will be deleted for good, with their roles, links and any live scores they published. This cannot be undone.`,{ok:'Delete user',danger:true})))return;
  try{await adminDeleteUser(el.dataset.e);notice('User deleted','ok');await A.listallusers()}catch(err){notice(need005(err).message,'bad')}},
 async changemypw(){
  if(!(ALLOW_SELF_PASSWORD||isSuperAdmin()))return deny('change passwords');
  if(!cloudReady()||!loggedIn())return notice('Sign in first','bad');
  const ok=await openPasswordSheet({forced:mustChangePassword()});
  if(ok){notice('Password changed — you stay signed in on this device','ok');FX.burst();if(route().page==='me')render()}},
 /* viewer / gate / broadcast */
 gatetab(el){const v=el.dataset.v;if(v==='code-reset'){G.sentTo='';G.tab='code'}else{G.tab=v;if(v==='forgot'){G.resetTo='';G.noMail=''}}render()},
 acctmenu(){openSheet('Account',accountMenuHtml({canSettings:canAccessPage('settings')}),{cls:'sm acct'})},
 ...VA,
 toviewer(){location.hash='#/v/live'},
 signout(){lock();S.next='';notice('Signed out');location.hash='#/v/live'},
 /* ═══ one assigned scorer per match (migration 010) ═══ */
 async startassigned(el){
  const row=(S.assigned?.rows||[]).find(r=>r.match_id===el.dataset.id);if(!row)return notice('That match is no longer assigned to you','bad');
  if(row.setup_ok===false)return A.repairsetup(el);
  try{
   const had=S.db.matches.some(x=>x.id===row.match_id);
   const m=applyAssignment(S.db,row,myEmail());
   if(row.rules&&Object.keys(row.rules).length&&!m.innings.some(i=>i.events.length)){try{m.rules={...m.rules,...toEngineRules({overs:m.overs,...row.rules})}}catch{}}
   if(row.permissions&&Object.keys(row.permissions).length)m.permissions=row.permissions;
   const tt=row.toss&&tossFromServer(row.toss,m);if(tt){try{applyToss(m,tt)}catch{}}
   // a match another device was scoring: pull its balls so nothing is lost
   if(!had||!m.innings.some(i=>i.events.length)){
    const rows=await C2.pullEvents(m.id,0).catch(()=>null);
    if(rows?.length){const rb=reconcile(m,rows);takeServer(m,rb);notice(`Restored ${rb.rebuilt.innings.flat().length} events from the server`,'ok')}
   }
   S.selected=m.id;save();location.hash='#/score';render();setTimeout(()=>A.setup(),250)}
  catch(err){notice(err.message,'bad')}
 },
 async listmatches(el){
  if(!isScorerRole())return deny('see match assignments');
  const filt=el?.dataset?.s==='done'?'completed':'open';
  let rows;try{rows=await listMatchAssignments(filt,100)}catch(err){return notice(classify(err).text,'bad')}
  const s2=openSheet(`Match assignments (${(rows||[]).length} ${filt==='open'?'open':'finished'})`,`<div class="row" style="gap:8px;margin-bottom:10px"><button class="btn${filt==='open'?' primary':''}" data-act="listmatches" data-s="open">Open</button><button class="btn${filt==='open'?'':' primary'}" data-act="listmatches" data-s="done">Finished</button></div><div class="stack" data-ma></div>`);
  const paint=list=>{const box=s2.body.querySelector('[data-ma]');
   box.innerHTML=list.map(r=>{const t=r.title||[r.team_a,r.team_b].filter(Boolean).join(' v ')||'Match';
    return `<div class="pick" style="flex-direction:column;align-items:stretch;gap:8px"><span><b>${esc(t)}</b><small style="display:block">Scorer: <b>${esc(r.scorer_email?shortName(r.scorer_email):'— none (account deleted) —')}</b> · ${esc(r.status)}${r.session_active?' · scoring now':''}${r.overs?` · ${r.overs} overs`:''}<br>Set up by ${esc(r.created_by_email?shortName(r.created_by_email):'—')} · updated ${esc(fullStr(r.updated_at))}</small></span>
     ${r.can_manage||r.scorer_email===myEmail()?`<div class="row" style="gap:8px;flex-wrap:wrap">${filt==='open'?`<button class="btn" data-act="changescorer" data-id="${esc(r.match_id)}" data-t="${esc(t)}">${icon('link')}${r.can_manage?'Change scorer':'Hand over'}</button>`:''}${r.can_manage&&filt==='completed'?`<button class="btn" data-act="reopenassign" data-id="${esc(r.match_id)}" data-t="${esc(t)}">${icon('undo')}Re-open</button>`:''}${r.can_manage&&filt==='open'?`<button class="btn danger" data-act="cancelassign" data-id="${esc(r.match_id)}" data-t="${esc(t)}">${icon('trash')}Cancel match</button>`:''}</div>`:''}</div>`}).join('')||`<p class="muted">${filt==='open'?'No open matches.':'No finished matches.'} Matches appear here when someone starts one while signed in.</p>`};
  paint(rows||[]);UM.ma=s2;s2.done.then(()=>{if(UM.ma===s2)UM.ma=null});
 },
 async changescorer(el){
  const v=await formSheet(`Change scorer — ${el.dataset.t}`,[{name:'email',label:'New scorer (username or e-mail)',required:true,maxlength:120,autocomplete:'off'},{name:'reason',label:'Reason (kept in the audit log)',required:true,maxlength:150,placeholder:'e.g. original scorer unwell'}],
   {submit:'Change scorer',note:'The previous scorer is locked out immediately. The new scorer finds the match under “Matches assigned to you”. Scoring continues from the last published ball.'});
  if(!v)return;
  try{await reassignMatch(el.dataset.id,v.email,v.reason);notice('Scorer changed','ok');UM.ma?.close();await A.listmatches()}catch(err){notice(classify(err).text,'bad')}
 },
 async reopenassign(el){
  const v=await formSheet(`Re-open match — ${el.dataset.t}`,[{name:'reason',label:'Reason (kept in the audit log)',required:true,maxlength:150,placeholder:'e.g. wrong result entered'}],{submit:'Re-open',note:'The finished result is unlocked so the assigned scorer can correct it. The change is written to the audit log.'});
  if(!v)return;
  try{await reopenMatch(el.dataset.id,v.reason);notice('Match re-opened','ok');UM.ma?.close();await A.listmatches()}catch(err){notice(classify(err).text,'bad')}
 },
 async cancelassign(el){
  const v=await formSheet(`Cancel match — ${el.dataset.t}`,[{name:'reason',label:'Reason',required:true,maxlength:150,placeholder:'e.g. rain / walkover'}],{submit:'Cancel match',danger:true,note:'The match is taken off the public live page and nobody can score it any more.'});
  if(!v)return;
  try{await cancelMatch(el.dataset.id,v.reason);notice('Match cancelled','ok');UM.ma?.close();await offerRemoval(el.dataset.id);await A.listmatches()}catch(err){notice(classify(err).text,'bad')}
 },
 async matchrules(){
  if(!isSuperAdmin())return deny('change match rules');
  let cur;try{cur=await getSettings()}catch(err){return notice(classify(err).text,'bad')}
  const KEYS=[['require_scorer_assignment','A match needs an assigned scorer before it can go live'],['scorers_may_self_assign','A Scorer may register a match and score it themselves'],['lock_completed_matches','Lock a finished result (only Admin / Team Admin can re-open it)']];
  const v=await formSheet('Match rules',[{name:'on',label:'Rules',type:'checks',options:KEYS,value:KEYS.map(k=>k[0]).filter(k=>cur?.[k]===true)},
   {name:'ttl',label:'Device lock: seconds without a score before another device may take over (30–600)',type:'number',min:30,max:600,value:cur?.session_ttl_seconds??90,required:true}],
   {submit:'Save rules',note:'Switch “needs an assigned scorer” off only while migrating — it lets the first scorer to publish a match claim it.'});
  if(!v)return;
  try{for(const [k] of KEYS){const want=v.on.includes(k);if(cur?.[k]!==want)await setSetting(k,want)}
   const ttl=Math.round(+v.ttl);if(ttl!==cur?.session_ttl_seconds)await setSetting('session_ttl_seconds',ttl);
   notice('Match rules saved','ok');await refreshAssigned();render()}catch(err){notice(classify(err).text,'bad')}
 },
 async preflight(){
  try{UM.pf?.close?.()}catch{}UM.pf=null;   // one report at a time
  const snaps=await listSnaps().catch(()=>[]);
  const rows=preflightChecks({online:navigator.onLine,cloud:cloudReady(),signedIn:loggedIn(),sync:S.sync.state,teamSizes:S.db.teams.map(t=>(t.roster||[]).length),matches:S.db.matches.length,lastSnapAt:snaps[0]?.at||0,lastExportAt:lastExport()});
  const {fail,warn}=pfSummary(rows);
  UM.pf=openSheet(fail?`Match-day checklist — ${fail} to fix`:warn?`Match-day checklist — ${warn} warning${warn>1?'s':''}`:'Match-day checklist — ready to play',
   `<div class="stack">${checkRowsHtml(rows)}</div><p class="mini"><b>Checked ${esc(timeStr(new Date(),true))}</b> · fresh result</p><div class="sheet-actions"><button type="button" class="btn" data-act="preflight">Run again</button></div><p class="mini">Read-only. It changes nothing.</p>`);
 },
 async healthcheck(){
  if(!isSuperAdmin())return deny('run the health check');
  try{UM.hc?.close?.()}catch{}UM.hc=null;   // one report at a time — never stack an old one under the new one
  let rows;try{rows=await systemHealth()}catch(err){return notice(classify(err).kind==='missing-migration'?'A database update is needed — ask the administrator to apply the latest update first':err.message,'bad')}
  const bad=(rows||[]).filter(r=>r.status==='FAIL').length,warn=(rows||[]).filter(r=>r.status==='WARN').length;
  const s2=openSheet(bad?`Health check — ${bad} to fix`:warn?`Health check — ${warn} warning${warn>1?'s':''}`:'Health check — all good',
   `<div class="stack">${checkRowsHtml(rows)}</div><p class="mini"><b>Checked ${esc(timeStr(new Date(),true))}</b> · fresh result</p><div class="sheet-actions"><button type="button" class="btn" data-act="healthcheck">Run again</button></div><p class="mini">Read-only. It changes nothing. Turn off “Allow new users to sign up” and turn on “Confirm email” in your cloud sign-in settings — those two cannot be checked from here.</p>`);
  UM.hc=s2;
 },
 async auditlog(){
  if(!isSuperAdmin())return deny('read the audit log');
  let rows;try{rows=await listAdminLog(150)}catch(err){return notice(classify(err).kind==='missing-migration'?'A database update is needed — ask the administrator to apply the latest update first':err.message,'bad')}
  const s2=openSheet(`Audit log (last ${(rows||[]).length})`,`<input class="search" data-um-q placeholder="Filter by action, person or detail" aria-label="Filter audit log"><div class="stack mt">${(rows||[]).map(r=>{const t=[r.action,r.actor_email,r.target,r.detail].join(' ').toLowerCase();
   return `<div class="pick um-row" data-q="${esc(t)}" style="flex-direction:column;align-items:stretch;gap:2px"><span><b>${esc(r.action)}</b> <small>${esc(fullStr(r.at))}</small><small style="display:block">${esc(r.actor_email||'system')}${r.target?' → '+esc(r.target):''}${r.detail?' · '+esc(r.detail):''}</small></span></div>`}).join('')||'<p class="muted">Nothing logged yet.</p>'}</div>`);
  s2.body.querySelector('[data-um-q]').oninput=e=>{const q=e.target.value.trim().toLowerCase();s2.body.querySelectorAll('.um-row').forEach(el=>{el.hidden=!!q&&!el.dataset.q.includes(q)})};
 },
 autolive(){const on=!autoLiveOn();try{localStorage.setItem(ALKEY,on?'1':'0')}catch{}alTried.clear();notice(on?'Auto-live ON — a match goes public automatically on its first ball':'Auto-live OFF — use Go live manually','ok');if(['settings','me'].includes(route().page))render()},
 async golive(_el,auto){
  if(!cloudReady())return notice('Set up cloud sync in Settings to broadcast live','bad');
  if(!loggedIn())return notice('Sign in with a scorer account to go live','bad');
  if(!isScorerRole())return deny('go live');
  const c=current();if(!c)return notice('Start a match first');
  if(bcId===c.m.id){const pubId=c.m.parentId||c.m.id;if(!(await confirmSheet('Stop the live broadcast?','This match will be removed from the public live page.',{ok:'Stop broadcast',danger:true})))return;
   clearTimeout(bcTimer);pushAgain=false;try{await unpublish(pubId)}catch(err){return notice('Could not remove it: '+classify(err).text,'bad')}releaseScoring(pubId).catch(()=>{});setBc('');setSync('off');return notice('Broadcast stopped')}
  const blk=scoringBlock(c.m,myEmail(),myRoles());if(blk)return notice(blk,'bad');
  if(auto!==true&&!(await confirmSheet('Go live?','Team names, player names and the score of this match become visible to everyone, updating after every ball.',{ok:'Go live'})))return;
  const reg=await registerForMatch(c.m);if(!reg)return;               // the match must have ONE assigned scorer
  if(reg!=='legacy'){
   try{await claimScoring(c.m.id,false)}
   catch(err){const k=classify(err);
    if(k.kind==='other-device'){
     if(!(await confirmSheet('Already being scored on another device','This match is open on another phone or tablet signed in as you. Take over scoring here? The other device stops publishing immediately.',{ok:'Take over here'})))return;
     try{await claimScoring(c.m.id,true)}catch(e2){return notice(classify(e2).text,'bad')}
    }else if(k.kind!=='missing-migration')return notice(k.text,'bad')}
  }
  setBc(c.m.id);setSync('syncing');await pushNow();notice('You are live — viewers see every ball','ok')}
};

/* ── Wire Qwick Match 2.0 actions (toss, repair, settings, queue, invites) into A ── */
Object.assign(A,makeActions({offerRemoval,
 S,
 notice,
 save,
 refresh:()=>refreshAssigned().catch(()=>{}),
 name:id=>name(id),
 isAdmin:()=>isSuperAdmin(),
 findTeam:n=>S.db.teams.find(t=>t.name.toLowerCase()===n.trim().toLowerCase()),
 rosterNames:tid=>{const t=S.db.teams.find(x=>x.id===tid);return(t?.roster||[]).map(id=>S.db.players.find(p=>p.id===id)?.name).filter(Boolean)},
}));

const buzz=p=>{try{navigator.vibrate?.(p)}catch{}};
document.addEventListener('click',e=>{const c=e.target.closest('[data-vt]');if(c){S.vtId=c.dataset.vt;c.style.viewTransitionName='vt-card'}},true);
/* Click dispatcher with a Luxe "busy" state: an async action that takes longer than 140 ms puts its button in a loading state
   (spinner, no layout shift, double-tap blocked) until it settles — or until it opens a sheet and starts waiting for the person. */
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el||el.disabled||el.dataset.busy)return;const fn=A[el.dataset.act];if(!fn)return;
 const fail=err=>{console.error(err);notice(err.message||'Something went wrong','bad')};
 const p=Promise.resolve(fn(el));
 let iv=0;const off=()=>{clearInterval(iv);if(el.isConnected){delete el.dataset.busy;el.removeAttribute('aria-busy')}};
 const t=setTimeout(()=>{if(document.querySelector('#sheetRoot .sheet-wrap'))return;el.dataset.busy='1';el.setAttribute('aria-busy','true');
  iv=setInterval(()=>{if(document.querySelector('#sheetRoot .sheet-wrap'))off()},120)},140);
 p.catch(fail).finally(()=>{clearTimeout(t);off()})});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset.change==='selectMatch'){S.selected=t.value;render()}else if(t.dataset.change==='statsT'){S.ui.statsT=t.value;render()}else if(t.id==='restore')restore(t)});
document.addEventListener('input',e=>{if(e.target.dataset.input==='playerQ'){S.ui.playerQ=e.target.value;render()}else if(e.target.dataset.input==='vq'){S.pub.q=e.target.value;render()}});
document.addEventListener('submit',async e=>{const f=e.target.closest('[data-form]');if(!f)return;e.preventDefault();const d=Object.fromEntries(new FormData(f)),kind=f.dataset.form;
 try{
  if(kind==='cloud'){putCloud({url:d.url,key:d.key});S.pub.rows=null;notice('Cloud connection saved','ok');render();hydrateLeague({announce:true})}
  else if(kind==='setpin'){await gateSubmit('setpin',d);notice('PIN created - keep it safe','ok');FX.burst();const n=S.next;S.next='';location.hash=n&&!/^#\/(login|studio)/.test(n)?n:'#/home'}
else if(['signin','sendcode','verify','pin','resetsend','resetverify'].includes(kind)){
   const btn=e.submitter;if(btn){const r=btn.getBoundingClientRect();origin={x:r.left+r.width/2,y:r.top+r.height/2};btn.disabled=true}
   try{const label=await gateSubmit(kind,d);
    if(!label){notice(kind==='resetsend'&&G.noMail?'Ask your Super Admin to reset this account':'Code sent — check your email',kind==='resetsend'&&G.noMail?'':'ok');render();return}
    // Load role then route based on it
    const role=await syncRoles();
    const roleLabels={super_admin:'Super Admin',admin:'Admin',team_admin:'Team Admin',scorer:'Scorer',player:'Player'};
    if(cloudReady()&&!myRoles().length)notice('Signed in, but this account has no league role yet — ask an admin to grant one.','bad');
    notice(`Welcome · ${myRoles().map(r=>roleLabels[r]||r).join(' + ')||'signed in'}`,'ok');FX.burst({big:true});
    const n=S.next;S.next='';
    // Several roles → land on the most capable dashboard. Player-only accounts get their own page.
    const dest=n&&!/^#\/(login|studio)/.test(n)?n:(cloudReady()&&!isScorerRole()?'#/me':'#/home');
    location.hash=dest;hydrateLeague({announce:true})}
   finally{if(btn)btn.disabled=false}}
 }catch(err){notice(err.message,'bad');const c=document.querySelector('.gate-card');c?.classList.remove('shake');void c?.offsetWidth;c?.classList.add('shake')}});
function applyBackup(x){if((x?.format!=='phccl-backup'&&x?.format!=='local-backup')||!Array.isArray(x.data?.teams)||!Array.isArray(x.data?.matches))throw Error('Unsupported backup file');S.db={...blank(),...migrateDb(x.data),epoch:Date.now()};S.selected=S.db.matches.at(-1)?.id||'';save();notice('Backup restored','ok')}
async function restore(input){const f=input.files?.[0];if(!f)return;if(!canWipeData()){input.value='';return deny('restore a backup (it replaces all league data)')}if(!(await confirmSheet('Restore backup?','This replaces all data on this device with the backup file.',{ok:'Restore',danger:true})))return input.value='';
 try{applyBackup(JSON.parse(await f.text()))}catch(err){notice(friendlyErr(err.message),'bad')}input.value=''}
S.snaps=[];let snapT;
async function refreshSnaps(){const l=await listSnaps();if(JSON.stringify(l)!==JSON.stringify(S.snaps)){S.snaps=l;if(route().page==='settings')render()}}
hooks.persist.push(()=>{clearTimeout(snapT);snapT=setTimeout(()=>autoSnapshot(S.db).then(ok=>ok&&refreshSnaps()),5000)});
setTimeout(()=>autoSnapshot(S.db).finally(refreshSnaps),2500);
/* desktop keyboard scoring: 0-6 runs, W wicket, U undo, O overthrow */
document.addEventListener('keydown',e=>{if(route().mode!=='scorer'||route().page!=='score'||e.ctrlKey||e.metaKey||e.altKey||document.querySelector('#sheetRoot .sheet-wrap')||/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName))return;
 if(/^[0-6]$/.test(e.key))A.run({dataset:{v:e.key}});else if(e.key==='w'||e.key==='W')A.wicket();else if(e.key==='u'||e.key==='U')A.undo();else if(e.key==='o'||e.key==='O')A.overthrow()});

function pinDots(){const n=pinLen();document.querySelectorAll('#pinDots i').forEach((d,i)=>d.classList.toggle('on',i<G.pin.length));if(G.pin.length>=n)pinTry()}
function pinPush(k){if(G.busy||G.pin.length>=8)return;G.pin+=k;navigator.vibrate?.(8);pinDots()}
async function pinTry(){
 if(G.busy||!G.pin)return;G.busy=true;const card=document.querySelector('.gate-card'),dots=document.querySelector('#pinDots');
 try{const label=await gateSubmit('pin',{pin:G.pin});G.pin='';card?.classList.add('unlocked');
  if(pinIsDefault())setTimeout(()=>notice('Default PIN in use — anyone can unlock this device. Change it now: Settings → Security','warn',9000),900);else notice('Welcome, scorer','ok');
  await new Promise(r=>setTimeout(r,reduced()?0:420));const n=S.next;S.next='';location.hash=n&&!/^#\/(login|studio)/.test(n)?n:'#/home'}
 catch(err){G.pin='';dots?.classList.remove('bad');void dots?.offsetWidth;dots?.classList.add('bad');navigator.vibrate?.([30,40,30]);notice(err.message,'bad');setTimeout(()=>{dots?.classList.remove('bad');pinDots()},520)}
 finally{G.busy=false}}
document.addEventListener('keydown',e=>{if(route().mode!=='gate'||cloudReady()||!pinSet()||e.ctrlKey||e.metaKey||e.altKey)return;
 if(/^\d$/.test(e.key))pinPush(e.key);else if(e.key==='Backspace'){G.pin=G.pin.slice(0,-1);pinDots()}else if(e.key==='Enter')pinTry();else if(e.key==='Escape'){G.pin='';pinDots()}});
addEventListener('pointermove',e=>{const c=e.target.closest?.('.vcard,.card,.mc');if(!c)return;const r=c.getBoundingClientRect();c.style.setProperty('--mx',(e.clientX-r.left)+'px');c.style.setProperty('--my',(e.clientY-r.top)+'px')},{passive:true});
initI18n();startReminders({notice});FX.init();TOUCH.init();wireAccountUi();restoreSession();
onSessionChange(why=>{                                        // signed in or out in another tab, or the server ended this sign-in
 G._cachedRole='';G._roles=myRoles();
 if(why!=='in')notice(why==='expired'?'Your session expired — please sign in again':'Signed out in another tab',why==='expired'?'bad':'');
 render();hydrateLeague()});
load();hooks.fallback=f=>notice(f==='fail'?'Could not save: device storage is full. Download a backup NOW (Settings).':'Device storage is nearly full - saving to a larger store. Download a backup soon.',f==='fail'?'bad':'warn',9000);applyTheme();render();if(S.loadError)notice(S.loadError,'bad',12000);hydrateOverflow().then(ch=>{if(ch){render();notice('Restored your latest data from device storage','ok')}});if(bcId&&loggedIn())scheduleBroadcast();hydrateLeague();
{const b=document.getElementById('langBtn');if(b)b.textContent=getLang()==='hi'?'EN':'हिं'}
addEventListener('pagehide',rememberPlace);document.addEventListener('visibilitychange',()=>{if(document.hidden)rememberPlace()});   // tabs switched since the last full render
addEventListener('phccl:repaint',()=>{if(route().mode==='viewer')render()});
addEventListener('phccl:refresh',()=>{if(route().mode==='viewer'||route().mode==='broadcast')refreshPub()});
if('serviceWorker'in navigator&&location.protocol!=='file:'){watchUpdates();navigator.serviceWorker.register('./sw.js').catch(()=>{});
 /* this device scores: keep the whole app on it, also after an update (sw.js) */
 const keep=()=>navigator.serviceWorker.ready.then(r=>r.active?.postMessage('studio')).catch(()=>{});keep();navigator.serviceWorker.addEventListener('controllerchange',keep)}
/* overflow menus on the tournament page (fixture "more", tournament "More"): close on outside tap or after choosing an item */
document.addEventListener('click',e=>{for(const d of document.querySelectorAll('details.fx-more[open],details.tour-more[open]'))if(!d.contains(e.target)||e.target.closest('.fx-menu .btn'))d.open=false});
