import {calculateBreedingPlan,findBreedingRoutes} from './genetics-engine.js?v=lab-ranking-r58';
self.addEventListener('message',({data})=>{
 const {id,plants,goal,generations,maxNeighbors,options,kind}=data||{};
 try{const routes=kind==='routes'?findBreedingRoutes(plants,goal,options?.resultLimit||12,maxNeighbors,options):calculateBreedingPlan(plants,goal,generations,maxNeighbors,options);self.postMessage({id,routes});}
 catch(error){self.postMessage({id,error:error?.message||'Could not calculate breeding routes.'});}
});
