import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance } from '../src/maths.ts';
import { MINERALS, PACE, TUNE } from '../src/data.ts';
import { scan, trace } from '../src/finding.ts';
import { makeGame, nearestDeposit, stateToSave } from '../src/game.ts';
import { depositSpots } from '../src/planet.ts';
import { begin, tick } from '../src/simulation.ts';
import { newBuilding, newState, readSave } from '../src/state.ts';
import { currentStep, lookingFor } from '../src/story.ts';

const landed = () => { const g = makeGame({ ...newState('helix'), savedAt: 1 }); begin(g); return g; };
const run = (g: ReturnType<typeof landed>, seconds: number) => { for (let i = 0; i < seconds * 60; i++) tick(g); };

test('minerals are scarce, but there is enough of each to finish', () => {
  const real = depositSpots.filter(d => !d.bare && d.mine === undefined && distance(d, { x: 0, z: 0 }) < 340), NEED = { iron: 245, silica: 125, ice: 20, copper: 35, lithium: 15, titan: 24, uranium: 34, iridium: 53, stone: 0, sand: 0 };
  assert.ok(real.length < 140, String(real.length));
  assert.ok(depositSpots.filter(d => d.id >= 4000).length > 180, 'and rich fields far away');
  for (const k of MINERALS) assert.ok(real.filter(d => d.kind === k).reduce((n, d) => n + d.full * PACE.fuller, 0) > NEED[k] * (k === 'iridium' ? 0.9 : 1.2), k);
});

test('a deposit shows up when you come near or scan, and stays known through a save', () => {
  const g = landed();
  run(g, 1);
  assert.ok(nearestDeposit(g, 'iron'), 'the first iron is in sight');
  assert.equal(nearestDeposit(g, 'titan'), null);
  g.s.step = 'titan';
  assert.equal(currentStep(g.s).where(g), null);
  assert.equal(lookingFor(g), 'titan');
  const t = trace(g, 'titan')!;
  scan(g);
  assert.ok(g.events.some(e => e.type === 'toast' && /Faint trace of titanium to the /.test(e.text)));
  assert.deepEqual(scan(g), [], 'a second scan has to wait');
  g.s.x = t.x + TUNE.scan.foot - 5; g.s.z = t.z;
  g.pulse = null;
  assert.ok(scan(g).some(d => d.id === t.id));
  assert.equal(lookingFor(g), null);
  const again = makeGame(readSave(JSON.parse(JSON.stringify(stateToSave(g)))));
  assert.deepEqual([...again.found].sort(), [...g.found].sort());
});

test('an older save knows the deposits around its base', () => {
  const far = depositSpots.find(d => !d.bare && Math.hypot(d.x, d.z) > 200)!, { found, ...old } = newState('kestrel');
  const g = makeGame(readSave({ ...old, savedAt: 1, nextId: 2, buildings: [newBuilding(1, 'solar', far.x + 20, far.z, 0, 1)] }));
  assert.ok(g.found.has(far.id));
  assert.ok(g.found.has(0));
  assert.ok(g.found.size < 100);
});

test('deposits fill up again, slowly', () => {
  const g = landed(), d = g.deposits.find(d => Math.hypot(d.x, d.z) > 100)!;
  d.amount = 0;
  run(g, 60);
  assert.ok(d.amount > 0 && d.amount < 0.5, String(d.amount));
});
