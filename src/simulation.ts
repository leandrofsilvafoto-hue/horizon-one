// The rules. Called with a fixed time step, never touches the screen, so tests can play the whole story.
import { BLD, CORPS, MINERALS, TUNE, UPG, ZERO, type BuildingKind, type Minerals, type UpgradeId } from './data.ts';
import { angleBetween, clamp, distance, lerp, turn, type Point } from './maths.ts';
import { groundAt, roughness } from './planet.ts';
import { PLANS, fromPlan, keepOut, roomAt, stationAt } from './plans.ts';
import { noMinerals, type Building } from './state.ts';
import {
  LANDER, bag, bagFull, canAfford, canBreathe, canCharge, canMine, canUnload, countOnline, findBuilding, hasOre, isOnline,
  me, pay, powerSize, radiusOf, roverRange, roverSize, suitAir, sunHeight, total, type Game, type SoundName,
} from './game.ts';
import { CREW_FILM, FILM, SHIP_REACH } from './flight.ts';
import { CREW_STEP, RADIO, SIGNAL_STEP, STEPS } from './story.ts';

export const TICK = 1 / 60; // seconds
const { sin, cos, min, max, hypot, atan2 } = Math;

const toast = (g: Game, text: string, time?: number) => g.events.push({ type: 'toast', text, time });
const radio = (g: Game, text: string) => g.events.push({ type: 'radio', text });
const sound = (g: Game, name: SoundName) => g.events.push({ type: 'sound', name });
const save = (g: Game) => g.events.push({ type: 'save' });

/** Call once after makeGame: plays the landing, or picks up where the save left off. */
export function begin(g: Game): void {
  if (!g.s.savedAt) g.cutscene = { kind: 'landing', t: 0, length: FILM.end };
  else if (g.s.step === CREW_STEP && !g.s.crew) crewDown(g);
  else radio(g, RADIO.back(STEPS[g.s.step].title));
}

export function tick(g: Game): void {
  g.s.played += TICK;
  if (g.cutscene) return stepCutscene(g, TICK);
  g.s.time += TICK;
  if (g.s.inRover) drive(g, TICK); else walk(g, TICK);
  if (g.cutscene) return; // blacked out
  park(g, TICK);
  if (canCharge(g)) g.s.rover!.charge = min(1, g.s.rover!.charge + TICK * 0.07);
  lookAround(g);
  mine(g, TICK);
  unload(g);
  runBase(g, TICK);
  regrow(g, TICK);
  if (g.placing) movePlacing(g);
  const step = STEPS[g.s.step];
  if (step.done(g)) {
    g.s.step++;
    const next = STEPS[g.s.step];
    if (next.radio) radio(g, next.radio);
    save(g);
    if (g.s.step === CREW_STEP) crewDown(g);
  }
  if ((g.saveTimer += TICK) > TUNE.autosaveEvery) { g.saveTimer = 0; save(g); }
}

/* ---------- Moving ---------- */

function drive(g: Game, d: number): void {
  const r = g.s.rover!, { x, z } = g.input, push = min(1, hypot(x, z)), heading = atan2(x, z);
  const top = (r.charge > 0 ? TUNE.roverSpeed : TUNE.roverFlatBattery) * CORPS[g.s.corp].speed;
  if (push > 0.08) {
    const off = angleBetween(r.heading, heading);
    r.heading += clamp(off, -1, 1) * d * 2.3 * min(1, 0.35 + g.speed / 8);
    g.speed = lerp(g.speed, top * push * max(0.25, cos(off)), min(1, d * 1.6));
  } else g.speed = lerp(g.speed, 0, min(1, d * 3));
  const before = { x: r.x, z: r.z }, sx = sin(r.heading), cz = cos(r.heading);
  const slope = (groundAt(r.x + sx * 2, r.z + cz * 2) - groundAt(r.x, r.z)) / 2, grip = clamp(1 - slope * 0.7, 0.25, 1.2);
  r.x += sx * g.speed * grip * d;
  r.z += cz * g.speed * grip * d;
  keepClear(g, r, 1.9);
  const went = distance(r, before);
  r.charge = max(0, r.charge - went / roverRange(g));
  g.wheel += went / 0.72;
  g.s.x = r.x; g.s.z = r.z;
  g.s.oxygen = min(1, g.s.oxygen + d * 0.1);
  g.stride = 0;
}

