import {PLANT_CROPS} from './plant-gene-profile.js?v=lab-ranking-r58';
import {normalizeLabState} from './genetics-state.js?v=lab-ranking-r58';
import {applyPlantBatch,breedingInputSignature} from './genetics-input.js?v=input-replace-r17';
import {createBreedingSearchClient} from './genetics-search-client.js?v=lab-ranking-r58';
import { createGeneScanner, stopGeneScanner } from './genetics-scanner.js?v=breeder-workspace-r11';
import { improvedBreedingResults, matchingGoalPlants, explainCross, requiredBreedingRecipes, groupedBreedingResults, breedingRouteKey, breedingRecipeText, DEFAULT_SURROUNDING_PLANTS, MAX_SAVED_PLANTS, normalizeGenes, parseBreedingGoal, parsePlantImport } from './genetics-engine.js?v=lab-ranking-r58';

const $ = (selector) => document.querySelector(selector);
const crops = PLANT_CROPS.map(crop=>crop.name);
const goals = [
  ['GGGYYY', 'Balanced · 3 Growth / 3 Yield'], ['GGYYYY', 'More yield · 2 Growth / 4 Yield'],
  ['HHYYYY', 'Hardy · 2 Hardiness / 4 Yield'], ['GGGGYY', '4 Growth · 2 Yield'], ['YYYYYY', '6 Yield'],
];
const teaTypes = [
  ['Healing', 'healingtea', 'Restores health over time.'], ['Ore', 'oretea', 'Improves ore yield.'], ['Wood', 'woodtea', 'Improves wood yield.'],
  ['Scrap', 'scraptea', 'Improves scrap yield.'], ['Harvesting', 'harvestingtea', 'Improves harvesting yield.'], ['Anti-Rad', 'radiationresisttea', 'Increases radiation resistance.'],
  ['Cooling', 'coolingtea', 'Reduces temperature.'], ['Warming', 'warmingtea', 'Improves cold resistance.'], ['Max Health', 'maxhealthtea', 'Raises maximum health.'], ['Crafting Quality', 'craftingtea_quality', 'Improves crafting quality.'],
];
const KEY = 'orp.genetics.v1';
const MAX_PLANTS = MAX_SAVED_PLANTS;
let storageWarning='';
function loadState() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || 'null');
    return normalizeLabState(value);
  } catch { storageWarning='Saved data could not be read. Keep this page open and export your clones before clearing browser storage.';return normalizeLabState(null); }
}
let state = loadState();
let activeView = 'breeding';
let searchAttempted=false;
let calculationRevision=0,lastRun=null,lastImportUndo=null;
let lastInputSignature=breedingInputSignature(state.plants,state.lastGoal,state.settings);
let resultRoutes=[];
let selectedGoal = goals.some(([g])=>g===state.lastGoal)?state.lastGoal:goals[0][0];
let bulkNotice = '';
let bulkDraft='',importCrop='Hemp',importModeValue='replace';
let inputTab='manual';
let showAllSlots=false,moreResultsOpen=false;
let cloneListOpen=matchMedia('(min-width:761px)').matches;
const openRecipeGroups=new Set();
let resultPage=0;const recipeSelections=new Map();
const RESULTS_PER_PAGE=12;
const resultFilter={G:0,Y:0,H:0,chance:0};
let routeWorker = null;
let routeWorkerPending = null;
let routeWorkerRequestId = 0;

const breedingSearchClient=createBreedingSearchClient();
function calculateRoutesOffThread(payload){
 return new Promise((resolve,reject)=>{
  const id=++routeWorkerRequestId;routeWorkerPending={id,resolve,reject};
  routeWorker={terminate:()=>breedingSearchClient.cancel()};
  breedingSearchClient.calculate(payload,progress=>{const status=document.querySelector('#breedingResults .genetics-empty');if(status)status.textContent='Generation '+progress.generation+' · '+progress.workers+' worker'+(progress.workers===1?'':'s')+' · '+progress.layouts.toLocaleString()+' candidate layouts';})
   .then(routes=>{if(routeWorkerPending?.id===id)routeWorkerPending=null;resolve(routes);},error=>{if(routeWorkerPending?.id===id)routeWorkerPending=null;reject(error);});
 });
}

function node(tag, attrs = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') element.className = value;
    else if (key === 'text') element.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') element.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value != null) element.setAttribute(key, value);
  }
  for (const child of children.flat(Infinity)) if (child != null) element.append(child instanceof Node ? child : document.createTextNode(String(child)));
  return element;
}
function save() {
  const signature=breedingInputSignature(state.plants,state.lastGoal,state.settings);
  if(signature!==lastInputSignature){lastInputSignature=signature;invalidateBreedingResults();}
  try{localStorage.setItem(KEY, JSON.stringify(state));storageWarning='';}catch{storageWarning='Changes are only in this tab: browser storage is unavailable or full. Export XML before closing.';}
  showStorageStatus();
  $('#plantCount').textContent = String(state.plants.length);
}
function optionList(values, selected) {
  const select = node('select');
  for (const [value, label] of values) {
    const option = node('option', { value, text: label });
    option.selected = value === selected;
    select.append(option);
  }
  return select;
}
function geneStrip(genes) {
  const strip = node('div', { class: 'gene-strip', 'aria-label': `Genes ${genes}` });
  for (const [index, gene] of [...genes].entries()) strip.append(node('span', { class: `gene gene-${gene.toLowerCase()} ${'GYH'.includes(gene) ? 'gene-good' : 'gene-bad'}`, title: `Slot ${index + 1}`, text: gene }));
  return strip;
}
function card(title, contents, subtitle = '') {
  const section = node('section', { class: 'genetics-card' });
  section.append(node('h2', { text: title }));
  if (subtitle) section.append(node('p', { class: 'dim', text: subtitle }));
  section.append(contents);
  return section;
}
function plantForm() {
  const form = node('form', { class: 'genetics-form' });
  const name = node('input', { maxlength: '40', placeholder: 'Clone name (optional)' });
  const crop = optionList(crops.map((name) => [name, name]), crops[0]);
  const group = node('input', { maxlength: '32', placeholder: 'Group (optional)' });
  const genes = node('input', { class: 'gene-input', required: 'required', minlength: '6', maxlength: '6', pattern: '[GYHWXgyhwx]{6}', placeholder: 'e.g. GYHWXY', autocomplete: 'off' });
  genes.addEventListener('input',()=>genes.setCustomValidity(''));
  const add = node('button', { type: 'submit', class: 'primary', text: 'Save clone' });
  form.append(
    field('Clone name', name), field('Plant type', crop), field('Group', group),
    field('Six genes in slot order', genes),
    node('p', { class: 'dim genetics-help', text: 'Enter the six letters shown on the plant: G, Y, H, W or X.' }), add,
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (state.plants.length >= MAX_PLANTS) { genes.setCustomValidity(`The route calculator currently supports up to ${MAX_PLANTS} saved clones at a time.`); genes.reportValidity(); return; }
    const normalized = normalizeGenes(genes.value);
    if (!normalized) { genes.setCustomValidity('Enter exactly six valid gene letters.'); genes.reportValidity(); return; }
    genes.setCustomValidity('');
    state.plants.unshift({ id: crypto.randomUUID(), name: name.value.trim()||'Clone '+(state.plants.length+1), crop: crop.value, group: group.value.trim(), genes: normalized, createdAt: Date.now() });
    save(); resultRoutes = [];searchAttempted=false; render();
  });
  return form;
}
function field(label, control) { return node('label', {}, node('span', { text: label }), control); }

