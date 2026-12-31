// Gives a base from before there were roads a road network in one piece: a ring around the ship, ways in from the ship, and avenues further out.
// Its buildings move to the nearest free place along it, as close as possible to where they stood.
import { clamp, distance, type Point } from './maths.ts';
import { SHIP_REACH } from './flight.ts';
import { isPost, BLD, type BuildingKind } from './data.ts';
import { groundAt, roughness } from './planet.ts';
import { FOOT, blocksDoor } from './plans.ts';
import { ROAD, connected, footsMeet, hasRoad, nearestRoad, roadPoint, roadSpots, siteAt, toFoot, type Road } from './roads.ts';
import type { State } from './state.ts';

const { sin, cos, hypot, abs, atan2, PI } = Math;
type House = Point & { kind: BuildingKind; angle: number };
/** loose: the ones without a road. */
type Plan = { roads: Road[]; sites: Map<House, House>; loose: Map<House, House> };

/** Would every road reach the ship, and every building a road? */
export const isTown = (s: Pick<State, 'roads' | 'buildings'>): boolean => connected(s.roads).size === s.roads.length && s.buildings.every(b => isPost(b.kind) || hasRoad(s.roads, b));

/** Lay the base out again. Changes roads, buildings and whoever stood in the way. rocks: deposits that still hold something. */
export function replan(s: Pick<State, 'roads' | 'buildings' | 'nextId' | 'rover' | 'others' | 'inRover' | 'x' | 'z'>, rocks: Point[]): void {
  if (!s.buildings.length) return;
  // The best of a few rings: all buildings along a road first, then the least moving about.
  let best: Plan | null = null, least = Infinity;
  for (const radius of s.buildings.length > 24 ? [28, 25] : [22, 25, 28]) for (const turn of [0, 0.4]) {
    if (s.buildings.length > 24 && best && best.sites.size === s.buildings.length) break; // a large base takes long to try
    const plan = layOut(s.buildings, radius, turn, rocks), cost = (s.buildings.length - plan.sites.size) * 1000 + plan.roads.length * 3 + [...plan.sites].reduce((n, [b, to]) => n + distance(b, to), 0);
    if (cost < least) { least = cost; best = plan; }
  }
  const { roads, sites, loose } = best!;
  roads.forEach(r => { r.id = s.nextId++; });
  s.roads = roads;
  for (const [b, to] of [...sites, ...loose]) Object.assign(b, { x: to.x, z: to.z, angle: to.angle });
  // Whatever stood where a building is now moves to the road.
  const taken: Point[] = [], toRoad = (p: Point, room: number): Point & { dir: number } => {
    const spots = roads.flatMap(roadSpots).filter(q => taken.every(t => distance(t, q) > 7)).sort((a, b) => distance(a, p) - distance(b, p));
    const at = s.buildings.some(b => toFoot(b, p) < room) ? spots[0] : undefined;
    taken.push(at ?? p);
    return at ?? { ...p, dir: NaN };
  };
  for (const r of [...s.rover ? [s.rover] : [], ...s.others ?? []]) { const at = toRoad(r, 3.4); r.x = at.x; r.z = at.z; if (!Number.isNaN(at.dir)) r.heading = at.dir; }
  if (s.inRover && s.rover) { s.x = s.rover.x; s.z = s.rover.z; } else { const at = toRoad(s, 1); s.x = at.x; s.z = at.z; }
}

