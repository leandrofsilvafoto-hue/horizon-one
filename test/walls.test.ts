import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CREW, DAY, ITEMS, TUNE, type BuildingKind } from '../src/data.ts';
import { gunRange, inField, postText, runPosts } from '../src/defenses.ts';
import { makeGame, stateToSave, total, type Game } from '../src/game.ts';
import { carriers, putIn, spotOf } from '../src/hands.ts';
import { distance, type Point } from '../src/maths.ts';
import { crewOf, doingOf, giveOrder } from '../src/people.ts';
import { isPowered, uses } from '../src/power.ts';
import { routeTo } from '../src/route.ts';
import { roadProblem } from '../src/roads.ts';
import { aimWall, begin, catchUp, pressAction, pressSecond, startPlacing, startWalls, tick, undoWall, wallFrom } from '../src/simulation.ts';
import { OUTER, SHIP, newBuilding, newState, readSave, stock, type Building, type State, type Wall } from '../src/state.ts';
import { SHOULDER, clearWay, type Mark } from '../src/weapons.ts';
import { groundAt } from '../src/planet.ts';
import { WALLS, crossing, isMarked, isSolid, joined, layWall, makeGate, openness, planWall, raise, raiseProblem, stopsShots, takeWall, wallCost, wallLength, wallsOf } from '../src/walls.ts';
import { broken, harmOf, repairCost, repairProblem, repairTime, startRepair, strike, things } from '../src/wear.ts';

function base(kinds: BuildingKind[] = [], more: Partial<State> = {}): Game {
  const all: BuildingKind[] = ['habitat', 'oxygen', ...kinds, 'reactor'];
  const buildings = all.map((k, i) => ({ ...newBuilding(i + 1, k, 24 + i * 17, 6, 0, 1), ...(k === 'habitat' ? { tray: stock({ meals: 60, water: 60 }) } : {}) }));
  const g = makeGame({ ...newState('helix'), savedAt: 1, step: 'home', crew: 4, called: true, x: 0, z: -30, buildings, nextId: 30, cables: all.map((_, i) => ({ a: i, b: i + 1 })), ...more });
  begin(g);
  g.deposits.length = 0; // nothing in the way of the walls
  tick(g);
  return g;
}
const run = (g: Game, seconds: number) => { for (let i = 0; i < seconds * 60; i++) { g.s.oxygen = 1; tick(g); } };
const p = (x: number, z: number): Point => ({ x, z });
/** A stretch of finished wall, straight into the list. */
const wall = (g: Game, a: Point, b: Point, more: Partial<Wall> = {}): Wall => { const w: Wall = { id: g.s.nextId++, a, b, built: 1, ...more }; (g.s.walls ??= []).push(w); return w; };
const ok = (r: number[] | string): number[] => { assert.notEqual(typeof r, 'string', String(r)); return r as number[]; };

test('a long stretch is cut into pieces that meet exactly, and marked out for nothing', () => {
  const g = base(), before = total(g.s.stores), ids = ok(layWall(g, p(-40, -40), p(20, -40))), all = wallsOf(g.s);
  assert.equal(ids.length, all.length);
  assert.ok(all.every(w => wallLength(w) <= WALLS.longest + 0.01 && isMarked(w)));
  for (let i = 1; i < all.length; i++) assert.ok(distance(all[i - 1].b, all[i].a) < 1e-6);
  assert.equal(total(g.s.stores), before);
  assert.match(layWall(g, p(-3, -3), p(12, 30)) as string, /ship/);
  assert.match(layWall(g, p(20, 6), p(60, 6)) as string, /building|door/);
  assert.match(layWall(g, p(-12, -50), p(-12, -30)) as string, /Crosses/);
  ok(layWall(g, p(-20, -40), p(-20, -60))); // from the middle of one is fine
});

test('where a road runs through, a gate comes by itself, and a road may only cross at a gate', () => {
  const g = base();
  g.s.roads.push({ id: 900, a: { x: 0, z: -12 }, b: { x: 0, z: -42 }, c: { x: 0, z: -27 } } as State['roads'][0]);
  const { pieces, problem } = planWall(g, p(-30, -34), p(30, -34));
  assert.equal(problem, '');
  assert.equal(pieces.filter(o => o.gate).length, 1);
  const gate = pieces.find(o => o.gate)!;
  assert.ok(Math.min(gate.a.x, gate.b.x) < -3 && Math.max(gate.a.x, gate.b.x) > 3);
  wall(g, p(-40, -60), p(40, -60));
  assert.match(roadProblem(g, { a: { x: 0, z: -42 }, b: { x: 0, z: -70 }, c: { x: 0, z: -56 } } as never), /wall/);
});

