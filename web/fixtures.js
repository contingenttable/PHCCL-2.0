/* Automatic fixture generation with clash detection 
   Pure logic - generates round-robin, knockout brackets, and schedules */

import {uid} from './engine.js';

// Generate round-robin fixtures (each team plays every other team)
export function roundRobin(teamIds, homeAway = false) {
  const fixtures = [];
  const n = teamIds.length;
  
  if (n < 2) return fixtures;
  
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      fixtures.push({
        id: uid(),
        teamA: teamIds[i],
        teamB: teamIds[j],
        type: 'group'
      });
      
      // Add reverse fixture for home-away
      if (homeAway) {
        fixtures.push({
          id: uid(),
          teamA: teamIds[j],
          teamB: teamIds[i],
          type: 'group'
        });
      }
    }
  }
  
  return fixtures;
}

// Generate double round-robin (home and away)
export function doubleRoundRobin(teamIds) {
  return roundRobin(teamIds, true);
}

// Generate knockout bracket
export function knockoutBracket(teamIds, stage = 'quarter') {
  const fixtures = [];
  const n = teamIds.length;
  
  // Must be power of 2
  if (n < 2 || (n & (n - 1)) !== 0) {
    throw Error('Knockout requires a power-of-2 number of teams (2, 4, 8, 16)');
  }
  
  for (let i = 0; i < n; i += 2) {
    fixtures.push({
      id: uid(),
      teamA: teamIds[i],
      teamB: teamIds[i + 1],
      type: 'knockout',
      stage: stage,
      matchNumber: (i / 2) + 1
    });
  }
  
  return fixtures;
}

// Generate full tournament structure
export function generateTournament(config) {
  const {
    teamIds,
    format = 'round-robin', // 'round-robin', 'double-round-robin', 'groups-knockout'
    groupCount = 2,
    playoffsTeams = 4
  } = config;
  
  const fixtures = [];
  let groups = []; // Initialize at function level
  
  if (format === 'round-robin') {
    fixtures.push(...roundRobin(teamIds));
  } else if (format === 'double-round-robin') {
    fixtures.push(...doubleRoundRobin(teamIds));
  } else if (format === 'groups-knockout') {
    // Divide into groups
    const groupSize = Math.ceil(teamIds.length / groupCount);
    
    for (let i = 0; i < groupCount; i++) {
      const start = i * groupSize;
      const end = Math.min(start + groupSize, teamIds.length);
      const groupTeams = teamIds.slice(start, end);
      
      if (groupTeams.length >= 2) {
        const grp = {
          id: uid(),
          name: `Group ${String.fromCharCode(65 + i)}`, // A, B, C...
          teamIds: groupTeams
        };
        groups.push(grp);
        
        // Generate fixtures for this group
        const groupFixtures = roundRobin(groupTeams);
        groupFixtures.forEach(f => {
          f.groupId = grp.id;
          f.groupName = grp.name;
        });
        
        fixtures.push(...groupFixtures);
      }
    }
    
    // Add playoff placeholders (to be filled after group stage)
    if (playoffsTeams >= 2) {
      const stage = playoffsTeams === 2 ? 'final' : 
                    playoffsTeams === 4 ? 'semi' : 'quarter';
      
      for (let i = 0; i < playoffsTeams; i += 2) {
        fixtures.push({
          id: uid(),
          teamA: null, // TBD
          teamB: null, // TBD
          type: 'knockout',
          stage: stage,
          matchNumber: (i / 2) + 1,
          qualifier: `${stage}-${(i / 2) + 1}`
        });
      }
    }
  }
  
  return { fixtures, groups: format === 'groups-knockout' ? groups : [] };
}

// Assign venues and time slots
export function scheduleFixtures(fixtures, config) {
  const {
    venues = [],
    startDate = new Date(),
    matchesPerDay = 2,
    matchDuration = 4, // hours
    gapBetweenMatches = 1, // hours
    restDays = 0 // days between matches for same team
  } = config;
  
  if (!venues.length) {
    throw Error('At least one venue is required');
  }
  
  const result = []; // Fixed: was conflicting with local variable 'scheduled'
  const teamLastMatch = new Map(); // Track when each team last played
  let currentDate = new Date(startDate);
  let matchesToday = 0;
  let venueIndex = 0;
  let currentTime = new Date(currentDate);
  currentTime.setHours(10, 0, 0, 0); // Start at 10 AM
  
  for (const fixture of fixtures) {
    let isScheduled = false; // Fixed: renamed to avoid confusion
    let attempts = 0;
    
    while (!isScheduled && attempts < 100) {
      const teamALast = teamLastMatch.get(fixture.teamA);
      const teamBLast = teamLastMatch.get(fixture.teamB);
      
      // Check rest days
      const canPlay = (!teamALast || daysDiff(teamALast, currentDate) >= restDays) &&
                      (!teamBLast || daysDiff(teamBLast, currentDate) >= restDays);
      
      if (canPlay && matchesToday < matchesPerDay) {
        // Schedule this fixture
        result.push({
          ...fixture,
          venue: venues[venueIndex],
          date: new Date(currentDate),
          time: new Date(currentTime),
          dateString: currentDate.toISOString().slice(0, 10),
          timeString: currentTime.toTimeString().slice(0, 5)
        });
        
        teamLastMatch.set(fixture.teamA, new Date(currentDate));
        teamLastMatch.set(fixture.teamB, new Date(currentDate));
        
        matchesToday++;
        
        // Move to next time slot
        currentTime = new Date(currentTime.getTime() + (matchDuration + gapBetweenMatches) * 60 * 60 * 1000);
        
        // Rotate venue
        venueIndex = (venueIndex + 1) % venues.length;
        
        isScheduled = true;
      } else {
        // Move to next day
        currentDate.setDate(currentDate.getDate() + 1);
        currentTime = new Date(currentDate);
        currentTime.setHours(10, 0, 0, 0);
        matchesToday = 0;
        venueIndex = 0;
        attempts++;
      }
    }
    
    if (!isScheduled) {
      throw Error('Could not schedule all fixtures - try fewer rest days or more matches per day');
    }
  }
  
  return result;
}

