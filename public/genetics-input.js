import {normalizeGenes} from './genetics-engine.js';
export function applyPlantBatch(current,imported,{mode='replace',limit=24}={}){
 if(!['replace','append'].includes(mode))throw new Error('Choose Replace or Append.');
 if(!Array.isArray(imported)||!imported.length)throw new Error('No valid clones found. Current input was not changed.');
 const incoming=imported.map(p=>{const genes=normalizeGenes(p?.genes);if(!genes)throw new Error('Every clone needs exactly six valid genes. Current input was not changed.');return {...p,genes};});
 const existing=mode==='append'?(Array.isArray(current)?current:[]):[];
 if(existing.length+incoming.length>limit)throw new Error(mode==='append'?'Only '+Math.max(0,limit-existing.length)+' slots are free. Choose Replace current input or use a smaller list. Nothing was imported.':'This list has '+incoming.length+' clones; the limit is '+limit+'. Nothing was imported.');
 return [...existing,...incoming];
}
export function breedingInputSignature(plants,goal,settings){return JSON.stringify({plants:(plants||[]).map(p=>({id:p.id,name:p.name,crop:p.crop,genes:normalizeGenes(p.genes)})),goal:goal||'',settings});}