test('materials go in by hand, what is left over goes to the next pieces, and then it builds itself', () => {
  const g = base(), ids = ok(layWall(g, p(-40, -40), p(20, -40))), all = wallsOf(g.s), needs = all.reduce((n, w) => n + wallCost(w).ironBar!, 0);
  Object.assign(g.s, { x: all[0].a.x, z: -37 });
  tick(g);
  assert.deepEqual(g.use, { kind: 'wall', wall: ids[0] });
  g.s.pack.ironBar = needs;
  putIn(g, spotOf(g, { at: 'wall', id: ids[0] })!);
  assert.equal(carriers(g)[0].things().ironBar, 0);
  run(g, 1);
  assert.ok(all.every(w => !w.fed && w.built > 0));
  catchUp(g, 3600);
  assert.ok(all.every(w => w.built === 1));
  assert.equal(readSave(JSON.parse(JSON.stringify(stateToSave(g)))).walls!.length, all.length);
});

test('a fence is raised to stone and then to armour, all joined pieces at once, and nothing is lost when it is taken down', () => {
  const g = base(), a = wall(g, p(-30, -40), p(-10, -40)), b = wall(g, p(-10, -40), p(10, -40)), far = wall(g, p(-30, -70), p(-10, -70));
  assert.deepEqual(new Set(joined(g.s, a)), new Set([a, b]));
  assert.equal(raise(g, a, true), 2);
  assert.equal(far.fed, undefined);
  for (const level of [2, 3]) {
    if (level === 3) raise(g, a, true);
    for (const w of [a, b]) Object.assign(w.fed!, stock({ stone: 99, sand: 99, titanBar: 99 }));
    catchUp(g, 3 * 3600);
    assert.deepEqual([a.level, b.level, a.improving], [level, level, undefined]);
  }
  const cost = wallCost(a), was = { ...g.s.stores };
  takeWall(g, a.id);
  for (const k of ITEMS) assert.equal(g.s.stores[k] - was[k], cost[k] ?? 0, k);
});

test('a wall stops the commander, and its gate opens and closes by itself', () => {
  const g = base([], { x: -30, z: -36 }), w = wall(g, p(-50, -40), p(10, -40));
  const walk = (seconds: number, z: number) => { for (let i = 0; i < seconds * 60; i++) { g.s.oxygen = 1; g.input = { x: 0, z, mine: false }; tick(g); } g.input = { x: 0, z: 0, mine: false }; };
  walk(4, -1);
  assert.ok(g.s.z > -40, `stopped at ${g.s.z}`);
  g.s.walls = [];
  g.s.walls.push(w);
  assert.equal(makeGate(g, p(-30, -40)), '');
  const gate = wallsOf(g.s).find(o => o.gate)!;
  for (const o of wallsOf(g.s)) { o.built = 1; delete o.fed; }
  run(g, 2);
  assert.equal(openness(g, gate), 1);
  walk(4, -1);
  assert.ok(g.s.z < -42, `walked to ${g.s.z}`);
  g.s.z = -70;
  run(g, 3);
  assert.equal(openness(g, gate), 0);
});

test('shots stop at stone, not at a fence, and not when they go over it', () => {
  const g = base(), w = wall(g, p(-20, -40), p(20, -40)), shot = (up: number) => clearWay(g, { x: 0, z: -30, up: groundAt(0, -30) + up }, { dx: 0, dz: -1, du: 0 }, 20);
  assert.equal(shot(SHOULDER), 20);
  w.level = 2;
  assert.ok(Math.abs(shot(SHOULDER) - 9.7) < 0.3, String(shot(SHOULDER)));
  assert.equal(shot(6), 20);
});

