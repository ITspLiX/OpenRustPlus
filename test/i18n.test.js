import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EN } from '../public/lang-en.js';
import { DEFAULT_LANG, makeT, fill, TError, tr } from '../public/i18n.js';

// Liest alle Zeichenketten aus dem ersten Argument von name(...) (auch aus Bedingungen a ? 'x' : 'y')
function firstArgLiterals(src, name) {
  const out = []; const re = new RegExp(`(?<![\\w$.])${name}\\(`, 'g'); let m;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length, depth = 0;
    for (; i < src.length; i++) {
      const c = src[i];
      if (c === '(' || c === '[' || c === '{') depth++;
      else if (c === ')' || c === ']' || c === '}') { if (depth === 0) break; depth--; }
      else if (c === ',' && depth === 0) break;
      else if (c === "'" || c === '"' || c === '`') {
        let j = i + 1, s = '';
        while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; s += src[j]; j++; }
        if (depth === 0 && !(c === '`' && s.includes('${'))) out.push(s);
        i = j;
      }
    }
  }
  return out;
}
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join(',');

function keysOf() {
  const keys = new Set();
  for (const k of firstArgLiterals(read('public/app.js'), 't')) keys.add(k);
  for (const f of fs.readdirSync(new URL('../src', import.meta.url)).filter((x) => x.endsWith('.js'))) {
    const s = read(`src/${f}`);
    for (const n of ['tr', 'bad', 'TError']) for (const k of firstArgLiterals(s, n)) keys.add(k);
    for (const m of s.matchAll(/\bhelp:\s*'((?:[^'\\]|\\.)*)'/g)) keys.add(m[1].replace(/\\'/g, "'"));
  }
  const rust = read('src/rust.js');
  for (const m of read('src/rust.js').match(/const EVENT_TEXT = \{[\s\S]*?\};/)[0].matchAll(/'([^']+ [^']*)'/g)) keys.add(m[1]);
  void rust;
  return [...keys].filter((k) => /[A-Za-zÄÖÜäöüß]{2}/.test(k));
}

test('Jeder übersetzbare Text im Code hat eine englische Übersetzung', () => {
  const missing = keysOf().filter((k) => !(k in EN));
  assert.deepEqual(missing, [], `Fehlende Übersetzungen:\n${missing.join('\n')}`);
});

test('Platzhalter stimmen in Original und Übersetzung überein', () => {
  const bad = Object.entries(EN).filter(([k, v]) => ph(k) !== ph(v)).map(([k]) => k);
  assert.deepEqual(bad, []);
});

test('Keine leeren Übersetzungen', () => {
  assert.deepEqual(Object.entries(EN).filter(([, v]) => !String(v).trim()).map(([k]) => k), []);
});

test('English is the only interface and bot language', () => {
  assert.equal(DEFAULT_LANG, 'en');
  const app = read('public/app.js'), html = read('public/index.html'), css = read('public/style.css');
  assert.doesNotMatch(app, /lang-sel|BOT_LANGS|botLang|orp\.lang/);
  assert.doesNotMatch(html, /lang-sel|Sprache/);
  assert.doesNotMatch(css, /lang-sel/);
  assert.equal(makeT()('Anmelden'), 'Sign in');
  assert.equal(tr('Keine Timer'), 'No timers');
  assert.equal(tr('Untranslated entry'), 'Untranslated entry');
});

test('fill / makeT: placeholders and English fallback', () => {
  assert.equal(fill('Hallo {name}!', { name: 'Chris' }), 'Hallo Chris!');
  assert.equal(fill('Hallo {name}!', {}), 'Hallo {name}!');
  assert.equal(makeT()('Keine Timer'), 'No timers');
  assert.equal(makeT()('Ein Text ohne Übersetzung {x}', { x: 1 }), 'Ein Text ohne Übersetzung 1');
});

test('Bot messages and TError use English', () => {
  const e = new TError('Mindestens {n} Antworten nötig', { n: 2 });
  assert.equal(e.message, 'Mindestens 2 Antworten nötig'); // Logs retain the source key
  assert.equal(tr(e.key, e.vars), 'At least 2 answers required');
});
