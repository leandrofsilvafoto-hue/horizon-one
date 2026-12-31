import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLD, DAY, GAIN, RECIPES, TUNE } from '../src/data.ts';
import { airHere, makeGame, stateToSave, suitAir, total, type Game } from '../src/game.ts';
import { ALL, atBase, moveThings, putIn, spotOf, takeOut } from '../src/hands.ts';
import { startJob } from '../src/jobs.ts';
import { begin, catchUp, clearSite, pressAction, pressSecond, refill, startPlacing, tick } from '../src/simulation.ts';
import { SAVE_VERSION, isSite, newBuilding, newState, readSave, stock, trayOf, type State } from '../src/state.ts';
import { spotsFor } from '../src/underground.ts';

const landed = (more: Partial<State> = {}) => { const g = makeGame({ ...newState('helix'), savedAt: 1, ...more }); begin(g); return g; };
const run = (g: Game, seconds: number) => { for (let i = 0; i < seconds * 60; i++) tick(g); };
const at = (g: Game, id: number, station?: string) => spotOf(g, { at: 'building', id, station })!;

test('nothing moves by itself at the ship, and you choose what goes in', () => {
  const g = landed();
  Object.assign(g.s.pack, { iron: 9, ice: 4 });
  for (let i = 0; i < 200 && g.use?.kind !== 'ship'; i++) { const l = Math.hypot(g.s.x, g.s.z); g.input = { x: -g.s.x / l, z: -g.s.z / l, mine: false }; tick(g); }
  g.input = { x: 0, z: 0, mine: false };
  run(g, 3);
  assert.equal(total(g.s.pack), 13);
  g.events.length = 0;
  pressAction(g);
  assert.ok(g.events.some(e => e.type === 'openShip'));
  const ship = spotOf(g, { at: 'ship' })!, pack = spotOf(g, { at: 'ship' }) && { ...ship, things: () => g.s.pack, add: (k: 'iron', n: number) => { g.s.pack[k] += n; } };
  assert.equal(moveThings(g, pack as typeof ship, ship, { iron: 5 }), 5);
  assert.deepEqual([g.s.pack.iron, g.s.stores.iron, g.s.pack.ice], [4, 5, 4]);
});

test('a building starts as a site, takes only what it needs, and begins once all is there', () => {
  const g = landed({ x: 0, z: 40, heading: 0, roads: [{ id: 1, a: { x: -20, z: 48 }, b: { x: 20, z: 48 }, c: { x: 0, z: 48 } }], nextId: 2 });
  g.deposits.forEach(d => { d.amount = 0; });
  startPlacing(g, 'solar');
  tick(g);
  assert.equal(g.placing?.problem, '');
  pressAction(g);
  const b = g.s.buildings[0];
  assert.ok(isSite(b));
  Object.assign(g.s.pack, { iron: 12, ice: 8 });
  assert.equal(putIn(g, at(g, b.id)), 12, 'no ice');
  run(g, 2);
  assert.equal(b.built, 0);
  assert.equal(clearSite(g, b.id), 'Take the materials out first');
  assert.ok(isSite(readSave(JSON.parse(JSON.stringify(stateToSave(g)))).buildings[0]));
  Object.assign(g.s.pack, { iron: 20, silica: 20 });
  putIn(g, at(g, b.id));
  assert.deepEqual([g.s.pack.iron, g.s.pack.silica], [12 + 20 - BLD.solar.cost.iron!, 20 - BLD.solar.cost.silica!]);
  run(g, 1);
  assert.ok(!isSite(b) && b.built > 0);
});

test('a machine takes only what it can use, and there is a limit', () => {
  const g = landed({ buildings: [newBuilding(1, 'foundry', 40, 0, 0, 1)], nextId: 2 });
  Object.assign(g.s.pack, { iron: 300, meals: 5 });
  assert.equal(putIn(g, at(g, 1)), TUNE.traySize);
  assert.equal(g.s.pack.meals, 5);
  assert.equal(atBase(g).iron, TUNE.traySize);
  g.s.pack = stock();
  assert.equal(takeOut(g, at(g, 1)), TUNE.packSize[0], 'a backpack only holds so much');
});

test('a chest keeps things aside and is forgotten when empty', () => {
  const g = landed({ buildings: [newBuilding(1, 'workshop', 40, 0, 0, 1)], nextId: 2 }), b = g.s.buildings[0];
  g.s.pack.iron = 12;
  putIn(g, at(g, 1, 'locker'), { iron: 7 });
  assert.equal(b.chests!.locker.iron, 7);
  assert.equal(takeOut(g, at(g, 1, 'locker'), ALL), 7);
  assert.equal(b.chests!.locker, undefined);
  assert.equal(g.s.pack.iron, 12);
});

test('getting into the rover leaves the backpack alone, and nearby its cargo is at hand', () => {
  const g = landed({ upgrades: { rover: true }, rover: { x: 100, z: 60, heading: 0, charge: 1, cargo: stock({ glass: 3 }) }, x: 103, z: 60 });
  g.deposits.forEach(d => { d.amount = 0; });
  g.s.pack.iron = 5;
  tick(g);
  assert.equal(g.use?.kind, 'rover');
  pressSecond(g);
  assert.ok(g.s.inRover);
  assert.deepEqual([g.s.pack.iron, g.s.rover!.cargo.iron], [5, 0]);
  const before = g.s.oxygen;
  run(g, 5);
  assert.equal(g.s.oxygen, before, 'the cabin uses no suit air and gives none');
});

