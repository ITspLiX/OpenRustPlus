import {PLANT_GENE_WEIGHTS, PLANT_CROPS} from './plant-gene-profile.js?v=asset-profile-r54';
const GENE_RE = /^[GYHWX]{6}$/;
const GENE_WEIGHT = PLANT_GENE_WEIGHTS;
const SUPPORTED_CROPS = new Set(PLANT_CROPS.map(crop=>crop.name));
// The server accumulates System.Single weights in planter-child enumeration order.
// Keep Float32 rounding and strict comparisons, including at equal totals.
const COUNT_KEYS = ['G', 'Y', 'H', 'W', 'X'];
const GENE_INDEX = Object.fromEntries(COUNT_KEYS.map((gene, index) => [gene, index]));
export const MAX_SAVED_PLANTS = 24;
export const DEFAULT_SURROUNDING_PLANTS = 4;
export const MAX_SURROUNDING_PLANTS = 8;

export function normalizeGenes(value) {
  const genes = String(value || '').toUpperCase().replace(/[\s,;|]/g, '');
  return GENE_RE.test(genes) ? genes : null;
}

function xmlText(value) {
  return String(value || '').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&apos;/gi, "'").replace(/&amp;/gi, '&').trim();
}

function plantFromXmlRecord(record, fallbackName) {
  const attr = (names) => {
    for (const name of names) {
      const found = record.attrs.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'));
      if (found) return xmlText(found[1] ?? found[2]);
    }
    return '';
  };
  const child = (names) => {
    for (const name of names) {
      const found = record.body.match(new RegExp(`<(?:(?:[\\w.-]+):)?${name}\\b[^>]*>([\\s\\S]*?)<\\/(?:(?:[\\w.-]+):)?${name}\\s*>`, 'i'));
      if (found) return xmlText(found[1].replace(/<[^>]*>/g, ' '));
    }
    return '';
  };
  let genes = attr(['genes', 'genotype', 'dna', 'geneticcode']) || child(['genes', 'genotype', 'dna', 'geneticcode', 'sequence']);
  if (!genes) {
    const slots = [...record.body.matchAll(/<(?:[\w.-]+:)?gene(?:[1-6])?\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[\w.-]+:)?gene(?:[1-6])?\s*>)/gi)];
    if (slots.length === 6) genes = slots.map(([, attrs, text]) => {
      const value = attrs.match(/(?:^|\s)value\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      return xmlText(value ? value[1] ?? value[2] : (text||'').replace(/<[^>]*>/g, ' '));
    }).join('');
  }
  return {
    name: attr(['name', 'id', 'label']) || child(['name', 'id', 'label']) || fallbackName,
    crop: attr(['crop', 'planttype', 'type', 'species']) || child(['crop', 'planttype', 'type', 'species']),
    genes: normalizeGenes(genes),
  };
}

/** Read a pasted batch of six-slot plant genes, either as XML or one genotype per line. */
export function parsePlantImport(input, defaultCrop = 'Hemp', allowedCrops = PLANT_CROPS.map(crop=>crop.name)) {
  const source = String(input || '').trim();
  if (!source) return { plants: [], skipped: 0 };
  if(source.length>200000)throw new Error('Gene imports are limited to 200 KB.');
  const records = [];
  if (/<(?:[\w.-]+:)?(?:plant|clone|seed|record)\b/i.test(source)) {
    if (typeof DOMParser !== 'undefined') {
      const document = new DOMParser().parseFromString(source, 'application/xml');
      if (document.querySelector('parsererror')) throw new Error('The XML is not valid. Check the opening and closing tags.');
      const elements = [...document.getElementsByTagName('*')].filter((element) => /^(plant|clone|seed|record)$/i.test(element.localName || element.tagName));
      for (const [index, element] of elements.entries()) {
        const attrs = [...element.attributes].map(({ name, value }) => `${name}="${value.replaceAll('"', '&quot;')}"`).join(' ');
        records.push(plantFromXmlRecord({ attrs, body: element.innerHTML }, `Imported plant ${index + 1}`));
      }
    } else {
      const matcher = /<(?:[\w.-]+:)?(plant|clone|seed|record)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[\w.-]+:)?\1\s*>)/gi;
      for (const [index, match] of [...source.matchAll(matcher)].entries()) records.push(plantFromXmlRecord({ attrs: match[2], body: match[3] || '' }, `Imported plant ${index + 1}`));
    }
  } else {
    for (const line of source.split(/[\r\n]+/)) {
      if(!line.trim())continue;
      const sequence=normalizeGenes(line);if(sequence){records.push({name:`Imported plant ${records.length+1}`,crop:'',genes:sequence});continue;}
      const matches = line.toUpperCase().match(/(?<![A-Z])[GYHWX]{6}(?![A-Z])/g) || [];
      if(!matches.length)records.push({genes:null,name:'Invalid entry',crop:''});
      for (const genes of matches) records.push({ name: `Imported plant ${records.length + 1}`, crop: '', genes: normalizeGenes(genes) });
    }
  }

  const cropKey = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const findCrop = (value) => allowedCrops.find((crop) => cropKey(crop) === cropKey(value));
  const plants = [];
  let skipped = 0;
  for (const record of records) {
    const crop = record.crop ? findCrop(record.crop) : defaultCrop;
    if (!record.genes || (record.crop && !crop)) { skipped++; continue; }
    plants.push({ name: record.name, crop: crop || defaultCrop, genes: record.genes });
  }
  if (!records.length) throw new Error('No plant entries found. Paste XML plant entries or one six-letter gene sequence per line.');
  return { plants, skipped };
}

