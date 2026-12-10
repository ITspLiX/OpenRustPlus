import { Worker } from 'node:worker_threads';
let busy = false;

// Keep the HTTP/WebSocket event loop available while a large terrain image is
// generated, and allow only one job to keep peak memory bounded on the host.
export async function processMapFile(body, expectedSize, maxDimension = 8192) {
  if (busy) throw Object.assign(new Error('A map is already being processed. Try again when it finishes.'), { code: 409 });
  busy = true;
  let worker, timeout;
  try {
    return await new Promise((resolve, reject) => {
      worker = new Worker(new URL('./map-processing-worker.js', import.meta.url));
      timeout = setTimeout(() => reject(new Error('Map processing timed out. Please try again.')), 180_000);
      worker.once('message', (result) => {
        if (result.error) { reject(new Error(result.error)); return; }
        result.rendered.bytes = Buffer.from(result.rendered.bytes);
        resolve(result);
      });
      worker.once('error', reject);
      worker.once('exit', (code) => { if (code !== 0) reject(new Error(`Map processing stopped (${code}).`)); });
      const input = Uint8Array.from(body);
      worker.postMessage({ input, expectedSize, maxDimension }, [input.buffer]);
    });
  } finally { clearTimeout(timeout); if (worker) await worker.terminate(); busy = false; }
}
