// The mines: where their mouths are on the surface, how their tunnels run, and what the rock holds. No drawing here.
// Each mine lies in a place of its own far off the map, so where somebody stands says which mine they are in.
import type { DepositKind } from './data.ts';
import { clamp, lerp, type Point } from './maths.ts';

const { sin, cos, hypot, floor, min, max, PI } = Math;
/** angle: the way the mouth looks out. middle: where the tunnels begin, far off the map; they run towards -z from there. */
export type Mine = { id: number; name: string; kind: DepositKind; x: number; z: number; angle: number; middle: number };
// The rock is as uneven as it was when the mines lay at 1100, before the map grew.
const FAR = 5200, APART = 400;
/** How much further off the mines lie since the map grew. Saves from before that are moved along. */
export const MINES_MOVED = FAR - 1100;
const mine = (id: number, kind: DepositKind, x: number, z: number, angle: number): Mine => ({ id, name: 'Shaft 0' + (id + 1), kind, x, z, angle, middle: FAR + id * APART });
/** The places were chosen where level ground meets a hillside, away from every deposit. */
export const mines: Mine[] = [
  mine(0, 'copper', -76, 15, -0.26),
  mine(1, 'lithium', 103, 77, -0.87),
  mine(2, 'titan', -85, 144, 0.04),
  mine(3, 'titan', 12, -232, 1.51),
  mine(4, 'titan', -163, -212, 2.49),
];

export const isBelow = (p: Point): boolean => p.x > 4000;
/** The mine somebody is in, or null on the surface. */
export const mineAt = (p: Point): Mine | null => isBelow(p) ? mines[clamp(Math.round((p.x - FAR) / APART), 0, mines.length - 1)] : null;

/* ---------- How the tunnels run ---------- */
// rooms: metres to the right, metres in, radius. The first is the way in. ways join rooms; the third number bends them to one side.
// veins: mineral, room, and the way to it from the middle of the room in degrees: 0 is further in, 90 is right.
type Plan = { rooms: [number, number, number][]; ways: [number, number, number][]; veins: [DepositKind, number, number][]; least: number };
const PLANS: Plan[] = [
  { rooms: [[0, 0, 2.7], [1, 20, 6], [-17, 34, 5.6], [17, 39, 7], [1, 55, 5.2]], ways: [[0, 1, 1.5], [1, 2, -2], [1, 3, 2], [2, 4, -3], [3, 4, 2]],
    veins: [['iron', 1, 80], ['silica', 2, 170], ['copper', 2, -70], ['copper', 3, 100], ['lithium', 3, 20], ['copper', 4, 5], ['iron', 1, -95]], least: 12 },
  { rooms: [[0, 0, 2.7], [-3, 22, 5], [-21, 38, 6.6], [-15, 61, 5], [13, 41, 4.6], [25, 60, 8], [4, 78, 6.2]], ways: [[0, 1, -2], [1, 2, 2], [1, 4, -2], [2, 3, 3], [4, 5, 2], [3, 6, 3], [5, 6, 3]],
    veins: [['iron', 4, 180], ['copper', 2, -80], ['titan', 5, 90], ['titan', 5, 20], ['lithium', 3, -90], ['copper', 6, -10], ['lithium', 6, 45]], least: 14 },
  { rooms: [[0, 0, 2.7], [4, 18, 4.6], [22, 31, 7], [41, 49, 6], [-14, 35, 6], [-27, 57, 7.6], [-4, 64, 5], [15, 82, 8.4]], ways: [[0, 1, 1], [1, 2, -2], [1, 4, 2], [2, 3, 3], [4, 5, 2], [5, 6, -3], [3, 7, -4], [6, 7, 2]],
    veins: [['silica', 4, 100], ['copper', 2, 160], ['titan', 5, -85], ['titan', 5, 10], ['lithium', 3, 90], ['titan', 7, 0], ['copper', 7, 105], ['uranium', 7, 50], ['uranium', 5, -40], ['iridium', 7, -40]], least: 15 },
  { rooms: [[0, 0, 2.7], [0, 20, 5], [-8, 41, 7.6], [11, 57, 5], [32, 50, 6.6], [-4, 78, 6], [-28, 65, 6.6], [4, 101, 8.8]], ways: [[0, 1, -2], [1, 2, 2], [2, 3, 2], [3, 4, -3], [3, 5, 2], [2, 6, -2], [6, 5, -3], [5, 7, 3]],
    veins: [['iron', 4, 100], ['titan', 7, -40], ['titan', 7, 40], ['lithium', 6, -90], ['copper', 4, 10], ['titan', 5, 90], ['lithium', 2, -100], ['iridium', 7, 0], ['iridium', 7, 85], ['uranium', 6, 170]], least: 16 },
  { rooms: [[0, 0, 2.7], [-4, 18, 5], [14, 33, 5.6], [35, 42, 7.2], [-21, 37, 7], [-41, 56, 6.2], [-13, 63, 8], [12, 60, 5], [36, 70, 6.6], [8, 90, 9.6]], ways: [[0, 1, 2], [1, 2, -1], [2, 3, 2], [1, 4, 2], [4, 5, -2], [4, 6, 2], [2, 7, 2], [7, 6, 1], [3, 8, 3], [8, 9, 3], [6, 9, -3]],
    veins: [['titan', 9, -10], ['titan', 9, 75], ['titan', 8, 90], ['lithium', 5, -60], ['lithium', 6, -90], ['copper', 3, 100], ['titan', 5, 30], ['uranium', 9, 30], ['iridium', 9, -55], ['uranium', 8, 10], ['iridium', 6, 170]], least: 18 },
];

