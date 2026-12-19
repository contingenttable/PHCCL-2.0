/* Super Over logic - tie-breaker after match is tied
   Pure logic, no DOM dependencies */

import {uid, emptyInnings, project, record, setPosition, chaseResult} from './engine.js';

// Check if match qualifies for super over
export function needsSuperOver(match) {
  if (match.status !== 'completed' || match.innings.length < 2) return false;
  
  const [inn1, inn2] = match.innings.slice(0, 2);
  const proj1 = project(inn1, match.rules);
  const proj2 = project(inn2, match.rules);
  
  const result = chaseResult(match, proj1, proj2);
  return result === 'tie';
}

// Start super over - creates two new innings
export function startSuperOver(db, match, config = {}) {
  // Check if already has live super over
  if (match.innings.some(i => i.superOver && i.status === 'live')) {
    throw Error('Super over already in progress');
  }
  
  // For first super over, check if match is tied
  if (!match.innings.some(i => i.superOver) && !needsSuperOver(match)) {
    throw Error('Match is not tied - super over not needed');
  }
  
  const {
    overs = 1,
    wickets = 2, // Max wickets in super over
    firstBatting = null // null = toss, or team ID
  } = config;
  
  // Allow starting another super over after a tie
  const hasSuperOvers = match.innings.some(i => i.superOver);
  if (hasSuperOvers && match.status !== 'super_over') {
    // Already completed super overs exist but not in progress
    // This is OK for starting another one
  }
  
  // Determine who bats first in super over
  let batFirst, bowlFirst;
  if (firstBatting) {
    batFirst = firstBatting;
    bowlFirst = batFirst === match.teamA ? match.teamB : match.teamA;
  } else {
    // Default: team that batted second in main match bats first in super over
    batFirst = match.innings[1].batting;
    bowlFirst = match.innings[1].bowling;
  }
  
  // Create super over innings
  const so1 = emptyInnings(batFirst, bowlFirst);
  so1.superOver = true;
  so1.superOverNumber = 1;
  
  const so2 = emptyInnings(bowlFirst, batFirst);
  so2.superOver = true;
  so2.superOverNumber = 2;
  so2.target = null; // Will be set after first super over
  
  // Override match rules for super over
  const originalRules = {...match.rules};
  match.superOverRules = originalRules;
  match.rules = {
    ...originalRules,
    maxWickets: wickets,
    maxBalls: overs * (originalRules.ballsPerOver || 6)
  };
  
  match.innings.push(so1);
  match.innings.push(so2);
  match.status = 'super_over';
  
  return {
    firstInnings: so1,
    secondInnings: so2,
    batFirst,
    bowlFirst
  };
}

// Complete first super over innings and set target
export function completeSuperOverFirst(match) {
  if (match.status !== 'super_over') {
    throw Error('Not in super over');
  }
  
  const soInnings = match.innings.filter(i => i.superOver);
  if (soInnings.length < 2) {
    throw Error('Super over not properly set up');
  }
  
  const [so1, so2] = soInnings.slice(-2);
  
  if (so1.status === 'live') {
    so1.status = 'completed';
  }
  
  const proj = project(so1, match.rules);
  so2.target = proj.runs + 1; // Need to beat, not tie
  
  return proj.runs;
}

// Determine super over result
export function superOverResult(match) {
  if (match.status !== 'super_over') return null;
  
  const soInnings = match.innings.filter(i => i.superOver);
  if (soInnings.length < 2) return null;
  
  const [so1, so2] = soInnings.slice(-2);
  if (so2.status !== 'completed') return null;
  
  const proj1 = project(so1, match.rules);
  const proj2 = project(so2, match.rules);
  
  const result = chaseResult(match, proj1, proj2);
  
  if (result === 'tie') {
    return {
      tied: true,
      winner: null,
      runs1: proj1.runs,
      runs2: proj2.runs,
      text: 'Super over tied - another super over needed'
    };
  }
  
  const winner = result === 'defend' ? so1.batting : so2.batting;
  const loser = winner === match.teamA ? match.teamB : match.teamA;
  
  if (result === 'chase') {
    const wickets = match.rules.maxWickets - proj2.wickets;
    return {
      tied: false,
      winner,
      loser,
      by: 'wickets',
      margin: wickets,
      runs1: proj1.runs,
      runs2: proj2.runs,
      text: `won by ${wickets} wicket${wickets === 1 ? '' : 's'} (super over)`
    };
  } else {
    const runs = proj1.runs - proj2.runs;
    return {
      tied: false,
      winner,
      loser,
      by: 'runs',
      margin: runs,
      runs1: proj1.runs,
      runs2: proj2.runs,
      text: `won by ${runs} run${runs === 1 ? '' : 's'} (super over)`
    };
  }
}

// Complete super over and update match
export function completeSuperOver(match) {
  const result = superOverResult(match);
  if (!result) throw Error('Super over not complete');
  
  if (result.tied) {
    // Need another super over
    return {
      needsAnother: true,
      result
    };
  }
  
  // Super over decided the match
  match.status = 'completed';
  match.result = result.text;
  
  // Restore original rules
  if (match.superOverRules) {
    match.rules = match.superOverRules;
    delete match.superOverRules;
  }
  
  return {
    needsAnother: false,
    result
  };
}

// Start another super over (in case of tie)
export function startAnotherSuperOver(db, match, config = {}) {
  const soInnings = match.innings.filter(i => i.superOver);
  const lastSO = soInnings.slice(-2);
  
  if (!lastSO.length) throw Error('No super over in progress');
  
  const result = superOverResult(match);
  if (!result || !result.tied) {
    throw Error('Last super over was not tied');
  }
  
  // Switch batting order
  const batFirst = lastSO[1].batting; // Second batter of previous SO bats first
  const bowlFirst = batFirst === match.teamA ? match.teamB : match.teamA;
  
  const nextNum = Math.max(...soInnings.map(s => s.superOverNumber || 0)) + 1;
  
  const so1 = emptyInnings(batFirst, bowlFirst);
  so1.superOver = true;
  so1.superOverNumber = nextNum;
  
  const so2 = emptyInnings(bowlFirst, batFirst);
  so2.superOver = true;
  so2.superOverNumber = nextNum + 1;
  so2.target = null;
  
  match.innings.push(so1);
  match.innings.push(so2);
  
  return {
    firstInnings: so1,
    secondInnings: so2,
    batFirst,
    bowlFirst
  };
}

// Get all super over innings
export function getSuperOvers(match) {
  return match.innings.filter(i => i.superOver);
}

// Check if currently in super over
export function isInSuperOver(match) {
  return match.status === 'super_over';
}
