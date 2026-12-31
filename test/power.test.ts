import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLD, BUILDINGS, DAY, HOUR, POWER_ORDER, RECIPES, TUNE, type BuildingKind } from '../src/data.ts';
import { VEHICLES } from '../src/vehicles.ts';
import { makeGame, sunShare } from '../src/game.ts';
import { startJob } from '../src/jobs.ts';
import { cableLights, canWork, flip, forecast, gridOf, hasSwitch, isPowered, powerList, runPower, whyOff } from '../src/power.ts';
import { begin, tick, tickBase } from '../src/simulation.ts';
import { newBuilding, newState, readSave, stock, type State } from '../src/state.ts';

const NOON = DAY / 4, DUSK = DAY / 2, MIDNIGHT = DAY * 0.75;
/** Buildings in a row, each cabled to the ship unless cables says otherwise. */
function base(kinds: BuildingKind[], more: Partial<State> = {}) {
  const buildings = kinds.map((k, i) => newBuilding(i + 1, k, 40 * (i + 1), 0, 0, 1));
  const g = makeGame({ ...newState('helix'), savedAt: 1, step: 'home', time: NOON, power: 0, reserve: 0, buildings, nextId: kinds.length + 1, cables: buildings.map(b => ({ a: 0, b: b.id })), ...more });
  begin(g);
  return g;
}
const run = (g: ReturnType<typeof base>, seconds: number) => { for (let i = 0; i < seconds * 60; i++) tickBase(g); };
const near = (a: number, b: number, by = 0.1) => assert.ok(Math.abs(a - b) < by, `${a} is not about ${b}`);

test('one kilowatt for one hour on Veyra is one kilowatt hour', () => {
  const g = base(['solar', 'battery']);
  run(g, HOUR);
  near(gridOf(g, 0).stored, BLD.solar.power + TUNE.shipMakes);
  assert.equal(gridOf(g, 0).size, TUNE.basePower + TUNE.batteryPower);
});

test('long steps come to the same as short ones', () => {
  const start = { time: DUSK, power: 40 }, a = base(['battery', 'habitat', 'workshop'], start), b = base(['battery', 'habitat', 'workshop'], start);
  a.s.buildings[0].charge = b.s.buildings[0].charge = 60;
  run(a, 5 * HOUR);
  for (let i = 0; i < 20; i++) runPower(b, 15, 0, () => false);
  near(gridOf(a, 0).stored, gridOf(b, 0).stored);
});

test('one battery bank carries 5 kW through a night, and the ship alone keeps the air on', () => {
  const g = base(['battery', 'oxygen', 'habitat', 'foundry'], { time: DUSK, power: 0 });
  g.s.buildings[0].charge = 60;
  run(g, 11.9 * HOUR);
  assert.ok(g.s.buildings.every(b => isPowered(g, b)));
  const bare = base(['oxygen', 'habitat', 'foundry', 'hydro'], { time: DUSK });
  run(bare, 5);
  assert.deepEqual(bare.s.buildings.map(b => isPowered(bare, b)), [true, false, true, false]);
  assert.equal(gridOf(bare, 0).level, 2);
  assert.equal(whyOff(bare, bare.s.buildings[1]), 'Not enough power left for it');
});

test('machines stop at the reserve, and air and lights go on', () => {
  const g = base(['battery', 'oxygen', 'foundry'], { time: DUSK, power: 40, reserve: 0.5 });
  g.s.buildings[0].charge = 60;
  g.s.buildings[2].tray = stock({ iron: 300 });
  for (let i = 0; i < 5; i++) startJob(g, 3, 'ironBar', true);
  run(g, 11 * HOUR);
  const [, air, foundry] = g.s.buildings;
  assert.ok(isPowered(g, air) && isPowered(g, foundry) && !canWork(g, foundry));
  assert.match(whyOff(g, foundry), /reserve/);
  near(gridOf(g, 0).stored, 50, 3);
});

