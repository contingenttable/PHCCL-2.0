# Viewer Consistency & UI/UX Upgrade Plan

## Issues Found

### 1. **Duplicate recent() Function** ⚠️
- Line 363: Recent tab redirect (correct)
- Line 385: Old carousel-based recent() (REMOVE THIS!)
- Conflict causing issues

### 2. **Alignment Issues** 🔧
- `.cc-row` in carousel cards - alignment inconsistent
- Team rows not matching `.mc-row` style
- Score positioning off

### 3. **Inconsistency Across Pages** 📊

#### Current State:
```
live() → Uses .mc cards ✅
recent() → Has TWO versions (tab + carousel) ❌
upcoming() → Uses .mc cards ✅
match() → Different hero style ❌
stats() → Different layout ❌
```

## Upgrade Plan

### Phase 1: Remove Duplicate Code ✂️
- Remove old `recent()` function (line 385-405)
- Remove `ccard()` function (carousel card)
- Remove `mountCarousel()` function

### Phase 2: Consistency Fixes 🎯

#### A. Match Page Hero
Convert to .mc style:
```javascript
// Current: .vmh (unique style)
// Upgrade: .mc .vmh (consistent with other cards)
```

#### B. Stats Page  
Add consistent header and layout:
```javascript
// Add: vhead() with same structure
// Add: tabs() for switching
// Keep: Podium and bars (they're good!)
```

#### C. Empty States
Standardize across all pages:
```javascript
// Same idle card design everywhere
// Same tennis ball animation
// Same CTA buttons
```

### Phase 3: UI/UX Upgrades 🚀

#### 1. Add Breadcrumbs Everywhere
```javascript
// Currently only match() has breadcrumb
// Add to all pages for navigation
```

#### 2. Consistent Page Headers
```javascript
// All pages use vhead() function
// Same structure: eyebrow, title, subtitle
```

#### 3. Better Loading States
```javascript
// Consistent skeleton loaders
// Same animation timing
// Grid-aware skeletons
```

#### 4. Smooth Transitions
```javascript
// Add staggered animations (.stg class)
// Same entrance timing
// No jarring changes
```

### Phase 4: Polish 💎

#### 1. Better Empty States
- Add helpful messages
- Add navigation suggestions
- Add illustrations

#### 2. Micro-interactions
- Hover effects on all cards
- Focus states for accessibility
- Loading indicators

#### 3. Typography Consistency
- Same font sizes across pages
- Same color hierarchy
- Same spacing

## Implementation
