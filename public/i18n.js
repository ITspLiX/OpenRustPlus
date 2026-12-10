// English is the only supported interface and bot language.
import { EN } from './lang-en.js';

export const DEFAULT_LANG = 'en';

export const fill = (s, v) => (v ? String(s).replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(v, k) ? v[k] : m)) : String(s));
export const makeT = () => (s, v) => fill(EN[s] ?? s, v);

const botT = makeT();
export const tr = (s, v) => botT(s, v);

// Fehler mit Schlüssel: Meldung deutsch für Logs, Übersetzung beim Anzeigen (Chat oder Weboberfläche)
export class TError extends Error {
  constructor(key, vars) { super(fill(key, vars)); this.key = key; this.vars = vars; }
}
