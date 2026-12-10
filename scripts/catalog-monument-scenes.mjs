import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);
const root = path.resolve(process.argv[2] || '../Versions/monument-scenes');
const base = 'http://127.0.0.1:57493';
const report = [];
for (const scene of [1, 2, 4, 11, 15, 16, 17, 18, 21, 22]) {
  const directory = path.join(root, `scene-${scene}`);
  const loaded = await fetch(base + '/LoadFolder', { method: 'POST', body: new URLSearchParams({ path: directory }) });
  if (!loaded.ok) throw new Error(`Scene ${scene}: HTTP ${loaded.status}`);
  const bundle = await (await fetch(base + '/Bundles/View?Path=' + encodeURIComponent('{"P":[]}'))).text();
  const links = [...bundle.matchAll(/href="(\/Collections\/View[^\"]+)"[^>]*>(.*?)<\/a>/gs)];
  const link = links.find(([, , name]) => name.replace(/<[^>]+>/g, '').toLowerCase() === `buildplayer-assetscene-monument.${scene}`);
  if (!link) throw new Error(`Scene collection ${scene} not found`);
  const url = new URL(link[1].replaceAll('&amp;', '&'), base);
  const collectionId = JSON.parse(url.searchParams.get('Path')).I;
  const html = await (await fetch(url)).text();
  const htmlFile = path.join(directory, 'collection.html'); await fs.writeFile(htmlFile, html);
  const candidates = [...html.matchAll(/<tr data-class=.GameObject.><td>(\d+)<\/td>.*?<a[^>]*>(.*?)<\/a>/g)]
    .map(([, id, name]) => ({ id: Number(id), name }))
    .filter(({ name }) => /tower|reactor|recycler|refinery|crane|helipad|heli_pad|radar|satellite|dish|spheretank|shredder|mlrs|launcher|excavator|digger|silo|sewage_tank|puzzle|pumpjack|pump_jack|entrance|control_room|generator|snowmobile|propane|wind_turbine/i.test(name))
    .filter(({ name }) => !/lod\d|collision|spawner|search|volume|roof|wall|rail|window|light|support|pipe|ladder|stairs|fence|cable|pillar|bits|walkway|occlu|trigger|fx|SFX|prevent|particle|audio/i.test(name));
  await fs.writeFile(path.join(directory, 'candidates.json'), JSON.stringify(candidates, null, 2));
  if (candidates.length) {
    const output = path.join(directory, 'anchors.json');
    await exec(process.execPath, [path.resolve('scripts/extract-monument-anchors.mjs'), htmlFile, String(collectionId), candidates.map(({ id }) => id).join(','), output], { maxBuffer: 32 * 1024 * 1024, windowsHide: true });
    report.push({ scene, candidates: candidates.length, output });
  }
  console.log(`Scene ${scene}: ${candidates.length} original landmark candidates extracted.`);
}
await fs.writeFile(path.join(root, 'report.json'), JSON.stringify(report, null, 2));
