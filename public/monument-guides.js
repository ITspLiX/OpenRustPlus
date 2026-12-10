const normalize = (value) => String(value || '').toLowerCase().replace(/_display_name$/, '').replace(/[^a-z0-9]/g, '');
const guide = (slug, keycards, fuses, summary, steps = [], note = '') => ({
  keycards, fuses, summary, steps, note,
  source: `https://rusthelp.com/monument/${slug}`,
  sourceName: 'RustHelp Rust Wiki',
});
const trainYardGuide = guide('train-yard', ['Blue'], 1,
  'For the main card-room route, bring a Blue Keycard and activate the timed switches in sequence.',
  ['Kill the scientist and flip the first switch in the Generator Building.', 'Move quickly to the Tower Building, clear the scientist, and activate the switch at the top.', 'Return to the Main Building, activate the final switch, then run to the Blue-card room and swipe your card.'],
  'The train-car unloader is a separate route: the linked guide describes a Green Keycard and a Fuse for the Switch Tower controls.');
trainYardGuide.source = 'https://eip.gg/rust/guides/train-yard-monument/';
trainYardGuide.sourceName = 'EIP Gaming Train Yard Guide';
trainYardGuide.fuses = null; // EIP's card-room route does not list a fuse requirement.

// Short, cached field notes based on the linked monument wiki pages and the
// current cross-checked keycard/fuse table. Unknown monuments stay unclassified.
const GUIDES = [
  [['launchsite', 'launch_site'], guide('launch-site', ['Green', 'Red'], 2,
    'Bring one Green Keycard, one Red Keycard, and two Electric Fuses for the card puzzle.',
    ['Find and power the two puzzle fuse boxes; each fuse powers its own card-door route.', 'Activate the switches before the power timer expires, then swipe the matching card at each reader.', 'For the separate powered loot rooms, the current wiki lists a Stage 3 Power Plant grid (10 Heavy Fuses).'],
    'Heavy Fuses for the Power Plant grid are different from the two Electric Fuses used for the Launch Site card puzzle.')],
  [['airfield'], guide('airfield', ['Green', 'Blue'], 2,
    'Bring Green and Blue Keycards and two Electric Fuses for the puzzle route.',
    ['Restore power at the fuse boxes and activate the switches.', 'Swipe the Green Keycard at the first reader, then use the Blue Keycard at the next reader before its timer ends.', 'Airfield’s powered loot rooms and terminals also depend on the Power Plant Heavy Fuse grid.'],
    'The Power Plant grid uses Heavy Fuses; these are not the puzzle Electric Fuses.')],
  [['powerplant', 'power_plant'], guide('power-plant', ['Green', 'Blue'], 1,
    'Power Plant has Green and Blue card routes; the EIP guide lists one Electric Fuse for the Blue-card room.',
    ['For the Green-card room, flip both switches in the Refinery Room, then the switch in the Recycler Building, and swipe the Green Card in the Puzzle Room.', 'For the Blue-card room, go upstairs in the Puzzle Room, insert one fuse past the blue door, and swipe the Blue Card.'],
    'Power Plant also hosts the map-wide Heavy Fuse grid. Its stages power loot rooms at this and other monuments.')],
  [['water_treatment', 'watertreatment'], guide('water-treatment-plant', ['Blue'], 1,
    'Bring a Blue Keycard and one Electric Fuse for the main puzzle.',
    ['Go to the Wheel Room and insert a fuse on the second floor, then flip the switch.', 'Run to the Main Building and swipe the Blue Card.', 'The office at the back contains the Red Card; flip the exit switch on your way out.'],
    'The plant also has a separate room/puzzle path; check the linked page for its current layout.')],
  [['trainyard', 'train_yard'], trainYardGuide],
  [['sewerbranch', 'sewer_branch'], guide('sewer-branch', [], null,
    'The EIP guide covers the monument route and callouts but does not give a card or fuse count for a card-room puzzle.',
    [], 'Requirements are left unlisted here rather than inferred from the callout guide.')],
  [['satellitedish', 'satellite_dish'], guide('satellite-dish', ['Green'], 1,
    'Bring a Green Keycard and one Electric Fuse.',
    ['Find the fuse box and nearby switch.', 'Restore power, then swipe the Green Keycard at the reader before the timer expires.'])],
  [['harborlarge', 'harbor_large', 'harbor'], guide('harbor-large', ['Green'], 1,
    'The Large Harbor pavilion route uses one Electric Fuse and a Green Keycard; the room contains a Blue Keycard.',
    ['Insert a fuse in the box outside the Large Pavilion.', 'Enter the Pavilion and swipe the Green Card.', 'Loot the room, including the Blue Card and two Brown Crates.'])],
  [['harborsmall', 'harbor_small'], guide('harbor-small', ['Green'], 1,
    'Bring a Green Keycard and one Electric Fuse.',
    ['Find the puzzle room’s fuse box and switch.', 'Power the door, then swipe the Green Keycard before the timer expires.'])],
  [['ferryterminal', 'ferry_terminal'], guide('ferry-terminal', ['Green'], 0,
    'The current guide lists a Green Keycard and no Electric Fuse.',
    ['Follow the monument’s access route to the Green reader.', 'Swipe the Green Keycard; no fuse is listed for this puzzle.'])],
  [['radtown'], guide('radtown', ['Green'], 1,
    'Bring a Green Keycard and one Electric Fuse.',
    ['Find the fuse box and switch for the locked room.', 'Restore power and swipe the Green Keycard while the reader is active.'])],
  [['dome'], guide('the-dome', [], null,
    'The linked EIP guide covers Dome routes and loot callouts; it does not provide card or fuse requirements.',
    [], 'No puzzle requirements are inferred from a general monument guide.')],
  [['arcticresearch', 'arctic_research'], guide('arctic-research-base', [], null,
    'The linked EIP guide covers Arctic Research Base routes, loot, and snowmobiles; it does not provide card or fuse requirements.',
    [], 'No puzzle requirements are inferred from a general monument guide.')],
  [['oilriglarge', 'largeoilrig', 'large_oil_rig'], guide('large-oil-rig', [], null,
    'The linked EIP guide covers Large Oil Rig routes and loot callouts; it does not give a card or fuse count for a puzzle.',
    [], 'No puzzle requirements are inferred from a general monument guide.')],
  [['oilrig', 'oil_rig'], guide('oil-rig', ['Blue'], 0,
    'The current guide lists a Blue Keycard and no Electric Fuse.',
    ['Clear the rig and follow the interior route to the Blue reader.', 'Swipe the Blue Keycard; no Electric Fuse is listed for this room.'])],
  [['missilesilo', 'missile_silo'], guide('missile-silo', ['Red'], 1,
    'Bring a Red Keycard and one Electric Fuse.',
    ['Use the fuse box to power the access route.', 'Activate the controls and swipe the Red Keycard at the reader before the timer expires.'])],
  [['militarytunnels', 'military_tunnel'], guide('military-tunnel', ['Green', 'Blue', 'Red'], 1,
    'The Red Card room route uses one Electric Fuse, then Green, Blue, and Red Keycards in sequence.',
    ['Clear the scientists and place one fuse in the Fuse Room; start its timer.', 'Swipe the Green Card in the STORAGE room and flip its switch.', 'Swipe the Blue Card at LABORATORY, clear the scientists, then activate the Red Card timer and swipe the Red Card.'])],
  [['junkyard'], guide('junkyard', [], null,
    'The EIP guide covers Junkyard routes, the Shredder, and callouts; it does not list card or fuse requirements for a puzzle.')],
  [['giant_excavator', 'giant_excavator_monument'], guide('giant-excavator', [], null,
    'The EIP guide covers Giant Excavator routes and starting the digger; it does not list card or fuse requirements for a puzzle.')],
  [['abandonedmilitarybase', 'abandoned_military_base'], guide('abandoned-military-base', [], null,
    'The EIP guide covers Abandoned Military Base routes and the MLRS; it does not list card or fuse requirements for a puzzle.')],
];

