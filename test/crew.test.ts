import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLD, CREW, DAY, HOUR, RECIPES, type BuildingKind } from '../src/data.ts';
import { makeGame, pace, stateToSave, type Game } from '../src/game.ts';
import { startJob } from '../src/jobs.ts';
import { distance } from '../src/maths.ts';
import { airFor, crewOf, digFrom, doingOf, giveOrder, loadOf, personNear, shortOf, trouble } from '../src/people.ts';
import { begin, catchUp, pressAction, tick } from '../src/simulation.ts';
import { SHIP, isSite, newBuilding, newState, readSave, stock, trayOf, type State } from '../src/state.ts';
import { STATIONS, offShip } from '../src/aboard.ts';
import { quarrySpots } from '../src/pillars.ts';
import { seams } from '../src/underground.ts';

/** A base with power, along a line east of the ship. Building ids count from 1, and the first two are always the quarters and an oxygen plant. */
function base(kinds: BuildingKind[] = [], more: Partial<State> = {}): Game {
  const all: BuildingKind[] = ['habitat', 'oxygen', ...kinds, 'reactor'];
  const buildings = all.map((k, i) => ({ ...newBuilding(i + 1, k, 24 + i * 17, 6, 0, 1), ...(k === 'habitat' ? { tray: stock({ meals: 60, water: 60 }) } : {}) }));
  const g = makeGame({ ...newState('helix'), savedAt: 1, step: 'home', crew: 4, called: true, x: 0, z: -30, buildings, nextId: 30, cables: all.map((_, i) => ({ a: i, b: i + 1 })), ...more });
  begin(g);
  tick(g);
  return g;
}
const run = (g: Game, seconds: number) => { for (let i = 0; i < seconds * 60; i++) { g.s.oxygen = 1; tick(g); } };
const find = (g: Game) => { for (const d of g.deposits) if (distance(d, { x: 0, z: 0 }) < 200) g.found.add(d.id); };

test('without orders the crew only stroll about, and nothing moves by itself', () => {
  const g = base(['foundry']), before = JSON.stringify(g.s.stores);
  trayOf(g.s.buildings[2]).ironBar = 20;
  assert.equal(crewOf(g).length, 4);
  run(g, 200);
  assert.equal(JSON.stringify(g.s.stores), before);
  assert.equal(g.s.buildings[2].tray!.ironBar, 20);
});

test('someone told to dig brings the mineral where you said, on foot', () => {
  const g = base(['foundry']), p = crewOf(g)[1], start = g.deposits.reduce((n, d) => n + d.amount, 0);
  g.found.clear();
  giveOrder(g, p, { job: 'mine', item: 'iron', to: 3 });
  tick(g);
  assert.match(doingOf(g, p)!.task.text, /No iron on the map/);
  find(g);
  assert.ok(digFrom(g, 'iron', 3)! < CREW.reach);
  run(g, 60);
  assert.ok(loadOf(p) > 0, doingOf(g, p)!.task.text);
  assert.equal(trayOf(g.s.buildings[2]).iron, 0, 'nothing arrives before it is carried there');
  run(g, 330);
  assert.equal(trayOf(g.s.buildings[2]).iron, CREW.pack * 2, 'two full loads');
  assert.equal(g.s.mined.iron, 0, 'the commander learns nothing from it');
  assert.ok(g.deposits.reduce((n, d) => n + d.amount, 0) <= start - CREW.pack);
});

test('someone told to carry fetches only what the place can use', () => {
  const g = base(['foundry', 'workshop']), p = crewOf(g)[0], foundry = trayOf(g.s.buildings[2]);
  Object.assign(foundry, { ironBar: 12, glass: 5, titanBar: 4, iron: 30 });
  giveOrder(g, p, { job: 'carry', from: 3, to: 4 });
  run(g, 60);
  const there = trayOf(g.s.buildings[3]);
  assert.deepEqual([there.ironBar, there.glass, there.iron], [12, 5, 0], JSON.stringify([there, p.load, doingOf(g, p)!.task.text]));
  assert.equal(foundry.iron, 30, 'the ore stays for the furnace');
});

test('they supply a building site, and the order ends when all is there', () => {
  const g = base([], { stores: stock({ iron: 100, silica: 100, meals: 9 }) }), p = crewOf(g)[0];
  const site = { ...newBuilding(20, 'solar', 30, 40, 0), fed: stock() };
  g.s.buildings.push(site);
  giveOrder(g, p, { job: 'carry', from: SHIP, to: 20 });
  run(g, 120);
  assert.ok(!isSite(site));
  assert.deepEqual([g.s.stores.iron, g.s.stores.silica, g.s.stores.meals], [100 - BLD.solar.cost.iron!, 100 - BLD.solar.cost.silica!, 9]);
  assert.equal(p.order, null);
  assert.equal(loadOf(p), 0);
});

