import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  roundRobin,
  doubleRoundRobin,
  knockoutBracket,
  generateTournament,
  scheduleFixtures,
  detectClashes,
  validateSchedule,
  advanceBracket
} from '../fixtures.js';

test('roundRobin - 4 teams', () => {
  const teams = ['t1', 't2', 't3', 't4'];
  const fixtures = roundRobin(teams);
  
  // Should generate 6 matches (n*(n-1)/2 = 4*3/2 = 6)
  assert.equal(fixtures.length, 6);
  
  // Each team should play 3 matches
  const t1Matches = fixtures.filter(f => f.teamA === 't1' || f.teamB === 't1');
  assert.equal(t1Matches.length, 3);
});

test('roundRobin - with home/away', () => {
  const teams = ['t1', 't2', 't3'];
  const fixtures = roundRobin(teams, true);
  
  // Should generate 6 matches (3*2 = 6)
  assert.equal(fixtures.length, 6);
  
  // Check reverse fixtures exist
  const t1vst2 = fixtures.filter(f => 
    (f.teamA === 't1' && f.teamB === 't2') || (f.teamA === 't2' && f.teamB === 't1')
  );
  assert.equal(t1vst2.length, 2);
});

test('doubleRoundRobin', () => {
  const teams = ['t1', 't2', 't3'];
  const fixtures = doubleRoundRobin(teams);
  
  assert.equal(fixtures.length, 6);
});

test('knockoutBracket - 4 teams', () => {
  const teams = ['t1', 't2', 't3', 't4'];
  const fixtures = knockoutBracket(teams, 'semi');
  
  assert.equal(fixtures.length, 2); // 2 semi-finals
  assert.equal(fixtures[0].stage, 'semi');
  assert.equal(fixtures[0].type, 'knockout');
});

test('knockoutBracket - rejects non-power-of-2', () => {
  const teams = ['t1', 't2', 't3']; // 3 is not power of 2
  
  assert.throws(() => {
    knockoutBracket(teams);
  }, /power-of-2/);
});

test('generateTournament - round-robin', () => {
  const config = {
    teamIds: ['t1', 't2', 't3', 't4'],
    format: 'round-robin'
  };
  
  const result = generateTournament(config);
  
  assert.equal(result.fixtures.length, 6);
  assert.equal(result.groups.length, 0);
});

test('generateTournament - groups + knockout', () => {
  const config = {
    teamIds: ['t1', 't2', 't3', 't4'],
    format: 'groups-knockout',
    groupCount: 2,
    playoffsTeams: 2
  };
  
  const result = generateTournament(config);
  
  assert.equal(result.groups.length, 2);
  // 2 groups with 2 teams each = 1 match per group + 1 final = 3 total
  assert.ok(result.fixtures.length >= 3);
});

test('scheduleFixtures - basic', () => {
  const fixtures = [
    { id: 'f1', teamA: 't1', teamB: 't2' },
    { id: 'f2', teamA: 't3', teamB: 't4' }
  ];
  
  const config = {
    venues: ['Ground A', 'Ground B'],
    startDate: new Date('2024-01-01'),
    matchesPerDay: 2,
    matchDuration: 4,
    gapBetweenMatches: 1,
    restDays: 0
  };
  
  const scheduled = scheduleFixtures(fixtures, config);
  
  assert.equal(scheduled.length, 2);
  assert.ok(scheduled[0].venue);
  assert.ok(scheduled[0].date);
  assert.ok(scheduled[0].time);
});

test('scheduleFixtures - respects rest days', () => {
  const fixtures = [
    { id: 'f1', teamA: 't1', teamB: 't2' },
    { id: 'f2', teamA: 't1', teamB: 't3' } // t1 plays again
  ];
  
  const config = {
    venues: ['Ground A'],
    startDate: new Date('2024-01-01'),
    matchesPerDay: 2,
    matchDuration: 4,
    gapBetweenMatches: 1,
    restDays: 2 // 2 days rest
  };
  
  const scheduled = scheduleFixtures(fixtures, config);
  
  const f1Date = scheduled[0].date.getTime();
  const f2Date = scheduled[1].date.getTime();
  const daysDiff = Math.floor((f2Date - f1Date) / (1000 * 60 * 60 * 24));
  
  assert.ok(daysDiff >= 2);
});

