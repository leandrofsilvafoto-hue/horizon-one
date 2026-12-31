import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLD, BUILDINGS, CREW, ITEMS, TUNE, type BuildingKind } from '../src/data.ts';
import { makeGame, pace, sheltered, stateToSave, total, type Game } from '../src/game.ts';
import { startJob, workOf } from '../src/jobs.ts';
import { distance } from '../src/maths.ts';
import { airFor, crewOf, doingOf, giveOrder } from '../src/people.ts';
import { bankSize, canWork, gridOf, isPowered, makes, whyOff } from '../src/power.ts';
import { begin, catchUp, tick } from '../src/simulation.ts';
import { newBuilding, newState, readSave, stock, trayOf, type Building, type RoverState, type State } from '../src/state.ts';
import { VEHICLES } from '../src/vehicles.ts';
import { WEAR, about, broken, dustOf, fitness, harmOf, mendPace, repairCost, repairProblem, repairTime, settle, startRepair, startSweep, strike } from '../src/wear.ts';

function base(kinds: BuildingKind[], more: Partial<State> = {}): Game {
  const all: BuildingKind[] = [...kinds, 'reactor'];
  const buildings = all.map((k, i) => newBuilding(i + 1, k, 24 + i * 17, 6, 0, 1));
  const g = makeGame({ ...newState('helix'), savedAt: 1, step: 'home', x: 0, z: -30, buildings, nextId: 30, cables: all.map((_, i) => ({ a: i, b: i + 1 })), ...more });
  begin(g); tick(g);
  return g;
}
const run = (g: Game, seconds: number, input = { x: 0, z: 0, mine: false }) => { for (let i = 0; i < seconds * 60; i++) { g.s.oxygen = 1; g.input = input; tick(g); } };
const wreck = (g: Game, t: Building | RoverState) => strike(g, t, 9999);
const again = (g: Game) => readSave(JSON.parse(JSON.stringify(stateToSave(g))));

test('damage slows a building down, and breaking it stops it without taking it away', () => {
  const g = base(['foundry', 'oxygen', 'habitat', 'battery', 'solar']), [foundry, air, home, bank, sun] = g.s.buildings;
  bank.charge = 60;
  trayOf(foundry).iron = 60;
  startJob(g, foundry.id, 'ironBar');
  run(g, 1);
  assert.ok(canWork(g, foundry) && pace(g, foundry) === 1);
  assert.equal(strike(g, foundry, about(foundry).strength * 0.7), false);
  assert.ok(fitness(foundry) < 0.8 && pace(g, foundry) === fitness(foundry));
  g.events.length = 0;
  assert.equal(strike(g, foundry, about(foundry).strength), true);
  assert.ok(g.events.some(e => e.type === 'radio') && g.events.some(e => e.type === 'sound' && e.name === 'alarm'));
  assert.equal(strike(g, foundry, 50), false, 'it breaks once');
  const left = foundry.jobs[0].left;
  run(g, 5);
  assert.equal(foundry.jobs[0].left, left);
  assert.match(workOf(g, foundry).problem, /Broken/);
  assert.equal(g.s.buildings.length, 6);
  assert.equal(airFor(g), CREW.air[0]);
  for (const b of [air, home, bank, sun]) wreck(g, b);
  run(g, 1);
  assert.equal(airFor(g), 0);
  assert.ok(!isPowered(g, home) && bankSize(bank) === 0 && makes(sun, 1) === 0 && whyOff(g, sun));
  assert.ok(Number.isFinite(gridOf(g, 0).stored));
});

test('a repair takes materials at hand and time, and makes it as new, for every kind of building', () => {
  for (const kind of BUILDINGS) {
    const b = { ...newBuilding(1, kind, 0, 0, 0, 1), harm: 1 }, cost = repairCost(b), n = ITEMS.reduce((sum, k) => sum + (cost[k] ?? 0), 0);
    assert.ok(n > 0 && n <= TUNE.packSize[0], `${kind} takes ${n}`);
    assert.ok(ITEMS.every(k => (cost[k] ?? 0) <= (BLD[kind].cost[k] ?? 0)), kind);
    assert.ok(repairTime(b) >= 15 && repairTime(b) <= WEAR.mendMost);
  }
  const g = base(['foundry']), b = g.s.buildings[0];
  assert.equal(repairProblem(g, b), 'Nothing to repair');
  wreck(g, b);
  const cost = repairCost(b);
  assert.equal(startRepair(g, b), 'Bring the materials first');
  Object.assign(g.s.pack, { iron: cost.iron! - 2, silica: cost.silica! });
  Object.assign(trayOf(b), { iron: 5 });
  assert.equal(startRepair(g, b), '');
  assert.deepEqual([total(g.s.pack), b.tray!.iron], [0, 3], 'the backpack first, then what lies there');
  assert.equal(startRepair(g, b), 'Being repaired');
  const time = b.mending!;
  run(g, time / 2);
  assert.ok(Math.abs(harmOf(b) - 0.5) < 0.02, String(harmOf(b)));
  assert.ok(canWork(g, b) === false || !broken(b));
  run(g, time / 2 + 1);
  assert.ok(harmOf(b) < 0.001 && b.mending === undefined);
  assert.ok(isPowered(g, b));
});

