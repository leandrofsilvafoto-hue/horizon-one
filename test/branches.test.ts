import assert from 'node:assert/strict';
import test from 'node:test';
import { FAMILIES, branchesOf, family, partWith, partsOf, standing } from '../src/branches.ts';
import { BUILDINGS } from '../src/data.ts';
import { makeGame } from '../src/game.ts';
import { makesAt, startJob } from '../src/jobs.ts';
import { joinAll, newBuilding, newState, stock } from '../src/state.ts';

test('every building stands under one heading, and everything it makes in one part', () => {
  assert.deepEqual(FAMILIES.flatMap(f => f.kinds).sort(), [...BUILDINGS].sort());
  for (const kind of BUILDINGS) for (const id of makesAt(kind)) {
    const part = partWith(kind, id);
    assert.ok(part, `${id} has no place in the menu of the ${kind}`);
    assert.equal(partsOf(kind).filter(p => p.things.some(t => family(t).includes(id))).length, 1, id);
  }
});

test('the add-ons of a vehicle grow out of it, and show how they stand', () => {
  const g = makeGame(newState('helix')), b = newBuilding(1, 'depot', 20, 20, 0, 1), vehicles = partsOf('depot')[0];
  g.s.buildings = [b]; g.s.cables = joinAll(g.s.buildings);
  assert.ok(['rover', 'arm', 'core', 'rack', 'cell', 'spare'].every(id => branchesOf(g, b, vehicles, 'rover').some(n => n.id === id)));
  assert.deepEqual(branchesOf(g, b, vehicles, 'core'), branchesOf(g, b, vehicles, 'rover'), 'an add-on shows the tree of its vehicle');
  assert.equal(standing(g, b, 'arm').state, 'shut');
  assert.equal(standing(g, b, 'light').state, 'shut', 'it is made at the workshop');
  assert.equal(standing(g, b, 'rover').state, 'open');
  b.tray = stock({ ironBar: 99, glass: 99, circuit: 99, powerCell: 99, copper: 99, titanBar: 99 });
  assert.equal(standing(g, b, 'rover').state, 'ready');
  assert.equal(startJob(g, 1, 'rover'), '');
  assert.notEqual(standing(g, b, 'rover').state, 'ready');
  b.jobs = []; g.s.upgrades.rover = true;
  assert.deepEqual([standing(g, b, 'rover').state, standing(g, b, 'arm').state, standing(g, b, 'rack').note], ['have', 'ready', 'Level 2 depot']);
});