test('the way around leads through the gate, or straight on when nothing is in between', () => {
  const g = base();
  wall(g, p(-30, -40), p(30, -40)); wall(g, p(30, -40), p(30, -90)); wall(g, p(30, -90), p(-30, -90)); wall(g, p(-30, -90), p(-30, -40));
  const from = p(0, -25), to = p(0, -60);
  assert.equal(routeTo(g.s, from, to), null);
  makeGate(g, p(20, -40));
  for (const o of wallsOf(g.s)) { o.built = 1; delete o.fed; }
  const way = routeTo(g.s, from, to)!;
  assert.ok(way.length > 1);
  let at = from;
  for (const q of way) { for (const w of wallsOf(g.s)) if (!w.gate) assert.equal(crossing(at, q, w.a, w.b), null); at = q; }
  assert.deepEqual(routeTo(g.s, p(0, -50), to), [to]);
});

test('the crew walk through the gate, carry to the walls and build them', () => {
  const g = base(), who = crewOf(g)[0];
  wall(g, p(-30, -40), p(30, -40)); wall(g, p(30, -40), p(30, -90)); wall(g, p(30, -90), p(-30, -90)); wall(g, p(-30, -90), p(-30, -40));
  makeGate(g, p(20, -40));
  for (const o of wallsOf(g.s)) { o.built = 1; delete o.fed; }
  ok(layWall(g, p(-10, -60), p(10, -60)));
  const site = wallsOf(g.s).at(-1)!;
  g.s.stores.ironBar = 40;
  giveOrder(g, who, { job: 'carry', from: SHIP, to: OUTER });
  Object.assign(g.s, { x: 0, z: 20 });
  let was = { x: who.x, z: who.z };
  for (let i = 0; i < 120 * 60 && site.fed; i++) { g.s.oxygen = 1; tick(g); for (const w of wallsOf(g.s)) if (w.built === 1 && !w.gate) assert.equal(crossing(was, who, w.a, w.b), null, `through a wall at ${who.x} ${who.z}`); was = { x: who.x, z: who.z }; }
  assert.equal(site.fed, undefined, doingOf(g, who)!.task.text);
  giveOrder(g, who, { job: 'work', at: OUTER });
  run(g, 60);
  assert.match(doingOf(g, who)!.task.text, /Building the walls/);
  assert.ok((g.help.get(site.id) ?? 0) > 0);
});

test('drawing: the first touch starts, each stretch goes on from the last, and undo takes them back', () => {
  const g = base();
  startWalls(g);
  wallFrom(g, p(-40, -40));
  aimWall(g, p(-20, -40)); pressAction(g);
  aimWall(g, p(-20, -60)); pressAction(g);
  assert.equal(wallsOf(g.s).length, 2);
  assert.deepEqual(wallsOf(g.s)[1].a, wallsOf(g.s)[0].b);
  assert.equal(undoWall(g), '');
  assert.equal(wallsOf(g.s).length, 1);
  assert.deepEqual(g.walling!.from, p(-20, -40));
  pressSecond(g);
  assert.equal(g.walling, null);
});

const night = 0.75 * DAY;
test('posts stand anywhere without a road, and lights can be placed one after another', () => {
  const g = base([], { x: -40, z: -40 });
  startPlacing(g, 'lamp');
  tick(g); pressAction(g);
  g.s.x = -50; tick(g); pressAction(g);
  assert.equal(g.s.buildings.filter(b => b.kind === 'lamp').length, 2);
  pressSecond(g);
  assert.equal(g.placing, null);
  g.s.x = -65; startPlacing(g, 'turret'); tick(g); pressAction(g);
  assert.equal(g.placing, null);
  assert.equal(g.s.buildings.at(-1)!.kind, 'turret');
});

test('a base light needs no cable: only a building with power close by, and the dark', () => {
  const g = base([], { time: night }), add = (x: number, z: number): Building => { const b = newBuilding(g.s.nextId++, 'lamp', x, z, 0, 1); g.s.buildings.push(b); return b; };
  const close = add(24, 16), away = add(24, 60);
  run(g, 1);
  assert.deepEqual([g.lit.has(close.id), g.lit.has(away.id)], [true, false]);
  assert.deepEqual([inField(g, away), uses(close, true)], [false, 0]);
  g.s.time = 0.25 * DAY;
  run(g, 1);
  assert.equal(g.lit.size, 0);
  g.s.time = night;
  g.s.cables = [];
  for (const b of g.s.buildings) if (b.kind === 'reactor') b.off = true;
  g.s.power = 0;
  run(g, 2);
  assert.equal(g.lit.has(close.id), false, 'no power next door, no light');
});

