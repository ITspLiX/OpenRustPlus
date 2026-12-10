import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {chromium} from 'playwright-core';
import {findBrowser} from '../public/tools/rustplus-config.mjs';
const root=path.resolve(import.meta.dirname,'..'),temp=await mkdtemp(path.join(tmpdir(),'orp-lab-audit-'));
const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
const origin=`http://127.0.0.1:${port}`,app=spawn(process.execPath,['src/index.js'],{cwd:root,windowsHide:true,env:{...process.env,DATA_DIR:path.join(temp,'data'),PORT:String(port),HOST:'127.0.0.1',DEMO_MODE:'1',ADMIN_PASSWORD:'temporary-lab-audit-only',COOKIE_SECURE:'0'},stdio:'ignore'});
let browser;const errors=[];
const clone=(genes,id='a')=>({id,name:'Clone '+id,crop:'Hemp',genes,group:''});
try{
 for(let i=0;i<100;i++){try{if((await fetch(origin+'/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({executablePath:findBrowser(),headless:true});
 const page=await browser.newPage({viewport:{width:1360,height:1000}});page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/genetics.html');await page.locator('.gene-manual-grid').waitFor();
 const state={plants:[clone('GGGYYY')],savedPlants:[null,clone('YYYYYY')],savedSets:[null,{id:'good',name:'Good batch',plants:[clone('GGGYYY')]}],bed:{cells:null},animals:[null],settings:{}};
 await page.evaluate(s=>localStorage.setItem('orp.genetics.v1',JSON.stringify(s)),state);await page.reload();await page.locator('.gene-manual-grid').waitFor();
 assert.equal(await page.locator('.gene-manual-sequence').first().textContent(),'GGGYYY');
 assert.equal(await page.getByRole('button',{name:'Find best clone',exact:true}).isEnabled(),true,'one source genotype can be copied into multiple slots');
 await page.locator('.gene-manual-sequence').first().focus();await page.getByRole('button',{name:'Find best clone',exact:true}).click();
 await page.locator('.genetics-existing-goal').waitFor();
 assert.equal(await page.locator('.genetics-result').count(),0);
 console.log('PASS recovered saved data, single source, one-click calculation after focusing unchanged genes');

 await page.locator('.gene-manual-sequence').first().fill('YYYYYY');await page.getByRole('button',{name:'Find best clone',exact:true}).click();
 await page.getByText('No improvement found with these settings.',{exact:false}).waitFor();assert.equal(await page.locator('.genetics-result').count(),0);
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('orp.genetics.v1')).plants[0].genes),'YYYYYY');
 console.log('PASS edited genes used immediately without consuming the calculate click');
 await page.locator('.gene-manual-sequence').nth(1).fill('HYYXGY');await page.locator('.genetics-bulk-import textarea').focus();
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('orp.genetics.v1')).plants.length),2);
 await page.getByLabel('Gene 1 for clone 2',{exact:true}).selectOption('G');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('orp.genetics.v1')).plants[1].genes),'GYYXGY');
 assert.equal(await page.locator('.gene-manual-sequence').nth(1).textContent(),'GYYXGY');
 console.log('PASS append one clone and edit individual slots without clearing existing input');

 await page.locator('.gene-manual-sequence').first().fill('INVALID');await page.locator('.genetics-bulk-import textarea').focus();
 assert.match(await page.locator('.genetics-import-status').textContent(),/Invalid genes/);assert.equal(await page.locator('.gene-manual-sequence').first().textContent(),'YYYYYY');
 await page.locator('.genetics-import-options').evaluate(e=>e.open=true);
 await page.locator('.genetics-import-options label').filter({hasText:'Plant type (default: Hemp)'}).locator('select').selectOption('Black Berry');
 await page.locator('.genetics-bulk-import textarea').fill('DRAFT');
 await page.getByRole('button',{name:/^Saved \(/}).click();await page.getByRole('button',{name:'Current clones',exact:true}).click();
 assert.equal(await page.locator('.genetics-bulk-import textarea').inputValue(),'DRAFT');assert.equal(await page.locator('.genetics-import-options label').filter({hasText:'Plant type (default: Hemp)'}).locator('select').inputValue(),'Black Berry');
 console.log('PASS invalid manual input is reported and bulk draft/crop survive internal navigation');

 await page.locator('.genetics-import-options').evaluate(e=>e.open=true);await page.locator('.genetics-import-options label').filter({hasText:'Plant type (default: Hemp)'}).locator('select').selectOption('Hemp');
 await page.locator('.genetics-bulk-import textarea').fill('GGGGGG\nYYYYYY');await page.locator('.genetics-bulk-import').evaluate(e=>e.requestSubmit());
 await page.locator('.genetics-tools-menu').evaluate(e=>e.open=true);await page.getByRole('button',{name:'Farm Planner',exact:true}).click();
 await page.locator('.farm-cell select').first().selectOption({index:1});assert.equal(await page.locator('.farm-cell').first().locator('.gene-strip').getAttribute('aria-label'),'Genes GGGGGG');
 await page.locator('.farm-cell select').first().selectOption({index:2});assert.equal(await page.locator('.farm-cell').first().locator('.gene-strip').getAttribute('aria-label'),'Genes YYYYYY');
 console.log('PASS farm selection immediately redraws the selected genes');

 await page.getByRole('button',{name:'Breeding',exact:true}).click();
 await page.evaluate(()=>{window.__RealWorker=window.Worker;window.Worker=class{constructor(){this.handlers={};}addEventListener(k,fn){this.handlers[k]=fn;}postMessage(data){this.timer=setTimeout(()=>this.handlers.message?.({data:{id:data.id,routes:[]}}),1000);}terminate(){clearTimeout(this.timer);}};});
 await page.getByRole('button',{name:'Find best clone',exact:true}).click();await page.locator('.genetics-calculation-settings').evaluate(e=>e.open=true);
 await page.getByLabel('Score Y',{exact:true}).fill('2');await page.getByLabel('Score Y',{exact:true}).press('Tab');
 await page.waitForTimeout(1200);assert.equal(await page.locator('.genetics-result').count(),0);assert.equal(await page.getByRole('button',{name:'Find best clone',exact:true}).isEnabled(),true);
 await page.evaluate(()=>window.Worker=window.__RealWorker);
 console.log('PASS changing advanced settings cancels old workers and leaves no stale result');

 // Drive pagination with deterministic worker output, not an expensive artificial search.
 await page.evaluate(()=>{window.Worker=class{constructor(){this.handlers={};}addEventListener(k,fn){this.handlers[k]=fn;}postMessage(data){const genes=['GGGYYY','GGYYYY','GGGGYY','GGGGGY','YYYYYY','GGGGGG','HHYYYY','HHHYYY','HHHHYY','HHHHHY','HHHHHH','GHHYYY','GGHHYY','GHHHYY','GHYYYY'];const routes=genes.map((genes,i)=>({center:data.plants[0],neighbors:[data.plants[1]],genes,counts:Object.fromEntries([...'GYHWX'].map(g=>[g,[...genes].filter(x=>x===g).length])),goalMatches:6-i/100,goalDistance:i,exact:i===0,chance:1,score:6,ambiguousSlots:[],slotOutcomes:[...genes].map(gene=>[{gene,probability:1}]),orderDependent:false}));setTimeout(()=>this.handlers.message?.({data:{id:data.id,routes}}),20);}terminate(){}};});
 await page.getByRole('button',{name:'Find best clone',exact:true}).click();await page.locator('.genetics-result-pagination').first().waitFor();
 await page.getByRole('button',{name:'Next results',exact:true}).first().click();
 assert.equal(await page.locator('[data-result-rank="13"]').isVisible(),true,'next page first card stays visible outside collapsed alternatives');
 assert.equal(await page.getByRole('button',{name:'Previous results',exact:true}).first().isVisible(),true);
 console.log('PASS second result page and navigation remain visible');

 await page.setViewportSize({width:390,height:844});await page.reload();await page.locator('.gene-manual-grid').waitFor({state:'attached'});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.evaluate(()=>Object.defineProperty(Storage.prototype,'setItem',{value(){throw new DOMException('Storage full','QuotaExceededError');},configurable:true}));
 await page.locator('.genetics-bulk-import textarea').fill('HHHHHH');await page.locator('.genetics-bulk-import').evaluate(e=>e.requestSubmit());
 assert.match(await page.locator('#geneticsStorageStatus').textContent(),/only in this tab/);assert.equal(await page.locator('#plantCount').textContent(),'1');
 console.log('PASS mobile width and unavailable storage preserve usable in-tab input with visible warning');
 await mkdir(path.resolve('../Versions/ui-qa'),{recursive:true});await page.screenshot({path:path.resolve('../Versions/ui-qa/genetics-audit-r56-mobile.png'),fullPage:true});
 assert.deepEqual(errors,[]);console.log('Genetics Lab focused browser audit passed.');
}finally{await browser?.close();app.kill();await new Promise(r=>setTimeout(r,500));if(temp.startsWith(path.join(tmpdir(),'orp-lab-audit-')))await rm(temp,{recursive:true,force:true,maxRetries:5,retryDelay:300});}
