// What the commander hears while you play: steps, vehicles, drills, work in the buildings, and the planet itself. Runs every frame, and never changes the game.
import type { AlienCall, AlienKind, Tier } from './aliens.ts';
import type { Mark } from './weapons.ts';
import { vents as cracks } from './air.ts';
import type { BuildingKind, DepositKind, WeaponId } from './data.ts';
import { CREW_FILM, descent } from './flight.ts';
import { landingSite, me, sunHeight, type Game } from './game.ts';
import { activeJob } from './jobs.ts';
import { clamp, distance, near as thisSide, smooth, type Point } from './maths.ts';
import { isBelow } from './mines.ts';
import { crewScore, playMood, playScore, stopScore } from './music.ts';
import { alarmOn } from './calendar.ts';
import { metalAt } from './falling.ts';
import { covered, dustAt, flareAt } from './storms.ts';
import { portShip } from './port.ts';
import { canWork, isPowered } from './power.ts';
import { SIREN, anyOf, hum, shot, siren, type How } from './sound.ts';
import type { Building } from './state.ts';
import { isSite } from './state.ts';
import { isMachine, rigWorking } from './underground.ts';
import { underWay, wallMiddle, wallsOf } from './walls.ts';
import { fields, lava } from './vents.ts';
import { kindOf, vehicleOf } from './vehicles.ts';

const { sin, cos, min, max, random, floor, PI } = Math;
const takes = (name: string, many: number) => Array.from({ length: many }, (_, i) => name + i);
const STEP = takes('step', 4), FLOOR = takes('floor', 2), ROCK = takes('rock', 4), ICE = takes('ice', 2), ORE = takes('ore', 2), BLOB = takes('blob', 2), GUSH = takes('gush', 2), HAMMER = takes('hammer', 4);

/* ---------- Where the ears are ---------- */

let ears: Point = { x: 0, z: 0 }, yaw = 0, walled = false, time = 0;
/** 1 beside it, 0 from reach metres on. */
const near = (p: Point, reach: number) => clamp(1 - distance(p, ears) / reach, 0, 1) ** 1.8;
/** Left or right on the screen. Something at your feet comes from the middle. */
const side = (p: Point) => { const q = thisSide(ears, p), x = q.x - ears.x, z = q.z - ears.z; return clamp((x * cos(yaw) - z * sin(yaw)) / (distance(p, ears) + 9), -0.8, 0.8); };
/** Far away and through walls, only the deep part of a sound arrives. */
const dull = (p: Point, reach: number, indoors = false) => walled && !indoors ? 480 : 1200 + 13000 * near(p, reach);

type Heard = { level: number; how: How };
const loudest = new Map<string, Heard>();
/** Many machines can ask for the same loop. Only the loudest is played, so a big base does not turn into a roar. */
function ask(name: string, p: Point, reach: number, level: number, how: How = {}, indoors = false): void {
  level *= near(p, reach) * (walled && !indoors ? 0.4 : 1);
  const had = loudest.get(name);
  if (level > 0.004 && level > (had?.level ?? 0)) loudest.set(name, { level, how: { pan: side(p), cut: dull(p, reach, indoors), ...how } });
}
const once = (names: string[], p: Point, reach: number, gain: number, how: How = {}, indoors = false) => anyOf(names, { gain: gain * near(p, reach) * (walled && !indoors ? 0.35 : 1), pan: side(p), cut: dull(p, reach, indoors), wet: 0.2, bus: 'world', ...how });

/** A single sound from a place: a gate that moves, a turret that fires. */
export function heardAt(name: 'gate' | 'turret', p: Point): void {
  if (name === 'gate') { once(['servo'], p, 45, 0.5, { rate: 0.6 }); once(['door'], p, 45, 0.3, { rate: 0.7 }); } else { once(['pulse'], p, 110, 0.5, { rate: 1.7 }); once(['thud'], p, 70, 0.35, { rate: 1.6 }); }
}

/** When each thing that sounds now and then is next heard. */
const later = new Map<string, number>();
function nowAndThen(key: string, least: number, most: number): boolean {
  const due = later.get(key);
  if (due !== undefined && time < due) return false;
  later.set(key, time + least + random() * (most - least));
  return due !== undefined;
}

