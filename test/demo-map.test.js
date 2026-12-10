import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { FakeRustPlus } from '../src/demo.js';

test('demo server loads the live map image and matching map identity and monuments', async (t) => {
  const previous = process.env.DATA_DIR;
  const dir = await mkdtemp(path.join(os.tmpdir(), 'orp-demo-map-'));
  t.after(async () => { if (previous === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = previous; await rm(dir, { recursive: true, force: true }); });
  process.env.DATA_DIR = dir;
  const image = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  await writeFile(path.join(dir, 'demo-map.jpg'), image);
  await writeFile(path.join(dir, 'demo-map.json'), JSON.stringify({
    info: { mapSize: 3750, seed: 2594351918, wipeTime: 1234, map: 'Live Procedural Map' },
    map: { width: 2875, height: 2875, oceanMargin: 0, monuments: [
      { token: 'harbor_display_name', x: 401, y: 902 },
      { token: 'outpost', x: 640, y: 800 },
      { token: 'mining_outpost_display_name', x: 710, y: 850 },
      { token: 'oil_rig_small', x: 120, y: 230 },
    ] },
  }));
  const fake = new FakeRustPlus();
  const info = (await fake.sendRequestAsync({ getInfo: {} })).info;
  const map = (await fake.sendRequestAsync({ getMap: {} })).map;
  const markers = (await fake.sendRequestAsync({ getMapMarkers: {} })).mapMarkers.markers;
  assert.equal(info.name, 'DEMO • Rust Server');
  assert.equal(info.mapSize, 3750);
  assert.equal(info.seed, 2594351918);
  assert.equal(map.width, 2875);
  assert.deepEqual(map.monuments[0], { token: 'harbor_display_name', x: 401, y: 902 });
  assert.deepEqual(map.jpgImage, image);
  assert.deepEqual(markers.find((m) => m.name === 'Outpost') && [markers.find((m) => m.name === 'Outpost').x, markers.find((m) => m.name === 'Outpost').y], [640, 800]);
  assert.deepEqual(markers.find((m) => m.type === 4) && [markers.find((m) => m.type === 4).x, markers.find((m) => m.type === 4).y], [200, 280]);
});
