# Viewer Redesign - Complete Implementation

## Summary of Changes

### ✅ Already Done
1. **Broadcast button removed** from `liveCard()` - ✅ Complete
2. **State management added** - `S.pub.viewerTab` added to state.js - ✅ Complete
3. **Tabs helper imported** - `import {tabs} from './ui.js'` added to viewer.js - ✅ Complete

### 🔨 To Do
1. Create `resultCard()` function for clean result display
2. Create `upcomingCardSimple()` for simplified upcoming cards
3. Rewrite `live()` function with tabs
4. Rewrite `recent()` function without carousel
5. Create new `upcoming()` function
6. Update app.js routing
7. Add tab change handler

---

## New Functions to Add to viewer.js

### 1. Result Card Function
Add after `miniResult()`:

```javascript
// Clean result card for completed matches - similar to scorer's matchCard but viewer-styled
function resultCard({id,snap:s}){
 const sc=t=>{const i=inningsOf(s,t);return i?`<b>${i.runs}/${i.wickets}</b><small>(${i.overs})</small>`:'<small>–</small>'};
 const meta=[s.tournament||'Friendly',s.venue,`${s.overs} ov`].filter(Boolean).join(' · ');
 // Find player of match if available
 let pom='';
 if(s.playerOfMatch){
  pom=`<p class="vr-pom">${icon('award')} Player of Match: <b>${esc(s.playerOfMatch)}</b></p>`;
 }
 return `<a class="vcard vresult" href="#/v/match/${esc(id)}" data-vt="${esc(id)}">
  <div class="lc-top"><span class="chip done">RESULT</span><small>${esc(meta)}</small></div>
  <div class="vr-teams">
   <div class="vr-team${s.winner===s.teamA?' win':''}">${matchTeamAvatar(s,s.teamA,'sm')}<b>${esc(s.teamA)}</b>${sc(s.teamA)}</div>
   <div class="vr-team${s.winner===s.teamB?' win':''}">${matchTeamAvatar(s,s.teamB,'sm')}<b>${esc(s.teamB)}</b>${sc(s.teamB)}</div>
  </div>
  <p class="vr-result">${esc(s.result||'Match completed')}</p>
  ${pom}
  <div class="vr-foot"><span>Full scorecard</span>${icon('next','chev')}</div>
 </a>`;
}
```

### 2. Simple Upcoming Card Function  
Add after `resultCard()`:

```javascript
// Simplified upcoming card - no hero, no live countdown
function upcomingCardSimple(item){
 const chipCls=item.postponed?' warn':'';
 const chipLabel=item.postponed?'POSTPONED':'UPCOMING';
 const meta=[item.tournament||'Friendly',item.venue,item.overs?`${item.overs} ov`:'']. filter(Boolean).join(' · ');
 
 // Format date nicely if available
 let dateStr='Date TBD';
 if(item.startsAt){
  try{
   const d=new Date(item.startsAt);
   const opts={weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'};
   dateStr=d.toLocaleString('en-US',opts);
  }catch{}
 }
 
 return `<div class="vcard vupcoming">
  <div class="lc-top"><span class="chip${chipCls}">${chipLabel}</span><small>${esc(meta)}</small></div>
  <div class="vup-vs-simple">
   <div class="vup-team-simple">${teamAvatar(item.home,'md',item.homeLogo||'')}<b>${esc(item.home)}</b></div>
   <em class="vup-vs">VS</em>
   <div class="vup-team-simple">${teamAvatar(item.away,'md',item.awayLogo||'')}<b>${esc(item.away)}</b></div>
  </div>
  ${item.postponed
   ?`<p class="vup-note">${icon('clock')} ${esc(item.postponedReason||'Match postponed')}</p>`
   :`<p class="vup-when">${icon('cal')} ${esc(dateStr)}</p>`}
 </div>`;
}
```

### 3. New `live()` Function with Tabs
Replace the entire `live()` function:

