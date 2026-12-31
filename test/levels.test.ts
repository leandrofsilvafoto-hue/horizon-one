import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLD, BUILDINGS, DAY, GAIN, ITEMS, LEVELS, type BuildingKind } from '../src/data.ts';
import { canCharge, makeGame, others, rovers, stateToSave, type Game } from '../src/game.ts';
import { putIn, spotOf } from '../src/hands.ts';
import { bays, making, startJob, whyNot } from '../src/jobs.ts';
import { feed, feedAll, gainsOf, topLevel, upgradeOf } from '../src/levels.ts';
import { gridOf, powerList } from '../src/power.ts';
import { begin, buildProblem, catchUp, tick } from '../src/simulation.ts';
import { joinAll, levelOf, newBuilding, newState, readSave, stock, trayOf, type Building } from '../src/state.ts';

/** A finished base in a row, wired together, and a backpack with plenty of everything. */
function base(...kinds: BuildingKind[]): Game {
  const s = newState('helix');
  Object.assign(s, { savedAt: 1, power: 40, pack: stock(Object.fromEntries(ITEMS.map(k => [k, 500]))) });
  s.buildings = kinds.map((kind, i) => ({ ...newBuilding(s.nextId++, kind, 24 + i * 16, 4, 0, 1), charge: kind === 'battery' ? 60 : 0 }));
  s.cables = joinAll(s.buildings);
  const g = makeGame(s);
  begin(g);
  return g;
}
const of = (g: Game, kind: BuildingKind) => g.s.buildings.find(b => b.kind === kind)!;
/** Short waits are played, long ones pass with the game closed. */
const run = (g: Game, seconds: number) => {
  if (seconds > 60) for (let left = seconds; left > 0; left -= 30) { g.s.power = 40; for (const b of g.s.buildings) if (b.kind === 'battery') b.charge = 60; catchUp(g, Math.min(30, Math.max(5.1, left))); }
  else for (let i = 0; i < seconds * 60; i++) { g.s.oxygen = 1; g.s.power = 40; tick(g); }
};
const raise = (g: Game, b: Building) => { const u = upgradeOf(g, b)!; assert.ok(feedAll(g, b) > 0, `${b.kind}: ${u.problem}`); run(g, u.time + 1); };

test('a command center takes resources, improves itself, then the buildings around it', () => {
  const g = base('command', 'foundry'), c = of(g, 'command'), f = of(g, 'foundry');
  assert.equal(feed(g, f, 'ironBar'), 0);
  assert.equal(upgradeOf(g, f)!.problem, 'Improve the command center first');
  const cost = LEVELS.command![0].cost;
  assert.equal(feed(g, c, 'ironBar', 5), 5);
  assert.equal(g.s.pack.ironBar, 495);
  assert.equal(g.s.stores.ironBar, 0);
  run(g, 1);
  assert.equal(c.improving, undefined);
  assert.equal(feed(g, c, 'ironBar'), cost.ironBar! - 5);
  assert.equal(feed(g, c, 'silica'), 0);
  raise(g, c);
  assert.equal(levelOf(c), 2);
  raise(g, f);
  assert.equal(levelOf(f), 2);
  assert.equal(making('ironBar', 2).gives.ironBar, 6);
  trayOf(f).iron = 6;
  assert.equal(startJob(g, f.id, 'ironBar'), '');
  run(g, making('ironBar', 2).time + 1);
  assert.equal(f.tray!.ironBar, 6);
});

test('improving goes one at a time, needs power and reach, and survives a save', () => {
  const g = base('command', 'foundry', 'workshop', 'habitat', 'oxygen'), c = of(g, 'command');
  c.level = 2;
  assert.equal(upgradeOf(g, of(g, 'oxygen'))!.problem, 'Too far from the command center');
  feedAll(g, of(g, 'foundry'));
  feedAll(g, of(g, 'workshop'));
  run(g, 1);
  assert.deepEqual(g.s.buildings.filter(b => b.improving !== undefined).length, 1);
  assert.match(upgradeOf(g, of(g, 'workshop'))!.problem, /Waiting/);
  g.s.cables = [];
  const left = of(g, 'foundry').improving;
  run(g, 5);
  assert.equal(of(g, 'foundry').improving, left);
  const again = readSave(JSON.parse(JSON.stringify(stateToSave(g))));
  assert.equal(again.buildings.find(b => b.kind === 'foundry')!.improving, left);
  assert.equal(levelOf(again.buildings[0]), 2);
});

test('a depot has room for one, two, then three rovers, and its level unlocks equipment', () => {
  const g = base('depot', 'battery'), d = of(g, 'depot');
  assert.equal(whyNot(g, d, 'spare'), 'Needs the heavy rover');
  putIn(g, spotOf(g, { at: 'building', id: d.id })!, { ironBar: 100, glass: 40, powerCell: 20, titanBar: 20, circuit: 20 });
  assert.equal(startJob(g, d.id, 'rover'), '');
  run(g, making('rover').time + 1);
  assert.equal(rovers(g.s).length, 1);
  assert.match(whyNot(g, d, 'spare'), /bay/);
  assert.equal(whyNot(g, d, 'rack'), 'Needs a level 2 depot');
  d.level = 2;
  assert.equal(bays(g), 2);
  assert.equal(whyNot(g, d, 'rack'), '');
  assert.equal(startJob(g, d.id, 'spare'), '');
  assert.notEqual(startJob(g, d.id, 'spare'), '');
  run(g, making('spare', 2).time + 1);
  assert.equal(others(g.s).length, 1);
  assert.ok(whyNot(g, d, 'spare'));
  // The one you stand beside is the one you get into.
  const other = others(g.s)[0], first = g.s.rover!;
  g.s.x = other.x + 2.8; g.s.z = other.z;
  other.charge = 0.5;
  run(g, 0.1);
  const nearest = [...rovers(g.s)].sort((a, b) => Math.hypot(a.x - g.s.x, a.z - g.s.z) - Math.hypot(b.x - g.s.x, b.z - g.s.z))[0];
  assert.equal(g.s.rover, nearest);
  assert.deepEqual(new Set(rovers(g.s)), new Set([other, first]));
  assert.equal(canCharge(g, other), true);
  assert.equal(rovers(readSave(JSON.parse(JSON.stringify(stateToSave(g))))).length, 2);
});

test('a nuclear station needs a better command center, and runs by night', () => {
  const g = base('command');
  assert.equal(buildProblem(g, 'reactor'), 'Needs a level 2 command center');
  of(g, 'command').level = 2;
  assert.equal(buildProblem(g, 'reactor'), '');
  const h = base('reactor', 'solar', 'foundry');
  h.s.time = 0.75 * DAY;
  tick(h);
  assert.ok(gridOf(h, 0).net > BLD.reactor.power - 1);
  const list = powerList(h, 0, 0);
  assert.equal(list[0].name, BLD.reactor.name);
  assert.ok(Math.abs(list.reduce((n, u) => n + u.amount, 0) - gridOf(h, 0).net) < 1e-6);
  of(h, 'reactor').level = 3;
  tick(h);
  assert.ok(gridOf(h, 0).net > BLD.reactor.power * GAIN.reactor[2] - 1);
});

test('every level of every building gives something better', () => {
  for (const kind of BUILDINGS) for (let l = 1; l < topLevel(kind); l++) {
    const gains = gainsOf(kind, l as 1 | 2);
    assert.ok(gains.length, `${kind} ${l}`);
    for (const [what, now, next] of gains) assert.notEqual(now, next, `${kind} ${l}: ${what}`);
  }
});
