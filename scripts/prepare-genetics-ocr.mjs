import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),out=path.join(root,'public/vendor/genetics-ocr');
await fs.mkdir(out,{recursive:true});
for(const file of ['tesseract.esm.min.js','worker.min.js','tesseract.min.js.LICENSE.txt','worker.min.js.LICENSE.txt'])await fs.copyFile(path.join(root,'node_modules/tesseract.js/dist',file),path.join(out,file));
for(const file of await fs.readdir(path.join(root,'node_modules/tesseract.js-core')))if(file.endsWith('.wasm.js')||file==='LICENSE')await fs.copyFile(path.join(root,'node_modules/tesseract.js-core',file),path.join(out,file==='LICENSE'?'CORE-LICENSE.txt':file));
await fs.copyFile(path.join(root,'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'),path.join(out,'eng.traineddata.gz'));
console.log('Prepared locally hosted Genetics OCR runtime and English model.');

await fs.copyFile(path.join(root,'node_modules/tesseract.js-core/LICENSE'),path.join(out,'TESSERACT-LICENSE.txt'));
