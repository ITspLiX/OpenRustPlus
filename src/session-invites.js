import { randomBytes, createHash } from 'node:crypto';
const hash = (code) => createHash('sha256').update(code).digest('hex');
export function issueSessionInvite(data, sender, now = Date.now()) {
  if (sender.role !== 'admin') throw new Error('Only administrators can invite dashboard members.');
  data.sessionInvites = (data.sessionInvites || []).filter((i) => i.expiresAt > now);
  if (data.sessionInvites.length >= 100) throw new Error('Too many active session invitations.');
  const code = randomBytes(32).toString('base64url'), expiresAt = now + 24 * 3600_000;
  const id = randomBytes(16).toString('hex');
  data.sessionInvites.push({ id, hash: hash(code), invitedBy: sender.username, expiresAt });
  return { id, code, expiresAt };
}
export function revokeSessionInvite(data, id, sender) {
  if (sender.role !== 'admin') throw new Error('Only administrators can revoke invitations.');
  data.sessionInvites = (data.sessionInvites || []).filter((invite) => invite.id !== id);
}
export function acceptSessionInvite(data, code, user, users, now = Date.now()) {
  if (typeof code !== 'string' || !/^[\w-]{43}$/.test(code)) throw new Error('Invalid session invitation.');
  const invite = (data.sessionInvites || []).find((i) => i.hash === hash(code) && i.expiresAt > now);
  if (!invite || !users.some((u) => u.username === invite.invitedBy && u.role === 'admin')) throw new Error('Session invitation expired or was withdrawn.');
  if (!users.some((u) => u.username === user.username)) throw new Error('Sign in before accepting this invitation.');
  data.sessionInvites = data.sessionInvites.filter((i) => i !== invite);
  return user.role === 'viewer' ? 'member' : user.role;
}