function manualGeneGrid() {
  const table = node('table', { class: 'gene-manual-grid' });
  const head = node('thead', {}, node('tr', {}, ...['#', 'Genes', 'Slots', ''].map((label) => node('th', { text: label }))));
  const body = node('tbody');
  for (let index = 0; index < (showAllSlots?MAX_PLANTS:Math.min(MAX_PLANTS,Math.max(3,state.plants.length+1))); index++) {
    const plant = state.plants[index];
    let rowPlant=plant;
    const slots = node('div', { class: 'gene-slot-row' });
    for (let slot = 0; slot < 6; slot++) {
      const gene = plant?.genes[slot];
      const select=optionList([['','—'],...['G','Y','H','W','X'].map(g=>[g,g])],gene||'');
      select.className=`gene ${gene?'gene-'+gene.toLowerCase():'gene-neutral'}`;select.setAttribute('aria-label',`Gene ${slot+1} for clone ${index+1}`);
      if(!plant&&index>state.plants.length){select.disabled=true;select.title='Fill the first empty clone row before using this slot.';}
      select.addEventListener('change',()=>{
       select.className='gene '+(select.value?'gene-'+select.value.toLowerCase():'gene-neutral');
       const genes=[...slots.querySelectorAll('select')].map(s=>s.value).join('');
       if(!normalizeGenes(genes))return;
       if(rowPlant)rowPlant.genes=genes;else{rowPlant={id:crypto.randomUUID(),name:'Clone '+(state.plants.length+1),crop:importCrop,genes,group:''};state.plants.push(rowPlant);}
       const cell=slots.closest('tr').querySelector('.gene-manual-sequence');cell.textContent=genes;cell.removeAttribute('aria-invalid');save();resultRoutes=[];searchAttempted=false;render();
      });slots.append(select);
    }
    const remove = plant ? node('button', { type: 'button', class: 'x', title: 'Remove from manual input', 'aria-label': `Remove ${plant.name} from manual input`, text: '×' }) : node('span');
    if (plant) remove.addEventListener('click', () => {
      state.plants = state.plants.filter((item) => item.id !== plant.id);
      state.bed.cells = state.bed.cells.map((id) => id === plant.id ? '' : id);
      save(); resultRoutes = [];searchAttempted=false; render();
    });
    body.append(node('tr', { title: plant ? `${plant.name} · ${plant.crop}` : `Empty gene slot ${index + 1}` }, node('td', { text: `#${index + 1}` }), editableGeneCell(plant,index), node('td', {}, slots), node('td', {}, remove)));
  }
  table.append(head, body);
  return table;
}

function planterPreview(route) {
  const preview = node('div', { class: 'genetics-planter-preview' });
  const grid = node('div', { class: 'genetics-planter-grid', role: 'img', 'aria-label': `Planter layout with ${route.neighbors.length} surrounding clones` });
  const ring = [0, 1, 2, 3, 5, 6, 7, 8];
  for (let index = 0; index < 9; index++) {
    if (index === 4) {
      grid.append(node('div', { class: 'genetics-planter-cell is-center', title: `${route.center.name} · center plant` }, node('strong', { text: 'CENTER' }), route.center.isAnyCenter ? node('small', { text: 'Any clone' }) : geneStrip(route.center.genes)));
      continue;
    }
    const neighborIndex = ring.indexOf(index);
    const plant = route.neighbors[neighborIndex];
    grid.append(plant
      ? node('div', { class: 'genetics-planter-cell', title: `${plant.name} · surrounding clone ${neighborIndex + 1}` }, node('strong', { text: `#${neighborIndex + 1}` }), geneStrip(plant.genes))
      : node('div', { class: 'genetics-planter-cell is-empty', text: 'Empty' }));
  }
  preview.append(grid, node('p', { class: 'dim', text: 'Place these clones in touching planter slots. If a source appears more than once, use a separate copy for each slot.' }));
  return preview;
}

