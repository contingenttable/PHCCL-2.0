# Integration Guide - Sync Manager & Deletion System

**How to integrate the new sync and deletion managers into existing PHCCL code**

---

## 🎯 Overview

New files created:
- `web/sync-manager.js` - Handles offline sync with tombstones
- `web/deletion-manager.js` - Safe deletion with audit trail
- `supabase/migrations/100_fresh_start.sql` - Simplified database schema

This guide shows how to integrate them into your existing code.

---

## 📦 Step 1: Import Modules

### In cloud.js (Existing File)

Add sync manager import at the top:

```javascript
// web/cloud.js
import {queueOperation, OPS, processQueue, getSyncState} from './sync-manager.js';
```

### In views.js (Match Management)

Add deletion manager:

```javascript
// web/views.js
import {deleteMatch, deleteMatches, deleteTeam, getDeletionStats} from './deletion-manager.js';
import {getSyncState, retryFailed} from './sync-manager.js';
```

---

## 🔄 Step 2: Update publish() Function

Replace the existing `publish()` in `cloud.js`:

```javascript
// web/cloud.js (UPDATE THIS)

export async function publish(m, db, project) {
  if (!m) throw Error('Match required');
  if (!/^[0-9a-f-]{36}$/i.test(m.id)) throw Error('Match identifier incompatible with online publishing');
  if (!await ensureAuthUser()) throw Error('Scorer sign-in required');
  if (!isScorerRole()) throw Error('Your account is not a scorer — ask an admin to grant the Scorer role');
  
  const snapshot = buildSnapshot(m, db, project);
  
  // NEW: Use sync manager instead of direct API call
  const {queueOperation, OPS} = await import('./sync-manager.js');
  
  try {
    // Queue the publish operation
    await queueOperation(OPS.PUBLISH, 'match', m.id, snapshot);
    
    // If online, process immediately
    if (navigator.onLine) {
      const {processQueue} = await import('./sync-manager.js');
      await processQueue();
    }
    
    return true;
  } catch (err) {
    throw Error('Failed to queue publish: ' + (err.message || err));
  }
}
```

---

## 🗑️ Step 3: Add Delete Match Function

In your UI code (views.js or wherever delete buttons are):

```javascript
// web/views.js (ADD THIS)

async function handleDeleteMatch(matchId) {
  if (!confirm('Delete this match permanently? This cannot be undone.')) {
    return;
  }
  
  const reason = prompt('Reason for deletion (optional):') || 'No reason provided';
  
  try {
    const {deleteMatch} = await import('./deletion-manager.js');
    await deleteMatch(matchId, reason);
    
    // Update UI
    toast('Match deleted successfully', 'success');
    
    // Refresh match list
    renderMatches();
    
  } catch (err) {
    toast('Failed to delete: ' + err.message, 'error');
  }
}
```

---

## 📊 Step 4: Add Sync Status UI

Add sync status indicator to your UI:

```javascript
// web/views.js (ADD THIS)

function renderSyncStatus() {
  const {getSyncState} = await import('./sync-manager.js');
  const state = getSyncState();
  
  const statusIcons = {
    offline: '📴',
    idle: '✅',
    pending: '⏳',
    syncing: '🔄',
    error: '❌',
    conflict: '⚠️'
  };
  
  const statusColors = {
    offline: '#999',
    idle: '#28a745',
    pending: '#ffc107',
    syncing: '#17a2b8',
    error: '#dc3545',
    conflict: '#fd7e14'
  };
  
  return `
    <div class="sync-status" style="background: ${statusColors[state.state]}">
      <span class="sync-icon">${statusIcons[state.state]}</span>
      <span class="sync-text">${state.state.toUpperCase()}</span>
      ${state.pendingOps > 0 ? `<span class="sync-count">${state.pendingOps}</span>` : ''}
      ${state.error ? `<span class="sync-error" title="${state.error}">⚠️</span>` : ''}
      ${state.lastSync > 0 ? `<span class="sync-time">${formatTime(state.lastSync)}</span>` : ''}
    </div>
  `;
}

// Add to your main UI render
function renderHeader() {
  return `
    <header>
      <h1>PHCCL Live</h1>
      ${renderSyncStatus()}
    </header>
  `;
}
```

---

## 🎨 Step 5: Add CSS for Sync Status

