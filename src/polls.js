import { EventEmitter } from 'node:events';
import { slug } from './util.js';
import { tr, TError } from '../public/i18n.js';

// Umfragen: eine aktive Umfrage gleichzeitig, Abstimmung per Chat (!vote) oder Webseite.
export const POLL = {
  defaultSeconds: 120,
  minSeconds: 15,
  maxSeconds: 1800,
  minOptions: 2,
  maxOptions: 6,
  maxQuestion: 80,
  maxOption: 30,
  historySize: 20,
};

const bad = (key, vars) => new TError(key, vars);

// "90", "90s", "2m" -> Sekunden (oder null)
export function parseDuration(token) {
  const m = /^(\d{1,4})(s|m)?$/i.exec(String(token || ''));
  if (!m) return null;
  return Number(m[1]) * (m[2]?.toLowerCase() === 'm' ? 60 : 1);
}

// Chat-Eingabe: "[Dauer] Frage | Option 1 | Option 2" -> { seconds, question, options }
export function parsePollArgs(args) {
  const parts = [...args];
  let seconds = null;
  if (parts.length > 1 && /^\d{1,4}(s|m)$/i.test(parts[0])) seconds = parseDuration(parts.shift());
  const segs = parts.join(' ').split('|').map((s) => s.trim()).filter(Boolean);
  const question = segs.shift() || '';
  return { seconds, question, options: segs };
}

export class Polls extends EventEmitter {
  constructor({ app, rust }) {
    super();
    this.app = app; this.rust = rust;
    app.data.polls ||= { active: null, history: [] };
    app.data.polls.history ||= [];
    this.nextId = Math.max(0, app.data.polls.active?.id || 0, ...app.data.polls.history.map((p) => p.id || 0)) + 1;
  }

  get active() { return this.app.data.polls.active; }