test('air is only refilled by hand, beside the ship or an oxygen plant with power', () => {
  const g = landed({ x: 14, z: 0, oxygen: 0.5 });
  run(g, 5);
  assert.ok(Math.abs(g.s.oxygen - (0.5 - 5 / suitAir(g))) < 1e-3, 'close to the ship is not enough');
  assert.notEqual(refill(g), '');
  const c = g.ship.circles[0], out = 1 + (c.r + 1) / Math.hypot(c.x, c.z); // just in front of the nose
  Object.assign(g.s, { x: c.x * out, z: c.z * out });
  tick(g);
  run(g, 3);
  assert.ok(g.s.oxygen < 0.5, 'standing there does nothing');
  pressSecond(g);
  assert.ok(g.refilling);
  run(g, TUNE.shipAir);
  assert.ok(g.s.oxygen > 0.98, String(g.s.oxygen));
  assert.ok(!g.refilling);

  const plant = newBuilding(1, 'oxygen', 100, 0, 0, 1), far = landed({ buildings: [plant], nextId: 2, cables: [{ a: 0, b: 1 }], x: 100 + BLD.oxygen.radius + 1, z: 0, oxygen: 0.3 });
  assert.equal(airHere(far), GAIN.air[0]);
  pressSecond(far);
  run(far, 2);
  assert.ok(far.s.oxygen > 0.38);
  far.s.x += 20;
  run(far, 0.1);
  assert.ok(!far.refilling, 'walking off ends it');
});

test('the base works on while the game is closed, without using air or food', () => {
  const s = (): Partial<State> => ({ buildings: [newBuilding(1, 'foundry', 40, 0, 0, 1), newBuilding(2, 'reactor', 60, 0, 0, 1), newBuilding(3, 'hydro', 80, 0, 0, 0)], nextId: 4, cables: [{ a: 0, b: 1 }, { a: 1, b: 2 }], crew: 4, step: 'home', oxygen: 0.4 });
  const g = landed(s()), tray = trayOf(g.s.buildings[0]);
  tray.iron = 60;
  g.s.stores.meals = 10;
  startJob(g, 1, 'ironBar', true);
  const news = catchUp(g, 5 * 3600), played = g.s.played;
  assert.match(news, /5 h 0 min.*hydroponics was finished.*40 iron bars/);
  assert.equal(tray.ironBar, 40);
  assert.equal(g.s.buildings[2].built, 1);
  assert.deepEqual([g.s.oxygen, g.s.stores.meals, g.s.played], [0.4, 10, played]);
  // A stretch of batches takes as long closed as it does open.
  const h = landed(s()), t = trayOf(h.s.buildings[0]);
  t.iron = 600;
  startJob(h, 1, 'ironBar', true);
  catchUp(h, RECIPES.ironBar.time * 10 + 1);
  assert.equal(t.ironBar, 40);
  assert.equal(catchUp(landed(), 9000), '', 'nothing to tell about an empty planet');
});

test('a week away does not take long to catch up on', () => {
  const kinds = ['foundry', 'solar', 'battery', 'workshop', 'oxygen', 'habitat', 'solar', 'battery', 'command', 'depot', 'foundry', 'solar', 'hydro', 'solar', 'battery', 'comms', 'solar', 'solar', 'habitat', 'reactor'] as const;
  const g = landed({ buildings: kinds.map((k, i) => newBuilding(i + 1, k, 30 + i * 18, 0, 0, 1)), nextId: 30, cables: kinds.map((_, i) => ({ a: i, b: i + 1 })) });
  trayOf(g.s.buildings[0]).iron = 200;
  startJob(g, 1, 'ironBar', true);
  const from = performance.now();
  catchUp(g, 30 * 24 * 3600);
  const took = performance.now() - from;
  console.log(`  a week of 20 buildings: ${Math.round(took)} ms`);
  assert.ok(took < 4000);
  assert.ok(g.s.time <= TUNE.awayMost + DAY);
});

test('a save from before finds everything in the ship, the meals in the galley and its springs in use', () => {
  const spring = spotsFor('well')[0], old: any = { ...newState('helix'), version: 6, savedAt: 1, nextId: 3, deposits: { 0: 5 }, stores: stock({ iron: 40, meals: 9 }), buildings: [newBuilding(1, 'habitat', 40, 0, 0, 1), { ...newBuilding(2, 'collector', spring.x, spring.z, 0, 1), seam: spring.id, ore: 7 }] };
  const s = readSave(old);
  assert.equal(s.version, SAVE_VERSION);
  assert.deepEqual([s.stores.iron, s.stores.meals, s.buildings[0].tray!.meals], [40, 0, 9]);
  assert.deepEqual([s.buildings[1].kind, s.buildings[1].ore], ['well', 7]);
  assert.equal(makeGame(s).deposits[0].amount, 20);
});
