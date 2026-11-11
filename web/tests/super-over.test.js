import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blank, team, match, record, delivery, setPosition} from '../engine.js';
import {
  needsSuperOver,
  startSuperOver,
  completeSuperOverFirst,
  superOverResult,
  completeSuperOver,
  startAnotherSuperOver,
  getSuperOvers,
  isInSuperOver
} from '../super-over.js';

function createTiedMatch() {
  const db = blank();
  const t1 = team(db, 'Warriors', ['Alice', 'Bob', 'Charlie']);
  const t2 = team(db, 'Challengers', ['Dave', 'Eve', 'Frank']);
  const m = match(db, t1.id, t2.id, 2, {maxWickets: 3});
  
  // First innings: 20 runs
  const inn1 = m.innings[0];
  setPosition(inn1, 'striker', t1.roster[0], m);
  setPosition(inn1, 'nonStriker', t1.roster[1], m);
  setPosition(inn1, 'bowler', t2.roster[0], m);
  
  record(inn1, {bat: 6}, m.rules);
  record(inn1, {bat: 4}, m.rules);
  record(inn1, {bat: 6}, m.rules);
  record(inn1, {bat: 4}, m.rules);
  inn1.status = 'completed';
  
  // Second innings: also 20 runs (tie)
  const inn2 = {id: 'i2', batting: t2.id, bowling: t1.id, events: [], striker: '', nonStriker: '', bowler: '', status: 'live', target: 21};
  m.innings.push(inn2);
  setPosition(inn2, 'striker', t2.roster[0], m);
  setPosition(inn2, 'nonStriker', t2.roster[1], m);
  setPosition(inn2, 'bowler', t1.roster[0], m);
  
  record(inn2, {bat: 6}, m.rules);
  record(inn2, {bat: 6}, m.rules);
  record(inn2, {bat: 4}, m.rules);
  record(inn2, {bat: 4}, m.rules);
  inn2.status = 'completed';
  m.status = 'completed';
  
  return {db, m, t1, t2};
}

test('needsSuperOver - detects tied match', () => {
  const {m} = createTiedMatch();
  assert.equal(needsSuperOver(m), true);
});

test('needsSuperOver - not needed if not tied', () => {
  const db = blank();
  const t1 = team(db, 'A', ['P1']);
  const t2 = team(db, 'B', ['P2']);
  const m = match(db, t1.id, t2.id, 1);
  
  assert.equal(needsSuperOver(m), false);
});

test('startSuperOver - creates two super over innings', () => {
  const {db, m, t1, t2} = createTiedMatch();
  
  const result = startSuperOver(db, m, {overs: 1, wickets: 2});
  
  assert.equal(m.innings.length, 4); // 2 main + 2 super over
  assert.equal(result.firstInnings.superOver, true);
  assert.equal(result.secondInnings.superOver, true);
  assert.equal(m.status, 'super_over');
  assert.ok(m.superOverRules); // Original rules saved
});

test('startSuperOver - uses config for batting order', () => {
  const {db, m, t1} = createTiedMatch();
  
  const result = startSuperOver(db, m, {firstBatting: t1.id});
  
  assert.equal(result.batFirst, t1.id);
  assert.equal(result.firstInnings.batting, t1.id);
});

test('startSuperOver - prevents duplicate super over start', () => {
  const {db, m} = createTiedMatch();
  
  startSuperOver(db, m);
  
  assert.throws(() => {
    startSuperOver(db, m);
  }, /already in progress/);
});

test('completeSuperOverFirst - sets target for second super over', () => {
  const {db, m, t1, t2} = createTiedMatch();
  const {firstInnings} = startSuperOver(db, m, {overs: 1, wickets: 2});
  
  // Play first super over: 12 runs
  setPosition(firstInnings, 'striker', t2.roster[0], m); // t2 bats first (batted second in main)
  setPosition(firstInnings, 'nonStriker', t2.roster[1], m);
  setPosition(firstInnings, 'bowler', t1.roster[0], m);
  
  record(firstInnings, {bat: 6}, m.rules);
  record(firstInnings, {bat: 6}, m.rules);
  firstInnings.status = 'completed';
  
  const target = completeSuperOverFirst(m);
  
  assert.equal(target, 12);
  const so2 = m.innings[3];
  assert.equal(so2.target, 13); // Need to beat
});

