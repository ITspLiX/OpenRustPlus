export const FARMING_GROUPS = Object.freeze({
  'Nodes and wood': ['ores', 'wood', 'logs'],
  'Plants and food': ['hemp', 'mushroom', 'berries', 'corn', 'potato', 'pumpkin', 'wheat', 'flowers'],
  Animals: ['bear', 'boar', 'chicken', 'stag', 'wolf', 'tiger', 'snake', 'crocodile', 'horse'],
  Scrap: ['junkpiles'],
});
export const FARMING_IDS = new Set(Object.values(FARMING_GROUPS).flat());
export function farmingSelection(value) {
  return Array.isArray(value) ? [...new Set(value.filter((id) => FARMING_IDS.has(id)))] : ['ores'];
}
