import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BODY, exposure, inTreatment, isSick, recover, sickbed, startTreatment, treatmentTime, treatProblem } from '../src/body.ts';
import { DAY, GAIN, HOUR } from '../src/data.ts';
import { digProblem, inside, makeGame, stateToSave, type Game } from '../src/game.ts';
import { begin, catchUp, pressSecond, startPlacing, tick, tickBase, wakeUp } from '../src/simulation.ts';
import { lieDown, sleepProblem } from '../src/sleep.ts';
import { newBuilding, newState, readSave, stock, type State } from '../src/state.ts';

const landed = (more: Partial<State> = {}) => { const g = makeGame({ ...newState('helix'), savedAt: 1, ...more }); begin(g); g.events.length = 0; return g; };
const run = (g: Game, seconds: number) => { for (let i = 0; i < seconds * 60; i++) tick(g); };
const uranium = (g: Game) => { const d = g.deposits.find(d => d.kind === 'uranium' && !d.mine)!; Object.assign(g.s, { x: d.x + 2.5, z: d.z }); return d; };
/** Inside a medical center, with a full battery and enough sun, or without any power. */
const ward = (power = true, more: Partial<State> = {}) => {
  const g = landed({ buildings: [newBuilding(1, 'medical', 100, 0, 0, 1), ...power ? [newBuilding(2, 'reactor', 130, 0, 0, 1)] : []], nextId: 3, cables: power ? [{ a: 1, b: 2 }] : [], x: 100, z: 0, ...more });
  tick(g);
  assert.equal(inside(g)?.id, 1);
  return { g, b: g.s.buildings[0] };
};
const sick = () => ({ health: 0.4, dose: 0.9, over: 0, sick: true });

test('a day in the sun never comes near the red', () => {
  const g = landed({ x: 60, z: 0, time: 0 });
  let top = 0;
  for (let i = 0; i < DAY; i++) { g.s.oxygen = 1; run(g, 1); top = Math.max(top, g.s.body!.dose); }
  assert.ok(top > 0.02 && top < 0.3, String(top));
  assert.equal(g.s.body!.health, 1);
});

test('uranium without the suit leads to the red, then to sickness, and the suit prevents it', () => {
  const g = landed();
  uranium(g);
  let red = 0, ill = 0;
  for (let t = 1; t < 900 && !ill; t++) { g.s.oxygen = 1; run(g, 1); if (!red && g.s.body!.dose >= BODY.high) red = t; if (isSick(g)) ill = t; }
  assert.ok(red > 40 && red < 240, `red after ${red}`);
  assert.ok(ill - red > 85 && ill - red <= 181, `sick ${ill - red} after that`);
  assert.ok(g.events.some(e => e.type === 'sound' && e.name === 'alarm'));
  const safe = landed({ upgrades: { shield: true } });
  uranium(safe);
  for (let t = 0; t < 900; t++) { safe.s.oxygen = 1; run(safe, 1); }
  assert.ok(safe.s.body!.dose < 0.4 && !isSick(safe), String(safe.s.body!.dose));
});

test('uranium in the pack counts, and a cabin only halves it', () => {
  const g = landed({ x: 60, z: 0, time: DAY * 0.75 });
  assert.equal(exposure(g), 0);
  g.s.pack.uranium = 20;
  assert.ok(exposure(g) > 0.007);
  const open = exposure(g), cargo = stock(); cargo.uranium = 20;
  Object.assign(g.s, { pack: stock(), inRover: true, rover: { x: 60, z: 0, heading: 0, charge: 1, cargo, kind: 'light' } });
  assert.equal(exposure(g), open, 'the light rover has no cabin');
  delete g.s.rover!.kind;
  assert.ok(Math.abs(exposure(g) - open / 2) < 1e-9);
});

test('uranium needs the radiation suit, on foot and in the rover', () => {
  const tools = { drill: true, arm: true, core: true, rover: true } as const;
  for (const inRover of [false, true]) {
    const g = landed({ upgrades: { ...tools }, rover: { x: 0, z: 30, heading: 0, charge: 1, cargo: stock() }, inRover });
    g.s.mined.iron = 5000;
    assert.equal(digProblem(g, 'uranium'), 'Needs the radiation suit');
    g.s.upgrades.shield = true;
    assert.notEqual(digProblem(g, 'uranium'), 'Needs the radiation suit');
  }
});

