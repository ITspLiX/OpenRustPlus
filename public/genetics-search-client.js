import {calculateBreedingPlanAsync,mergeBreedingRoutes,estimateBreedingLayouts} from './genetics-engine.js?v=lab-ranking-r58';

export function createBreedingSearchClient(){
 let active=null,sequence=0;
 function cancel(){if(!active)return;const task=active;active=null;for(const slot of task.workers){slot.pending?.reject(new Error('Calculation cancelled.'));slot.worker.terminate();}}
 async function calculate(payload,onProgress=()=>{}){
  cancel();
  const hardware=Number(globalThis.navigator?.hardwareConcurrency)||2;
  const count=Math.max(1,Math.min(8,hardware,Math.floor(Number(payload.options?.workerCount))||1));
  const task={workers:[]};active=task;
  try {
   for(let i=0;i<count;i++){
    const worker=new Worker(new URL('./genetics-route-worker.js?v=lab-ranking-r58',import.meta.url),{type:'module'}),slot={worker,pending:null};task.workers.push(slot);
    worker.addEventListener('message',({data})=>{if(!slot.pending||data.id!==slot.pending.id)return;const pending=slot.pending;slot.pending=null;if(data.error)pending.reject(new Error(data.error));else pending.resolve(data.routes);});
    worker.addEventListener('error',event=>{event.preventDefault();slot.pending?.reject(new Error('A calculation worker stopped unexpectedly. Please retry with fewer workers.'));slot.pending=null;});
   }
   return await calculateBreedingPlanAsync(payload.plants,payload.goal,payload.generations,payload.maxNeighbors,payload.options||{},async spec=>{
    if(active!==task)throw new Error('Calculation cancelled.');
    const layouts=estimateBreedingLayouts(spec.plants,spec.maxNeighbors,spec.options);
    if(layouts>2000000)throw new Error('Search needs '+layouts.toLocaleString()+' layouts. Reduce the surrounding range or clone count (limit: 2 million per generation).');
    onProgress({generation:spec.generation,workers:count,layouts});
    const groups=await Promise.all(task.workers.map((slot,index)=>new Promise((resolve,reject)=>{const id=++sequence;slot.pending={id,resolve,reject};slot.worker.postMessage({id,kind:'routes',plants:spec.plants,goal:spec.goal,maxNeighbors:spec.maxNeighbors,options:{...spec.options,stopAtGoal:false,partitionIndex:index,partitionCount:count}});}))); 
    return mergeBreedingRoutes(groups,spec.options.resultLimit||12);
   });
  } finally {for(const slot of task.workers)slot.worker.terminate();if(active===task)active=null;}
 }
 return {calculate,cancel};
}
