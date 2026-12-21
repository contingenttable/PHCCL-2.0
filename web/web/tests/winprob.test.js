import {test} from 'node:test';
import assert from 'node:assert/strict';
import {winProbability, momentum, formatProb, detectPhase, phaseStats, comparePlayer} from '../winprob-calc.js';

test('winProbability - first innings at start', () => {
  const match = { overs: 10 };
  const innings = { runs: 0, wickets: 0, balls: 0, target: null };
  const prob = winProbability(match, innings);
  
  // At start, should be roughly 50-50
  assert.ok(prob.batting >= 0.4 && prob.batting <= 0.6);
  assert.ok(Math.abs(prob.batting + prob.bowling - 1) < 0.001);
});

test('winProbability - first innings scoring well', () => {
  const match = { overs: 10 };
  // 50/1 in 5 overs - good scoring rate
  const innings = { runs: 50, wickets: 1, balls: 30, target: null };
  const prob = winProbability(match, innings);
  
  // Should favor batting team
  assert.ok(prob.batting > 0.5);
});

test('winProbability - chasing easy target', () => {
  const match = { overs: 10 };
  // Need 30 from 60 balls with 9 wickets - moderate target
  const innings = { runs: 50, wickets: 1, balls: 0, target: 80 };
  const prob = winProbability(match, innings, { maxWickets: 10 });
  
  // At start, target of 80 in 10 overs is moderate-easy (par ~70)
  // Should slightly favor batting or be even
  assert.ok(prob.batting >= 0.35 && prob.batting <= 0.65);
});

test('winProbability - chasing difficult target', () => {
  const match = { overs: 10, rules: { maxWickets: 10 } };
  // Need 50 from 12 balls with 3 wickets - very tough
  const innings = { runs: 50, wickets: 7, balls: 48, target: 100 };
  const prob = winProbability(match, innings);
  
  // Should favor bowling team
  assert.ok(prob.batting < 0.4);
});

test('winProbability - already won', () => {
  const match = { overs: 10 };
  const innings = { runs: 101, wickets: 5, balls: 54, target: 100 };
  const prob = winProbability(match, innings);
  
  assert.equal(prob.batting, 1);
  assert.equal(prob.bowling, 0);
});

test('winProbability - all out', () => {
  const match = { overs: 10 };
  const innings = { runs: 80, wickets: 10, balls: 45, target: 100 };
  const prob = winProbability(match, innings, { maxWickets: 10 });
  
  assert.equal(prob.batting, 0);
  assert.equal(prob.bowling, 1);
});

test('momentum - positive', () => {
  const history = [0.4, 0.45, 0.5, 0.55, 0.6];
  const m = momentum(history);
  assert.ok(m > 0);
});

test('momentum - negative', () => {
  const history = [0.6, 0.55, 0.5, 0.45, 0.4];
  const m = momentum(history);
  assert.ok(m < 0);
});

test('momentum - stable', () => {
  const history = [0.5, 0.5, 0.5, 0.5];
  const m = momentum(history);
  assert.equal(m, 0);
});

test('formatProb', () => {
  assert.equal(formatProb(0.567), '57%');
  assert.equal(formatProb(0.999), '100%');
  assert.equal(formatProb(0.001), '0%');
  assert.equal(formatProb(0.5), '50%');
});

test('detectPhase - powerplay', () => {
  assert.equal(detectPhase(6, 60, 2, 2), 'powerplay'); // Over 1
  assert.equal(detectPhase(11, 60, 2, 2), 'powerplay'); // Over 1.5
});

test('detectPhase - middle', () => {
  assert.equal(detectPhase(18, 60, 2, 2), 'middle'); // Over 3
  assert.equal(detectPhase(36, 60, 2, 2), 'middle'); // Over 6
});

test('detectPhase - death', () => {
  assert.equal(detectPhase(48, 60, 2, 2), 'death'); // Over 8
  assert.equal(detectPhase(54, 60, 2, 2), 'death'); // Over 9
});

