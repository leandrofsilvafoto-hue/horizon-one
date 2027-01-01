// The creatures of Veyra: burrows, attacks on the base, wounds, deaths and the people who come after.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALIENS, WILD, danger, nearestNest, nestCleared, nests, raid, raidMayCome, raidStrength, sendRaid, wayFrom } from '../src/aliens.ts';
import { bodyOf } from '../src/body.ts';
import { eventNow, soundAlarm } from '../src/calendar.ts';
import { cragsLeft } from '../src/crags.ts';
import { CREW, DAY, PEOPLE } from '../src/data.ts';
import { makeGame, stateToSave, type Game } from '../src/game.ts';
import { distance } from '../src/maths.ts';
import { crewOf, doingOf, giveOrder, harmCrew, nameOf, outdoors } from '../src/people.ts';
import { depositSpots } from '../src/planet.ts';
import { RESUPPLY, askForCrew, missing, noResupply } from '../src/resupply.ts';
import { begin, catchUp, tick } from '../src/simulation.ts';
import { newBuilding, newState, readSave, type Building, type Wall } from '../src/state.ts';
import { strike, type Mark } from '../src/weapons.ts';
import { broken, harmOf } from '../src/wear.ts';

/** A base at noon with power, a home, an armory and a communications hub. */
function base(crew = 4, more: (Building)[] = [], walls?: Wall[]): Game {
  const s = newState('helix');
  Object.assign(s, { savedAt: 1, step: 'home', called: true, crew, time: 0.2 * DAY, toured: undefined, foundZero: true });
  s.buildings = [newBuilding(1, 'solar', 30, 0, 0, 1), newBuilding(2, 'habitat', 0, 34, 0, 1), newBuilding(3, 'oxygen', -30, 0, 0, 1), newBuilding(4, 'battery', 30, 14, 0, 1), newBuilding(5, 'armory', 0, -34, 0, 1), newBuilding(6, 'comms', -30, 20, 0, 1), ...more];
  s.cables = s.buildings.map(b => ({ a: 0, b: b.id }));
  for (const b of s.buildings) if (b.kind === 'battery') b.charge = 50;
  s.nextId = 400;
  if (walls) s.walls = walls;
  Object.assign(s.stores, { meals: 90, water: 90 });
  const g = makeGame(s);
  begin(g);
  g.s.big = { next: Infinity };
  run(g, 1);
  return g;
}
const run = (g: Game, seconds: number, each?: () => boolean | void) => { for (let i = 0; i < seconds * 60; i++) { tick(g); g.s.oxygen = 1; if (each?.()) return i / 60; } return Infinity; };
const radio = (g: Game) => g.events.splice(0).flatMap(e => e.type === 'radio' ? [e.text] : []).join(' ');
const killAll = (g: Game) => { for (const m of [...g.marks]) if (m.kind === 'alien') strike(g, m, 9999); };

test('burrows lie on clear ground, away from ore and the base', () => {
  for (const n of nests) {
    assert.ok(distance(n, { x: 0, z: 0 }) > 400, n.name);
    assert.ok(depositSpots.every(d => distance(d, n) > 8), n.name);
    assert.ok(cragsLeft([], []).every(c => distance(c, n) > c.reach), n.name);
  }
  assert.equal(new Set(nests.map(n => n.id)).size, nests.length);
});

test('creatures are only about while somebody is near their burrow, and let go of whoever leaves', () => {
  const g = base(0), n = nests[0];
  run(g, 1);
  assert.equal(g.wild.all.length, 0);
  Object.assign(g.s, { x: n.x + 100, z: n.z });
  run(g, 2);
  assert.ok(g.wild.all.length >= 4);
  assert.equal(g.marks.filter(m => m.kind === 'nest').length, 1);
  assert.ok(g.wild.all.every(a => !a.goal), 'nobody has noticed anything');
  assert.match(radio(g), /dug its way up/);
  Object.assign(g.s, { x: n.x + 24, z: n.z });
  run(g, 2);
  assert.ok(g.wild.all.some(a => a.goal));
  assert.match(radio(g), /alive/);
  const hit = run(g, 20, () => bodyOf(g).health < 0.95);
  assert.ok(hit < 20, 'they bite');
  Object.assign(g.s, { x: n.x + 120, z: n.z });
  run(g, 3);
  assert.ok(g.wild.all.every(a => !a.goal));
  Object.assign(g.s, { x: 5, z: 9 });
  run(g, 1);
  assert.equal(g.marks.length, 0);
});

test('the commander blacks out in the end, and wakes up at the ship', () => {
  const g = base(0), n = nests[0];
  Object.assign(g.s, { x: n.x + 12, z: n.z });
  assert.ok(run(g, 60, () => !!g.cutscene) < 60);
  run(g, 3);
  assert.ok(distance(g.s, { x: 0, z: 0 }) < 20);
  assert.match(radio(g), /blacked out/);
});