test('a turret with power turns to what is in range and fires, a wall may hide it, and a guard makes it better', () => {
  const g = base(['turret']), b = g.s.buildings[2];
  assert.ok(isPowered(g, b));
  const mark: Mark = { whole: 40, id: 1, x: b.x + 5, z: b.z + 40, up: 3, r: 0.5, health: 40, kind: 'target' };
  g.marks.push(mark);
  let hits = 0;
  for (let i = 0; i < 600 && mark.health > 0; i++) { const was = mark.health; runPosts(g, 1 / 60); if (mark.health < was) hits++; }
  assert.ok(mark.health <= 0 && hits > 3);
  assert.ok(g.events.some(e => e.type === 'fire' && e.gun === b.id));
  const w = wall(g, p(b.x - 20, b.z + 39), p(b.x + 20, b.z + 39), { level: 3 });
  Object.assign(mark, { health: 40, up: 0.5 });
  g.marks.push(mark);
  for (let i = 0; i < 30; i++) runPosts(g, 1 / 60);
  assert.equal(g.guns.get(b.id)!.mark, null, 'right behind a wall');
  g.s.walls = g.s.walls!.filter(o => o !== w);
  b.off = true;
  tick(g);
  for (let i = 0; i < 60; i++) runPosts(g, 1 / 60);
  assert.equal(mark.health, 40, 'no power');
  delete b.off;
  g.marks.length = 0;
  g.s.time = night;
  const alone = gunRange(g, b), who = crewOf(g)[0];
  giveOrder(g, who, { job: 'guard', at: b.id });
  Object.assign(who, { food: 1, water: 1, rest: 1 });
  run(g, 60);
  assert.ok(gunRange(g, b) > alone, doingOf(g, who)!.task.text);
  assert.match(postText(g, b), /crew/);
  assert.equal(readSave(JSON.parse(JSON.stringify(stateToSave(g)))).people![0].order!.job, 'guard');
});

test('a searchlight draws power only in the dark', () => {
  const g = base(['searchlight'], { time: 0.25 * DAY }), b = g.s.buildings[2];
  run(g, 1);
  assert.equal(postText(g, b), 'Comes on after dark');
  g.s.time = night;
  run(g, 1);
  assert.equal(postText(g, b), 'Sweeping the ground');
  assert.ok(TUNE.beam > 50);
});

test('a wall wears a little, can be brought down, lets everything through then, and is repaired by hand or by the crew', () => {
  const g = base([], { crew: 4 }), w = wall(g, p(-12, -40), p(12, -40), { level: 2 });
  assert.ok(things(g).includes(w));
  catchUp(g, 6 * 86400);
  assert.ok(harmOf(w) > 0.1 && harmOf(w) < CREW.mendFrom, 'age alone calls nobody');
  assert.equal(stopsShots(g, w), true);
  g.events.length = 0;
  assert.equal(strike(g, w, 100), false);
  assert.equal(raiseProblem(w), 'Repair it first');
  assert.equal(strike(g, w, 200), true);
  assert.ok(g.events.some(e => e.type === 'radio'));
  assert.ok(broken(w) && !isSolid(w) && !stopsShots(g, w));
  assert.ok(readSave(JSON.parse(JSON.stringify(stateToSave(g)))).walls![0].harm === 1);
  // By hand.
  Object.assign(g.s, { x: 0, z: -37 });
  assert.equal(repairProblem(g, w), 'Bring the materials first');
  for (const [k, n] of Object.entries(repairCost(w))) g.s.pack[k as 'stone'] = n;
  assert.equal(startRepair(g, w), '');
  run(g, repairTime(w) + 2);
  assert.ok(harmOf(w) < 0.01 && w.mending === undefined && isSolid(w));
  // By the crew.
  strike(g, w, 9999);
  g.s.stores = stock({ stone: 60, sand: 60, ironBar: 60 });
  const who = crewOf(g)[0];
  g.s.time = 0.4 * DAY;
  Object.assign(who, { food: 1, water: 1, rest: 1 });
  giveOrder(g, who, { job: 'mend' });
  let said = '';
  for (let i = 0; i < 400 && broken(w); i++) { run(g, 1); said = doingOf(g, who)!.task.text; }
  assert.ok(!broken(w), said);
  assert.match(said, /stone wall/);
});
