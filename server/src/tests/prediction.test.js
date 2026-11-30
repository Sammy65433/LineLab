import test from 'node:test';
import assert from 'node:assert/strict';
import { predictOver, overProbability, impliedProbability } from '../utils/prediction.js';

const games = Array.from({length:15}, (_,i) => ({
  points: 20 + (i % 5),
  minutes: 30,
}));

test('predictOver returns projected and probability', () => {
  const p = predictOver({ games, stat:'points', line:22, minThreshold:15, opponentRank:15, totalTeams:30, homeAway:'home', h2hGamesList: [] });
  assert.ok(typeof p.projected === 'number');
  assert.ok(p.probability >= 0 && p.probability <= 1);
  assert.equal(p.disclaimer, 'Estimated, not guaranteed');
});

test('overProbability bounds', () => {
  const p = overProbability(25, 20, 5);
  assert.ok(p > 0.5);
});

test('impliedProbability american odds', () => {
  assert.ok(Math.abs(impliedProbability(-110) - 0.5238) < 0.001);
  assert.ok(Math.abs(impliedProbability(200) - 0.3333) < 0.001);
});
