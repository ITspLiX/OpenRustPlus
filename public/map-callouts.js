import {LAUNCH_SITE_ANCHORS} from './launch-site-anchor-data.js';
export function isLaunchSiteToken(token) {
  const normalized = String(token || '').toLowerCase().replace(/_display_name$/, '').replace(/[^a-z0-9]/g, '');
  return normalized.startsWith('launchsite');
}

export function findLaunchSite(monuments) {
  return (Array.isArray(monuments) ? monuments : []).find((point) => isLaunchSiteToken(point?.token)) || null;
}

export function nearbyLaunchSitePlayers(members, site, radius = 500) {
  if (!site || !Number.isFinite(site.x) || !Number.isFinite(site.y) || !Number.isFinite(radius) || radius < 0) return [];
  return (Array.isArray(members) ? members : []).filter((player) => player?.isOnline === true && Number.isFinite(player.x) && Number.isFinite(player.y) && Math.hypot(player.x - site.x, player.y - site.y) <= radius);
}

// Label centers are normalized from the user's north-up Launch Site reference.
const LAUNCH_SITE_REFERENCE = { width: 640, height: 360 };
// Legacy demo-only reference size, used only without real prefab rotation.
const LAUNCH_SITE_WORLD_WIDTH = 350;
const LAUNCH_SITE_WORLD_ASPECT = 350 / 345;
const callout = (text, x, y) => ({ text, x: x / LAUNCH_SITE_REFERENCE.width, y: y / LAUNCH_SITE_REFERENCE.height });
export const LAUNCH_SITE_CALLOUTS = [
  callout('WEST\nENTRANCE', 228, 26), callout('EAST\nENTRANCE', 479, 26),
  callout('TRAILERS', 182, 76), callout('VERTIGO', 135, 119),
  callout('MAIN\nTOWER', 112, 155), callout('TOWER\nBUILDING', 180, 142),
  callout('MAIN\nBUILDING', 323, 114), callout('OLD ELITE', 420, 137),
  callout('OFF-TOWER', 577, 96), callout('WEST\nSINGLE SILO', 249, 174),
  callout('DOUBLE SILOS', 535, 149), callout('PLATFORM', 153, 211),
  callout('RECYCLE', 243, 231), callout('TRIPLE SILOS', 158, 274),
  callout('MAIN SILO', 387, 210), callout('LOT', 471, 228),
  callout('OFF-BUILDING', 546, 210), callout('COBALT', 479, 289),
  callout('EAST\nSINGLE SILO', 576, 290), callout('CENTER', 323, 280),
  callout('MAMMOTH', 246, 313), callout('GREEN ROOM', 149, 346),
  callout('MAIN\nENTRANCE', 377, 346), callout('MILITARY', 447, 331),
  callout('UNDERGROUND\nTRAIN ENTRANCE', 235, 164), callout('HELIPAD', 323, 84),
].map(point => {
  const original = LAUNCH_SITE_ANCHORS.find(anchor => anchor.text === point.text);
  return original ? { ...point, ...original } : point;
});

export function launchSiteCalloutWorldPosition(site, callout, worldWidth = LAUNCH_SITE_WORLD_WIDTH, aspect = LAUNCH_SITE_WORLD_ASPECT) {
  if (!site || !Number.isFinite(site.x) || !Number.isFinite(site.y) || !callout || !Number.isFinite(callout.x) || !Number.isFinite(callout.y) || !Number.isFinite(worldWidth) || worldWidth <= 0 || !Number.isFinite(aspect) || aspect <= 0) return null;
  // Registered prefab coordinates replace the old world-axis translation.
  // Known buildings/silos use composed source transforms directly. Other guide
  // nicknames use a reference registration and remain approximate.
  const original=LAUNCH_SITE_ANCHORS.find(point=>point.text===callout.text);
  if(Number.isFinite(site.rotation)){
    const local=original||launchSiteReferenceLocal(callout);
    const yaw=site.rotation*Math.PI/180,cos=Math.cos(yaw),sin=Math.sin(yaw);
    return {x:site.x+local.localX*cos+local.localZ*sin,y:site.y-local.localX*sin+local.localZ*cos};
  }
  const worldHeight = worldWidth / aspect, localX = (callout.x - .5) * worldWidth, localZ = (.5 - callout.y) * worldHeight;
  const hasPrefabAnchor = Number.isFinite(site.rotation);
  const yaw = hasPrefabAnchor ? site.rotation * Math.PI / 180 : 0;
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  return {
    x: site.x + localX * cos + localZ * sin,
    y: site.y - localX * sin + localZ * cos,
  };
}

export function launchSiteReferenceLocal(callout){
  // Register the reference to the two surveyed silo groups. Image axes are
  // swapped relative to the prefab axes; source yaw then rotates into the world.
  const imageX=callout.x*640,imageY=callout.y*360;
  return {localX:133.5+(274-imageY)*(204.75-133.5)/(274-149),localZ:97.783334+(imageX-158)*(-117-97.783334)/(535-158)};
}

