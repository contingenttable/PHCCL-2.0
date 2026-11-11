# Live Viewer Page Redesign Specification

## Overview
Redesign the public live viewer pages (`#/v/live` and `#/v/recent`) to match the clean, organized style of the scorer's matches tab, removing scorer-specific features and creating a better public viewing experience.

## Current Problems

### Live Page (`live()` in viewer.js)
- ❌ Broadcast buttons on every live card (scorer feature, confusing for public)
- ❌ Complex upcoming card system with hero cards and countdown timers
- ❌ Mixed layout: upcoming hero at top, then live matches, creates visual confusion
- ❌ Inconsistent with the rest of the viewer interface
- ❌ Too many visual elements competing for attention

### Recent Page (`recent()` in viewer.js)
- ❌ Carousel with dots navigation (overkill for simple results list)
- ❌ Mini result cards in "vrow" format less readable than match cards
- ❌ No filtering or organization options

## Design Goals

1. **Simplicity First**: Clean, scannable layout focused on match information
2. **Consistency**: Match the visual language of the scorer's matches tab
3. **Public-Focused**: Remove all scorer/admin-specific controls
4. **Responsive Tabs**: Clear navigation between Live, Recent, and Upcoming
5. **Reuse Components**: Leverage existing, proven UI patterns

## New Tab Structure

### 1. Live Tab (`#/v/live`)
**Shows**: Currently playing matches only
**Empty State**: "No match is live right now"

### 2. Recent Tab (`#/v/recent`)
**Shows**: Completed matches, most recent first
**Empty State**: "No matches completed yet"

### 3. Upcoming Tab (`#/v/upcoming`)
**Shows**: Scheduled fixtures and postponed matches
**Empty State**: "No upcoming matches scheduled"


## Card Modifications

### Live Card Changes
**Keep**:
- LIVE chip with glow effect
- Team names and avatars
- Current scores with rolling numbers
- Progress bar (chase or overs)
- Chase meter (helpful for viewers)
- "This over" ball display
- Crease info (striker, non-striker, bowler)
- Tournament, venue, overs metadata

**Remove**:
- ❌ Broadcast button (scorer-only feature)

**Modify**:
- Footer: Just show "Match centre →" link, no secondary actions

### Result Card (New)
**Structure**:
```
┌──────────────────────────────────┐
│ RESULT chip    Tournament · 10ov │
│                                   │
│ Team A Logo  TEAM A    150/7     │
│ Team B Logo  TEAM B    145/9     │
│                                   │
│ Team A won by 5 runs              │
│ 🏆 Player of Match: Name          │
│                                   │
│ Venue • Date                      │
│                   [Match centre →]│
└──────────────────────────────────┘
```

### Upcoming Card (Simplified)
**Structure**:
```
┌──────────────────────────────────┐
│ UPCOMING chip    Tournament      │
│                                   │
│     Team A Logo    VS  Team B Logo│
│       TEAM A            TEAM B    │
│                                   │
│ 📅 Sat, Jun 15 • 2:00 PM         │
│ 📍 Ground A • 10 overs            │
│                                   │
└──────────────────────────────────┘
```

**Changes from current**:
- ❌ No hero card (all same size)
- ❌ No live countdown timer
- ✅ Simple date/time formatting
- ✅ Consistent card size across all


## Implementation Plan

### Phase 1: Update viewer.js functions

#### 1.1 Modify `liveCard()` function
```javascript
// Remove broadcast button from footer
// Keep everything else intact
```

#### 1.2 Create new `resultCard()` function
```javascript
// Similar to scorer's matchCard but viewer-styled
// Show final scores, result text, player of match
// Link to match centre
```

#### 1.3 Create new `upcomingCardSimple()` function
```javascript
// Replace complex hero/countdown system
// Simple static cards, all same size
// Basic date/time display
```

#### 1.4 Update `live()` function
```javascript
// Add tab navigation
// Show only live matches (no upcoming mixed in)
// Use grid layout
```

#### 1.5 Update `recent()` function
```javascript
// Remove carousel
// Use resultCard() in grid
// Simple list of completed matches
```

#### 1.6 Create new `upcoming()` function
```javascript
// Show scheduled/postponed fixtures
// Use upcomingCardSimple()
// Grid layout matching other tabs
```

### Phase 2: Update routing in app.js

```javascript
// Add upcoming to viewer routes
const VW = {
  PAGES: {
    live: 'live',
    recent: 'recent', 
    upcoming: 'upcoming',  // NEW
    match: 'match',
    stats: 'stats',
    squads: 'squads'
  }
}
```

### Phase 3: Update state management

```javascript
// Add viewer tab state to S.pub
S.pub.viewerTab = 'live'  // 'live' | 'recent' | 'upcoming'
```

