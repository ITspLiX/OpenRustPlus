import {CONVEYOR_CONTAINERS,KEEP_LIT_MAX,conveyorCapacity} from './conveyor-containers.js?v=workbench-r15';
import {normalizeConveyorRules,conveyorGameJson,parseConveyorImport,isConveyorShortname,CONVEYOR_CATEGORIES,MAX_CONVEYOR_RULES} from './conveyor-format.js?v=workbench-r15';
const $ = (selector) => document.querySelector(selector);
const containers=CONVEYOR_CONTAINERS;
const categories = ['Weapons', 'Construction', 'Items', 'Resources', 'Clothing', 'Tools', 'Medical', 'Food', 'Ammo', 'Traps', 'Other', 'Components', 'Electrical', 'Fun'];
const modes = ['MAX', 'BUFFER', 'MIN'];
let favoriteIds=new Set(),favoritesOnly=false,selectedItems=[];
let me = null, presetFilters=[], itemCatalogue=[], filters = [], draft = null, query = '', containerFilter = '', collectionFilter = '', selectedCategories = [], sort = 'popular', requestTimer = null, searchResults = [];

function el(tag, attrs = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') element.className = value;
    else if (key === 'text') element.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') element.addEventListener(key.slice(2).toLowerCase(), value);
    else if (['checked','selected','disabled','multiple','readonly'].includes(key)) element[key==='readonly'?'readOnly':key]=!!value;
    else if (value != null) element.setAttribute(key, value);
  }
  for (const child of children.flat(Infinity)) if (child != null) element.append(child instanceof Node ? child : document.createTextNode(String(child)));
  return element;
}
async function api(method, url, body) {
  const response = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401) { location.href = '/'; throw new Error('Please sign in to OpenRustPlus first.'); }
  if (!response.ok) throw new Error(result.error || result.message || response.statusText || 'Request failed.');
  return result;
}
function notice(message = '', kind = '') {
  const region = $('#conveyorNotice');
  region.textContent = message;
  region.dataset.kind = kind;
}
function field(label, control) { return el('label', { class: 'conveyor-field' }, el('span', { text: label }), control); }
function containerOptions(selected = '') { return containers.map(([id, label]) => el('option', { value: id, selected: id === selected, text: label })); }
function ruleHint(mode) {
  return mode === 'BUFFER' ? 'Transfer this batch when the output has at least this amount.'
    : mode === 'MIN' ? 'Only transfer when the input container has at least this amount.'
      : 'Maximum amount in the output container; 0 means unlimited.';
}
function filterExport(filter) {
  return conveyorGameJson(filter);
}
async function copyText(value) {
  try { await navigator.clipboard.writeText(value); notice('Configuration copied to clipboard.', 'success'); }
  catch { notice('Clipboard access is unavailable in this browser.', 'error'); }
}
function download(filter) {
  const safeName = String(filter.name || 'conveyor-filter').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'conveyor-filter';
  const url = URL.createObjectURL(new Blob([filterExport(filter)], { type: 'application/json' }));
  const link = el('a', { href: url, download: `${safeName}.json` }); document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function recordUse(filter) {
  if(filter.isPreset)return;
  try { const result = await api('POST', `/api/conveyor-filters/${encodeURIComponent(filter.id)}/use`); filter.uses = result.uses; }
  catch (error) { notice(error.message, 'error'); }
}
async function reloadFilters() {
  const result = await api('GET', '/api/conveyor-filters');
  filters = Array.isArray(result.filters) ? result.filters : [];
}
function renderFilters() {
  const list = $('#filterList'), normalized = query.trim().toLowerCase();
  const matches = [...presetFilters,...filters].filter((filter) => (!favoritesOnly||favoriteIds.has(filter.id)) && selectedItems.every(short=>filter.rules.some(r=>r.short===short)) && (!normalized || [filter.name, filter.collection, filter.description, filter.containerName, ...(filter.categories || []), ...filter.rules.map((rule) => rule.item)].join(' ').toLowerCase().includes(normalized))
    && (!containerFilter || filter.container === containerFilter)
    && (!collectionFilter || filter.collection === collectionFilter)
    && (!selectedCategories.length || selectedCategories.some((category) => (filter.categories || []).includes(category))));
  const score = (filter) => Math.max(0, Number(filter.uses) || 0) / Math.max(1, (Date.now() - Number(filter.createdAt || Date.now())) / 604800000);
  matches.sort(sort === 'new' ? (a, b) => b.createdAt - a.createdAt
    : sort === 'updated' ? (a, b) => b.updatedAt - a.updatedAt
      : sort === 'used' ? (a, b) => (b.uses || 0) - (a.uses || 0) || b.updatedAt - a.updatedAt
        : (a, b) => score(b) - score(a) || b.updatedAt - a.updatedAt);
  $('#filterCount').textContent = `${matches.length} / ${filters.length+presetFilters.length}`;
  if (!matches.length) {
    list.replaceChildren(el('div', { class: 'item dim', text: (filters.length+presetFilters.length) ? 'No configurations match these filters. Clear filters or create a new configuration.' : 'No saved team filters yet. Create a configuration or import one to start the shared library.' }));
    return;
  }
  list.replaceChildren(...matches.map((filter) => {
    const actions = el('div', { class: 'conveyor-actions' });
    actions.append(el('button',{title:'Favorite filter',onclick:()=>{if(favoriteIds.has(filter.id))favoriteIds.delete(filter.id);else favoriteIds.add(filter.id);localStorage.setItem('orp.conveyor.favorites.'+me.username,JSON.stringify([...favoriteIds]));renderFilters();}},favoriteIds.has(filter.id)?'★ Favorite':'☆ Favorite'));
    actions.append(el('button', { title: 'Copy JSON configuration', onclick: async () => { await recordUse(filter); await copyText(filterExport(filter)); renderFilters(); } }, 'Copy JSON'));
    actions.append(el('button', { title: 'Download Rust JSON configuration', onclick: async () => { await recordUse(filter); download(filter); renderFilters(); } }, 'Download'));
    actions.append(el('button',{onclick:()=>{const {id,createdBy,createdAt,updatedAt,uses,isPreset,...config}=filter;const url=URL.createObjectURL(new Blob([JSON.stringify({format:'openrustplus-conveyor-filter',version:2,...config},null,2)],{type:'application/json'}));const link=el('a',{href:url,download:'orp-'+filter.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.json'});link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}},'ORP backup'));
    if(filter.isPreset)actions.append(el('button',{onclick:()=>openEditor({...structuredClone(filter),id:undefined,isPreset:undefined,collection:'Templates',name:filter.name})},'Use template'));
    if (!filter.isPreset && (me?.role === 'admin' || (['member', 'admin'].includes(me?.role) && filter.createdBy === me?.username))) {
      actions.append(el('button', { onclick: () => openEditor(filter) }, 'Edit'));
      actions.append(el('button', { onclick: async () => {
        if (!confirm(`Delete “${filter.name}”?`)) return;
        try { await api('DELETE', `/api/conveyor-filters/${encodeURIComponent(filter.id)}`); filters = filters.filter((entry) => entry.id !== filter.id); renderFilters(); }
        catch (error) { notice(error.message, 'error'); }
      } }, 'Delete'));
    }
    const card = el('article', { class: 'conveyor-filter-card' },
      el('div', { class: 'conveyor-filter-head' }, el('strong', { class: 'name', title: filter.name, text: filter.name }), el('span', { class: 'chip', text: `${filter.rules.length}/30 rules${filter.isPreset ? ' · Template' : ' · '+(filter.uses||0)+' uses'}` })),
      el('div', { class: 'dim', text: `${filter.containerName || 'Container'} · ${filter.slots} slots${filter.collection ? ` · ${filter.collection}` : ''}` }),
      filter.description ? el('div', { class: 'dim', text: filter.description }) : null,
      filter.categories?.length ? el('div', { class: 'conveyor-tags' }, ...filter.categories.map((category) => el('span', { class: 'chip', text: category }))) : null,
      el('div',{class:'conveyor-item-grid'},...filter.rules.map(rule=>itemTile(rule))),
      filter.perfectSmelting ? el('div', { class: 'hint', text: 'Perfect Smelting · keep-lit values included' }) : null,
      actions);
    return card;
  }));
}
function renderLibraryControls() {
  const containerSelect = $('#containerFilter');
  containerSelect.replaceChildren(el('option', { value: '', text: 'Any container' }), ...containerOptions(containerFilter));
  containerSelect.value = containerFilter;
  const collections = [...new Set([...presetFilters,...filters].map((filter) => filter.collection).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  $('#collectionFilter').replaceChildren(el('option', { value: '', text: 'Any collection' }), ...collections.map((value) => el('option', { value, text: value })));
  $('#collectionFilter').value = collectionFilter;
  const region = $('#categoryFilter');
  region.replaceChildren(...categories.map((category) => {
    const checkbox = el('input', { type: 'checkbox', checked: selectedCategories.includes(category), onchange: (event) => {
      selectedCategories = event.target.checked ? [...selectedCategories, category] : selectedCategories.filter((entry) => entry !== category);
      $('#categorySummary').textContent = selectedCategories.length ? `Categories · ${selectedCategories.length}` : 'Categories';
      renderFilters();
    } });
    return el('label', { class: 'chk' }, checkbox, category);
  }));
  $('#categorySummary').textContent = selectedCategories.length ? `Categories · ${selectedCategories.length}` : 'Categories';
  $('#sortButtons').replaceChildren(...[['popular', 'Popular'], ['new', 'New'], ['updated', 'Updated'], ['used', 'Most Used']].map(([value, label]) => el('button', { 'aria-pressed': String(sort === value), onclick: () => { sort = value; renderSort(); renderFilters(); } }, label)));
  renderSort();
}
function renderSort() { for (const button of $('#sortButtons').children) button.setAttribute('aria-pressed', String(button.textContent.toLowerCase().replace('most used', 'used') === sort)); }

function openEditor(filter=null){
 draft=filter?structuredClone(filter):{name:'',container:'large-box',slots:48,collection:'',description:'',categories:[],perfectSmelting:false,rules:[]};
 draft.categories=Array.isArray(draft.categories)?draft.categories:[];
 if(draft.rules.length)draft.rules=normalizeConveyorRules(draft.rules).map(enrichRule);
 const root=$('#conveyorEditor');root.replaceChildren();
 const name=el('input',{maxlength:64,value:draft.name,required:'required','aria-label':'Configuration name'}),container=el('select',{},...containerOptions(draft.container)),slots=el('input',{type:'number',min:1,max:300,value:draft.slots||48}),collection=el('input',{maxlength:80,value:draft.collection||'',placeholder:'e.g. Smelting/Ore'}),notes=el('textarea',{maxlength:300,rows:2},draft.description||'');
 const rules=el('div',{class:'conveyor-rule-list'}),counter=el('strong'),preview=el('textarea',{class:'conveyor-json-preview',readonly:'readonly',rows:7,'aria-label':'Native Rust JSON preview'}),search=el('input',{type:'search',placeholder:'Search Rust items…','aria-label':'Search Rust items'}),matches=el('div',{class:'conveyor-item-results'});
 const category=el('select',{'aria-label':'Add game category'},el('option',{value:'',text:'Select a game category…'}),...CONVEYOR_CATEGORIES.map(c=>el('option',{value:c.id,text:c.name})));
 const short=el('input',{placeholder:'Exact Rust shortname (optional)','aria-label':'Rust item shortname'});
 const capacity=el('div',{class:'conveyor-capacity','aria-live':'polite'});
 const perfect=el('input',{type:'checkbox',checked:!!draft.perfectSmelting});
 const validation=el('p',{class:'conveyor-validation',role:'status','aria-live':'polite'});
 const copyButton=el('button',{type:'button',text:'Copy Rust JSON',onclick:()=>{try{copyText(conveyorGameJson(draft));}catch(e){notice(e.message,'error');}}});
 const downloadButton=el('button',{type:'button',text:'Download Rust JSON',onclick:()=>{try{download({...draft,name:name.value||'conveyor-filter'});}catch(e){notice(e.message,'error');}}});
 const saveButton=el('button',{class:'primary',type:'submit',text:'Save for team'});
 const updatePreview=()=>{
  let error='';
  try{
   if(!draft.rules.length)throw new Error('Add at least one item or category to prepare a configuration.');
   const invalid=[...rules.querySelectorAll('input[type=number]')].find(input=>!input.validity.valid);
   if(invalid)throw new Error(invalid.getAttribute('aria-label')+': enter a whole number from 0 to 1,000,000,000. Use 0 explicitly for unlimited or no threshold.');
   if(!slots.value||!slots.validity.valid)throw new Error('Container slots must be a whole number from 1 to 300.');
   preview.value=conveyorGameJson(draft);
   const plan=conveyorCapacity({...draft,container:container.value,slots:Number(slots.value)},itemCatalogue);
   capacity.replaceChildren(el('strong',{text:'Vanilla capacity estimate'}),...plan.groups.map(g=>el('p',{text:g.id+': '+g.used+' / '+g.slots+' slots'+(g.unlimited?' + unlimited rows':'')})),...plan.messages.map(text=>el('p',{class:'dim',text})));
  }catch(e){error=e.message;preview.value='';capacity.replaceChildren();}
  validation.textContent=error||'Ready · '+draft.rules.length+' rule'+(draft.rules.length===1?'':'s')+' · native Rust JSON';
  validation.dataset.kind=error?'error':'success';
  copyButton.disabled=downloadButton.disabled=!!error;
  saveButton.disabled=!!error||!['member','admin'].includes(me?.role);
 };
 const addRule=rule=>{if(draft.rules.length>=MAX_CONVEYOR_RULES)return notice('A conveyor supports up to 30 rules.','error');const key=rule.categoryId!=null?'category:'+rule.categoryId:'item:'+rule.short+':'+!!rule.isBlueprint;if(draft.rules.some(r=>(r.categoryId!=null?'category:'+r.categoryId:'item:'+r.short+':'+!!r.isBlueprint)===key))return notice('This target is already in the filter.','error');draft.rules.push({max:0,buffer:0,min:0,isBlueprint:false,keepLit:0,...rule});draw();};
 function draw(){
  counter.textContent='Filter rules · '+draft.rules.length+'/30';rules.replaceChildren();
  for(const [index,rule] of draft.rules.entries()){
   const amountControl=(key,label)=>{const input=el('input',{type:'number',min:0,max:1000000000,step:1,required:true,value:Number.isFinite(Number(rule[key]))?rule[key]:'','aria-label':label+' for '+(rule.short||rule.item),oninput:event=>{rule[key]=event.target.value===''?NaN:Number(event.target.value);event.target.setAttribute('aria-invalid',String(!event.target.validity.valid));updatePreview();}});return field(label,input);};
   const blueprint=el('input',{type:'checkbox',checked:rule.isBlueprint,onchange:event=>{rule.isBlueprint=event.target.checked;updatePreview();}});
   const head=el('div',{class:'row'},rule.categoryId==null?itemArtwork(rule,'is-editor'):null,el('strong',{class:'name',text:rule.categoryId!=null?'Category: '+rule.item:rule.item||rule.short}),el('span',{class:'dim',text:rule.short}),el('button',{type:'button',text:'Remove',onclick:()=>{draft.rules.splice(index,1);draw();}}));
   rules.append(el('article',{class:'conveyor-rule-row'},head,el('div',{class:'conveyor-native-amounts'},amountControl('max','Max output'),amountControl('buffer','Buffer'),amountControl('min','Min input')),rule.categoryId===null?el('label',{class:'chk'},blueprint,'Blueprint only'):null));
  }updatePreview();
 }
 container.addEventListener('change',()=>{slots.value=String(containers.find(c=>c[0]===container.value)?.[2]||48);updatePreview();});
 search.addEventListener('input',()=>{clearTimeout(requestTimer);const value=search.value.trim();if(value.length<2){matches.replaceChildren();return;}requestTimer=setTimeout(async()=>{try{const query=value.toLowerCase();const result={results:itemCatalogue.filter(i=>i.name.toLowerCase().includes(query)||i.short.includes(query)).slice(0,30)};if(search.value.trim()!==value||!root.contains(search))return;matches.replaceChildren(...result.results.map(item=>el('button',{type:'button',class:'conveyor-item-result',onclick:()=>{addRule({itemId:item.id,item:item.name,short:item.short,categoryId:null,stackSize:item.stackSize});search.value='';matches.replaceChildren();}},itemArtwork({short:item.short,item:item.name},'is-search'),el('span',{text:item.name}),el('span',{class:'dim',text:item.short}))));}catch(e){notice(e.message,'error');}},180);});
 const form=el('form',{class:'conveyor-editor',onsubmit:async event=>{event.preventDefault();try{const body={name:name.value.trim(),container:container.value,slots:Number(slots.value),collection:collection.value.trim(),description:notes.value.trim(),categories:draft.categories,perfectSmelting:perfect.checked,rules:normalizeConveyorRules(draft.rules)};const result=await api(draft.id?'PUT':'POST','/api/conveyor-filters'+(draft.id?'/'+encodeURIComponent(draft.id):''),body);const i=filters.findIndex(f=>f.id===result.filter.id);if(i<0)filters.unshift(result.filter);else filters[i]=result.filter;draft=null;root.replaceChildren();renderLibraryControls();renderFilters();notice('Native conveyor configuration saved for the team.','success');}catch(e){notice(e.message,'error');}}},
  el('div',{class:'conveyor-filter-head'},el('strong',{text:draft.id?'Edit configuration':'New configuration'}),el('button',{type:'button',text:'Cancel',onclick:()=>{draft=null;root.replaceChildren();}})),field('Configuration name',name),el('div',{class:'conveyor-editor-grid'},field('Output container',container),field('Container slots',slots)),field('Collection',collection),field('Notes',notes),counter,
  el('p',{class:'dim',text:'Max: output limit (0 = unlimited). Buffer: batch threshold. Min: input reserve. All three values are retained together.'}),rules,field('Add Rust item',search),matches,
  el('div',{class:'conveyor-editor-grid'},field('Add category rule',category),el('button',{type:'button',text:'Add category',onclick:()=>{const c=CONVEYOR_CATEGORIES.find(c=>c.id===Number(category.value));if(category.value!==''&&c)addRule({itemId:null,item:c.name,short:'',categoryId:c.id});}})),
  el('div',{class:'conveyor-editor-grid'},field('Add by exact shortname',short),el('button',{type:'button',text:'Add shortname',onclick:()=>{if(!isConveyorShortname(short.value.trim()))return notice('Enter a valid Rust shortname.','error');addRule({itemId:null,item:short.value.trim(),short:short.value.trim(),categoryId:null});short.value='';}})),
  capacity,
  el('div',{class:'conveyor-actions'},el('button',{type:'button',text:'Cap each Max to its slot group',onclick:()=>{const plan=conveyorCapacity({...draft,container:container.value,slots:Number(slots.value)},itemCatalogue);for(const rule of draft.rules){const limit=plan.limits.find(l=>l.short===rule.short&&l.isBlueprint===!!rule.isBlueprint);if(limit&&(rule.max===0||rule.max>limit.max))rule.max=limit.max;}draw();}}),el('label',{class:'chk'},perfect,'Perfect Smelting'),el('button',{type:'button',text:'Apply vanilla keep-lit Max',onclick:()=>{const values=KEEP_LIT_MAX[container.value];if(!values)return notice('Choose a furnace or refinery first.','error');for(const rule of draft.rules)if(values[rule.short]!=null&&!rule.isBlueprint){rule.max=values[rule.short];rule.keepLit=values[rule.short];}perfect.checked=true;draw();}})),
  el('p',{class:'dim',text:'Capacity and keep-lit advice use vanilla values. Check custom stack sizes, cook rates and connected compartments on modded servers. Category filters cannot guarantee exact slot use.'}),
  field('Native Rust JSON · paste this into the conveyor',preview),validation,el('div',{class:'conveyor-actions'},copyButton,downloadButton,saveButton));
 const sections=[...form.children];form.replaceChildren(sections[0],el('div',{class:'conveyor-workbench'},el('div',{class:'conveyor-workbench-rules'},...sections.slice(5,12)),el('div',{class:'conveyor-workbench-output'},...sections.slice(1,5),...sections.slice(12))));
 slots.addEventListener('input',updatePreview);root.append(form);draw();root.scrollIntoView({behavior:'smooth',block:'start'});
}

$('#filterSearch').addEventListener('input', (event) => { query = event.target.value; renderFilters(); });
$('#containerFilter').addEventListener('change', (event) => { containerFilter = event.target.value; renderFilters(); });
$('#collectionFilter').addEventListener('change', (event) => { collectionFilter = event.target.value; renderFilters(); });
function importFilterDraft(input, name) {
  const imported = parseConveyorImport(input, name);
  for (const key of ['id', 'createdBy', 'createdAt', 'updatedAt', 'uses']) delete imported[key];
  return imported;
}

$('#openPastedFilter').addEventListener('click',()=>{try{openEditor(importFilterDraft($('#pasteFilterJson').value));notice('JSON imported into the editor.','success');}catch(e){notice(e.message,'error');}});
$('#newFilter').addEventListener('click', () => openEditor());
$('#clearFilters').addEventListener('click', () => {selectedItems=[];favoritesOnly=false;$('#favoritesOnly').checked=false;$('#libraryItemSearch').value='';renderSelectedItems(); query = ''; containerFilter = ''; collectionFilter = ''; selectedCategories = []; $('#filterSearch').value = ''; renderLibraryControls(); renderFilters(); });
$('#importFilter').addEventListener('change', async (event) => {
  const input = event.currentTarget, file = input.files?.[0];
  if (!file) return;
  try {
    if(file.size>1000000)throw new Error('Filter imports are limited to 1 MB.');
    openEditor(importFilterDraft(await file.text(),file.name.replace(/\.(json|txt)$/i,'')));
  } catch (error) { notice(error.message, 'error'); }
  finally { input.value = ''; }
});

try {
  me = await api('GET', '/api/me');
  try{favoriteIds=new Set(JSON.parse(localStorage.getItem('orp.conveyor.favorites.'+me.username)||'[]'));}catch{}

  await reloadFilters();
  itemCatalogue=(await api('GET','/api/conveyor-items')).items;
  const catalogue=await fetch('/conveyor-presets/index.json').then(r=>r.json());
  presetFilters=await Promise.all(catalogue.presets.map(async preset=>({...parseConveyorImport(await fetch('/conveyor-presets/'+encodeURIComponent(preset.file)).then(r=>r.json()),preset.name),id:'preset-'+preset.id,isPreset:true,collection:'Templates',containerName:'Choose output container',uses:0,createdAt:0,updatedAt:0})));

  presetFilters.forEach(filter=>{filter.rules=filter.rules.map(enrichRule);filter.categories=[...new Set(filter.rules.map(rule=>rule.categoryId!==null?rule.item:displayCategory(itemCatalogue.find(i=>i.short===rule.short)?.category)).filter(Boolean))];});
  renderLibraryControls();
  renderFilters();
} catch (error) { notice(error.message, 'error'); }

function displayCategory(category){return ({Weapon:'Weapons',Attire:'Clothing',Tool:'Tools',Ammunition:'Ammo',Misc:'Other',Component:'Components'})[category]||category;}
function enrichRule(rule){const item=itemCatalogue.find(i=>i.short===rule.short);return item?{...rule,itemId:item.id,item:item.name,stackSize:item.stackSize}:rule;}

function renderSelectedItems(){const region=$('#selectedLibraryItems');region.replaceChildren(...selectedItems.map(short=>el('button',{type:'button',class:'chip',text:(itemCatalogue.find(i=>i.short===short)?.name||short)+' ×',onclick:()=>{selectedItems=selectedItems.filter(s=>s!==short);renderSelectedItems();renderFilters();}})));$('#libraryItemCount').textContent=selectedItems.length+'/5';}
$('#favoritesOnly').addEventListener('change',event=>{favoritesOnly=event.target.checked;renderFilters();});
$('#libraryItemSearch').addEventListener('input',event=>{const q=event.target.value.toLowerCase().trim(),region=$('#libraryItemMatches');if(q.length<2){region.replaceChildren();return;}region.replaceChildren(...itemCatalogue.filter(i=>!selectedItems.includes(i.short)&&(i.name.toLowerCase().includes(q)||i.short.includes(q))).slice(0,10).map(item=>el('button',{type:'button',text:item.name,onclick:()=>{if(selectedItems.length>=5)return notice('Select up to five items for the library search.','error');selectedItems.push(item.short);event.target.value='';region.replaceChildren();renderSelectedItems();renderFilters();}})));});

function itemArtwork(rule,extra=''){
 const wrap=el('span',{class:'conveyor-item-art '+extra});
 if(!rule.short)return wrap;
 const image=el('img',{src:'/api/item-icon/'+encodeURIComponent(rule.short)+'?v=item-art-r15',alt:'',loading:'lazy',decoding:'async',width:64,height:64,onerror:()=>{image.remove();wrap.classList.add('is-unavailable');wrap.textContent='?';wrap.title='Image unavailable: '+(rule.item||rule.short);}});
 wrap.append(image);return wrap;
}
function itemTile(rule){
 const max=Number(rule.max??(rule.mode==='MAX'?rule.amount:0))||0;
 const title=(rule.categoryId!=null?'Category: ':'')+(rule.item||rule.short)+' · Max '+max+' / Buffer '+(rule.buffer||0)+' / Min '+(rule.min||0)+(rule.isBlueprint?' · Blueprint':'');
 const tile=el('div',{class:'conveyor-item-tile'+(rule.categoryId!=null?' is-category':''),title,role:'img','aria-label':title,'data-item-short':rule.short||''});
 if(rule.categoryId!=null)tile.append(el('span',{class:'conveyor-category-symbol',text:'CAT'}),el('span',{class:'conveyor-category-name',text:rule.item}));else tile.append(itemArtwork(rule));
 if(rule.isBlueprint)tile.append(el('span',{class:'conveyor-blueprint-badge',text:'BP'}));
 tile.append(el('span',{class:'conveyor-item-amount',text:max?max>=10000?Math.round(max/1000)+'k':String(max):'∞'}));return tile;
}
