import fs from 'node:fs/promises';
import { performance, monitorEventLoopDelay } from 'node:perf_hooks';
import { processMapFile } from '../src/map-processing.js';

const [filename, size, output] = process.argv.slice(2);
if (!filename || !Number.isFinite(Number(size))) throw new Error('Usage: node scripts/benchmark-map.mjs FILE.map SIZE [OUTPUT_PREFIX]');
const input = await fs.readFile(filename), delay = monitorEventLoopDelay({ resolution: 10 });
delay.enable(); const start = performance.now();
const { metadata, resources, rendered } = await processMapFile(input, Number(size));
delay.disable();
const result = { ...metadata, width: rendered.width, height: rendered.height, renderedAt: Date.now(), processingMs: Math.round(performance.now() - start), maxEventLoopDelayMs: Math.round(delay.max / 1e6), categories: Object.keys(resources.cats).length };
if (output) { await fs.writeFile(`${output}.png`, rendered.bytes); await fs.writeFile(`${output}.json`, JSON.stringify(result)); }
console.log(JSON.stringify({ ...result, monumentPrefabs: result.monumentPrefabs?.length }));
