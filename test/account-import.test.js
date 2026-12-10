import test from 'node:test';
import assert from 'node:assert/strict';
import { createImportCodes, validImportedConfig } from '../src/account-import.js';

test('import codes are unguessable, expire, and are single-use', () => {
  let now = 1000; const codes = createImportCodes({ now: () => now, ttlMs: 5000 });
  const issued = codes.issue('admin');
  assert.match(issued.code, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(codes.consume('wrong'), null);
  assert.deepEqual(codes.consume(issued.code), { username: 'admin', expiresAt: 6000, id: issued.id });
  assert.equal(codes.consume(issued.code), null);
  const expired = codes.issue('admin'); now += 5001; assert.equal(codes.consume(expired.code), null);
});

test('import receipts report lifecycle only to their issuer and never expose credentials',()=>{
  let now=1000;const codes=createImportCodes({now:()=>now,ttlMs:5000,maxActive:1});
  const ticket=codes.issue('owner');assert.deepEqual(codes.status(ticket.id,'owner'),{state:'waiting',expiresAt:6000});
  assert.equal(codes.status(ticket.id,'other'),null);
  codes.consume(ticket.code);assert.equal(codes.status(ticket.id,'owner').state,'importing');
  assert.equal(codes.revoke(ticket.code,'owner'),false);
  codes.finish(ticket.id,true);assert.equal(codes.status(ticket.id,'owner').state,'completed');
  assert.equal(JSON.stringify(codes.status(ticket.id,'owner')).includes(ticket.code),false);
  const failed=codes.issue('owner');codes.consume(failed.code);codes.finish(failed.id,false);assert.equal(codes.status(failed.id,'owner').state,'failed');
  const expired=codes.issue('owner');now=6001;assert.equal(codes.status(expired.id,'owner').state,'expired');
  now=66001;assert.equal(codes.status(ticket.id,'owner'),null);
});

test('direct import requires bounded FCM credentials and Rust+ tokens', () => {
  const valid = { fcm_credentials: { gcm: { androidId: '123456789', securityToken: '987654321' }, fcm: { token: 'fcm-token-value' } }, expo_push_token: 'Expo-token', rustplus_auth_token: 'RustPlus-auth-token' };
  assert.equal(validImportedConfig(valid), true);
  assert.equal(validImportedConfig({ ...valid, fcm_credentials: { ...valid.fcm_credentials, gcm: { androidId: 'not-numeric', securityToken: 'x' } } }), false);
  assert.equal(validImportedConfig({ ...valid, rustplus_auth_token: '' }), false);
});

test('only the issuing administrator can revoke a pending import code', () => {
  let now = 1000;
  const codes = createImportCodes({ now: () => now, ttlMs: 5000 });
  const ticket = codes.issue('owner');
  assert.equal(codes.revoke(ticket.code, 'other'), false);
  assert.equal(codes.revoke(ticket.code, 'owner'), true);
  assert.equal(codes.consume(ticket.code), null);
  assert.equal(codes.revoke(ticket.code, 'owner'), false);
  const expired = codes.issue('owner'); now += 5001;
  assert.equal(codes.revoke(expired.code, 'owner'), false);
  assert.equal(codes.revoke(null, 'owner'), false);
});