test('time and thin dust only show, storms cut the sun, and all of it is saved', () => {
  const g = base(['solar', 'habitat']), [sun] = g.s.buildings, full = makes(sun, 1);
  catchUp(g, 7 * 24 * 3600);
  assert.ok(Math.abs(harmOf(sun) - WEAR.ageTop) < 1e-6 && Math.abs(dustOf(sun) - WEAR.dustTop) < 1e-6);
  assert.equal(makes(sun, 1), full);
  assert.ok(!broken(sun));
  settle(g, 2);
  assert.ok(Math.abs(makes(sun, 1) - full * (1 - WEAR.sun)) < 1e-9);
  sun.mending = 40;
  const s = again(g);
  assert.deepEqual([s.buildings[0].harm, s.buildings[0].dust, s.buildings[0].mending], [sun.harm, 1, 40]);
  for (const wrong of [{ harm: 2 }, { dust: -1 }, { harm: 'x' }, { mending: 0 }]) { const bad = JSON.parse(JSON.stringify(s)); Object.assign(bad.buildings[0], wrong); assert.throws(() => readSave(bad)); }
});

test('sand is brushed off by hand, from close by', () => {
  const g = base(['solar']), b = g.s.buildings[0];
  settle(g, 1);
  Object.assign(g.s, { x: b.x, z: b.z + 6 });
  assert.equal(startSweep(g, b), '');
  run(g, WEAR.sweep / 2);
  assert.ok(dustOf(b) > 0.4 && dustOf(b) < 0.6);
  g.s.z += 20;
  run(g, 0.1);
  assert.equal(g.sweep, null);
  g.s.z -= 20;
  startSweep(g, b);
  run(g, WEAR.sweep);
  assert.ok(dustOf(b) < 0.01);
});

test('driving into something hard does damage, slowly or into nothing does not, and a wreck still crawls', () => {
  const r: RoverState = { x: -40, z: -200, heading: 0, charge: 1, cargo: stock() };
  const g = base(['solar'], { rover: r, inRover: true, upgrades: { rover: true }, x: r.x, z: r.z, buildings: [newBuilding(1, 'solar', -40, -150, 0, 1)], cables: [] });
  g.deposits.forEach(d => { d.amount = 0; });
  run(g, 0.6, { x: 0, z: 1, mine: false });
  assert.ok(harmOf(g.s.rover!) < 0.01, 'open ground');
  run(g, 4, { x: 0, z: 1, mine: false });
  const hit = harmOf(g.s.rover!);
  assert.ok(hit > 0.05 && hit < 0.4, String(hit));
  run(g, 3, { x: 0, z: 1, mine: false });
  assert.ok(harmOf(g.s.rover!) < hit + 0.02, 'leaning on it does nothing more');
  wreck(g, g.s.rover!);
  Object.assign(g.s.rover!, { x: -300, z: -300 });
  const from = { x: g.s.rover!.x, z: g.s.rover!.z };
  run(g, 5, { x: 1, z: 0, mine: false });
  const went = distance(from, g.s.rover!);
  assert.ok(went > 3 && went < 5 * VEHICLES.heavy.speed / 2, String(went));
  g.s.rover!.cargo = stock({ ironBar: 20, glass: 20, circuit: 20, powerCell: 20 });
  assert.equal(startRepair(g, g.s.rover!), '');
  assert.equal(mendPace(g, g.s.rover!), 1);
  run(g, g.s.rover!.mending! + 1);
  assert.ok(harmOf(g.s.rover!) < 0.01);
});

test('somebody told to repair goes round the base with materials from the ship', () => {
  const g = base(['habitat', 'oxygen', 'foundry', 'solar'], { crew: 4, called: true }), [home, , foundry, sun] = g.s.buildings, p = crewOf(g)[0];
  home.tray = stock({ meals: 60, water: 60 });
  giveOrder(g, p, { job: 'mend' });
  run(g, 5);
  assert.match(doingOf(g, p)!.task.text, /in order/);
  strike(g, foundry, about(foundry).strength * 0.6);
  sun.dust = 1;
  const cost = repairCost(foundry);
  g.s.stores.iron = cost.iron!; g.s.stores.silica = cost.silica!;
  run(g, 150);
  assert.ok(foundry.mending !== undefined || harmOf(foundry) < 0.1, doingOf(g, p)!.task.text);
  assert.equal(g.s.stores.iron + g.s.stores.silica, 0);
  g.s.time = 0.1 * 1440;
  run(g, 420);
  assert.ok(harmOf(foundry) < 0.1, `${harmOf(foundry)} ${doingOf(g, p)!.task.text}`);
  assert.ok(dustOf(sun) <= WEAR.dustTop + 0.03, `${dustOf(sun)} ${doingOf(g, p)!.task.text}`);
  assert.deepEqual(again(g).people![0].order, { job: 'mend' });
  wreck(g, foundry);
  run(g, 60);
  assert.match(doingOf(g, p)!.task.text, /lacks materials/);
  // Also while the game is closed.
  g.s.stores.iron = g.s.stores.silica = 100;
  catchUp(g, 3600);
  assert.ok(harmOf(foundry) < 0.1);
  assert.ok(!sheltered(g));
});
