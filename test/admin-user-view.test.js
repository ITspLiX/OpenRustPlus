import test from 'node:test';
import assert from 'node:assert/strict';
import { adminUserView } from '../src/admin-user-view.js';

test('Steam-linked admin rows include the fetched nickname and preserve Steam64 ID', async () => {
  const users = await adminUserView([
    { username: 'steam_76561198000000001', steamId: '76561198000000001', role: 'admin' },
    { username: 'local-admin', steamId: null, role: 'admin' },
  ], async (id) => id === '76561198000000001' ? 'spLiX' : null);
  assert.equal(users[0].displayName, 'spLiX');
  assert.equal(users[0].steamId, '76561198000000001');
  assert.equal(users[1].displayName, 'local-admin');
});
