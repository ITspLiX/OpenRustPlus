export const DEFAULT_PREFERENCES = Object.freeze({ theme: 'system' });
export function mergePreferences(input, previous = DEFAULT_PREFERENCES) {
  const b = input || {};
  if (b.theme !== undefined && !isTheme(b.theme)) throw new Error('Ungültiges Theme');
  return { theme: b.theme ?? previous.theme };
}
export function getUserPreferences(users, username) { return mergePreferences(users[username]); }
export function setUserPreferences(users, username, input) {
  users[username] = mergePreferences(input, getUserPreferences(users, username));
  return users[username];
}
import { isTheme } from '../public/theme-catalog.js';