/* ---------- Work ---------- */

/** What each building sounds like. idle: whenever it has power. work: while it is making something. tools: heard now and then while it works. */
type Work = { idle?: [string, number, number?][]; work?: [string, number, number?][]; tools?: [string[], number, number?]; every?: [number, number] };
const WORK: Partial<Record<BuildingKind, Work>> = {
  foundry: { idle: [['furnace', 0.12, 0.7]], work: [['furnace', 0.9], ['deep', 0.35]], tools: [[...HAMMER, 'scrape', 'clatter'], 0.5, 0.85], every: [1.6, 5] },
  workshop: { idle: [['hum', 0.1]], work: [['bench', 0.42]], tools: [['ratchet', 'screw', 'weld', 'hammer1', 'hammer3', 'drop'], 0.6], every: [0.9, 3.2] },
  armory: { idle: [['hum', 0.12, 0.65]], work: [['bench', 0.3, 0.9], ['grind', 0.08, 1.2]], tools: [['ratchet', 'screw', 'clank', 'hammer1', 'gunRack'], 0.5, 0.95], every: [1.4, 4.6] },
  depot: { idle: [['hum', 0.08, 0.8]], work: [['bench', 0.22, 0.75]], tools: [['ratchet', 'weld', 'winch', 'hammer0', 'hammer2', 'clank'], 0.5, 0.85], every: [1, 3.6] },
  oxygen: { idle: [['pump', 0.1, 0.6]], work: [['pump', 0.32, 0.8], ['water', 0.14]] },
  hydro: { idle: [['water', 0.13]], work: [['water', 0.3], ['pump', 0.08, 0.7]] },
  habitat: { idle: [['hum', 0.08, 1.2]], work: [['kitchen', 0.5]], tools: [['drop', 'tap'], 0.16], every: [3, 8] },
  medical: { idle: [['hum', 0.1, 1.4]], work: [['pump', 0.1, 0.8]], tools: [['call'], 0.06, 1.6], every: [1.2, 1.3] },
  comms: { idle: [['hum', 0.12, 1.3]], work: [['hum', 0.4, 1.6]], tools: [['call'], 0.2], every: [1.4, 3.4] },
  command: { idle: [['hum', 0.14]], tools: [['call', 'tap'], 0.07], every: [5, 14] },
  reactor: { idle: [['deep', 0.55, 0.9], ['hum', 0.3, 0.6]] },
  battery: { idle: [['hum', 0.1, 1.5]] },
  spaceport: { idle: [['hum', 0.1, 0.7]] },
  turret: { idle: [['hum', 0.07, 1.8]], work: [['servo', 0.1, 1.3]] },
  searchlight: { idle: [['hum', 0.07, 1.6]] },
};
const BUILD = [...HAMMER, 'screw', 'ratchet', 'weld', 'winch', 'scrape', 'clatter'];

function work(g: Game, here: Building | null): void {
  const sites: (Point & { id: number })[] = wallsOf(g.s).filter(w => underWay(w) && distance(w.a, ears) < 75).map(w => ({ ...wallMiddle(w), id: w.id }));
  for (const b of g.s.buildings) {
    if (distance(b, ears) > 75) continue;
    if (b.built < 1 || b.improving) { if (!isSite(b)) sites.push(b); if (b.built < 1) continue; }
    const indoors = b === here;
    if (isMachine(b.kind)) {
      if (!rigWorking(g, b)) continue;
      if (b.kind === 'quarry') { ask('hammerDrill', b, 80, 0.42, { rate: 0.42 }); ask('gravel', b, 60, 0.35, { rate: 0.5 }); ask('deep', b, 60, 0.45, { rate: 0.8 }); if (nowAndThen('yard' + b.id, 1.5, 4)) once([...ROCK, 'clatter'], b, 60, 0.45, { rate: 0.6 }); }
      else if (b.kind === 'rig') { ask('rig', b, 70, 0.6, { rate: 0.8 }); ask('deep', b, 45, 0.4); if (nowAndThen('rig' + b.id, 2, 5)) once([...ROCK, 'clank'], b, 50, 0.4, { rate: 0.7 }); }
      else ask('pump', b, 40, 0.26, { rate: 0.65 });
      continue;
    }
    const w = WORK[b.kind], reach = indoors ? 60 : 38;
    if (!w || !isPowered(g, b)) continue;
    const busy = !!activeJob(b) && canWork(g, b);
    for (const [name, level, rate] of w.idle ?? []) ask(name, b, reach, level * (indoors ? 1.5 : 1), { rate }, indoors);
    if (busy) for (const [name, level, rate] of w.work ?? []) ask(name, b, reach, level * (indoors ? 1.25 : 1), { rate }, indoors);
    if (w.tools && w.every && (busy || !w.work) && nowAndThen('work' + b.id, ...w.every)) once(w.tools[0], b, reach, w.tools[1], { rate: w.tools[2], wet: indoors ? 0.4 : 0.2 }, indoors);
  }
  // Two building sites at most, the closest ones.
  for (const b of sites.sort((p, q) => distance(p, ears) - distance(q, ears)).slice(0, 2)) if (nowAndThen('site' + b.id, 0.35, 1.5)) once(BUILD, b, 60, 0.62, { rate: 0.95 });
}

