import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptBuilderInvite, createBuilderInvite, listBuilderInvites, removeBuilderInvite, cancelBuilderInvitesForUser } from '../src/builder-invites.js';

function setup(kind = 'base') {
  const owner = { username: 'owner', role: 'member' }, guest = { username: 'guest', role: 'member', steamId: '76561198000000001' };
  const resource = { id: 'plan-1', serverId: 'server-1', name: 'Shared build', createdBy: owner.username, builderEditors: ['owner', 'existing'] };
  const data = { bases: kind === 'base' ? [resource] : [], ships: kind === 'ship' ? [resource] : [] }, users = [owner, guest];
  const input = { kind, resourceId: resource.id, steamId: guest.steamId };
  return { owner, guest, resource, data, users, input };
}

test('Steam builder invitations require acceptance by the verified recipient and preserve existing editors', () => {
  for (const kind of ['base', 'ship']) {
    const s = setup(kind), invite = createBuilderInvite(s.data, s.input, s.owner, s.users, 1000);
    assert.equal(s.resource.builderEditors.includes('guest'), false);
    assert.equal(listBuilderInvites(s.data, s.guest, 1001).incoming.length, 1);
    assert.equal(createBuilderInvite(s.data, s.input, s.owner, s.users, 1002).id, invite.id);
    assert.throws(() => acceptBuilderInvite(s.data, invite.id, { ...s.guest, steamId: '76561198000000002' }, s.users, 1003), /another verified/);
    const result = acceptBuilderInvite(s.data, invite.id, s.guest, s.users, 1004);
    assert.equal(result.kind, kind); assert.match(result.href, /id=plan-1$/);
    assert.deepEqual(s.resource.builderEditors, ['owner', 'existing', 'guest']);
    assert.throws(() => acceptBuilderInvite(s.data, invite.id, s.guest, s.users, 1005), /expired/);
  }
});

test('builder invitations reject unauthorized senders, unverified IDs, demoted inviters and expired requests', () => {
  const s = setup();
  assert.throws(() => createBuilderInvite(s.data, s.input, s.guest, s.users, 1000), /Only the builder owner/);
  assert.throws(() => createBuilderInvite(s.data, { ...s.input, steamId: 'invalid' }, s.owner, s.users, 1000), /17-digit/);
  const invite = createBuilderInvite(s.data, s.input, s.owner, s.users, 1000);
  s.owner.role = 'viewer';
  assert.throws(() => acceptBuilderInvite(s.data, invite.id, s.guest, s.users, 1001), /sender can no longer/);
  s.owner.role = 'member';
  assert.throws(() => acceptBuilderInvite(s.data, invite.id, s.guest, s.users, invite.expiresAt), /expired/);
  assert.equal(s.resource.builderEditors.includes('guest'), false);
});
test('builder invitations can wait for a Steam user to join without granting installation membership', () => {
  const s = setup(), users = [s.owner];
  const invite = createBuilderInvite(s.data, s.input, s.owner, users, 1000);
  assert.equal(invite.recipient, null);
  const newcomer = { ...s.guest, role: 'viewer' }; users.push(newcomer);
  assert.equal(listBuilderInvites(s.data, newcomer, 1001).incoming.length, 1);
  assert.throws(() => acceptBuilderInvite(s.data, invite.id, newcomer, users, 1002), /member role/);
  assert.equal(newcomer.role, 'viewer'); assert.equal(s.resource.builderEditors.includes(newcomer.username), false);
  newcomer.role = 'member';
  assert.equal(acceptBuilderInvite(s.data, invite.id, newcomer, users, 1003).resource.id, s.resource.id);
});

test('invitation decline/cancel is restricted to the sender and verified recipient', () => {
  const s = setup(), invite = createBuilderInvite(s.data, s.input, s.owner, s.users);
  assert.throws(() => removeBuilderInvite(s.data, invite.id, { username: 'other', steamId: s.guest.steamId }), /not found/);
  removeBuilderInvite(s.data, invite.id, s.guest);
  assert.deepEqual(s.data.builderInvites, []);
  assert.deepEqual(s.resource.builderEditors, ['owner', 'existing']);
});
test('revoking base or ship rights cancels pre-registration invitations by Steam identity', () => {
  for (const kind of ['base', 'ship']) {
    const s = setup(kind);
    const invite = createBuilderInvite(s.data, s.input, s.owner, [s.owner], 1000);
    assert.equal(invite.recipient, null);
    cancelBuilderInvitesForUser(s.data, kind, s.resource.id, s.guest);
    assert.throws(() => acceptBuilderInvite(s.data, invite.id, s.guest, s.users, 1001), /expired/);
  }
});
