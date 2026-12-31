import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAIN } from '../src/data.ts';
import { makeGame, stateToSave, total } from '../src/game.ts';
import { spotOf, takeOut } from '../src/hands.ts';
import { distance } from '../src/maths.ts';
import { mines } from '../src/mines.ts';
import { depositSpots } from '../src/planet.ts';
import { begin, blocked, buildProblem, placingProblem, tick } from '../src/simulation.ts';
import { newBuilding, newState, readSave } from '../src/state.ts';
import { rigWorking, seams, spotsFor } from '../src/underground.ts';
import { fields, lava } from '../src/vents.ts';

const landed = (more = {}) => { const g = makeGame({ ...newState('helix'), savedAt: 1, ...more }); begin(g); return g; };
const run = (g: ReturnType<typeof landed>, seconds: number) => { for (let i = 0; i < seconds * 60; i++) tick(g); };

test('the fields lie clear of everything else, and each vent has room for a collector', () => {
  const g = landed();
  for (const f of fields) {
    const kind = f.kind === 'ice' ? 'well' : 'collector';
    for (const o of [...mines, ...seams, ...depositSpots.filter(d => !d.bare)]) assert.ok(distance(o, f) > f.radius + 3, `field ${f.id} and ${JSON.stringify(o)}`);
    for (const v of f.vents) assert.equal(placingProblem(g, kind, v, Math.atan2(-v.x, -v.z)), '', `vent ${v.id}`);
    for (const a of f.vents) for (const b of f.vents) assert.ok(a === b || distance(a, b) > 8.4, `${a.id} and ${b.id}`);
  }
  assert.equal(new Set([...spotsFor('collector'), ...spotsFor('well')].map(v => v.id)).size, 43);
});

test('you find a field by its vapour, and can then build a collector', () => {
  const g = landed(), f = fields[1];
  assert.match(buildProblem(landed({ x: 300, z: 0, found: [] }), 'collector'), /Find a thermal field/);
  Object.assign(g.s, { x: f.x + f.radius + 50, z: f.z });
  run(g, 1);
  assert.ok(f.vents.every(v => g.found.has(v.id)));
  assert.equal(buildProblem(g, 'collector'), '');
  assert.match(buildProblem(landed({ x: 300, z: 0, found: [] }), 'well'), /frozen spring/);
});

test('collectors gather organics on warm vents and water on frozen springs, and never run out', () => {
  const [warm, cold] = [fields[1].vents[0], fields[4].vents[0]], a = { ...newBuilding(1, 'collector', warm.x, warm.z, 0, 1), seam: warm.id, ore: 0 }, b = { ...newBuilding(2, 'well', cold.x, cold.z, 0, 1), seam: cold.id, ore: 0 };
  const g = landed({ nextId: 4, buildings: [a, b, newBuilding(3, 'reactor', 200, 200, 0, 1)], cables: [{ a: 1, b: 3 }, { a: 2, b: 3 }] }), [p, q] = g.s.buildings;
  run(g, 121);
  assert.ok(rigWorking(g, p));
  assert.equal(p.ore, Math.floor(121 / GAIN.skim[0]));
  assert.ok(q.ore! > p.ore!);
  q.ore = 50;
  Object.assign(g.s, { x: cold.x + 5, z: cold.z });
  run(g, 0.1);
  assert.deepEqual([g.use?.building, total(g.s.pack)], [2, 0], 'nothing moves by itself');
  assert.equal(takeOut(g, spotOf(g, { at: 'building', id: 2 })!), 20, 'as much as fits');
  assert.deepEqual([g.s.pack.water, q.ore], [20, 30]);
  assert.equal(readSave(JSON.parse(JSON.stringify(stateToSave(g)))).buildings[1].ore, q.ore);
  assert.equal(g.s.seams, undefined);
});

test('nobody walks or drives through lava', () => {
  const g = landed();
  assert.ok(lava.length > 3);
  for (const l of lava) { assert.ok(blocked(g, { x: l.x + 0.5, z: l.z }, 0.5, true)); assert.ok(blocked(g, { x: l.x + l.r + 1, z: l.z }, 1.9, false)); }
});
