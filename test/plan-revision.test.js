import test from 'node:test';
import assert from 'node:assert/strict';
import {checkPlanRevision} from '../src/plan-revision.js';
test('shared plan revisions reject stale and malformed edits while retaining legacy compatibility',()=>{
  checkPlanRevision({revision:2},2); checkPlanRevision(null,0); checkPlanRevision({revision:2},undefined);
  assert.throws(()=>checkPlanRevision({revision:2},1),{code:409});
  for(const revision of [-1,null,'2',NaN,Infinity,1.5])assert.throws(()=>checkPlanRevision({revision:2},revision),{code:400});
});
