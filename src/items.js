import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './config.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OVERRIDE = path.join(env.dataDir, 'items.json');
const SOURCE = 'https://raw.githubusercontent.com/OrangeWulf/Rust-Docs/master/Items.md';
const ICON_DIR = path.join(env.dataDir, 'icons');
const ART_DIR=path.join(HERE,'..','public','assets','items');
const ART_FILES=new Map(JSON.parse(fs.readFileSync(path.join(ART_DIR,'manifest.json'),'utf8')).icons.map(icon=>[icon.short,icon.file]));
let db = {};

function readCatalogue(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return {}; }
}

const bundledItems = readCatalogue(path.join(HERE, 'data', 'items.json'));

export function loadItems() {
  db = { ...bundledItems, ...readCatalogue(OVERRIDE) };
  return Object.keys(db).length;
}
loadItems();

export const itemCount = () => Object.keys(db).length;
export const itemName = (id, bp = false) => `${bp ? 'Blueprint: ' : ''}${db[id]?.n || `Item ${id}`}`;
export const itemShort = (id) => db[id]?.s || null;

// Items anhand Name/Shortname suchen -> Set von IDs
export function findItemIds(q) {
  const s = String(q || '').toLowerCase().trim(); if (!s) return new Set();
  const exact = new Set(), part = new Set();
  for (const [id, v] of Object.entries(db)) {
    if (v.n.toLowerCase() === s || v.s.toLowerCase() === s) exact.add(Number(id));
    else if (v.n.toLowerCase().includes(s) || v.s.toLowerCase().includes(s)) part.add(Number(id));
  }
  return exact.size ? exact : part; // exakter Treffer hat Vorrang („wood“ findet nicht „Wooden Door“)
}

// Aktualisiert die Item-Liste aus der Community-Quelle (neue Spiel-Updates bringen neue Items)
export async function refreshItems() {
  const r = await fetch(SOURCE, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`Download fehlgeschlagen (${r.status})`);
  const out = {};
  for (const line of (await r.text()).split('\n')) {
    if (!line.startsWith('|![]')) continue;
    const c = line.split('|'); const id = c[7]?.trim();
    if (/^-?\d+$/.test(id || '')) out[id] = { n: c[2].trim(), s: c[3].trim() };
  }
  if (Object.keys(out).length < 300) throw new Error('Unerwartetes Format – Liste nicht übernommen');
  fs.writeFileSync(OVERRIDE, JSON.stringify(out));
  return loadItems();
}

// Icons: nur von rustlabs.com, nur gültige Shortnames, lokal gecacht
const iconRequests=new Map(),missingIcons=new Map();
export async function iconFor(short){
 if(!/^[a-z0-9._ -]{1,128}$/.test(short))return null;
 const bundled=path.join(ART_DIR,ART_FILES.get(short)||short+'.png'),cached=path.join(ICON_DIR,short+'.png');
 for(const file of [bundled,cached])try{return fs.readFileSync(file);}catch{}
 if((missingIcons.get(short)||0)>Date.now())return null;
 if(iconRequests.has(short))return iconRequests.get(short);
 const request=(async()=>{try{
  const urls=['https://wiki.rustclash.com/img/items180/'+encodeURIComponent(short)+'.png','https://cdn.rusthelp.com/images/256/'+encodeURIComponent(short.replaceAll('.','-'))+'.png'];
  for(const url of urls)try{
   const response=await fetch(url,{signal:AbortSignal.timeout(8000)});
   if(!response.ok||!response.headers.get('content-type')?.startsWith('image/png'))continue;
   const buffer=Buffer.from(await response.arrayBuffer());
   if(buffer.length>1000000||!buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))continue;
   fs.mkdirSync(ICON_DIR,{recursive:true});fs.writeFileSync(cached,buffer);return buffer;
  }catch{}
  missingIcons.set(short,Date.now()+300000);return null;
 }finally{iconRequests.delete(short);}})();
 iconRequests.set(short,request);return request;
}
