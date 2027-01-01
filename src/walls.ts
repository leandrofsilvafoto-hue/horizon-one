// Fences, walls and gates: the pieces the player draws around the base, what they may touch, what they cost, and what they stop. No drawing here.
import { ITEMS, type Cost, type ItemKind } from './data.ts';
import { hasOre, others, buildPace, type Game } from './game.ts';
import { inPit } from './digging.ts';
import { BUILD_REACH, clamp, distance, type Point } from './maths.ts';
import { isBelow, nearMouth } from './mines.ts';
import { groundAt, holeAt } from './planet.ts';
import { blocksDoor } from './plans.ts';
import { cragsLeft } from './crags.ts';
import { ROAD, roadSpots, toFoot } from './roads.ts';
import { levelOf, stock, type State, type Wall } from './state.ts';
import { toLava } from './vents.ts';
import { WEAR, broken, harmOf, repairCost } from './wear.ts';

const { hypot, max, min, abs, ceil, round, floor } = Math;
export type Level = 1 | 2 | 3;
/** Everything about them, all guesses made to be changed after playing. Costs and seconds are for one metre. */
export const WALLS = {
  names: ['Fence', 'Stone wall', 'Armoured wall'], gates: ['Fence gate', 'Stone gate', 'Armoured gate'],
  high: [2.6, 3.2, 4], thick: [0.2, 0.55, 0.7], // metres
  cost: [{ ironBar: 0.4 }, { stone: 2, sand: 1 }, { titanBar: 0.4, stone: 1 }] as Cost[],
  gate: [{ ironBar: 6 }, { ironBar: 8 }, { titanBar: 6 }] as Cost[], // on top of that, for its motors
  strong: [60, 220, 500], // points of damage that bring one piece down
  time: [12, 60, 120],
  longest: 24, shortest: 3, drag: 120, // metres of one piece, and of one stroke of the finger
  gateHalf: 4, // metres from the middle of a gate to its posts
  ship: 15, // metres to keep clear of the ship
  spill: 40, // metres to the next pieces that what you bring is also shared with
  opens: { foot: 6, rover: 15 }, // metres at which a gate opens
};

/* ---------- What a piece is ---------- */

export const wallsOf = (s: State): Wall[] => s.walls ?? [];
export const wallById = (s: State, id: number): Wall | null => wallsOf(s).find(w => w.id === id) ?? null;
export const wallLength = (w: { a: Point; b: Point }): number => distance(w.a, w.b);
export const wallMiddle = (w: { a: Point; b: Point }): Point => ({ x: (w.a.x + w.b.x) / 2, z: (w.a.z + w.b.z) / 2 });
export const wallName = (w: Wall, level: number = levelOf(w)): string => (w.gate ? WALLS.gates : WALLS.names)[level - 1];
export const wallHigh = (w: Wall): number => WALLS.high[levelOf(w) - 1];
/** Materials for one level of a piece. */
export function stepCost(w: Wall, level: number): Cost {
  const all: Cost = {}, long = wallLength(w);
  for (const k of ITEMS) { const n = (WALLS.cost[level - 1][k] ?? 0) * long + (w.gate ? WALLS.gate[level - 1][k] ?? 0 : 0); if (n) all[k] = max(1, round(n)); }
  return all;
}
/** What a piece cost in all, up to the level it has. */
export function wallCost(w: Wall): Cost {
  const all: Cost = {};
  for (let l = 1; l <= levelOf(w); l++) for (const [k, n] of Object.entries(stepCost(w, l)) as [ItemKind, number][]) all[k] = (all[k] ?? 0) + n;
  return all;
}
export const stepTime = (w: Wall, level: number) => WALLS.time[level - 1] * wallLength(w);
/** Materials are being gathered here: for the piece itself, or to raise it to its next level. */
export const wallWants = (w: Wall): Cost | null => !w.fed ? null : w.built < 1 ? wallCost(w) : stepCost(w, levelOf(w) + 1);
export const wallNeeds = (w: Wall, k: ItemKind): number => max(0, (wallWants(w)?.[k] ?? 0) - (w.fed?.[k] ?? 0));
export const isMarked = (w: Wall): boolean => w.built < 1 && !!w.fed;
/** Somebody could lend a hand: the materials are here and the work is not done. */
export const underWay = (w: Wall): boolean => !w.fed && (w.built < 1 || w.improving !== undefined);
export const wallLeft = (g: Game, w: Wall): number => (w.built < 1 ? (1 - w.built) * wallTimeAll(w) : w.improving ?? 0) / buildPace(g, w);
const wallTimeAll = (w: Wall) => { let t = 0; for (let l = 1; l <= levelOf(w); l++) t += stepTime(w, l); return t; };
/** How far the work is, 0 to 1. */
export const wallShare = (w: Wall): number => w.built < 1 ? w.built : w.improving !== undefined ? 1 - w.improving / stepTime(w, levelOf(w) + 1) : 1;