/* ---------- Drilling ---------- */

/** Hard rock slows a drill down, so it growls deeper. */
const HARD: Record<DepositKind, number> = { ice: 1.18, sand: 1.2, silica: 1.08, stone: 0.9, copper: 1.02, iron: 1, lithium: 0.95, titan: 0.84, uranium: 0.78, iridium: 0.74 };
/** Every tool has a voice of its own. */
let drillOn = false;
function drilling(g: Game, push: number): void {
  // It runs down when the button is let go.
  if (drillOn && !(g.mining && g.target && !g.s.inRover && !g.s.upgrades.drill)) { drillOn = false; shot('drillStop', { gain: 0.42, wet: isBelow(ears) ? 0.35 : 0.08 }); }
  if (g.mining && g.dig) { // the excavator: a breaker on rock, a bucket through sand, and its engine under load
    const rock = g.dig.kind === 'stone', slow = 1 + 0.05 * sin(time * 2.4);
    hum('diesel', 0.62, { rate: 0.62 * slow, bus: 'near', key: 'tool diesel' });
    hum('pump', 0.24, { rate: 0.8 * slow, bus: 'near', key: 'tool pump' });
    if (rock) hum('hammerDrill', 0.5, { rate: 0.5, bus: 'near', key: 'tool hammerDrill' }); else hum('gravel', 0.45 + 0.3 * sin(time * 2.4), { rate: 0.55, cut: 3200, bus: 'near', key: 'tool gravel' });
    return;
  }
  if (!g.mining || !g.target) return;
  const k = HARD[g.target.kind] * (1 + 0.03 * sin(time * 9) + 0.02 * sin(time * 23)), up = g.s.upgrades, tough = g.target.kind === 'uranium' || g.target.kind === 'iridium', wet = isBelow(ears) ? 0.35 : 0.08;
  const run = (name: string, level: number, rate: number) => hum(name, level, { rate: rate * k, wet, bus: 'near', key: 'tool ' + name });
  if (g.s.inRover) {
    if (tough) { run('grind', 0.65, 0.62); run('drill', 0.3, 0.42); run('deep', 0.5, 1.1); } // the core drill
    else { run('hammerDrill', 0.62, 0.72); run('diesel', 0.4, 1.25); } // the drill arm: a hammer on a long lever
  } else if (up.core && (tough || g.target.kind === 'titan')) { run('drill', 0.42, 0.6); run('grind', 0.42, 1.15); } // a diamond bit in the cutter
  else if (up.drill) { run('pulse', 0.62, 1); run('jet', 0.14, 1.7); } // the pulse cutter: electric and sharp
  else { // the hand drill: a heavy motor that slows down as it is pushed, a hammer inside, and the rock that gives way
    if (!drillOn) shot('drillStart', { gain: 0.4, wet });
    drillOn = true;
    run('drillMotor', 0.4 + 0.1 * push, 1.08 - 0.13 * push); run('drillHammer', 0.2 + 0.55 * push, 1.03 - 0.05 * push); run('gravel', 0.05 + 0.24 * push, 0.9);
  }
}
/** One unit has come loose. */
export function minedSound(kind: DepositKind, inRover: boolean): void {
  const wet = isBelow(ears) ? 0.4 : 0.12, rate = inRover ? 0.75 : 1;
  if (kind === 'ice') anyOf(ICE, { gain: 0.5, rate, wet });
  else { anyOf(ROCK, { gain: inRover ? 0.7 : 0.55, rate, wet }); if (kind !== 'silica' && kind !== 'stone' && kind !== 'sand') anyOf(ORE, { gain: 0.16, rate: rate * 1.25, wet }); }
}

