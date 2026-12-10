import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_LIMITS, imageExtension, validateBaseInput } from '../src/bases.js';

test('shared base data is trimmed and constrained to the active map', () => {
  assert.deepEqual(validateBaseInput({ name: '  Main Base ', description: '  coast  ', x: 20, y: 90 }, 100), {
    name: 'Main Base', description: 'coast', x: 20, y: 90, mapHeading: 0,
  });
  for (const input of [
    { name: '', x: 1, y: 1 },
    { name: 'x'.repeat(61), x: 1, y: 1 },
    { name: 'Base', description: 'x'.repeat(501), x: 1, y: 1 },
    { name: 'Base', x: -1, y: 1 },
    { name: 'Base', x: 1, y: 101 },
    ...[-1, 360, NaN, Infinity, '90', null, true].map((mapHeading) => ({name:'Base',x:1,y:1,mapHeading})),
  ]) assert.throws(() => validateBaseInput(input, 100));
  assert.equal(validateBaseInput({name:'Base',x:1,y:1,mapHeading:37.5},100).mapHeading,37.5);
});

test('shared base screenshot limits and image signatures are enforced', () => {
  assert.deepEqual(BASE_LIMITS, { perServer: 10, screenshotsPerBase: 5, screenshotBytes: 1024 * 1024 });
  assert.equal(imageExtension('image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0x00])), 'jpg');
  assert.equal(imageExtension('image/png', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), 'png');
  assert.equal(imageExtension('image/webp', Buffer.from('RIFF0000WEBP')), 'webp');
  assert.throws(() => imageExtension('image/png', Buffer.from('fake image')));
  assert.throws(() => imageExtension('image/jpeg', Buffer.alloc(BASE_LIMITS.screenshotBytes + 1)));
});
