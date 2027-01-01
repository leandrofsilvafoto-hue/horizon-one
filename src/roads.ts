// Roads: the pieces the player lays, what they may touch, and how buildings stand beside them. No drawing here.
import { placeNear } from './places.ts';
import { siteAt as lostAt } from './sites.ts';
import { toLava } from './vents.ts';
import { ITEMS, isPost, type BuildingKind, type Cost } from './data.ts';
import { BUILD_REACH, clamp, distance, type Point } from './maths.ts';
import { nearMouth } from './mines.ts';
import { groundAt, holeAt } from './planet.ts';
import { onWall } from './walls.ts';
import { inPit } from './digging.ts';
import { FOOT, planOf, toPlan } from './plans.ts';
import { canAfford, hasOre, pay, type Game } from './game.ts';
import { levelOf, type Building } from './state.ts';

const { sin, cos, hypot, atan2, abs, min, max, ceil, PI } = Math;
/** One piece, from a to b and pulled towards c. With c halfway it is straight. */
export type Road = { id: number; a: Point; b: Point; c: Point };
type Spot = Point & { dir: number };

export const ROAD = {
  half: 2.6, // metres from the middle to the edge
  ship: 11.5, // roads start on this circle around the ship
  shortest: 4, longest: 45,
  tightest: 6.5, // smallest turning circle
  steepest: 0.6,
  verge: 0.7, // from the edge of the road to a building's front
  reach: 14, // how far from a road you can stand and still place a building beside it
};

/* ---------- Shape ---------- */

export const roadPoint = (r: Road, t: number): Spot => {
  const u = 1 - t, dx = 2 * u * (r.c.x - r.a.x) + 2 * t * (r.b.x - r.c.x), dz = 2 * u * (r.c.z - r.a.z) + 2 * t * (r.b.z - r.c.z);
  return { x: u * u * r.a.x + 2 * u * t * r.c.x + t * t * r.b.x, z: u * u * r.a.z + 2 * u * t * r.c.z + t * t * r.b.z, dir: atan2(dx, dz) };
};
const known = new WeakMap<Road, Spot[]>();
/** Places along a piece, about a metre apart, both ends included. */
export function roadSpots(r: Road): Spot[] {
  let all = known.get(r);
  if (!all) {
    const n = max(3, min(80, ceil((distance(r.a, r.c) + distance(r.c, r.b) + distance(r.a, r.b)) / 2)));
    known.set(r, all = Array.from({ length: n + 1 }, (_, i) => roadPoint(r, i / n)));
  }
  return all;
}
export const roadLength = (r: Road): number => roadSpots(r).reduce((n, p, i, all) => i ? n + distance(p, all[i - 1]) : 0, 0);
const cross = (o: Point, a: Point, b: Point) => abs((a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x)) / 2;
/** Radius of the sharpest part of the bend. */
function tightest(r: Road): number {
  const area = cross(r.a, r.c, r.b);
  if (area < 0.01) return Infinity;
  const m = { x: (r.a.x + r.b.x) / 2, z: (r.a.z + r.b.z) / 2 }, p = distance(r.a, r.c), q = distance(r.c, r.b), k = distance(r.c, m);
  const top = (r.c.x - r.a.x) * (r.c.x - m.x) + (r.c.z - r.a.z) * (r.c.z - m.z) > 0 && (r.c.x - r.b.x) * (r.c.x - m.x) + (r.c.z - r.b.z) * (r.c.z - m.z) > 0;
  return top ? area * area / k ** 3 : min(p, q) ** 3 / area;
}