function bulkPlantImport() {
  const form = node('form', { class: 'genetics-form genetics-bulk-import' });
  const defaultCrop = optionList(crops.map((name) => [name, name]), importCrop);
  defaultCrop.addEventListener('change',()=>{importCrop=defaultCrop.value;});
  const input = node('textarea', { rows: '4', spellcheck: 'false', placeholder: 'HYYXGY\nGGGXYW\nGHYYGX' });input.value=bulkDraft;
  const importButton = node('button', { type: 'submit', class: 'primary', text: 'Replace input with these clones' });
  const importMode=optionList([['replace','Replace current input'],['append','Append to current input']],importModeValue);importMode.setAttribute('aria-label','Gene import mode');
  const importHint=node('small',{class:'genetics-import-mode-note',text:'Replaces the current list. Saved clones are kept.'});
  const updateImportMode=()=>{importModeValue=importMode.value;importButton.textContent=importMode.value==='append'?'Append these clones':'Replace input with these clones';importHint.textContent=importMode.value==='append'?'Adds to the existing list; up to 24 clones total.':'Replaces the current list. Saved clones are kept.';};importMode.addEventListener('change',updateImportMode);updateImportMode();
  const status = node('p', { class: 'genetics-import-status dim', 'aria-live': 'polite', text: bulkNotice });
  form.append(field('Paste your genes · one clone per line', input),importButton,importHint,status,lastImportUndo?node('button',{type:'button',text:'Undo last import',onclick:()=>{state.plants=lastImportUndo.plants;state.bed.cells=lastImportUndo.cells;lastImportUndo=null;bulkNotice='Previous input restored.';save();render();}}):null,node('details',{class:'genetics-import-options'},node('summary',{text:'Plant type & XML options'}),field('Import mode',importMode),field('Plant type (default: Hemp)',defaultCrop),node('small',{text:'XML imports are also detected automatically.'})));
  input.addEventListener('input', () => { bulkDraft=input.value;bulkNotice = ''; status.textContent = ''; });
  input.addEventListener('paste', () => setTimeout(() => form.requestSubmit(), 0));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    try {
      const parsed = parsePlantImport(input.value, defaultCrop.value, crops);
      if(parsed.skipped)throw new Error(parsed.skipped+' invalid entries found. Fix them before importing; current input was not changed.');
      const incoming=parsed.plants.map(plant=>({...plant,id:crypto.randomUUID(),group:'',createdAt:Date.now()}));
      const next=applyPlantBatch(state.plants,incoming,{mode:importMode.value,limit:MAX_PLANTS});
      bulkDraft='';
      lastImportUndo={plants:structuredClone(state.plants),cells:[...state.bed.cells]};
      state.plants=next;if(importMode.value==='replace')state.bed.cells=[];
      resultRoutes=[];searchAttempted=false;resultPage=0;recipeSelections.clear();moreResultsOpen=false;
      Object.assign(resultFilter,{G:0,Y:0,H:0,chance:0});
      bulkNotice='Using '+next.length+' clones. '+(importMode.value==='replace'?'Current input replaced.':'New clones appended.');
      save(); render();
    } catch (error) {
      bulkNotice = error.message;
      status.textContent = bulkNotice;
    }
  });
  return form;
}

