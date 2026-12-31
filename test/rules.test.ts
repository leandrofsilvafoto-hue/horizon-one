import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLD, BUILDINGS, DAY, HOUR, PACE, RECIPES, TUNE } from '../src/data.ts';
import { makeGame, stateToSave, total } from '../src/game.ts';
import { depositSpots } from '../src/planet.ts';
import { cancelJob, startJob, workOf } from '../src/jobs.ts';
import { gridOf, isPowered, whyOff } from '../src/power.ts';
import { begin, pressAction, startCable, startPlacing, tick, tickBase } from '../src/simulation.ts';
import { STEPS } from '../src/story.ts';
import { SAVE_VERSION, STEP_IDS, SaveError, newBuilding, newState, readSave, trayOf, type State } from '../src/state.ts';

const prototypeSave = {
  v: 1, fac: 'vanta', store: { iron: 5, silica: 6, ice: 7, titan: 8 }, pack: { iron: 1, silica: 0, ice: 0, titan: 0 }, got: { iron: 90, silica: 60, ice: 30, titan: 12 },
  x: 12, z: 14, ry: 1, o2: 0.8, power: 44, time: 900, b: [{ k: 'solar', x: 14, z: -8, r: 0.5 }, { k: 'depot', x: -18, z: 4, r: 1 }],
  up: { rover: 1, arm: 1 }, rover: { x: -9, z: 12, ry: 2, charge: 0.5, cargo: { iron: 0, silica: 0, ice: 0, titan: 3 } }, nodes: { 0: [3], 4: [0.12] }, step: 9, crew: 0, zero: 0, saved: 1767000000000,
};

test('a save from the prototype loads', () => {
  const s = readSave(prototypeSave);
  assert.equal(s.version, SAVE_VERSION);
  assert.equal(s.corp, 'vanta');
  for (const [k, n] of Object.entries(prototypeSave.store)) assert.equal(s.stores[k as 'iron'], n);
  assert.equal(s.buildings[1].kind, 'depot');
  assert.equal(s.rover?.cargo.titan, 3);
  const g = makeGame(s);
  assert.equal(g.deposits[0].amount, 3 * PACE.fuller);
  begin(g);
  for (let i = 0; i < 600; i++) tick(g);
  assert.equal(g.s.step, 'foundry');
  assert.ok(g.deposits[0].amount >= 12 && g.deposits[0].full === depositSpots[0].full * PACE.fuller, 'deposits hold more now');
});

test('damaged, foreign and newer saves are refused', () => {
  const good = newState('kestrel');
  for (const bad of [null, 5, {}, { v: 1 }, { version: 2 }, { ...good, corp: 'toString' }, { ...good, power: 'lots' }, { ...good, step: 'toString' }, { ...good, cables: [{ a: 0, b: 7 }] }, { ...good, buildings: [{ kind: 'casino', x: 0, z: 0, angle: 0, built: 1 }] }])
    assert.throws(() => readSave(bad), SaveError);
  assert.throws(() => readSave({ ...good, version: SAVE_VERSION + 1 }), /newer version/);
  assert.deepEqual(readSave(good), good);
});

test('running out of oxygen costs the cargo and nothing else', () => {
  const g = makeGame({ ...newState('kestrel'), savedAt: 1, x: 150, z: 0, oxygen: 0.004 });
  g.s.pack.iron = 9;
  g.s.stores.iron = 20;
  begin(g);
  for (let i = 0; i < 60 * 24; i++) tick(g);
  assert.equal(total(g.s.pack), 0);
  assert.equal(g.s.stores.iron, 20);
  assert.deepEqual([g.s.x, g.s.z], [5, 9]);
  assert.ok(g.s.oxygen > 0.98);
});

test('buildings cannot be placed on the lander', () => {
  const g = makeGame({ ...newState('kestrel'), savedAt: 1, x: 0, z: 6, heading: Math.PI });
  startPlacing(g, 'solar');
  pressAction(g);
  assert.equal(g.s.buildings.length, 0);
});

test('the deposits are where old saves expect them', () => {
  // If this fails, the random sequence in planet.ts changed and every existing save is broken.
  const first = depositSpots.slice(0, FINGERPRINT.count);
  assert.equal(depositSpots.filter(d => d.mine === undefined && d.id < 1000).length, FINGERPRINT.all);
  assert.equal(first.reduce((n, d) => n + d.x * (d.id + 1) + d.z, 0).toFixed(3), FINGERPRINT.sum);
});
const FINGERPRINT = { count: 328, all: 411, sum: '-877212.880' };