/* ---------- Weapons ---------- */

/** Each weapon has its own voice, in layers: the crack, the body, and the air that carries it away. In a mine it rings for longer. */
export function gunSound(id: WeaponId): void {
  const wet = isBelow(ears) ? 0.9 : 0.3, r = 0.96 + random() * 0.08;
  if (id === 'pistol') { shot('gunSmall', { gain: 0.6, rate: 1.05 * r, wet }); return; }
  if (id === 'rifle') { anyOf(['gunFast0', 'gunFast1'], { gain: 0.5, rate: r, wet: wet * 0.7 }); return; }
  if (id === 'shotgun') { shot('gunBig', { gain: 0.85, rate: 0.95 * r, wet }); shot('gunPump', { gain: 0.45, wait: 0.38, rate: r }); return; }
  shot('gunPlasma', { gain: 0.8, rate: 0.9 * r, wet }); shot('boom', { gain: 0.35, rate: 1.5, wet });
}
/** The cannon on the rover: the rails let go, the whole cabin rings, and the blast follows from where it landed. */
export function cannonSound(e: { end: Point; hit: boolean; level: 1 | 2 }): void {
  const r = (e.level > 1 ? 0.82 : 1) * (0.97 + random() * 0.06);
  shot('gunPlasma', { gain: 0.95, rate: 0.55 * r, wet: 0.6 }); shot('gunBig', { gain: 0.9, rate: 0.6 * r, wet: 0.6 }); shot('boom', { gain: 0.8, rate: 1.15 * r, wet: 0.5 }); shot('gunPump', { gain: 0.5, wait: 0.55, rate: 0.6 });
  if (e.hit) { once(['gunBurst'], e.end, 200, 1, { rate: 0.8, wet: 0.6 }); once(['boom'], e.end, 220, 1, { rate: 0.75 }); }
}
export function burstSound(p: Point): void { once(['gunBurst'], p, 130, 1, { wet: 0.5 }); once(['boom'], p, 130, 0.8, { rate: 0.9 }); }
export function struckSound(p: Point, down: boolean, kind?: Mark['kind']): void {
  if (kind === 'alien' || kind === 'nest') return once(BLOB, p, 80, 0.3, { rate: 1.7 + random() * 0.4 });
  once(down ? ['clatter'] : ['ore0', 'ore1'], p, 90, down ? 0.7 : 0.35, { rate: down ? 0.8 : 1.4 });
  if (down) once(['boom'], p, 90, 0.5, { rate: 1.7 });
}

