import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PRACTICE, WEAPONS, WEAPON_IDS } from '../src/data.ts';
import { makeGame, stateToSave, type Game } from '../src/game.ts';
import { startJob, whyNot } from '../src/jobs.ts';
import { groundAt } from '../src/planet.ts';
import { begin, pressAction, tick } from '../src/simulation.ts';
import { newBuilding, newState, readSave, stock, type State } from '../src/state.ts';
import { aimedAt, canHit, carry, clearWay, dronesLeft, drawWeapon, loadedIn, muzzle, primaryOf, putAway, reload, startPractice, strike, wayTo, type Mark } from '../src/weapons.ts';

const landed = (more: Partial<State> = {}) => { const g = makeGame({ ...newState('helix'), savedAt: 1, ...more }); begin(g); g.events.length = 0; return g; };
const run = (g: Game, seconds: number, each?: () => void) => { for (let i = 0; i < seconds * 60; i++) { g.s.oxygen = 1; tick(g); each?.(); } };
const all = { pistol: true, shotgun: true, rifle: true, plasma: true } as const;
const base = (more: Partial<State> = {}) => landed({ buildings: [newBuilding(1, 'armory', 100, 0, 0, 1), newBuilding(2, 'reactor', 130, 0, 0, 1)], nextId: 3, cables: [{ a: 1, b: 2 }], x: 100, z: 12, ...more });
const mark = (g: Game, x: number, z: number, up = 1.35, health = 1000): Mark => { const m: Mark = { id: 500 + g.marks.length, kind: 'drone', x, z, up, r: 0.6, health, whole: health }; g.marks.push(m); return m; };
const said = (g: Game) => g.events.flatMap(e => e.type === 'toast' ? [e.text] : []);
const shots = (g: Game) => g.events.filter(e => e.type === 'shot').length;

test('weapons are made at the armory, the better ones at a better armory', () => {
  const g = base(), b = g.s.buildings[0];
  b.tray = stock({ ironBar: 100, titanBar: 100, circuit: 100, powerCell: 20, iridium: 20, copper: 20 });
  assert.equal(whyNot(g, b, 'pistol'), '');
  assert.equal(whyNot(g, b, 'rifle'), 'Needs a level 2 armory');
  assert.equal(whyNot(g, b, 'plasma'), 'Needs a level 3 armory');
  assert.equal(startJob(g, 1, 'shotgun'), '');
  b.jobs[0].left = 0.1;
  run(g, 30);
  b.jobs[0] && (b.jobs[0].left = 0.1);
  run(g, 1);
  assert.ok(g.s.upgrades.shotgun);
  assert.equal(primaryOf(g), 'shotgun', 'the first one goes on the back');
});

test('nothing to draw without a weapon, and it goes away by itself indoors', () => {
  const g = base();
  drawWeapon(g);
  assert.equal(g.arms.out, null);
  assert.match(said(g)[0], /armory/);
  g.s.upgrades.pistol = true;
  drawWeapon(g);
  assert.equal(g.arms.out, 'pistol');
  run(g, 0.2);
  assert.equal(g.arms.out, 'pistol');
  Object.assign(g.s, { x: 100, z: 0.5 });
  run(g, 0.1);
  assert.equal(g.arms.out, null);
});

test('the button changes between the two you carry', () => {
  const g = base({ upgrades: { ...all }, arms: { primary: 'rifle', loaded: {} } });
  drawWeapon(g); assert.equal(g.arms.out, 'rifle');
  drawWeapon(g); assert.equal(g.arms.out, 'pistol');
  drawWeapon(g); assert.equal(g.arms.out, 'rifle');
  putAway(g); assert.equal(g.arms.out, null);
  assert.equal(carry(g, 'pistol'), 'You do not have one');
  Object.assign(g.s, { x: 100, z: 5 });
  assert.equal(carry(g, 'plasma'), '');
  assert.equal(primaryOf(g), 'plasma');
  Object.assign(g.s, { x: 40, z: 90 });
  assert.match(carry(g, 'rifle'), /armory/);
});

test('every weapon hits what it is aimed at, uses its shots, and has to be loaded again', () => {
  for (const id of WEAPON_IDS) {
    const g = landed({ upgrades: { ...all }, arms: { primary: id === 'pistol' ? 'rifle' : id, loaded: {} }, x: 60, z: 60, pack: stock({ ammo: 1, powerCell: 1 }) }), w = WEAPONS[id];
    drawWeapon(g);
    if (g.arms.out !== id) drawWeapon(g);
    const m = mark(g, 60, 72);
    run(g, 1);
    assert.equal(aimedAt(g), m, id);
    g.s.heading = Math.PI;
    g.input.mine = true;
    for (let i = 0; i < 1500 && loadedIn(g, id) > 0; i++) tick(g);
    run(g, 0.9);
    assert.ok(m.health < 1000 - w.hit * w.pellets * w.holds * 0.35, `${id} did ${1000 - m.health}`);
    assert.equal(shots(g), w.holds, `${id} shots`);
    run(g, w.reload + 0.5);
    assert.ok(loadedIn(g, id) > w.holds - 12, `${id} loaded again`);
    assert.equal(g.s.pack[w.takes], 0, `${id} used one`);
    run(g, w.holds * w.every + w.reload + 3);
    assert.equal(loadedIn(g, id), 0);
    assert.ok(said(g).some(t => /left/.test(t)), 'and says so when there is nothing left');
    assert.equal(g.mining, false);
  }
});

