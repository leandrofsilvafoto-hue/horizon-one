import assert from 'node:assert/strict';
import test from 'node:test';
import { layOut, tree, type TreeNode } from '../src/tree.ts';

const node = (id: string, needs?: string, col?: number): TreeNode => ({ id, name: id, note: '', state: 'open', needs, col });

test('a tree gives every node a place of its own, to the right of what it grows from', () => {
  const nodes = [node('rover'), node('arm', 'rover'), node('core', 'arm'), node('laser', 'arm'), node('rack', 'rover'), node('cell', 'rover', 3), node('light')], { spots, cols, rows } = layOut(nodes);
  assert.equal(spots.length, nodes.length);
  assert.equal(new Set(spots.map(s => `${s.col},${s.row}`)).size, nodes.length);
  for (const s of spots) assert.ok(!s.from || s.col > s.from.col);
  const at = Object.fromEntries(spots.map(s => [s.node.id, [s.col, s.row]]));
  assert.deepEqual(at, { rover: [0, 0], arm: [1, 0], core: [2, 0], laser: [2, 1], rack: [1, 2], cell: [3, 3], light: [0, 4] });
  assert.deepEqual([cols, rows], [4, 5]);
});

test('things of a later column share a line when there is room', () => {
  const { spots, rows } = layOut([node('pistol', undefined, 0), node('shotgun', undefined, 0), node('rifle', undefined, 1), node('plasma', undefined, 2)]);
  assert.deepEqual([spots.map(s => s.row), rows], [[0, 1, 1, 1], 2]);
});

test('a node whose parent is not shown still shows', () => assert.equal(layOut([node('core', 'arm')]).spots.length, 1));

test('a line is lit once you have what it grows from', () => {
  assert.match(tree([{ ...node('a'), state: 'have' }, node('b', 'a')], 'b'), /class="lit"/);
  assert.doesNotMatch(tree([node('a'), node('b', 'a')], 'b'), /class="lit"/);
});
