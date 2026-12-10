import { EventEmitter } from 'node:events';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import PushReceiverClient from '@liamcottle/push-receiver/src/client.js';
import { env } from './config.js';

// Verwaltet mehrere Rust+-Konten (z. B. dein Hauptkonto und ein eigenes Bot-Konto).
// Jedes Konto hat eigene FCM-Zugangsdaten und lauscht separat auf Pairing-Benachrichtigungen.
export class Pairing extends EventEmitter {
  constructor() {
    super();
    this.file = path.join(env.dataDir, 'fcm-accounts.json');
    this.legacy = path.join(env.dataDir, 'rustplus.config.json');
    this.accounts = []; this.live = new Map(); // id -> {client,state,last}
    this.load();
  }
  load() {
    try { this.accounts = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.accounts = []; }
    if (!this.accounts.length && fs.existsSync(this.legacy)) { // Übernahme der alten Einzel-Konfiguration
      try { this.accounts = [{ id: 'main', label: 'Hauptkonto', config: JSON.parse(fs.readFileSync(this.legacy, 'utf8')), ids: [] }]; this.persist(); } catch { /* ignorieren */ }
    }
  }
  persist() { fs.writeFileSync(this.file, JSON.stringify(this.accounts), { mode: 0o600 }); }
  hasConfig() { return this.accounts.length > 0; }
  label(id) { return this.accounts.find((a) => a.id === id)?.label || null; }

  list() {
    return this.accounts.map((a) => ({ id: a.id, label: a.label, state: this.live.get(a.id)?.state || 'gestoppt', last: this.live.get(a.id)?.last || null }));
  }
  status() { return { configured: this.hasConfig(), accounts: this.list() }; }

  add(label, json) {
    const c = typeof json === 'string' ? JSON.parse(json) : json;
    if (!c?.fcm_credentials?.gcm?.androidId || !c.fcm_credentials.gcm.securityToken) throw new Error('Ungültige Datei: fcm_credentials.gcm fehlt');
    const name = String(label || '').trim().slice(0, 30) || `Konto ${this.accounts.length + 1}`;
    if (this.accounts.some((a) => a.label.toLowerCase() === name.toLowerCase())) throw new Error('Diese Bezeichnung gibt es schon');
    const a = { id: crypto.randomBytes(4).toString('hex'), label: name, config: c, ids: [] };
    this.accounts.push(a); this.persist(); this.startOne(a); return a.id;
  }
  remove(id) { this.stopOne(id); this.accounts = this.accounts.filter((a) => a.id !== id); this.persist(); }

  start() { for (const a of this.accounts) this.startOne(a); }
  stop() { for (const a of this.accounts) this.stopOne(a.id); }

  startOne(a) {
    this.stopOne(a.id);
    const g = a.config.fcm_credentials.gcm, st = { client: null, state: 'verbinde…', last: null };
    this.live.set(a.id, st);
    const c = new PushReceiverClient(g.androidId, g.securityToken, a.ids || []);
    c.on('connect', () => { st.state = 'verbunden'; });
    c.on('disconnect', () => { st.state = 'getrennt (verbinde neu…)'; });
    c.on('ON_DATA_RECEIVED', (data) => {
      try {
        if (data.persistentId) { a.ids = [...(a.ids || []), data.persistentId].slice(-200); this.persist(); }
        const get = (k) => Array.isArray(data.appData) ? data.appData.find((e) => e.key === k)?.value : data.appData?.[k];
        const raw = get('body'); if (!raw) return;
        const body = JSON.parse(raw);
        st.last = { at: Date.now(), type: body.type || '?' };
        this.emit('push', { accountId: a.id, accountLabel: a.label, body, title: get('title'), message: get('message') });
      } catch (e) { console.error('[fcm]', e.message); }
    });
    st.client = c;
    c.connect().catch((e) => { st.state = 'Fehler: ' + e.message; });
  }
  stopOne(id) { const l = this.live.get(id); try { l?.client?.destroy(); } catch { /* egal */ } this.live.delete(id); }
}