test('a building switched off uses nothing and does nothing', () => {
  const g = base(['foundry', 'solar']), f = g.s.buildings[0];
  f.tray = stock({ iron: 6 });
  startJob(g, 1, 'ironBar');
  run(g, 1);
  near(gridOf(g, 0).used, 9);
  flip(g, f);
  run(g, 60);
  assert.equal(gridOf(g, 0).used, 0);
  assert.equal(f.tray!.ironBar, 0);
  assert.equal(whyOff(g, f), 'Switched off');
  assert.ok(readSave(JSON.parse(JSON.stringify(g.s))).buildings[0].off);
  flip(g, f);
  run(g, RECIPES.ironBar.time);
  assert.equal(f.tray!.ironBar, 4);
});

test('charging a rover takes its power from the base', () => {
  const g = base(['battery'], { power: 40, time: MIDNIGHT, upgrades: { rover: true }, rover: { x: 12, z: 8, heading: 0, charge: 0.2, cargo: stock() } });
  Object.assign(g.s, { power: 40 }).buildings[0].charge = 60;
  tick(g);
  near(gridOf(g, 0).used, TUNE.charger);
  assert.ok(powerList(g, 0, 0).some(u => u.name === 'Vehicles charging'));
  run(g, HOUR * 1.2);
  assert.equal(g.s.rover!.charge, 1);
  near(gridOf(g, 0).stored, 100 - 0.8 * VEHICLES.heavy.cell[0] + TUNE.shipMakes * 1.2, 0.5);
});

test('lights: red where a solar array sleeps, green from the battery on, green again in the morning', () => {
  // ship 0, solar 1, battery 2, habitat 3. A second array 4 hangs behind the first. Array 5 sits between the ship and the oxygen plant 6, so power still runs through it.
  const g = base(['solar', 'battery', 'habitat', 'solar', 'solar', 'oxygen'], { power: 40, time: MIDNIGHT, cables: [{ a: 0, b: 1 }, { a: 0, b: 2 }, { a: 2, b: 3 }, { a: 1, b: 4 }, { a: 0, b: 5 }, { a: 5, b: 6 }] });
  g.s.buildings[1].charge = 60;
  const lights = () => cableLights(g, sunShare(g.s)).map(l => l && `${+l.a}${+l.b}`);
  assert.deepEqual(lights(), ['00', '11', '11', '00', '10', '01']);
  g.s.time = NOON;
  run(g, 0.1);
  assert.deepEqual(lights(), ['11', '11', '11', '11', '11', '11']);
  flip(g, g.s.buildings[2]);
  run(g, 0.1);
  assert.deepEqual(lights()[2], '10');
  g.s.buildings[0].built = 0.5;
  assert.equal(lights()[0], null);
});

test('the forecast says when it gets dark', () => {
  const g = base(['battery', 'habitat', 'habitat', 'hydro'], { time: DUSK, power: 0 });
  g.s.buildings[0].charge = 20;
  run(g, 0.1);
  const f = forecast(g, gridOf(g, 0));
  assert.equal(f.points.length, 97);
  near(f.dark!, 5, 0.3); // 20 kWh, 7 kW used and 3 made
  run(g, (f.dark! + 0.3) * HOUR);
  assert.equal(gridOf(g, 0).level, 2);
});

test('everything that uses power has its place in the order', () => {
  assert.deepEqual([...POWER_ORDER].sort(), BUILDINGS.filter(hasSwitch).sort());
});

test('an old save keeps its hour, its sol and how full its batteries are', () => {
  const old = { ...newState('helix'), version: 6, time: 420 * 3.25, power: 30, buildings: [{ ...newBuilding(1, 'battery', 30, 0, 0, 1), charge: 50 }, { ...newBuilding(2, 'battery', 50, 0, 0, 1), charge: 200, level: 2 }], nextId: 3 } as any;
  delete old.reserve;
  const s = readSave(old);
  assert.equal(s.time, DAY * 3.25);
  assert.deepEqual([s.power, s.buildings[0].charge, s.buildings[1].charge], [20, 30, 120]);
  assert.equal(s.reserve, 0.25);
  assert.throws(() => readSave({ ...newState('helix'), reserve: 'all' }));
  assert.throws(() => readSave({ ...newState('helix'), nextId: 2, buildings: [{ ...newBuilding(1, 'oxygen', 30, 0, 0, 1), off: 'yes' }] }));
});
