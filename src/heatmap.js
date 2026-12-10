import fs from 'node:fs';
import path from 'node:path';
import { env } from './config.js';

export const HEAT_CATS = ['players', 'deaths', 'cargo', 'heli', 'ch47', 'crate', 'explosion'];
const RES = 128;

// Speichert Positions-Samples gerastert (128x128) pro Stunde/Kategorie/Spieler.
// Dadurch bleibt die Datei klein und Zeitfenster-Filter sind billig.
export class Heatmap {
  constructor() { this.key = null; this.mapSize = 0; this.bins = {}; this.dirty = false; this.last = {}; }

  attach(serverKey, mapSize, wipeTime) {
    this.save();
    this.key = serverKey.replace(/[^\w.-]/g, '_');
    this.mapSize = mapSize;
    this.bins = {};
    const f = this.file();
    try {
      const d = JSON.parse(fs.readFileSync(f, 'utf8'));
      if (d.wipe && wipeTime && d.wipe !== wipeTime) { // neuer Wipe -> Archiv
        fs.renameSync(f, f.replace('.json', `-wipe${d.wipe}.json`));
        this.prune();
        this.wipe = wipeTime;
      } else { this.bins = d.bins || {}; this.wipe = d.wipe || wipeTime; }
    } catch { this.wipe = wipeTime; }
    this.dirty = true;
  }

  file() { return path.join(env.dataDir, `heatmap-${this.key}.json`); }

  prune() {
    const files = fs.readdirSync(env.dataDir).filter((n) => n.startsWith(`heatmap-${this.key}-wipe`)).sort();
    for (const n of files.slice(0, Math.max(0, files.length - 3))) fs.rmSync(path.join(env.dataDir, n), { force: true });
  }

  record(cat, who, x, y, minGapMs = 0) {
    if (this.isOn && !this.isOn()) return;
    if (!this.key || !this.mapSize || x == null) return;
    const k = `${cat}|${who}`;
    const now = Date.now();
    if (minGapMs && now - (this.last[k] || 0) < minGapMs) return;
    this.last[k] = now;
    const cx = Math.min(RES - 1, Math.max(0, Math.floor((x / this.mapSize) * RES)));
    const cy = Math.min(RES - 1, Math.max(0, Math.floor((y / this.mapSize) * RES)));
    const hour = Math.floor(now / 3.6e6);
    const c = ((this.bins[cat] ||= {})[hour] ||= {});
    const w = (c[who] ||= {});
    const ck = `${cx},${cy}`;
    w[ck] = (w[ck] || 0) + 1;
    this.dirty = true;
  }

  query(cats, who = 'all', hours = 0) {
    const minHour = hours ? Math.floor(Date.now() / 3.6e6) - hours : 0;
    const acc = new Map();
    for (const cat of cats) {
      for (const [h, byWho] of Object.entries(this.bins[cat] || {})) {
        if (Number(h) < minHour) continue;
        for (const [w, cells] of Object.entries(byWho)) {
          if (who !== 'all' && w !== who) continue;
          for (const [ck, n] of Object.entries(cells)) acc.set(ck, (acc.get(ck) || 0) + n);
        }
      }
    }
    const cells = [...acc].map(([ck, n]) => { const [x, y] = ck.split(',').map(Number); return [x, y, n]; });
    return { res: RES, mapSize: this.mapSize, cells, max: cells.reduce((m, c) => Math.max(m, c[2]), 0) };
  }

  save() {
    if (!this.dirty || !this.key) return;
    try { fs.writeFileSync(this.file(), JSON.stringify({ wipe: this.wipe, bins: this.bins })); this.dirty = false; } catch (e) { console.error('[heatmap]', e.message); }
  }
}