test('detectClashes - venue clash', () => {
  const scheduled = [
    {
      id: 'f1',
      teamA: 't1',
      teamB: 't2',
      venue: 'Ground A',
      date: new Date('2024-01-01'),
      time: new Date('2024-01-01T10:00:00'),
      dateString: '2024-01-01',
      timeString: '10:00'
    },
    {
      id: 'f2',
      teamA: 't3',
      teamB: 't4',
      venue: 'Ground A',
      date: new Date('2024-01-01'),
      time: new Date('2024-01-01T12:00:00'), // Overlaps
      dateString: '2024-01-01',
      timeString: '12:00'
    }
  ];
  
  const clashes = detectClashes(scheduled);
  
  assert.equal(clashes.length, 1);
  assert.equal(clashes[0].type, 'venue');
});

test('detectClashes - team clash', () => {
  const scheduled = [
    {
      id: 'f1',
      teamA: 't1',
      teamB: 't2',
      venue: 'Ground A',
      date: new Date('2024-01-01'),
      time: new Date('2024-01-01T10:00:00'),
      dateString: '2024-01-01',
      timeString: '10:00'
    },
    {
      id: 'f2',
      teamA: 't1', // Same team
      teamB: 't3',
      venue: 'Ground B',
      date: new Date('2024-01-01'),
      time: new Date('2024-01-01T10:00:00'), // Same time
      dateString: '2024-01-01',
      timeString: '10:00'
    }
  ];
  
  const clashes = detectClashes(scheduled);
  
  assert.ok(clashes.some(c => c.type === 'team'));
});

test('detectClashes - no clashes', () => {
  const scheduled = [
    {
      id: 'f1',
      teamA: 't1',
      teamB: 't2',
      venue: 'Ground A',
      date: new Date('2024-01-01'),
      time: new Date('2024-01-01T10:00:00'),
      dateString: '2024-01-01',
      timeString: '10:00'
    },
    {
      id: 'f2',
      teamA: 't3',
      teamB: 't4',
      venue: 'Ground B',
      date: new Date('2024-01-01'),
      time: new Date('2024-01-01T10:00:00'),
      dateString: '2024-01-01',
      timeString: '10:00'
    }
  ];
  
  const clashes = detectClashes(scheduled);
  
  // Should have no venue or overlapping team clashes
  assert.equal(clashes.filter(c => c.type === 'venue').length, 0);
});

test('validateSchedule - valid', () => {
  const scheduled = [
    {
      id: 'f1',
      teamA: 't1',
      teamB: 't2',
      venue: 'Ground A',
      date: new Date('2024-01-01'),
      time: new Date('2024-01-01T10:00:00'),
      dateString: '2024-01-01',
      timeString: '10:00',
      type: 'group'
    },
    {
      id: 'f2',
      teamA: 't3',
      teamB: 't4',
      venue: 'Ground B',
      date: new Date('2024-01-01'),
      time: new Date('2024-01-01T10:00:00'),
      dateString: '2024-01-01',
      timeString: '10:00',
      type: 'group'
    }
  ];
  
  const result = validateSchedule(scheduled);
  
  // May have team playing once vs twice, but no venue clashes
  assert.ok(result.clashes.filter(c => c.type === 'venue').length === 0);
});

test('advanceBracket - semi to final', () => {
  const fixtures = [
    { id: 'semi1', teamA: 't1', teamB: 't2', type: 'knockout', stage: 'semi', matchNumber: 1 },
    { id: 'semi2', teamA: 't3', teamB: 't4', type: 'knockout', stage: 'semi', matchNumber: 2 },
    { id: 'final', teamA: null, teamB: null, type: 'knockout', stage: 'final', matchNumber: 1 }
  ];
  
  // Winner of semi1 is t1
  const updated = advanceBracket(fixtures, 'semi1', 't1');
  
  const final = updated.find(f => f.id === 'final');
  assert.equal(final.teamA, 't1');
  assert.equal(final.teamB, null); // Waiting for semi2 winner
});

test('advanceBracket - quarter to semi', () => {
  const fixtures = [
    { id: 'q1', teamA: 't1', teamB: 't2', type: 'knockout', stage: 'quarter', matchNumber: 1 },
    { id: 'q2', teamA: 't3', teamB: 't4', type: 'knockout', stage: 'quarter', matchNumber: 2 },
    { id: 's1', teamA: null, teamB: null, type: 'knockout', stage: 'semi', matchNumber: 1 }
  ];
  
  const updated = advanceBracket(fixtures, 'q1', 't1');
  
  const semi = updated.find(f => f.id === 's1');
  assert.equal(semi.teamA, 't1');
});
