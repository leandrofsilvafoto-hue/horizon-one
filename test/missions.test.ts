import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crags } from '../src/crags.ts';
import { makeGame, stateToSave, suitAir, type Game } from '../src/game.ts';
import { ROUND, distance, near } from '../src/maths.ts';
import { mines } from '../src/mines.ts';
import { FOUNDATION, MISSIONS, aimNow, follow, followed, goalOf, standing, stepOf } from '../src/missions.ts';
import { PLACES, RING, labLeft, placeOf, solidAt, type PlaceId } from '../src/places.ts';
import { depositSpots, groundAt, roughness } from '../src/planet.ts';
import { TICK, catchUp, pressAction, tick } from '../src/simulation.ts';
import { scan } from '../src/finding.ts';
import { newBuilding, newState, readSave, stock, type State } from '../src/state.ts';
import { seams } from '../src/underground.ts';
import { fields } from '../src/vents.ts';

const wheels = (): Partial<State> => ({ upgrades: { light: true } as State['upgrades'], rover: { x: 20, z: 20, heading: 0, charge: 1, cargo: stock(), kind: 'light' } });
const start = (more: Partial<State> = {}): Game => makeGame({ ...newState('kestrel'), savedAt: 1, step: 'depot', ...more });
const run = (g: Game, seconds: number) => { for (let i = 0; i < seconds / TICK; i++) { g.s.oxygen = 1; tick(g); } };
const mission = (id: string) => MISSIONS.find(m => m.id === id)!;
/** Stand at the edge of a place, on the side away from what is solid there. */
function goTo(g: Game, id: PlaceId): void { const p = placeOf(id); g.s.x = p.x; g.s.z = p.z + p.r; g.s.inRover = false; run(g, 0.5); }
function study(g: Game, id: PlaceId): void {
  goTo(g, id);
  assert.deepEqual(g.use, { kind: 'place', place: id });
  pressAction(g);
  assert.ok(g.study, id + ' is being studied');
  g.events = [];
  run(g, placeOf(id).seconds + 0.2);
  assert.ok(g.events.some(e => e.type === 'finding' && e.place === id), id + ' gives a page to read');
}

test('places stand on level ground, clear of everything else, and can be walked up to', () => {
  for (const p of PLACES) {
    assert.ok(roughness(p.x, p.z, Math.min(p.r, 8)) < 2, p.id + ' is level');
    for (const c of crags) assert.ok(distance(c, p) > c.reach + 3, p.id + ' and a pillar');
    for (const d of depositSpots) if (!d.bare && d.mine === undefined) assert.ok(distance(d, p) > p.r, p.id + ' and ore');
    for (const m of mines) assert.ok(distance(m, p) > p.r + 8, p.id + ' and a mine');
    for (const s of seams) assert.ok(distance(s, p) > p.r, p.id + ' and a seam');
    for (const f of fields) assert.ok(distance(f, p) > f.radius, p.id + ' and a field');
    for (const w of solidAt(p)) assert.ok(distance(w, p) + w.r <= p.r + 3, p.id + ' keeps what is solid inside');
    for (const o of PLACES) if (o !== p) assert.ok(distance(o, p) > 100);
    assert.ok(Number.isFinite(groundAt(p.x, p.z)));
  }
  assert.ok(RING.every((o, i) => i === 0 || Math.hypot(o.x - RING[i - 1].x, o.z - RING[i - 1].z) > 4), 'there is room between the stones of the ring');
});

test('missions of their own open beside Foundation, which goes on', () => {
  const g = start();
  run(g, 0.1);
  assert.ok(MISSIONS.every(m => standing(g, m) === 'closed'));
  assert.equal(followed(g), null);
  assert.match(aimNow(g).label, /^Foundation \d+\/32$/);
  g.s.upgrades.light = true;
  run(g, 0.1);
  assert.equal(standing(g, mission('life')), 'open');
  assert.equal(followed(g), null, 'the screen stays with Foundation until told otherwise');
  const was = g.s.step;
  follow(g, 'life');
  assert.equal(aimNow(g).title, mission('life').steps[0].title);
  assert.ok(aimNow(g).around > 0 && distance(goalOf(g)!, placeOf('mat')) < aimNow(g).around, 'the circle on the map has the place in it');
  assert.equal(g.s.step, was);
  follow(g, FOUNDATION);
  assert.equal(followed(g), null);
});

test('with Foundation finished, an open mission takes its place on the screen', () => {
  const g = start({ step: 'home', foundZero: true });
  run(g, 0.1);
  assert.equal(followed(g)?.id, 'zero');
});

