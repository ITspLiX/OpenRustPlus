import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBreedingPlan, calculateBreedingPlanAsync, estimateBreedingLayouts, findBreedingRoutes, normalizeGenes, parseBreedingGoal, parsePlantImport, simulateCross } from '../public/genetics-engine.js';

test('plan generations and estimates normalize duplicate saved genes before limiting inputs', async () => {
  const a = { id: 'a', name: 'A', crop: 'Hemp', genes: 'GGGYYY' };
  const b = { id: 'b', name: 'B', crop: 'Hemp', genes: 'YYYGGG' };
  const imported = [null, { genes: 'invalid' }, ...Array.from({ length: 24 }, () => ({ ...a, genes: 'g g g y y y' })), b];
  assert.equal(estimateBreedingLayouts(imported, 2), estimateBreedingLayouts([a, b], 2));
  const expected = calculateBreedingPlan([a, b], '6G', 2, 2);
  assert.deepEqual(calculateBreedingPlan(imported, '6G', 2, 2), expected);
  const actual = await calculateBreedingPlanAsync(imported, '6G', 2, 2, {}, async task => {
    assert.ok(task.plants.every(plant => /^[GYHWX]{6}$/.test(plant.genes)));
    return findBreedingRoutes(task.plants, task.goal, 12, task.maxNeighbors, task.options);
  });
  assert.deepEqual(actual, expected);
});

test('plant genes normalize to six ordered gene slots', () => {
  assert.equal(normalizeGenes('g y h w x y'), 'GYHWXY');
  assert.equal(normalizeGenes('GGGYY'), null);
  assert.equal(normalizeGenes('GGGYYY!'), null);
  assert.equal(normalizeGenes('GGGYY, W'), 'GGGYYW');
});

test('breeding goals accept six letters or counts', () => {
  assert.deepEqual(parseBreedingGoal('3G3Y'), { G: 3, Y: 3, H: 0, W: 0, X: 0 });
  assert.deepEqual(parseBreedingGoal('GGYYYY'), { G: 2, Y: 4, H: 0, W: 0, X: 0 });
  assert.equal(parseBreedingGoal('GGYYY'), null);
  assert.equal(parseBreedingGoal('999999999G'), null);
  assert.equal(parseBreedingGoal('3G2Y'), null);
});

test('all calculation entry points reject malformed count goals even without clones', async () => {
  for (const goal of ['invalid', {}, {G:6,Y:0,H:0,W:0,X:-1}, {G:5.5,Y:.5,H:0,W:0,X:0}, {G:'6',Y:0,H:0,W:0,X:0}]) {
    assert.throws(() => findBreedingRoutes([], goal), /six-gene/);
    assert.throws(() => calculateBreedingPlan([], goal), /six-gene/);
    await assert.rejects(calculateBreedingPlanAsync([], goal, 2, 2, {}, () => { throw Error('Must not start workers'); }), /six-gene/);
  }
});

test('bulk plant import reads XML attributes into saved manual gene slots', () => {
  const imported = parsePlantImport('<plants><plant name="West" crop="Hemp" genes="YHXWGY"/><plant name="East" crop="Hemp" genes="XWYYGG"/></plants>', 'Corn', ['Hemp', 'Corn']);
  assert.deepEqual(imported, { plants: [{ name: 'West', crop: 'Hemp', genes: 'YHXWGY' }, { name: 'East', crop: 'Hemp', genes: 'XWYYGG' }], skipped: 0 });
});

test('bulk plant import accepts nested XML genes and plain sequences while reporting invalid records', () => {
  const xml = parsePlantImport('<plants><plant><name>Clone A</name><type>Hemp</type><genes>G Y H W X Y</genes></plant><plant name="Bad" genes="ABCDEF"/></plants>', 'Corn', ['Hemp', 'Corn']);
  assert.deepEqual(xml, { plants: [{ name: 'Clone A', crop: 'Hemp', genes: 'GYHWXY' }], skipped: 1 });
  assert.deepEqual(parsePlantImport('YHXWGY\nXWYYGG', 'Hemp').plants.map(({ genes }) => genes), ['YHXWGY', 'XWYYGG']);
});

test('imports and calculates the supplied 22-plant RustBreeder sample without truncation', () => {
  const sample = `HYYXGY
GGGXYW
GHYYGX
XGHGYG
XYYYGH
XYGYGX
XGGYGW
XYYXYH
WYGYHW
HGGWHG
WYHYHG
GHYWHY
YYYXWW
XYGHYX
HHYGHH
XYYWYX
XGYHXG
GHYYHX
YGHXYH
WGYXYH
XGYWYW
XHYWGY`;
  const imported = parsePlantImport(sample, 'Hemp');
  assert.equal(imported.plants.length, 22);
  assert.equal(imported.skipped, 0);
  const plan = calculateBreedingPlan(imported.plants.map((plant, index) => ({ ...plant, id: `sample-${index}`, name: `#${index + 1}` })), 'GGGYYY', 1, 4);
  assert.equal(plan.length, 1);
  assert.ok(plan[0].routes.length > 0);
  assert.ok(plan[0].routes.every((route) => route.neighbors.length <= 4 && route.chance >= 0 && route.chance <= 1));
});

test('a repeated neighboring gene can replace a negative center gene', () => {
  const result = simulateCross({ crop: 'Hemp', genes: 'XXXXXX' }, [
    { crop: 'Hemp', genes: 'GGGGGG' }, { crop: 'Hemp', genes: 'GGGGGG' },
  ]);
  assert.equal(result.genes, 'GGGGGG');
  assert.deepEqual(result.counts, { G: 6, Y: 0, H: 0, W: 0, X: 0 });
});

test('plant type mismatch is rejected and route search stays within each crop', () => {
  assert.throws(() => simulateCross({ crop: 'Hemp', genes: 'XXXXXX' }, [{ crop: 'Corn', genes: 'GGGGGG' }]), /same plant type/);
  const routes = findBreedingRoutes([
    { id: 'a', name: 'Center', crop: 'Hemp', genes: 'XXXXXX' },
    { id: 'b', name: 'Growth', crop: 'Hemp', genes: 'GGGGGG' },
    { id: 'c', name: 'Growth 2', crop: 'Hemp', genes: 'GGGGGG' },
    { id: 'd', name: 'Corn', crop: 'Corn', genes: 'YYYYYY' },
  ], 'GGGGGG');
  assert.ok(routes.length > 0);
  assert.ok(routes.every((route) => route.neighbors.every((plant) => plant.crop === route.center.crop)));
});

test('multi-generation plan returns the calculated generation and does not invent later results', () => {
  const plan = calculateBreedingPlan([
    { id: 'a', name: 'Center', crop: 'Hemp', genes: 'XXXXXX' },
    { id: 'b', name: 'Growth', crop: 'Hemp', genes: 'GGGGGG' },
    { id: 'c', name: 'Growth 2', crop: 'Hemp', genes: 'GGGGGG' },
  ], 'GGGGGG', 3);
  assert.ok(plan.length >= 1 && plan.length <= 3);
  assert.deepEqual(plan.map((step) => step.generation), plan.map((_, index) => index + 1));
  assert.ok(plan.every((step) => step.routes.length > 0));
  assert.ok(plan[0].routes.some((route) => route.exact));
});
