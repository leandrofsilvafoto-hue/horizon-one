import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLD, BUILDINGS, ITEMS, TUNE, type BuildingKind } from '../src/data.ts';
import { chestOf, moveItem } from '../src/chests.ts';
import { angleBetween, distance, type Point } from '../src/maths.ts';
import { inside, landingSite, makeGame, stateToSave, type Game } from '../src/game.ts';
import { PLANS, bayOf, fromPlan, planOf } from '../src/plans.ts';
import { FLIGHT, callShip, portShip } from '../src/port.ts';
import { ROAD, connected, footsMeet, hasRoad, roadBefore, roadPoint, roadProblem, roadSpots, roomToGrow, takeRoad, toFoot } from '../src/roads.ts';
import { aimRoad, pressAction, pressSecond, rotatePlacing, startPlacing, startRoad, tick, undoRoad } from '../src/simulation.ts';
import { newBuilding, newState, readSave, type State } from '../src/state.ts';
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

/* ---------- Roads ---------- */

const field = (kinds: BuildingKind[] = []) => {
  const g = makeGame({ ...newState('helix'), savedAt: 1 });
  g.deposits.forEach(d => { d.amount = 0; });
  for (const k of ITEMS) g.s.stores[k] = 500;
  kinds.forEach(k => g.s.buildings.push(newBuilding(g.s.nextId++, k, 60, 0, 0, 1)));
  return g;
};
const lay = (g: Game, from: Point, ...to: Point[]) => {
  startRoad(g);
  aimRoad(g, from);
  pressAction(g);
  for (const p of to) { aimRoad(g, p); assert.equal(g.paving!.problem, ''); pressAction(g); }
};

test('a road is laid piece by piece, and each piece carries on smoothly from the last', () => {
  const g = field();
  lay(g, { x: 0, z: 13 }, { x: 0, z: 30 }, { x: 14, z: 44 }, { x: 34, z: 44 });
  assert.equal(g.s.roads.length, 3);
  g.s.roads.forEach((r, i, all) => { if (i) assert.ok(Math.abs(angleBetween(roadPoint(all[i - 1], 1).dir, roadPoint(r, 0).dir)) < 0.01, 'no kink'); });
  assert.equal(undoRoad(g), '');
  assert.equal(g.s.roads.length, 2);
  aimRoad(g, { x: 14.5, z: 41 });
  assert.notEqual(g.paving!.problem, '', 'no turning on the spot');
  pressSecond(g);
  startRoad(g);
  aimRoad(g, { x: 100, z: 100 });
  assert.equal(g.paving!.problem, 'Start at the ship or at a road');
  assert.deepEqual(readSave(stateToSave(g)).roads, g.s.roads);
});

test('every building needs a road, and turns its front to it', () => {
  for (const kind of BUILDINGS.filter(k => !BLD[k].old && k !== 'rig' && k !== 'collector')) for (const [x, z] of [[0, 1], [1, 0], [-1, 0]]) {
    const g = field();
    if (kind === 'reactor') g.s.buildings.push({ ...newBuilding(99, 'command', -150, -150, 0), built: 1, level: 2 }); // it needs one
    g.s.x = x * 40; g.s.z = z * 40; g.s.heading = Math.atan2(x, z) + Math.PI / 2;
    startPlacing(g, kind);
    assert.equal(g.placing!.problem, 'Lay a road first');
    lay(g, { x: x * 13, z: z * 13 }, { x: x * 40, z: z * 40 }, { x: x * 66, z: z * 66 });
    pressSecond(g);
    startPlacing(g, kind);
    for (let i = 0; i < 2; i++) {
      const p = g.placing!, way = roadBefore(g.s.roads, p);
      if (p.problem === 'Too steep here') break;
      assert.equal(p.problem, '', kind);
      assert.ok(way && distance(way.from, way.to) < 2.5, `${kind} faces the road`);
      const was = { x: p.x, z: p.z };
      rotatePlacing(g);
      tick(g);
      assert.ok(distance(was, g.placing!) > 5, 'the other side');
    }
  }
});

test('a road goes round buildings, and stays while one stands on it', () => {
  const g = field(['workshop']), b = g.s.buildings[0];
  assert.equal(roadProblem(g, { id: 0, a: { x: 11.5, z: 0 }, b: { x: 55, z: 0 }, c: { x: 33, z: 0 } }), 'A building is in the way');
  lay(g, { x: 0, z: 13 }, { x: 24, z: 30 });
  pressSecond(g);
  g.s.x = 20; g.s.z = 28; g.s.heading = 0;
  startPlacing(g, 'solar');
  pressAction(g);
  assert.equal(g.s.buildings.length, 2);
  assert.notEqual(takeRoad(g, g.s.roads[0].id), '');
  g.s.buildings = [b];
  assert.equal(takeRoad(g, g.s.roads[0].id), '');
  assert.equal(g.s.roads.length, 0);
});