test('a helper makes work go faster, more so with the right trade', () => {
  const time = (who: number | null) => {
    const g = base(['foundry']), b = g.s.buildings[2];
    trayOf(b).iron = 60;
    if (who !== null) giveOrder(g, crewOf(g)[who], { job: 'work', at: 3 });
    run(g, 40);
    startJob(g, 3, 'ironBar');
    for (let i = 0; ; i++) { tick(g); if (!b.jobs.length) return i / 60; if (i > 60 * 500) throw new Error('never done'); }
  };
  const alone = time(null), with0 = time(0), sato = time(3);
  assert.ok(Math.abs(alone - RECIPES.ironBar.time) < 1);
  assert.ok(Math.abs(with0 - alone / (1 + CREW.help)) < 2, `${with0}`);
  assert.ok(Math.abs(sato - alone / (1 + CREW.help * CREW.better)) < 2, `${sato}`);
});

test('a rig digs faster with someone at it, and its ore is hauled when someone is told to', () => {
  const seam = seams.find(o => o.kind === 'iron')!;
  const g = base(), rig = { ...newBuilding(20, 'rig', seam.x, seam.z, Math.atan2(-seam.x, -seam.z), 1), seam: seam.id, ore: 30 };
  g.s.buildings.push(rig); g.s.cables.push({ a: 1, b: 20 });
  giveOrder(g, crewOf(g)[1], { job: 'work', at: 20 });
  giveOrder(g, crewOf(g)[0], { job: 'carry', from: 20, to: SHIP });
  run(g, 150);
  assert.ok(pace(g, rig) > 1.7);
  assert.ok(g.s.stores.iron >= 20, String(g.s.stores.iron));
});

test('they eat and drink from their quarters, and stop work without', () => {
  const g = base(['foundry']), p = crewOf(g)[0], home = g.s.buildings[0].tray!;
  giveOrder(g, p, { job: 'work', at: 3 });
  Object.assign(p, { food: 0.3, water: 0.3 });
  run(g, 90);
  assert.ok(p.food > 0.9 && p.water > 0.9);
  assert.deepEqual([home.meals, home.water], [59, 59]);
  home.meals = home.water = 0;
  g.s.stores.meals = 0;
  run(g, 30);
  assert.ok(pace(g, g.s.buildings[2]) > 1);
  p.water = 0;
  g.events.length = 0;
  run(g, 1);
  assert.equal(pace(g, g.s.buildings[2]), 1);
  assert.match(trouble(g, p), /thirsty/);
  assert.equal(shortOf(g), '1 thirsty');
  assert.equal(g.events.filter(e => e.type === 'radio').length, 1, 'said once');
  home.water = 5;
  run(g, 60);
  assert.equal(trouble(g, p), '');
  assert.ok(pace(g, g.s.buildings[2]) > 1, 'and back to work by themselves');
});

test('no running oxygen plant, no work outside', () => {
  const g = base(['foundry']);
  assert.equal(airFor(g), 4);
  giveOrder(g, crewOf(g)[0], { job: 'work', at: 3 });
  run(g, 60);
  g.s.buildings[1].off = true;
  run(g, 1);
  assert.equal(pace(g, g.s.buildings[2]), 1);
  assert.equal(shortOf(g), '4 without air');
});

test('at night whoever has a bed sleeps', () => {
  const g = base(['foundry'], { time: DAY * 0.5 + 2 * HOUR }), p = crewOf(g)[0];
  giveOrder(g, p, { job: 'work', at: 3 });
  p.rest = 0.5;
  run(g, 45);
  assert.ok(pace(g, g.s.buildings[2]) > 1);
  run(g, 120);
  assert.equal(doingOf(g, p)!.task.text, 'Asleep');
  assert.ok(p.rest > 0.55);
  g.s.time = DAY * 1.05;
  run(g, 30);
  assert.ok(pace(g, g.s.buildings[2]) > 1, 'up again in the morning');
});

test('while the game is closed they carry on with their orders until the food or water is gone', () => {
  const g = base(['foundry']);
  find(g);
  giveOrder(g, crewOf(g)[1], { job: 'mine', item: 'iron', to: SHIP });
  const news = catchUp(g, 3 * 3600);
  assert.ok(g.s.stores.iron > 100 && g.s.stores.iron < 900, String(g.s.stores.iron));
  assert.match(news, /your crew moved/);
  assert.ok(g.s.buildings[0].tray!.meals < 60 && g.s.buildings[0].tray!.meals > 40);
  const more = catchUp(g, 40 * 3600), iron = g.s.stores.iron;
  assert.match(more, /Your crew need you: 4 (thirsty|hungry)/);
  catchUp(g, 8 * 3600);
  assert.equal(g.s.stores.iron, iron, 'nobody works on an empty stomach');
});