function renderPlantList() {
  const wrap = node('div', { class: 'genetics-list' });
  if (!state.plants.length) return node('div', { class: 'genetics-empty', text: 'Add a plant clone to start comparing breeding routes.' });
  const groupFilter = optionList([['all', 'All groups'], ...[...new Set(state.plants.map((p) => p.group).filter(Boolean))].sort().map((g) => [g, g])], 'all');
  const cropFilter = optionList([['all', 'All plant types'], ...crops.map((c) => [c, c])], 'all');
  const list = node('div', { class: 'genetics-list' });
  const update = () => {
    list.replaceChildren();
    const plants = state.plants.filter((p) => (groupFilter.value === 'all' || p.group === groupFilter.value) && (cropFilter.value === 'all' || p.crop === cropFilter.value));
    for (const plant of plants) {
      const remove = node('button', { type: 'button', class: 'x', title: 'Delete clone', 'aria-label': `Delete ${plant.name}`, text: '×' });
      remove.addEventListener('click', () => { state.plants = state.plants.filter((p) => p.id !== plant.id); state.bed.cells = state.bed.cells.map((id) => id === plant.id ? '' : id); save(); resultRoutes = [];searchAttempted=false; render(); });
      list.append(node('article', { class: 'genetics-plant' }, node('div', {}, node('strong', { text: plant.name }), node('small', { text: `${plant.crop}${plant.group ? ` · ${plant.group}` : ''}` }), geneStrip(plant.genes)), remove));
    }
    if (!plants.length) list.append(node('div', { class: 'genetics-empty', text: 'No clones match these filters.' }));
  };
  groupFilter.addEventListener('change', update); cropFilter.addEventListener('change', update);
  wrap.append(node('div', { class: 'genetics-toolbar' }, groupFilter, cropFilter), list); update(); return wrap;
}
function renderBreeding() {
  const workspace = node('div', { class: 'genetics-workspace' });
  workspace.append(card('1. Add your clones',geneInputWorkspace()));
  const right = node('div');
  const form = node('div', { class: 'genetics-toolbar' });
  const goalSelect = optionList([...new Map(goals.map(([genes, label]) => [genes, [genes, label]])).values()], selectedGoal);
  const customGoal = node('input', { class: 'gene-input', maxlength: '6', placeholder: 'GGGYYY / 3G3Y' });
  if(state.settings.targetGenes||(state.lastGoal&&!goals.some(([g])=>g===state.lastGoal)))customGoal.value=state.lastGoal;
  const generations = optionList([[1, '1 generation'], [2, '2 generations'], [3, '3 generations'], [4, '4 generations']], '3');
  const neighborRange = optionList(Array.from({ length: 8 }, (_, index) => [index + 1, `${index + 1} surrounding ${index === 0 ? 'clone' : 'clones'}`]), String(DEFAULT_SURROUNDING_PLANTS));
  generations.value=String(state.settings.generations);neighborRange.value=String(state.settings.maxNeighbors);
  const calculate = node('button', { type: 'button', class: 'primary', text: 'Find best clone' });
  form.append(field('Choose a goal',goalSelect),calculate);
  const advanced=calculationSettings();advanced.querySelector('summary').textContent='Advanced options';advanced.querySelector('.genetics-toolbar').prepend(field('Custom goal: exact code or counts',customGoal),field('Surrounding clones',neighborRange),field('Generations',generations));if(customGoal.value)advanced.open=true;
  goalSelect.addEventListener('change', () => { selectedGoal = goalSelect.value;customGoal.value='';state.lastGoal=selectedGoal;state.settings.targetGenes=null;save();render(); });
  customGoal.addEventListener('input',()=>{customGoal.setCustomValidity('');state.lastGoal=customGoal.value.trim()||goalSelect.value;state.settings.targetGenes=customGoal.value.trim()?normalizeGenes(customGoal.value):null;save();});
  generations.addEventListener('change',()=>{state.settings.generations=Number(generations.value);save();});
  neighborRange.addEventListener('change',()=>{state.settings.maxNeighbors=Number(neighborRange.value);save();});
  calculate.disabled=!!routeWorkerPending||state.plants.length<1;
  calculate.addEventListener('click', () => {
    if(routeWorkerPending)return;
    const target = customGoal.value.trim() || goalSelect.value;
    if (!parseBreedingGoal(target)) { advanced.open=true;customGoal.setCustomValidity('Enter exactly six gene letters or a count such as 3G3Y.'); customGoal.reportValidity(); return; }
    customGoal.setCustomValidity('');
    if(state.settings.minNeighbors>Number(neighborRange.value)){advanced.open=true;customGoal.setCustomValidity('Minimum exceeds maximum surrounding clones.');customGoal.reportValidity();return;}
    state.lastGoal=target;
    state.settings.targetGenes=customGoal.value.trim()?normalizeGenes(target):null;
    state.settings.excludeExisting=true;
    state.settings.generations=Number(generations.value);state.settings.maxNeighbors=Number(neighborRange.value);save();
    saveGenesToLibrary();
    if(matchingGoalPlants(state.plants,target,state.settings).length){lastRun={plants:structuredClone(state.plants),target,options:structuredClone(state.settings)};resultRoutes=[];searchAttempted=true;render();return;}
    searchAttempted=true;
    calculate.disabled = true;
    calculate.textContent = 'Calculating routes…';
    [...form.querySelectorAll('button')].find(button=>button.textContent==='Cancel calculation')?.removeAttribute('disabled');
    [...form.querySelectorAll('button')].find(button=>button.textContent==='Cancel calculation')?.removeAttribute('hidden');
    results.replaceChildren(node('div', { class: 'genetics-empty', text: 'Searching compatible planter layouts in the background. You can keep using the page.' }));
    const revision=++calculationRevision;
    const submittedPlants=structuredClone(state.plants),submittedOptions=structuredClone(state.settings);
    const inputSnapshot=JSON.stringify(submittedPlants);
    calculateRoutesOffThread({ plants: submittedPlants, goal: target, generations: Number(generations.value), maxNeighbors: Number(neighborRange.value),options:submittedOptions })
      .then((routes) => { if(revision!==calculationRevision)return;lastRun={plants:submittedPlants,target,options:submittedOptions};if(JSON.stringify(state.plants)!==inputSnapshot||state.lastGoal!==target||JSON.stringify(state.settings)!==JSON.stringify(submittedOptions)){resultRoutes=[];searchAttempted=false;bulkNotice='Inputs changed during calculation. Calculate again with the updated list.';render();return;}resultRoutes = improvedBreedingResults(routes, submittedPlants, target, submittedOptions);resultPage=0;recipeSelections.clear(); render(); })
      .catch((error) => {if(revision!==calculationRevision)return;resultRoutes = [];searchAttempted=false; render(); $('#breedingResults')?.replaceChildren(node('div', { class: 'genetics-note', text: error.message })); });
  });
  form.append(node('button',{type:'button',text:'Cancel calculation',disabled:routeWorkerPending?null:'disabled',onclick:()=>{routeWorker?.terminate();routeWorker=null;routeWorkerPending?.reject(new Error('Calculation cancelled.'));routeWorkerPending=null;}}));
  form.lastElementChild.hidden=!routeWorkerPending;
  right.append(node('section',{class:'genetics-card genetics-goal-card'},node('h2',{text:'2. Choose your goal'}),node('p',{class:'dim',text:'Balanced is a good starting point. The best matching clone appears first.'}),form,advanced));
  if(resultRoutes.length)right.append(node('details',{class:'genetics-filter-options'},node('summary',{text:'Filter results'}),resultFilters()));
  const results = node('div', { id: 'breedingResults', class: 'genetics-results' });
  const existingMatches=lastRun?matchingGoalPlants(lastRun.plants,lastRun.target,lastRun.options):[];
  if(existingMatches.length)results.append(node('article',{class:'genetics-card genetics-existing-goal'},node('h2',{text:'You already have this goal'}),node('p',{text:'Keep or clone these plants. No crossbreeding is needed.'}),...existingMatches.map(plant=>node('div',{},node('strong',{text:plant.name+' · '+plant.crop}),geneStrip(plant.genes)))));
  if (!resultRoutes.length&&!existingMatches.length) results.append(node('div', { class: 'genetics-empty', text:state.plants.length<1?'Paste at least one clone to get started. Repeated source clones use separate in-game copies.':searchAttempted?'No improvement found with these settings. Keep your best existing clone.':'Ready. Choose a goal above and find your best clone.' }));
  if(lastRun)results.append(runInputSummary(lastRun));
  const resultGroups=groupedBreedingResults(resultRoutes,resultFilter);
  resultPage=Math.min(resultPage,Math.max(0,Math.ceil(resultGroups.length/RESULTS_PER_PAGE)-1));
  const rankedResults=resultGroups;
  if(resultRoutes.length)results.append(node('p',{class:'dim genetics-sort-note',text:'3. Make your best clone · target fit and reliable recipes first'}));
  if(resultRoutes.length&&!rankedResults.length)results.append(node('p',{class:'genetics-empty',text:'No results match these filters.'}));
  const more=node('details',{class:'genetics-more-results'},node('summary',{text:'See other results · '+Math.max(0,resultGroups.length-1)}));more.open=moreResultsOpen;more.addEventListener('toggle',()=>{moreResultsOpen=more.open;});
  if(resultGroups.length>RESULTS_PER_PAGE)results.append(resultPagination(resultGroups.length));
  for (const [offset,group] of resultGroups.slice(resultPage*RESULTS_PER_PAGE,(resultPage+1)*RESULTS_PER_PAGE).entries()) {
    const rank=resultPage*RESULTS_PER_PAGE+offset;
    const selectedKey=recipeSelections.get(group.key);
    const recipeIndex=Math.max(0,group.routes.findIndex(route=>breedingRouteKey(route)===selectedKey));
    const route=group.routes[recipeIndex];
    const section=node('section',{class:'genetics-card','data-result-rank':rank+1,'data-goal-matches':route.goalMatches,'data-result-chance':route.chance},node('h2',{text:(rank===0?'Best result':'Result #'+(rank+1))+' · Generation '+route.generation}));
      if(group.routes.length>1){const recipes=node('details',{class:'genetics-other-recipes'},node('summary',{text:'Other ways to make this clone · '+group.routes.length+' recipes'}),recipeNavigation(group,recipeIndex));recipes.open=openRecipeGroups.has(group.key);recipes.addEventListener('toggle',()=>{if(recipes.open)openRecipeGroups.add(group.key);else openRecipeGroups.delete(group.key);});section.append(recipes);}
      const chance = Math.round(route.chance * 1000) / 10;
      const result = node('article', { class: 'genetics-result' },
        node('div', { class: 'genetics-result-top' }, node('strong', { text: `${route.center.crop} · ${route.goalMatches}/6 target genes` }), node('span', { class: `genetics-chance ${chance >= 99.9 ? 'is-certain' : ''}`, text: route.orderDependent?'Conditional · server donor order':'No tie · predicted outcome' })),
        node('div', { class: 'genetics-route-genes' }, node('span', { class: 'dim', text: 'Predicted center genes' }), geneStrip(route.genes)),
        simpleRecipeInstructions(route), slotExplanation(route),
        recipeDependencies(route),
        node('div', { class: 'genetics-route-layout' },
          node('div', { class: 'genetics-route-center' }, node('strong', { text: 'Center plant' }), node('span', { text: route.center.name }), route.center.isAnyCenter ? null : geneStrip(route.center.genes)),
          node('div', { class: 'genetics-route-neighbors' }, node('strong', { text: `Surrounding plants · ${route.neighbors.length}` }), ...route.neighbors.map((plant, index) => node('div', { class: 'genetics-route-neighbor' }, node('span', { class: 'genetics-route-index', text: `#${index + 1}` }), node('span', { text: plant.name }), geneStrip(plant.genes)))),
        ),
        planterPreview(route),
        node('details',{class:'genetics-metrics'},node('summary',{text:'Technical details'}),node('p',{text:'Gene score: '+Math.round(route.score*100)/100+' · Generation '+route.generation+' · No-tie predictions require valid same-crop donors; conditional prerequisites stay conditional.'})),
        node('button',{type:'button',text:'Copy recipe',onclick:async(event)=>{try{await navigator.clipboard.writeText(breedingRecipeText(route));event.target.textContent='Recipe copied';}catch{event.target.textContent='Clipboard unavailable';}}}),
        node('button',{type:'button',text:state.plants.some(p=>p.genes===route.genes&&p.crop===route.center.crop)?'Already in current input':'Add result to manual input',disabled:state.plants.length>=MAX_PLANTS||state.plants.some(p=>p.genes===route.genes&&p.crop===route.center.crop)?'disabled':null,onclick:(event)=>{if(state.plants.length>=MAX_PLANTS){event.target.textContent='Manual input is full';return;}if(!state.plants.some(p=>p.genes===route.genes&&p.crop===route.center.crop)){state.plants.push({id:crypto.randomUUID(),name:'Result '+route.genes,crop:route.center.crop,genes:route.genes,group:'Calculated'});save();}bulkNotice='Result clone added to the current input. Calculate again to use it.';render();}}),
      );
      if (route.ambiguousSlots.length) result.append(node('p', { class: 'dim', text: `Tie in slots ${route.ambiguousSlots.map((n) => n + 1).join(', ')}. This result uses the displayed donor enumeration order. A different server order can change it; no random chance is implied.` }));
      section.append(result);
    if(offset===0)results.append(section);else more.append(section);
  }
  if(resultGroups.length>1)results.append(more);
  if(resultGroups.length>RESULTS_PER_PAGE)results.append(resultPagination(resultGroups.length));

  right.append(results, node('p', { class: 'genetics-note', text: 'Same crop, same planter, living donors within 1.5 metres. The center only changes when a donor total strictly outweighs it. Tied recipes depend on server donor order; check the resulting clone in game.' }));
  workspace.append(right); return workspace;
}