/** A stretch of tunnel: from one place to the next, with how wide it is at each end. */
export type Stretch = { ax: number; az: number; ar: number; bx: number; bz: number; br: number };
export type Room = Point & { r: number };
export type Tunnels = { rooms: Room[]; stretches: Stretch[]; ways: Point[][] };
const known: (Tunnels | undefined)[] = [];
export function tunnelsOf(m: Mine): Tunnels {
  return known[m.id] ??= (() => {
    const plan = PLANS[m.id], rooms = plan.rooms.map(([x, deep, r]) => ({ x: m.middle + x, z: -deep, r })), stretches: Stretch[] = [];
    const ways = plan.ways.map(([from, to, bend], n) => {
      const a = rooms[from], b = rooms[to], long = hypot(b.x - a.x, b.z - a.z), sx = -(b.z - a.z) / long, sz = (b.x - a.x) / long, N = max(3, Math.round(long / 6));
      const line = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, off = sin(t * PI) * bend + sin(t * PI * 2) * 0.9; return { x: lerp(a.x, b.x, t) + sx * off, z: lerp(a.z, b.z, t) + sz * off }; });
      for (let i = 0; i < N; i++) { const wide = (k: number) => 2.45 + 0.45 * sin(k * 1.9 + n * 2.3); stretches.push({ ax: line[i].x, az: line[i].z, ar: wide(i), bx: line[i + 1].x, bz: line[i + 1].z, br: wide(i + 1) }); }
      return line;
    });
    // A short straight piece at the way in, so the light of the mouth falls down it.
    stretches.push({ ax: m.middle, az: 3, ar: 2.5, bx: m.middle, bz: -6, br: 2.5 });
    return { rooms, stretches, ways };
  })();
}