test('an hour played and an hour away give about the same', () => {
  const of = (go: (g: Game) => void) => { const g = base(); find(g); g.s.big = { next: Infinity }; /* no storm, which would hurt them only in the hour that is played */ giveOrder(g, crewOf(g)[1], { job: 'mine', item: 'iron', to: SHIP }); go(g); return g.s.stores.iron; };
  const played = of(g => run(g, 3600)), away = of(g => { catchUp(g, 3600); });
  console.log(`  an hour of digging: ${played} played, ${away} away`);
  assert.ok(Math.abs(played - away) <= played * 0.25);
});

test('orders and what they carry are kept in the save, and odd ones are refused or dropped', () => {
  const g = base(['foundry']), p = crewOf(g)[2];
  giveOrder(g, p, { job: 'carry', from: 3, to: SHIP, item: 'glass' });
  p.load = { glass: 7 };
  const saved = JSON.parse(JSON.stringify(stateToSave(g))), back = readSave(saved);
  assert.deepEqual(back.people![2], JSON.parse(JSON.stringify(p)));
  assert.throws(() => readSave({ ...saved, people: [{ ...p, load: { glass: -4 } }] }));
  assert.throws(() => readSave({ ...saved, people: [{ ...p, order: { job: 'dance' } }] }));
  const h = makeGame({ ...back, buildings: back.buildings.filter(b => b.kind !== 'foundry'), cables: [] });
  begin(h);
  tick(h);
  assert.equal(h.s.people![2].order, null);
});

test('an older save with a crew gives them names and says they wait', () => {
  const old: any = stateToSave(base());
  delete old.people;
  const g = makeGame(readSave(old));
  begin(g);
  catchUp(g, 5 * 24 * 3600);
  assert.equal(g.s.people, undefined, 'nobody starved while the older version was closed');
  tick(g);
  assert.equal(g.s.people!.length, 4);
  assert.ok(g.events.some(e => e.type === 'radio' && /waiting for orders/.test(e.text)));
});

test('walk up to one of them and the button opens their orders', () => {
  const g = base(), p = crewOf(g)[0];
  g.deposits.forEach(d => { d.amount = 0; });
  Object.assign(p, { x: 0, z: -62 }); Object.assign(g.s, { x: 0, z: -60 });
  tick(g);
  assert.equal(personNear(g, g.s, 2.6), p);
  assert.equal(g.use?.kind, 'crew');
  g.events.length = 0;
  pressAction(g);
  assert.ok(g.events.some(e => e.type === 'openCrew' && e.who === p.who));
});

test('they fetch stone and sand from a quarry, each in the right amount', () => {
  const g = base(), p = crewOf(g)[0], q = quarrySpots.filter(o => distance(o, { x: 0, z: 0 }) < 160)[0];
  g.s.buildings.push({ ...newBuilding(20, 'quarry', q.x, q.z, q.angle, 1), seam: q.id, tray: stock({ stone: 9, sand: 5 }) });
  giveOrder(g, p, { job: 'carry', from: 20, to: SHIP });
  for (let i = 0; i < 300 && loadOf(p) === 0; i++) run(g, 1);
  assert.deepEqual([p.load.stone, p.load.sand], [9, 5], doingOf(g, p)!.task.text);
  assert.equal(trayOf(g.s.buildings.at(-1)!).stone, 0);
  giveOrder(g, p, { job: 'carry', from: 20, item: 'sand', to: SHIP });
  run(g, 200);
  assert.ok(g.s.stores.stone >= 9 && g.s.stores.sand >= 5);
});

test('a night the commander sleeps through rests the crew as well', () => {
  const g = base([], { time: 0.5 * DAY + 2 * HOUR }), p = crewOf(g)[0], bunk = STATIONS.find(o => o.id === 'bunk')!;
  p.rest = 0.2;
  Object.assign(g.s, offShip(g.ship.heading, bunk));
  tick(g); pressAction(g);
  assert.ok(g.sleep);
  for (let i = 0; i < 3600 && g.sleep; i++) tick(g);
  assert.equal(g.sleep, null);
  assert.ok(p.rest > 0.9, String(p.rest));
  assert.ok(p.food > 0.7, 'a night in bed makes nobody starve');
});
