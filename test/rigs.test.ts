import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAIN, MINERALS, TUNE } from '../src/data.ts';
import { scan } from '../src/finding.ts';
import { makeGame, stateToSave } from '../src/game.ts';
import { spotOf, takeOut } from '../src/hands.ts';
import { distance } from '../src/maths.ts';
import { mines } from '../src/mines.ts';
import { begin, buildProblem, placingProblem, tick } from '../src/simulation.ts';
import { newBuilding, newState, readSave, stock } from '../src/state.ts';
import { leftIn, rigLevelFor, rigProblem, rigWorking, seams } from '../src/underground.ts';

/** A base with a rig on the first deposit of a kind, wired to its own reactor. */
const withRig = (kind = 'iron', level?: 2 | 3) => {
  const seam = seams.find(o => o.kind === kind)!, rig = newBuilding(1, 'rig', seam.x, seam.z, 0, 1), plant = newBuilding(2, 'reactor', seam.x + 30, seam.z, 0, 1);
  Object.assign(rig, { seam: seam.id, ore: 0, level });
  const g = makeGame({ ...newState('helix'), savedAt: 1, nextId: 3, buildings: [rig, plant], cables: [{ a: 1, b: 2 }], found: [seam.id] });
  begin(g);
  return { g, rig, seam };
};
const run = (g: ReturnType<typeof makeGame>, seconds: number) => { for (let i = 0; i < seconds * 60; i++) tick(g); };

test('every underground deposit has room for a rig, and there is something of everything', () => {
  assert.equal(seams.length, 18);
  assert.deepEqual([...new Set(seams.map(o => o.kind))].sort(), [...MINERALS].sort());
  const g = makeGame({ ...newState('helix'), savedAt: 1 });
  for (const o of seams) {
    assert.equal(placingProblem(g, 'rig', o, Math.atan2(-o.x, -o.z)), '', `${o.id}`);
    assert.ok(mines.every(m => distance(m, o) > 25), `${o.id} is on a mine`);
  }
});

test('only the ground scanner sees them, and a rig needs one', () => {
  const g = makeGame({ ...newState('helix'), savedAt: 1 }), o = seams[0];
  Object.assign(g.s, { x: o.x + 10, z: o.z });
  scan(g);
  assert.ok(!g.found.has(o.id));
  assert.match(buildProblem(g, 'rig'), /deep scan upgrade/);
  g.s.upgrades.scanner = true;
  g.pulse = null;
  scan(g);
  assert.ok(g.found.has(o.id));
  assert.equal(buildProblem(g, 'rig'), '');
  assert.ok(g.events.some(e => e.type === 'toast' && /Deep down: a large deposit of iron/.test(e.text)));
});

test('a rig digs on its own, fills its bin, stops, and gives its ore when asked', () => {
  const { g, rig, seam } = withRig();
  g.s.x = 5; g.s.z = 9;
  run(g, 61);
  assert.ok(rigWorking(g, rig));
  assert.equal(rig.ore, Math.floor(61 / GAIN.dig[0]));
  assert.equal(leftIn(g.s, seam), seam.full - rig.ore!);
  rig.ore = GAIN.bin[0];
  run(g, 10);
  assert.equal(rig.ore, GAIN.bin[0]);
  assert.equal(rigProblem(g, rig), 'The ore bin is full');
  Object.assign(g.s, { x: seam.x + 6, z: seam.z });
  run(g, 0.1);
  assert.equal(g.s.pack.iron, 0);
  takeOut(g, spotOf(g, { at: 'building', id: rig.id })!, { iron: 14 });
  assert.equal(g.s.pack.iron, 14);
  assert.equal(g.s.mined.iron, 0, 'skill only comes from digging yourself');
  const again = readSave(JSON.parse(JSON.stringify(stateToSave(g))));
  assert.equal(again.buildings[0].ore, rig.ore);
  assert.equal(leftIn(again, seam), leftIn(g.s, seam));
});

test('without power it stands still, and hard minerals need a better rig', () => {
  const { g, rig } = withRig();
  g.s.cables = [];
  run(g, 45);
  assert.equal(rig.ore, 0);
  assert.equal(rigLevelFor('lithium'), 1);
  const hard = withRig('titan');
  assert.match(rigProblem(hard.g, hard.rig), /level 2 rig/);
  assert.equal(rigProblem(withRig('titan', 2).g, withRig('titan', 2).rig), '');
  assert.match(rigProblem(withRig('iridium', 2).g, withRig('iridium', 2).rig), /level 3 rig/);
});

test('the crew empties the bins', () => {
  const { g, rig } = withRig();
  const home = newBuilding(3, 'habitat', rig.x + 60, rig.z, 0, 1);
  g.s.buildings.push(home); g.s.cables.push({ a: 2, b: 3 }); g.s.nextId = 4; g.s.crew = 4; g.s.stores = stock({ meals: 50 }); g.s.step = 'home';
  rig.ore = 40;
  run(g, TUNE.crewGatherEvery + 1);
  assert.ok(g.s.stores.iron >= 10, String(g.s.stores.iron));
});
