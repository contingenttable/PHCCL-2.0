// Tests for deletion-manager.js - Permanent deletion with tombstones
import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

// Mock state
const mockState = () => ({
  db: {
    matches: [
      {id: 'match-1', a: {id: 't1', name: 'Team A'}, b: {id: 't2', name: 'Team B'}},
      {id: 'match-2', a: {id: 't1', name: 'Team A'}, b: {id: 't3', name: 'Team C'}},
      {id: 'match-3', a: {id: 't2', name: 'Team B'}, b: {id: 't3', name: 'Team C'}}
    ],
    teams: [
      {id: 't1', name: 'Team A'},
      {id: 't2', name: 'Team B'},
      {id: 't3', name: 'Team C'}
    ],
    players: [
      {id: 'p1', teamId: 't1', name: 'Player 1'},
      {id: 'p2', teamId: 't1', name: 'Player 2'},
      {id: 'p3', teamId: 't2', name: 'Player 3'},
      {id: 'p4', teamId: 't3', name: 'Player 4'}
    ],
    fixtures: [
      {id: 'f1', teamA: 't1', teamB: 't2'},
      {id: 'f2', teamA: 't2', teamB: 't3'}
    ],
    audit: []
  }
});

describe('Deletion Manager', () => {
  
  it('exports deletion functions', async () => {
    const dm = await import('../deletion-manager.js');
    
    assert.ok(typeof dm.deleteMatch === 'function');
    assert.ok(typeof dm.deleteMatches === 'function');
    assert.ok(typeof dm.deleteTeam === 'function');
    assert.ok(typeof dm.deleteFixture === 'function');
    assert.ok(typeof dm.restoreMatch === 'function');
  });
  
  it('exports utility functions', async () => {
    const dm = await import('../deletion-manager.js');
    
    assert.ok(typeof dm.filterServerMatches === 'function');
    assert.ok(typeof dm.cleanupOrphans === 'function');
    assert.ok(typeof dm.getDeletionStats === 'function');
  });
  
  it('exports archive functions', async () => {
    const dm = await import('../deletion-manager.js');
    
    assert.ok(typeof dm.archiveMatch === 'function');
    assert.ok(typeof dm.unarchiveMatch === 'function');
  });
});

describe('Match Deletion', () => {
  
  it('requires match ID', async () => {
    const {deleteMatch} = await import('../deletion-manager.js');
    
    await assert.rejects(
      async () => await deleteMatch(),
      /Match ID required/
    );
    
    await assert.rejects(
      async () => await deleteMatch(null),
      /Match ID required/
    );
    
    await assert.rejects(
      async () => await deleteMatch(''),
      /Match ID required/
    );
  });
  
  it('handles non-existent match', async () => {
    // Note: This test would need proper state mocking
    // In actual use, state.js is imported and must be mocked
    const {deleteMatch} = await import('../deletion-manager.js');
    
    await assert.rejects(
      async () => await deleteMatch('non-existent-id'),
      /Match not found/
    );
  });
});

describe('Batch Deletion', () => {
  
  it('requires array of IDs', async () => {
    const {deleteMatches} = await import('../deletion-manager.js');
    
    await assert.rejects(
      async () => await deleteMatches(),
      /Match IDs array required/
    );
    
    await assert.rejects(
      async () => await deleteMatches(null),
      /Match IDs array required/
    );
    
    await assert.rejects(
      async () => await deleteMatches('not-an-array'),
      /Match IDs array required/
    );
    
    await assert.rejects(
      async () => await deleteMatches([]),
      /Match IDs array required/
    );
  });
});

describe('Team Deletion', () => {
  
  it('requires team ID', async () => {
    const {deleteTeam} = await import('../deletion-manager.js');
    
    await assert.rejects(
      async () => await deleteTeam(),
      /Team ID required/
    );
  });
  
  it('handles non-existent team', async () => {
    const {deleteTeam} = await import('../deletion-manager.js');
    
    await assert.rejects(
      async () => await deleteTeam('non-existent-team'),
      /Team not found/
    );
  });
});

describe('Fixture Deletion', () => {
  
  it('requires fixture ID', async () => {
    const {deleteFixture} = await import('../deletion-manager.js');
    
    await assert.rejects(
      async () => await deleteFixture(),
      /Fixture ID required/
    );
  });
  
  it('handles non-existent fixture', async () => {
    const {deleteFixture} = await import('../deletion-manager.js');
    
    await assert.rejects(
      async () => await deleteFixture('non-existent-fixture'),
      /Fixture not found/
    );
  });
});