function layOut(buildings: House[], radius: number, turn: number, rocks: Point[]): Plan {
  const roads: Road[] = [], sites = new Map<House, House>(), placed: House[] = [], loose = new Map<House, House>();
  const clear = (r: Road) => {
    const near = rocks.filter(d => abs(d.x - r.c.x) < 30 && abs(d.z - r.c.z) < 30), houses = placed.filter(b => distance(b, r.c) < 45);
    return roadSpots(r).every((p, i, all) => near.every(d => distance(d, p) > ROAD.half + 1.1) && houses.every(b => toFoot(b, p) > ROAD.half + 0.3)
      && (i < 2 || abs(groundAt(p.x, p.z) - groundAt(all[i - 2].x, all[i - 2].z)) <= ROAD.steepest * distance(p, all[i - 2])));
  };
  const lay = (r: Road) => { if (clear(r)) roads.push(r); };
  const at = (a: number, far: number): Point => ({ x: sin(a) * far, z: cos(a) * far }), half = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }), straight = (a: Point, b: Point): Road => ({ id: 0, a, b, c: half(a, b) });
  // The ring is pulled towards ten corners and runs smoothly past each. A corner moves in or out until nothing is in the way.
  const PARTS = 10, step = 2 * PI / PARTS, corners = Array<number>(PARTS).fill(radius), corner = (i: number) => at(turn + i * step, corners[(i + PARTS) % PARTS]), ring = (i: number): Road => ({ id: 0, a: half(corner(i - 1), corner(i)), b: half(corner(i), corner(i + 1)), c: corner(i) });
  const trouble = (i: number) => [i - 1, i, i + 1].reduce((n, k) => n + (clear(ring(k)) && corners[(k + PARTS) % PARTS] >= radius - 1 ? 0 : 100) + abs(corners[(k + PARTS) % PARTS] - corners[(k + 1 + PARTS) % PARTS]) + abs(corners[(k + PARTS) % PARTS] - radius) * 0.3, 0);
  for (let round = 0; round < 3; round++) for (let i = 0; i < PARTS; i++) {
    let far = corners[i], least = trouble(i);
    for (let r = radius; r <= radius + 16; r += 2) { corners[i] = r; const t = trouble(i); if (t < least - 1e-6) { least = t; far = r; } }
    corners[i] = far;
  }
  for (let i = 0; i < PARTS; i++) lay(ring(i));
  // Ways in from the ship, to the nearest place on the ring.
  let ways = 0;
  for (const i of [0, 5, 2, 7, 1, 3, 4, 6, 8, 9]) if (ways < 2 && !(ways && i === 1)) { const n = roads.length, a = turn + i * step, to = nearestRoad(roads, at(a, radius), 12); if (to) lay(straight(at(atan2(to.x, to.z), ROAD.ship), { x: to.x, z: to.z })); if (roads.length > n) ways++; }
  const cut = () => { const whole = connected(roads); for (let i = roads.length - 1; i >= 0; i--) if (!whole.has(roads[i])) roads.splice(i, 1); };
  cut();
  // A ring broken by rocks may need another way in.
  for (let i = 0; i < 16 && !roads.length; i++) lay(straight(at(turn + i * PI / 8, ROAD.ship), at(turn + i * PI / 8, radius + 8)));

  const fits = (b: House) => {
    const size = BLD[b.kind].radius;
    return toFoot(b, { x: 0, z: 0 }) > SHIP_REACH + 1.2 && roughness(b.x, b.z, size) <= size * 0.34
      && roads.every(r => distance(r.c, b) > 45 || roadSpots(r).every(p => toFoot(b, p) > ROAD.half + 0.2))
      && placed.every(o => distance(o, b) > 45 || !footsMeet(b, o, 1) && !blocksDoor(o, b, FOOT[b.kind].front) && !blocksDoor(b, o, FOOT[o.kind].front))
      && rocks.every(d => distance(d, b) > 30 || toFoot(b, d) > 1.5 && !blocksDoor(b, d, 1.2));
  };
  const settle = (b: House, within = 32): boolean => {
    let site: House | null = null, near = within;
    for (const r of roads) for (const p of roadSpots(r)) for (const side of [1, -1]) {
      const to: House = { kind: b.kind, ...siteAt(b.kind, p, side) }, far = distance(b, to);
      if (far < near && fits(to) && hasRoad(roads, to as never)) { near = far; site = to; }
    }
    if (!site) return false;
    sites.set(b, site);
    placed.push(site);
    return true;
  };
  /** One more avenue, out from the network towards a building that has no place yet. */
  const reach = (b: House): boolean => {
    // Rocks and roads far from the start of a piece cannot be in its way.
    let next: Road | null = null, near = Infinity;
    for (const r of roads) for (const t of [0, 0.5, 1]) {
      const p = roadPoint(r, t), from = { x: p.x, z: p.z }, out = atan2(b.x - p.x, b.z - p.z), away = atan2(p.x, p.z);
      if (hypot(p.x, p.z) < radius - 1 || distance(p, b) > near + 45) continue;
      const close = roads.filter(o => distance(o.c, p) < 75);
      // On from an end in a smooth line, or off to the side.
      const on = t ? p.dir : p.dir + PI, ways = t === 0.5 ? [[p.dir + PI / 2, 0], [p.dir - PI / 2, 0]] : [0, 0.5, -0.5, 1.1, -1.1].map(k => [on, k]).concat([[away, 0]]);
      for (const [d, bend] of ways) for (const long of [20, 28, 38]) {
        const c = { x: from.x + sin(d) * long / 2, z: from.z + cos(d) * long / 2 }, to = { x: c.x + sin(d + bend) * long / 2, z: c.z + cos(d + bend) * long / 2 }, far = distance(to, b) + long * 0.2 + (cos(d + bend - out) < 0 ? 20 : 0);
        if (far >= near || hypot(to.x, to.z) < radius + 6 || hypot(to.x, to.z) > 320) continue;
        const road: Road = { id: 0, a: from, b: to, c };
        // It may touch the network where it starts and nowhere else, or two roads would run side by side.
        if (roadSpots(road).some(q => distance(q, from) > 9 && nearestRoad(close, q, 9)) || !clear(road)) continue;
        near = far; next = road;
      }
    }
    if (next) roads.push(next);
    return !!next;
  };
  // Large ones first, since they are hardest to place.
  const width = (b: House) => FOOT[b.kind].side * 2 + FOOT[b.kind].front, order = [...buildings].sort((a, b) => width(b) - width(a));
  for (const b of order) for (let i = 0; i < clamp(hypot(b.x, b.z) / 20, 3, 14); i++) if (settle(b) || !reach(b)) break;
  // No room close by, so anywhere along the network.
  for (const b of order) if (!sites.has(b)) for (let i = 0; i < 6; i++) if (settle(b, Infinity) || !reach(b)) break;
  // Without a place along a road it stays where it was, unless something is there now. Then it goes to the nearest free ground.
  for (const b of order.filter(b => !sites.has(b))) {
    let to: House = b;
    for (let i = 0; i < 1500 && !fits(to); i++) to = { ...b, x: b.x + sin(i * 2.4) * i ** 0.5 * 1.5, z: b.z + cos(i * 2.4) * i ** 0.5 * 1.5 };
    placed.push(to);
    loose.set(b, to);
  }
  return { roads, sites, loose };
}