/** Any number for a pair of whole numbers, always the same, 0 to 1. */
const chance = (i: number, j: number): number => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Smooth unevenness, -1 to 1. */
export function rough(x: number, z: number): number {
  const i = floor(x), j = floor(z), u = x - i, v = z - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  return lerp(lerp(chance(i, j), chance(i + 1, j), s), lerp(chance(i, j + 1), chance(i + 1, j + 1), s), t) * 2 - 1;
}
/** Metres to the rock, less than 0 in the open. Where tunnels meet, the corners are worn round. */
export function rockAt(m: Mine, x: number, z: number): number {
  const { rooms, stretches } = tunnelsOf(m), SOFT = 2.2;
  let off = Infinity;
  const join = (d: number) => { const h = max(SOFT - Math.abs(off - d), 0) / SOFT; off = min(off, d) - (off === Infinity ? 0 : h * h * SOFT / 4); };
  for (const r of rooms) join(hypot(x - r.x, z - r.z) - r.r);
  for (const s of stretches) {
    const dx = s.bx - s.ax, dz = s.bz - s.az, t = clamp(((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz), 0, 1);
    join(hypot(x - s.ax - dx * t, z - s.az - dz * t) - lerp(s.ar, s.br, t));
  }
  return off + (rough((x - MINES_MOVED) / 5.3, z / 5.3) * 0.7 + rough((x - MINES_MOVED) / 2.1 + 40, z / 2.1) * 0.35) * clamp(-z / 5, 0, 1);
}
/** Which way the rock is nearest, as a step of one metre. e: how closely to look; more leaves out small bumps. */
export function toRock(m: Mine, x: number, z: number, e = 0.3): Point {
  const dx = rockAt(m, x + e, z) - rockAt(m, x - e, z), dz = rockAt(m, x, z + e) - rockAt(m, x, z - e), l = hypot(dx, dz) || 1;
  return { x: dx / l, z: dz / l };
}
/** The floor goes down the further in you are. */
export function floorBelow(x: number, z: number): number {
  x -= MINES_MOVED;
  return -0.075 * max(0, -z - 4) + (rough(x / 6, z / 6) * 0.22 + rough(x / 2.3, z / 2.3) * 0.08) * clamp(-z / 6, 0, 1);
}

/** Keep somebody out of the rock. */
export function keepInTunnels(p: Point, radius: number): void {
  const m = mineAt(p);
  if (!m) return;
  for (let i = 0; i < 4; i++) {
    const off = rockAt(m, p.x, p.z) + radius;
    if (off <= 0) return;
    const way = toRock(m, p.x, p.z);
    p.x -= way.x * off; p.z -= way.z * off;
  }
}

/* ---------- Veins ---------- */
export type VeinSpot = { id: number; kind: DepositKind; x: number; z: number; full: number; size: number; angle: number; mine: number };
/** Their numbers start well after those on the surface, so either can grow without moving the other. */
const FIRST = 1000;
/** Mineral veins at the walls, standing half in the rock. Listed after everything on the surface. */
export const veinSpots: VeinSpot[] = mines.flatMap(m => PLANS[m.id].veins.map(([kind, room, degrees], i) => {
  const r = tunnelsOf(m).rooms[room], a = degrees * PI / 180, sx = sin(a), sz = -cos(a);
  let far = 1;
  while (far < 16 && rockAt(m, r.x + sx * far, r.z + sz * far) < -0.8) far += 0.1;
  const id = FIRST + m.id * 20 + i;
  return { id, kind, x: r.x + sx * far, z: r.z + sz * far, full: kind === 'uranium' || kind === 'iridium' ? 10 + floor(chance(id, 7) * 7) : PLANS[m.id].least + floor(chance(id, 7) * 7), size: 1.05 + chance(id, 3) * 0.3, angle: a + PI, mine: m.id };
}));

/* ---------- The mouths ---------- */
export const MOUTH = { half: 2.1, deep: 3.6, reach: 7 };
/** A place at the mouth: metres to its left as you look out, and metres in front of it. */
export const atMouth = (m: Mine, side: number, out: number): Point => ({ x: m.x + cos(m.angle) * side + sin(m.angle) * out, z: m.z - sin(m.angle) * side + cos(m.angle) * out });
/** Rock on both sides and at the back. Vehicles do not fit in. */
export function keepOutOfMouth(p: Point, radius: number, push: (p: Point, from: Point, radius: number) => void): void {
  for (const m of mines) if (hypot(p.x - m.x, p.z - m.z) < MOUTH.reach + 5) {
    for (const s of [-1, 1]) for (const [side, out, r] of [[4.1, 0.4, 1.9], [4.4, -2.6, 2.3], [5.6, -5, 3]]) push(p, atMouth(m, s * side, out), r + radius);
    push(p, atMouth(m, 0, -7.2), 2.6 + radius);
    if (radius > 1.2) push(p, atMouth(m, 0, -0.5), 1 + radius);
  }
}
/** Places that a base laid out by itself keeps clear of. */
export const mouthSpots: Point[] = mines.flatMap(m => [[0, 5], [0, -2], [-6, 0], [6, 0], [-5, -5], [5, -5]].map(([side, out]) => atMouth(m, side, out)));
/** The mine whose way in somebody has walked into. */
export function goingIn(p: Point): Mine | null {
  for (const m of mines) if (hypot(p.x - m.x, p.z - m.z) < 4) {
    const dx = p.x - m.x, dz = p.z - m.z;
    if (dx * sin(m.angle) + dz * cos(m.angle) < -1.9 && Math.abs(dx * cos(m.angle) - dz * sin(m.angle)) < 2.6) return m;
  }
  return null;
}
/** Is this too close to a mouth to build on? */
export const nearMouth = (p: Point, radius: number): boolean => mines.some(m => { const q = atMouth(m, 0, 1); return hypot(p.x - q.x, p.z - q.z) < MOUTH.reach + radius; });
