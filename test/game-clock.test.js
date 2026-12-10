import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_CLOCK_STALE_MS, gameClockState } from '../public/game-clock.js';

test('game clock interpolates using the server day length and wraps at midnight', () => {
  const value = gameClockState({ time: 23.99, sunrise: 6, sunset: 18, dayLengthMinutes: 60 }, 1000, 2500);
  assert.equal(value.hm, '00:00');
  assert.equal(value.ss, '00');
  assert.equal(value.isDay, false);
  assert.equal(value.stale, false);
  assert.equal(value.untilSunriseSeconds, 900);
  assert.equal(value.untilSunsetSeconds, 2700);
});

test('game clock marks stale samples and does not extrapolate them', () => {
  const value = gameClockState({ time: 12.5, sunrise: 7, sunset: 19, dayLengthMinutes: 60 }, 1000, 1000 + GAME_CLOCK_STALE_MS + 5000);
  assert.equal(value.hm, '12:30');
  assert.equal(value.isDay, true);
  assert.equal(value.stale, true);
  assert.equal(value.untilSunriseSeconds, 2775);
  assert.equal(value.untilSunsetSeconds, 975);
});

test('game clock handles daylight that crosses midnight and missing data', () => {
  const value = gameClockState({ time: 23, sunrise: 20, sunset: 6, dayLengthMinutes: 60 }, 5000, 5000);
  assert.equal(value.isDay, true);
  assert.equal(gameClockState(null, 0), null);
});
