import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nests } from '../src/aliens.ts';
import { beginEvent, eventNow } from '../src/calendar.ts';
import { crags } from '../src/crags.ts';
import { makeGame, stateToSave, type Game } from '../src/game.ts';
import { GEAR_IDS, owns, wholeSet } from '../src/gear.ts';
import { carriers, moveThings, spotOf } from '../src/hands.ts';
import { HALF, distance } from '../src/maths.ts';
import { mines } from '../src/mines.ts';
import { aimNow, follow, followed, goalOf, standing, MISSIONS } from '../src/missions.ts';
import { PLACES } from '../src/places.ts';
import { roughness } from '../src/planet.ts';
import { DROP, cacheOf, dropDown, dropReady, isEmpty, isOpened, isSpotted, suppliesIn, type CacheId } from '../src/salvage.ts';
import { TICK, pressAction, tick } from '../src/simulation.ts';
import { SITES } from '../src/sites.ts';
import { newState, readSave, stock, type State } from '../src/state.ts';
import { fields } from '../src/vents.ts';

const wheels = (): Partial<State> => ({ upgrades: { light: true } as State['upgrades'], rover: { x: 20, z: 20, heading: 0, charge: 1, cargo: stock(), kind: 'light' } });
const start = (more: Partial<State> = {}): Game => makeGame({ ...newState('kestrel'), savedAt: 1, step: 'depot', ...more });
const run = (g: Game, seconds: number) => { for (let i = 0; i < seconds / TICK; i++) { g.s.oxygen = 1; tick(g); } };
const mission = (id: string) => MISSIONS.find(m => m.id === id)!;
function goTo(g: Game, id: CacheId): void { const c = cacheOf(g, id)!; g.s.x = c.x; g.s.z = c.z + c.r; g.s.inRover = false; run(g, 0.5); }
function open(g: Game, id: CacheId): void {
  goTo(g, id);
  assert.deepEqual(g.use, { kind: 'cache', cache: id });
  pressAction(g);
  assert.ok(g.prying, id + ' is being opened');
  g.events = [];
  run(g, DROP.pry + 0.2);
  assert.ok(g.events.some(e => e.type === 'loot' && e.cache === id), id + ' shows what is in it');
}
function land(g: Game): void { beginEvent(g, 'drop'); run(g, DROP.warn + 1); assert.ok(dropDown(g), 'it is down'); }

test('crashes and depots lie on level ground, clear of everything else', () => {
  for (const o of SITES) {
    assert.ok(roughness(o.x, o.z, o.r) < 2, o.id + ' is level');
    for (const c of crags) assert.ok(distance(c, o) > c.reach + 3, o.id + ' and a pillar');
    for (const m of mines) assert.ok(distance(m, o) > o.r + 8, o.id + ' and a mine');
    for (const f of fields) assert.ok(distance(f, o) > f.radius, o.id + ' and a field');
    for (const p of PLACES) assert.ok(distance(p, o) > p.r + o.r + 20, o.id + ' and ' + p.id);
    for (const n of nests) assert.ok(distance(n, o) > 100, o.id + ' and a nest');
    for (const q of SITES) if (q !== o) assert.ok(distance(q, o) > 100, o.id + ' and ' + q.id);
  }
});

test('a wreck is opened by hand, its special thing is yours, and the rest waits', () => {
  const g = start();
  open(g, 'courier3');
  assert.ok(owns(g.s, 'cryoLoop') && isSpotted(g, 'courier3') && isOpened(g, 'courier3'));
  assert.ok(!isEmpty(g, 'courier3'));
  const inside = spotOf(g, { at: 'cache', id: 'courier3' })!, [pack] = carriers(g);
  moveThings(g, inside, pack, { glass: 5 });
  assert.equal(g.s.pack.glass, 5);
  assert.equal(suppliesIn(g, 'courier3').glass, SITES[0].gives.glass! - 5);
  const again = makeGame(readSave(JSON.parse(JSON.stringify(stateToSave(g))))!);
  assert.equal(suppliesIn(again, 'courier3').glass, SITES[0].gives.glass! - 5, 'kept in the save');
  g.s.pack.glass = 0;
  moveThings(g, inside, pack, inside.things());
  run(g, 0.2);
  assert.equal(isEmpty(g, 'courier3'), true);
  assert.notEqual(g.use?.kind, 'cache', 'an empty one asks for nothing');
});

