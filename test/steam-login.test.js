import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('Steam sign-in provisions viewers, preserves linked roles and avoids username takeover', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'orp-steam-login-'));
  process.env.DATA_DIR = directory;
  process.env.SESSION_SECRET = 'steam-login-isolated-test-secret';
  try {
    const auth = await import('../src/auth.js');
    const id = '76561198000000001';
    auth.addUser(`steam_${id}`, 'unrelated-password', 'admin');
    const created = auth.loginWithSteam(id);
    assert.equal(created.role, 'viewer');
    assert.notEqual(created.username, `steam_${id}`);
    assert.equal(auth.loginWithSteam(id).username, created.username);
    auth.setRole(created.username, 'member');
    assert.equal(auth.loginWithSteam(id).role, 'member');
    const token = auth.makeToken(created);
    assert.equal(auth.readToken(token).steamId, id);
    assert.throws(() => auth.loginWithSteam('forged'), /Invalid Steam/);
    assert.equal(auth.listUsers().length, 2);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