/** The nearest place on a piece. */
export function onWall(w: { a: Point; b: Point }, p: Point): Point & { far: number; t: number } {
  const dx = w.b.x - w.a.x, dz = w.b.z - w.a.z, t = clamp(((p.x - w.a.x) * dx + (p.z - w.a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), x = w.a.x + dx * t, z = w.a.z + dz * t;
  return { x, z, t, far: hypot(p.x - x, p.z - z) };
}
export function nearestWall(s: State, p: Point, reach: number, ok: (w: Wall) => boolean = () => true): Wall | null {
  let best: Wall | null = null;
  for (const w of wallsOf(s)) if (ok(w)) { const { far } = onWall(w, p); if (far < reach) { reach = far; best = w; } }
  return best;
}
/** Where two straight stretches cross: how far along each, 0 to 1, or null. */
export function crossing(a: Point, b: Point, c: Point, d: Point): { t: number; u: number } | null {
  const rx = b.x - a.x, rz = b.z - a.z, sx = d.x - c.x, sz = d.z - c.z, k = rx * sz - rz * sx;
  if (abs(k) < 1e-9) return null;
  const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / k, u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / k;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { t, u } : null;
}

/* ---------- Drawing them ---------- */

/** Where a new stretch starts or ends: the end of a piece close by, or anywhere along one. */
export function snapWall(s: State, p: Point, reach = 4): Point | null {
  let best: Point | null = null, near = reach;
  for (const w of wallsOf(s)) for (const e of [w.a, w.b]) { const m = distance(e, p); if (m < near) { near = m; best = e; } }
  if (best) return { x: best.x, z: best.z };
  const w = nearestWall(s, p, reach * 0.6, w => !w.gate), at = w && onWall(w, p);
  return at && { x: at.x, z: at.z };
}

export type Stretch = { a: Point; b: Point; gate?: true };
/** Cut one straight stretch into pieces, with a gate wherever a road runs through. Says why it cannot go there, or ''. */
export function planWall(g: Game, a: Point, b: Point): { pieces: Stretch[]; problem: string } {
  const long = distance(a, b), at = (m: number): Point => ({ x: a.x + (b.x - a.x) * m / long, z: a.z + (b.z - a.z) * m / long }), whole = [{ a, b }];
  if (long < WALLS.shortest) return { pieces: whole, problem: 'Too short' };
  if (long > WALLS.drag) return { pieces: whole, problem: 'Too long at once' };
  // Roads first, because they decide where the gates are.
  let gates: [number, number][] = [], slanted = false;
  for (const r of g.s.roads) {
    if (distance(r.c, a) > long + ROAD.longest) continue;
    const spots = roadSpots(r);
    for (let i = 1; i < spots.length; i++) {
      const hit = crossing(a, b, spots[i - 1], spots[i]);
      if (!hit) continue;
      const way = distance(spots[i], spots[i - 1]), sine = abs((b.x - a.x) * (spots[i].z - spots[i - 1].z) - (b.z - a.z) * (spots[i].x - spots[i - 1].x)) / long / way;
      if (sine < 0.5) slanted = true;
      const half = clamp(ROAD.half / max(sine, 0.5) + 0.9, WALLS.gateHalf, 6.2);
      gates.push([hit.t * long - half, hit.t * long + half]);
    }
  }
  gates.sort((p, q) => p[0] - q[0]);
  gates = gates.reduce<[number, number][]>((all, o) => { const last = all.at(-1); if (last && o[0] < last[1] + 1.5) last[1] = max(last[1], o[1]); else all.push([...o]); return all; }, []);
  const pieces: Stretch[] = [];
  let from = 0;
  const run = (to: number) => { const n = ceil((to - from) / WALLS.longest - 1e-6); for (let i = 0; i < n; i++) pieces.push({ a: at(from + (to - from) * i / n), b: at(from + (to - from) * (i + 1) / n) }); };
  let problem = slanted ? 'Cross the road more squarely' : '';
  for (const o of gates) {
    if (o[0] < 1.5) o[0] = abs(o[0]) < 1.5 ? 0 : o[0];
    if (o[1] > long - 1.5) o[1] = abs(o[1] - long) < 1.5 ? long : o[1];
    if (o[0] < 0 || o[1] > long) { problem ||= 'Go further past the road, so a gate fits'; continue; }
    if (o[1] - o[0] > 14) problem ||= 'Two roads are too close together here';
    run(o[0]);
    pieces.push({ a: at(o[0]), b: at(o[1]), gate: true });
    from = o[1];
  }
  if (long - from > 0.01) run(long);
  return { pieces: pieces.length ? pieces : whole, problem: problem || wallProblem(g, a, b, long, m => gates.some(o => m >= o[0] && m <= o[1])) };
}
function wallProblem(g: Game, a: Point, b: Point, long: number, inGate: (m: number) => boolean): string {
  const s = g.s, n = ceil(long), spots = Array.from({ length: n + 1 }, (_, i) => { const m = i / n * long; return { x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n, m }; });
  if (spots.some(p => hypot(p.x, p.z) < WALLS.ship)) return 'Too close to the ship';
  if (spots.some(p => hypot(p.x, p.z) > BUILD_REACH)) return 'Too far out';
  const mid = spots[floor(n / 2)], near = (p: Point, more: number) => distance(p, mid) < long / 2 + more;
  if (s.buildings.some(o => near(o, 26) && spots.some(p => toFoot(o, p) < 0.8))) return 'A building is in the way';
  if (s.buildings.some(o => near(o, 26) && spots.some(p => blocksDoor(o, p, 0.8)))) return 'That would block a door';
  if (s.roads.some(r => near(r.c, ROAD.longest) && roadSpots(r).some(q => spots.some(p => !inGate(p.m) && hypot(p.x - q.x, p.z - q.z) < ROAD.half + 0.3)))) return 'A road runs along here';
  if (g.deposits.some(d => near(d, 5) && hasOre(d) && spots.some(p => distance(p, d) < 1.7))) return 'A mineral deposit is in the way';
  for (const w of wallsOf(s)) {
    if (!near(w.a, 60)) continue;
    const hit = crossing(a, b, w.a, w.b), l = wallLength(w);
    if (hit && min(hit.t, 1 - hit.t) * long > 0.5 && min(hit.u, 1 - hit.u) * l > 0.5) return 'Crosses another wall. Stop there and go on from it';
    if (spots.filter(p => p.m > 0.9 && p.m < long - 0.9 && onWall(w, p).far < 0.7).length > 1) return 'There is a wall here already';
  }
  if (cragsLeft(s.buildings, s.roads).some(c => near(c, c.reach + 4) && c.walls.some(o => spots.some(p => distance(p, o) < o.r + 0.4)))) return 'A rock pillar is in the way';
  if (spots.some(p => nearMouth(p, -2))) return 'Too close to a mine';
  if (spots.some(p => toLava(p) < 1.2)) return 'Lava is in the way';
  if (spots.some(p => abs(holeAt(p)) > 0.4)) return 'The ground is dug up here';
  if (spots.some(p => inPit(g, p, 1))) return 'Too close to a quarry';
  return spots.some((p, i) => i > 2 && abs(groundAt(p.x, p.z) - groundAt(spots[i - 3].x, spots[i - 3].z)) > 1.3 * hypot(p.x - spots[i - 3].x, p.z - spots[i - 3].z)) ? 'Too steep here' : '';
}
/** Mark a stretch out. Returns the ids of its pieces, or why not. */
export function layWall(g: Game, a: Point, b: Point): number[] | string {
  const { pieces, problem } = planWall(g, a, b), s = g.s;
  if (problem) return problem;
  const made = pieces.map(p => ({ id: s.nextId++, a: { ...p.a }, b: { ...p.b }, built: 0, fed: stock(), ...(p.gate && { gate: true as const }) }));
  (s.walls ??= []).push(...made);
  g.events.push({ type: 'sound', name: 'place' }, { type: 'save' });
  return made.map(w => w.id);
}
/** Everything that has gone into a piece. */
function inIt(w: Wall): Cost {
  const all = stock(w.fed), add = (c: Cost) => { for (const k of ITEMS) all[k] += c[k] ?? 0; };
  if (w.built > 0) add(wallCost(w)); else if (!w.fed) add(wallCost(w));
  if (w.improving !== undefined) add(stepCost(w, levelOf(w) + 1));
  if (w.built >= 1 && harmOf(w) >= WEAR.least) for (const [k, n] of Object.entries(repairCost(w)) as [ItemKind, number][]) all[k] -= n; // what is ruined is lost
  return all;
}
/** Take a piece away. What went into it is back in the ship. Returns why not, or ''. */
export function takeWall(g: Game, id: number): string {
  const s = g.s, w = wallById(s, id);
  if (!w) return 'There is no wall here';
  const back = inIt(w);
  for (const k of ITEMS) s.stores[k] += back[k]!;
  s.walls = wallsOf(s).filter(o => o !== w);
  if (!s.walls.length) delete s.walls;
  g.events.push({ type: 'sound', name: 'rotate' }, { type: 'save' });
  return '';
}
/** Turn part of a wall into a gate, around a place on it. Returns why not, or ''. */
export function makeGate(g: Game, p: Point): string {
  const s = g.s, w = nearestWall(s, p, 4);
  if (!w) return 'Tap on a fence or a wall';
  if (w.gate) return 'This is a gate already';
  if (broken(w)) return 'Repair it first';
  if (underWay(w) || w.mending !== undefined) return 'Wait until the work here is done';
  const long = wallLength(w), G = WALLS.gateHalf;
  if (long < G) return 'This piece is too short for a gate';
  let from = onWall(w, p).t * long - G, to = from + 2 * G;
  if (from < 1.5) { from = 0; to = 2 * G; } else if (to > long - 1.5) { to = long; from = long - 2 * G; }
  if (from < 1.5) from = 0;
  if (to > long - 1.5) to = long;
  for (const k of ITEMS) s.stores[k] += w.fed?.[k] ?? 0; // what was brought here is in the ship again
  const at = (m: number): Point => ({ x: w.a.x + (w.b.x - w.a.x) * m / long, z: w.a.z + (w.b.z - w.a.z) * m / long }), done = w.built >= 1, level = w.level && { level: w.level };
  const plain = (a: number, b: number): Wall => ({ ...w, id: s.nextId++, a: at(a), b: at(b), fed: done ? undefined : stock() });
  const gate: Wall = { id: s.nextId++, a: at(from), b: at(to), built: 0, gate: true, ...level, fed: stock() };
  // The wall that stood here counts towards it.
  if (done) gate.fed = stock(wallCost({ ...gate, gate: undefined }));
  const parts = [...(from > 0 ? [plain(0, from)] : []), gate, ...(to < long ? [plain(to, long)] : [])];
  for (const o of parts) if (!o.fed) delete o.fed;
  s.walls = wallsOf(s).flatMap(o => o === w ? parts : [o]);
  g.events.push({ type: 'sound', name: 'place' }, { type: 'save' });
  return '';
}

/* ---------- Raising them ---------- */

/** Why a piece cannot go up a level, or ''. */
export const raiseProblem = (w: Wall): string => w.built < 1 ? 'Finish it first' : levelOf(w) > 2 ? 'As strong as it gets' : w.improving !== undefined ? 'Being raised' : w.fed ? 'Waiting for materials' : w.mending !== undefined ? 'Being repaired' : harmOf(w) >= WEAR.slow ? 'Repair it first' : '';
/** Every piece joined to this one, directly or through others. */
export function joined(s: State, w: Wall): Wall[] {
  const found = new Set([w]), rest = new Set(wallsOf(s).filter(o => o !== w)), touch = (p: Wall, q: Wall) => [p.a, p.b].some(e => onWall(q, e).far < 0.3) || [q.a, q.b].some(e => onWall(p, e).far < 0.3);
  for (const p of found) for (const q of rest) if (touch(p, q)) { found.add(q); rest.delete(q); }
  return [...found];
}
/** Begin gathering materials for the next level, of one piece or of all that are joined to it and as high. */
export function raise(g: Game, w: Wall, all = false): number {
  const list = (all ? joined(g.s, w).filter(o => levelOf(o) === levelOf(w)) : [w]).filter(o => !raiseProblem(o));
  for (const o of list) o.fed = stock();
  if (list.length) g.events.push({ type: 'sound', name: 'rotate' }, { type: 'save' });
  return list.length;
}
/** Leave it as it is after all. What was brought goes back to the ship. */
export function keepLevel(g: Game, w: Wall): void {
  if (w.built < 1 || !w.fed) return;
  for (const k of ITEMS) g.s.stores[k] += w.fed[k];
  delete w.fed;
  g.events.push({ type: 'save' });
}
/** The pieces that wait for materials, nearest first. */
export const wanting = (s: State, from: Point, reach = Infinity, k?: ItemKind): Wall[] => wallsOf(s).filter(w => w.fed && (k ? wallNeeds(w, k) > 0 : ITEMS.some(i => wallNeeds(w, i) > 0))).map(w => ({ w, far: onWall(w, from).far })).filter(o => o.far <= reach).sort((p, q) => p.far - q.far).map(o => o.w);

/** One step of the work on them, of any length. */
export function runWalls(g: Game, d: number): void {
  let news = '';
  for (const w of wallsOf(g.s)) {
    if (w.fed) {
      if (ITEMS.some(k => wallNeeds(w, k))) continue;
      delete w.fed;
      if (w.built >= 1) w.improving = stepTime(w, levelOf(w) + 1);
      g.events.push({ type: 'save' });
    }
    if (w.built < 1) { if ((w.built = min(1, w.built + d * buildPace(g, w) / wallTimeAll(w))) === 1) news = `${wallName(w)} finished`; }
    else if (w.improving !== undefined && (w.improving -= d * buildPace(g, w)) <= 0) { delete w.improving; w.level = levelOf(w) + 1 as 2 | 3; news = `${wallName(w)} finished`; }
  }
  if (!news) return;
  g.events.push({ type: 'save' });
  if (!wallsOf(g.s).some(underWay)) g.events.push({ type: 'toast', text: news, time: 4 }, { type: 'sound', name: 'online' });
}

/* ---------- What they stop ---------- */

/** It stands there. Nothing can walk through it, except where a gate is open, or where it has come down. */
export const isSolid = (w: Wall): boolean => w.built > 0 && !broken(w);
/** How far a gate is open, 0 to 1. */
export const openness = (g: Game, w: Wall): number => w.gate ? g.gates.get(w.id) ?? 0 : 0;
/** Gates open by themselves for the commander, the crew and every vehicle that is being driven. */
export function moveGates(g: Game, d: number): void {
  const s = g.s, who: [Point, number][] = isBelow(s) ? [] : [[s, s.inRover ? WALLS.opens.rover : WALLS.opens.foot]];
  for (const p of s.people ?? []) who.push([p, WALLS.opens.foot]);
  if (s.rover && !s.inRover) who.push([s.rover, 3.6]);
  for (const r of others(s)) who.push([r, 3.6]); // one left in a gateway keeps it open
  for (const w of wallsOf(s)) {
    if (!w.gate || !isSolid(w)) continue;
    const was = g.gates.get(w.id) ?? 0, open = who.some(([p, reach]) => onWall(w, p).far < reach);
    if ((open && was === 0) || (!open && was === 1)) { const m = wallMiddle(w); if (distance(m, s) < 45) g.events.push({ type: 'soundAt', name: 'gate', x: m.x, z: m.z }); }
    g.gates.set(w.id, open ? min(1, was + d / 0.8) : max(0, was - d / 1.1));
  }
}
/** Keep something round out of the walls. through: as if every gate stood open, for finding a way. */
export function keepOffWalls(g: Game, p: Point, radius: number, push: (p: Point, from: Point, radius: number) => void, through = false): void {
  for (const w of wallsOf(g.s)) {
    if (!isSolid(w) || abs(w.a.x - p.x) > 40 || abs(w.a.z - p.z) > 40) continue;
    const r = WALLS.thick[levelOf(w) - 1] / 2 + radius;
    if (w.gate && (through || openness(g, w) > 0.55)) { push(p, w.a, r + 0.2); push(p, w.b, r + 0.2); continue; }
    const at = onWall(w, p);
    if (at.far < r) push(p, at, r);
  }
}
/** Does it stop shots now? A fence has holes, so it stops nothing. */
export const stopsShots = (g: Game, w: Wall): boolean => w.built >= 1 && !broken(w) && levelOf(w) > 1 && openness(g, w) < 0.6;