/** The rover is long and narrow, so it is three circles in a row. */
function keepOffRover(g: Game): void {
  const r = g.s.rover!;
  for (const k of [-2, 0, 2]) pushOut(g.s, { x: r.x + sin(r.heading) * k, z: r.z + cos(r.heading) * k }, 2.2);
}

function walk(g: Game, d: number): void {
  const s = g.s, { x, z } = g.input, push = min(1, hypot(x, z)), heading = atan2(x, z);
  g.stride = push > 0.08 ? push : 0;
  if (g.stride) {
    const v = TUNE.walkSpeed * push * CORPS[s.corp].speed;
    const slope = groundAt(s.x + sin(heading), s.z + cos(heading)) - groundAt(s.x, s.z), k = clamp(1 - slope * 0.5, 0.3, 1.1);
    s.x += sin(heading) * v * k * d;
    s.z += cos(heading) * v * k * d;
    s.heading = turn(s.heading, heading, min(1, d * 11));
    g.walked += v * d * 1.5;
  }
  keepClear(g, s, 0.5);
  if (s.rover) keepOffRover(g);
  if (canBreathe(g)) s.oxygen = min(1, s.oxygen + d * 0.35);
  else s.oxygen -= d / suitAir(g);
  if (s.oxygen <= 0) blackout(g);
}

/** The garage the rover stands in, or null. */
const garage = (g: Game): Building | null => { const b = g.s.rover && roomAt(g.s.buildings, g.s.rover); return b && PLANS[b.kind]?.bay ? b : null; };
/** Left in a garage, the rover rolls the last bit into its bay by itself. */
function park(g: Game, d: number): void {
  const r = g.s.rover, b = garage(g);
  g.canPark = !!b && g.s.inRover;
  if (!r || !b || g.s.inRover) return;
  const bay = fromPlan(b, { x: 0, z: PLANS[b.kind]!.bay!.z }), k = min(1, d * 2.5), out = angleBetween(r.heading, b.angle);
  if (distance(r, bay) < 0.01) return;
  g.wheel += distance(r, bay) * k / 0.72 * (cos(out) > 0 ? 1 : -1);
  r.x = lerp(r.x, bay.x, k); r.z = lerp(r.z, bay.z, k);
  r.heading = turn(r.heading, cos(out) > 0 ? b.angle : b.angle + Math.PI, k);
}

function pushOut(p: Point, from: Point, radius: number): void {
  const m = distance(p, from) || 0.01;
  if (m < radius) { p.x = from.x + (p.x - from.x) / m * radius; p.z = from.z + (p.z - from.z) / m * radius; }
}

function keepClear(g: Game, p: Point, radius: number): void {
  for (const c of g.ship.circles) pushOut(p, c, c.r + radius);
  for (const b of g.s.buildings) {
    if (b.kind === 'pad') continue;
    if (b.built < 1 || !PLANS[b.kind]) pushOut(p, b, radiusOf(b) - 0.4 + radius);
    else if (distance(b, p) < radiusOf(b) + radius + 2) keepOut(b, p, radius);
  }
  if (g.s.crew) { const pad = findBuilding(g, 'pad'); if (pad) pushOut(p, pad, 3.4 + radius); }
  for (const d of g.deposits) if (hasOre(d)) pushOut(p, d, 1.2 + radius);
  const far = hypot(p.x, p.z);
  if (far > 345) { p.x *= 345 / far; p.z *= 345 / far; }
}

/* ---------- Mining and hauling ---------- */

function lookAround(g: Game): void {
  const p = me(g), s = g.s;
  g.target = g.use = null;
  g.canBoard = false;
  let reach = s.inRover ? 7 : 4;
  for (const d of g.deposits) if (hasOre(d)) { const m = distance(d, p); if (m < reach) { reach = m; g.target = d; } }
  if (s.inRover) { if (!s.upgrades.arm) g.target = null; return; }
  for (const b of s.buildings) if (b.built >= 1 && distance(b, p) < radiusOf(b) + 2) {
    const station = stationAt(b, p);
    if (station) g.use = { kind: b.kind as 'workshop' | 'depot', station: station.id, building: b };
  }
  if (!s.foundZero && s.step >= SIGNAL_STEP && distance(p, ZERO) < 11) g.use = { kind: 'zero' };
  if (s.rover && distance(s.rover, p) < 6) g.canBoard = true;
}

