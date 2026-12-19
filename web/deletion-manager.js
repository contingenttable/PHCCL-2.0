/**
 * Deletion Manager - Permanent deletion with tombstones
 * Prevents deleted matches/teams/fixtures from reappearing after:
 * - Page refresh
 * - Login/logout
 * - Sync from Supabase
 * - Backup restoration
 */

import {S, persist} from './state.js';
import {queueOperation, isDeleted, OPS} from './sync-manager.js';
import {isAdmin, loggedIn} from './cloud.js';

/**
 * Delete a match permanently (soft delete with tombstone)
 */
export async function deleteMatch(matchId, reason = '') {
  if (!matchId) throw new Error('Match ID required');
  
  // Find match
  const matchIdx = S.db.matches.findIndex(m => m.id === matchId);
  if (matchIdx === -1) {
    throw new Error('Match not found');
  }
  
  const match = S.db.matches[matchIdx];
  
  // Remove from local state
  S.db.matches.splice(matchIdx, 1);
  
  // Add to audit log
  S.db.audit.push({
    type: 'match_deleted',
    matchId,
    matchTitle: `${match.a?.name || 'Team A'} vs ${match.b?.name || 'Team B'}`,
    reason,
    at: new Date().toISOString(),
    by: loggedIn() ? 'user' : 'local'
  });
  
  // Persist locally
  persist();
  
  // Queue for server sync
  if (loggedIn()) {
    await queueOperation(OPS.DELETE, 'match', matchId);
  }
  
  return true;
}

/**
 * Delete multiple matches at once
 */
export async function deleteMatches(matchIds, reason = '') {
  if (!Array.isArray(matchIds) || matchIds.length === 0) {
    throw new Error('Match IDs array required');
  }
  
  const deleted = [];
  const failed = [];
  
  for (const id of matchIds) {
    try {
      await deleteMatch(id, reason);
      deleted.push(id);
    } catch (err) {
      failed.push({id, error: String(err.message || err)});
    }
  }
  
  return {deleted, failed};
}

/**
 * Restore a deleted match (admin only)
 */
export async function restoreMatch(matchId) {
  if (!isAdmin()) {
    throw new Error('Only admins can restore matches');
  }
  
  // This requires fetching from server
  if (!loggedIn()) {
    throw new Error('Must be logged in to restore');
  }
  
  // Queue restore operation
  await queueOperation(OPS.RESTORE, 'match', matchId);
  
  return true;
}

/**
 * Delete a team and all its matches
 */
export async function deleteTeam(teamId, reason = '', options = {}) {
  if (!teamId) throw new Error('Team ID required');
  
  const {deleteMatches: shouldDeleteMatches = false} = options;
  
  // Find team
  const teamIdx = S.db.teams.findIndex(t => t.id === teamId);
  if (teamIdx === -1) {
    throw new Error('Team not found');
  }
  
  const team = S.db.teams[teamIdx];
  
  // Find matches involving this team
  const teamMatches = S.db.matches.filter(m => 
    m.a?.id === teamId || m.b?.id === teamId
  );
  
  if (teamMatches.length > 0 && !shouldDeleteMatches) {
    throw new Error(
      `Team has ${teamMatches.length} match(es). ` +
      `Set deleteMatches: true to delete them too.`
    );
  }
  
  // Delete matches if requested
  if (shouldDeleteMatches) {
    for (const match of teamMatches) {
      await deleteMatch(match.id, `Team "${team.name}" deleted`);
    }
  }
  
  // Remove team
  S.db.teams.splice(teamIdx, 1);
  
  // Remove players from this team
  S.db.players = S.db.players.filter(p => p.teamId !== teamId);
  
  // Add to audit
  S.db.audit.push({
    type: 'team_deleted',
    teamId,
    teamName: team.name,
    matchesDeleted: shouldDeleteMatches ? teamMatches.length : 0,
    reason,
    at: new Date().toISOString(),
    by: loggedIn() ? 'user' : 'local'
  });
  
  persist();
  
  return true;
}

/**
 * Delete a fixture
 */
