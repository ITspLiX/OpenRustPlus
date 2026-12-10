import {normalizeGenes} from './genetics-engine.js';
import {PLANT_CROPS} from './plant-gene-profile.js';
export const defaultLabSettings=()=>({workerCount:1,stopAtGoal:false,allowTies:false,enumerateTies:true,excludeExisting:true,targetGenes:null,minNeighbors:1,maxNeighbors:4,generations:3,nextGenerationPlants:12,withRepetitions:true,geneScores:{G:1,Y:1,H:1,W:0,X:0},minimumScore:0,resultLimit:48});
export function normalizeLabState(value){
 const crops=new Set(PLANT_CROPS.map(c=>c.name));
 const cleanPlants=(input,limit)=>{
  const ids=new Set();
  return (Array.isArray(input)?input:[]).flatMap((plant,index)=>{
   const genes=normalizeGenes(plant?.genes);if(!genes||!crops.has(plant?.crop))return [];
   const id=typeof plant.id==='string'&&plant.id&&!ids.has(plant.id)?plant.id:crypto.randomUUID();ids.add(id);
   return [{id,name:String(plant.name||'Clone '+(index+1)).slice(0,120),crop:plant.crop,genes,group:String(plant.group||'').slice(0,60)}];
  }).slice(0,limit);
 };
 const defaults=defaultLabSettings(),settings={...defaults},saved=value?.settings;
 for(const [key,min,max] of [['workerCount',1,8],['minNeighbors',1,8],['maxNeighbors',1,8],['generations',1,4],['nextGenerationPlants',1,24],['minimumScore',-60,60],['resultLimit',1,120]]){
  if(typeof saved?.[key]==='number'&&Number.isFinite(saved[key]))settings[key]=Math.max(min,Math.min(max,Math.trunc(saved[key])));
 }
 for(const key of ['stopAtGoal','allowTies','enumerateTies','withRepetitions'])if(typeof saved?.[key]==='boolean')settings[key]=saved[key];
 for(const gene of ['G','Y','H','W','X'])if(Number.isFinite(saved?.geneScores?.[gene]))settings.geneScores[gene]=Math.max(-10,Math.min(10,saved.geneScores[gene]));
 settings.targetGenes=normalizeGenes(saved?.targetGenes)||null;
 const plants=cleanPlants(value?.plants,24),ids=new Set(plants.map(p=>p.id));
 const dimension=(v,fallback,max)=>Number.isInteger(v)?Math.max(1,Math.min(max,v)):fallback;
 return {plants,savedPlants:cleanPlants(value?.savedPlants,1000),savedSets:(Array.isArray(value?.savedSets)?value.savedSets:[]).flatMap((set,index)=>{
  if(!set||!Array.isArray(set.plants))return [];return [{id:String(set.id||crypto.randomUUID()),name:String(set.name||'Batch '+(index+1)).slice(0,120),plants:cleanPlants(set.plants,24)}];
 }).slice(0,50),settings,lastGoal:typeof value?.lastGoal==='string'?value.lastGoal:'',animals:(Array.isArray(value?.animals)?value.animals:[]).filter(a=>a&&['Cow','Sheep'].includes(a.type)&&typeof a.name==='string').slice(0,1000),bed:{rows:dimension(value?.bed?.rows,2,6),cols:dimension(value?.bed?.cols,4,6),cells:(Array.isArray(value?.bed?.cells)?value.bed.cells:[]).slice(0,36).map(id=>ids.has(id)?id:'')}};
}
