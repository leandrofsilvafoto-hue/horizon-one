import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SLOTS, UPG } from '../src/data.ts';
import { drillReach, handTool, makeGame } from '../src/game.ts';
import { distance } from '../src/maths.ts';
import { begin, tick } from '../src/simulation.ts';
import { newState } from '../src/state.ts';

const beside = (far: number, upgrades = {}) => {
  const g = makeGame({ ...newState('helix'), savedAt: 1, upgrades });
  begin(g);
  const d = g.deposits.find(d => d.kind === 'iron' && d.mine === undefined)!;
  g.s.x = d.x - far; g.s.z = d.z;
  return { g, d };
};
const hold = (g: ReturnType<typeof makeGame>, seconds: number) => { g.input = { x: 0, z: 0, mine: true }; for (let i = 0; i < seconds * 60; i++) tick(g); };

test('you land with a drill, and the pulse cutter takes its place', () => {
  const { g } = beside(3);
  assert.equal(SLOTS.tool.name, 'Hand drill');
  assert.equal(UPG.drill.name, 'Pulse cutter');
  assert.equal(handTool(g.s), 'drill');
  g.s.upgrades.drill = true;
  assert.equal(handTool(g.s), 'cutter');
});

test('whoever drills steps up until the bit touches the rock', () => {
  const { g, d } = beside(3.6);
  hold(g, 2);
  assert.ok(g.mining && g.target === d);
  assert.ok(distance(g.s, d) < drillReach(d) + 0.1, `${distance(g.s, d)} m away`);
  assert.ok(distance(g.s, d) > drillReach(d) - 0.1, 'and no closer');
});

test('nobody is pushed away from a rock, and the cutter works from where you stand', () => {
  const near = beside(1.7), cut = beside(3.4, { drill: true });
  hold(near.g, 1); hold(cut.g, 1);
  assert.ok(Math.abs(distance(near.g.s, near.d) - 1.7) < 0.05);
  assert.ok(Math.abs(distance(cut.g.s, cut.d) - 3.4) < 0.05);
});