test('phaseStats - calculates correctly', () => {
  const innings = {
    overs: 10,
    events: [
      { type: 'ball', bat: 4, strikerId: 'p1', bowlerId: 'p2' }, // powerplay
      { type: 'ball', bat: 1, strikerId: 'p1', bowlerId: 'p2' },
      { type: 'ball', bat: 0, strikerId: 'p1', bowlerId: 'p2', wicket: { playerId: 'p1', kind: 'caught' } },
      { type: 'ball', bat: 2, strikerId: 'p3', bowlerId: 'p2' },
      { type: 'ball', bat: 1, strikerId: 'p3', bowlerId: 'p2' },
      { type: 'ball', bat: 6, strikerId: 'p3', bowlerId: 'p2' }, // Ball 6 - end of over 1
      { type: 'ball', bat: 1, strikerId: 'p3', bowlerId: 'p2' }, // Ball 7 - over 2 starts
      { type: 'ball', bat: 0, strikerId: 'p3', bowlerId: 'p2' },
      { type: 'ball', bat: 0, strikerId: 'p3', bowlerId: 'p2' },
      { type: 'ball', bat: 0, strikerId: 'p3', bowlerId: 'p2' },
      { type: 'ball', bat: 1, strikerId: 'p3', bowlerId: 'p2' },
      { type: 'ball', bat: 0, strikerId: 'p3', bowlerId: 'p2' }, // Ball 12 - end of over 2, end of powerplay
    ]
  };
  
  const stats = phaseStats(innings);
  
  // Powerplay: 4+1+0+2+1+6+1+0+0+0+1+0 = 16 runs, 1 wicket, 12 balls, 1 four, 1 six
  assert.equal(stats.powerplay.runs, 16);
  assert.equal(stats.powerplay.wickets, 1);
  assert.equal(stats.powerplay.balls, 12);
  assert.equal(stats.powerplay.fours, 1);
  assert.equal(stats.powerplay.sixes, 1);
  assert.ok(stats.powerplay.runRate > 0);
});

test('phaseStats - handles wides and no-balls', () => {
  const innings = {
    overs: 10,
    events: [
      { type: 'ball', bat: 1, strikerId: 'p1', bowlerId: 'p2' },
      { type: 'ball', wide: 1, strikerId: 'p1', bowlerId: 'p2' }, // Not counted as legal ball
      { type: 'ball', bat: 2, strikerId: 'p1', bowlerId: 'p2' },
      { type: 'ball', noBall: 1, bat: 1, strikerId: 'p1', bowlerId: 'p2' }, // Not counted as legal
      { type: 'ball', bat: 4, strikerId: 'p1', bowlerId: 'p2' },
    ]
  };
  
  const stats = phaseStats(innings);
  
  // Total runs: 1+1+2+2+4 = 10
  // Legal balls: 3 (wide and no-ball don't count)
  assert.equal(stats.powerplay.runs, 10);
  assert.equal(stats.powerplay.balls, 3);
});

test('comparePlayer - batting comparison', () => {
  const playerA = { runs: 500, average: 50, strikeRate: 150, fours: 40, sixes: 20 };
  const playerB = { runs: 400, average: 40, strikeRate: 130, fours: 35, sixes: 15 };
  
  const comp = comparePlayer(playerA, playerB);
  
  assert.equal(comp.runs.winner, 'a');
  assert.equal(comp.average.winner, 'a');
  assert.equal(comp.strikeRate.winner, 'a');
  assert.equal(comp.fours.winner, 'a');
  assert.equal(comp.sixes.winner, 'a');
});

test('comparePlayer - bowling comparison (economy)', () => {
  const playerA = { wickets: 20, economy: 6.5 };
  const playerB = { wickets: 18, economy: 7.2 };
  
  const comp = comparePlayer(playerA, playerB);
  
  assert.equal(comp.wickets.winner, 'a');
  assert.equal(comp.economy.winner, 'a'); // Lower economy is better
});

test('comparePlayer - equal values', () => {
  const playerA = { runs: 100, average: 25 };
  const playerB = { runs: 100, average: 25 };
  
  const comp = comparePlayer(playerA, playerB);
  
  assert.equal(comp.runs.winner, 'equal');
  assert.equal(comp.average.winner, 'equal');
});
