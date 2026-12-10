import { EventEmitter } from 'node:events';
import { env } from './config.js';
import { loadResources } from './mapfile.js';
import { resourcesMatchServer } from './map-identity.js';

// Automatischer Karten-Abruf pro Server/Seed. Status wird an die Oberfläche gemeldet.
export class MapJob extends EventEmitter {
  constructor({ rust, settings, app }) {
    super(); this.rust = rust; this.settings = settings; this.app = app;
    this.job = { state: 'idle', message: '', at: 0 }; this.failed = new Map(); this.running = false;
  }
  set(state, message) { this.job = { state, message, at: Date.now() }; this.emit('update', this.job); }
  keyOf() { const sv = this.rust.server; return sv ? `${sv.ip}_${sv.port}` : null; }

  // RustMaps serves vanilla map renders, not the game .map file needed for spawn rules.
  // Farming files are synced from the user's local Rust cache after a one-time folder grant.
  async maybeAuto() {
    const info = this.rust.s.info, k = this.keyOf();
    if (!info || !k || resourcesMatchServer(loadResources(k), info)) return;
  }

  async run() {
    const message = env.demo
      ? 'The demo does not have a paired Rust map file. Connect a real server, then sync its matching map from the local Rust maps folder.'
      : 'RustMaps does not provide vanilla .map files. Use “Find matching map” to sync the file cached by your Rust game.';
    this.set('error', message);
    this.emit('update', this.job);
  }
}
