import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crags } from '../src/crags.ts';
import { distance, type Point } from '../src/maths.ts';
import { canMine, makeGame, nearestDeposit, stateToSave, type Game } from '../src/game.ts';
import { atMouth, isBelow, keepInTunnels, mineAt, mines, nearMouth, rockAt, veinSpots } from '../src/mines.ts';
import { depositSpots, groundAt } from '../src/planet.ts';
import { pressAction, startPlacing, tick } from '../src/simulation.ts';
import { newState, readSave, type State } from '../src/state.ts';
import { goalOf } from '../src/missions.ts';

const start = (more: Partial<State> = {}): Game => makeGame({ ...newState('kestrel'), savedAt: 1, step: 'home', ...more });
/** Walk towards places, one after the other. Returns false if one is not reached in time. */
function walkTo(g: Game, places: Point[], near = 0.8): boolean {
  for (const p of places) {
    let left = 60 * 30;
    while (distance(g.s, p) > near && left-- > 0) { const far = distance(g.s, p); g.input = { x: (p.x - g.s.x) / far, z: (p.z - g.s.z) / far, mine: false }; g.s.oxygen = 1; const below = isBelow(g.s); tick(g); if (isBelow(g.s) !== below) return true; }
    if (left <= 0) return false;
  }
  return true;
}

for (const m of mines) test(`${m.name}: every vein can be reached from the way in`, () => {
  const veins = veinSpots.filter(v => v.mine === m.id), S = 0.5, seen = new Map<string, Point>(), line: [number, number][] = [[0, -4]];
  const free = (x: number, z: number) => rockAt(m, x, z) < -0.5 && veins.every(v => distance(v, { x, z }) > 1.7);
  while (line.length) {
    const [i, j] = line.pop()!, x = m.middle + i * S, z = j * S;
    if (seen.has(i + ',' + j) || z > 1 || !free(x, z)) continue;
    seen.set(i + ',' + j, { x, z });
    line.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  for (const v of veins) assert.ok([...seen.values()].some(p => distance(p, v) < 3.4), `${v.kind} ${v.id}`);
  assert.ok([...seen.values()].some(p => p.z > 0.6), 'the way out');
  // Somebody pushed against the rock anywhere stays in the open.
  for (const p of seen.values()) for (let a = 0; a < 6; a += 1.05) { const q = { x: p.x + Math.sin(a) * 0.4, z: p.z + Math.cos(a) * 0.4 }; keepInTunnels(q, 0.5); assert.ok(rockAt(m, q.x, q.z) < -0.3, `${q.x - m.middle} ${q.z}`); }
});

test('the mouths are clear of deposits and rocks, and the ground in front is level', () => {
  for (const m of mines) {
    assert.ok(depositSpots.every(d => distance(d, m) > 11));
    assert.ok(crags.every(c => distance(c, m) > c.reach + 9), m.name);
    for (const out of [-3, 0, 3, 6]) for (const side of [-2, 0, 2]) { const p = atMouth(m, side, out); assert.ok(Math.abs(groundAt(p.x, p.z) - groundAt(m.x, m.z)) < 1.2, `${m.name} ${out} ${side}`); }
  }
});

test('you walk into a mine and out again on foot, and a rover does not fit', () => {
  for (const m of mines) {
    const g = start({ ...atMouth(m, 1, 9) });
    assert.ok(walkTo(g, [atMouth(m, 0, 4), atMouth(m, 0, -6)]));
    assert.equal(mineAt(g.s), m);
    assert.ok(walkTo(g, [{ x: m.middle, z: -5 }]));
    assert.equal(goalOf(g)!.x, m.middle);
    assert.ok(walkTo(g, [{ x: m.middle, z: 4 }]));
    assert.ok(!isBelow(g.s) && distance(g.s, m) < 3, m.name);
    // It does not take you straight back in.
    g.input = { x: 0, z: 0, mine: false };
    for (let i = 0; i < 30; i++) tick(g);
    assert.ok(!isBelow(g.s));
    const at = atMouth(m, 0, 9), r = start({ ...at, inRover: true, rover: { ...at, heading: m.angle + Math.PI, charge: 1, cargo: newState('kestrel').pack } });
    r.input = { x: -Math.sin(m.angle), z: -Math.cos(m.angle), mine: false };
    for (let i = 0; i < 300; i++) tick(r);
    assert.ok(!isBelow(r.s) && !isBelow(r.s.rover!));
  }
});

test('air runs out in a mine, and a save made down there loads there', () => {
  const g = start({ x: mines[1].middle, z: -5 });
  tick(g);
  assert.ok(g.s.oxygen < 1);
  const again = makeGame(readSave(JSON.parse(JSON.stringify(stateToSave(g)))));
  tick(again);
  assert.equal(mineAt(again.s), mines[1]);
  g.s.oxygen = 0.001;
  for (let i = 0; i < 60 * 24; i++) tick(g);
  assert.deepEqual([g.s.x, g.s.z], [5, 9]);
});

test('veins do not grow back and are not where the story sends you', () => {
  const vein = veinSpots.find(v => v.kind === 'titan')!, g = start();
  const d = g.deposits.find(d => d.id === vein.id)!;
  d.amount = 0;
  for (let i = 0; i < 60 * 30; i++) tick(g);
  assert.equal(d.amount, 0);
  assert.equal(makeGame(stateToSave(g)).deposits.find(o => o.id === vein.id)!.amount, 0);
  for (const o of g.deposits) g.found.add(o.id);
  assert.equal(nearestDeposit(g, 'titan')!.mine, undefined);
  assert.equal(new Set(depositSpots.map(o => o.id)).size, depositSpots.length);
  g.target = { ...vein, amount: 5 };
  assert.ok(!canMine(g));
});

test('nothing is built on a mouth or down in a mine', () => {
  const m = mines[0], g = start({ ...atMouth(m, 0, 12), heading: m.angle + Math.PI }), below = start({ x: m.middle, z: -5 });
  g.s.stores.iron = g.s.stores.silica = below.s.stores.iron = below.s.stores.silica = 60;
  startPlacing(g, 'solar');
  assert.ok(nearMouth(m, 0));
  g.placing!.problem = '';
  tick(g);
  pressAction(g);
  assert.equal(g.s.buildings.length, 0);
  startPlacing(below, 'solar');
  assert.equal(below.placing, null);
});
