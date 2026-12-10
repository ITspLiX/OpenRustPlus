import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSteamNickname, parseSteamProfile, createSteamProfiles } from '../src/steam-profile.js';
const id = '76561198000000001';
const avatar = 'https://avatars.steamstatic.com/example_full.jpg';
const xml = `<profile><steamID64>${id}</steamID64><steamID><![CDATA[spLiX]]></steamID><avatarFull><![CDATA[${avatar}]]></avatarFull></profile>`;
test('Steam nickname requires matching identity and bounds untrusted profile data', () => {
  assert.equal(parseSteamNickname(xml, id), 'spLiX');
  assert.deepEqual(parseSteamProfile(xml, id), { name: 'spLiX', avatar });
  assert.equal(parseSteamProfile(xml.replace(avatar,'https://avatars.akamai.steamstatic.com/real_full.jpg'),id).avatar,'https://avatars.akamai.steamstatic.com/real_full.jpg');
  assert.equal(parseSteamProfile(xml.replace(avatar, 'https://example.com/avatar.jpg'), id).avatar, null);
  assert.equal(parseSteamProfile(xml, '76561198000000002'), null);
  assert.equal(parseSteamNickname(xml, '76561198000000002'), null);
  assert.equal(parseSteamNickname('x'.repeat(262145), id), null);
});
test('Steam profile lookup coalesces and caches requests and handles outages', async () => {
  let calls = 0;
  const lookup = createSteamProfiles({ fetchFn: async (url, options) => { calls++; assert.equal(url, `https://steamcommunity.com/profiles/${id}/?xml=1`); assert.equal(options.redirect, 'error'); return new Response(xml); } });
  assert.deepEqual(await Promise.all([lookup(id), lookup(id)]), ['spLiX', 'spLiX']);
  assert.deepEqual(await lookup.details(id), { name: 'spLiX', avatar });
  assert.equal(await lookup(id), 'spLiX'); assert.equal(calls, 1);
  const failed = createSteamProfiles({ fetchFn: async () => { throw new Error('offline'); } });
  assert.equal(await failed(id), null); assert.equal(await failed('invalid'), null);
});