export function parseBreedingGoal(value) {
  const text = String(value || '').toUpperCase().replace(/\s+/g, '');
  let genes = text;
  if (!GENE_RE.test(genes)) {
    const parts = [...text.matchAll(/(\d+)([GYHWX])/g)];
    if (!parts.length || parts.map((part) => part[0]).join('') !== text) return null;
    if (parts.some(([, count]) => Number(count) > 6) || parts.reduce((total, [, count]) => total + Number(count), 0) !== 6) return null;
    genes = parts.map(([, n, gene]) => gene.repeat(Number(n))).join('');
  }
  if (!GENE_RE.test(genes)) return null;
  return Object.fromEntries(COUNT_KEYS.map((gene) => [gene, [...genes].filter((item) => item === gene).length]));
}

function countsOf(genes) {
  return Object.fromEntries(COUNT_KEYS.map((gene) => [gene, [...genes].filter((item) => item === gene).length]));
}

function validatedBreedingGoal(target) {
  const goal = typeof target === 'string' ? parseBreedingGoal(target) : target;
  if (!goal || !COUNT_KEYS.every(gene => Number.isInteger(goal[gene]) && goal[gene] >= 0 && goal[gene] <= 6) || COUNT_KEYS.reduce((sum, gene) => sum + goal[gene], 0) !== 6) {
    throw new Error('Choose a valid six-gene breeding goal.');
  }
  return goal;
}

function weightedOutcomes(centerGenes, neighborGenes) {
  const scores = new Float32Array(6 * COUNT_KEYS.length);
  const dominantWeights = new Float32Array(6);
  const dominantGenes = Array(6);
  for (const genes of neighborGenes) {
    for (let slot = 0; slot < 6; slot++) {
      const gene = genes[slot], index = slot * COUNT_KEYS.length + GENE_INDEX[gene];
      scores[index] += Math.fround(GENE_WEIGHT[gene]);
      if (scores[index] > dominantWeights[slot]) {
        dominantWeights[slot] = scores[index];
        dominantGenes[slot] = gene;
      }
    }
  }
  const ambiguousSlots = [];
  const overridesAnyCenter = [];
  const slotOutcomes = Array.from({ length: 6 }, (_, slot) => {
    const base = slot * COUNT_KEYS.length;
    const highest = dominantWeights[slot];
    overridesAnyCenter.push(highest > 1);
    const own = centerGenes[slot];
    if (highest <= Math.fround(GENE_WEIGHT[own])) return [{ gene: own, probability: 1 }];
    const winners = [];
    for (let geneIndex = 0; geneIndex < COUNT_KEYS.length; geneIndex++) {
      if (scores[base + geneIndex] === highest) winners.push(COUNT_KEYS[geneIndex]);
    }
    if (winners.length > 1) ambiguousSlots.push(slot);
    // One enumeration order produces one whole genotype. Slots are not independent
    // coin flips: an all-G/all-Y donor set cannot produce a mixed G/Y plant.
    return [{ gene: dominantGenes[slot], probability: 1 }];
  });
  return { slotOutcomes, ambiguousSlots, overridesAnyCenter };
}

