import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STATIONS, offShip, shipFloor, toShip } from '../src/aboard.ts';
import { DAY, HOUR, TUNE } from '../src/data.ts';
import { isAboard, makeGame, sheltered, stateToSave, unitTime, type Game } from '../src/game.ts';
import { activeJob, startJob } from '../src/jobs.ts';
import { groundAt } from '../src/planet.ts';
import { begin, goAboard, goOutside, pressAction, tick } from '../src/simulation.ts';
import { crewAsleep, hourOf, isRested, sleepProblem } from '../src/sleep.ts';
import { newBuilding, newState, readSave, stock, type State } from '../src/state.ts';

const landed = (more: Partial<State> = {}) => { const g = makeGame({ ...newState('helix'), savedAt: 1, ...more }); begin(g); return g; };
const run = (g: Game, seconds: number) => { for (let i = 0; i < seconds * 60; i++) tick(g); };
/** Walk towards a place on the ship, for at most so many seconds. */
function walkTo(g: Game, x: number, z: number, seconds = 12): number {
  const to = offShip(g.ship.heading, { x, z });
  let left = Infinity;
  for (let i = 0; i < seconds * 60; i++) {
    const dx = to.x - g.s.x, dz = to.z - g.s.z;
    if ((left = Math.hypot(dx, dz)) < 0.15) break;
    const push = Math.min(1, left);
    g.input = { x: dx / left * push, z: dz / left * push, mine: false };
    tick(g);
  }
  g.input = { x: 0, z: 0, mine: false };
  return left;
}
const evening = 0.52 * DAY, use = (g: Game) => { tick(g); return g.use?.station; };

test('you walk up the ramp, reach every place inside, and walk out again', () => {
  const g = landed({ oxygen: 0.5 });
  assert.ok(walkTo(g, 6.5, 2) < 0.2);
  run(g, 1.6);
  assert.equal(g.ramp, 1);
  assert.ok(!isAboard(g));
  walkTo(g, 4, 2);
  assert.ok(!isAboard(g) && shipFloor(g.ship.heading, g.s)! > groundAt(0, 0) + 1, 'half way up');
  assert.ok(walkTo(g, 0.4, 2) < 0.2);
  assert.ok(isAboard(g) && sheltered(g));
  const air = g.s.oxygen;
  run(g, 3);
  assert.equal(g.s.oxygen, air, 'no air used inside');
  // Through the middle of each bulkhead, to every station.
  for (const s of STATIONS) {
    walkTo(g, 0, 2); walkTo(g, 0, s.z);
    assert.ok(walkTo(g, s.x, s.z, 4) < 0.5, s.id);
    assert.equal(use(g), s.id);
  }
  walkTo(g, 0, 2); run(g, 1.6); walkTo(g, 1, 2); run(g, 1.5);
  assert.ok(walkTo(g, 7, 2) < 0.2);
  assert.ok(!isAboard(g));
  run(g, 1);
  assert.ok(g.s.oxygen < air, 'and outside the suit is used again');
});

test('nobody walks through the walls, the hull or the side of the ramp', () => {
  const g = landed();
  goAboard(g); assert.ok(!isAboard(g), 'too far away');
  Object.assign(g.s, offShip(g.ship.heading, { x: 6, z: 2 })); goAboard(g);
  assert.ok(isAboard(g));
  for (const [x, z] of [[-9, 2], [0, 12], [9, -4], [-9, -9], [0, -12], [9, 5]]) {
    walkTo(g, 0, 2); walkTo(g, 0, z === 2 ? 2 : Math.max(-9, Math.min(9, z))); walkTo(g, x, z, 5);
    assert.ok(isAboard(g), `out at ${x}, ${z}`);
  }
  goOutside(g);
  run(g, 2);
  for (const [x, z] of [[4, 6], [3.4, 2]]) walkTo(g, x, z, 4);
  assert.ok(!isAboard(g) && toShip(g.ship.heading, g.s).z > 2.8, 'no stepping onto the ramp from the side');
});