/** The nearest place on any road. */
export function nearestRoad(roads: Road[], p: Point, reach = Infinity): (Spot & { road: Road; far: number; end: boolean }) | null {
  let best: ReturnType<typeof nearestRoad> = null;
  for (const road of roads) {
    if (reach < Infinity && min(distance(p, road.a), distance(p, road.b), distance(p, road.c)) > reach + ROAD.longest) continue;
    const s = roadSpots(road);
    for (let i = 1; i < s.length; i++) {
      const a = s[i - 1], b = s[i], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), x = a.x + dx * t, z = a.z + dz * t, far = hypot(p.x - x, p.z - z);
      if (far < reach) { reach = far; best = { x, z, dir: a.dir + atan2(sin(b.dir - a.dir), cos(b.dir - a.dir)) * t, road, far, end: (i === 1 && t === 0) || (i === s.length - 1 && t === 1) }; }
    }
  }
  return best;
}

/** The piece under a place, for removing it. */
export const roadAt = (g: Game, p: Point): Road | null => nearestRoad(g.s.roads, p, ROAD.half + 1)?.road ?? null;

/** end: a road stops here, so a new piece carries straight on from it. */
export type Joint = { at: Point; dir: number; end: boolean };
/** Where a new piece would start or join: a road's end, the side of a road, or the ground around the ship. dir: the way it goes on from there. */
export function snapRoad(g: Game, p: Point, reach = 5): Joint | null {
  let best: Joint | null = null, near = reach;
  for (const r of g.s.roads) for (const [e, back] of [[r.a, roadPoint(r, 0).dir + PI], [r.b, roadPoint(r, 1).dir]] as [Point, number][]) {
    const m = distance(e, p);
    if (m < near) { near = m; best = { at: { x: e.x, z: e.z }, dir: back, end: true }; }
  }
  if (best) return best;
  const side = nearestRoad(g.s.roads, p, reach);
  if (side) return { at: { x: side.x, z: side.z }, dir: atan2(p.x - side.x, p.z - side.z) || side.dir + PI / 2, end: false };
  const far = hypot(p.x, p.z) || 1;
  return far < ROAD.ship + reach ? { at: { x: p.x / far * ROAD.ship, z: p.z / far * ROAD.ship }, dir: atan2(p.x, p.z), end: false } : null;
}

/** The piece from a joint to a place. A bend leaves the way the joint points and turns evenly towards the place. Straight on from a road's end keeps its line. */
export function pieceTo(from: Joint, to: Point, straight: boolean): Road {
  const { at, dir } = from, far = distance(at, to), off = atan2(to.x - at.x, to.z - at.z) - dir, turn = clamp(atan2(sin(off), cos(off)), -1.35, 1.35), a = { x: at.x, z: at.z };
  const on = (d: number, long: number) => ({ x: at.x + sin(d) * long, z: at.z + cos(d) * long });
  if (straight || abs(turn) < 0.04) { const b = from.end || !straight ? on(dir, max(0.1, far * cos(turn))) : { x: to.x, z: to.z }; return { id: 0, a, b, c: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } }; }
  return { id: 0, a, b: on(dir + turn, far), c: on(dir, far / 2 / cos(turn)) };
}

/* ---------- Laying ---------- */

/** Metres from a place to a building's outline, seen from above. 0 inside. */
export const toFoot = (b: Point & { angle: number; kind: BuildingKind }, p: Point): number => {
  const q = toPlan(b, p), f = FOOT[b.kind];
  return hypot(max(0, abs(q.x) - f.side), max(0, q.z - f.front, -f.back - q.z));
};
/** Neither road nor building, so feet and wheels sink in. */
export const bareGround = (buildings: Building[], roads: Road[], p: Point): boolean => !nearestRoad(roads, p, ROAD.half) && !buildings.some(b => abs(b.x - p.x) < 25 && toFoot(b, p) < 0.3);
const joins = (roads: Road[], p: Point) => abs(hypot(p.x, p.z) - ROAD.ship) < 0.6 || !!nearestRoad(roads, p, 0.6);

