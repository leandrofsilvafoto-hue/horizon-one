import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeGame, total } from '../src/game.ts';
import { depositSpots } from '../src/planet.ts';
import { begin, pressAction, startPlacing, tick } from '../src/simulation.ts';
import { SAVE_VERSION, SaveError, newState, readSave } from '../src/state.ts';

const prototypeSave = {
  v: 1, fac: 'vanta', store: { iron: 5, silica: 6, ice: 7, titan: 8 }, pack: { iron: 1, silica: 0, ice: 0, titan: 0 }, got: { iron: 90, silica: 60, ice: 30, titan: 12 },
  x: 12, z: 14, ry: 1, o2: 0.8, power: 44, time: 900, b: [{ k: 'solar', x: 14, z: -8, r: 0.5 }, { k: 'depot', x: -18, z: 4, r: 1 }],
  up: { rover: 1, arm: 1 }, rover: { x: -9, z: 12, ry: 2, charge: 0.5, cargo: { iron: 0, silica: 0, ice: 0, titan: 3 } }, nodes: { 0: [3], 4: [0.12] }, step: 9, crew: 0, zero: 0, saved: 1767000000000,
};

test('a save from the prototype loads', () => {
  const s = readSave(prototypeSave);
  assert.equal(s.version, SAVE_VERSION);
  assert.equal(s.corp, 'vanta');
  assert.deepEqual(s.stores, prototypeSave.store);
  assert.equal(s.buildings[1].kind, 'depot');
  assert.equal(s.rover?.cargo.titan, 3);
  const g = makeGame(s);
  assert.equal(g.deposits[0].amount, 3);
  begin(g);
  for (let i = 0; i < 600; i++) tick(g);
  assert.equal(g.s.step, 9);
});

test('damaged, foreign and newer saves are refused', () => {
  const good = newState('kestrel');
  for (const bad of [null, 5, {}, { v: 1 }, { version: 2 }, { ...good, corp: 'toString' }, { ...good, power: 'lots' }, { ...good, step: 99 }, { ...good, buildings: [{ kind: 'casino', x: 0, z: 0, angle: 0, built: 1 }] }])
    assert.throws(() => readSave(bad), SaveError);
  assert.throws(() => readSave({ ...good, version: SAVE_VERSION + 1 }), /newer version/);
  assert.deepEqual(readSave(good), good);
});

test('running out of oxygen costs the cargo and nothing else', () => {
  const g = makeGame({ ...newState('kestrel'), savedAt: 1, x: 150, z: 0, oxygen: 0.01 });
  g.s.pack.iron = 9;
  g.s.stores.iron = 20;
  begin(g);
  for (let i = 0; i < 60 * 5; i++) tick(g);
  assert.equal(total(g.s.pack), 0);
  assert.equal(g.s.stores.iron, 20);
  assert.deepEqual([g.s.x, g.s.z], [5, 9]);
  assert.equal(g.s.oxygen, 1);
});

test('buildings cannot be placed on the lander, and cost nothing when refused', () => {
  const g = makeGame({ ...newState('kestrel'), savedAt: 1, x: 0, z: 6, heading: Math.PI });
  g.s.stores.iron = g.s.stores.silica = 6;
  startPlacing(g, 'solar');
  pressAction(g);
  assert.equal(g.s.buildings.length, 0);
  assert.equal(g.s.stores.iron, 6);
});

test('the deposits are where old saves expect them', () => {
  // If this fails, the random sequence in planet.ts changed and every existing save is broken.
  assert.equal(depositSpots.length, FINGERPRINT.count);
  assert.equal(depositSpots.reduce((n, d) => n + d.x * (d.id + 1) + d.z, 0).toFixed(3), FINGERPRINT.sum);
});
const FINGERPRINT = { count: 328, sum: '-877212.880' };

test('every building opens, but one gives way to a closer deposit', () => {
  const d = depositSpots.find(d => d.kind === 'iron')!, base = { ...newState('helix'), savedAt: 1, z: d.z };
  const solar = (x: number) => ({ kind: 'solar' as const, x, z: d.z, angle: 0, built: 1 });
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
