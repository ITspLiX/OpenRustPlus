import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { verifyDeployment } from '../scripts/deploy-manifest.mjs';

test('deployment verification detects corrupted, missing and unsafe manifest entries', async(t)=>{
  const root=await mkdtemp(path.join(tmpdir(),'orp-manifest-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(path.join(root,'public'));
  const content='release contents\n',file={path:'public/app.js',sha256:createHash('sha256').update(content).digest('hex')};
  const manifest=(files)=>writeFile(path.join(root,'DEPLOY-MANIFEST.json'),JSON.stringify({createdAt:'test',files}));
  await writeFile(path.join(root,'public','app.js'),content);await manifest([file]);
  assert.deepEqual(await verifyDeployment(root),{files:1,createdAt:'test'});
  await writeFile(path.join(root,'public','app.js'),'damaged');await assert.rejects(verifyDeployment(root),/Checksum mismatch/);
  await rm(path.join(root,'public','app.js'));await assert.rejects(verifyDeployment(root),{code:'ENOENT'});
  await writeFile(path.join(root,'public','app.js'),content);
  for(const name of ['../secret','/etc/passwd','C:/secret','public/../secret','public\\app.js','public//app.js']){
    await manifest([{...file,path:name}]);await assert.rejects(verifyDeployment(root),/Invalid manifest entry/);
  }
  await manifest([file,file]);await assert.rejects(verifyDeployment(root),/Duplicate/);
  await manifest([]);await assert.rejects(verifyDeployment(root),/Invalid manifest file list/);
});