test('a destroyed burrow gives iridium once, stays empty for a while and sends no attacks', () => {
  const g = base(0), n = nests[0];
  Object.assign(g.s, { x: n.x + 60, z: n.z });
  run(g, 1);
  const m = g.marks.find(o => o.kind === 'nest') as Mark;
  strike(g, m, 10);
  killAll(g);
  run(g, WILD.brood + 1);
  assert.ok(g.wild.all.length >= 1, 'another one came out');
  strike(g, m, 9999);
  run(g, 0.1);
  assert.equal(g.s.pack.iridium, WILD.prize);
  assert.ok(nestCleared(g, n.id));
  assert.notEqual(nearestNest(g, { x: 0, z: 0 })!.id, n.id);
  g.s.played += WILD.back + 1;
  assert.ok(!nestCleared(g, n.id));
});

test('attacks wait for a crew and an armory, and grow', () => {
  const g = base(4);
  assert.ok(raidMayCome(g));
  const first = raidStrength(g);
  g.s.wild = { killed: 0, raids: 4, cleared: {} };
  assert.ok(raidStrength(g) > first + 5);
  for (const n of nests) g.s.wild.cleared[n.id] = g.s.played;
  assert.ok(!raidMayCome(g));
  g.s.wild.cleared = {};
  g.s.buildings = g.s.buildings.filter(b => b.kind !== 'armory');
  assert.ok(!raidMayCome(g));
});

test('an attack is warned of, damages the base, and ends when the last one is gone', () => {
  const g = base(4);
  assert.ok(sendRaid(g, 5));
  assert.match(radio(g), /coming for the base/);
  assert.equal(raid(g)!.left, raid(g)!.size);
  assert.equal(g.wild.all.length, 0);
  run(g, 10);
  assert.ok(g.wild.all.length >= 3);
  Object.assign(g.s, { x: 5, z: 9 });
  soundAlarm(g, true);
  assert.ok(run(g, 120, () => g.s.buildings.some(b => harmOf(b) > 0)) < 120, 'something was hit');
  killAll(g);
  run(g, 20, () => { killAll(g); });
  assert.equal(eventNow(g), null);
  assert.equal(g.s.wild!.raids, 1);
  assert.match(radio(g), /They are gone/);
  assert.equal(g.s.crew, 4, 'whoever hides is safe');
});

test('left alone, an attack always gets to the base, and always gives up by itself', () => {
  for (let i = 0; i < 6; i++) { // more than once: creatures used to run on the spot between two landing legs, now and then
    const g = base(0);
    sendRaid(g, 1);
    const t = run(g, 620, () => !eventNow(g)), down = g.s.buildings.filter(broken).length;
    assert.ok(t > 40 && t < 300, `over after ${t} s`);
    assert.ok(down >= 1 && down <= 4, `${down} broken`);
  }
});

test('turrets and guards shoot back', () => {
  const g = base(4, [newBuilding(7, 'turret', 24, -40, 0, 1), newBuilding(8, 'turret', -24, -40, 0, 1), newBuilding(9, 'solar', 44, 0, 0, 1)]);
  const shots = { turret: 0, guard: 0 }, fight = (h: Game) => run(h, 400, () => { for (const e of h.events.splice(0)) { if (e.type === 'fire') shots.turret++; if (e.type === 'crewShot') shots.guard++; } return !eventNow(h); });
  g.s.power = 40;
  sendRaid(g, 30);
  assert.ok(fight(g) < 400, 'beaten off');
  assert.ok(shots.turret > 5 && g.s.wild!.killed >= 4, JSON.stringify(shots));
  const h = base(4, [newBuilding(7, 'searchlight', -20, -30, 0, 1), newBuilding(8, 'searchlight', 20, -30, 0, 1)]);
  crewOf(h).forEach((p, i) => giveOrder(h, p, { job: 'guard', at: 7 + i % 2 }));
  sendRaid(h, 40);
  fight(h);
  assert.ok(shots.guard > 10 && h.s.wild!.killed > 0, JSON.stringify(shots));
});

test('walls hold them up until they break through', () => {
  const ring: Wall[] = [], r = 75, n = 20;
  for (let i = 0; i < n; i++) { const p = (k: number) => ({ x: Math.sin(k / n * 2 * Math.PI) * r, z: Math.cos(k / n * 2 * Math.PI) * r }); ring.push({ id: 100 + i, a: p(i), b: p(i + 1), built: 1, level: 2 }); }
  const g = base(0, [], ring);
  sendRaid(g, 1);
  g.s.wild!.raid!.waiting = Array(6).fill('skitter');
  let inn = Infinity, hit = Infinity, t = 0;
  run(g, 400, () => { t += 1 / 60; if (g.wild.all.some(a => distance(a, { x: 0, z: 0 }) < r - 5)) inn = Math.min(inn, t); if (ring.some(w => harmOf(w) > 0)) hit = Math.min(hit, t); return inn < Infinity; });
  assert.ok(hit < 90, `bit the wall at ${hit}`);
  assert.ok(inn > hit + 15, `came through at ${inn}`);
  assert.ok(inn === Infinity || ring.some(broken), 'only through a hole');
});

