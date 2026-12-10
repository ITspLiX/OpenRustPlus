import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeBasePlan } from '../public/base-analysis.js';

const piece = (id, type, x = 0, y = 0, level = 0, rotation = 0) => ({ id, type, x, y, level, rotation });
const analyze = (...pieces) => analyzeBasePlan({ pieces });

test('base analysis accepts complementary triangle platforms sharing an edge', () => {
  const issues = analyze(piece('a', 'triangle-foundation'), piece('b', 'triangle-foundation', 0, 0, 0, 2));
  assert.equal(issues.some((issue) => issue.code === 'platform-overlap'), false);
});

test('base analysis reports overlapping full and triangular platforms', () => {
  const issues = analyze(piece('a', 'foundation'), piece('b', 'triangle-floor'));
  assert.deepEqual(issues.map((issue) => issue.code), ['platform-overlap']);
  assert.deepEqual(issues[0].pieceIds, ['a', 'b']);
});

test('base analysis reports repeated wall slots and walls without floor support', () => {
  const issues = analyze(piece('w1', 'wall'), piece('w2', 'doorway', 0, 0, 0, 2));
  assert.deepEqual(issues.map((issue) => issue.code), ['wall-slot-overlap', 'wall-without-floor', 'wall-without-floor']);
});

test('base analysis checks elevated platforms and roof support while allowing supported floors', () => {
  const issues = analyze(
    piece('ground', 'foundation'),
    piece('upper', 'floor', 1, 0, 1),
    piece('roof', 'roof', 2, 0, 1),
  );
  assert.deepEqual(issues.map((issue) => issue.code), ['unsupported-platform', 'unsupported-roof']);
});

test('base analysis accepts an upper floor with a direct floor below and walls with a floor', () => {
  const issues = analyze(piece('ground', 'foundation'), piece('upper', 'floor', 0, 0, 1), piece('wall', 'wall'));
  assert.deepEqual(issues, []);
});
