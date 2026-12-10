import { randomBytes } from 'node:crypto';
import { setTemporaryPassword } from '../src/auth.js';

const username = String(process.argv[2] || '').trim();
const hours = Number(process.argv[3] || 24);
if (!username || !Number.isFinite(hours) || hours < 1 || hours > 24) {
  console.error('Usage: node scripts/set-temporary-password.mjs <username> [hours: 1-24]');
  process.exitCode = 2;
} else {
  const password = randomBytes(24).toString('base64url');
  const expiresAt = Date.now() + hours * 3600_000;
  setTemporaryPassword(username, password, expiresAt);
  console.log(`Temporary one-use password for ${username}: ${password}`);
  console.log(`Expires: ${new Date(expiresAt).toISOString()}`);
}