test('crew run from danger, and can be wounded and get well', () => {
  const g = base(4), p = crewOf(g)[0];
  sendRaid(g, 0);
  run(g, 1);
  const a = g.wild.all[0];
  Object.assign(a, { x: p.x + 15, z: p.z });
  assert.ok(danger(g, p, CREW.flee));
  run(g, 0.2);
  assert.equal(doingOf(g, p)!.task.key, 'hide');
  harmCrew(g, p, 0.7, 'wound');
  killAll(g); run(g, 10, () => { killAll(g); });
  run(g, 60);
  assert.ok(!outdoors(g, p), 'in bed');
  assert.equal(g.s.crew, 4);
  catchUp(g, 3000);
  assert.equal(p.health, undefined);
});

test('somebody who dies is remembered, and others can be sent for', () => {
  const g = base(4), p = crewOf(g)[1], name = nameOf(p);
  g.events = [];
  assert.equal(noResupply(g), 'Your crew is complete');
  harmCrew(g, p, 2, 'wound');
  assert.equal(g.s.crew, 3);
  assert.deepEqual(g.s.fallen!.map(f => f.who), [p.who]);
  assert.match(radio(g), new RegExp(name));
  assert.equal(missing(g), 1);
  run(g, 1);
  assert.equal(askForCrew(g), '');
  assert.ok(askForCrew(g));
  const h = makeGame(readSave(JSON.parse(JSON.stringify(stateToSave(g)))));
  begin(h);
  catchUp(h, RESUPPLY.time + 60);
  assert.equal(h.s.crew, 4);
  const fresh = crewOf(h).find(o => !crewOf(g).some(q => q.who === o.who))!;
  assert.equal(PEOPLE[fresh.who].good, PEOPLE[p.who].good, 'the same trade');
  assert.notEqual(nameOf(fresh), name);
  assert.equal(missing(h), 0);
  run(g, 1);
  g.s.resupply!.left = 1;
  run(g, 2);
  assert.equal(g.s.crew, 4);
  assert.match(radio(g), /Ship two is down/);
});

test('an attack stands still while the game is closed, and is still there afterwards', () => {
  const g = base(4);
  sendRaid(g, 1);
  run(g, 6);
  const left = raid(g)!.left, h = makeGame(readSave(JSON.parse(JSON.stringify(stateToSave(g)))));
  begin(h);
  catchUp(h, 3600);
  assert.equal(raid(h)!.left, left);
  assert.ok(h.s.buildings.every(b => !broken(b)));
  run(h, 3);
  assert.ok(h.wild.all.length > 0);
});

test('damaged saves are refused, and the ways have names', () => {
  const g = base(1), s = stateToSave(g);
  assert.throws(() => readSave({ ...s, wild: { killed: 'x', raids: 0, cleared: {} } }));
  assert.throws(() => readSave({ ...s, resupply: { left: 1, many: 1e9 } }));
  assert.equal(wayFrom({ x: 0, z: 0 }, { x: 0, z: -50 }), 'north');
  assert.equal(wayFrom({ x: 0, z: 0 }, { x: 50, z: 0 }), 'east');
  assert.ok(Object.values(ALIENS).every(k => k.health > 0));
});

test('the missions about them open by themselves, and what they teach counts', () => {
  const g = base(4), at = () => g.s.missions?.at ?? {};
  run(g, 0.1);
  assert.equal(at().contact, undefined);
  g.s.upgrades.pistol = true;
  run(g, 0.1);
  assert.equal(at().contact, 'meet');
  g.s.wild = { met: true, killed: 1, raids: 0, cleared: {} };
  run(g, 0.1);
  assert.equal(at().contact, 'hunt');
  assert.equal(at().burrows, undefined);
  g.s.wild.killed = 3; g.s.arms = { primary: 'rifle', loaded: {} }; g.s.upgrades.rifle = true;
  run(g, 0.1);
  assert.equal(at().contact, 'done');
  assert.equal(at().burrows, 'clear');
  g.s.wild.cleared[1] = g.s.played;
  run(g, 0.1);
  assert.equal(at().burrows, 'great');
  sendRaid(g, 1);
  run(g, 3);
  assert.equal(at().hold, 'first');
  const a = g.wild.all[0], was = a.health;
  strike(g, a, 10);
  assert.ok(Math.abs(was - a.health - 12.5) < 1e-6);
  harmCrew(g, crewOf(g)[0], 2, 'wound');
  run(g, 0.1);
  assert.equal(at().chair, 'ask');
  askForCrew(g);
  run(g, 0.1);
  assert.equal(at().chair, 'wait');
  g.s.resupply!.left = 0.01;
  run(g, 0.1);
  assert.equal(at().chair, 'done');
});