function renderFarm() {
  const controls = node('div', { class: 'genetics-toolbar' });
  const rows = optionList([[1, '1 row'], [2, '2 rows'], [3, '3 rows'], [4, '4 rows'], [5, '5 rows'], [6, '6 rows']], String(state.bed.rows));
  const cols = optionList([[1, '1 column'], [2, '2 columns'], [3, '3 columns'], [4, '4 columns'], [5, '5 columns'], [6, '6 columns']], String(state.bed.cols));
  const saveBtn = node('button', { class: 'primary', type: 'button', text: 'Save bed layout' });
  controls.append(field('Rows', rows), field('Columns', cols), saveBtn);
  const grid = node('div', { class: 'farm-layout' });
  const draw = () => {
    state.bed.rows = Number(rows.value); state.bed.cols = Number(cols.value);
    grid.style.setProperty('--farm-cols', state.bed.cols);
    const count = state.bed.rows * state.bed.cols;
    state.bed.cells = Array.from({ length: count }, (_, i) => state.bed.cells[i] || '');
    grid.replaceChildren();
    for (let i = 0; i < count; i++) {
      const cell = node('div', { class: 'farm-cell' }, node('small', { text: `Bed ${i + 1}` }));
      const select = optionList([['', 'Empty'], ...state.plants.map((p) => [p.id, `${p.crop} · ${p.name}`])], state.bed.cells[i]);
      select.addEventListener('change', () => { state.bed.cells[i] = select.value; save();draw(); });
      cell.append(select);
      const plant = state.plants.find((p) => p.id === state.bed.cells[i]);
      if (plant) cell.append(geneStrip(plant.genes));
      grid.append(cell);
    }
  };
  rows.addEventListener('change', draw); cols.addEventListener('change', draw);
  saveBtn.addEventListener('click', () => { save(); saveBtn.textContent = 'Layout saved'; setTimeout(() => { saveBtn.textContent = 'Save bed layout'; }, 1300); });
  draw();
  const summary = node('p', { class: 'dim', text: `${state.plants.length} saved clones available. Assign a saved clone to each planter position.` });
  return node('div', {}, card('Farm planner', node('div', {}, controls, summary, grid)), node('p', { class: 'genetics-note', text: 'This planner records a layout only. It does not simulate water, light, temperature or server-specific growth settings.' }));
}

function renderTea() {
  const cards = node('div', { class: 'tea-grid' });
  for (const [name, slug, effect] of teaTypes) {
    const recipeLink = node('a', { href: `https://wiki.facepunch.com/rust/item/${slug}`, target: '_blank', rel: 'noopener noreferrer', class: 'settings-link', text: 'Official recipe and effects â†—' });
    cards.append(node('article', { class: 'tea-card' }, node('h3', { text: `${name} Tea` }), node('p', { text: effect }), node('p', { text: 'Progression: Basic â†’ 4 Basic teas make Advanced â†’ 4 Advanced teas make Pure.' }), recipeLink));
  }
  return node('div', {}, cards, node('p', { class: 'genetics-note', text: 'Berry inputs and buff values can change with Rust updates. Check the linked current item page before batching a large recipe.' }));
}