```javascript
export function live(){
 const all=snaps(),lv=all.filter(x=>isLive(x.snap));
 const tab=S.pub.viewerTab||'live';
 
 // Tab content
 let content='';
 if(tab==='live'){
  if(loading()){
   content=skelLive();
  }else if(lv.length){
   content=`<div class="lgrid stg">${lv.map((x,k)=>liveCard(x).replace('<a class="lcard',`<a style="--i:${k}" class="lcard`)).join('')}</div>`;
  }else{
   content=`<div class="vcard idle"><div class="idle-ball"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#tball"/></svg></div><h3>No match is live right now</h3><p class="muted">Scores appear here the moment a scorer goes live.</p></div>`;
  }
 }
 else if(tab==='recent'){
  const done=all.filter(x=>isDone(x.snap));
  if(loading()){
   content=`<div class="lgrid">${skel(6)}</div>`;
  }else if(done.length){
   content=`<div class="lgrid stg">${done.map((x,k)=>resultCard(x)).join('')}</div>`;
  }else{
   content=`<div class="vcard idle"><div class="idle-ball"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#tball"/></svg></div><h3>No matches completed yet</h3><p class="muted">Finished matches will be collected here.</p></div>`;
  }
 }
 else if(tab==='upcoming'){
  const upcoming=upcomingItems();
  if(upcoming.length){
   content=`<div class="lgrid stg">${upcoming.map((x,k)=>upcomingCardSimple(x)).join('')}</div>`;
  }else{
   content=`<div class="vcard idle"><div class="idle-ball"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#tball"/></svg></div><h3>No upcoming matches scheduled</h3><p class="muted">Scheduled fixtures will appear here.</p></div>`;
  }
 }
 
 return vhead('Live scores','PHCCL Live',`Follow every ball · ${cloudReady()?'Live updates':'Offline preview'}`)
  +banner()
  +tabs([['live','Live'],['recent','Recent'],['upcoming','Upcoming']],tab,'vtab')
  +`<div class="mt">${content}</div>`;
}
```

### 4. Simplified `recent()` Function
Replace the entire `recent()` function:

```javascript
// Legacy route redirect - now handled by live() with tabs
export function recent(){
 S.pub.viewerTab='recent';
 return live();
}
```

### 5. New `upcoming()` Function
Add new function:

```javascript
// New upcoming route - handled by live() with tabs  
export function upcoming(){
 S.pub.viewerTab='upcoming';
 return live();
}
```

---

## Changes to app.js

### 1. Add 'upcoming' to viewer routes
Find the `VW` constant and add upcoming:

```javascript
const VW={
 PAGES:{live:1,recent:1,upcoming:1,match:1,stats:1,squads:1}, // ADD upcoming:1
 TITLES:{live:'Live scores',recent:'Recent matches',upcoming:'Upcoming fixtures',match:'Match centre',stats:'Leaderboards',squads:'Squads'}
};
```

### 2. Import upcoming function
Find the viewer imports and add upcoming:

```javascript
import * as VW from './viewer.js'; // This should already import everything
// OR if explicit:
import {live,recent,upcoming,match,stats,squads} from './viewer.js';
```

### 3. Add tab change handler
Find the actions object and add:

```javascript
vtab(el){
 S.pub.viewerTab=el.dataset.v;
 render();
},
```

### 4. Remove countdown timer
Find and remove this code (if it exists):

```javascript
// Remove this:
setInterval(()=>{
 if(document.body.dataset.mode==='viewer')tickCountdowns();
},1000);
```

---

## Optional CSS Cleanup

Can be removed from `luxe-ultimate.css` or any other CSS file:

```css
/* These styles are no longer needed: */
.vup-hero {...}
.vup-cd, .vup-cd-urgent {...}
.vup-cd-time {...}
.car-dots {...}
.lc-broadcast-btn {...}
```

---

## Testing Commands

After implementing:

```bash
# Start dev server
cd web
npm run dev

# Test URLs:
http://localhost:5173/#/v/live
http://localhost:5173/#/v/recent  # Should redirect to live with recent tab
http://localhost:5173/#/v/upcoming # New tab

# Click through tabs
# Verify no broadcast buttons
# Check empty states
# Test with no data, some data, all data
```

---

## Implementation Checklist

- [x] Remove broadcast button from liveCard() - DONE
- [x] Add S.pub.viewerTab to state.js - DONE
- [x] Import tabs from ui.js - DONE
- [ ] Add resultCard() function
- [ ] Add upcomingCardSimple() function
- [ ] Rewrite live() with tabs
- [ ] Simplify recent() to redirect
- [ ] Add upcoming() function
- [ ] Update VW.PAGES in app.js
- [ ] Add vtab handler in app.js
- [ ] Remove tickCountdowns timer
- [ ] Test all three tabs
- [ ] Test empty states
- [ ] Test with real data
- [ ] Mobile responsive check

---

## Benefits of This Redesign

✅ **Cleaner**: No scorer-only broadcast buttons
✅ **Organized**: Clear 3-tab structure (Live/Recent/Upcoming)
✅ **Simpler**: No hero cards, no live countdowns, no carousel
✅ **Consistent**: Matches scorer interface style
✅ **Performant**: No interval timers, simpler DOM
✅ **Maintainable**: Less complex code
✅ **Focused**: Each tab has one clear purpose

