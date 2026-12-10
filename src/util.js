// Hilfsfunktionen: Grid-Berechnung, Zeitformate, Texte
import { tr } from '../public/i18n.js';

export const GRID_SIZE = 146.28571428571428;

export function colLabel(i) {
  let s = '';
  i = Math.floor(i);
  do { s = String.fromCharCode(65 + (i % 26)) + s; i = Math.floor(i / 26) - 1; } while (i >= 0);
  return s;
}

export function gridOf(x, y, mapSize) {
  if (!mapSize || x < 0 || y < 0 || x > mapSize || y > mapSize) return tr('außerhalb');
  return colLabel(x / GRID_SIZE) + Math.floor((mapSize - y) / GRID_SIZE);
}

export function fmtDur(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60;
  if (d) return tr('{d} T {h} Std', { d, h });
  if (h) return tr('{h} Std {m} Min', { h, m: mi });
  return tr('{m} Min', { m: mi });
}

export function fmtClock(hours) {
  const h = Math.floor(hours) % 24, m = Math.floor((hours % 1) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const slug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function deepMerge(base, extra) {
  if (!extra || typeof extra !== 'object' || Array.isArray(extra)) return base;
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(extra)) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && base?.[k] && typeof base[k] === 'object'
      ? deepMerge(base[k], v) : v;
  }
  return out;
}

// Rust-Teamchat: max ~128 Zeichen, "<" kann Rich-Text-Tags auslösen
export function splitChat(text, max = 120) {
  const clean = String(text).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  const out = [];
  let cur = '';
  for (const w of clean.split(' ')) {
    if ((cur + ' ' + w).trim().length > max) { if (cur) out.push(cur); cur = w.slice(0, max); }
    else cur = (cur + ' ' + w).trim();
  }
  if (cur) out.push(cur);
  return out;
}