test('an old base is laid out along roads that all lead to the ship', () => {
  const check = (s: State, name: string) => {
    assert.ok(s.roads.length > 0);
    assert.equal(connected(s.roads).size, s.roads.length, name + ': every road reaches the ship');
    assert.deepEqual(s.buildings.filter(b => !hasRoad(s.roads, b)).map(b => b.kind), [], name + ': without a road');
    for (const [i, b] of s.buildings.entries()) {
      for (const o of s.buildings.slice(i + 1)) assert.ok(!footsMeet(b, o, 0), `${name}: ${b.kind} and ${o.kind} overlap`);
      assert.ok(s.roads.every(r => roadSpots(r).every(p => toFoot(b, p) > ROAD.half)), `${name}: ${b.kind} on a road`);
      assert.ok(!s.rover || toFoot(b, s.rover) > 1, `${name}: the rover is in the ${b.kind}`);
    }
  };
  const s = old();
  check(s, 'old');
  // The first bases with roads had loose pieces. One of those is laid out again, and a sound one is left alone.
  const loose = { ...structuredClone(s), version: 4, roads: s.roads.filter((_, i) => i % 3 === 0) };
  check(readSave(loose), 'loose');
  const sound = readSave({ ...structuredClone(s), version: 4 }), places = (o: State) => [o.roads, o.buildings.map(b => [b.id, b.x, b.z, b.angle])];
  assert.deepEqual(places(sound), places(s));
});

test('a road that others start from cannot be taken up', () => {
  const g = field();
  lay(g, { x: 0, z: 13 }, { x: 0, z: 34 }, { x: 10, z: 60 });
  pressSecond(g);
  assert.equal(takeRoad(g, g.s.roads[0].id), 'Another road starts from this one');
  assert.equal(takeRoad(g, g.s.roads[1].id), '');
  assert.equal(takeRoad(g, g.s.roads[0].id), '');
});

test('you can work at every place in every level of every room', () => {
  const missed: string[] = [];
  for (const kind of BUILDINGS) for (const level of [1, 2, 3] as const) for (const at of planOf({ kind, level })?.stations ?? []) {
    const g = field(), b = { ...newBuilding(50, kind, 40, 40, 0.7), built: 1, level: level > 1 ? level as 2 | 3 : undefined };
    g.s.buildings = [b];
    Object.assign(g.s, { x: 40 + Math.sin(0.7) * 20, z: 40 + Math.cos(0.7) * 20, oxygen: 1 });
    if (!new Bot(g).goTo(fromPlan(b, at), () => !!g.use && g.use.kind !== 'zero' && g.use.building === 50 && g.use.station === at.id, 40)) missed.push(`${kind} ${level} ${at.id}`);
  }
  assert.deepEqual(missed, []);
});

test('a garage that gets wider keeps every rover in a bay of its own, and only grows where there is room', () => {
  const g = field(), rover = (x: number) => ({ x, z: 40, heading: 0, charge: 1, cargo: g.s.pack }), b = { ...newBuilding(1, 'depot', 40, 40, 0), built: 1, level: 2 as const, improving: 0.01 }, c = { ...newBuilding(2, 'command', 40, 70, 0), built: 1, level: 3 as const };
  g.s.buildings = [b, c, { ...newBuilding(3, 'reactor', 70, 70, 0), built: 1 }];
  g.s.cables = [{ a: 2, b: 3 }];
  g.s.rover = { ...rover(0), ...bayOf(b, 1)! };
  g.s.others = [{ ...rover(0), ...bayOf(b, 0)! }];
  g.s.x = 40; g.s.z = 55;
  for (let i = 0; i < 60; i++) tick(g);
  assert.equal(b.level, 3);
  const at = [g.s.rover, ...g.s.others].map(r => [0, 1, 2].findIndex(i => distance(bayOf(b, i)!, r) < 0.1));
  assert.ok(at.every(i => i >= 0) && at[0] !== at[1], `in bays ${at}`);

  const small = { ...b, level: undefined, improving: undefined };
  g.s.buildings = [small];
  assert.equal(roomToGrow(g, small), '');
  g.s.buildings.push({ ...newBuilding(4, 'solar', 40 + 8.6, 40, 0), built: 1 });
  assert.notEqual(roomToGrow(g, small), '');
});
