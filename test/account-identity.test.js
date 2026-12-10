import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeAccountIdentity } from '../public/account-identity.js';
test('live snapshots preserve Steam nickname without retaining stale permissions or identity', () => {
  const previous = { username: 'steam-user', steamId: '76561198000000001', displayName: 'spLiX', role: 'admin' };
  const snapshot = { username: previous.username, steamId: previous.steamId, role: 'viewer' };
  const merged = mergeAccountIdentity(previous, snapshot);
  assert.equal(merged.displayName, 'spLiX'); assert.equal(merged.role, 'viewer');
  assert.equal(mergeAccountIdentity(previous, { ...snapshot, steamId: '76561198000000002' }).displayName, undefined);
  assert.equal(mergeAccountIdentity(previous, { ...snapshot, username: 'other' }).displayName, undefined);
  assert.equal(mergeAccountIdentity(previous, { ...snapshot, displayName: 'New name' }).displayName, 'New name');
  assert.equal(mergeAccountIdentity(null, snapshot), snapshot);
});
test('Discord identity changes invalidate a fetched display label',()=>{
 const previous={username:'owner',steamId:null,discordId:'123',displayName:'Old Discord name'};
 assert.equal(mergeAccountIdentity(previous,{username:'owner',steamId:null,discordId:'456'}).displayName,undefined);
 assert.equal(mergeAccountIdentity(previous,{username:'owner',steamId:null}).displayName,undefined);
 assert.equal(mergeAccountIdentity(previous,{username:'owner',steamId:null,discordId:'123'}).displayName,'Old Discord name');
});