export function shouldShowLaunchSiteCallouts(zoomRatio) {
  return Number.isFinite(zoomRatio) && zoomRatio >= 10;
}

// Guide callouts use normalized points from the monument guide maps. They are
// anchored to the map's monument marker and rotated using the matching .map
// prefab yaw when available, so they stay attached through pan/zoom and map yaw.
const point = (text, x, y) => ({ text, x, y });
const layout = (key, aliases, width, aspect, source, points) => ({ key, aliases, width, aspect, source, points });
export const MONUMENT_CALLOUT_LAYOUTS = [
  layout('trainyard', ['trainyard', 'train_yard'], 620, 1.16, 'https://eip.gg/rust/guides/train-yard-monument/', [
    point('UNDERGROUND TRAIN ENTRANCE', .58, .79), point('TRAIN CAR UNLOADING', .27, .46), point('GENERATOR ROOM', .44, .63),
    point('WATER TOWER', .75, .32), point('LOOT CRATES', .14, .42), point('REFINERY ROOM', .84, .58),
    point('CRATES', .58, .18), point('SWITCH TOWER', .52, .06), point('MAIN TOWER / CARD ROOMS', .39, .30),
    point('BIG YELLOW · CLOSE', .48, .34), point('BIG YELLOW · FAR', .62, .31), point('RED PIPES', .27, .20), point('BEHIND CARD ROOM', .17, .05),
  ]),
  layout('powerplant', ['powerplant', 'power_plant'], 600, 1.18, 'https://eip.gg/rust/guides/power-plant-monument/', [
    point('TRAIN STATION', .67, .61), point('RECYCLER BUILDING', .46, .68), point('GRAVEL PILES', .48, .91),
    point('PUMP JACK', .11, .91), point('PUZZLE ROOM', .52, .63), point('CRUMBLED REACTOR', .81, .48),
    point('FULL REACTOR', .51, .25), point('REFINERY ROOM', .20, .37), point('RECYCLER CRATE', .26, .34),
  ]),
  layout('water-treatment', ['watertreatment', 'water_treatment'], 610, 1.18, 'https://eip.gg/rust/guides/water-treatment-plant-monument-guide/', [
    point('TRAIN TUNNEL ENTRANCE', .12, .18), point('MAIN / PUZZLE / RED ROOM', .50, .50), point('CIRCLES BOX', .34, .34),
    point('WATER TOWER', .82, .19), point('WHEEL ROOM', .66, .49), point('JUMP PUZZLE', .22, .78), point('PUMP JACK', .83, .75),
  ]),
  layout('dome', ['dome'], 180, 1.05, 'https://eip.gg/rust/guides/dome-monument/', [
    point('TOP', .80, .15), point('OLD JUMP SPOT', .50, .42), point('LOW CRATE', .64, .62),
    point('TOP RING', .17, .45), point('NOTHING PIPE', .05, .78), point('ENTRANCE', .67, .84),
  ]),
  layout('satellite-dish', ['satellitedish', 'satellite_dish'], 260, 1.12, 'https://eip.gg/rust/guides/satellite-dish-monument/', [
    point('BROKEN SATELLITE', .18, .78), point('FULL SATELLITE', .61, .17), point('MIDDLE PLATFORM', .51, .50),
    point('RECYCLER SATELLITE', .77, .52), point('FUSE ROOM', .47, .35), point('CARD ROOM', .50, .76), point('DOWNED SATELLITE', .34, .89),
  ]),
  layout('sewer-branch', ['sewerbranch', 'sewer_branch'], 340, 1.35, 'https://eip.gg/rust/guides/sewer-branch-monument-guide/', [
    point('RECYCLER BUILDING', .72, .44), point('PIPE BRIDGE', .24, .15), point('JUMP PUZZLE', .29, .32),
    point('RAVINE', .47, .82), point('CRATE ROOM', .06, .50), point('LIGHT PLATFORM', .70, .12), point('BLUE CARD', .87, .88),
  ]),
  layout('arctic-research', ['arcticresearch', 'arctic_research'], 600, 1.32, 'https://eip.gg/rust/guides/arctic-research-base-monument/', [
    point('TRAIN TUNNEL', .82, .52), point('PROPANE / LOW GRADE', .31, .38), point('GOLF BALL / RECYCLER', .44, .17),
    point('WIND TURBINES', .65, .20), point('CARD ROOMS / SNOWMOBILE', .28, .18), point('SOUTH ENTRANCE', .50, .85),
  ]),
  layout('military-tunnels', ['militarytunnels', 'military_tunnel'], 420, 1.35, 'https://eip.gg/rust/guides/military-tunnels-monument/', [
    point('TRAIN STATION', .35, .67), point('SEWER ENTRANCE', .85, .13), point('AIRFIELD TOWER', .49, .39), point('RECYCLER', .16, .39),
    point('MILITARY TUNNELS ENTRANCE', .22, .70), point('HILL ABOVE ENTRANCE', .60, .70), point('CAVE ENTRANCE', .86, .63), point('BLUE CRATES / BOX CAR', .25, .25),
  ]),
  layout('large-oil-rig', ['oilriglarge', 'largeoilrig', 'large_oil_rig'], 175, 1.05, 'https://eip.gg/rust/guides/large-oil-rig-monument/', [
    point('HELIPAD', .43, .26), point('BALL', .38, .10), point('FLAME', .07, .23), point('CRANE 1', .18, .31),
    point('RED ROOM', .36, .42), point('EXHAUST PIPES', .28, .40), point('CRANE 2', .74, .27), point('RAMP', .47, .54),
  ]),
  layout('large-harbor', ['harborlarge', 'harbor_large', 'largeharbor'], 620, 1.2, 'https://eip.gg/rust/guides/large-harbor-monument/', [
    point('TRAIN ROOM', .45, .20), point('TRAIN YARD HIGHGROUND', .55, .15), point('CRATES', .43, .50), point('TRAIN STATION', .17, .30),
    point('RECYCLER BUILDING', .14, .16), point('LARGE PAVILION', .53, .32), point('FAR CRANE', .36, .80), point('CLOSE CRANE', .74, .56),
  ]),
  layout('junkyard', ['junkyard'], 440, 1.15, 'https://eip.gg/rust/guides/junkyard-monument/', [
    point('EXCAVATOR ROOM', .25, .37), point('EMPTY HILL', .73, .68), point('SHREDDER', .51, .51), point('MODULAR CAR LIFT', .76, .22),
    point('SAT DISH', .25, .15), point('RECYCLER HILL', .39, .28), point('BROKEN CRANE', .34, .46), point('CAR STACK JUMP-OUT', .50, .85),
  ]),
  layout('giant-excavator', ['giant_excavator', 'giant_excavator_monument'], 470, 1.2, 'https://eip.gg/rust/guides/giant-excavator-monument/', [
    point('TRAIN STATION', .40, .80), point('GRAVEL PILE', .15, .54), point('CLIFF ABOVE THE DIGGER', .82, .55), point('THE DIGGER', .60, .64),
    point('ULTIMATE HEIGHT', .62, .13), point('RESOURCE SELECTION ARM', .39, .47), point('MINI EXCAVATOR', .33, .42), point('MAIN EXCAVATOR', .56, .38),
  ]),
  // Calibrated to the user's marked compound footprint; the old 500 m guide extent included surrounding terrain.
  layout('abandoned-military-base', ['abandonedmilitarybase', 'abandoned_military_base'], 180, 1.2, 'https://eip.gg/rust/guides/abandoned-military-base-monument/', [
    point('MLRS LAUNCHER', .48, .67), point('HELIPAD', .30, .35), point('MESS HALL', .36, .55),
    point('OIL PIPES', .74, .60), point('ELECTRICAL PYLON', .72, .22), point('ENTRANCE', .16, .66),
  ]),
];

