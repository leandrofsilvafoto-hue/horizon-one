// The big events: when they come, what storms do to sun, sand, commander and crew, and the base alarm.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CALENDAR, alarmOn, beginEvent, endEvent, eventNow, eventsSeen, soundAlarm } from '../src/calendar.ts';
import { DAY } from '../src/data.ts';
import { makeGame, stateToSave, sunShare, type Game } from '../src/game.ts';
import { crewOf, hides, outdoors } from '../src/people.ts';
import { forecast, gridOf } from '../src/power.ts';
import { fromPlan, planOf } from '../src/plans.ts';
import { begin, catchUp, tick } from '../src/simulation.ts';
import { STEP_IDS, newBuilding, newState, readSave } from '../src/state.ts';
import { STORM, flareAt, stormsMayCome, throughAir } from '../src/storms.ts';
import { dustOf } from '../src/wear.ts';

/** A base at noon with power, a home and four people. */
function base(crew = 4): Game {
  const s = newState('helix');
  Object.assign(s, { savedAt: 1, step: 'home', called: true, crew, time: 0.2 * DAY, toured: undefined, foundZero: true });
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
const heard = (g: Game) => { const all = g.events.splice(0); return { radio: all.flatMap(e => e.type === 'radio' ? [e.text] : []).join(' '), sounds: all.flatMap(e => e.type === 'sound' ? [e.name] : []) }; };

test('storms wait until the base has batteries, and then come one at a time', () => {
  const g = base();
  for (const id of STEP_IDS) { g.s.step = id; assert.equal(stormsMayCome(g), STEP_IDS.indexOf(id) > STEP_IDS.indexOf('battery'), id); }
  g.s.step = 'solar'; g.s.big = {};
  run(g, 2);
  assert.equal(g.s.big.next, undefined);
  g.s.step = 'home';
  run(g, 1);
  assert.ok(Math.abs(g.s.big.next! - g.s.time - CALENDAR.first) < 2);
  g.s.time = g.s.big.next!;
  run(g, 0.1);
  const e = eventNow(g)!;
  assert.equal(e.stage, 'warn');
  assert.equal(beginEvent(g, e.kind === 'solar' ? 'dust' : 'solar'), false, 'never two at once');
  endEvent(g);
  assert.equal(eventsSeen(g, e.kind), 1);
  const calm = g.s.big.next! - g.s.time;
  assert.ok(calm >= CALENDAR.calm[0] && calm <= CALENDAR.calm[1]);
});

test('a solar storm makes the commander sick in the open, and does nothing inside', () => {
  for (const inside of [false, true]) {
    const g = base(0);
    if (inside) Object.assign(g.s, fromPlan(g.s.buildings[4], planOf(g.s.buildings[4])!.stations[0]));
    beginEvent(g, 'solar', { strength: 1, lasts: 180 });
    const say = heard(g);
    assert.match(say.radio, /four minutes/);
    assert.ok(say.sounds.includes('warning'));
    run(g, 239);
    assert.ok(g.s.body!.dose < 0.2, 'the warning itself is harmless');
    run(g, 60);
    assert.equal(g.s.body!.dose > 0.7, !inside);
    run(g, 125);
    assert.equal(!!g.s.body!.sick, !inside);
    assert.equal(eventNow(g), null);
    assert.equal(flareAt(g.s), 0);
  }
});

test('the radiation suit buys time outside', () => {
  const g = base(0);
  g.s.upgrades.shield = true;
  beginEvent(g, 'solar', { strength: 1, lasts: 180, warn: 1 });
  run(g, 60);
  assert.ok(g.s.body!.dose < 0.25, String(g.s.body!.dose));
  run(g, 125);
  assert.ok(!g.s.body!.sick);
});

test('the alarm brings the crew inside in time, and work goes on afterwards', () => {
  const g = base();
  g.s.people!.forEach((p, i) => { p.x = 150 + i * 20; p.z = 120; p.order = { job: 'mine', item: 'iron', to: 0 }; });
  beginEvent(g, 'solar', { strength: 1, lasts: 150 });
  run(g, 60);
  soundAlarm(g, true);
  assert.ok(crewOf(g).every(p => hides(g, p)));
  run(g, 178);
  assert.deepEqual(crewOf(g).map(p => outdoors(g, p)), [false, false, false, false]);
  run(g, 140);
  assert.ok(crewOf(g).every(p => p.ill === undefined && !p.dose));
  run(g, 15);
  assert.equal(alarmOn(g), false, 'it stops by itself');
  assert.ok(crewOf(g).every(p => !hides(g, p) && p.order));
});

test('without the alarm the crew fall ill, and a medical center is quicker', () => {
  const g = base();
  g.s.people!.forEach((p, i) => { p.x = 120 + i * 20; p.z = 120; p.order = { job: 'mine', item: 'iron', to: 0 }; });
  beginEvent(g, 'solar', { strength: 1, lasts: 150, warn: 2 });
  run(g, 155);
  const ill = crewOf(g).filter(p => p.ill);
  assert.ok(ill.length >= 3, String(ill.length));
  assert.match(heard(g).radio, /radiation sickness/);
  run(g, 120);
  assert.ok(ill.every(p => !outdoors(g, p)), 'they lie in bed');
  catchUp(g, STORM.ill + 60);
  assert.ok(crewOf(g).every(p => p.ill === undefined));
});

test('a dust storm takes the sun, fills the forecast, and buries the base in sand', () => {
  const g = base();
  const noon = sunShare(g.s);
  assert.ok(noon > 0.9);
  beginEvent(g, 'dust', { strength: 1, lasts: DAY, warn: 60 });
  run(g, 59);
  assert.ok(sunShare(g.s) > 0.7, 'the first haze');
  run(g, 130);
  assert.ok(throughAir(g.s) < 0.01 && sunShare(g.s) < 0.01);
  assert.ok(gridOf(g, 0).made < 3.1, 'only the ship still makes power');
  const dark = forecast(g, gridOf(g, 0));
  delete g.s.big!.now;
  const clear = forecast(g, gridOf(g, 0));
  assert.ok(dark.points[20] < clear.points[20], 'the forecast knows');
});

test('a closed game lets a storm blow over, leaves the sand, and starts nothing new', () => {
  const g = base();
  beginEvent(g, 'dust', { strength: 1, lasts: DAY, warn: 10 });
  soundAlarm(g, true);
  run(g, 20);
  const back = makeGame(readSave(JSON.parse(JSON.stringify(stateToSave(g))))!);
  begin(back);
  assert.equal(eventNow(back)?.stage, 'on', 'it is saved');
  back.s.big!.next = 0;
  catchUp(back, 20 * 3600);
  assert.equal(eventNow(back), null);
  assert.ok(dustOf(back.s.buildings[0]) > 0.7);
  assert.equal(alarmOn(back), false);
  assert.ok(back.s.big!.next! > back.s.time + 100);
});

test('the storm warning gets the commander out of bed', () => {
  const g = base();
  g.s.time = 0.55 * DAY;
  g.sleep = { t: 0, from: g.s.time, to: DAY * 1.01, dark: false };
  g.s.big = { next: 0.7 * DAY, last: 'dust' };
  const real = Math.random;
  Math.random = () => 0;
  for (let i = 0; i < 60 * 60 && g.sleep; i++) tick(g);
  Math.random = real;
  assert.equal(eventNow(g)?.kind, 'solar');
  assert.ok(g.s.time < 0.72 * DAY, 'there is still time to pull the alarm');
});