  // ---------- Starten ----------
  start({ question, options, seconds, by }) {
    if (this.active) throw bad('Es läuft schon eine Umfrage – erst beenden oder abwarten');
    const q = String(question || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
    if (!q) throw bad('Die Frage fehlt');
    if (q.length > POLL.maxQuestion) throw bad('Die Frage ist zu lang (max. {n} Zeichen)', { n: POLL.maxQuestion });
    let opts = (options || []).map((o) => String(o).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!opts.length) opts = ['Ja', 'Nein'];
    if (opts.length < POLL.minOptions) throw bad('Mindestens {n} Antworten nötig', { n: POLL.minOptions });
    if (opts.length > POLL.maxOptions) throw bad('Höchstens {n} Antworten erlaubt', { n: POLL.maxOptions });
    if (opts.some((o) => o.length > POLL.maxOption)) throw bad('Eine Antwort ist zu lang (max. {n} Zeichen)', { n: POLL.maxOption });
    if (new Set(opts.map(slug)).size !== opts.length) throw bad('Antworten dürfen nicht doppelt vorkommen');
    const secs = seconds == null ? POLL.defaultSeconds : Number(seconds);
    if (!Number.isFinite(secs) || secs < POLL.minSeconds || secs > POLL.maxSeconds) throw bad('Dauer: {min}–{max} Sekunden', { min: POLL.minSeconds, max: POLL.maxSeconds });
    const now = Date.now();
    this.app.data.polls.active = {
      id: this.nextId++, question: q, options: opts.map((text) => ({ text })), votes: {}, names: {},
      by: String(by || '?'), startedAt: now, endsAt: now + secs * 1000, seconds: secs,
    };
    this.app.save();
    const list = opts.map((o, i) => `${i + 1}) ${o}`).join('  ');
    const text = tr('Umfrage von {by}: {q} – {list} – abstimmen mit {p}vote <Nr> ({s} Sek.)', { by, q, list, p: this.prefix(), s: secs });
    this.rust.event('poll', text);
    this.emit('change');
    return { poll: this.active, text };
  }

  prefix() { return this.rust.settings?.data?.prefix || '!'; }

  // Nummer ("2") oder Text ("ja") -> Index oder -1
  resolveOption(input) {
    const p = this.active; if (!p) return -1;
    const s = String(input ?? '').trim();
    if (/^\d+$/.test(s)) { const n = Number(s); return n >= 1 && n <= p.options.length ? n - 1 : -1; }
    const k = slug(s); if (!k) return -1;
    const exact = p.options.findIndex((o) => slug(o.text) === k);
    if (exact >= 0) return exact;
    const part = p.options.map((o, i) => [i, slug(o.text)]).filter(([, t]) => t.startsWith(k));
    return part.length === 1 ? part[0][0] : -1;
  }

  // ---------- Abstimmen ----------
  vote(voterId, voterName, index) {
    const p = this.active; if (!p) throw bad('Gerade läuft keine Umfrage');
    if (!Number.isInteger(index) || index < 0 || index >= p.options.length) throw bad('Ungültige Antwort (1–{n})', { n: p.options.length });
    const changed = voterId in p.votes && p.votes[voterId] !== index;
    p.votes[voterId] = index; p.names[voterId] = String(voterName || voterId).slice(0, 32);
    this.app.save();
    this.emit('change');
    const result = { option: p.options[index].text, changed, total: Object.keys(p.votes).length };
    setTimeout(() => { try { this.checkAllVoted(); } catch { /* Umfrage schon beendet */ } }, 0); // nach der Bestätigung im Chat
    return result;
  }

  counts(p = this.active) {
    const c = p.options.map(() => 0);
    for (const i of Object.values(p.votes)) if (c[i] !== undefined) c[i]++;
    return c;
  }

  // Beendet früher, wenn alle gerade online befindlichen Teammitglieder abgestimmt haben
  checkAllVoted() {
    const p = this.active; if (!p) return false;
    const online = (this.rust.s?.team?.members || []).filter((m) => m.isOnline);
    if (online.length && online.every((m) => m.steamId in p.votes)) { this.end('alle haben abgestimmt'); return true; }
    return false;
  }

  // ---------- Beenden ----------
  summary(p) {
    const c = this.counts(p), total = c.reduce((a, b) => a + b, 0);
    if (!total) return tr('Umfrage beendet: {q} – keine Stimmen', { q: p.question });
    const max = Math.max(...c); const win = c.map((n, i) => (n === max ? i : -1)).filter((i) => i >= 0);
    const lines = p.options.map((o, i) => `${o.text} ${c[i]} (${Math.round((c[i] / total) * 100)} %)`).join(', ');
    const verdict = win.length === 1 ? tr('Ergebnis: {a}', { a: p.options[win[0]].text }) : tr('Gleichstand: {a}', { a: win.map((i) => p.options[i].text).join(' / ') });
    return tr('Umfrage beendet: {q} – {lines} – {verdict}', { q: p.question, lines, verdict });
  }

  end(reason = 'beendet') {
    const p = this.active; if (!p) throw bad('Gerade läuft keine Umfrage');
    const c = this.counts(p), total = c.reduce((a, b) => a + b, 0);
    const text = this.summary(p);
    const H = this.app.data.polls.history;
    H.unshift({ id: p.id, question: p.question, by: p.by, endedAt: Date.now(), reason, total,
      options: p.options.map((o, i) => ({ text: o.text, votes: c[i] })) });
    H.length = Math.min(H.length, POLL.historySize);
    this.app.data.polls.active = null; this.app.save();
    this.rust.event('poll', text);
    this.emit('change');
    return { text, total };
  }

  // Regelmäßig aufrufen (index.js)
  tick() {
    const p = this.active;
    if (p && p.endsAt <= Date.now()) this.end('Zeit abgelaufen');
  }

  // Darf diese Person die Umfrage vorzeitig beenden? (Ersteller oder Teamleader)
  canEnd(steamId, name) {
    const p = this.active; if (!p) return false;
    return p.by === name || String(this.rust.s?.team?.leader) === String(steamId);
  }

  // Für Webseite (ohne Rohdaten der Stimmenvergabe außer Namen pro Antwort)
  view() {
    const p = this.active;
    const active = p && {
      id: p.id, question: p.question, by: p.by, endsAt: p.endsAt, startedAt: p.startedAt, seconds: p.seconds,
      options: p.options.map((o, i) => ({ text: o.text, votes: this.counts(p)[i],
        voters: Object.entries(p.votes).filter(([, v]) => v === i).map(([id]) => p.names[id] || id) })),
      votes: p.votes,
    };
    return { active: active || null, history: this.app.data.polls.history, limits: POLL };
  }
}