/** What the creatures sound like. Each kind has a voice of its own size. */
export function alienSound(e: Point & { name: AlienCall; what: AlienKind; tier: Tier }): void {
  const boss = e.what === 'matriarch' ? 0.5 : e.what === 'colossus' ? 0.34 : 0, big = e.what === 'breaker', tall = e.what === 'spitter', r = (boss || (big ? 0.62 : tall ? 0.85 : 1.15) * [1, 0.88, 0.76][e.tier - 1]) * (0.92 + random() * 0.16);
  if (boss && e.name === 'notice') { once(['beastRoar'], e, 320, 1, { rate: r, wet: 0.8 }); return once(['boom'], e, 320, 0.8, { rate: 0.5 }); }
  if (boss && e.name === 'bite') { once(['beastBite0', 'beastBite1'], e, 200, 1, { rate: r }); return once(['boom', 'thud'], e, 240, 1, { rate: 0.7 }); }
  if (boss && e.name === 'die') { once(['beastRoar'], e, 400, 1, { rate: r * 0.8, wet: 1 }); once(['beastDie0', 'beastDie1'], e, 400, 1, { rate: r, wait: 0.9 }); return once(['boom'], e, 400, 1, { rate: 0.45, wait: 1.6 }); }
  if (e.name === 'notice') once(big ? ['beastRoar'] : ['beastHiss0', 'beastHiss1'], e, 110, big ? 1 : 0.7, { rate: r });
  else if (e.name === 'bite') { once(['beastBite0', 'beastBite1'], e, 60, big ? 0.9 : 0.5, { rate: r }); if (big) once(['boom', 'thud'], e, 110, 0.6, { rate: 1.2 }); }
  else if (e.name === 'spit') once(['beastSpit'], e, 90, 0.7, { rate: r });
  else if (e.name === 'splash') once([...BLOB, 'beastSplash'], e, 70, 0.6, { rate: 0.9 + random() * 0.2 });
  else if (e.name === 'die') once(['beastDie0', 'beastDie1'], e, 100, big ? 1 : 0.75, { rate: r });
  else if (e.name === 'burst') { once(['beastDie0'], e, 200, 1, { rate: 0.5 }); once(['boom'], e, 200, 1, { rate: 0.7 }); }
  else shot('beastRoar', { gain: 0.5, rate: 0.55, wet: 1, cut: 2200 }); // an attack begins, from far off
}
/** A guard's rifle, from where they stand. */
export const guardSound = (p: Point): void => once(['gunFast0', 'gunFast1'], p, 120, 0.4);
/** A bite on the commander's own suit. */
export function hurtSound(share: number): void { anyOf(['clatter', 'thud'], { gain: min(0.8, 0.3 + share * 3), rate: 0.8 + random() * 0.2 }); }

/* ---------- Moving ---------- */

let stepped = 0, speedWas = 0, pull = 0;
function moving(g: Game, d: number, here: unknown): void {
  if (g.s.inRover) {
    const kind = kindOf(g.s.rover!), v = clamp(g.speed / vehicleOf(g.s.rover!).speed, 0, 1.2);
    pull += (clamp((g.speed - speedWas) / max(d, 0.001) / 3.4, 0, 1) - pull) * min(1, d * 5); // pulling away is louder than rolling
    // The light one is all electric and whines, the excavator growls and clatters on its tracks.
    const [whine, growl, pitch] = { light: [1.25, 0, 1.35], heavy: [1, 1, 1], digger: [0.45, 1.45, 0.72] }[kind];
    hum('motor', (0.08 + 0.34 * v + 0.2 * pull) * whine, { rate: (0.55 + v * 0.85 + pull * 0.12) * pitch, bus: 'near' });
    if (growl) hum('diesel', (0.26 + 0.22 * v + 0.2 * pull) * growl, { rate: (0.8 + v * 0.6) * pitch, bus: 'near' });
    if (kind === 'digger' && v > 0.08 && nowAndThen('track', 0.1 / v, 0.16 / v)) once(['clank'], ears, 10, 0.1, { rate: 1.5, bus: 'near' });
    hum('gravel', 0.42 * v ** 0.8, { rate: 0.65 + v * 0.5, cut: 1500 + 5000 * v, bus: 'near' });
    if (v > 0.35 && nowAndThen('bump', 0.4, 1.8)) anyOf([...ROCK, 'thud'], { gain: 0.13 * v, rate: 0.6, pan: random() - 0.5 });
  }
  speedWas = g.speed;
  const step = floor(g.walked / PI);
  if (step !== stepped && g.stride > 0) anyOf(here ? FLOOR : STEP, { gain: (here ? 0.2 : 0.36) * (0.5 + 0.5 * g.stride), pan: step % 2 ? 0.12 : -0.12, wet: here || isBelow(ears) ? 0.3 : 0.03 });
  stepped = step;
}

/* ---------- The planet ---------- */

