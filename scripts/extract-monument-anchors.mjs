import fs from 'node:fs/promises';
const [htmlFile, collection = '1', selected = '', output] = process.argv.slice(2);
if (!htmlFile) throw new Error('Usage: node scripts/extract-monument-anchors.mjs COLLECTION_HTML COLLECTION_ID [COMMA_SEPARATED_OBJECT_IDS OUTPUT_JSON]');
const html = await fs.readFile(htmlFile, 'utf8');
const objects = [...html.matchAll(/<tr data-class=.GameObject.><td>(\d+)<\/td>.*?<a[^>]*>(.*?)<\/a>/g)].map(([, id, name]) => ({ id: Number(id), name }));
if (!selected) {
  const names = {};
  for (const { id, name } of objects) if (/building|station|shed|refinery|control|generator|main|unload|pipe|recycler|tower|room/i.test(name) && !/lod\d|collision|railing|stairs|window|roof|wall|light|support|rail|cable|lamp|gutter|frame|vent/i.test(name)) (names[name] ||= []).push(id);
  console.log(JSON.stringify(names, null, 2));
} else {
  const cache = new Map();
  const get = (id) => {
    if (!cache.has(id)) cache.set(id, fetch('http://127.0.0.1:57493/Assets/Json?Path=' + encodeURIComponent(JSON.stringify({ C: { B: { P: [] }, I: Number(collection) }, D: id }))).then((r) => { if (!r.ok) throw new Error(`Asset ${id}: HTTP ${r.status}`); return r.json(); }));
    return cache.get(id);
  };
  const vector = (v) => ({ x: v.m_X, y: v.m_Y, z: v.m_Z });
  const rotate = (v, q) => {
    const x = q.m_X, y = q.m_Y, z = q.m_Z, w = q.m_W;
    const tx = 2 * (y * v.z - z * v.y), ty = 2 * (z * v.x - x * v.z), tz = 2 * (x * v.y - y * v.x);
    return { x: v.x + w * tx + y * tz - z * ty, y: v.y + w * ty + z * tx - x * tz, z: v.z + w * tz + x * ty - y * tx };
  };
  const anchors = [];
  for (const id of selected.split(',').map(Number)) {
    const go = await get(id); let transformId = go.m_Components[0].m_Component.m_PathID;
    let position = { x: 0, y: 0, z: 0 }, root = ''; const visited = new Set();
    while (transformId) {
      if (visited.has(transformId) || visited.size > 128) throw new Error('Invalid transform hierarchy'); visited.add(transformId);
      const transform = await get(transformId), translation = vector(transform.m_LocalPosition), scale = vector(transform.m_LocalScale);
      const scaled = { x: position.x * scale.x, y: position.y * scale.y, z: position.z * scale.z };
      const turned = rotate(scaled, transform.m_LocalRotation);
      position = { x: turned.x + translation.x, y: turned.y + translation.y, z: turned.z + translation.z };
      const owner = await get(transform.m_GameObject.m_PathID); root = owner.m_Name;
      transformId = transform.m_Father?.m_PathID || 0;
    }
    anchors.push({ name: go.m_Name, objectId: id, root, position });
  }
  if (output) await fs.writeFile(output, JSON.stringify({ extractedAt: new Date().toISOString(), collection: Number(collection), anchors }, null, 2));
  console.log(JSON.stringify(anchors, null, 2));
}