// Detect scheduling clashes
export function detectClashes(scheduled) {
  const clashes = [];
  
  for (let i = 0; i < scheduled.length; i++) {
    for (let j = i + 1; j < scheduled.length; j++) {
      const a = scheduled[i];
      const b = scheduled[j];
      
      // Same venue, overlapping time
      if (a.venue === b.venue) {
        const aStart = a.time.getTime();
        const aEnd = aStart + (4 * 60 * 60 * 1000); // 4 hours
        const bStart = b.time.getTime();
        const bEnd = bStart + (4 * 60 * 60 * 1000);
        
        if ((aStart <= bStart && bStart < aEnd) || (bStart <= aStart && aStart < bEnd)) {
          clashes.push({
            type: 'venue',
            fixtureA: a.id,
            fixtureB: b.id,
            venue: a.venue,
            message: `Venue clash: ${a.venue} on ${a.dateString} at ${a.timeString}`
          });
        }
      }
      
      // Same team playing multiple matches at same time
      const teams = [a.teamA, a.teamB, b.teamA, b.teamB].filter(Boolean);
      const hasDuplicate = teams.length !== new Set(teams).size;
      
      if (hasDuplicate && Math.abs(a.time - b.time) < 4 * 60 * 60 * 1000) {
        const commonTeam = [a.teamA, a.teamB].find(t => [b.teamA, b.teamB].includes(t));
        clashes.push({
          type: 'team',
          fixtureA: a.id,
          fixtureB: b.id,
          team: commonTeam,
          message: `Team playing twice: ${commonTeam} on ${a.dateString}`
        });
      }
    }
  }
  
  return clashes;
}

// Helper: days between two dates
function daysDiff(date1, date2) {
  const ms = Math.abs(date2 - date1);
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

// Validate fixture schedule
export function validateSchedule(scheduled) {
  const clashes = detectClashes(scheduled);
  const errors = [];
  
  // Check for clashes
  if (clashes.length > 0) {
    errors.push(...clashes.map(c => c.message));
  }
  
  // Check all teams play equal matches (for round-robin)
  const teamMatchCount = new Map();
  for (const f of scheduled) {
    if (f.teamA) teamMatchCount.set(f.teamA, (teamMatchCount.get(f.teamA) || 0) + 1);
    if (f.teamB) teamMatchCount.set(f.teamB, (teamMatchCount.get(f.teamB) || 0) + 1);
  }
  
  const counts = Array.from(teamMatchCount.values());
  const min = Math.min(...counts);
  const max = Math.max(...counts);
  
  if (max - min > 1 && scheduled.some(f => f.type === 'group')) {
    errors.push(`Unbalanced fixtures: some teams play ${min} matches, others play ${max}`);
  }
  
  return {
    valid: errors.length === 0,
    errors,
    clashes
  };
}

// Update knockout bracket with winners
export function advanceBracket(fixtures, matchId, winnerId) {
  const match = fixtures.find(f => f.id === matchId);
  if (!match || match.type !== 'knockout') {
    throw Error('Not a knockout match');
  }
  
  const stage = match.stage;
  const nextStage = stage === 'quarter' ? 'semi' : 
                    stage === 'semi' ? 'final' : null;
  
  if (!nextStage) return fixtures; // Final - no next match
  
  // Find next match to place winner
  const matchNum = match.matchNumber;
  const nextMatchNum = Math.ceil(matchNum / 2);
  const nextMatch = fixtures.find(f => 
    f.type === 'knockout' && 
    f.stage === nextStage && 
    f.matchNumber === nextMatchNum
  );
  
  if (nextMatch) {
    // Place in teamA or teamB based on odd/even
    if (matchNum % 2 === 1) {
      nextMatch.teamA = winnerId;
    } else {
      nextMatch.teamB = winnerId;
    }
  }
  
  return fixtures;
}
