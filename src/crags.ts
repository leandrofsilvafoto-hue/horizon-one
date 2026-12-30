// Where the large rock formations of Veyra stand: basalt columns, cliffs and arches. No drawing here.
import { ZERO } from './data.ts';
import type { Point } from './maths.ts';
import { depositSpots, groundAt, roughness } from './planet.ts';

const { sin, cos, hypot, PI } = Math;
export type CragKind = 'columns' | 'cliff' | 'arch';
/** angle: the way its open face looks. walls: what you bump into. */
export type Crag = { kind: CragKind; shape: number; x: number; z: number; angle: number; size: number; reach: number; walls: (Point & { r: number })[] };

// Its own random sequence, so nothing in planet.ts moves.
let seed = 4021;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** The hill behind the main menu, and the view from it, stay clear. */
const HILL = { x: 62, z: 120 };
export const crags: Crag[] = [];
const REACH: Record<CragKind, number> = { columns: 4.6, cliff: 9, arch: 11 };

function place(kind: CragKind, near: number, far: number): void {
  for (let tries = 0; tries < 400; tries++) {
    const a = random() * 2 * PI, d = near + random() * (far - near), x = sin(a) * d, z = cos(a) * d, shape = Math.floor(random() * 3), size = kind === 'columns' ? 0.75 + random() ** 2 * 1.5 : 0.8 + random() * 0.6, reach = REACH[kind] * size, turn = random() * 2 * PI;
    if (hypot(x - ZERO.x, z - ZERO.z) < 24 + reach || hypot(x - HILL.x, z - HILL.z) < 26 + reach) continue;
    if (depositSpots.some(o => hypot(o.x - x, o.z - z) < reach + 5) || crags.some(o => hypot(o.x - x, o.z - z) < reach + o.reach + 4)) continue;
    const down = { x: groundAt(x - 6, z) - groundAt(x + 6, z), z: groundAt(x, z - 6) - groundAt(x, z + 6) }, steep = hypot(down.x, down.z) / 12;
    const rise = (back: number, side: number) => groundAt(x - (down.x * back + down.z * side) / (steep * 12), z - (down.z * back - down.x * side) / (steep * 12));
    // The hill has to cover a cliff's back and shoulders, or it stands there like a board.
    const buried = kind !== 'cliff' || [-6, 0, 6].every(k => rise(7 * size, k * size) - rise(-3 * size, k * size) > 5.2 * size);
    if (!buried) continue;
    if (kind === 'cliff' ? steep > 1.1 : roughness(x, z, reach) > reach * 0.3) continue; // cliffs break out of hillsides, the rest stands on fairly level ground
    const angle = kind === 'cliff' ? Math.atan2(down.x, down.z) : turn, at = (side: number, r: number) => ({ x: x + cos(angle) * side * size, z: z - sin(angle) * side * size, r: r * size });
    crags.push({ kind, shape, x, z, angle, size, reach, walls: kind === 'columns' ? [at(0, 3.3)] : kind === 'cliff' ? [at(-5, 3.2), at(0, 3.6), at(5, 3.2)] : [at(-8, 3), at(8, 3)] });
    return;
  }
}
for (const [kind, near, far, many] of [['arch', 95, 150, 1], ['columns', 52, 110, 9], ['arch', 150, 300, 3], ['cliff', 80, 320, 26], ['columns', 110, 320, 26]] as const) for (let i = 0; i < many; i++) place(kind, near, far);

/** Formations give way to whatever is built. cleared remembers the answer until something new is built. */
let key = '', standing = crags;
export function cragsLeft(buildings: Point[], roads: { a: Point; b: Point; c: Point }[]): Crag[] {
  const now = buildings.length + ':' + roads.length + ':' + (buildings.at(-1)?.x ?? 0) + ':' + (roads.at(-1)?.c.x ?? 0) + ':' + (buildings[0]?.x ?? 0);
  if (now === key) return standing;
  key = now;
  const near = (c: Crag, p: Point, gap: number) => hypot(p.x - c.x, p.z - c.z) < c.reach + gap;
  return standing = crags.filter(c => !buildings.some(b => near(c, b, 9)) && !roads.some(r => near(c, r.a, 5) || near(c, r.b, 5) || near(c, r.c, 5)));
}
