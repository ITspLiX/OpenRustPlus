import { randomUUID } from 'node:crypto';
import { STEAM_ID } from './steam-link.js';

const WEEK = 7 * 24 * 60 * 60 * 1000;
const resourceFor = (data, kind, id) => (kind === 'base' ? data.bases : kind === 'ship' ? data.ships : [])?.find((entry) => entry.id === id);
const mayManage = (resource, user) => user?.role === 'admin' || resource.createdBy === user?.username;
const cleanup = (data, now) => { data.builderInvites = (data.builderInvites || []).filter((invite) => invite.expiresAt > now && resourceFor(data, invite.kind, invite.resourceId)); };

export function createBuilderInvite(data, input, actor, users, now = Date.now()) {
  cleanup(data, now);
  const resource = resourceFor(data, input.kind, input.resourceId);
  if (!resource || !mayManage(resource, actor)) throw new Error('Only the builder owner can send invitations.');
  const steamId = String(input.steamId || '').trim();
  if (!STEAM_ID.test(steamId)) throw new Error('Enter a 17-digit Steam ID beginning with 7656119.');
  const recipient = users.find((user) => user.steamId === steamId);
  if (recipient?.username === actor.username) throw new Error('You already have access to this builder.');
  if (recipient && !['member', 'admin'].includes(recipient.role)) throw new Error('An administrator must give the recipient the member role before they can build.');
  const existing = data.builderInvites.find((invite) => invite.kind === input.kind && invite.resourceId === resource.id && invite.steamId === steamId);
  if (existing) return existing;
  if (data.builderInvites.length >= 1000 || data.builderInvites.filter((invite) => invite.invitedBy === actor.username).length >= 50) throw new Error('Too many pending invitations. Cancel old invitations first.');
  const invite = { id: randomUUID(), kind: input.kind, resourceId: resource.id, serverId: resource.serverId, steamId,
    recipient: recipient?.username || null, invitedBy: actor.username, createdAt: now, expiresAt: now + WEEK };
  data.builderInvites.push(invite);
  return invite;
}

export function listBuilderInvites(data, user, now = Date.now()) {
  cleanup(data, now);
  const describe = (invite) => {
    const resource = resourceFor(data, invite.kind, invite.resourceId);
    return { ...invite, name: resource.name, serverName: resource.serverName || '', href: `/${invite.kind === 'base' ? 'builder' : 'ship-builder'}.html?id=${encodeURIComponent(invite.resourceId)}` };
  };
  return {
    incoming: data.builderInvites.filter((invite) => (!invite.recipient || invite.recipient === user.username) && invite.steamId === user.steamId).map(describe),
    outgoing: data.builderInvites.filter((invite) => invite.invitedBy === user.username).map(describe),
  };
}

export function acceptBuilderInvite(data, id, user, users, now = Date.now()) {
  cleanup(data, now);
  const invite = data.builderInvites.find((entry) => entry.id === id && (!entry.recipient || entry.recipient === user.username) && entry.steamId === user.steamId);
  if (!invite) throw new Error('Invitation expired or belongs to another verified Steam account.');
  if (!['member', 'admin'].includes(user.role)) throw new Error('You need the member role to build. Ask an administrator.');
  const resource = resourceFor(data, invite.kind, invite.resourceId);
  const inviter = users.find((entry) => entry.username === invite.invitedBy);
  if (!inviter || !['member', 'admin'].includes(inviter.role) || !mayManage(resource, inviter)) throw new Error('The sender can no longer grant access to this builder.');
  resource.builderEditors ||= [resource.createdBy];
  if (!resource.builderEditors.includes(user.username)) resource.builderEditors.push(user.username);
  data.builderInvites = data.builderInvites.filter((entry) => entry.id !== id);
  return { kind: invite.kind, resource, href: `/${invite.kind === 'base' ? 'builder' : 'ship-builder'}.html?id=${encodeURIComponent(resource.id)}` };
}

export function removeBuilderInvite(data, id, user) {
  const invite = (data.builderInvites || []).find((entry) => entry.id === id);
  if (!invite || (invite.invitedBy !== user.username && !((!invite.recipient || invite.recipient === user.username) && invite.steamId === user.steamId))) throw new Error('Invitation not found.');
  data.builderInvites = data.builderInvites.filter((entry) => entry.id !== id);
}
export function cancelBuilderInvitesForUser(data, kind, resourceId, user) {
  if (!user) return;
  data.builderInvites = (data.builderInvites || []).filter((invite) => !(invite.kind === kind && invite.resourceId === resourceId &&
    (invite.recipient === user.username || (user.steamId && invite.steamId === user.steamId))));
}