test('no air chokes for some seconds before the blackout', () => {
  const g = landed({ x: 150, z: 0, oxygen: 0.0001 });
  run(g, 8);
  assert.equal(g.cutscene, null);
  assert.ok(g.s.body!.health < 0.7 && g.harm === 'air');
  run(g, 14);
  assert.deepEqual([g.s.x, g.s.z], [5, 9]);
  assert.ok(g.s.body!.health >= BODY.wakes - 0.01 && g.s.body!.health < 0.7);
});

test('sickness does not go away by itself and holds health down', () => {
  const g = landed({ body: sick() });
  recover(g, 50 * HOUR);
  assert.ok(isSick(g) && g.s.body!.health <= BODY.sickTop + 1e-9);
});

test('the cure takes three hours in bed, two or one in a better center, holds without power and starts over when you get up', () => {
  const dark = ward(false, { body: sick() });
  assert.equal(treatProblem(dark.g, dark.b), 'Needs power');
  const { g, b } = ward(true, { body: sick() });
  assert.deepEqual(([1, 2, 3] as const).map(level => treatmentTime(g, { ...b, level: level === 1 ? undefined : level })), [3 * 3600, 2 * 3600, 3600]);
  assert.equal(startTreatment(g, b), '');
  const at = [g.s.x, g.s.z];
  g.input = { x: 1, z: 0, mine: false };
  run(g, 60);
  assert.deepEqual([g.s.x, g.s.z], at, 'lies still');
  assert.ok(Math.abs(g.s.body!.treat! - (GAIN.cure[0] - 60)) < 0.1);
  startPlacing(g, 'solar');
  assert.equal(g.placing, null);
  for (let i = 0; i < 600; i++) tickBase(g);
  assert.ok(g.s.body!.treat! < GAIN.cure[0] - 69, 'goes on behind a menu');
  g.s.cables = [];
  tick(g);
  const held = g.s.body!.treat!;
  run(g, 5);
  assert.ok(g.s.body!.treat! >= held - 0.1, 'no power, no treatment');
  pressSecond(g);
  assert.ok(!inTreatment(g) && isSick(g) && !sickbed(g));
  g.s.cables = [{ a: 1, b: 2 }];
  tick(g);
  startTreatment(g, b);
  assert.equal(g.s.body!.treat, GAIN.cure[0]);
});

test('treatment goes on while the game is closed, and a save in bed loads in bed', () => {
  const { g, b } = ward(true, { body: sick() });
  startTreatment(g, b);
  const again = makeGame(readSave(JSON.parse(JSON.stringify(stateToSave(g)))));
  assert.ok(inTreatment(again));
  catchUp(again, 1800);
  assert.ok(isSick(again) && Math.abs(again.s.body!.treat! - (GAIN.cure[0] - 1800)) < 30, String(again.s.body!.treat));
  catchUp(again, GAIN.cure[0] - 1700);
  assert.ok(!isSick(again) && !inTreatment(again));
  assert.equal(again.s.body!.health, 1);
});

test('old saves wake up healthy and skip the tour, new games start with it', () => {
  const s = JSON.parse(JSON.stringify(newState('helix')));
  assert.equal(s.toured, false);
  delete s.body; delete s.toured;
  const g = makeGame(readSave(s));
  assert.deepEqual([g.s.body!.health, g.s.body!.dose, g.s.toured], [1, 0, undefined]);
  assert.throws(() => readSave({ ...s, body: { health: 'x', dose: 0, over: 0 } }));
});

test('a night in the ship washes out radiation, but no one sleeps through a treatment', () => {
  const g = landed({ body: { health: 0.5, dose: 0.6, over: 60 }, time: DAY * 0.7 });
  assert.equal(sleepProblem(g), '');
  g.sleep = lieDown(g);
  g.s.time += 8 * HOUR;
  wakeUp(g);
  assert.ok(g.s.body!.health === 1 && g.s.body!.dose < 0.02);
  const { g: h, b } = ward(true, { body: sick(), time: DAY * 0.7 });
  startTreatment(h, b);
  assert.equal(sleepProblem(h), 'You are being treated');
});
