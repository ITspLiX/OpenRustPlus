import {readFileSync,existsSync,readdirSync,statSync} from 'node:fs';import {createHash} from 'node:crypto';import path from 'node:path';
export const shaFile=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
export function connectFingerprint(root){
 const files=[];function walk(dir){if(!existsSync(dir))return;for(const name of readdirSync(dir).sort()){const file=path.join(dir,name);if(statSync(file).isDirectory())walk(file);else files.push(file);}}
 walk(path.join(root,'vendor','connect-node'));walk(path.join(root,'vendor','connect-audio'));
 for(const name of readdirSync(path.join(root,'public','tools')).sort())if(/\.(cs|mjs|ps1)$/.test(name)||name==='audio-fingerprints.json')files.push(path.join(root,'public','tools',name));
 for(const name of readdirSync(path.join(root,'test')).sort())if(name.endsWith('.cs'))files.push(path.join(root,'test',name));
 for(const name of ['scripts/build-connect.mjs','scripts/sign-connect.ps1','scripts/test-connect.mjs','scripts/connect-build-cache.mjs','docs/windows-connect.md'])files.push(path.join(root,name));
 const hash=createHash('sha256');hash.update('connect-cache-v2\0'+process.version+'\0'+(process.env.ORP_SIGN_CERT_THUMBPRINT||'unsigned')+'\0'+(process.env.ORP_SIGN_TIMESTAMP_URL||'')+'\0');for(const file of files.sort())hash.update(path.relative(root,file).replaceAll('\\','/')+'\0'+shaFile(file)+'\0');return hash.digest('hex');
}
export function validConnectCache(cache,key,artifacts){return cache?.buildId===key&&artifacts.every(file=>existsSync(file)&&cache.artifacts?.[path.basename(file)]===shaFile(file));}