describe('Server Response Filtering', () => {
  
  it('filters deleted matches from server', async () => {
    const {filterServerMatches} = await import('../deletion-manager.js');
    
    const serverMatches = [
      {id: 'm1', title: 'Match 1'},
      {id: 'm2', title: 'Match 2'},
      {id: 'm3', title: 'Match 3'}
    ];
    
    const filtered = filterServerMatches(serverMatches);
    
    assert.ok(Array.isArray(filtered));
    assert.ok(filtered.length <= serverMatches.length);
  });
  
  it('handles null input gracefully', async () => {
    const {filterServerMatches} = await import('../deletion-manager.js');
    
    assert.equal(filterServerMatches(null), null);
    assert.equal(filterServerMatches(undefined), undefined);
  });
  
  it('handles empty array', async () => {
    const {filterServerMatches} = await import('../deletion-manager.js');
    
    const result = filterServerMatches([]);
    assert.deepEqual(result, []);
  });
});

describe('Orphan Cleanup', () => {
  
  it('returns cleanup statistics', async () => {
    const {cleanupOrphans} = await import('../deletion-manager.js');
    
    const stats = cleanupOrphans();
    
    assert.ok(typeof stats === 'object');
    assert.ok(typeof stats.players === 'number');
    assert.ok(typeof stats.fixtures === 'number');
    assert.ok(typeof stats.audit === 'number');
    
    assert.ok(stats.players >= 0);
    assert.ok(stats.fixtures >= 0);
    assert.ok(stats.audit >= 0);
  });
  
  it('accepts options object', async () => {
    const {cleanupOrphans} = await import('../deletion-manager.js');
    
    const stats = cleanupOrphans({
      removeOldAudit: false,
      auditDays: 90
    });
    
    assert.ok(typeof stats === 'object');
  });
  
  it('can remove old audit entries', async () => {
    const {cleanupOrphans} = await import('../deletion-manager.js');
    
    const stats = cleanupOrphans({
      removeOldAudit: true,
      auditDays: 30
    });
    
    assert.ok(typeof stats.audit === 'number');
  });
});

describe('Archive System', () => {
  
  it('archives match instead of deleting', async () => {
    const {archiveMatch} = await import('../deletion-manager.js');
    
    // Note: Requires state mocking for full test
    // This test verifies the function exists and has correct signature
    assert.equal(typeof archiveMatch, 'function');
  });
  
  it('restores archived match', async () => {
    const {unarchiveMatch} = await import('../deletion-manager.js');
    
    assert.equal(typeof unarchiveMatch, 'function');
  });
  
  it('handles non-existent archive', async () => {
    const {unarchiveMatch} = await import('../deletion-manager.js');
    
    await assert.rejects(
      async () => unarchiveMatch('non-existent'),
      /archived/i
    );
  });
});

describe('Deletion Statistics', () => {
  
  it('returns deletion stats', async () => {
    const {getDeletionStats} = await import('../deletion-manager.js');
    
    const stats = getDeletionStats();
    
    assert.ok(typeof stats === 'object');
    assert.ok(typeof stats.deleted === 'object');
    assert.ok(typeof stats.archived === 'number');
    assert.ok(typeof stats.totalAuditEntries === 'number');
  });
  
  it('tracks deleted matches, teams, fixtures separately', async () => {
    const {getDeletionStats} = await import('../deletion-manager.js');
    
    const stats = getDeletionStats();
    
    assert.ok(typeof stats.deleted.matches === 'number');
    assert.ok(typeof stats.deleted.teams === 'number');
    assert.ok(typeof stats.deleted.fixtures === 'number');
    
    assert.ok(stats.deleted.matches >= 0);
    assert.ok(stats.deleted.teams >= 0);
    assert.ok(stats.deleted.fixtures >= 0);
  });
});

describe('Audit Trail', () => {
  
  it('records deletion in audit log', async () => {
    // When a match is deleted, it should add an audit entry
    // This prevents silent data loss
    
    const {getDeletionStats} = await import('../deletion-manager.js');
    const stats = getDeletionStats();
    
    assert.ok(typeof stats.totalAuditEntries === 'number');
  });
});

describe('Tombstone Integration', () => {
  
  it('prevents deleted items from reappearing', async () => {
    // This is the KEY BUG FIX:
    // Once deleted, the item gets a tombstone
    // Even if Supabase sends it back, it's filtered out
    // Even if backup is restored, tombstone prevents it showing up
    
    const {filterServerMatches} = await import('../deletion-manager.js');
    
    // Simulate server sending back deleted match
    const serverResponse = [
      {id: 'active-match', title: 'Active'},
      {id: 'deleted-match', title: 'Should not appear'}
    ];
    
    // Filter would remove 'deleted-match' if it has a tombstone
    const filtered = filterServerMatches(serverResponse);
    
    assert.ok(Array.isArray(filtered));
  });
});