test('a place means nothing before its mission, is noticed when near, and a scan points to it', () => {
  const g = start();
  goTo(g, 'mat');
  assert.equal(g.use, null);
  g.s.upgrades.light = true;
  g.s.x = 127; g.s.z = -100;
  run(g, 0.1);
  g.events = [];
  scan(g);
  assert.ok(g.events.some(e => e.type === 'toast' && /not rock to the north/.test(e.text)));
  goTo(g, 'mat');
  assert.ok(g.s.missions!.seen!.includes('mat'));
  assert.equal(aimNow(g).around, 0);
});

test('walking off stops the study', () => {
  const g = start(wheels());
  run(g, 0.1);
  goTo(g, 'mat');
  pressAction(g);
  g.s.x += 30;
  run(g, 0.1);
  assert.equal(g.study, null);
  assert.ok(!g.s.missions!.studied);
});

test('Signs of life, from the first stain to the grove, with the samples examined while the game is closed', () => {
  const g = start(wheels());
  const air = suitAir(g);
  run(g, 0.1);
  study(g, 'mat'); study(g, 'garden');
  run(g, 0.1);
  assert.equal(stepOf(g, mission('life'))!.id, 'lab-mats');
  const hydro = newBuilding(1, 'hydro', 40, 40, 0, 1), sun = newBuilding(2, 'solar', 60, 40, 0, 1);
  g.s.buildings.push(hydro, sun); g.s.nextId = 3; g.s.cables.push({ a: 0, b: 1 }, { a: 1, b: 2 });
  g.s.x = 40; g.s.z = 40 + 9;
  run(g, 0.5);
  assert.deepEqual(g.use, { kind: 'lab', lab: 'mats' });
  pressAction(g);
  assert.ok(labLeft(g, 'mats')! > 1700);
  const back = makeGame(readSave(JSON.parse(JSON.stringify(stateToSave(g)))));
  const news = catchUp(back, 3600);
  assert.equal(labLeft(back, 'mats'), 0);
  assert.match(news, /samples/);
  run(back, 0.1);
  assert.equal(stepOf(back, mission('life'))!.id, 'grove');
  study(back, 'grove');
  run(back, 0.1);
  assert.equal(standing(back, mission('life')), 'done');
  assert.ok(Math.abs(suitAir(back) / air - 1.25) < 1e-9);
  assert.equal(standing(back, mission('builders')), 'open', 'the next chapter follows');
});

test('the trail of Commander Adeyemi ends with her charts', () => {
  const g = start({ foundZero: true });
  run(g, 0.1);
  for (const id of ['camp', 'lostRover', 'drill'] as const) study(g, id);
  run(g, 0.1);
  assert.equal(standing(g, mission('zero')), 'done');
  assert.ok(depositSpots.filter(d => d.kind === 'iridium' && !d.bare && d.mine === undefined).every(d => g.found.has(d.id)));
});

test('the ring wakes only with four power cells, and uses them', () => {
  const g = start();
  g.s.missions = { at: { life: 'done', builders: 'gate' }, studied: ['stone1', 'stone2', 'stone3'] };
  goTo(g, 'gate');
  pressAction(g);
  assert.equal(g.study, null);
  g.s.pack.powerCell = 5;
  study(g, 'gate');
  assert.equal(g.s.pack.powerCell, 1);
  run(g, 0.1);
  assert.equal(standing(g, mission('builders')), 'done');
});

test('nobody walks through what stands there, on either side of the line where the map joins up', () => {
  const g = start(), p = placeOf('gate'), stone = solidAt(p)[4];
  assert.ok(Math.abs(p.x) < ROUND / 2);
  g.s.x = stone.x + 0.1; g.s.z = stone.z;
  run(g, 0.2);
  assert.ok(distance(g.s, stone) >= stone.r, 'pushed out');
  assert.ok(distance(near(p, g.s), g.s) < 1e-6 || ROUND > 0);
});

test('saves with missions are checked, and old ones without them still open', () => {
  const g = start({ foundZero: true });
  run(g, 0.1);
  const raw = JSON.parse(JSON.stringify(stateToSave(g)));
  assert.deepEqual(readSave(raw).missions, g.s.missions);
  assert.throws(() => readSave({ ...raw, missions: { at: { life: 4 } } }));
  assert.throws(() => readSave({ ...raw, missions: { at: {}, lab: { mats: 'soon' } } }));
  delete raw.missions;
  assert.equal(readSave(raw).missions, undefined);
  // A step that has since been taken out of its mission does not get anybody stuck.
  const old = start({ foundZero: true, missions: { at: { zero: 'gone' } } });
  run(old, 0.1);
  assert.equal(stepOf(old, mission('zero'))!.id, 'camp');
});