function mine(g: Game, d: number): void {
  const s = g.s, t = g.target;
  g.mining = g.input.mine && !g.placing && canMine(g);
  if (!g.mining || !t) { g.mineTimer = 0; return; }
  if (!s.inRover) s.heading = turn(s.heading, atan2(t.x - s.x, t.z - s.z), min(1, d * 9));
  g.mineTimer += d * CORPS[s.corp].mining;
  if (g.mineTimer < (s.inRover ? TUNE.mineTime.rover : s.upgrades.drill ? TUNE.mineTime.cutter : TUNE.mineTime.hand)) return;
  g.mineTimer = 0;
  t.amount--;
  bag(g)[t.kind]++;
  s.mined[t.kind]++;
  g.events.push({ type: 'mined', deposit: t });
  sound(g, s.inRover ? 'mineRover' : 'mineHand');
  if (bagFull(g)) toast(g, 'Cargo full. Unload at the ship.');
}

function move(from: Minerals, to: Minerals, room = Infinity): number {
  let moved = 0;
  for (const k of MINERALS) { const n = min(from[k], room - moved); to[k] += n; from[k] -= n; moved += n; }
  return moved;
}

function unload(g: Game): void {
  if (!canUnload(g)) return;
  let n = move(g.s.pack, g.s.stores);
  if (g.s.inRover) n += move(g.s.rover!.cargo, g.s.stores);
  if (n) { toast(g, `${n} units unloaded`); sound(g, 'unload'); }
}

function regrow(g: Game, d: number): void {
  if ((g.regrowTimer += d) < TUNE.regrowEvery) return;
  g.regrowTimer = 0;
  for (const n of g.deposits) if (n.amount < n.full && distance(n, me(g)) > 40) n.amount = min(n.full, n.amount + TUNE.regrowBy);
}

/* ---------- The base ---------- */

function runBase(g: Game, d: number): void {
  const s = g.s, sun = clamp(sunHeight(s) * 2.2, 0, 1);
  let net = 1; // the lander makes a little
  for (const b of s.buildings) {
    if (b.built < 1) {
      b.built = min(1, b.built + d / TUNE.buildTime);
      if (b.built >= 1) { sound(g, 'online'); toast(g, `${BLD[b.kind].name} online`); }
    } else net += BLD[b.kind].power * (b.kind === 'solar' ? sun : 1);
  }
  g.net = net;
  const before = s.power;
  s.power = clamp(s.power + net * d * 0.12, 0, powerSize(g));
  if (before > 0 && s.power <= 0 && s.buildings.length) radio(g, RADIO.dark);
  if (s.crew && (g.crewTimer += d) > TUNE.crewGatherEvery && s.power > 0) {
    g.crewTimer = 0;
    s.stores[(['iron', 'silica', 'ice'] as const)[g.crewNext++ % 3]] += countOnline(g, 'habitat');
  }
}

/* ---------- Things the player does ---------- */

/** The large button, or E. Mining itself is held down and goes through input.mine. */
export function pressAction(g: Game): void {
  if (g.cutscene) return;
  if (g.placing) return place(g);
  if (g.use) { g.input.mine = false; g.events.push(g.use.kind === 'zero' ? { type: 'readLog' } : { type: 'open', at: g.use.kind }); return; }
  if (g.target && !canMine(g)) toast(g, bagFull(g) ? 'Cargo full. Unload at the ship.' : 'Too hard for hand tools. Use the rover drill arm.');
}

/** The second button, or F: drive, get out, or cancel a building. */
export function pressSecond(g: Game): void {
  if (g.cutscene) return;
  const s = g.s, r = s.rover;
  if (g.placing) { g.placing = null; return; }
  if (s.inRover && r) {
    s.inRover = false;
    s.x = r.x + cos(r.heading) * 2.4; s.z = r.z - sin(r.heading) * 2.4;
    g.speed = 0;
    sound(g, 'exit');
    g.events.push({ type: 'zoom', inRover: false });
  } else if (g.canBoard && r) {
    move(s.pack, r.cargo, roverSize(g) - total(r.cargo));
    s.inRover = true;
    sound(g, 'enter');
    g.events.push({ type: 'zoom', inRover: true });
  }
}

export function startPlacing(g: Game, kind: BuildingKind): void {
  if (g.s.inRover || g.cutscene || !canAfford(g, BLD[kind].cost) || (kind === 'pad' && findBuilding(g, 'pad'))) return;
  g.placing = { kind, turn: 0, x: 0, z: 0, angle: 0, problem: '' };
  movePlacing(g);
  toast(g, 'Walk to position it, then tap Place.');
}

