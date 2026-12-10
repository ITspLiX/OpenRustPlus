import { normalizeGenes } from './genetics-engine.js';
let workerPromise=null,activeStop=null;
export function stopGeneScanner(){activeStop?.();activeStop=null;}
export function scannedGenotypes(text){return [...new Set(String(text).toUpperCase().split(/[\r\n]+/).map(line=>normalizeGenes(line.replace(/[^GYHWX]/g,''))).filter(Boolean))];}
export async function recognizeGeneImage(image,onProgress=()=>{}){
 if(!workerPromise)workerPromise=(async()=>{
  const {default:Tesseract}=await import('./vendor/genetics-ocr/tesseract.esm.min.js');
  const {createWorker}=Tesseract;
  const worker=await createWorker('eng',1,{workerPath:'/vendor/genetics-ocr/worker.min.js',corePath:'/vendor/genetics-ocr',langPath:'/vendor/genetics-ocr',workerBlobURL:false,logger:m=>onProgress(m.status)});
  await worker.setParameters({tessedit_char_whitelist:'GYHWX',tessedit_pageseg_mode:'6',user_defined_dpi:'150'});return worker;
 })().catch(e=>{workerPromise=null;throw e;});
 const worker=await workerPromise;const {data}=await worker.recognize(image);return {genes:scannedGenotypes(data.text),confidence:data.confidence,text:data.text};
}
export function createGeneScanner(node,onImport){
 const root=node('details',{class:'genetics-scanner'},node('summary',{text:'Scan genes from image or screen · Beta'}));
 const status=node('p',{class:'dim','aria-live':'polite',text:'Select an image or share the game screen. Drag around the six gene letters, scan, then review before importing. Images are processed locally in this browser.'});
 const file=node('input',{type:'file',accept:'image/png,image/jpeg,image/webp','aria-label':'Gene screenshot'}),canvas=node('canvas',{class:'genetics-scanner-preview',width:800,height:300}),review=node('textarea',{rows:3,'aria-label':'Recognized genes',placeholder:'Recognized six-letter genes appear here for review.'});
 const source=document.createElement('canvas');let stream=null,video=null,region=null,drag=null,busy=false,timer=null,closed=false;
 const scan=node('button',{type:'button',text:'Scan selected region',disabled:'disabled'}),capture=node('button',{type:'button',text:'Capture frame',disabled:'disabled'});
 const auto=node('input',{type:'checkbox'});
 const stop=()=>{clearInterval(timer);timer=null;stream?.getTracks().forEach(t=>t.stop());stream=null;video?.pause();if(video)video.srcObject=null;video=null;capture.disabled=true;auto.checked=false;};
 activeStop=()=>{closed=true;stop();};
 const paint=()=>{canvas.width=Math.min(800,source.width);canvas.height=Math.max(1,Math.round(source.height*canvas.width/source.width));const c=canvas.getContext('2d');c.drawImage(source,0,0,canvas.width,canvas.height);if(region){c.strokeStyle='#42cfff';c.lineWidth=2;c.strokeRect(region.x*canvas.width,region.y*canvas.height,region.w*canvas.width,region.h*canvas.height);}scan.disabled=false;};
 const frame=()=>{if(!video?.videoWidth)return;source.width=video.videoWidth;source.height=video.videoHeight;source.getContext('2d').drawImage(video,0,0);paint();};
 const pos=e=>{const r=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};};
 canvas.addEventListener('pointerdown',e=>{if(!source.width)return;drag=pos(e);canvas.setPointerCapture(e.pointerId);});
 canvas.addEventListener('pointermove',e=>{if(!drag)return;const end=pos(e);region={x:Math.min(drag.x,end.x),y:Math.min(drag.y,end.y),w:Math.abs(end.x-drag.x),h:Math.abs(end.y-drag.y)};paint();});
 canvas.addEventListener('pointerup',()=>{drag=null;if(region?.w<.005||region?.h<.005)region=null;if(region)try{localStorage.setItem('orp.genetics.scanRegion',JSON.stringify(region));}catch{}paint();});
 file.addEventListener('change',async()=>{stop();const image=file.files?.[0];if(!image)return;if(image.size>20*1024*1024){status.textContent='Choose an image smaller than 20 MB.';return;}try{const bitmap=await createImageBitmap(image);if(bitmap.width*bitmap.height>40000000)throw new Error('Image dimensions are too large.');source.width=bitmap.width;source.height=bitmap.height;source.getContext('2d').drawImage(bitmap,0,0);bitmap.close();region=null;paint();}catch(e){status.textContent=e.message;}});
 const share=node('button',{type:'button',text:'Share game screen',onclick:async()=>{try{stop();if(!navigator.mediaDevices?.getDisplayMedia)throw new Error('Screen capture is unavailable in this browser. Use a screenshot instead.');stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});if(closed){stop();return;}video=document.createElement('video');video.muted=true;video.srcObject=stream;await video.play();try{const saved=JSON.parse(localStorage.getItem('orp.genetics.scanRegion'));if(saved&&['x','y','w','h'].every(k=>Number.isFinite(saved[k]))&&saved.w>0&&saved.h>0)region=saved;}catch{}frame();capture.disabled=false;stream.getVideoTracks()[0].addEventListener('ended',stop);status.textContent='Drag around the gene row, then scan. Capture a fresh frame when the displayed plant changes.';}catch(e){stop();status.textContent=e.message;}}});
 const run=async()=>{if(busy||!source.width)return;busy=true;scan.disabled=true;try{if(video)frame();const r=region||{x:0,y:0,w:1,h:1};const crop=document.createElement('canvas');const sw=Math.max(1,Math.round(r.w*source.width)),sh=Math.max(1,Math.round(r.h*source.height));const scale=Math.min(4,Math.max(1,180/sh));crop.width=Math.round(sw*scale);crop.height=Math.round(sh*scale);if(crop.width*crop.height>16000000)throw new Error('Select a smaller gene region.');crop.getContext('2d').drawImage(source,r.x*source.width,r.y*source.height,sw,sh,0,0,crop.width,crop.height);status.textContent='Loading local OCR and reading genes…';const result=await recognizeGeneImage(crop,message=>{if(!closed)status.textContent=message;});if(closed)return;const genes=[...new Set([...review.value.split(/\s+/).filter(normalizeGenes),...result.genes])];review.value=genes.join('\n');status.textContent=result.genes.length?'Found '+result.genes.length+' gene sequences. Review the letters before importing.':'No complete six-gene row detected. Select a tighter region or use a clearer screenshot.';}catch(e){if(!closed)status.textContent='Scan failed: '+e.message;}finally{busy=false;scan.disabled=false;}};
 scan.addEventListener('click',run);capture.addEventListener('click',frame);auto.addEventListener('change',()=>{clearInterval(timer);if(auto.checked&&stream)timer=setInterval(run,2000);else auto.checked=false;});
 root.append(status,file,node('div',{class:'genetics-toolbar'},share,capture,scan,node('button',{type:'button',text:'Stop screen capture',onclick:stop})),canvas,node('label',{},auto,' Read changing gene row every 2 seconds'),review,node('button',{type:'button',text:'Import reviewed genes',onclick:()=>onImport(review.value)}));return root;
}
window.addEventListener('beforeunload',()=>{stopGeneScanner();workerPromise?.then(w=>w.terminate()).catch(()=>{});});