test('superOverResult - winner by wickets', () => {
  const {db, m, t1, t2} = createTiedMatch();
  const {firstInnings, secondInnings} = startSuperOver(db, m);
  
  // First SO: 12 runs
  setPosition(firstInnings, 'striker', t2.roster[0], m);
  setPosition(firstInnings, 'nonStriker', t2.roster[1], m);
  setPosition(firstInnings, 'bowler', t1.roster[0], m);
  record(firstInnings, {bat: 6}, m.rules);
  record(firstInnings, {bat: 6}, m.rules);
  firstInnings.status = 'completed';
  completeSuperOverFirst(m);
  
  // Second SO: 13 runs (wins)
  setPosition(secondInnings, 'striker', t1.roster[0], m);
  setPosition(secondInnings, 'nonStriker', t1.roster[1], m);
  setPosition(secondInnings, 'bowler', t2.roster[0], m);
  record(secondInnings, {bat: 6}, m.rules);
  record(secondInnings, {bat: 4}, m.rules);
  record(secondInnings, {bat: 3}, m.rules);
  secondInnings.status = 'completed';
  
  const result = superOverResult(m);
  
  assert.equal(result.tied, false);
  assert.equal(result.winner, t1.id);
  assert.equal(result.by, 'wickets');
  assert.equal(result.margin, 2); // 2 wickets remaining
  assert.ok(result.text.includes('super over'));
});

test('superOverResult - winner by runs', () => {
  const {db, m, t1, t2} = createTiedMatch();
  const {firstInnings, secondInnings} = startSuperOver(db, m);
  
  // First SO: 15 runs
  setPosition(firstInnings, 'striker', t2.roster[0], m);
  setPosition(firstInnings, 'nonStriker', t2.roster[1], m);
  setPosition(firstInnings, 'bowler', t1.roster[0], m);
  record(firstInnings, {bat: 6}, m.rules);
  record(firstInnings, {bat: 6}, m.rules);
  record(firstInnings, {bat: 3}, m.rules);
  firstInnings.status = 'completed';
  completeSuperOverFirst(m);
  
  // Second SO: 12 runs (loses)
  setPosition(secondInnings, 'striker', t1.roster[0], m);
  setPosition(secondInnings, 'nonStriker', t1.roster[1], m);
  setPosition(secondInnings, 'bowler', t2.roster[0], m);
  record(secondInnings, {bat: 6}, m.rules);
  record(secondInnings, {bat: 6}, m.rules);
  secondInnings.status = 'completed';
  
  const result = superOverResult(m);
  
  assert.equal(result.tied, false);
  assert.equal(result.winner, t2.id);
  assert.equal(result.by, 'runs');
  assert.equal(result.margin, 3); // 15 - 12 = 3
});

test('superOverResult - tied super over', () => {
  const {db, m, t1, t2} = createTiedMatch();
  const {firstInnings, secondInnings} = startSuperOver(db, m);
  
  // Both score 10
  setPosition(firstInnings, 'striker', t2.roster[0], m);
  setPosition(firstInnings, 'nonStriker', t2.roster[1], m);
  setPosition(firstInnings, 'bowler', t1.roster[0], m);
  record(firstInnings, {bat: 6}, m.rules);
  record(firstInnings, {bat: 4}, m.rules);
  firstInnings.status = 'completed';
  completeSuperOverFirst(m);
  
  setPosition(secondInnings, 'striker', t1.roster[0], m);
  setPosition(secondInnings, 'nonStriker', t1.roster[1], m);
  setPosition(secondInnings, 'bowler', t2.roster[0], m);
  record(secondInnings, {bat: 6}, m.rules);
  record(secondInnings, {bat: 4}, m.rules);
  secondInnings.status = 'completed';
  
  const result = superOverResult(m);
  
  assert.equal(result.tied, true);
  assert.equal(result.winner, null);
  assert.ok(result.text.includes('another'));
});

