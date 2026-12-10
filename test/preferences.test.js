import test from 'node:test';
import assert from 'node:assert/strict';
import { mergePreferences, setUserPreferences, getUserPreferences } from '../src/preferences.js';

test('theme preference is validated independently of legacy language values', () => {
  assert.deepEqual(mergePreferences({ theme: 'dark' }, { theme: 'light', lang: 'sl' }), { theme: 'dark' });
  assert.deepEqual(mergePreferences({ theme: 'taiga' }), { theme: 'taiga' });
  assert.deepEqual(mergePreferences({ theme: 'rust' }), { theme: 'rust' });
  assert.deepEqual(mergePreferences({ lang: 'ar' }), { theme: 'system' });
  assert.throws(() => mergePreferences({ theme: 'sepia' }), /Theme/);
});

test('preferences are isolated by authenticated username', () => {
  const users = {};
  setUserPreferences(users, 'alice', { theme: 'dark', lang: 'ar' });
  setUserPreferences(users, 'bob', { theme: 'light', lang: 'sl' });
  assert.deepEqual(getUserPreferences(users, 'alice'), { theme: 'dark' });
  assert.deepEqual(getUserPreferences(users, 'bob'), { theme: 'light' });
});
