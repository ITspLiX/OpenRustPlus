import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('temporary password expires after 24 hours and can be used once before requiring a permanent password', async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'orp-temporary-password-'));
  process.env.DATA_DIR = directory;
  process.env.SESSION_SECRET = 'isolated-test-secret';
  const auth = await import('../src/auth.js');
  t.after(async () => { await rm(directory, { recursive: true, force: true }); });

  auth.addUser('admin', 'old-permanent-password', 'admin');
  auth.addUser('expired', 'old-permanent-password', 'viewer');
  const realNow = Date.now;
  let now = 1_800_000_000_000;
  Date.now = () => now;
  try {
    auth.setTemporaryPassword('admin', 'single-use-password');
    const first = auth.login('admin', 'single-use-password');
    assert.equal(first.mustChangePassword, true);
    const token = auth.makeToken(first);
    assert.equal(auth.readToken(token).mustChangePassword, true);
    assert.equal(auth.login('admin', 'single-use-password'), null);

    auth.setPassword('admin', 'permanent-password');
    assert.equal(auth.readToken(token).mustChangePassword, false);
    assert.ok(auth.login('admin', 'permanent-password'));
    assert.equal(auth.login('admin', 'single-use-password'), null);

    auth.setTemporaryPassword('expired', 'expires-soon', now + 1000);
    now += 1001;
    assert.equal(auth.login('expired', 'expires-soon'), null);
  } finally {
    Date.now = realNow;
  }
});
