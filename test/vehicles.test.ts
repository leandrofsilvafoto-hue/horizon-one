import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crags, emptied } from '../src/crags.ts';
import { GAIN, TUNE, UPG } from '../src/data.ts';
import { digAhead } from '../src/digging.ts';
import { airHere, bagSize, makeGame, roverRange, sheltered, stateToSave, suitAir, total, type Game } from '../src/game.ts';
import { atHand, putIn, spotOf } from '../src/hands.ts';
import { startJob, whyNot } from '../src/jobs.ts';
import { distance } from '../src/maths.ts';
import { PILLARS, TO_PIT, pillarLeft, pillarUnits, quarrySpots } from '../src/pillars.ts';
import { groundAt, holeAt, roughness } from '../src/planet.ts';
import { begin, catchUp, placingProblem, pressAction, pressSecond, refill, startPlacing, tick } from '../src/simulation.ts';
import { newBuilding, newState, readSave, stock, type RoverState, type State } from '../src/state.ts';
import { emptyBin, inBin, seamOf, spotsFor } from '../src/underground.ts';
import { VEHICLES, airOf, kindOf, type VehicleKind } from '../src/vehicles.ts';

const run = (g: Game, seconds: number, input = { x: 0, z: 0, mine: false }) => { for (let i = 0; i < seconds * 60; i++) { g.input = input; tick(g); } };
function landed(more: Partial<State> = {}): Game { const g = makeGame({ ...newState('helix'), savedAt: 1, step: 'titan', ...more }); begin(g); return g; }
const vehicle = (kind: VehicleKind, p: { x: number; z: number }): RoverState => ({ x: p.x, z: p.z, heading: 0, charge: 1, cargo: stock(), ...(kind !== 'heavy' && { kind }) });
function wheel(g: Game, kind: VehicleKind, p = { x: g.s.x, z: g.s.z }): RoverState { const r = vehicle(kind, p); Object.assign(g.s, { rover: r, inRover: true, x: r.x, z: r.z }); g.s.upgrades[VEHICLES[kind].made] = true; return r; }
/** Open level ground far from everything. */
const PLAIN = (() => { for (let i = 0; i < 4000; i++) { const p = { x: 120 + (i * 37) % 500, z: -300 + (i * 53) % 600 }; if (roughness(p.x, p.z, 12) < 1 && crags.every(c => distance(c, p) > c.reach + 40)) { const g = landed({ x: p.x, z: p.z }); wheel(g, 'digger', p); run(g, 0.1); if (g.dig && !g.dig.problem) return p; } } throw new Error('No level ground'); })();
const again = (g: Game) => makeGame(readSave(JSON.parse(JSON.stringify(stateToSave(g)))));

test('each vehicle has its own speed, load and range', () => {
  const far = {} as Record<VehicleKind, number>;
  for (const kind of ['light', 'heavy', 'digger'] as const) {
    const g = landed({ x: PLAIN.x, z: PLAIN.z }), r = wheel(g, kind);
    run(g, 3, { x: 1, z: 0, mine: false });
    far[kind] = distance(r, PLAIN);
    assert.equal(bagSize(g), VEHICLES[kind].cargo[0]);
    assert.ok(Math.abs((1 - r.charge) * roverRange(g) - far[kind]) < 3, kind);
    g.s.upgrades.rack = g.s.upgrades.cell = true;
    assert.equal(bagSize(g) > VEHICLES[kind].cargo[0], kind === 'heavy', 'only the heavy rover takes equipment');
  }
  assert.ok(far.heavy > far.digger * 1.6 && far.light > far.digger * 1.6, JSON.stringify(far));
});

test('the light rover is open: the suit is used up, and an empty suit throws you out', () => {
  const g = landed({ x: PLAIN.x, z: PLAIN.z }), r = wheel(g, 'light');
  run(g, 10);
  assert.ok(Math.abs(1 - g.s.oxygen - 10 / suitAir(g)) < 0.005, String(g.s.oxygen));
  g.s.oxygen = 0.001;
  run(g, 1);
  assert.equal(g.s.inRover, false);
  assert.equal(g.cutscene?.kind, 'blackout');
  run(g, 8);
  assert.ok(distance(r, PLAIN) < 12, 'it stays where it was');
  for (const kind of ['heavy', 'digger'] as const) { const h = landed({ x: PLAIN.x, z: PLAIN.z }); wheel(h, kind); run(h, 5); assert.equal(h.s.oxygen, 1); assert.ok(sheltered(h)); }
});