test('walking off stops the work on the lock', () => {
  const g = start();
  goTo(g, 'depot1');
  pressAction(g);
  g.s.z += 20;
  run(g, 0.2);
  assert.equal(g.prying, null);
  assert.ok(!isOpened(g, 'depot1'));
});

test('a care package waits for wheels, comes down in its circle on clear ground, and is fetched', () => {
  assert.equal(dropReady(start()), false, 'nothing before there is a vehicle');
  for (let i = 0; i < 12; i++) {
    const g = start(wheels());
    assert.ok(dropReady(g));
    beginEvent(g, 'drop');
    const d = g.s.loot!.drop!, far = distance(d, { x: 0, z: 0 });
    assert.ok(far >= DROP.first[0] - 1 && far <= DROP.first[1] + 1, `${far} m from the ship`);
    assert.ok(distance(d, d.near) < d.wide, 'inside the circle');
    assert.ok(roughness(d.x, d.z, 4) < 2.2 && Math.abs(d.x) <= HALF);
  }
  const g = start(wheels());
  follow(g, 'organics');
  const before = followed(g)?.id;
  assert.equal(dropDown(g), null);
  land(g);
  assert.equal(followed(g)?.id, 'drop', 'it comes on the screen');
  assert.ok(aimNow(g).around! > 0 && goalOf(g), 'a circle on the map');
  assert.equal(dropReady(g), false, 'one at a time');
  const all = GEAR_IDS.filter(id => owns(g.s, id)).length;
  open(g, 'drop');
  run(g, 0.5);
  assert.equal(GEAR_IDS.filter(id => owns(g.s, id)).length, all + 1, 'something special');
  assert.equal(g.s.loot!.count, 1);
  assert.notEqual(followed(g)?.id, 'drop');
  assert.equal(followed(g)?.id, before, 'back to what was on the screen');
  run(g, 25);
  assert.equal(eventNow(g), null);
  assert.ok(dropReady(g), 'the next one may come');
  const first = { x: g.s.loot!.drop!.x, z: g.s.loot!.drop!.z };
  land(g);
  assert.ok(distance(first, dropDown(g)!) > 1 && !isOpened(g, 'drop'));
  assert.equal(standing(g, mission('drop')), 'open', 'its mission starts over');
});

test('the three landers bring packages closer, and the four depots make a whole suit', () => {
  const g = start(wheels());
  for (const o of SITES.filter(o => o.kind === 'lander')) { open(g, o.id); run(g, 0.5); }
  assert.equal(standing(g, mission('cargo')), 'done');
  beginEvent(g, 'drop');
  assert.ok(distance(g.s.loot!.drop!, { x: 0, z: 0 }) <= DROP.closer[1] + 1);
  assert.equal(g.s.loot!.drop!.wide, DROP.sure);
  for (const o of SITES.filter(o => o.kind === 'depot')) open(g, o.id);
  assert.equal(wholeSet(g.s), 'meridian', 'it is on, since nothing was in the way');
});

test('broken loot in a save is refused', () => {
  const g = start(wheels()); land(g); open(g, 'courier3');
  const save = JSON.parse(JSON.stringify(stateToSave(g)));
  assert.ok(readSave(save));
  for (const spoil of [(s: any) => { s.loot.seen = ['nowhere']; }, (s: any) => { s.loot.left.courier3.gold = 4; }, (s: any) => { s.loot.drop.x = 'a'; }, (s: any) => { s.loot.drop.gear = 'crown'; }]) {
    const bad = structuredClone(save); spoil(bad);
    let read: unknown = null; try { read = readSave(bad); } catch { /* refused */ }
    assert.ok(!read);
  }
});