/** A quiet base at noon with the given buildings, wired to the ship unless told otherwise. */
function base(kinds: (keyof typeof BLD)[], wired = true, more: Partial<State> = {}) {
  const buildings = kinds.map((k, i) => newBuilding(i + 1, k, 40 * (i + 1), 0, 0, 1));
  const g = makeGame({ ...newState('kestrel'), savedAt: 1, time: DAY / 4, buildings, nextId: kinds.length + 1, cables: wired ? buildings.map((b, i) => ({ a: i, b: b.id })) : [], ...more });
  begin(g);
  g.s.step = 'home';
  return g;
}
const run = (g: ReturnType<typeof base>, seconds: number) => { for (let i = 0; i < seconds * 60; i++) tickBase(g); };

test('the steps in story.ts and state.ts are the same', () => assert.deepEqual(STEPS.map(o => o.id), [...STEP_IDS]));

test('a version 2 base loads wired up, with its power kept', () => {
  const buildings = ['oxygen', 'battery', 'battery', 'solar'].map((kind, i) => ({ kind, x: 20 + i * 12, z: i * 5, angle: 0, built: 1 }));
  const four = { iron: 1, silica: 2, ice: 3, titan: 4 };
  const s = readSave({ version: 2, corp: 'helix', time: 1, played: 5, savedAt: 9, x: 0, z: 9, heading: 0, oxygen: 1, inRover: false, stores: four, pack: four, mined: four, power: 200, buildings, upgrades: {}, rover: null, deposits: {}, step: 11, crew: 4, foundZero: false });
  assert.equal(s.step, 'signal');
  assert.equal(s.cables.length, 4);
  const g = makeGame(s);
  begin(g);
  assert.equal(gridOf(g, 0).ids.length, 5);
  assert.equal(Math.round(gridOf(g, 0).stored), 124); // both as full as they were
  assert.equal(gridOf(g, 0).size, 160);
  assert.ok(g.s.buildings.every(b => isPowered(g, b)));
  const saved = stateToSave(g);
  assert.deepEqual(readSave(saved), saved);
});

test('a building goes up in the time it says', () => {
  const g = base(['solar']);
  g.s.buildings[0].built = 0;
  run(g, BLD.solar.time - 1);
  assert.ok(g.s.buildings[0].built < 1);
  run(g, 2);
  assert.equal(g.s.buildings[0].built, 1);
});

test('smelting takes its time, survives a reload, and only uses what was carried in', () => {
  let g = base(['foundry', 'solar']);
  g.s.stores.iron = 50;
  assert.equal(startJob(g, 1, 'ironBar'), 'Bring the materials first', 'the ship is not the foundry');
  trayOf(g.s.buildings[0]).iron = 13;
  assert.equal(startJob(g, 1, 'ironBar'), '');
  assert.equal(startJob(g, 1, 'ironBar'), '');
  assert.equal(g.s.buildings[0].tray!.iron, 1);
  run(g, RECIPES.ironBar.time / 2);
  assert.ok(Math.abs(workOf(g, g.s.buildings[0]).share - 0.5) < 0.02);
  g = makeGame(readSave(JSON.parse(JSON.stringify(stateToSave(g)))));
  begin(g);
  run(g, RECIPES.ironBar.time / 2 + 1);
  assert.equal(g.s.buildings[0].tray!.ironBar, 4);
  assert.equal(g.s.stores.ironBar, 0);
  cancelJob(g, 1, 0);
  assert.equal(g.s.buildings[0].tray!.iron, 7);

  const cut = base(['foundry', 'solar'], false);
  trayOf(cut.s.buildings[0]).iron = 6;
  startJob(cut, 1, 'ironBar');
  run(cut, RECIPES.ironBar.time + 5);
  assert.equal(cut.s.buildings[0].tray!.ironBar, 0);
  assert.equal(whyOff(cut, cut.s.buildings[0]), 'No cable connected');
});

