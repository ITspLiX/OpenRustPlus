import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {shaFile,validConnectCache,connectFingerprint} from '../scripts/connect-build-cache.mjs';
test('client artifact reuse requires matching inputs and intact artifact bytes',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orp-cache-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const artifact=path.join(dir,'client.zip');fs.writeFileSync(artifact,'build');const cache={buildId:'same',artifacts:{'client.zip':shaFile(artifact)}};assert.equal(validConnectCache(cache,'same',[artifact]),true);assert.equal(validConnectCache(cache,'changed',[artifact]),false);fs.writeFileSync(artifact,'corrupt');assert.equal(validConnectCache(cache,'same',[artifact]),false);fs.unlinkSync(artifact);assert.equal(validConnectCache(cache,'same',[artifact]),false);
});
test('switching between unsigned and signing identities invalidates the client cache',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orp-sign-fingerprint-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 for(const folder of ['public/tools','test','scripts','docs'])fs.mkdirSync(path.join(dir,folder),{recursive:true});
 for(const file of ['scripts/build-connect.mjs','scripts/sign-connect.ps1','scripts/test-connect.mjs','scripts/connect-build-cache.mjs','docs/windows-connect.md'])fs.writeFileSync(path.join(dir,file),'input');
 const original=process.env.ORP_SIGN_CERT_THUMBPRINT;
 try{delete process.env.ORP_SIGN_CERT_THUMBPRINT;const unsigned=connectFingerprint(dir);process.env.ORP_SIGN_CERT_THUMBPRINT='a'.repeat(40);const first=connectFingerprint(dir);assert.notEqual(first,unsigned);process.env.ORP_SIGN_CERT_THUMBPRINT='b'.repeat(40);assert.notEqual(connectFingerprint(dir),first);}
 finally{if(original===undefined)delete process.env.ORP_SIGN_CERT_THUMBPRINT;else process.env.ORP_SIGN_CERT_THUMBPRINT=original;}
});
test('web-only changes preserve the client fingerprint while client sources and checks invalidate it',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orp-fingerprint-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));for(const folder of ['public/tools','test','scripts','docs'])fs.mkdirSync(path.join(dir,folder),{recursive:true});for(const name of ['scripts/build-connect.mjs','scripts/sign-connect.ps1','scripts/test-connect.mjs','scripts/connect-build-cache.mjs','docs/windows-connect.md','public/tools/Connect.cs','test/connect-ui-checks.cs'])fs.writeFileSync(path.join(dir,name),'source');const first=connectFingerprint(dir);fs.writeFileSync(path.join(dir,'public/app.js'),'web-only');assert.equal(connectFingerprint(dir),first);fs.writeFileSync(path.join(dir,'public/tools/Connect.cs'),'updated client');const next=connectFingerprint(dir);assert.notEqual(next,first);fs.writeFileSync(path.join(dir,'test/connect-ui-checks.cs'),'updated checks');assert.notEqual(connectFingerprint(dir),next);
});
