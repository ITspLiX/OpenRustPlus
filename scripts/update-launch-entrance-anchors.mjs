import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { LAUNCH_SITE_ANCHORS } from '../public/launch-site-anchor-data.js';
const file = process.argv[2] || '../Versions/launch-root-objects.json';
const bytes = await fs.readFile(file), objects = JSON.parse(bytes);
const selections = [
  ['WEST\nENTRANCE', 10432, 'cobalt_office_sign (2)', 'West perimeter road crossing and entrance sign'],
  ['EAST\nENTRANCE', 12532, 'cobalt_office_sign (1)', 'East perimeter road crossing and entrance sign'],
  ['GREEN ROOM', 31041, 'portacabin_building_600_900_a_blue (1)', 'Ground-floor cabin of the stacked block beside the triple-silo end'],
];
const additions = selections.map(([text, id, name, reason]) => {
  const source = objects.find(o => o.id === id);
  if (!source || source.name !== name || !source.path?.at(-1)?.endsWith('/launch_site_1.prefab') || !source.position.every(Number.isFinite)) throw Error(`Source mismatch: ${text}`);
  return { text, localX: source.position[0], localZ: source.position[2], sourceObject: source.name, sourceObjectId: source.id, sourceRole: reason };
});
const anchors = [...LAUNCH_SITE_ANCHORS.filter(a => !additions.some(p => p.text === a.text)), ...additions];
await fs.writeFile('public/launch-site-anchor-data.js', '// Composed original scene Transform coordinates; nickname mappings follow the owner reference.\nexport const LAUNCH_SITE_ANCHORS = '+JSON.stringify(anchors,null,2)+';\n');
await fs.writeFile('public/launch-entrance-provenance.json', JSON.stringify({ source: 'BuildPlayer-AssetScene-monument.1 / launch_site_1.prefab', extractedObjectFile: 'launch-root-objects.json', sourceSha256: createHash('sha256').update(bytes).digest('hex'), anchors: additions },null,2)+'\n');
console.log(`${additions.length} anchors registered; ${anchors.length} original Launch Site labels total.`);