test('a building, the ship, a hill and rock stand in the way of a shot', () => {
  const g = base({ x: 100, z: 12 }), from = muzzle(g);
  const behind = mark(g, 100, -14), open = mark(g, 100, 26), high = mark(g, 100, -14, 14);
  assert.equal(canHit(g, from, behind, 60), false);
  assert.equal(canHit(g, from, open, 60), true);
  assert.equal(canHit(g, from, high, 60), true, 'over the roof');
  assert.equal(canHit(g, from, open, 10), false, 'too far');
  const ship = { x: 0, z: 25, up: groundAt(0, 25) + 1.35 }, way = wayTo(ship, { x: 0, z: -25, up: groundAt(0, -25) + 1.35 });
  assert.ok(clearWay(g, ship, way, way.far) < 30);
});

test('drones fly, can be shot down one by one, and the best time is kept', () => {
  const g = base({ upgrades: { rifle: true }, arms: { primary: 'rifle', loaded: {} } }), b = g.s.buildings[0];
  assert.equal(startPractice(g, b), '');
  assert.equal(dronesLeft(g), PRACTICE.drones);
  run(g, 6);
  for (const m of g.marks) {
    const far = Math.hypot(m.x - b.x, m.z - b.z);
    assert.ok(far > 9 && far < 29 && m.up > 1, `${far} ${m.up}`);
  }
  assert.match(startPractice(g, b), /already/);
  while (g.marks.length) { assert.equal(strike(g, g.marks[0], 39), false); assert.equal(strike(g, g.marks[0], 1), true); }
  run(g, 0.1);
  assert.ok(g.s.arms!.best! > 5 && g.s.arms!.best! < 7);
  assert.equal(g.arms.bout, null);
  startPractice(g, b);
  run(g, PRACTICE.seconds + 1);
  assert.equal(dronesLeft(g), 0);
  assert.ok(g.s.arms!.best! < 7);
  startPractice(g, b);
  Object.assign(g.s, { x: 100, z: 200 });
  run(g, 0.1);
  assert.equal(dronesLeft(g), 0, 'and they go home when you leave');
});

test('plasma hits everything around where it bursts', () => {
  const g = landed({ upgrades: { ...all }, arms: { primary: 'plasma', loaded: {} }, x: 60, z: 60 });
  drawWeapon(g);
  const a = mark(g, 60, 80), b = mark(g, 62, 81), c = mark(g, 60, 95);
  c.up = 9;
  g.input.mine = true;
  run(g, 0.8);
  g.input.mine = false;
  run(g, 1.5);
  assert.ok(a.health < 900 && b.health < 1000 && b.health > a.health && c.health === 1000, [a, b, c].map(m => m.health).join());
});

test('walking backwards while firing, slower and still facing the mark', () => {
  const g = landed({ upgrades: { ...all }, arms: { primary: 'rifle', loaded: {} }, x: 60, z: 60 });
  drawWeapon(g);
  mark(g, 60, 75);
  run(g, 0.6);
  g.input = { x: 0, z: -1, mine: true };
  run(g, 1);
  assert.ok(g.s.z < 59 && Math.abs(g.s.heading) < 0.4, `${g.s.z} ${g.s.heading}`);
});

test('the large button does nothing else while a weapon is out', () => {
  const g = base({ upgrades: { ...all }, arms: { loaded: {} } });
  const d = g.deposits.find(d => d.kind === 'iron' && !d.mine)!;
  Object.assign(g.s, { x: d.x + 2.4, z: d.z });
  drawWeapon(g);
  g.input.mine = true;
  run(g, 4);
  assert.equal(g.s.pack.iron, 0);
  pressAction(g);
  putAway(g);
  run(g, 4);
  assert.ok(g.s.pack.iron > 0);
});

test('weapons survive saving, and an older save gets room for ammunition', () => {
  const g = base({ upgrades: { ...all }, arms: { primary: 'rifle', loaded: { rifle: 7 }, best: 33.3 } });
  drawWeapon(g);
  startPractice(g, g.s.buildings[0]);
  const s = readSave(stateToSave(g));
  assert.deepEqual(s.arms, { primary: 'rifle', loaded: { rifle: 7 }, best: 33.3 });
  assert.equal(loadedIn(makeGame(s), 'rifle'), 7);
  const old = JSON.parse(JSON.stringify(stateToSave(landed({ buildings: [{ ...newBuilding(1, 'workshop', 100, 0, 0, 1), tray: stock({ iron: 3 }) }], nextId: 2 }))));
  old.version = 10;
  for (const m of [old.stores, old.pack, old.mined, old.made, old.buildings[0].tray]) delete m.ammo;
  const now = readSave(old);
  assert.equal(now.stores.ammo, 0);
  assert.equal(now.buildings[0].tray!.ammo, 0);
  assert.equal(now.buildings[0].tray!.iron, 3);
});

test('reloading says why it cannot', () => {
  const g = landed({ upgrades: { ...all }, arms: { loaded: { pistol: 3 } }, x: 60, z: 60 });
  drawWeapon(g);
  assert.match(reload(g), /No ammunition/);
  g.s.pack.ammo = 1;
  assert.equal(reload(g), '');
  putAway(g);
  run(g, 3);
  assert.equal(g.s.pack.ammo, 1, 'put away halfway, nothing is used');
  assert.equal(loadedIn(g, 'pistol'), 3);
});