/** The pieces you can drive to from the ship. */
export function connected(roads: Road[]): Set<Road> {
  const found = new Set(roads.filter(r => [r.a, r.b].some(p => abs(hypot(p.x, p.z) - ROAD.ship) < 0.6))), touch = (a: Road, b: Road) => [a.a, a.b].some(p => nearestRoad([b], p, 0.6)) || [b.a, b.b].some(p => nearestRoad([a], p, 0.6));
  const rest = new Set(roads.filter(r => !found.has(r)));
  for (const r of found) for (const o of rest) if (touch(r, o)) { found.add(o); rest.delete(o); }
  return found;
}

/** Free for now. */
export const roadCost = (_: Road): Cost => ({});

/** Why this piece cannot go here, in words for the player, or '' when it can. */
export function roadProblem(g: Game, r: Road): string {
  const long = roadLength(r);
  if (!joins(g.s.roads, r.a) && !joins(g.s.roads, r.b)) return 'Start at the ship or at a road';
  if (long < ROAD.shortest) return 'Too short';
  if (long > ROAD.longest) return 'Too long for one piece';
  if (tightest(r) < ROAD.tightest) return 'Too sharp a bend';
  const spots = roadSpots(r);
  if (spots.some(p => hypot(p.x, p.z) < ROAD.ship - 0.5)) return 'The ship is in the way';
  if (spots.some(p => hypot(p.x, p.z) > BUILD_REACH)) return 'Too far out';
  if (g.s.buildings.some(b => distance(b, r.c) < ROAD.longest + 20 && spots.some(p => toFoot(b, p) < ROAD.half + 0.2))) return 'A building is in the way';
  if (g.deposits.some(d => hasOre(d) && spots.some(p => distance(p, d) < ROAD.half + 1))) return 'A mineral deposit is in the way';
  if ((g.s.walls ?? []).some(w => !w.gate && Math.min(distance(w.a, r.c), distance(w.b, r.c)) < ROAD.longest + 30 && spots.some(p => onWall(w, p).far < ROAD.half + 0.3))) return 'A wall is in the way. Make a gate there first';
  if (spots.some(p => nearMouth(p, 0))) return 'Too close to a mine';
  if (spots.some(p => placeNear(p, ROAD.half + 1) || lostAt(p, ROAD.half + 1))) return 'There is something here. Go around it';
  if (spots.some(p => toLava(p) < ROAD.half + 0.5)) return 'Lava is in the way';
  if (spots.some((p, i) => i > 1 && abs(groundAt(p.x, p.z) - groundAt(spots[i - 2].x, spots[i - 2].z)) > ROAD.steepest * distance(p, spots[i - 2]))) return 'Too steep here';
  if (spots.some(p => Math.abs(holeAt(p)) > 0.25)) return 'The ground is dug up here';
  if (spots.some(p => inPit(g, p, 3))) return 'Too close to a quarry';
  if (!canAfford(g.s.stores, roadCost(r))) return 'Not enough materials';
  return '';
}

/** Lay a piece. Returns roadProblem. */
export function layRoad(g: Game, r: Road): string {
  const problem = roadProblem(g, r);
  if (problem) return problem;
  pay(g.s.stores, roadCost(r));
  g.s.roads.push({ id: g.s.nextId++, a: { x: r.a.x, z: r.a.z }, b: { x: r.b.x, z: r.b.z }, c: { x: r.c.x, z: r.c.z } });
  g.events.push({ type: 'sound', name: 'place' }, { type: 'save' });
  return '';
}
/** Take a piece up again and give back what it cost. Returns why not, or ''. */
export function takeRoad(g: Game, id: number): string {
  const r = g.s.roads.find(o => o.id === id);
  if (!r) return 'There is no road here';
  const rest = g.s.roads.filter(o => o !== r);
  if (g.s.buildings.some(b => !isPost(b.kind) && hasRoad(g.s.roads, b) && !hasRoad(rest, b))) return 'A building needs this road';
  if (connected(rest).size < connected(g.s.roads).size - 1) return 'Another road starts from this one';
  g.s.roads = rest;
  const cost = roadCost(r);
  for (const k of ITEMS) g.s.stores[k] += cost[k] ?? 0;
  g.events.push({ type: 'sound', name: 'rotate' }, { type: 'save' });
  return '';
}

