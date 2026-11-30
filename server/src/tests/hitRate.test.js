import test from 'node:test';
import assert from 'node:assert/strict';
import { hitRate, eligibleGames, statValue } from '../utils/stats.js';

const games = [
  {points:10, minutes:20},
  {points:25, minutes:25},
  {points:30, minutes:30},
  {points:5, minutes:5}, // low min
  {points:22, minutes:18},
];

test('hitRate basic window', () => {
  const r = hitRate(games, 'points', 20, 3, 15);
  // eligible: first? games sorted desc already; low-min excluded
  assert.equal(r.games, 3);
  assert.equal(r.hits, 2); // 25,30 >=20 (10 no)
});

test('eligibleGames excludes low minutes and dnp', () => {
  const elig = eligibleGames(games, 15);
  assert.equal(elig.length, 4); // 20,25,30,18 mins (5-min game excluded)
});

test('hitRate empty', () => {
  const r = hitRate([], 'points', 20, 5, 15);
  assert.equal(r.games, 0);
  assert.equal(r.pct, 0);
});