export function simulateCross(center, neighbors) {
  const genes = normalizeGenes(center?.genes);
  if (!genes) throw new Error('Center plant must have six valid genes.');
  if (!SUPPORTED_CROPS.has(center?.crop)) throw new Error('Choose a supported plant type.');
  if (!Array.isArray(neighbors) || neighbors.length < 1 || neighbors.length > 8) throw new Error('Choose between one and eight neighboring plants.');
  const normalized = neighbors.map((plant) => ({ ...plant, genes: normalizeGenes(plant?.genes) }));
  if (normalized.some((plant) => !plant.genes)) throw new Error('Every neighboring plant must have six valid genes.');
  if (normalized.some((plant) => plant.crop !== center.crop)) throw new Error('Crossbreeding requires the same plant type.');

  // Rust keeps the center gene unless the surrounding plants outweigh it.
  const { slotOutcomes, ambiguousSlots } = weightedOutcomes(genes, normalized.map((plant) => plant.genes));
  const result = slotOutcomes.map((outcomes) => outcomes[0].gene).join('');
  return { genes: result, ambiguousSlots, counts: countsOf(result), slotOutcomes };
}

export function explainCross(center,neighbors){
  const prediction=simulateCross(center,neighbors),genes=normalizeGenes(center.genes);
 return prediction.slotOutcomes.map((outcomes,slot)=>{
  const votes=Object.fromEntries(COUNT_KEYS.map(gene=>[gene,0]));for(const plant of neighbors){const gene=normalizeGenes(plant.genes)[slot];votes[gene]=Math.fround(votes[gene]+Math.fround(GENE_WEIGHT[gene]));}
  return {slot:slot+1,centerGene:genes[slot],centerWeight:Number(GENE_WEIGHT[genes[slot]].toFixed(6)),votes:Object.fromEntries(COUNT_KEYS.map(gene=>[gene,Number(votes[gene].toFixed(6))])),outcomes:outcomes.map(outcome=>outcome.gene),ambiguous:prediction.ambiguousSlots.includes(slot),retained:outcomes[0].gene===genes[slot]};
 });
}

function combinationsOfSizeWithReplacement(values, size, visit, start = 0, chosen = [], repetitions = true) {
  if (chosen.length === size) { visit(chosen); return; }
  for (let index = start; index < values.length; index++) {
    chosen.push(values[index]); combinationsOfSizeWithReplacement(values, size, visit, repetitions ? index : index + 1, chosen, repetitions); chosen.pop();
  }
}

// Enumerate only real shared donor orders, rather than impossible per-slot mixes.
function uniqueDonorOrders(plants, visit, chosen = [], used = new Set()) {
  if (chosen.length === plants.length) { visit(chosen); return; }
  const seen = new Set();
  for (let index = 0; index < plants.length; index++) {
    if (used.has(index) || seen.has(plants[index].genes)) continue;
    seen.add(plants[index].genes); used.add(index); chosen.push(plants[index]);
    uniqueDonorOrders(plants, visit, chosen, used);
    chosen.pop(); used.delete(index);
  }
}

function overlap(counts, goal) { return COUNT_KEYS.reduce((total, gene) => total + Math.min(counts[gene], goal[gene]), 0); }
function difference(counts, goal) { return COUNT_KEYS.reduce((total, gene) => total + Math.abs(counts[gene] - goal[gene]), 0); }
function beneficialScore(genes) { return [...genes].filter((gene) => 'GYH'.includes(gene)).length; }