/* ---------- Buildings beside a road ---------- */

type Site = Point & { angle: number };
/** Where a building stands beside this place on a road, with its front to it. side: 1 or -1. */
export function siteAt(kind: BuildingKind, spot: Spot, side: number): Site {
  const nx = cos(spot.dir) * side, nz = -sin(spot.dir) * side, out = ROAD.half + ROAD.verge + FOOT[kind].front;
  return { x: spot.x + nx * out, z: spot.z + nz * out, angle: atan2(-nx, -nz) };
}
/** The place beside the nearest road for a building you want about here, or null when there is no road near. */
export function siteNear(roads: Road[], kind: BuildingKind, p: Point, otherSide = false, reach = ROAD.reach): Site | null {
  const n = nearestRoad(roads, p, reach);
  if (!n) return null;
  const side = (p.x - n.x) * cos(n.dir) - (p.z - n.z) * sin(n.dir) < 0 ? -1 : 1;
  return siteAt(kind, n, otherSide ? -side : side);
}
/** Where the way out of a building meets the road, or null when it has none in front of it. */
export function roadBefore(roads: Road[], b: Site & { kind: BuildingKind }): { from: Point; to: Point } | null {
  const f = FOOT[b.kind], s = sin(b.angle), c = cos(b.angle), x = f.door ?? 0, from = { x: b.x + x * c + f.front * s, z: b.z - x * s + f.front * c };
  for (let far = 0; far < 12; far += 0.5) {
    const to = { x: from.x + s * far, z: from.z + c * far };
    if (nearestRoad(roads, to, ROAD.half - 0.4)) return { from, to };
  }
  return null;
}
export const hasRoad = (roads: Road[], b: Building): boolean => !!roadBefore(roads, b);
/** Is this place on a road? */
export const onRoad = (s: { roads: Road[] }, p: Point, edge = 0): boolean => !!nearestRoad(s.roads, p, ROAD.half + edge);
type Box = Site & { kind: BuildingKind; half?: number };
/** Do two outlines overlap, or nearly? */
export function footsMeet(a: Box, b: Box, gap = 0.6): boolean {
  const corners = (o: Box) => { const f = { ...FOOT[o.kind], ...o.half ? { side: o.half } : {} }, s = sin(o.angle), c = cos(o.angle); return [[f.side, f.front], [-f.side, f.front], [-f.side, -f.back], [f.side, -f.back]].map(([x, z]) => ({ x: o.x + x * c + z * s, z: o.z - x * s + z * c })); };
  const p = corners(a), q = corners(b);
  // Apart when a line along any of the sides fits between them.
  return ![a.angle, a.angle + PI / 2, b.angle, b.angle + PI / 2].some(w => {
    const along = (k: Point) => k.x * sin(w) + k.z * cos(w), u = p.map(along), v = q.map(along);
    return min(...u) > max(...v) + gap || min(...v) > max(...u) + gap;
  });
}

/** Why a building has no room to grow to its next level, or ''. Only garages get wider. */
export function roomToGrow(g: Game, b: Building): string {
  const next = levelOf(b) + 1;
  if (b.kind !== 'depot' || next > 3) return '';
  const half = planOf({ kind: b.kind, level: next })!.room![1] + 0.8, wide = { ...b, half };
  const inside = (p: Point, edge: number) => { const q = toPlan(b, p); return abs(q.x) < half + edge && abs(q.z) < FOOT.depot.front + edge; };
  if (g.s.buildings.some(o => o !== b && footsMeet(wide, o, 0.2))) return 'Another building is too close to its side';
  if (g.s.roads.some(r => distance(r.c, b) < 70 && roadSpots(r).some(p => inside(p, ROAD.half)))) return 'A road is too close to its side';
  if (g.deposits.some(d => hasOre(d) && inside(d, 1.4))) return 'A mineral deposit is in the way';
  return '';
}