```css
/* web/styles.css or premium.css (ADD THIS) */

.sync-status {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 20px;
  color: white;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.5px;
  transition: all 0.3s ease;
}

.sync-icon {
  font-size: 16px;
  animation: sync-pulse 2s ease-in-out infinite;
}

.sync-count {
  background: rgba(255,255,255,0.3);
  padding: 2px 6px;
  border-radius: 10px;
  font-size: 11px;
}

.sync-error {
  cursor: help;
}

.sync-time {
  opacity: 0.8;
  font-size: 11px;
}

@keyframes sync-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

/* Stop animation when idle */
.sync-status[data-state="idle"] .sync-icon {
  animation: none;
}
```

---

## 🔄 Step 6: Update state.js load() Function

Filter out deleted items on load:

```javascript
// web/state.js (UPDATE THIS)

export function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    S.db = migrateDb(JSON.parse(raw || 'null') || blank());
    
    // NEW: Filter out tombstoned items
    import('./sync-manager.js').then(({filterDeleted}) => {
      S.db.matches = filterDeleted(S.db.matches);
    });
    
  } catch {
    S.db = blank();
    if (raw) {
      try { 
        localStorage.setItem(KEY + '-corrupt-' + Date.now(), raw); 
      } catch {}
      S.loadError = 'Saved league data on this device could not be read...';
    }
  }
  
  S.db.audit ??= [];
  S.db.releases ??= [];
  S.db.fixtures ??= [];
  S.db.tournaments ??= [];
  S.db.updatedAt ??= '';
  S.selected = S.db.matches.at(-1)?.id || '';
}
```

---

## 🔔 Step 7: Listen to Sync State Changes

Add reactive UI updates:

```javascript
// web/app.js or main entry point (ADD THIS)

import {onSyncStateChange, initSync} from './sync-manager.js';

// Initialize sync on app start
await initSync();

// Listen for state changes
onSyncStateChange((state) => {
  console.log('Sync state changed:', state);
  
  // Update UI
  updateSyncStatusUI(state);
  
  // Show toast on errors
  if (state.state === 'error') {
    toast(`Sync error: ${state.error}`, 'error');
  }
  
  // Show success on completion
  if (state.state === 'idle' && state.lastSync > Date.now() - 5000) {
    toast('All changes synced ✓', 'success');
  }
});
```

---

## 🛠️ Step 8: Add Admin Functions

### Super Admin Dashboard

```javascript
// web/views.js or admin-ui.js (ADD THIS)

function renderAdminDashboard() {
  const {getDeletionStats} = await import('./deletion-manager.js');
  const stats = getDeletionStats();
  const {getQueueSummary} = await import('./sync-manager.js');
  const queue = getQueueSummary();
  
  return `
    <div class="admin-dashboard">
      <h2>Super Admin Dashboard</h2>
      
      <div class="stats-grid">
        <div class="stat-card">
          <h3>Deletion Stats</h3>
          <p>Matches deleted: ${stats.deleted.matches}</p>
          <p>Teams deleted: ${stats.deleted.teams}</p>
          <p>Fixtures deleted: ${stats.deleted.fixtures}</p>
          <p>Archived: ${stats.archived}</p>
        </div>
        
        <div class="stat-card">
          <h3>Sync Queue</h3>
          <p>Pending: ${queue.pending}</p>
          <p>Failed: ${queue.failed}</p>
          <p>Completed: ${queue.completed}</p>
          <p>Total: ${queue.total}</p>
        </div>
      </div>
      
      ${queue.failed > 0 ? `
        <button onclick="retryFailedSync()" class="btn-warning">
          Retry Failed Operations
        </button>
      ` : ''}
    </div>
  `;
}

async function retryFailedSync() {
  const {retryFailed} = await import('./sync-manager.js');
  await retryFailed();
  toast('Retrying failed operations...', 'info');
}
```

---

## 🧹 Step 9: Add Cleanup Utilities

### Orphan Cleanup

```javascript
// web/views.js (ADD THIS)

async function cleanupDatabase() {
  if (!confirm('Clean up orphaned data? (players without teams, old audit logs)')) {
    return;
  }
  
  const {cleanupOrphans} = await import('./deletion-manager.js');
  
  const stats = cleanupOrphans({
    removeOldAudit: true,
    auditDays: 90
  });
  
  toast(`Cleaned up: ${stats.players} players, ${stats.fixtures} fixtures, ${stats.audit} audit entries`, 'success');
}
```

### Queue Cleanup

```javascript
// web/views.js (ADD THIS)

async function cleanupSyncQueue() {
  const {cleanupQueue} = await import('./sync-manager.js');
  await cleanupQueue();
  toast('Sync queue cleaned up', 'success');
}
```