function uniqueGenotypes(plants) {
  const seen = new Set();
  return plants.filter((plant) => {
    const key = `${plant.crop}:${plant.genes}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function normalizedPlants(plants) {
  return uniqueGenotypes((Array.isArray(plants) ? plants : []).flatMap((plant) => {
    const genes = normalizeGenes(plant?.genes);
    if (genes && !SUPPORTED_CROPS.has(plant.crop)) throw new Error('Choose a supported plant type.');
    return genes ? [{ ...plant, genes }] : [];
  })).slice(0, MAX_SAVED_PLANTS);
}

// Filter final suggestions only; weaker intermediate clones can still be useful.
export function improvedBreedingResults(steps, plants, target, options = {}) {
  const goal = validatedBreedingGoal(target);
  const orderedGoal = normalizeGenes(options.targetGenes);
  const bestByCrop = new Map();
  for (const plant of normalizedPlants(plants)) {
    const matches = orderedGoal
      ? [...plant.genes].filter((gene, slot) => gene === orderedGoal[slot]).length
      : overlap(countsOf(plant.genes), goal);
    bestByCrop.set(plant.crop, Math.max(matches, bestByCrop.get(plant.crop) ?? 0));
  }
  return steps.map(step => ({
    ...step,
    routes: step.routes.filter(route => route.goalMatches > (bestByCrop.get(route.center.crop) ?? 0)),
  })).filter(step => step.routes.length);
}

export function matchingGoalPlants(plants,target,options={}){
 const goal=validatedBreedingGoal(target),ordered=options.targetGenes?normalizeGenes(options.targetGenes):null;
 if(options.targetGenes&&!ordered)throw Error('An exact-order goal needs six valid gene letters.');
 return normalizedPlants(plants).filter(plant=>ordered?plant.genes===ordered:COUNT_KEYS.every(gene=>countsOf(plant.genes)[gene]===goal[gene]));
}

/** Search planter layouts. One source clone may be copied into multiple surrounding slots. */
export function findBreedingRoutes(plants, target, limit = 12, maxNeighbors = DEFAULT_SURROUNDING_PLANTS, options = {}) {
  const goal = validatedBreedingGoal(target);
  const clean = normalizedPlants(plants);
  const orderedGoal=options.targetGenes?normalizeGenes(options.targetGenes):null;
  if(options.targetGenes&&!orderedGoal)throw Error('An exact-order goal needs six valid gene letters.');
  const knownGenotypes=new Set(clean.map(plant=>plant.crop+':'+plant.genes));
  const neighborLimit = Math.max(1, Math.min(MAX_SURROUNDING_PLANTS, Math.floor(Number(maxNeighbors)) || DEFAULT_SURROUNDING_PLANTS));
  const found = [];
  const maxResults = Math.max(1, Math.min(120, Math.floor(Number(limit)) || 12));
  const minNeighbors = Math.max(1, Math.min(neighborLimit, Math.floor(Number(options.minNeighbors)) || 1));
  const scores = Object.fromEntries(COUNT_KEYS.map((gene) => [gene, Number.isFinite(Number(options.geneScores?.[gene])) ? Number(options.geneScores[gene]) : ('GYH'.includes(gene) ? 1 : 0)]));
  let evaluated = 0;
  const compareRoutes = compareBreedingRoutes;
  const centers = [...clean, ...[...new Set(clean.map((plant) => plant.crop))].map((crop) => ({ id: `any-${crop}`, name: 'Any extra clone of same type', crop, genes: 'XXXXXX', isAnyCenter: true }))];
  for (let size = minNeighbors; size <= neighborLimit; size++) {
    let foundCertainGoal = false;
    for (const [centerIndex, center] of centers.entries()) {
      if (Number.isInteger(options.partitionCount) && options.partitionCount > 1 && centerIndex % options.partitionCount !== options.partitionIndex) continue;
      const candidates = clean.filter((plant) => plant.crop === center.crop);
      combinationsOfSizeWithReplacement(candidates, size, (neighbors) => {
        if (++evaluated > 2000000) throw new Error('Search is too large. Reduce the surrounding-plant range or input count.');
        const predictionSlots = weightedOutcomes(center.genes, neighbors.map((plant) => plant.genes));
        if(options.allowTies!==true&&predictionSlots.ambiguousSlots.length)return;
        if (center.isAnyCenter && !predictionSlots.overridesAnyCenter.every(Boolean)) return;
        const visitOrder = (orderedNeighbors) => {
        if (orderedNeighbors !== neighbors && ++evaluated > 2000000) throw new Error('Search is too large. Reduce the surrounding-plant range or input count.');
        const ordered = orderedNeighbors === neighbors ? predictionSlots : weightedOutcomes(center.genes, orderedNeighbors.map(plant => plant.genes));
        const genes = ordered.slotOutcomes.map(slot => slot[0].gene).join('');
        if(options.excludeExisting&&knownGenotypes.has(center.crop+':'+genes))return;
        const prediction = { ...ordered, genes, counts: countsOf(genes) };
        const goalMatches = orderedGoal?[...genes].filter((gene,slot)=>gene===orderedGoal[slot]).length:overlap(prediction.counts, goal);
        const exact = orderedGoal?genes===orderedGoal:COUNT_KEYS.every((gene) => prediction.counts[gene] === goal[gene]);
        const orderDependent = prediction.ambiguousSlots.length > 0 || [center, ...orderedNeighbors].some(plant => plant.sourceRoute?.orderDependent);
        // No statistical probability is supplied by the game for unknown child order.
        const chance = orderDependent ? null : 1;
        const route = { center, neighbors: [...orderedNeighbors], ...prediction, orderDependent, goalMatches, goalDistance: orderedGoal?6-goalMatches:difference(prediction.counts, goal), exact, chance, score: [...genes].reduce((total, gene) => total + scores[gene], 0) };
        if (Number.isFinite(options.minimumScore) && route.score < options.minimumScore) return;
        const key = breedingRouteKey(route);
        if (found.some((entry) => entry.key === key)) return;
        route.key = key;
        if (found.length < maxResults || compareRoutes(route, found.at(-1)) < 0) {
          found.push(route);
          found.sort(compareRoutes);
          if (found.length > maxResults) found.pop();
        }
        if (exact && chance === 1) foundCertainGoal = true;
        };
        if (predictionSlots.ambiguousSlots.length && options.enumerateTies) uniqueDonorOrders(neighbors, visitOrder);
        else visitOrder(neighbors);
      }, 0, [], options.withRepetitions !== false);
    }
    if (foundCertainGoal && options.stopAtGoal !== false) break;
  }
  return found.map(({ key, ...route }) => route);
}

function* breedingPlanSearch(plants, goal, generations = 3, maxNeighbors = DEFAULT_SURROUNDING_PLANTS, options = {}) {
  goal = validatedBreedingGoal(goal);
  const steps = [], maxGenerations = Math.max(1, Math.min(4, Math.floor(Number(generations)) || 1));
  const originals = normalizedPlants(plants);
  let pool = [...originals];
  for (let generation = 1; generation <= maxGenerations; generation++) {
    const routes = yield { plants: pool, goal, maxNeighbors, options, generation };
    if (!routes.length) break;
    steps.push({ generation, routes });
    if (routes.some((route) => route.exact && route.chance >= 0.999999)) break;
    const known = new Set(pool.map((plant) => `${plant.crop}:${plant.genes}`));
    const generated = routes.filter((route) => {
      const key = `${route.center.crop}:${route.genes}`;
      if (known.has(key)) return false;
      known.add(key);
      return true;
    }).slice(0, Math.max(1, Math.min(24, Math.floor(Number(options.nextGenerationPlants)) || 12))).map((route, index) => ({ id: `g${generation}-${index}`, crop: route.center.crop, name: `Gen ${generation} · ${route.genes}`, genes: route.genes, sourceRoute: route, generation }));
    if (!generated.length) break;
    pool = [...generated, ...originals].slice(0, MAX_SAVED_PLANTS);
  }
  return steps;
}

export const breedingRouteKey = (route) => route.center.crop+':'+route.center.genes+':'+Number(!!route.center.isAnyCenter)+'|'+route.neighbors.map(p=>p.genes).sort().join(',')+'|'+route.genes;
export const compareBreedingRoutes = (a, b) => Number(b.exact) - Number(a.exact) || b.goalMatches - a.goalMatches || b.chance - a.chance || b.score - a.score || a.goalDistance - b.goalDistance || a.ambiguousSlots.length - b.ambiguousSlots.length || (Number(a.generation)||0) - (Number(b.generation)||0) || a.neighbors.length - b.neighbors.length || breedingRouteKey(a).localeCompare(breedingRouteKey(b));
export function mergeBreedingRoutes(groups,limit=12){
 const unique=new Map();for(const route of groups.flat()){const key=breedingRouteKey(route);const previous=unique.get(key);if(!previous||compareBreedingRoutes(route,previous)<0)unique.set(key,route);}
 return [...unique.values()].sort(compareBreedingRoutes).slice(0,Math.max(1,Math.min(120,Number(limit)||12)));
}
export function calculateBreedingPlan(plants,goal,generations=3,maxNeighbors=DEFAULT_SURROUNDING_PLANTS,options={}){
 const search=breedingPlanSearch(plants,goal,generations,maxNeighbors,options);let step=search.next();
 while(!step.done){const task=step.value;step=search.next(findBreedingRoutes(task.plants,goal,options.resultLimit||12,maxNeighbors,options));}return step.value;
}
export async function calculateBreedingPlanAsync(plants,goal,generations,maxNeighbors,options,searchGeneration){
 const search=breedingPlanSearch(plants,goal,generations,maxNeighbors,options);let step=search.next();
 while(!step.done)step=search.next(await searchGeneration(step.value));return step.value;
}

export const plantGeneWeight = (gene) => GENE_WEIGHT[gene] || 0;

export function estimateBreedingLayouts(plants,maxNeighbors=DEFAULT_SURROUNDING_PLANTS,options={}){
 const clean=normalizedPlants(plants);
 const counts=new Map();for(const p of clean)counts.set(p.crop,(counts.get(p.crop)||0)+1);
 const max=Math.max(1,Math.min(8,Math.floor(Number(maxNeighbors))||4)),min=Math.max(1,Math.min(max,Math.floor(Number(options.minNeighbors))||1));
 const choose=(n,k)=>{if(k>n)return 0;let total=1;for(let i=1;i<=k;i++)total=total*(n-i+1)/i;return Math.round(total);};
 let total=0;for(const n of counts.values())for(let k=min;k<=max;k++)total+=(n+1)*choose(options.withRepetitions===false?n:n+k-1,k);return total;
}

export function rankedBreedingResults(steps,filter={}){
 return (steps||[]).flatMap(step=>step.routes.map(route=>({...route,generation:step.generation}))).filter(route=>['G','Y','H'].every(g=>(route.counts[g]||0)>=(Number(filter[g])||0))&&route.chance*100>=(Number(filter.chance)||0)).sort(compareBreedingRoutes);
}

export function groupedBreedingResults(steps,filter={}) {
 const groups=new Map();
 for(const route of rankedBreedingResults(steps,filter)) {
  const key=route.center.crop+':'+route.genes;
  if(!groups.has(key))groups.set(key,{key,crop:route.center.crop,genes:route.genes,routes:[]});
  const group=groups.get(key),recipeKey=breedingRouteKey(route);
  if(!group.routes.some(previous=>breedingRouteKey(previous)===recipeKey))group.routes.push(route);
 }
 return [...groups.values()];
}
export function breedingRecipeText(route){
 const lines=['Result: '+route.genes+' ('+route.center.crop+')','Generation: '+(route.generation||1),route.orderDependent?'Conditional on server donor enumeration order; no verified probability.':'No donor-order tie.'];
 const visited=new Set();
 function recipe(r,indent=''){
  for(const plant of [r.center,...r.neighbors])if(plant.sourceRoute&&!visited.has(plant.id)){visited.add(plant.id);lines.push(indent+'First breed '+plant.name+':');recipe(plant.sourceRoute,indent+'  ');}
  lines.push(indent+'Center: '+(r.center.isAnyCenter?'Any clone of the same crop':r.center.name+' '+r.center.genes));
  r.neighbors.forEach((plant,index)=>lines.push(indent+'Surrounding '+(index+1)+': '+plant.name+' '+plant.genes));
  if(r.orderDependent)lines.push(indent+'The numbered donors show the evaluated server enumeration order, not a guaranteed planting-order instruction.');
 }
 recipe(route);return lines.join('\n');
}

export function requiredBreedingRecipes(route){
 const ordered=[],seen=new Set();
 function visit(plant,depth){if(!plant?.sourceRoute||depth>4)return;const key=plant.id||plant.crop+':'+plant.genes;if(seen.has(key))return;seen.add(key);for(const parent of [plant.sourceRoute.center,...plant.sourceRoute.neighbors])visit(parent,depth+1);ordered.push(plant);}
 for(const plant of [route.center,...route.neighbors])visit(plant,0);return ordered;
}