test('the heavy rover fills your suit from its own tank, and fills the tank at the base', () => {
  const g = landed({ x: PLAIN.x, z: PLAIN.z }), r = wheel(g, 'heavy');
  pressSecond(g); run(g, 0.2);
  assert.equal(g.s.inRover, false);
  g.s.oxygen = 0.2;
  assert.ok(airHere(g) > 0);
  assert.equal(refill(g), '');
  run(g, TUNE.roverAir + 1);
  assert.ok(g.s.oxygen > 0.98);
  assert.ok(Math.abs(1 - airOf(r) - 0.8 * suitAir(g) / VEHICLES.heavy.air) < 0.03, String(airOf(r)));
  assert.ok(Math.abs(airOf(again(g).s.rover!) - airOf(r)) < 0.01);
  r.air = 0; g.s.oxygen = 0.2;
  assert.equal(airHere(g), 0);
  Object.assign(r, { x: 14, z: 6 });
  run(g, 30);
  assert.ok(airOf(r) > 0.15, 'filling beside the ship');
});

test('only the workshop makes the light rover, and the excavator needs a better depot and a bay', () => {
  const g = landed({ buildings: [{ ...newBuilding(1, 'workshop', 40, 0, 0), built: 1 }, { ...newBuilding(2, 'depot', -40, 0, 0), built: 1 }, { ...newBuilding(3, 'battery', 0, 40, 0), built: 1, charge: 60 }], cables: [{ a: 0, b: 1 }, { a: 0, b: 2 }, { a: 0, b: 3 }], nextId: 4 });
  const [shop, depot] = g.s.buildings;
  shop.tray = stock(UPG.light.cost);
  assert.equal(startJob(g, 1, 'light'), '');
  run(g, 1);
  shop.jobs[0].left = 0.5;
  run(g, 2);
  assert.equal(kindOf(g.s.rover!), 'light');
  assert.ok(distance(g.s.rover!, shop) < 16);
  assert.equal(whyNot(g, depot, 'digger'), 'Needs a level 2 depot');
  depot.level = 2;
  depot.tray = stock(UPG.digger.cost);
  assert.equal(whyNot(g, depot, 'digger'), '', 'the light one takes no bay');
  assert.equal(startJob(g, 2, 'digger'), '');
  run(g, 1);
  depot.jobs[0].left = 0.5;
  run(g, 2);
  assert.deepEqual([g.s.rover!, ...g.s.others!].map(kindOf).sort(), ['digger', 'light']);
});

test('digging sand leaves a hole that is still there after a reload', () => {
  const g = landed({ x: PLAIN.x, z: PLAIN.z }), r = wheel(g, 'digger');
  run(g, 0.1);
  const d = g.dig!, was = groundAt(d.x, d.z);
  assert.equal(d.problem, '');
  assert.equal(d.kind, 'sand');
  run(g, TUNE.dig.time * 30, { x: 0, z: 0, mine: true });
  assert.ok(r.cargo.sand >= 20, JSON.stringify(r.cargo));
  assert.ok(was - groundAt(d.x, d.z) > 0.3, String(was - groundAt(d.x, d.z)));
  run(g, TUNE.dig.time * 140, { x: 0, z: 0, mine: true });
  assert.ok(holeAt(d) > TUNE.dig.deepest - 0.1);
  assert.equal(g.dig!.problem, 'This is as deep as it goes');
  assert.ok(total(r.cargo) > 60 && total(r.cargo) < 160, String(total(r.cargo)));
  assert.ok(r.cargo.stone > 0, 'stone further down');
  const deep = groundAt(d.x, d.z), h = again(g);
  assert.ok(Math.abs(groundAt(d.x, d.z) - deep) < 0.01);
  assert.ok(holeAt(d) > 1 && holeAt(d) <= TUNE.dig.deepest);
  assert.ok(h.s.holes);
  landed();
  assert.ok(Math.abs(groundAt(d.x, d.z) - was) < 0.01, 'another game has its own ground');
});

test('nobody digs beside a building, the ship or a deposit', () => {
  const g = landed();
  wheel(g, 'digger', { x: 20, z: 0 });
  assert.equal(digAhead(g).problem, 'Too close to the ship');
  const h = landed({ x: PLAIN.x, z: PLAIN.z, buildings: [newBuilding(1, 'solar', PLAIN.x, PLAIN.z + 14, 0, 1)] });
  wheel(h, 'digger');
  assert.equal(digAhead(h).problem, 'Too close to a building');
});