function renderGuide() {
  const entries = [
    ['Six ordered slots', 'Record the genes left to right exactly as shown on each plant. G, Y and H are beneficial; W increases water use and X is empty.'],
    ['Compare same crop types', 'Breeding routes only combine neighboring clones of the same plant type. Keep separate seed lines for different crops.'],
    ['Target a useful line', 'GGGYYY emphasizes growth and yield. GGYYYY trades some growth for an additional yield gene and is a common low-maintenance target.'],
    ['Use real adjacency', 'The calculator predicts from the neighbors you choose. In game, a planter layout and the genes around each plant determine what can crossbreed.'],
  ];
  const cards = node('div', { class: 'guide-grid' });
  for (const [title, copy] of entries) cards.append(node('article', { class: 'guide-card' }, node('h3', { text: title }), node('p', { text: copy })));
  return node('div', {}, cards, node('p', { class: 'genetics-note' }, 'Plant genetics reference: ', node('a', { href: 'https://wiki.facepunch.com/rust/Farming', target: '_blank', rel: 'noopener noreferrer', text: 'Facepunch Rust Wiki â†—' })));
}

function renderLivestock() {
  const form = node('form', { class: 'genetics-form livestock-form' });
  const animal = optionList([['Cow', 'Cow'], ['Sheep', 'Sheep']]);
  const name = node('input', { maxlength: '40', required: 'required', placeholder: 'Animal name' });
  const notes = node('input', { maxlength: '100', placeholder: 'Traits / notes (manual)' });
  form.append(field('Animal', animal), field('Name', name), field('Notes', notes), node('button', { class: 'primary', type: 'submit', text: 'Save animal' }));
  form.addEventListener('submit', (event) => { event.preventDefault(); state.animals.unshift({ id: crypto.randomUUID(), type: animal.value, name: name.value.trim(), notes: notes.value.trim() }); save(); render(); });
  const list = node('div', { class: 'genetics-list' });
  if (!state.animals.length) list.append(node('div', { class: 'genetics-empty', text: 'No animal records saved.' }));
  for (const record of state.animals) {
    const remove = node('button', { class: 'x', type: 'button', text: '×', 'aria-label': `Delete ${record.name}` });
    remove.addEventListener('click', () => { state.animals = state.animals.filter((a) => a.id !== record.id); save(); render(); });
    list.append(node('article', { class: 'genetics-plant' }, node('div', {}, node('strong', { text: record.name }), node('small', { text: `${record.type}${record.notes ? ` · ${record.notes}` : ''}` })), remove));
  }
  return node('div', {}, node('p', { class: 'genetics-note', text: 'Animal records are kept separate from plant genetics. Rust+ does not provide an animal gene-scan feed here, so details are manual.' }), card('Livestock records · Beta', node('div', {}, form, list)));
}

const views = { breeding: renderBreeding, farm: renderFarm, tea: renderTea, guide: renderGuide, livestock: renderLivestock };
function render() {
  stopGeneScanner();
  $('#plantCount').textContent = String(state.plants.length);
  for (const button of document.querySelectorAll('.genetics-nav button')) button.classList.toggle('active', button.dataset.view === activeView);
  $('#geneticsView').replaceChildren(views[activeView]());
  showStorageStatus();
}
function showStorageStatus(){let status=$('#geneticsStorageStatus');if(!status){status=node('p',{id:'geneticsStorageStatus',class:'genetics-note',role:'status'});$('#geneticsView').before(status);}status.hidden=!storageWarning;status.textContent=storageWarning;}
for (const button of document.querySelectorAll('.genetics-nav button')) button.addEventListener('click', () => { activeView = button.dataset.view;button.closest('details')?.removeAttribute('open'); render(); });
render();

