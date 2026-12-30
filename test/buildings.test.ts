import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TUNE, type BuildingKind } from '../src/data.ts';
import { chestOf, moveItem } from '../src/chests.ts';
import { distance } from '../src/maths.ts';
import { inside, landingSite, makeGame, stateToSave } from '../src/game.ts';
import { PLANS, fromPlan } from '../src/plans.ts';
import { FLIGHT, callShip, portShip } from '../src/port.ts';
import { newState, readSave, type State } from '../src/state.ts';
import { Bot } from './bot.ts';

/** A big base from before buildings had rooms and doors. */
const OLD: [BuildingKind, number, number, number][] = [
  ['pad', 16.33, -2.96, 4.892],
  ['depot', 5.01, -14.1, 5.942],
  ['depot', -9.97, -11.63, 6.992],
  ['habitat', -14.82, 2.81, 8.042],
  ['habitat', -5.05, 14.59, 9.092],
  ['habitat', 8.98, 20.26, 28.692],
  ['workshop', -2.26, -24.38, 37.792],
  ['workshop', -22.6, -10.32, 38.842],
  ['solar', -13.6, 19.92, 40.242],
  ['solar', 20.26, -14.78, 43.042],
  ['solar', 14.04, -20.93, 43.392],
  ['solar', -25.87, -1.59, 45.492],
  ['solar', -24.96, 7.41, 45.842],
  ['oxygen', -6.03, 25.5, 46.892],
  ['oxygen', 21.28, 19.29, 54.242],
  ['oxygen', 28.94, 1.05, 54.942],
  ['battery', 17.26, 8.41, 29.392],
  ['battery', -16.98, 11.74, 33.592],
  ['battery', 5.75, -23.42, 43.742],
  ['battery', -10.8, -21.84, 44.442],
];
const old = (over = {}) => ({ ...structuredClone(was ??= oldBase()), ...over });
let was: State | undefined;
const oldBase = () => {
  const some = { iron: 40, silica: 40, ice: 40, titan: 40 };
  return readSave({ version: 2, corp: 'helix', time: 50, played: 9, savedAt: 9, x: 5, z: 12, heading: 0, oxygen: 1, inRover: false, stores: some, pack: { iron: 5, silica: 0, ice: 0, titan: 0 }, mined: some, power: 300,
    buildings: OLD.map(([kind, x, z, angle]) => ({ kind, x, z, angle, built: 1 })), upgrades: { rover: true }, rover: { x: 9, z: 14, heading: 1, charge: 1, cargo: { iron: 0, silica: 0, ice: 0, titan: 0 } }, deposits: {}, step: 11, crew: 4, foundZero: false });
};

test('in a base from an older save you can reach every place to work, and come out again', () => {
  const bot = new Bot(makeGame(old())), g = bot.g, missed: string[] = [];
  for (const b of g.s.buildings) for (const at of PLANS[b.kind]?.stations ?? []) {
    g.s.oxygen = 1;
    if (!bot.goTo(fromPlan(b, at), () => !!g.use && g.use.kind !== 'zero' && g.use.building === b.id && g.use.station === at.id, 60)) missed.push(`${b.kind} ${b.id} ${at.id}`);
    else if (PLANS[b.kind]!.room) assert.equal(inside(g)?.id, b.id);
  }
  assert.deepEqual(missed, []);
  g.s.oxygen = 1;
  assert.ok(bot.goTo({ x: 5, z: 12 }, () => distance(g.s, { x: 5, z: 12 }) < 3, 60));
});

test('a save made where a wall now stands puts nobody inside it for good', () => {
  for (const [kind, x, z, angle] of OLD) if (PLANS[kind]?.room) for (const [px, pz] of [[0, 0], [3.4, 0], [-3.4, 0], [0, 3.4], [0, -3.4], [3.4, 3.4], [-3.4, -3.4]]) {
    const bot = new Bot(makeGame(old({ ...fromPlan({ x, z, angle }, { x: px, z: pz }) }))), g = bot.g;
    bot.wait(0.5);
    assert.ok(bot.goTo({ x: 5, z: 12 }, () => distance(g.s, { x: 5, z: 12 }) < 3, 60), `${kind} ${px} ${pz}`);
  }
});

