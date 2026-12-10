import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateTrackedPlayerNotifications } from '../src/settings-migrations.js';

test('tracked player alerts migrate to Discord and in-game chat once', () => {
  const app = { tracked: [] }, settings = { announce: { track: { chat: false, discord: false } } };
  assert.equal(migrateTrackedPlayerNotifications(app, settings), true);
  assert.deepEqual(settings.announce.track, { chat: true, discord: true });
  settings.announce.track.discord = false;
  assert.equal(migrateTrackedPlayerNotifications(app, settings), false);
  assert.deepEqual(settings.announce.track, { chat: true, discord: false });
});