test('a rover parked at the ramp keeps it folded, and there is still a way in', () => {
  const g = landed({ upgrades: { rover: true }, rover: { x: 0, z: 0, heading: 0, charge: 1, cargo: stock() } });
  Object.assign(g.s.rover!, offShip(g.ship.heading, { x: 6, z: 2 }));
  Object.assign(g.s, offShip(g.ship.heading, { x: 9, z: 2 }));
  run(g, 3);
  assert.equal(g.ramp, 0);
  Object.assign(g.s, offShip(g.ship.heading, { x: 0, z: 9.2 }));
  goAboard(g);
  assert.ok(isAboard(g));
  run(g, 1);
  assert.ok(isAboard(g));
});

test('a night in bed moves the clock and drains the lights, but not the work', () => {
  const g = landed({ time: evening, nextId: 3, buildings: [newBuilding(1, 'foundry', 40, 0, 0, 1), newBuilding(2, 'habitat', 60, 0, 0, 1)], cables: [{ a: 0, b: 1 }, { a: 1, b: 2 }], power: 38 });
  const foundry = g.s.buildings[0];
  foundry.tray = stock({ iron: 200 });
  startJob(g, foundry.id, 'ironBar');
  run(g, 1);
  const left = activeJob(foundry)!.left, hand = unitTime(g);
  Object.assign(g.s, offShip(g.ship.heading, STATIONS.find(s => s.id === 'bunk')!));
  assert.equal(use(g), 'bunk');
  pressAction(g);
  assert.ok(g.sleep);
  const t0 = g.s.played;
  run(g, 8);
  assert.ok(g.sleep && g.s.time > evening + HOUR);
  for (let i = 0; i < 60 * 60 && g.sleep; i++) tick(g);
  assert.equal(g.sleep, null);
  assert.ok(hourOf(g.s) > 6 && hourOf(g.s) < 6.5, `woke at ${hourOf(g.s)}`);
  const real = g.s.played - t0;
  assert.ok(real <= TUNE.sleep.seconds + 1);
  assert.ok(left - activeJob(foundry)!.left <= real + 0.1, 'the furnace did not get a free night');
  assert.ok(g.s.power < 38, 'lights and air went on using power');
  assert.ok(isRested(g.s));
  assert.ok(Math.abs(unitTime(g) * TUNE.sleep.digs - hand) < 1e-9);
  assert.match(sleepProblem(g), /not tired/);
});

test('no bed by day, and you can get up early', () => {
  const g = landed({ time: 0.2 * DAY }), bunk = STATIONS.find(s => s.id === 'bunk')!;
  Object.assign(g.s, offShip(g.ship.heading, bunk));
  tick(g); pressAction(g);
  assert.equal(g.sleep, null);
  g.s.time = evening;
  tick(g); pressAction(g); run(g, 3); pressAction(g);
  assert.equal(g.sleep, null);
  assert.ok(!isRested(g.s) && hourOf(g.s) < 22);
});

test('the crew sleep at night, when their quarters have power', () => {
  const g = landed({ time: evening + 4 * HOUR, crew: 4, nextId: 2, buildings: [newBuilding(1, 'habitat', 40, 0, 0, 1)], cables: [{ a: 0, b: 1 }] });
  tick(g);
  assert.ok(crewAsleep(g));
  g.s.time = 0.3 * DAY; assert.ok(!crewAsleep(g));
  g.s.time = evening + 4 * HOUR; g.s.buildings[0].off = true; tick(g);
  assert.ok(!crewAsleep(g));
});

test('a save made inside starts inside, also when the ship has turned', () => {
  const g = landed();
  Object.assign(g.s, offShip(g.ship.heading, { x: 0, z: -4.6 }));
  tick(g);
  const saved = readSave(JSON.parse(JSON.stringify(stateToSave(g))));
  assert.equal(saved.aboard, true);
  saved.buildings.push(newBuilding(saved.nextId++, 'solar', ...(() => { const p = offShip(g.ship.heading, { x: 0, z: 12 }); return [p.x, p.z] as const; })(), 0, 1));
  const again = makeGame(saved);
  assert.ok(isAboard(again));
  goOutside(again); tick(again);
  assert.equal(stateToSave(again).aboard, undefined);
});