test('things put in a chest stay there, through a save', () => {
  const g = makeGame({ ...newState('helix'), savedAt: 1 });
  g.s.buildings.push({ id: g.s.nextId++, kind: 'workshop', x: 30, z: 0, angle: 0, built: 1, charge: 0, jobs: [] });
  const b = g.s.buildings[0];
  g.s.pack.iron = 9;
  assert.equal(moveItem(g, b, 'chest', 'iron', 5, 'chest'), 5);
  assert.equal(moveItem(g, b, 'bench', 'iron', 4, 'chest'), 0, 'a bench is no chest');
  assert.equal(moveItem(g, b, 'locker', 'iron', 99, 'chest'), 4);
  assert.equal(g.s.pack.iron, 0);
  const s = readSave(JSON.parse(JSON.stringify(stateToSave(g)))), again = makeGame(s), same = s.buildings[0];
  assert.equal(chestOf(same, 'chest').iron, 5);
  assert.equal(moveItem(again, same, 'chest', 'iron', 99, 'bag'), 5);
  assert.equal(again.s.pack.iron, 5);
  assert.equal(chestOf(same, 'chest').iron, 0);
  again.s.pack.iron = 500;
  assert.equal(moveItem(again, same, 'chest', 'iron', 500, 'chest'), TUNE.chestSize, 'a full chest takes no more');
  // The stores of the base: made goods are there, and there is always room.
  again.s.stores.glass = 8;
  assert.equal(moveItem(again, same, 'locker', 'glass', 6, 'chest', 'stores'), 6);
  assert.equal(again.s.stores.glass, 2);
  assert.equal(moveItem(again, same, 'locker', 'glass', Infinity, 'bag', 'stores'), 6);
  assert.equal(again.s.stores.glass, 8);
});

test('the rover drives into the garage, stays there, and drives out again', () => {
  const g = makeGame({ ...newState('helix'), savedAt: 1, x: 30, z: 18, inRover: true, rover: { x: 30, z: 18, heading: Math.PI, charge: 1, cargo: { ...newState('helix').pack } } });
  g.s.buildings.push({ id: g.s.nextId++, kind: 'depot', x: 30, z: 0, angle: 0, built: 1, charge: 0, jobs: [] });
  const bot = new Bot(g), r = g.s.rover!;
  assert.ok(bot.goTo({ x: 30, z: 0.1 }, () => g.canPark && distance(r, { x: 30, z: 0.1 }) < 1, 30), JSON.stringify(r));
  g.s.inRover = false;
  g.s.x = 33.3; g.s.z = 1.4;
  bot.wait(4);
  assert.ok(distance(r, { x: 30, z: 0.1 }) < 0.1, 'it rolls into its bay');
  const { x, z } = r;
  bot.wait(5);
  assert.ok(distance(r, { x, z }) < 0.05, 'and stays there');
  g.s.inRover = true;
  assert.ok(bot.goTo({ x: 30, z: 20 }, () => r.z > 14, 30), 'and comes out');
});

test('a ship takes off from the spaceport and lands on it again', () => {
  const g = makeGame({ ...newState('helix'), savedAt: 1 });
  g.s.buildings.push({ id: g.s.nextId++, kind: 'spaceport', x: 60, z: 0, angle: 0, built: 1, charge: 0, jobs: [] });
  const bot = new Bot(g);
  assert.notEqual(callShip(g), '', 'no ship before there is a crew');
  assert.equal(portShip(g), null);
  g.s.crew = 4;
  assert.equal(portShip(g)?.t, 0);
  assert.equal(callShip(g), '');
  bot.wait(3);
  assert.notEqual(callShip(g), '', 'not while it is climbing');
  bot.wait(FLIGHT);
  assert.equal(portShip(g), null, 'it is away');
  assert.equal(readSave(stateToSave(g)).buildings[0].shipDown, false);
  assert.equal(callShip(g), '');
  bot.wait(FLIGHT + 1);
  assert.equal(portShip(g)?.t, 0, 'and back down');
  assert.equal(landingSite(g)?.kind, 'spaceport');
});
