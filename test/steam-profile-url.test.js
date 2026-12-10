import test from 'node:test';
import assert from 'node:assert/strict';
import { steamProfileUrl } from '../public/steam-profile-url.js';

test('team profile links are built only for valid Steam64 IDs', () => {
  assert.equal(steamProfileUrl('76561198795627692'), 'https://steamcommunity.com/profiles/76561198795627692');
  assert.equal(steamProfileUrl(null), null);
  assert.equal(steamProfileUrl('https://example.com'), null);
  assert.equal(steamProfileUrl('7656119879562769'), null);
});