/** The counter on the suit ticks faster the more radiation comes in. Plain sunlight is silent. */
function counter(g: Game, d: number): void {
  const often = min(24, max(0, g.exposed - 0.0006) * 1500);
  if (random() < often * d) shot('tap', { gain: 0.16 + random() * 0.1, rate: 3.1 + random() * 0.5, wet: 0 });
}
/** The wind of a dust storm with sand in it, and the crackle of a solar storm. */
function storm(g: Game, gust: number): void {
  const dust = dustAt(g.s), burn = flareAt(g.s), soft = walled ? 0.4 : 1;
  if (dust > 0.02) {
    const howl = 0.6 + 0.4 * sin(time * 0.43) * sin(time * 0.19 + 1);
    hum('wind', 0.75 * dust * (0.6 + 0.4 * gust) * soft, { key: 'gale', rate: 0.72 + 0.35 * howl, cut: walled ? 420 : 1400 + 3200 * howl, pan: 0.35 * sin(time * 0.17) });
    hum('steam', 0.3 * dust * howl * soft, { key: 'sand', rate: 0.6, cut: walled ? 500 : 5200, pan: -0.3 * sin(time * 0.17) });
    hum('deep', 0.3 * dust * soft, { key: 'storm deep', rate: 0.55 });
    if (!walled && nowAndThen('grit', 0.3, 1.6)) anyOf(ROCK, { gain: 0.05 * dust, rate: 2.4, pan: random() * 1.6 - 0.8 });
    if (walled && nowAndThen('creak', 5, 14)) shot('scrape', { gain: 0.09 * dust, rate: 0.45, pan: random() - 0.5, wet: 0.5 });
  }
  if (burn > 0.02) {
    hum('deep', 0.55 * burn * soft, { key: 'flare deep', rate: 0.7 + 0.12 * sin(time * 1.9) });
    hum('hum', 0.2 * burn * soft, { key: 'flare hum', rate: 2.1 + 0.25 * sin(time * 0.8), cut: walled ? 700 : 5000, pan: 0.5 * sin(time * 0.37) });
    if (nowAndThen('crackle', 0.15, 1.1)) shot('weld', { gain: 0.16 * burn * soft, rate: 1.5 + random(), pan: random() * 1.6 - 0.8, cut: covered(g) ? 900 : 7000, wet: 0.5 });
  }
}
/** Metal that hammers on the ground and on the roof, and the howl of what comes down. */
function falls(g: Game): void {
  const rain = metalAt(g.s);
  for (const f of g.falls) ask('jet', f, 95, 0.85 * (1 - f.left / 3.2) ** 2, { rate: 1.9 - 0.9 * (1 - f.left / 2.8) });
  if (rain < 0.02) return;
  hum('steam', 0.32 * rain * (walled ? 0.35 : 1), { key: 'metal hiss', rate: 1.25, cut: walled ? 900 : 9000 });
  hum('gravel', 0.5 * rain, { key: 'metal drum', rate: walled ? 0.8 : 1.5, cut: walled ? 1500 : 7000, wet: walled ? 0.5 : 0.1 });
  if (nowAndThen('ping', 0.05, 0.22)) anyOf(walled ? ['clank', 'drop', 'ore0'] : ['ore0', 'ore1', 'drop'], { gain: (walled ? 0.11 : 0.15) * rain * (0.4 + random()), rate: 1.3 + random() * 0.9, pan: random() * 1.7 - 0.85, cut: walled ? 2600 : 9000, wet: walled ? 0.5 : 0.15 });
}
export function impactSound(p: Point & { size: number }): void {
  const big = p.size / 5;
  once(['boom'], p, 300, 0.5 + 0.4 * big, { rate: 0.95 - 0.35 * big, wet: 0.5 });
  once(['gunBurst'], p, 120, 0.38 * big, { rate: 0.6, wet: 0.4 });
  once(ROCK, p, 110, 0.5, { rate: 0.55, wait: 0.12 });
}
/** The sirens stand at the ship, and carry far. In a mine only a trace of them is left. */
let wailed = -99;
function sirens(g: Game): void {
  if (!alarmOn(g) || time - wailed < SIREN) return;
  wailed = time;
  const far = distance(ears, { x: 0, z: 0 }), level = (0.25 + 0.75 * clamp(1 - far / 420, 0, 1) ** 1.5) * (isBelow(ears) ? 0.15 : walled ? 0.5 : 1);
  siren(level, walled || isBelow(ears) ? 620 : 900 + 2600 * clamp(1 - far / 300, 0, 1));
}
function planet(g: Game): void {
  if (isBelow(ears)) {
    hum('cave', 0.45);
    if (nowAndThen('drip', 2.5, 9)) anyOf(BLOB, { gain: 0.09, rate: 3.4, pan: random() * 1.4 - 0.7, wet: 1.2 });
    if (nowAndThen('settle', 18, 50)) anyOf(ROCK, { gain: 0.16, rate: 0.55, pan: random() * 1.4 - 0.7, wet: 1.1 });
    return;
  }
  const gust = 0.55 + 0.3 * sin(time * 0.23) + 0.15 * sin(time * 0.61 + 2);
  hum('wind', (walled ? 0.09 : 0.22) * gust * (sunHeight(g.s) < 0 ? 1.25 : 1), { cut: walled ? 350 : 700 + 1900 * gust, rate: 0.9 + 0.1 * gust, pan: 0.3 * sin(time * 0.11) });
  storm(g, gust);
  falls(g);
  // Vapour rushes out of cracks and vents, in breaths.
  const breathe = (v: Point, i: number, level: number, rate: number) => {
    if (distance(v, ears) > 48) return;
    ask('steam', v, 44, level * (0.75 + 0.25 * sin(time * 1.3 + i * 2)), { rate });
    if (nowAndThen(`gush${v.x | 0},${v.z | 0}`, 2.2, 6)) once(GUSH, v, 40, level * 0.95, { rate });
  };
  cracks.forEach((v, i) => { if (!g.s.buildings.some(b => distance(b, v) < 17)) breathe(v, i, 0.7, 1); });
  for (const f of fields) if (distance(f, ears) < f.radius + 48) f.vents.forEach((v, i) => breathe(v, i, f.kind === 'thermal' ? 0.85 : 0.42, f.kind === 'thermal' ? 0.85 : 1.35));
  for (const l of lava) {
    if (distance(l, ears) > 50) continue;
    ask('lava', l, 42 + l.r, 0.85, { rate: 0.85 });
    ask('furnace', l, 34 + l.r, 0.35, { rate: 0.55 });
    if (nowAndThen(`blob${l.x | 0},${l.z | 0}`, 0.5, 2.6)) once(BLOB, l, 34 + l.r, 0.6, { rate: 0.75 });
  }
}