test('a rock pillar gives stone until it is gone', () => {
  const c = crags.filter(c => c.kind === 'columns' && Math.hypot(c.x, c.z) > 60).sort((a, b) => a.size - b.size)[0], g = landed({ x: c.x, z: c.z + c.walls[0].r + 3.5 }), r = wheel(g, 'digger');
  run(g, 0.2);
  assert.equal(g.dig?.crag, c);
  g.s.seams = { [PILLARS + c.id]: pillarUnits(c) - 5 };
  run(g, TUNE.dig.time * 6, { x: 0, z: 0, mine: true });
  assert.ok(r.cargo.stone >= 5);
  assert.equal(pillarLeft(g.s, c), 0);
  assert.ok(emptied.ids.has(c.id));
  assert.notEqual(g.dig?.crag, c);
  again(g);
  assert.ok(emptied.ids.has(c.id));
  landed();
  assert.ok(!emptied.ids.has(c.id));
});

test('a quarry stands beside a pillar, cuts it down, digs a pit, and keeps stone and sand', () => {
  assert.ok(quarrySpots.length > 25);
  assert.ok(quarrySpots.filter(q => Math.hypot(q.x, q.z) < 160).length >= 5, 'some near the ship');
  const plain = landed();
  const free = quarrySpots.filter(q => !placingProblem(plain, 'quarry', q, q.angle));
  assert.ok(free.length > quarrySpots.length * 0.8, `${free.length} of ${quarrySpots.length}`);
  const q = free.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0], g = landed({ x: q.x, z: q.z });
  startPlacing(g, 'quarry');
  tick(g);
  assert.equal(g.placing?.problem, '');
  pressAction(g);
  const b = g.s.buildings[0];
  assert.equal(seamOf(b)!.id, q.id);
  assert.ok(Math.abs(distance(b, q.pit) - TO_PIT) < 0.1);
  Object.assign(b, { built: 1, fed: undefined });
  g.s.buildings.push(newBuilding(90, 'battery', q.x - 60, q.z, 0, 1)); g.s.buildings[1].charge = 60; g.s.cables.push({ a: b.id, b: 90 });
  run(g, GAIN.cut[0] * 8 + 1);
  assert.equal(inBin(b), 8);
  assert.deepEqual([b.tray!.stone, b.tray!.sand], [6, 2]);
  assert.equal(pillarUnits(q.pit) - pillarLeft(g.s, q.pit), 8);
  assert.equal(spotsFor('quarry').length, quarrySpots.length);
  // Down to the ground and further.
  g.s.seams![q.id] = pillarUnits(q.pit) - 1;
  const was = groundAt(q.pit.x, q.pit.z);
  run(g, GAIN.cut[0] * 10);
  assert.ok(emptied.ids.has(q.pit.id));
  assert.ok(inBin(b) > 14 && groundAt(q.pit.x, q.pit.z) < was);
  // Things go in and out by hand, stone and sand only.
  g.s.x = q.x + 5; g.s.z = q.z;
  g.s.pack = stock({ stone: 5, iron: 3 });
  run(g, 0.1);
  const n = b.tray!.stone;
  putIn(g, spotOf(g, { at: 'building', id: b.id })!);
  assert.deepEqual([b.tray!.stone - n, atHand(g, 'iron')], [5, 3]);
  assert.equal(emptyBin(b, 4)!.count, 4);
  b.tray = stock({ stone: 300 });
  run(g, GAIN.cut[0] + 1);
  assert.equal(inBin(b), 300, 'full');
  b.tray = stock();
  assert.equal(emptyBin(b, 5), null);
  for (let i = 0; i < 5; i++) { g.s.buildings[1].charge = 60; catchUp(g, 180); }
  assert.ok(inBin(b) > 50, `it goes on while the game is closed: ${inBin(b)}`);
});

test('a save from before the vehicles still opens, and its rover is the heavy one', () => {
  const s = JSON.parse(JSON.stringify(stateToSave(landed({ rover: vehicle('heavy', { x: 14, z: 6 }), upgrades: { rover: true } }))));
  s.version = 9;
  const strip = (p: Record<string, number>) => { delete p.stone; delete p.sand; };
  [s.stores, s.pack, s.mined, s.rover.cargo].forEach(strip);
  const back = readSave(s);
  assert.equal(kindOf(back.rover!), 'heavy');
  assert.equal(back.stores.stone, 0);
  assert.equal(back.rover!.cargo.sand, 0);
  assert.equal(airOf(back.rover!), 1);
});
