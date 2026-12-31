// Where the large rock formations of Veyra stand: basalt columns, cliffs and arches. No drawing here.
import { ZERO } from './data.ts';
import { HALF, ROUND, distance, type Point } from './maths.ts';
import { craters, depositSpots, groundAt, roughness } from './planet.ts';
import { fields } from './vents.ts';

const { sin, cos, hypot, PI } = Math;
export type CragKind = 'columns' | 'cliff' | 'arch';
/** id: its place in the list, which saves refer to. angle: the way its open face looks. walls: what you bump into. */
export type Crag = { id: number; kind: CragKind; shape: number; x: number; z: number; angle: number; size: number; reach: number; walls: (Point & { r: number })[] };

// Its own random sequence, so nothing in planet.ts moves.
let seed = 4021, far = false; // far: placing those on the rest of the planet, which came later
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** The hill behind the main menu, and the view from it, stay clear. */
const HILL = { x: 62, z: 120 };
export const crags: Crag[] = [];
const REACH: Record<CragKind, number> = { columns: 4.6, cliff: 9, arch: 11 };

/** where: a place to try. */
function place(kind: CragKind, where: () => Point, bigger = 1): void {
  for (let tries = 0; tries < 400; tries++) {
    const { x, z } = where(), shape = Math.floor(random() * 3), size = kind === 'columns' ? (0.75 + random() ** 2 * 1.5) * bigger : (0.8 + random() * 0.6) * bigger, reach = REACH[kind] * size, turn = random() * 2 * PI;
    if (hypot(x - ZERO.x, z - ZERO.z) < 24 + reach || hypot(x - HILL.x, z - HILL.z) < 26 + reach) continue;
    if (depositSpots.some(o => (far || o.id < 4000) && hypot(o.x - x, o.z - z) < reach + 5) || crags.some(o => hypot(o.x - x, o.z - z) < reach + o.reach + 4)) continue;
    if (far && Math.max(Math.abs(x), Math.abs(z)) > HALF - 20) continue;
    if (far && fields.some(f => distance(f, { x, z }) < f.radius + reach + 6)) continue;
    const down = { x: groundAt(x - 6, z) - groundAt(x + 6, z), z: groundAt(x, z - 6) - groundAt(x, z + 6) }, steep = hypot(down.x, down.z) / 12;
    const rise = (back: number, side: number) => groundAt(x - (down.x * back + down.z * side) / (steep * 12), z - (down.z * back - down.x * side) / (steep * 12));
    // The hill has to cover a cliff's back and shoulders, or it stands there like a board.
    const buried = kind !== 'cliff' || [-6, 0, 6].every(k => rise(7 * size, k * size) - rise(-3 * size, k * size) > 5.2 * size);
    if (!buried) continue;
    if (kind === 'cliff' ? steep > 1.1 : roughness(x, z, reach) > reach * 0.3) continue; // cliffs break out of hillsides, the rest stands on fairly level ground
    const angle = kind === 'cliff' ? Math.atan2(down.x, down.z) : turn, at = (side: number, r: number) => ({ x: x + cos(angle) * side * size, z: z - sin(angle) * side * size, r: r * size });
    crags.push({ id: crags.length, kind, shape, x, z, angle, size, reach, walls: kind === 'columns' ? [at(0, 3.3)] : kind === 'cliff' ? [at(-5, 3.2), at(0, 3.6), at(5, 3.2)] : [at(-8, 3), at(8, 3)] });
    return;
  }
}
for (const [kind, near, far, many] of [['arch', 95, 150, 1], ['columns', 52, 110, 9], ['arch', 150, 300, 3], ['cliff', 80, 320, 26], ['columns', 110, 320, 26]] as const) for (let i = 0; i < many; i++) place(kind, () => { const a = random() * 2 * PI, d = near + random() * (far - near); return { x: sin(a) * d, z: cos(a) * d }; });

// Landmarks for the rest of the planet: groves of tall pillars, long cliffs, a few arches to steer by.
far = true;
seed = 7717;
const out = (from: number) => (): Point => { let p; do p = { x: (random() - 0.5) * (ROUND - 60), z: (random() - 0.5) * (ROUND - 60) }; while (hypot(p.x, p.z) < from); return p; };
for (let g = 0; g < 9; g++) { const m = out(430)(); for (let i = 0; i < 5; i++) place('columns', () => ({ x: m.x + (random() - 0.5) * 70, z: m.z + (random() - 0.5) * 70 }), 1.35); }
for (const c of craters.filter(o => o.r > 60)) for (let i = 0; i < 2; i++) place('columns', () => { const a = random() * 2 * PI; return { x: c.x + sin(a) * c.r * 0.35, z: c.z + cos(a) * c.r * 0.35 }; }, 1.2);
for (let i = 0; i < 9; i++) place('arch', out(400), 1.35);
for (let i = 0; i < 60; i++) place('cliff', out(380), 1.25);

/** Pillars that have been dug away, by id. times goes up with every change. Kept by digging.ts. */
export const emptied = { ids: new Set<number>(), times: 0 };
/** Formations give way to whatever is built, except the pillar a quarry works on. The answer is remembered until something new is built or a pillar is used up. */
let key = '', standing = crags;
const SMALL = new Set(['turret', 'searchlight', 'lamp']);
export function cragsLeft(buildings: (Point & { seam?: number; kind?: string })[], roads: { a: Point; b: Point; c: Point }[]): Crag[] {
  const now = buildings.length + ':' + roads.length + ':' + (buildings.at(-1)?.x ?? 0) + ':' + (roads.at(-1)?.c.x ?? 0) + ':' + (buildings[0]?.x ?? 0) + ':' + emptied.times;
  if (now === key) return standing;
  key = now;
  const near = (c: Crag, p: Point, gap: number) => hypot(p.x - c.x, p.z - c.z) < c.reach + gap;
  return standing = crags.filter(c => !emptied.ids.has(c.id) && !buildings.some(b => b.seam !== 5000 + c.id && near(c, b, SMALL.has(b.kind!) ? 1 : 9)) && !roads.some(r => near(c, r.a, 5) || near(c, r.b, 5) || near(c, r.c, 5)));
}