export async function deleteFixture(fixtureId, reason = '') {
  if (!fixtureId) throw new Error('Fixture ID required');
  
  const fixtureIdx = S.db.fixtures?.findIndex(f => f.id === fixtureId);
  if (fixtureIdx === -1 || !S.db.fixtures) {
    throw new Error('Fixture not found');
  }
  
  const fixture = S.db.fixtures[fixtureIdx];
  
  // Remove fixture
  S.db.fixtures.splice(fixtureIdx, 1);
  
  // Add to audit
  S.db.audit.push({
    type: 'fixture_deleted',
    fixtureId,
    fixtureLabel: fixture.label || fixture.id,
    reason,
    at: new Date().toISOString(),
    by: loggedIn() ? 'user' : 'local'
  });
  
  persist();
  
  return true;
}

/**
 * Filter deleted items from server response
 * Call this after fetching from Supabase to prevent zombies
 */
export function filterServerMatches(matches) {
  if (!matches || !Array.isArray(matches)) return matches;
  
  return matches.filter(match => !isDeleted(match.id));
}

/**
 * Clean up orphaned data
 * - Players without teams
 * - Fixtures without teams
 * - Audit entries older than 90 days (optional)
 */
export function cleanupOrphans(options = {}) {
  const {removeOldAudit = false, auditDays = 90} = options;
  
  let cleaned = {
    players: 0,
    fixtures: 0,
    audit: 0
  };
  
  // Remove players without teams
  const teamIds = new Set(S.db.teams.map(t => t.id));
  const beforePlayers = S.db.players.length;
  S.db.players = S.db.players.filter(p => teamIds.has(p.teamId));
  cleaned.players = beforePlayers - S.db.players.length;
  
  // Remove fixtures referencing deleted teams
  if (S.db.fixtures) {
    const beforeFixtures = S.db.fixtures.length;
    S.db.fixtures = S.db.fixtures.filter(f => {
      // Keep if both teams exist
      return (!f.teamA || teamIds.has(f.teamA)) && 
             (!f.teamB || teamIds.has(f.teamB));
    });
    cleaned.fixtures = beforeFixtures - S.db.fixtures.length;
  }
  
  // Remove old audit entries
  if (removeOldAudit && S.db.audit) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - auditDays);
    const cutoffStr = cutoff.toISOString();
    
    const beforeAudit = S.db.audit.length;
    S.db.audit = S.db.audit.filter(entry => {
      return !entry.at || entry.at > cutoffStr;
    });
    cleaned.audit = beforeAudit - S.db.audit.length;
  }
  
  if (cleaned.players > 0 || cleaned.fixtures > 0 || cleaned.audit > 0) {
    persist();
  }
  
  return cleaned;
}

/**
 * Archive old matches instead of deleting
 * Moves matches to an archive array for historical reference
 */
export function archiveMatch(matchId, reason = '') {
  const matchIdx = S.db.matches.findIndex(m => m.id === matchId);
  if (matchIdx === -1) {
    throw new Error('Match not found');
  }
  
  const match = S.db.matches[matchIdx];
  
  // Initialize archive if needed
  S.db.archive ??= [];
  
  // Add archive metadata
  match._archived = {
    at: new Date().toISOString(),
    reason,
    by: loggedIn() ? 'user' : 'local'
  };
  
  // Move to archive
  S.db.archive.push(match);
  S.db.matches.splice(matchIdx, 1);
  
  persist();
  
  return true;
}

/**
 * Restore from archive
 */
export function unarchiveMatch(matchId) {
  if (!S.db.archive) {
    throw new Error('No archived matches');
  }
  
  const archiveIdx = S.db.archive.findIndex(m => m.id === matchId);
  if (archiveIdx === -1) {
    throw new Error('Match not in archive');
  }
  
  const match = S.db.archive[archiveIdx];
  
  // Remove archive metadata
  delete match._archived;
  
  // Restore to active matches
  S.db.matches.push(match);
  S.db.archive.splice(archiveIdx, 1);
  
  persist();
  
  return true;
}

/**
 * Get deletion statistics
 */
export function getDeletionStats() {
  const audit = S.db.audit || [];
  
  const deleted = {
    matches: audit.filter(e => e.type === 'match_deleted').length,
    teams: audit.filter(e => e.type === 'team_deleted').length,
    fixtures: audit.filter(e => e.type === 'fixture_deleted').length
  };
  
  const archived = S.db.archive?.length || 0;
  
  return {
    deleted,
    archived,
    totalAuditEntries: audit.length
  };
}