---

## 📱 Step 10: Handle Offline/Online Events

Update network status handling:

```javascript
// web/app.js (UPDATE THIS)

window.addEventListener('online', async () => {
  console.log('Network online - processing sync queue');
  
  const {processQueue, getSyncState} = await import('./sync-manager.js');
  const state = getSyncState();
  
  if (state.pendingOps > 0) {
    toast('Back online - syncing changes...', 'info');
    await processQueue();
  }
});

window.addEventListener('offline', () => {
  console.log('Network offline - operations will be queued');
  toast('Offline mode - changes will sync when reconnected', 'warning');
});
```

---

## 🧪 Step 11: Test Integration

### Manual Testing Checklist

1. **Test Deletion**
   ```
   ✓ Delete a match
   ✓ Refresh page
   ✓ Match should NOT reappear
   ✓ Check audit log has entry
   ```

2. **Test Offline Sync**
   ```
   ✓ Go offline (network tab in DevTools)
   ✓ Score a ball
   ✓ Check sync status shows "PENDING"
   ✓ Go online
   ✓ Sync should auto-trigger
   ✓ Status should change to "IDLE"
   ```

3. **Test Multi-Device**
   ```
   ✓ Open app on Device A
   ✓ Open app on Device B (same account)
   ✓ Delete match on Device A
   ✓ Refresh Device B
   ✓ Match should be gone on B too
   ```

4. **Test Error Handling**
   ```
   ✓ Logout
   ✓ Try to publish match
   ✓ Should queue for later
   ✓ Login
   ✓ Should auto-sync
   ```

---

## 🔧 Troubleshooting Integration

### "Module not found"
```javascript
// Make sure imports use correct paths
import {queueOperation} from './sync-manager.js';  // ✓ Correct
import {queueOperation} from '../sync-manager.js'; // ✗ Wrong path
```

### "Function is not defined"
```javascript
// Make sure to await dynamic imports
const {deleteMatch} = await import('./deletion-manager.js');
deleteMatch(id);  // ✓ Works

import('./deletion-manager.js');
deleteMatch(id);  // ✗ undefined
```

### State not updating
```javascript
// Make sure to call notifyListeners after state changes
// (Already handled in sync-manager, just for reference)
syncState.pendingOps++;
notifyListeners();  // This triggers UI updates
```

---

## 📚 API Reference

### sync-manager.js

```javascript
// Initialize
await initSync();

// Queue operations
await queueOperation(OPS.PUBLISH, 'match', matchId, data);
await queueOperation(OPS.DELETE, 'match', matchId);
await queueOperation(OPS.RESTORE, 'match', matchId);

// Process queue
await processQueue();

// Get state
const state = getSyncState();
// Returns: {state, lastSync, pendingOps, error, conflicts}

// Listen to changes
onSyncStateChange((state) => { /* ... */ });

// Check if deleted
const deleted = isDeleted(matchId);

// Filter deleted items
const activeMatches = filterDeleted(allMatches);

// Cleanup
await cleanupQueue();
await retryFailed();

// Get summary
const summary = getQueueSummary();
// Returns: {total, pending, failed, completed}
```

### deletion-manager.js

```javascript
// Delete match
await deleteMatch(matchId, reason);

// Delete multiple
const result = await deleteMatches([id1, id2, id3], reason);
// Returns: {deleted: [...], failed: [...]}

// Delete team
await deleteTeam(teamId, reason, {deleteMatches: true});

// Delete fixture
await deleteFixture(fixtureId, reason);

// Restore (admin only)
await restoreMatch(matchId);

// Filter server response
const activeMatches = filterServerMatches(serverMatches);

// Cleanup orphans
const stats = cleanupOrphans({removeOldAudit: true, auditDays: 90});
// Returns: {players, fixtures, audit}

// Archive (instead of delete)
archiveMatch(matchId, reason);
unarchiveMatch(matchId);

// Statistics
const stats = getDeletionStats();
// Returns: {deleted: {matches, teams, fixtures}, archived, totalAuditEntries}
```

---

## ✅ Integration Complete

After following this guide:

✅ Sync manager integrated into publish flow  
✅ Deletion manager integrated into UI  
✅ Sync status indicator showing  
✅ Offline operations queued  
✅ Tombstones prevent zombies  
✅ Admin dashboard showing stats  
✅ Error handling in place  
✅ Tests passing  

**Next:** Deploy to Supabase following `FRESH-START-GUIDE.md`