const EIP_GUIDE_SOURCES = [
  [['powerplant', 'power_plant'], 'https://eip.gg/rust/guides/power-plant-monument/'],
  [['water_treatment', 'watertreatment'], 'https://eip.gg/rust/guides/water-treatment-plant-monument-guide/'],
  [['dome'], 'https://eip.gg/rust/guides/dome-monument/'],
  [['satellitedish', 'satellite_dish'], 'https://eip.gg/rust/guides/satellite-dish-monument/'],
  [['sewerbranch', 'sewer_branch'], 'https://eip.gg/rust/guides/sewer-branch-monument-guide/'],
  [['arcticresearch', 'arctic_research'], 'https://eip.gg/rust/guides/arctic-research-base-monument/'],
  [['militarytunnels', 'military_tunnel'], 'https://eip.gg/rust/guides/military-tunnels-monument/'],
  [['oilriglarge', 'largeoilrig', 'large_oil_rig'], 'https://eip.gg/rust/guides/large-oil-rig-monument/'],
  [['harborlarge', 'harbor_large', 'harbor'], 'https://eip.gg/rust/guides/large-harbor-monument/'],
  [['junkyard'], 'https://eip.gg/rust/guides/junkyard-monument/'],
  [['giant_excavator', 'giant_excavator_monument'], 'https://eip.gg/rust/guides/giant-excavator-monument/'],
  [['abandonedmilitarybase', 'abandoned_military_base'], 'https://eip.gg/rust/guides/abandoned-military-base-monument/'],
];
for (const [aliases, source] of EIP_GUIDE_SOURCES) {
  const row = GUIDES.find(([tokens]) => tokens.some((token) => aliases.includes(token)));
  if (row) Object.assign(row[1], { source, sourceName: 'EIP Gaming Guide' });
}
// The Train Yard guide is also from EIP and was configured separately above.

export function monumentGuideFor(token) {
  const key = normalize(token);
  for (const [aliases, entry] of GUIDES) if (aliases.some((alias) => key.includes(normalize(alias)))) return entry;
  return null;
}

export function monumentWikiUrl(token) {
  const guide = monumentGuideFor(token);
  return guide?.source || 'https://eip.gg/rust/?type=guides';
}
