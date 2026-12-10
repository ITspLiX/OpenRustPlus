import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {normalizeConveyorRules,gameConveyorFilter} from '../public/conveyor-format.js';
const source=path.resolve(process.argv[2]||'../filters'),out=path.resolve('public/conveyor-presets');await fs.mkdir(out,{recursive:true});
const presets=[];
for(const name of (await fs.readdir(source)).filter(n=>/\.(json|txt)$/i.test(n)).sort()){
 const raw=await fs.readFile(path.join(source,name));const data=JSON.parse(raw.toString('utf8').replace(/^\uFEFF/,''));
 const normalized=gameConveyorFilter({rules:normalizeConveyorRules(data)});
 if(JSON.stringify(normalized)!==JSON.stringify(data))throw new Error('Preset must round-trip exactly: '+name);
 const id=name.replace(/\.(json|txt)$/i,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
 const file=id+'.json';await fs.writeFile(path.join(out,file),raw);
 presets.push({id,name:name.replace(/\.(json|txt)$/i,''),file,ruleCount:data.length,sha256:createHash('sha256').update(raw).digest('hex'),originalFile:name});
}
await fs.writeFile(path.join(out,'index.json'),JSON.stringify({presets},null,2)+'\n');console.log('Verified and bundled '+presets.length+' native JSON presets.');
