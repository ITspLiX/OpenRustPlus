// Vanilla Rust planning estimates. The planner stores a coarse grid, not Rust's
// actual socket graph or server convars, so cupboard reach is intentionally approximate.
export const BUILD_RESOURCES = Object.freeze(['wood', 'stones', 'metal fragments', 'high quality metal']);
export const UPKEEP_BRACKETS = Object.freeze([
  { through: 15, rate: 0.10 },
  { through: 50, rate: 0.15 },
  { through: 125, rate: 0.20 },
  { through: Infinity, rate: 1 / 3 },
]);

const costs = {
  foundation: [50, 200, 300, 200, 25], 'triangle-foundation': [25, 100, 150, 100, 13],
  floor: [25, 100, 150, 100, 13], 'triangle-floor': [13, 50, 75, 50, 7],
  wall: [50, 200, 300, 200, 25], 'half-wall': [50, 200, 300, 200, 25],
  'low-wall': [25, 100, 150, 100, 13], doorway: [35, 140, 210, 140, 18], window: [35, 140, 210, 140, 18],
  stairs: [50, 200, 300, 200, 25],
  roof: [25, 100, 150, 100, 13], 'triangle-roof': [25, 100, 150, 100, 13],
};
const gradeIndex = Object.freeze({ twig: 0, wood: 1, stone: 2, metal: 3, armored: 4 });
const materialIndex = Object.freeze({ twig: 0, wood: 0, stone: 1, metal: 2, armored: 3 });
const structural = new Set(Object.keys(costs));
const foundations = new Set(['foundation', 'triangle-foundation']);
const key = (p) => `${p.x},${p.y}`;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function addResource(target, material, amount) {
  if (amount > 0) target[material] = (target[material] || 0) + amount;
}

function groupUpkeepTaxPercent(players) {
  const count = Math.max(0, Math.floor(Number(players) || 0));
  return Math.min(300, Math.max(0, count - 4) * 2 + Math.max(0, count - 10) * 2);
}

function estimatedCupboardCoverage(pieces) {
  const foundationPieces = pieces.filter((p) => foundations.has(p.type));
  const cupboards = pieces.filter((p) => p.type === 'tool-cupboard');
  if (!cupboards.length) return { cupboards: [], foundations: foundationPieces.length, coveredPieces: 0, uncoveredPieces: pieces.filter((p) => structural.has(p.type)).length, note: 'No tool cupboard in this plan.' };
  if (!foundationPieces.length) return { cupboards: cupboards.map((tc) => ({ id: tc.id, x: tc.x, y: tc.y, attached: false, coveredPieces: 0 })), foundations: 0, coveredPieces: 0, uncoveredPieces: pieces.filter((p) => structural.has(p.type)).length, note: 'Add foundations to estimate projected privilege.' };

  // Infer foundation groups from adjacent grid cells. Real Rust uses connected
  // building sockets; the planner currently has no socket/parent information.
  const components = [];
  const unseen = new Set(foundationPieces.map(key));
  const byKey = new Map(foundationPieces.map((p) => [key(p), p]));
  while (unseen.size) {
    const seed = unseen.values().next().value, queue = [byKey.get(seed)], component = [];
    unseen.delete(seed);
    while (queue.length) {
      const current = queue.shift(); component.push(current);
      for (const candidateKey of [...unseen]) {
        const candidate = byKey.get(candidateKey);
        if (Math.max(Math.abs(candidate.x - current.x), Math.abs(candidate.y - current.y)) <= 1) {
          unseen.delete(candidateKey); queue.push(candidate);
        }
      }
    }
    components.push(component);
  }

  const radiusGrid = 50 / 3; // approximate conversion: each planner cell represents 3 m
  const eligible = pieces.filter((p) => structural.has(p.type));
  const componentCoverage = components.map((component) => {
    const coveredIds = new Set();
    for (const piece of eligible) if (component.some((foundation) => distance(foundation, piece) <= radiusGrid)) coveredIds.add(piece.id);
    return coveredIds;
  });
  const coveredByAny = new Set();
  const tcRows = cupboards.map((tc) => {
    const nearest = foundationPieces.map((foundation) => ({ foundation, distance: distance(tc, foundation) }))
      .sort((a, b) => a.distance - b.distance)[0];
    const attached = nearest.distance <= 1.5;
    const component = attached ? components.find((group) => group.includes(nearest.foundation)) : null;
    const coveredIds = component ? componentCoverage[components.indexOf(component)] : new Set();
    for (const id of coveredIds) coveredByAny.add(id);
    return { id: tc.id, x: tc.x, y: tc.y, attached, foundationCount: component?.length || 0, coveredPieces: coveredIds.size };
  });
  return {
    cupboards: tcRows, foundations: foundationPieces.length, coveredPieces: coveredByAny.size,
    uncoveredPieces: eligible.length - coveredByAny.size,
    note: 'Approximate 50 m projection from inferred connected foundations; actual Rust privilege follows connected foundations and server rules.',
  };
}

export function calculateBaseEconomy(plan, { authorizedPlayers = 1 } = {}) {
  const pieces = Array.isArray(plan?.pieces) ? plan.pieces : [];
  const buildCost = Object.fromEntries(BUILD_RESOURCES.map((resource) => [resource, 0]));
  const upkeepBase = Object.fromEntries(BUILD_RESOURCES.map((resource) => [resource, 0]));
  const countsByGrade = {};
  const unknown = [];
  const priced = pieces.filter((piece) => structural.has(piece.type));
  const count = priced.length;
  let start = 0, upkeepRateTotal = 0;
  for (const bracket of UPKEEP_BRACKETS) {
    const end = Math.min(count, bracket.through);
    upkeepRateTotal += Math.max(0, end - start) * bracket.rate;
    start = end;
  }
  const averageUpkeepRate = count ? upkeepRateTotal / count : 0;
  for (const piece of priced) {
    const recipe = costs[piece.type], grade = gradeIndex[piece.grade] ?? 0;
    const material = BUILD_RESOURCES[materialIndex[piece.grade] ?? 0];
    const twigPlacementWood = recipe[0];
    const upgradeCost = grade === 0 ? 0 : recipe[grade];
    if (grade === 0) addResource(buildCost, 'wood', twigPlacementWood);
    else {
      addResource(buildCost, 'wood', twigPlacementWood);
      addResource(buildCost, material, upgradeCost);
    }
    addResource(upkeepBase, material, (grade === 0 ? twigPlacementWood : upgradeCost) * averageUpkeepRate);
    countsByGrade[piece.grade] = (countsByGrade[piece.grade] || 0) + 1;
  }

  for (const piece of pieces) if (!structural.has(piece.type) && piece.type !== 'tool-cupboard') unknown.push(piece.type);
  const taxPercent = groupUpkeepTaxPercent(authorizedPlayers);
  const upkeep = Object.fromEntries(BUILD_RESOURCES.map((resource) => [resource,
    Math.ceil((upkeepBase[resource] || 0) * (1 + taxPercent / 100) - 1e-9),
  ]));
  return {
    buildCost, upkeep, upkeepBeforeGroupTax: Object.fromEntries(BUILD_RESOURCES.map((r) => [r, Math.ceil((upkeepBase[r] || 0) - 1e-9)])),
    blockCount: count, countsByGrade, excludedPieceCount: unknown.length, excludedTypes: [...new Set(unknown)],
    authorizedPlayers: Math.max(0, Math.floor(Number(authorizedPlayers) || 0)), groupTaxPercent: taxPercent,
    averageUpkeepRate,
    coverage: estimatedCupboardCoverage(pieces),
  };
}