test('completeSuperOver - updates match status on win', () => {
  const {db, m, t1, t2} = createTiedMatch();
  const {firstInnings, secondInnings} = startSuperOver(db, m);
  
  // Play super over
  setPosition(firstInnings, 'striker', t2.roster[0], m);
  setPosition(firstInnings, 'nonStriker', t2.roster[1], m);
  setPosition(firstInnings, 'bowler', t1.roster[0], m);
  record(firstInnings, {bat: 10}, m.rules);
  firstInnings.status = 'completed';
  completeSuperOverFirst(m);
  
  setPosition(secondInnings, 'striker', t1.roster[0], m);
  setPosition(secondInnings, 'nonStriker', t1.roster[1], m);
  setPosition(secondInnings, 'bowler', t2.roster[0], m);
  record(secondInnings, {bat: 11}, m.rules);
  secondInnings.status = 'completed';
  
  const result = completeSuperOver(m);
  
  assert.equal(result.needsAnother, false);
  assert.equal(m.status, 'completed');
  assert.ok(m.result.includes('super over'));
});

test('completeSuperOver - indicates need for another on tie', () => {
  const {db, m, t1, t2} = createTiedMatch();
  const {firstInnings, secondInnings} = startSuperOver(db, m);
  
  // Tied super over
  setPosition(firstInnings, 'striker', t2.roster[0], m);
  setPosition(firstInnings, 'nonStriker', t2.roster[1], m);
  setPosition(firstInnings, 'bowler', t1.roster[0], m);
  record(firstInnings, {bat: 10}, m.rules);
  firstInnings.status = 'completed';
  completeSuperOverFirst(m);
  
  setPosition(secondInnings, 'striker', t1.roster[0], m);
  setPosition(secondInnings, 'nonStriker', t1.roster[1], m);
  setPosition(secondInnings, 'bowler', t2.roster[0], m);
  record(secondInnings, {bat: 10}, m.rules);
  secondInnings.status = 'completed';
  
  const result = completeSuperOver(m);
  
  assert.equal(result.needsAnother, true);
});

test('startAnotherSuperOver - creates next super over', () => {
  const {db, m, t1, t2} = createTiedMatch();
  const {firstInnings, secondInnings} = startSuperOver(db, m);
  
  // Tied first super over
  setPosition(firstInnings, 'striker', t2.roster[0], m);
  setPosition(firstInnings, 'nonStriker', t2.roster[1], m);
  setPosition(firstInnings, 'bowler', t1.roster[0], m);
  record(firstInnings, {bat: 10}, m.rules);
  firstInnings.status = 'completed';
  completeSuperOverFirst(m);
  
  setPosition(secondInnings, 'striker', t1.roster[0], m);
  setPosition(secondInnings, 'nonStriker', t1.roster[1], m);
  setPosition(secondInnings, 'bowler', t2.roster[0], m);
  record(secondInnings, {bat: 10}, m.rules);
  secondInnings.status = 'completed';
  
  const result = startAnotherSuperOver(db, m);
  
  assert.equal(m.innings.length, 6); // 2 main + 4 super over
  assert.equal(result.firstInnings.superOverNumber, 3);
  assert.equal(result.secondInnings.superOverNumber, 4);
});

test('getSuperOvers - returns only super over innings', () => {
  const {db, m} = createTiedMatch();
  
  assert.equal(getSuperOvers(m).length, 0);
  
  startSuperOver(db, m);
  
  assert.equal(getSuperOvers(m).length, 2);
});

test('isInSuperOver - checks current status', () => {
  const {db, m} = createTiedMatch();
  
  assert.equal(isInSuperOver(m), false);
  
  startSuperOver(db, m);
  
  assert.equal(isInSuperOver(m), true);
});
