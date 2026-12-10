import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBaseEconomy } from '../public/base-economy.js';

const piece = (id, type, x = 0, grade = 'stone', y = 0) => ({ id, type, x, y, grade });

test('base economy prices vanilla structural pieces and ignores placed deployables', () => {
  const result = calculateBaseEconomy({ pieces: [
    piece('foundation', 'foundation', 0, 'stone'),
    piece('triangle', 'triangle-foundation', 1, 'armored'),
    piece('tc', 'tool-cupboard', 0),
    piece('box', 'large-box', 0),
  ] });
  assert.equal(result.buildCost.wood, 75);
  assert.equal(result.buildCost.stones, 300);
  assert.equal(result.buildCost['high quality metal'], 13);
  assert.equal(result.upkeep.stones, 30);
  assert.equal(result.upkeep['high quality metal'], 2);
  assert.equal(result.blockCount, 2);
  assert.equal(result.excludedPieceCount, 1);
});

test('twig pieces are charged once for placement and their upkeep uses wood', () => {
  const result = calculateBaseEconomy({ pieces: [piece('twig', 'wall', 0, 'twig')] });
  assert.equal(result.buildCost.wood, 50);
  assert.equal(result.upkeep.wood, 5);
});

test('upkeep uses the vanilla building-count average brackets and rounds resource totals up', () => {
  const pieces = Array.from({ length: 16 }, (_, i) => piece(`f${i}`, 'foundation', i, 'stone'));
  const result = calculateBaseEconomy({ pieces });
  assert.equal(result.averageUpkeepRate, (15 * 0.1 + 0.15) / 16);
  assert.equal(result.upkeep.stones, 495);
});

test('group upkeep follows the current tiered tax and caps at 300 percent', () => {
  const pieces = [piece('f', 'foundation', 0, 'stone')];
  const six = calculateBaseEconomy({ pieces }, { authorizedPlayers: 6 });
  const twelve = calculateBaseEconomy({ pieces }, { authorizedPlayers: 12 });
  const large = calculateBaseEconomy({ pieces }, { authorizedPlayers: 100 });
  assert.equal(six.groupTaxPercent, 4);
  assert.equal(six.upkeep.stones, 32);
  assert.equal(twelve.groupTaxPercent, 20);
  assert.equal(twelve.upkeep.stones, 36);
  assert.equal(large.groupTaxPercent, 300);
  assert.equal(large.upkeep.stones, 120);
});

test('cupboard estimate projects from inferred connected foundations, not the cupboard position', () => {
  const result = calculateBaseEconomy({ pieces: [
    piece('f1', 'foundation', 0), piece('f2', 'foundation', 1),
    piece('tc', 'tool-cupboard', 1, 'stone'), piece('wall-near', 'wall', 16), piece('wall-far', 'wall', 19),
  ] });
  assert.equal(result.coverage.cupboards[0].attached, true);
  assert.equal(result.coverage.cupboards[0].foundationCount, 2);
  assert.equal(result.coverage.coveredPieces, 3);
  assert.equal(result.coverage.uncoveredPieces, 1);
});

test('unattached cupboards and plans without foundations are reported as estimates needing review', () => {
  const result = calculateBaseEconomy({ pieces: [
    piece('foundation', 'foundation', 0), piece('tc', 'tool-cupboard', 8, 'stone'), piece('wall', 'wall', 0),
  ] });
  assert.equal(result.coverage.cupboards[0].attached, false);
  assert.equal(result.coverage.coveredPieces, 0);
  assert.equal(result.coverage.uncoveredPieces, 2);
});
