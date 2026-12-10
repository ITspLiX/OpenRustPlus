import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';

// Input files are targeted exports from local Rust assets, not release contents.
const [profileFile='../Versions/generic-gene-profile.json',propertiesFile='../Versions/plant-properties-data.json',prefabsFile='../Versions/plant-prefab-properties.json']=process.argv.slice(2);
const exactJSON=text=>JSON.parse(text,(key,value,context)=>{
  if(typeof value==='number'&&Number.isInteger(value)&&!Number.isSafeInteger(value)){
    if(!context?.source)throw Error('Use a Node version with JSON source context to preserve Unity Int64 IDs.');
    return context.source;
  }
  return value;
});
const inputs=await Promise.all([profileFile,propertiesFile,prefabsFile].map(file=>fs.readFile(file,'utf8')));
const [profile,properties,prefabs]=inputs.map(exactJSON);
const labels={hemp:'Hemp',wheat:'Wheat',sunflower:'Sunflower',rose:'Rose',orchid:'Orchid',corn:'Corn',pumpkin:'Pumpkin',potato:'Potato',red_berry:'Red Berry',blue_berry:'Blue Berry',green_berry:'Green Berry',white_berry:'White Berry',yellow_berry:'Yellow Berry',black_berry:'Black Berry'};
// GrowableGenetics.GeneType from the current dedicated-server enum.
const enumGenes=['X','W','G','Y','H'];
if(profile.data?.m_Name!=='generic.genes'||profile.data.Weights?.length!==5||!/^[a-f0-9]{64}$/.test(profile.objectSha256))throw Error('Invalid gene-property source.');
const weights=Object.fromEntries(enumGenes.map((gene,index)=>{
  const weight=profile.data.Weights[index].CrossBreedingWeight;
  if(!Number.isFinite(weight)||weight<=0||weight!==Math.fround(weight))throw Error('Expected a positive Float32 crossbreeding weight.');
  return [gene,weight];
}));
const crops=properties.plants.map(plant=>{
  const source=prefabs.find(p=>p.name===plant.prefab);
  const entity=source?.components.find(c=>c.Properties?.m_PathID===plant.id);
  const slug=plant.data.m_Name.replace(/\.plantproperty$/,'');
  if(!labels[slug]||!entity||!Number.isSafeInteger(entity.prefabID)||entity.prefabID<=0||plant.data.Genes?.m_FileID!==0||plant.data.Genes.m_PathID!==profile.pathId)throw Error('Unverified plant profile: '+plant.prefab);
  return {name:labels[slug],prefabId:entity.prefabID,propertyId:plant.id,propertyName:plant.data.m_Name};
});
if(crops.length!==14||new Set(crops.map(c=>c.name)).size!==14||new Set(crops.map(c=>c.prefabId)).size!==14)throw Error('Expected fourteen distinct verified crops.');
crops.sort((a,b)=>Object.values(labels).indexOf(a.name)-Object.values(labels).indexOf(b.name));
const provenance={asset:profile.data.m_Name,assetFile:profile.file,assetPathId:profile.pathId,objectSha256:profile.objectSha256,sourceExports:inputs.map(text=>createHash('sha256').update(text).digest('hex')),verifiedOn:'2026-11-16'};
await fs.writeFile('public/plant-gene-profile.js','// Numeric facts traced through original plant prefab -> PlantProperties -> GrowableGeneProperties.\n// Regenerate with scripts/build-plant-gene-profile.mjs; no full game assets are redistributed.\nexport const PLANT_GENE_WEIGHTS = Object.freeze('+JSON.stringify(weights,null,2)+');\nexport const PLANT_CROPS = Object.freeze('+JSON.stringify(crops,null,2)+'.map(crop=>Object.freeze(crop)));\nexport const PLANT_GENE_PROVENANCE = Object.freeze('+JSON.stringify(provenance,null,2)+');\n');
console.log(`Verified ${crops.length} crops share ${profile.data.m_Name}: ${JSON.stringify(weights)}`);
