import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crags } from '../src/crags.ts';
import { makeGame, me, type Game } from '../src/game.ts';
import { BUILD_REACH, HALF, distance, near } from '../src/maths.ts';
import { MINES_MOVED, isBelow, mineAt, mines } from '../src/mines.ts';
import { CELLS, cornerAt, depositSpots, groundAt } from '../src/planet.ts';
import { homeward, newCourse } from '../src/round.ts';
import { pressSecond, tick } from '../src/simulation.ts';
import { newState, readSave, stock, type State } from '../src/state.ts';
import { seams } from '../src/underground.ts';
import { fields } from '../src/vents.ts';

const HOME = { x: 0, z: 0 };
const start = (more: Partial<State> = {}): Game => makeGame({ ...newState('helix'), savedAt: 1, step: 'home', ...more });

test('distances and directions take the short way round', () => {
  const a = { x: HALF - 10, z: 5 }, b = { x: -HALF + 10, z: 5 };
  assert.equal(distance(a, b), 20);
  assert.deepEqual(near(a, b), { x: HALF + 10, z: 5 });
  assert.deepEqual(near(b, a), { x: -HALF - 10, z: 5 });
  assert.ok(mines.every(m => distance({ x: m.middle, z: -40 }, HOME) > 3000), 'a mine is never close to anything on the surface');
});

test('the ground joins up with itself, and has no holes', () => {
  for (let v = -HALF; v <= HALF; v += 7.3) for (const off of [-3, 0, 2.2]) {
    assert.ok(Math.abs(groundAt(HALF + off, v) - groundAt(-HALF + off, v)) < 1e-6);
    assert.ok(Math.abs(groundAt(v, HALF + off) - groundAt(v, -HALF + off)) < 1e-6);
  }
  let steepest = 0;
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) steepest = Math.max(steepest, Math.abs(cornerAt(i + 1, j) - cornerAt(i, j)), Math.abs(cornerAt(i, j + 1) - cornerAt(i, j)));
  assert.ok(steepest < 16, `${steepest} m between two corners`); // no wall either, also not across the join
});

test('the ground under existing bases has not moved', () => {
  let sum = 0;
  for (let x = -330; x <= 330; x += 15) for (let z = -330; z <= 330; z += 15) if (Math.hypot(x, z) < 335) sum += groundAt(x + 1, z + 2) * (1 + (x * 7 + z * 3) % 11);
  assert.equal(sum.toFixed(1), GROUND);
});
const GROUND = '7699.6';

test('fields, mines and underground deposits are never in sight across the join', () => {
  for (const o of [...fields, ...mines, ...seams]) assert.ok(Math.hypot(o.x, o.z) < BUILD_REACH + 10);
  for (const o of [...crags, ...depositSpots.filter(d => d.mine === undefined)]) assert.ok(Math.max(Math.abs(o.x), Math.abs(o.z)) < HALF - 10);
});

/** Keep the stick pushed straight ahead until back at the base. Returns the metres it took, or null. */
function straight(g: Game, heading: number, most: number): { metres: number; laps: number } | null {
  const course = newCourse();
  let metres = 0, laps = 0, before = { ...me(g) };
  for (let ticks = 0, held = 0, side = 1.4, still = 0; metres < most && ticks < 60 * 1200; ticks++) {
    // Nose against a rock: steer around it, as anybody would.
    const aside = held > 30 ? side : 0;
    g.input = { x: Math.sin(heading + aside), z: Math.cos(heading + aside), mine: false };
    g.s.oxygen = 1;
    if (g.s.rover) g.s.rover.charge = 1;
    tick(g);
    heading += homeward(course, me(g), heading);
    const step = distance(before, me(g));
    held = step < 0.02 ? held + 1 : aside && held < 200 ? held + 1 : 0;
    still = step < 0.02 ? still + 1 : 0;
    if (still === 180) { still = 0; side = side > 0 ? -2.2 : 1.4; held = 31; } // caught in a corner: back out the other way
    if (!held) side = 1.4;
    metres += step;
    before = { ...me(g) };
    laps += g.events.filter(e => e.type === 'round').length;
    g.events.length = 0;
    if (metres > 1500 && distance(me(g), HOME) < 60) return { metres, laps };
  }
  return null;
}
for (let k = 0; k < 16; k++) test(`driving straight out at ${Math.round(k * 22.5 + 4)} degrees leads back to the base`, () => {
  const a = (k * 22.5 + 4) * Math.PI / 180, at = { x: Math.sin(a) * 50, z: Math.cos(a) * 50 };
  const g = start({ ...at, inRover: true, rover: { ...at, heading: a, charge: 1, cargo: stock() } }), trip = straight(g, a, 4600);
  assert.ok(trip, `ended ${Math.round(distance(me(g), HOME))} m away`);
  assert.ok(trip.laps > 0, 'and it went round the planet');
});

test('on foot too, and short ways are never bent', () => {
  assert.ok(straight(start({ x: 40, z: 5 }), 1.5, 3200));
  const course = newCourse();
  let turned = 0;
  for (let i = 0; i < 350; i++) turned += Math.abs(homeward(course, { x: 100 + i, z: 300 }, Math.PI / 2));
  assert.equal(turned, 0);
});

test('a rover left on the other side of the join can still be boarded', () => {
  const g = start({ x: -HALF + 2, z: 700, rover: { x: HALF - 2, z: 700, heading: 0, charge: 1, cargo: stock() } });
  tick(g);
  assert.ok(g.canBoard);
  pressSecond(g);
  tick(g);
  assert.ok(g.s.inRover && distance(g.s, g.s.rover!) < 0.1);
});

test('an older save from inside a mine wakes up in the same mine', () => {
  const { world, ...old } = newState('helix'), m = mines[2], s = readSave({ ...old, savedAt: 1, x: m.middle - MINES_MOVED + 1, z: -10 });
  assert.equal(world, 2);
  assert.ok(isBelow(s));
  assert.equal(mineAt(s), m);
  assert.equal(readSave(structuredClone(s)).x, s.x, 'and only once');
  assert.equal(readSave({ ...newState('helix'), savedAt: 1, x: 900 }).x, 900);
});