function editableGeneCell(plant,index) {
 const cell=node('td',{class:'gene-manual-sequence',text:plant?.genes||'------',contenteditable:'plaintext-only',role:'textbox','aria-label':'Genes for clone '+(index+1),spellcheck:'false',tabindex:0});
 cell.addEventListener('focus',()=>{if(!plant)cell.textContent='';});
 cell.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();cell.blur();}});
 cell.addEventListener('input',()=>cell.removeAttribute('aria-invalid'));
 cell.addEventListener('blur',()=>{const plant=state.plants[index];const entered=cell.textContent.trim(),genes=normalizeGenes(entered);if(!genes){cell.textContent=plant?.genes||'------';if(entered&&entered!=='------'){cell.setAttribute('aria-invalid','true');bulkNotice='Invalid genes were not saved. Use exactly six letters: G, Y, H, W or X.';const status=$('.genetics-import-status');if(status)status.textContent=bulkNotice;}return;}if(plant&&plant.genes===genes){cell.textContent=genes;return;}if(plant)plant.genes=genes;else state.plants.push({id:crypto.randomUUID(),name:'Clone '+(state.plants.length+1),crop:importCrop,genes,group:''});save();resultRoutes=[];searchAttempted=false;const table=$('.gene-manual-grid');table?.replaceWith(manualGeneGrid());const count=$('.genetics-clone-status strong');if(count)count.textContent=state.plants.length+' clones ready';const summary=$('.genetics-clone-list>summary');if(summary)summary.textContent='Your clones · '+state.plants.length+' / '+MAX_PLANTS;});return cell;
}
function exportGeneXml() {
 const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
 const xml='<plants>\n'+state.plants.map(p=>'  <plant name="'+escape(p.name)+'" crop="'+escape(p.crop)+'" genes="'+p.genes+'" />').join('\n')+'\n</plants>';
 const url=URL.createObjectURL(new Blob([xml],{type:'application/xml'}));node('a',{href:url,download:'openrustplus-genes.xml'}).click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function geneInputWorkspace() {
 const wrap=node('div'),tabs=node('div',{class:'genetics-input-tabs'});
 for(const [key,label] of [['manual','Current clones'],['saved','Saved ('+state.savedPlants.length+')']])tabs.append(node('button',{type:'button',class:inputTab===key?'active':'',text:label,onclick:()=>{inputTab=key;render();}}));wrap.append(tabs);

 if(inputTab==='saved') {
  for(const plant of state.savedPlants)wrap.append(node('article',{class:'genetics-saved-set'},node('strong',{text:plant.name}),geneStrip(plant.genes),node('button',{text:state.plants.length>=MAX_PLANTS?'Current input is full':'Add clone',disabled:state.plants.length>=MAX_PLANTS?'disabled':null,onclick:()=>{if(state.plants.length>=MAX_PLANTS)return;state.plants.push({...plant,id:crypto.randomUUID()});save();resultRoutes=[];searchAttempted=false;inputTab='manual';render();}}),node('button',{text:'Delete clone',onclick:()=>{state.savedPlants=state.savedPlants.filter(p=>p.id!==plant.id);save();render();}})));
  wrap.append(node('h3',{text:'Saved batches'}));
  for(const set of state.savedSets)wrap.append(node('article',{class:'genetics-saved-set'},node('strong',{text:set.name}),node('small',{text:set.plants.length+' clones'}),node('button',{text:'Load',onclick:()=>{state.plants=structuredClone(set.plants).slice(0,MAX_PLANTS);state.bed.cells=[];resultRoutes=[];searchAttempted=false;save();inputTab='manual';render();}}),node('button',{text:'Delete',onclick:()=>{state.savedSets=state.savedSets.filter(s=>s.id!==set.id);save();render();}})));
  if(!state.savedSets.length)wrap.append(node('p',{class:'dim',text:'Save your manual list as a named batch.'}));return wrap;
 }
 const name=node('input',{placeholder:'Batch name',maxlength:60,'aria-label':'Batch name'});
 const extras=node('details',{class:'genetics-extra-input'},node('summary',{text:'Save, scan & more'}));
 const tools=node('div',{class:'genetics-input-tools'},name,node('button',{text:'Save batch',onclick:()=>{if(!state.plants.length||state.savedSets.length>=50)return;state.savedSets.unshift({id:crypto.randomUUID(),name:name.value.trim()||'Batch '+(state.savedSets.length+1),plants:structuredClone(state.plants)});save();inputTab='saved';render();}}),node('button',{text:'Save genes',onclick:()=>{saveGenesToLibrary();render();}}),node('button',{text:'Sample',onclick:()=>{const genes='HYYXGY GGGXYW GHYYGX XGHGYG XYYYGH XYGYGX XGGYGW XYYXYH WYGYHW HGGWHG WYHYHG GHYWHY YYYXWW XYGHYX HHYGHH XYYWYX XGYHXG GHYYHX YGHXYH WGYXYH XGYWYW XHYWGY'.split(' ');state.plants=genes.map((genes,index)=>({id:crypto.randomUUID(),name:'Sample '+(index+1),crop:'Hemp',genes,group:'Sample'}));state.bed.cells=[];resultRoutes=[];searchAttempted=false;save();render();}}),node('button',{text:'Clear',onclick:()=>{state.plants=[];state.bed.cells=[];resultRoutes=[];searchAttempted=false;save();render();}}),node('button',{text:'Export XML',onclick:exportGeneXml}));
 extras.append(tools,node('details',{},node('summary',{text:'Add or organize clones'}),renderPlantList()));
  extras.append(createGeneScanner(node,text=>{try{const parsed=parsePlantImport(text,'Hemp',crops);const known=new Set(state.plants.map(p=>p.crop+':'+p.genes));let added=0;for(const p of parsed.plants){if(state.plants.length>=MAX_PLANTS)break;if(known.has(p.crop+':'+p.genes))continue;known.add(p.crop+':'+p.genes);state.plants.push({...p,id:crypto.randomUUID(),group:'Scanned'});added++;}bulkNotice='Imported '+added+' reviewed clones.';save();resultRoutes=[];searchAttempted=false;render();}catch(e){bulkNotice=e.message;}}));
 const list=node('details',{class:'genetics-clone-list'},node('summary',{text:'Your clones · '+state.plants.length+' / '+MAX_PLANTS}),manualGeneGrid(),node('button',{type:'button',class:'genetics-show-slots',text:showAllSlots?'Show fewer empty slots':'Add more manual slots',onclick:()=>{showAllSlots=!showAllSlots;cloneListOpen=true;render();}}));list.open=cloneListOpen;list.addEventListener('toggle',()=>{cloneListOpen=list.open;});
 wrap.append(bulkPlantImport(),node('details',{class:'genetics-single-clone'},node('summary',{text:'Add one clone'}),plantForm()),node('div',{class:'genetics-clone-status'},node('strong',{text:state.plants.length+' clones ready'}),node('small',{text:storageWarning?'Not saved to device. Export XML before closing.':'Saved automatically on this device'})),list,extras);return wrap;
}
function calculationSettings() {
 const box=node('details',{class:'genetics-calculation-settings'},node('summary',{text:'Calculation settings'})),body=node('div',{class:'genetics-toolbar'});
 for(const [key,label,min,max] of [['workerCount','Calculation workers',1,Math.max(1,Math.min(8,navigator.hardwareConcurrency||2))],['minNeighbors','Minimum surrounding clones',1,8],['nextGenerationPlants','Plants added to next generation',1,24],['minimumScore','Minimum tracked score',-60,60],['resultLimit','Recipes retained per generation',1,120]]) {
  const input=node('input',{type:'number',min,max,value:state.settings[key],'aria-label':label});input.addEventListener('change',()=>{state.settings[key]=Math.max(min,Math.min(max,Math.trunc(Number(input.value))||0));input.value=state.settings[key];save();});body.append(field(label,input));
 }
 const allowTies=node('input',{type:'checkbox','aria-label':'Include donor-order-dependent recipes'});allowTies.checked=state.settings.allowTies===true;allowTies.addEventListener('change',()=>{state.settings.allowTies=allowTies.checked;save();});body.append(field('Include donor-order-dependent recipes (advanced)',allowTies));
 const repeat=node('input',{type:'checkbox'});repeat.checked=state.settings.withRepetitions;repeat.addEventListener('change',()=>{state.settings.withRepetitions=repeat.checked;save();});body.append(field('Allow repeated source clones',repeat));
 for(const gene of ['G','Y','H','W','X']){const input=node('input',{type:'number',min:-10,max:10,step:.1,value:state.settings.geneScores[gene],'aria-label':'Score '+gene});input.addEventListener('change',()=>{state.settings.geneScores[gene]=Math.max(-10,Math.min(10,Number(input.value)||0));save();});body.append(field(gene+' score',input));}
 box.append(body,node('p',{class:'dim',text:'Scores rank results without changing inheritance: G/Y/H weight 0.6, W/X weight 1. Large searches stop at 2 million candidate layouts per generation; reduce the range if needed.'}));return box;
}
function resultFilters() {
 const wrap=node('div',{class:'genetics-toolbar genetics-result-filters'});
 for(const [key,label,max] of [['G','Minimum G',6],['Y','Minimum Y',6],['H','Minimum H',6]]){const input=node('input',{type:'number',min:0,max,value:resultFilter[key],'aria-label':label});input.addEventListener('change',()=>{resultFilter[key]=Math.max(0,Math.min(max,Number(input.value)||0));resultPage=0;render();});wrap.append(field(label,input));}
 const reliable=node('input',{type:'checkbox','aria-label':'Only order-independent recipes'});reliable.checked=resultFilter.chance>0;reliable.addEventListener('change',()=>{resultFilter.chance=reliable.checked?100:0;resultPage=0;render();});wrap.append(field('Only order-independent recipes',reliable));return wrap;
}

function recipeDependencies(route) {
 const required=requiredBreedingRecipes(route);if(!required.length)return null;
 const list=node('ol',{class:'genetics-prerequisite-list'});
 for(const plant of required){const recipe=plant.sourceRoute;list.append(node('li',{},node('strong',{text:'Make '+plant.genes}),geneStrip(plant.genes),node('p',{text:'Center: '+(recipe.center.isAnyCenter?'any same-type clone':recipe.center.name+' ('+recipe.center.genes+')')}),node('p',{text:'Around it: '+recipe.neighbors.map(p=>p.name+' ('+p.genes+')').join(', ')})));}
 return node('details',{class:'genetics-dependencies'},node('summary',{text:'First make these clones · '+required.length+' steps'}),list);
}

function saveGenesToLibrary(){for(const plant of state.plants){if(state.savedPlants.length>=1000)break;if(!state.savedPlants.some(p=>p.genes===plant.genes&&p.crop===plant.crop))state.savedPlants.push({...plant,id:crypto.randomUUID()});}save();}

function resultPagination(total){
 const first=resultPage*RESULTS_PER_PAGE+1,last=Math.min(total,first+RESULTS_PER_PAGE-1);
 return node('div',{class:'genetics-result-pagination'},node('span',{text:'Results '+first+'â€“'+last+' of '+total}),node('button',{type:'button',text:'Previous results',disabled:resultPage===0?'disabled':null,onclick:()=>{resultPage--;render();}}),node('button',{type:'button',text:'Next results',disabled:last>=total?'disabled':null,onclick:()=>{resultPage++;render();}}));
}
function recipeNavigation(group,index){
 const choose=(next)=>{recipeSelections.set(group.key,breedingRouteKey(group.routes[next]));render();};
 return node('div',{class:'genetics-recipe-navigation','data-recipe-count':group.routes.length,'data-recipe-index':index},node('strong',{text:group.genes}),node('span',{text:'Recipe '+(index+1)+' of '+group.routes.length}),node('button',{type:'button',text:'Previous recipe',disabled:index===0?'disabled':null,onclick:()=>choose(index-1)}),node('button',{type:'button',text:'Next recipe',disabled:index>=group.routes.length-1?'disabled':null,onclick:()=>choose(index+1)}));
}

function simpleRecipeInstructions(route){const prerequisites=[route.center,...route.neighbors].filter(p=>p.sourceRoute);return node('div',{class:'genetics-simple-recipe'},node('strong',{text:'How to make this clone'}),node('ol',{},prerequisites.length?node('li',{text:'First make the intermediate clones in the recipes below.'}):null,node('li',{text:route.center.isAnyCenter?'Use any extra clone of the same plant type as the center.':'Use '+route.center.name+' ('+route.center.genes+') as the center.'}),node('li',{text:'Place the '+route.neighbors.length+' surrounding clones of the same crop in the same planter, within 1.5 metres. Repeated names mean separate copies.'}),node('li',{text:'After crossbreeding, check the resulting genes in game before taking clones.'})));}

function invalidateBreedingResults(){
 calculationRevision++;if(routeWorkerPending){routeWorker?.terminate();routeWorkerPending=null;routeWorker=null;}
 for(const button of document.querySelectorAll('.genetics-goal-card button')){
  if(button.textContent==='Calculating routes…'||button.textContent==='Find best clone'){button.textContent='Find best clone';button.disabled=state.plants.length<1;}
  if(button.textContent==='Cancel calculation'){button.hidden=true;button.disabled=true;}
 }
 resultRoutes=[];lastRun=null;searchAttempted=false;resultPage=0;
 const results=document.querySelector('#breedingResults');if(results)results.replaceChildren(node('div',{class:'genetics-empty',text:'Input or goal changed. Find the best clone again to calculate with the current data.'}));
 const filters=document.querySelector('.genetics-filter-options');if(filters)filters.hidden=true;
}
function runInputSummary(run){
 const list=node('div',{class:'genetics-run-input-list'},...run.plants.map(p=>node('div',{},node('span',{text:p.name}),geneStrip(p.genes))));
  return node('details',{class:'genetics-run-summary'},node('summary',{text:'Calculated from '+run.plants.length+' supplied clones · goal '+run.target+(run.options.targetGenes?' (exact slot order)':' (gene counts)')}),node('p',{class:'dim',text:'These are the actual input genes sent to the calculation workers. Presets and count goals such as 3G3Y compare gene counts. A custom six-letter code requires the exact slot order.'}),list);
}

function slotExplanation(route){
 const details=node('details',{class:'genetics-slot-explanation'},node('summary',{text:'Why these genes? · six-slot calculation'}));
 const rows=explainCross(route.center,route.neighbors);const table=node('table',{},node('thead',{},node('tr',{},...['Slot','Center','Donor votes','Result'].map(text=>node('th',{text})))),node('tbody',{},...rows.map(row=>node('tr',{},node('td',{text:row.slot}),node('td',{text:row.centerGene+' ('+row.centerWeight+')'}),node('td',{text:Object.entries(row.votes).filter(([,weight])=>weight>0).map(([gene,weight])=>gene+': '+weight).join(' · ')}),node('td',{text:row.outcomes.join(' / ')+(row.ambiguous?' · depends on donor order':row.retained?' · retained':' · overrides')})))));
 details.append(table,node('p',{class:'dim',text:'The current dedicated server excludes the center from donor totals and keeps it unless the leading total is strictly larger. Equal donor totals keep the gene that reached that weight first in server enumeration order. One shared donor order applies to all six slots; these are not independent coin flips. G/Y/H = 0.6 and W/X = 1 are verified in the original generic.genes asset, referenced by all 14 supported plant prefabs.'}),node('a',{href:'https://rust.facepunch.com/news/farming-update',target:'_blank',rel:'noopener noreferrer',text:'Source: Facepunch Farming 2.0'}));return details;
}