/** t: seconds from touchdown, negative in the air. */
function engines(at: Point, t: number, reach: number): void {
  if (t > 1.6) return;
  const { height, boosters, main } = descent(t), up = 1 - smooth(0, 1, t), close = 0.25 + 0.75 * smooth(260, 5, height);
  ask('rocket', at, reach, 0.95 * up * close, { rate: 0.85 + 0.25 * boosters });
  ask('roar', at, reach, 0.5 * up * close, { rate: 0.8 + 0.3 * main });
  ask('jet', at, reach, 0.4 * up * boosters * close, { rate: 0.7 });
}

/* ---------- Every frame ---------- */

export type Listening = { here: Building | null; aboard: boolean; yaw: number; playing: boolean; running: boolean; push: number };
/** running: the base is working, also behind a menu. playing: no menu is open. push: how hard the hand drill is pushed, 0 to 1. */
export function hear(g: Game, d: number, at: Listening): void {
  ears = me(g); yaw = at.yaw; walled = !!at.here || at.aboard; time += d;
  const cut = g.cutscene;
  if (cut?.kind === 'crew') {
    playMood(null);
    playScore('crew', () => crewScore(CREW_FILM.touchdown, CREW_FILM.end), cut.t, !at.playing);
    if (at.playing) engines(ears, cut.t - CREW_FILM.touchdown, 100);
  } else {
    if (cut?.kind !== 'landing') { stopScore(4); playMood(isBelow(ears) ? 'below' : sunHeight(g.s) > -0.05 ? 'day' : 'night'); }
    if (!cut && (at.playing || at.running)) {
      if (at.playing) { moving(g, d, at.here ?? (at.aboard || null)); drilling(g, at.push); counter(g, d); }
      if (at.aboard) { hum('hum', 0.12, { rate: 0.85 }); hum('jet', 0.035, { rate: 0.5, cut: 700 }); } // fans and pumps
      work(g, at.here);
      planet(g);
      sirens(g);
      const ship = portShip(g), site = landingSite(g);
      if (ship && site && ship.t < 0) engines(site, ship.t, 420);
    }
  }
  for (const [name, { level, how }] of loudest) hum(name, level, how);
  loudest.clear();
}