const normalizeMonumentToken = (token) => String(token || '').toLowerCase().replace(/_display_name$/, '').replace(/[^a-z0-9]/g, '');
export function monumentCalloutLayoutForToken(token) {
  const normalized = normalizeMonumentToken(token);
  return MONUMENT_CALLOUT_LAYOUTS.find((entry) => entry.aliases.some((alias) => normalized.includes(normalizeMonumentToken(alias)))) || null;
}

export function nearestMonumentPrefab(site, prefabs, maxDistance = 120) {
  if (!site || !Number.isFinite(site.x) || !Number.isFinite(site.y)) return null;
  let nearest = null, best = maxDistance;
  for (const prefab of Array.isArray(prefabs) ? prefabs : []) {
    if (!Number.isFinite(prefab?.x) || !Number.isFinite(prefab?.y) || !Number.isFinite(prefab?.rotation)) continue;
    const distance = Math.hypot(prefab.x - site.x, prefab.y - site.y);
    if (distance < best) { nearest = prefab; best = distance; }
  }
  return nearest;
}

export function monumentCalloutWorldPosition(site, entry, callout, rotation = site?.rotation || 0) {
  if (!site || !Number.isFinite(site.x) || !Number.isFinite(site.y) || !entry || !Number.isFinite(entry.width) || entry.width <= 0 || !Number.isFinite(entry.aspect) || entry.aspect <= 0 || !callout || !Number.isFinite(callout.x) || !Number.isFinite(callout.y)) return null;
  const width = entry.width, height = entry.width / entry.aspect;
  const localX = (callout.x - .5) * width, localZ = (.5 - callout.y) * height;
  const angle = Number.isFinite(rotation) ? rotation * Math.PI / 180 : 0;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return { x: site.x + localX * cos + localZ * sin, y: site.y - localX * sin + localZ * cos };
}

export function shouldShowMonumentCallouts(zoomRatio) {
  return Number.isFinite(zoomRatio) && zoomRatio >= 10;
}

// Train Yard guide coordinates have not been registered against the original
// scene. Do not mix those guesses with surveyed prefab anchors.
export function referenceCalloutsForLayout(entry, original) {
  if (!entry || entry.key === 'trainyard') return [];
  return original ? entry.points.filter((point) => !original.points.some((anchor) => anchor.text === point.text)) : entry.points;
}
