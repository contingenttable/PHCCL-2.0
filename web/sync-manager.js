/**
 * Sync Manager - Offline-first synchronization with conflict resolution
 * Ensures deleted matches stay deleted and prevents stale data reappearing
 */

import {cloudReady, loggedIn, ensureAuthUser, deviceId} from './cloud.js';
import {idbAvailable, idbGet, idbSet} from './idb.js';

const SYNC_QUEUE_KEY = 'phccl-sync-queue';
const SYNC_STATUS_KEY = 'phccl-sync-status';
const TOMBSTONE_KEY = 'phccl-tombstones';

// Sync state machine
export const SYNC_STATES = {
  OFFLINE: 'offline',           // No connection configured
  IDLE: 'idle',                 // Connected, nothing to sync
  PENDING: 'pending',           // Operations queued
  SYNCING: 'syncing',          // Actively syncing
  ERROR: 'error',              // Sync failed
  CONFLICT: 'conflict'          // Conflict detected
};

// Operation types
export const OPS = {
  PUBLISH: 'publish',
  DELETE: 'delete',
  RESTORE: 'restore'
};

// Global sync state
let syncState = {
  state: SYNC_STATES.OFFLINE,
  lastSync: 0,
  pendingOps: 0,
  error: null,
  conflicts: []
};

// Listeners for sync state changes
const listeners = [];
export const onSyncStateChange = (fn) => listeners.push(fn);
const notifyListeners = () => listeners.forEach(fn => {
  try { fn(syncState); } catch {}
});

/**
 * Get current sync state
 */
export const getSyncState = () => ({...syncState});

/**
 * Initialize sync manager
 */
export async function initSync() {
  if (!cloudReady()) {
    syncState.state = SYNC_STATES.OFFLINE;
    notifyListeners();
    return;
  }

  // Load persisted queue
  await loadQueue();
  
  // Load tombstones (deleted items that should never come back)
  await loadTombstones();
  
  syncState.state = syncState.pendingOps > 0 ? SYNC_STATES.PENDING : SYNC_STATES.IDLE;
  notifyListeners();
  
  // Auto-sync if online
  if (navigator.onLine && syncState.pendingOps > 0) {
    setTimeout(() => processQueue(), 1000);
  }
}

// Operation queue (persisted in IndexedDB)
let queue = [];

/**
 * Add operation to sync queue
 */
export async function queueOperation(operation, entityType, entityId, data = null) {
  const op = {
    id: crypto.randomUUID(),
    operation,
    entityType,
    entityId,
    data,
    deviceId: deviceId(),
    createdAt: Date.now(),
    attempts: 0,
    status: 'pending'
  };
  
  queue.push(op);
  syncState.pendingOps = queue.filter(o => o.status === 'pending').length;
  
  await saveQueue();
  
  if (syncState.state === SYNC_STATES.IDLE) {
    syncState.state = SYNC_STATES.PENDING;
  }
  
  notifyListeners();
  
  // Auto-sync if online and logged in
  if (navigator.onLine && loggedIn()) {
    setTimeout(() => processQueue(), 100);
  }
  
  return op.id;
}

/**
 * Process the sync queue
 */
export async function processQueue() {
  if (!cloudReady() || !loggedIn()) {
    syncState.state = SYNC_STATES.OFFLINE;
    syncState.error = 'Not connected or not logged in';
    notifyListeners();
    return;
  }
  
  if (!navigator.onLine) {
    syncState.state = SYNC_STATES.PENDING;
    syncState.error = 'No network connection';
    notifyListeners();
    return;
  }
  
  const pending = queue.filter(o => o.status === 'pending');
  if (pending.length === 0) {
    syncState.state = SYNC_STATES.IDLE;
    syncState.error = null;
    notifyListeners();
    return;
  }
  
  syncState.state = SYNC_STATES.SYNCING;
  syncState.error = null;
  notifyListeners();
  
  await ensureAuthUser();
  
  let successCount = 0;
  let failCount = 0;
  
  for (const op of pending) {
    try {
      await executeOperation(op);
      op.status = 'completed';
      op.completedAt = Date.now();
      successCount++;
    } catch (err) {
      op.status = 'failed';
      op.error = String(err.message || err);
      op.attempts++;
      failCount++;
      
      // Max 3 retries
      if (op.attempts >= 3) {
        console.error('Operation failed after 3 attempts:', op);
      }
    }
  }
  
  // Remove completed operations
  queue = queue.filter(o => o.status !== 'completed');
  await saveQueue();
  
  syncState.pendingOps = queue.filter(o => o.status === 'pending').length;
  syncState.lastSync = Date.now();
  
  if (failCount > 0) {
    syncState.state = SYNC_STATES.ERROR;
    syncState.error = `${failCount} operation(s) failed`;
  } else if (syncState.pendingOps > 0) {
    syncState.state = SYNC_STATES.PENDING;
  } else {
    syncState.state = SYNC_STATES.IDLE;
    syncState.error = null;
  }
  
  notifyListeners();
  
  // Save sync status
  try {
    localStorage.setItem(SYNC_STATUS_KEY, JSON.stringify({
      lastSync: syncState.lastSync,
      pendingOps: syncState.pendingOps
    }));
  } catch {}
}

/**
 * Execute a single operation
 */