test('a repeating job stops when the ore runs out and picks up again', () => {
  const g = base(['foundry', 'reactor']), tray = trayOf(g.s.buildings[0]), long = RECIPES.ironBar.time;
  tray.iron = 12;
  startJob(g, 1, 'ironBar', true);
  run(g, long * 2 + 5);
  assert.equal(tray.ironBar, 8);
  assert.equal(workOf(g, g.s.buildings[0]).problem, 'Waiting for materials');
  tray.iron = 6;
  run(g, long + 2);
  assert.equal(tray.ironBar, 12);
});

test('batteries only help what they are connected to, and carry it through the night', () => {
  for (const wired of [true, false]) {
    const g = base(['oxygen', 'battery'], wired, { time: DAY * 0.55, power: 0 });
    g.s.buildings[1].charge = 60;
    g.s.cables = wired ? g.s.cables : [{ a: 0, b: 1 }];
    g.s.buildings.push(newBuilding(3, 'habitat', 0, 60, 0, 1), newBuilding(4, 'habitat', 0, 90, 0, 1));
    g.s.nextId = 5;
    g.s.cables.push({ a: 0, b: 3 }, { a: 0, b: 4 });
    run(g, 9 * HOUR);
    assert.equal(isPowered(g, g.s.buildings[3]), wired);
  }
});

test('machines stop before the air does', () => {
  const g = base(['oxygen', 'foundry'], true, { time: DAY * 0.55, power: 10 });
  g.s.cables = [{ a: 0, b: 1 }];
  g.s.buildings[1].built = 1;
  trayOf(g.s.buildings[0]).ice = 4;
  assert.equal(startJob(g, 1, 'water'), '');
  run(g, 30);
  assert.equal(gridOf(g, 0).level, 1);
  assert.ok(isPowered(g, g.s.buildings[0]));
});

test('a cable is carried, costs its length and gives it back', () => {
  const g = base(['oxygen'], false);
  Object.assign(g.s, { x: 0, z: 9 });
  startCable(g, 1);
  tick(g);
  assert.equal(g.cabling?.to, 0);
  const pieces = g.cabling!.pieces;
  assert.equal(pieces, Math.ceil((40 - 6 - BLD.oxygen.radius) / TUNE.cablePiece));
  assert.match(g.cabling!.problem, /you carry 0/);
  g.s.pack.cable = 9;
  pressAction(g);
  assert.equal(g.s.pack.cable, 9 - pieces);
  assert.equal(g.s.stores.cable, TUNE.startCable);
  startCable(g, 1);
  pressAction(g);
  assert.equal(g.s.cables.length, 0);
  assert.equal(g.s.pack.cable, 9);
});

test('the crew eat what is in their quarters, and stop hauling when there is nothing to eat', () => {
  const g = base(['habitat', 'reactor'], true, { crew: 4, mealTimer: 200 }), home = trayOf(g.s.buildings[0]);
  home.meals = 5;
  run(g, 201);
  assert.equal(home.meals, 1);
  assert.equal(g.s.hungry, false);
  assert.ok(g.s.stores.iron > 0);
  g.s.mealTimer = 10;
  run(g, 11);
  assert.equal(g.s.hungry, true);
  const then = total(g.s.stores);
  run(g, TUNE.crewGatherEvery * 2);
  assert.equal(total(g.s.stores), then);
});

test('nothing asks for goods that nobody makes', () => {
  for (const b of BUILDINGS) assert.ok(BLD[b].time > 0);
  for (const r of Object.values(RECIPES)) assert.ok(r.time > 0 && BLD[r.at]);
});

test('every building opens, but one gives way to a closer deposit', () => {
  const d = depositSpots.find(d => d.kind === 'iron')!, base = { ...newState('helix'), savedAt: 1, z: d.z, nextId: 2 };
  const solar = (x: number) => newBuilding(1, 'solar', x, d.z, 0, 1);
  const near = makeGame({ ...base, x: d.x - 1.8, buildings: [solar(d.x - 7.8)] }); // 2.6 m from the array, beside the rock
  tick(near);
  assert.equal(near.use, null);
  assert.equal(near.target?.id, d.id);
  const by = makeGame({ ...base, x: d.x - 3.6, buildings: [solar(d.x - 7.2)] }); // right at the array
  tick(by);
  assert.equal(by.use?.kind, 'solar');
  pressAction(by);
  assert.ok(by.events.some(e => e.type === 'open' && e.at === 'solar'));
});
