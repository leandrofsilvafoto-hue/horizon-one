// Meteorites and metal rain: who they hurt, what they break, and where you are safe.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KINDS, beginEvent, eventNow, soundAlarm } from '../src/calendar.ts';
import { DAY } from '../src/data.ts';
import { FALLING, fallsMayCome, impact, metalAt } from '../src/falling.ts';
import { makeGame, stateToSave, type Game } from '../src/game.ts';
import { crewOf, outdoors } from '../src/people.ts';
import { fromPlan, planOf } from '../src/plans.ts';
import { begin, catchUp, tick } from '../src/simulation.ts';
import { STEP_IDS, newBuilding, newState, readSave } from '../src/state.ts';
import { harmOf } from '../src/wear.ts';

function base(crew = 4): Game {
  const s = newState('helix');
  Object.assign(s, { savedAt: 1, step: 'home', called: true, crew, time: 0.2 * DAY, toured: undefined, foundZero: true, x: 12, z: 12 });
  s.buildings = [newBuilding(1, 'solar', 30, 0, 0, 1), newBuilding(2, 'habitat', 0, 34, 0, 1), newBuilding(3, 'oxygen', -30, 0, 0, 1), newBuilding(4, 'battery', 30, 14, 0, 1), newBuilding(5, 'workshop', 0, -34, 0, 1)];
  s.cables = [{ a: 0, b: 1 }, { a: 0, b: 2 }, { a: 0, b: 3 }, { a: 1, b: 4 }, { a: 0, b: 5 }];
  s.nextId = 9;
  Object.assign(s.stores, { meals: 90, water: 90 });
  const g = makeGame(s);
  begin(g);
  g.s.big = { next: Infinity };
  run(g, 1);
  return g;
}
const run = (g: Game, seconds: number, each?: () => void) => { for (let i = 0; i < seconds * 60; i++) { tick(g); g.s.oxygen = 1; each?.(); } };
const indoors = (g: Game) => { const b = g.s.buildings[4]; Object.assign(g.s, fromPlan(b, planOf(b)!.stations[0])); };
const well = (g: Game) => g.s.body?.health ?? 1;

test('they wait for a base with a garden', () => {
  const g = base();
  for (const id of STEP_IDS) { g.s.step = id; assert.equal(fallsMayCome(g), STEP_IDS.indexOf(id) > STEP_IDS.indexOf('hydro'), id); }
});

test('metal rain kills in the open, and a roof keeps it off', () => {
  const g = base(0);
  beginEvent(g, 'metal', { warn: 2, lasts: 120, strength: 1 });
  run(g, 1);
  assert.equal(well(g), 1, 'nothing falls before its time');
  indoors(g);
  run(g, 30);
  assert.ok(metalAt(g.s) > 0.9);
  assert.equal(well(g), 1, 'safe in the workshop');
  g.s.x = 12; g.s.z = 12;
  let fell = false;
  run(g, 50, () => { fell ||= g.cutscene?.kind === 'blackout'; });
  assert.ok(fell, 'nobody lives through it outside');
});

test('metal rain wears down the base, solar arrays most, and breaks nothing by itself', () => {
  const g = base(0);
  Object.assign(g.s, { aboard: true, x: 0, z: 0 });
  beginEvent(g, 'metal', { warn: 1, lasts: 200, strength: 1 });
  run(g, 202);
  assert.equal(eventNow(g), null);
  const [solar, home] = g.s.buildings.map(harmOf);
  assert.ok(solar > 0.11 && solar < 0.18, `solar ${solar}`);
  assert.ok(home > 0.05 && home < 0.11, `home ${home}`);
});

test('a meteorite hurts what it lands on, leaves a crater beside buildings, and both are saved', () => {
  const g = base(0), fall = (x: number, z: number) => impact(g, { x, z, size: 5, left: 0 });
  fall(60, 60);
  assert.equal(well(g), 1);
  assert.deepEqual(g.s.scars, [[60, 60, 5]]);
  fall(30, 0);
  assert.ok(harmOf(g.s.buildings[0]) > 0.1, 'the array is hit');
  assert.equal(g.s.scars!.length, 1, 'no crater through a roof');
  fall(12, 15);
  assert.ok(well(g) < 0.75 && well(g) > 0, 'a near miss hurts');
  indoors(g);
  const was = well(g);
  fall(g.s.x, g.s.z);
  assert.equal(well(g), was, 'the roof takes it');
  for (let i = 0; i < 60; i++) fall(200 + i, 200);
  assert.equal(g.s.scars!.length, FALLING.scars);
  assert.equal(readSave(JSON.parse(JSON.stringify(stateToSave(g)))).scars!.length, FALLING.scars);
});

test('a shower rains down around the base, and standing in the ring is what hurts', () => {
  const g = base(0);
  let fallen = 0, rings = 0;
  Object.assign(g.s, { aboard: true, x: 0, z: 0 });
  beginEvent(g, 'meteors', { warn: 1, lasts: 100, strength: 1 });
  run(g, 102, () => { fallen += g.events.filter(e => e.type === 'impact').length; g.events = []; rings = Math.max(rings, g.falls.length); });
  assert.ok(fallen > 50 && fallen < 115, `${fallen} came down`);
  assert.ok(rings > 1 && !g.falls.length);
});

test('the crew are wounded outside, and safe once the alarm sounds', () => {
  const g = base(4);
  beginEvent(g, 'metal', { warn: 90, lasts: 90, strength: 1 });
  assert.ok(KINDS.metal!.shelter);
  soundAlarm(g, true);
  run(g, 88);
  assert.equal(crewOf(g).filter(p => outdoors(g, p)).length, 0, 'all inside in time');
  run(g, 60);
  assert.equal(crewOf(g).filter(p => p.ill).length, 0);
  const h = base(4);
  beginEvent(h, 'metal', { warn: 1, lasts: 90, strength: 1 });
  run(h, 60);
  const hit = crewOf(h).filter(p => p.ill);
  assert.ok(hit.length > 0 && hit.every(p => p.wound), 'without the alarm they are caught');
});

test('a closed game lets it blow over without harm', () => {
  const g = base(4);
  beginEvent(g, 'meteors', { warn: 5, lasts: 90 });
  catchUp(g, 3600);
  assert.equal(eventNow(g), null);
  assert.ok(!g.s.scars && crewOf(g).every(p => !p.ill) && g.s.buildings.every(b => harmOf(b) < 0.05));
});
