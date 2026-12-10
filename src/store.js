import fs from 'node:fs';
import path from 'node:path';
import { deepMerge } from './util.js';

// Kleiner JSON-Speicher mit atomarem, verzögertem Schreiben
export class JsonStore {
  constructor(file, defaults = {}) {
    this.file = file;
    this.data = structuredClone(defaults);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    try { this.data = deepMerge(this.data, JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { /* neu */ }
    this.timer = null;
  }
  save(now = false) {
    clearTimeout(this.timer);
    const write = () => {
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data), { mode: 0o600 });
      fs.renameSync(tmp, this.file);
    };
    if (now) return write();
    this.timer = setTimeout(write, 500);
  }
}
