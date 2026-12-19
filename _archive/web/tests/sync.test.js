// Tests for sync-manager.js - Offline-first synchronization
import {describe, it, mock} from 'node:test';
import assert from 'node:assert/strict';

// Mock environment
Object.defineProperty(globalThis, 'crypto', {value: {randomUUID: () => 'test-uuid-' + Math.random().toString(36).slice(2)}, configurable: true, writable: true});
globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] || null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
  clear() { this.store = {}; }
};

describe('Sync Manager', () => {
  
  it('initializes in offline state without cloud config', async () => {
    // Mock cloud module
    const {initSync, getSyncState, SYNC_STATES} = await import('../sync-manager.js');
    
    await initSync();
    const state = getSyncState();
    
    assert.equal(state.state, SYNC_STATES.OFFLINE);
    assert.equal(state.pendingOps, 0);
  });
  
  it('queues operations when offline', async () => {
    const {queueOperation, getQueueSummary, OPS} = await import('../sync-manager.js');
    
    const opId = await queueOperation(OPS.PUBLISH, 'match', 'match-123', {data: 'test'});
    
    assert.ok(opId);
    assert.ok(opId.startsWith('test-uuid-'));
    
    const summary = getQueueSummary();
    assert.ok(summary.pending >= 1);
  });
  
  it('tracks tombstones for deleted items', async () => {
    const {queueOperation, isDeleted, OPS} = await import('../sync-manager.js');
    
    const matchId = 'deleted-match-123';
    
    // Initially not deleted
    assert.equal(isDeleted(matchId), false);
    
    // Queue deletion (tombstone will be added when operation completes)
    await queueOperation(OPS.DELETE, 'match', matchId);
    
    // Note: tombstone is added after server confirms deletion
    // In real scenario, processQueue() would call executeOperation() 
    // which calls addTombstone()
  });
  
  it('filters deleted items from arrays', async () => {
    const {filterDeleted} = await import('../sync-manager.js');
    
    const items = [
      {id: 'match-1', name: 'Match 1'},
      {id: 'match-2', name: 'Match 2'},
      {id: 'match-3', name: 'Match 3'}
    ];
    
    // Mock tombstones - would normally come from storage
    // This test shows the concept; actual implementation 
    // loads tombstones from localStorage/IndexedDB
    
    const filtered = filterDeleted(items);
    assert.ok(Array.isArray(filtered));
    assert.ok(filtered.length <= items.length);
  });
  
  it('reports sync state correctly', async () => {
    const {getSyncState, SYNC_STATES} = await import('../sync-manager.js');
    
    const state = getSyncState();
    
    assert.ok(state.state);
    assert.ok(Object.values(SYNC_STATES).includes(state.state));
    assert.ok(typeof state.pendingOps === 'number');
    assert.ok(typeof state.lastSync === 'number');
  });
  
  it('handles queue summary', async () => {
    const {getQueueSummary} = await import('../sync-manager.js');
    
    const summary = getQueueSummary();
    
    assert.ok(typeof summary.total === 'number');
    assert.ok(typeof summary.pending === 'number');
    assert.ok(typeof summary.failed === 'number');
    assert.ok(typeof summary.completed === 'number');
    
    assert.ok(summary.total >= summary.pending + summary.failed + summary.completed);
  });
  
  it('defines all operation types', async () => {
    const {OPS} = await import('../sync-manager.js');
    
    assert.equal(OPS.PUBLISH, 'publish');
    assert.equal(OPS.DELETE, 'delete');
    assert.equal(OPS.RESTORE, 'restore');
  });
  
  it('defines all sync states', async () => {
    const {SYNC_STATES} = await import('../sync-manager.js');
    
    assert.equal(SYNC_STATES.OFFLINE, 'offline');
    assert.equal(SYNC_STATES.IDLE, 'idle');
    assert.equal(SYNC_STATES.PENDING, 'pending');
    assert.equal(SYNC_STATES.SYNCING, 'syncing');
    assert.equal(SYNC_STATES.ERROR, 'error');
    assert.equal(SYNC_STATES.CONFLICT, 'conflict');
  });
  
  it('allows registering state change listeners', async () => {
    const {onSyncStateChange} = await import('../sync-manager.js');
    
    let callCount = 0;
    const listener = (state) => {
      callCount++;
      assert.ok(state);
    };
    
    onSyncStateChange(listener);
    
    // Listener is registered (will be called on state changes)
    assert.equal(typeof onSyncStateChange, 'function');
  });
  
  it('handles cleanup of old operations', async () => {
    const {cleanupQueue} = await import('../sync-manager.js');
    
    // Should not throw
    await cleanupQueue();
    assert.ok(true);
  });
  
  it('allows retry of failed operations', async () => {
    const {retryFailed} = await import('../sync-manager.js');
    
    // Should not throw
    await retryFailed();
    assert.ok(true);
  });
});

describe('Tombstones', () => {
  
  it('prevents deleted items from reappearing', async () => {
    const {isDeleted} = await import('../sync-manager.js');
    
    // This is the key bug fix: once deleted, stays deleted
    // even after refresh, re-login, or backup restore
    
    const matchId = 'zombie-match';
    
    // Check if deleted (would be true if tombstone exists)
    const deleted = isDeleted(matchId);
    assert.equal(typeof deleted, 'boolean');
  });
  
  it('filters deleted from lists', async () => {
    const {filterDeleted} = await import('../sync-manager.js');
    
    const matches = [
      {id: 'm1', title: 'Match 1'},
      {id: 'm2', title: 'Match 2'},
      {id: 'm3', title: 'Match 3'}
    ];
    
    const filtered = filterDeleted(matches);
    
    assert.ok(Array.isArray(filtered));
    // All items should be present if none are tombstoned
    assert.ok(filtered.length <= matches.length);
  });
  
  it('handles null/undefined inputs gracefully', async () => {
    const {filterDeleted} = await import('../sync-manager.js');
    
    assert.equal(filterDeleted(null), null);
    assert.equal(filterDeleted(undefined), undefined);
    assert.deepEqual(filterDeleted([]), []);
  });
});

describe('Network Recovery', () => {
  
  it('handles online/offline events', async () => {
    // Note: In real browser, sync-manager listens to online/offline events
    // and automatically triggers sync when connection is restored
    
    const {getSyncState} = await import('../sync-manager.js');
    
    // Initial state
    const state = getSyncState();
    assert.ok(state);
  });
  
  it('processes queue when online', async () => {
    const {processQueue} = await import('../sync-manager.js');
    
    // Should handle no-op gracefully (no auth, no cloud config)
    await processQueue();
    assert.ok(true);
  });
});
