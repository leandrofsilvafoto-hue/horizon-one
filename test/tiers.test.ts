import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIG, ITEMS, LEVELS, MINERALS, UPG, type BuildingKind, type DepositKind, type UpgradeId } from '../src/data.ts';
import { digProblem, makeGame, unitTime } from '../src/game.ts';
import { pressAction, tick } from '../src/simulation.ts';
import { newLearned } from '../src/skills.ts';
import { newState, readSave, stock } from '../src/state.ts';

/** On foot beside a deposit of this kind, with this equipment. */
const at = (kind: DepositKind, tools: UpgradeId[] = []) => {
  const g = makeGame({ ...newState('helix'), savedAt: 1 }), d = g.deposits.find(d => d.kind === kind)!;
  Object.assign(g.s, { x: d.x - 2.2, z: d.z, upgrades: Object.fromEntries(tools.map(t => [t, true])) });
  g.s.skills = newLearned();
  tick(g);
  return g;
};
const digs = (g: ReturnType<typeof at>, kind: DepositKind) => { g.input.mine = true; for (let i = 0; i < 180; i++) tick(g); return g.s.pack[kind] > 0; };

test('each mineral gives way to its own tool, and only to that', () => {
  assert.ok(digs(at('iron'), 'iron'));
  assert.ok(!digs(at('lithium'), 'lithium'));
  assert.equal(digProblem(at('lithium'), 'lithium'), 'Needs the pulse cutter');
  assert.ok(digs(at('lithium', ['drill']), 'lithium'));
  assert.equal(digProblem(at('titan', ['drill']), 'titan'), 'Needs the rover drill arm');
  assert.equal(digProblem(at('titan', ['drill', 'arm']), 'titan'), 'Too hard by hand. Use the rover');
  assert.ok(digs(at('titan', ['drill', 'arm', 'core']), 'titan'));
  const g = at('uranium', ['drill', 'arm']);
  pressAction(g);
  assert.ok(g.events.some(e => e.type === 'toast' && /core drill/.test(e.text)), JSON.stringify(g.events));
});

test('the rarest also need a skill, and each step of mining makes you faster', () => {
  const learn = (g: ReturnType<typeof at>, ...has: string[]) => { g.s.skills!.has = has; return g; };
  assert.equal(digProblem(at('iridium', ['core']), 'iridium'), 'Needs the skill Hard metal');
  assert.ok(digs(learn(at('iridium', ['core']), 'steady', 'hotRock', 'hardMetal'), 'iridium'));
  const g = at('iron'), slow = unitTime(g);
  assert.ok(Math.abs(slow / unitTime(learn(g, 'steady')) - 1.1) < 1e-9);
});

test('better minerals open better buildings, and a tool never needs what only it can dig', () => {
  for (const [kind, [two, three]] of Object.entries(LEVELS) as [BuildingKind, [{ cost: Record<string, number> }, { cost: Record<string, number> }]][]) {
    assert.ok(two.cost.powerCell || two.cost.uranium, kind + ' 2');
    assert.ok(!two.cost.iridium && three.cost.iridium, kind + ' 3');
  }
  const madeOf: Partial<Record<DepositKind, string>> = { titan: 'titanBar', lithium: 'powerCell' };
  for (const k of MINERALS) if (DIG[k].hand) for (const tool of [DIG[k].hand!, DIG[k].rover]) if (tool !== 'core' || k === 'uranium' || k === 'iridium') assert.ok(!UPG[tool].cost[madeOf[k] as 'titanBar' ?? k], `${tool} needs ${k}`);
});

test('a save from before the rare minerals loads, with room for them', () => {
  const s = structuredClone(newState('helix')) as any;
  s.version = 5;
  s.buildings = [{ id: 1, kind: 'habitat', x: 30, z: 30, angle: 0, built: 1, charge: 0, jobs: [], fed: stock(), chests: { locker: stock({ iron: 3 }) } }];
  s.nextId = 2;
  s.upgrades = { rover: true };
  s.rover = { x: 20, z: 0, heading: 0, charge: 1, cargo: stock() };
  s.others = [{ x: 30, z: 0, heading: 0, charge: 1, cargo: stock() }];
  for (const m of [s.stores, s.pack, s.mined, s.made, s.rover.cargo, s.others[0].cargo, s.buildings[0].fed, s.buildings[0].chests.locker]) { delete m.uranium; delete m.iridium; }
  const now = readSave(s);
  assert.ok(ITEMS.every(k => Number.isFinite(now.buildings[0].chests!.locker[k]) && Number.isFinite(now.others![0].cargo[k])));
  assert.equal(now.buildings[0].chests!.locker.iron, 3);
});
