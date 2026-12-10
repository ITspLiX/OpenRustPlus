import { parentPort } from 'node:worker_threads';
import { parseMap, computeResources } from './mapfile.js';
import { renderMapImage } from './map-renderer.js';

parentPort.once('message', ({ input, expectedSize, maxDimension }) => {
  try {
    let world;
    try { world = parseMap(Buffer.from(input.buffer, input.byteOffset, input.byteLength)); }
    catch (error) { throw new Error(`Map file could not be read: ${error.message}`); }
    if (world.size !== expectedSize) throw new Error(`The map file size is ${world.size}, but the server uses ${expectedSize}.`);
    const resources = computeResources(world);
    let rendered;
    try { rendered = renderMapImage(world, { maxDimension }); }
    catch (error) { throw new Error(`The map terrain image could not be rendered: ${error.message}`); }
    const metadata = { size: world.size, version: world.version, prefabs: world.prefabs, launchSite: world.launchSite, monumentPrefabs: world.monumentPrefabs };
    parentPort.postMessage({ metadata, resources, rendered }, [rendered.bytes.buffer, ...Object.values(resources.cats).map((raster) => raster.buffer)]);
  } catch (error) { parentPort.postMessage({ error: error.message }); }
});