export function rotatePlacing(g: Game): void {
  if (!g.placing) return;
  g.placing.turn += Math.PI / 4;
  sound(g, 'rotate');
}

function movePlacing(g: Game): void {
  const p = g.placing!, radius = BLD[p.kind].radius, ahead = radius + 3.5, { x, z, heading } = g.s;
  p.x = x + sin(heading) * ahead;
  p.z = z + cos(heading) * ahead;
  p.angle = heading + Math.PI + p.turn;
  p.problem = placingProblem(g, p.kind, p);
}

function placingProblem(g: Game, kind: BuildingKind, at: Point): string {
  const radius = BLD[kind].radius, others = g.s.buildings, fromLander = distance(at, LANDER);
  if (roughness(at.x, at.z, radius) > radius * 0.34) return 'Too steep here';
  if (fromLander < radius + SHIP_REACH) return 'Too close to the ship';
  if (others.some(b => distance(b, at) < radius + radiusOf(b) + 0.6)) return 'Too close to another building';
  if (g.deposits.some(d => hasOre(d) && distance(d, at) < radius + 1.2)) return 'A mineral deposit is in the way';
  if (g.s.rover && distance(g.s.rover, at) < radius + 2.5) return 'The rover is in the way';
  if (fromLander >= 75 && kind !== 'oxygen' && !others.some(b => distance(b, at) < 45)) return 'Too far from the base';
  return '';
}

function place(g: Game): void {
  const p = g.placing!, cost = BLD[p.kind].cost;
  if (!canAfford(g, cost)) { g.placing = null; return; }
  if (p.problem) { toast(g, p.problem); sound(g, 'refuse'); return; }
  pay(g, cost);
  g.s.buildings.push({ kind: p.kind, x: p.x, z: p.z, angle: p.angle, built: 0 });
  g.placing = null;
  g.input.mine = false;
  sound(g, 'place');
  save(g);
}

/** Make an upgrade at the workshop or depot. Returns false if it cannot be made. */
export function craft(g: Game, id: UpgradeId): boolean {
  const u = UPG[id], s = g.s;
  if (s.upgrades[id] || (u.needs && !s.upgrades[u.needs]) || !isOnline(g, u.at) || !canAfford(g, u.cost)) return false;
  pay(g, u.cost);
  s.upgrades[id] = true;
  if (id === 'tank') s.oxygen = 1;
  if (id === 'rover') {
    const d = findBuilding(g, 'depot')!;
    s.rover = { x: d.x + sin(d.angle) * 9, z: d.z + cos(d.angle) * 9, heading: d.angle, charge: 1, cargo: noMinerals() };
    toast(g, 'Rover ready. Walk up and tap Drive.');
  }
  sound(g, 'craft');
  save(g);
  return true;
}

export function finishLog(g: Game): void {
  g.s.foundZero = true;
  save(g);
}

/* ---------- Cutscenes ---------- */

function crewDown(g: Game): void {
  g.placing = null;
  if (!findBuilding(g, 'pad')) { g.s.crew = 4; return; }
  g.cutscene = { kind: 'crew', t: 0, length: CREW_FILM.end };
}

function blackout(g: Game): void {
  g.s.oxygen = 1;
  const lost = total(g.s.pack) > 0;
  g.s.pack = noMinerals();
  g.placing = null;
  g.mining = false;
  g.cutscene = { kind: 'blackout', t: 0, length: 1.3, lost };
}

/** Go straight to the first step on the ground. */
export function skipArrival(g: Game): void {
  if (g.cutscene?.kind === 'landing') g.cutscene.t = g.cutscene.length;
}

function stepCutscene(g: Game, d: number): void {
  const c = g.cutscene!, down = c.kind === 'landing' ? FILM.touchdown : CREW_FILM.touchdown;
  if (c.kind !== 'blackout' && c.t < down && c.t + d >= down) sound(g, 'touchdown');
  if ((c.t += d) < c.length) return;
  g.cutscene = null;
  if (c.kind === 'blackout') {
    Object.assign(g.s, { x: 5, z: 9, heading: 0 });
    radio(g, RADIO.blackout(!!c.lost));
    return;
  }
  if (c.kind === 'landing') {
    radio(g, STEPS[0].radio!);
    toast(g, 'Left thumb moves. Drag on the right to look.', 9);
  } else {
    g.s.crew = 4;
    toast(g, 'Four crew have joined the base');
  }
  save(g);
}