### Phase 4: Clean up CSS

Remove unused styles:
- `.vup-hero`, `.vup-cd-urgent` (complex countdown)
- `.car-dots` (carousel dots)
- `.lc-broadcast-btn` styles

Keep core styles:
- `.vcard`, `.lcard` base cards
- `.lgrid` responsive grid
- `.chip.live`, `.chip.done` status indicators


## Code Changes Summary

### Files to Modify

1. **web/viewer.js** (primary changes)
   - Modify `liveCard()` - remove broadcast button
   - Create `resultCard()` - new clean result display
   - Create `upcomingCardSimple()` - simplified upcoming card
   - Update `live()` - add tabs, show only live matches
   - Update `recent()` - remove carousel, use grid
   - Create `upcoming()` - new function for scheduled matches
   - Remove `countdownData()` and `tickCountdowns()` - no longer needed

2. **web/app.js**
   - Add 'upcoming' to viewer routes
   - Remove `tickCountdowns()` interval timer
   - Update page titles for new tab

3. **web/state.js**
   - Add `viewerTab` to S.pub state

4. **web/ui.js** (optional helper)
   - Consider extracting shared card components

5. **web/luxe-ultimate.css** (cleanup)
   - Remove `.vup-hero`, `.vup-cd-*` countdown styles (optional)
   - Keep all core card and grid styles

### Backward Compatibility

- All existing URLs continue to work
- `#/v/live` shows live tab
- `#/v/recent` shows recent tab  
- New: `#/v/upcoming` shows upcoming tab
- Match centre pages unchanged

### Performance Improvements

- ✅ Remove live countdown interval (reduces CPU/battery usage)
- ✅ Simpler DOM structure (faster rendering)
- ✅ No carousel physics calculations
- ✅ Static cards (no animation complexity)


## Testing Checklist

### Visual Testing
- [ ] Live tab shows only live matches in grid
- [ ] Recent tab shows completed matches with results
- [ ] Upcoming tab shows scheduled fixtures
- [ ] Empty states display correctly on each tab
- [ ] Tab navigation works smoothly
- [ ] Cards are consistent size across tabs
- [ ] Mobile responsive (1-3 column grid)
- [ ] Dark/light theme both look good

### Functional Testing
- [ ] Live matches link to match centre
- [ ] Recent matches link to full scorecard
- [ ] Upcoming matches show correct info (or are not clickable)
- [ ] Status chips (LIVE, RESULT, UPCOMING) display correctly
- [ ] Team avatars load properly
- [ ] No broadcast buttons visible on any cards
- [ ] Page loads quickly without countdown timers
- [ ] Browser back/forward works with tabs

### Cross-browser Testing
- [ ] Chrome/Edge
- [ ] Firefox
- [ ] Safari
- [ ] Mobile browsers

### Data States
- [ ] Works with no matches
- [ ] Works with only live matches
- [ ] Works with only completed matches
- [ ] Works with only upcoming fixtures
- [ ] Works in offline/preview mode
- [ ] Works with cloud/Supabase connection

## Benefits Summary

✅ **Cleaner UI**: Removes scorer-specific features for public viewers
✅ **Better Organization**: Clear tabs instead of mixed content
✅ **Improved Performance**: No live countdown timers, simpler rendering
✅ **Consistency**: Matches the style of the proven matches tab
✅ **Mobile-friendly**: Responsive grid works on all screen sizes
✅ **Focused**: Each tab has a single clear purpose
✅ **Maintainable**: Simpler code, less complexity

## Next Steps

1. Review and approve this specification
2. Implement changes in viewer.js
3. Update routing and state management
4. Test on all tabs and data states
5. Optional: Clean up unused CSS
6. Deploy and gather user feedback


  - Glowing border effect (keep existing `luPulse` animation)
  - LIVE chip with accent color
- **Result Cards**: 
  - RESULT chip (done state, muted)
  - Clean typography hierarchy
- **Upcoming Cards**:
  - UPCOMING or POSTPONED chip
  - Simple, static design

### Grid Layout
```css
/* Responsive grid - already exists */
.lgrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 16px;
}

/* Works on mobile, tablet, desktop */
```

## API & Data Flow

### Current Data Sources
```javascript
// viewer.js: snaps()
// Returns normalized snapshots from:
// - S.pub.rows (cloud/Supabase)
// - S.db.matches (local/preview)

// Filters:
const live = snaps().filter(x => isLive(x.snap))
const done = snaps().filter(x => isDone(x.snap))
const upcoming = upcomingItems() // fixtures + unstarted matches
```

### No Changes Needed
The existing data sources work perfectly. We're only changing the UI presentation.

---

## Implementation

Now implementing the changes to viewer.js...