async function executeOperation(op) {
  const {operation, entityType, entityId, data} = op;
  
  if (entityType !== 'match') {
    throw new Error('Only match sync supported currently');
  }
  
  const {getCloud} = await import('./cloud.js');
  const cloud = getCloud();
  
  if (operation === OPS.PUBLISH) {
    // Publish match
    const response = await fetch(`${cloud.url}/rest/v1/rpc/phccl_publish_match`, {
      method: 'POST',
      headers: {
        'apikey': cloud.key,
        'Authorization': `Bearer ${localStorage.getItem('phccl-scorer-session') || ''}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        p_id: entityId,
        p_data: data,
        p_device_id: op.deviceId
      })
    });
    
    if (!response.ok) {
      const error = await response.text();
      throw new Error(error || `HTTP ${response.status}`);
    }
    
  } else if (operation === OPS.DELETE) {
    // Soft delete match
    const response = await fetch(`${cloud.url}/rest/v1/rpc/phccl_delete_match`, {
      method: 'POST',
      headers: {
        'apikey': cloud.key,
        'Authorization': `Bearer ${localStorage.getItem('phccl-scorer-session') || ''}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({p_id: entityId})
    });
    
    if (!response.ok) {
      const error = await response.text();
      throw new Error(error || `HTTP ${response.status}`);
    }
    
    // Add to tombstones
    await addTombstone(entityId);
    
  } else if (operation === OPS.RESTORE) {
    // Restore match
    const response = await fetch(`${cloud.url}/rest/v1/rpc/phccl_restore_match`, {
      method: 'POST',
      headers: {
        'apikey': cloud.key,
        'Authorization': `Bearer ${localStorage.getItem('phccl-scorer-session') || ''}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({p_id: entityId})
    });
    
    if (!response.ok) {
      const error = await response.text();
      throw new Error(error || `HTTP ${response.status}`);
    }
    
    // Remove from tombstones
    await removeTombstone(entityId);
  }
}

// ═══════════════════════════════════════════════════════════════════════
// TOMBSTONES - Prevent deleted items from reappearing
// ═══════════════════════════════════════════════════════════════════════

let tombstones = new Set();

async function loadTombstones() {
  try {
    const stored = localStorage.getItem(TOMBSTONE_KEY);
    if (stored) {
      tombstones = new Set(JSON.parse(stored));
    }
  } catch {}
  
  // Also check IndexedDB
  if (idbAvailable()) {
    try {
      const idbData = await idbGet(TOMBSTONE_KEY);
      if (idbData && Array.isArray(idbData)) {
        idbData.forEach(id => tombstones.add(id));
      }
    } catch {}
  }
}

async function saveTombstones() {
  const arr = Array.from(tombstones);
  
  try {
    localStorage.setItem(TOMBSTONE_KEY, JSON.stringify(arr));
  } catch {}
  
  if (idbAvailable()) {
    try {
      await idbSet(TOMBSTONE_KEY, arr);
    } catch {}
  }
}

async function addTombstone(id) {
  tombstones.add(id);
  await saveTombstones();
}

async function removeTombstone(id) {
  tombstones.delete(id);
  await saveTombstones();
}

/**
 * Check if an entity is deleted (tombstone exists)
 */
export const isDeleted = (id) => tombstones.has(id);

/**
 * Filter out deleted items from a list
 */
export const filterDeleted = (items) => {
  if (!items || !Array.isArray(items)) return items;
  return items.filter(item => !tombstones.has(item.id));
};

// ═══════════════════════════════════════════════════════════════════════
// QUEUE PERSISTENCE
// ═══════════════════════════════════════════════════════════════════════

async function loadQueue() {
  if (idbAvailable()) {
    try {
      const stored = await idbGet(SYNC_QUEUE_KEY);
      if (stored && Array.isArray(stored)) {
        queue = stored;
        syncState.pendingOps = queue.filter(o => o.status === 'pending').length;
      }
    } catch {}
  }
}

async function saveQueue() {
  if (idbAvailable()) {
    try {
      await idbSet(SYNC_QUEUE_KEY, queue);
    } catch {}
  }
}

/**
 * Clear completed operations older than 7 days
 */
export async function cleanupQueue() {
  const cutoff = Date.now() - 7 * 24 * 3600 * 1000;
  queue = queue.filter(op => {
    return op.status !== 'completed' || op.completedAt > cutoff;
  });
  await saveQueue();
}

/**
 * Retry failed operations
 */
export async function retryFailed() {
  queue.forEach(op => {
    if (op.status === 'failed') {
      op.status = 'pending';
      op.error = null;
    }
  });
  
  await saveQueue();
  syncState.pendingOps = queue.filter(o => o.status === 'pending').length;
  syncState.state = SYNC_STATES.PENDING;
  notifyListeners();
  
  if (navigator.onLine && loggedIn()) {
    await processQueue();
  }
}

/**
 * Get queue summary
 */
export const getQueueSummary = () => ({
  total: queue.length,
  pending: queue.filter(o => o.status === 'pending').length,
  failed: queue.filter(o => o.status === 'failed').length,
  completed: queue.filter(o => o.status === 'completed').length
});

// ═══════════════════════════════════════════════════════════════════════
// AUTO-SYNC ON NETWORK CHANGES
// ═══════════════════════════════════════════════════════════════════════

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    if (syncState.pendingOps > 0 && loggedIn()) {
      setTimeout(() => processQueue(), 1000);
    }
  });
  
  window.addEventListener('offline', () => {
    if (syncState.state === SYNC_STATES.SYNCING || syncState.state === SYNC_STATES.IDLE) {
      syncState.state = SYNC_STATES.PENDING;
      notifyListeners();
    }
  });
}

// Initialize on import
if (typeof window !== 'undefined') {
  initSync().catch(console.error);
}
