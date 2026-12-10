import test from 'node:test';
import assert from 'node:assert/strict';
import { demoBattleMetrics } from '../src/demo.js';

test('demo tracked player cycles online and offline so both alerts can be previewed', async () => {
  const originalNow = Date.now;
  let now = 1_000;
  Date.now = () => now;
  try {
    const fetchFn = demoBattleMetrics();
    const query = async (path, search) => {
      const response = await fetchFn(`https://api.battlemetrics.com${path}?filter%5Bsearch%5D=${encodeURIComponent(search)}`);
      return response.json();
    };
    assert.equal((await query('/servers', 'Demo Rust Server')).data[0].attributes.name, 'Demo Rust Server');
    const players = () => query('/players', '76561198999999999');
    assert.equal((await players()).data[0].relationships.servers.data[0].meta.online, true);
    now += 8_000;
    assert.equal((await players()).data[0].relationships.servers.data[0].meta.online, false);
    now += 8_000;
    assert.equal((await players()).data[0].relationships.servers.data[0].meta.online, true);
  } finally {
    Date.now = originalNow;
  }
});
