import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionStillValid } from '../public/session-recovery.js';

test('session recovery stops policy and authentication failures but retries network outages', async()=>{
  assert.equal(await sessionStillValid(1008,()=>{throw Error('Must not fetch');}),false);
  for(const status of [401,403])assert.equal(await sessionStillValid(1006,async()=>({status})),false);
  for(const status of [200,429,500,503])assert.equal(await sessionStillValid(1006,async(url,options)=>{
    assert.equal(url,'/api/me'); assert.equal(options.cache,'no-store'); assert.ok(options.signal); return {status};
  }),true);
  assert.equal(await sessionStillValid(1006,async()=>{throw Error('Offline');}),true);
});
