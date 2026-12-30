// Smooth curved surfaces for the ship: a hull drawn through a few cross-sections, plates of armour that lie on it, and arms that grow out of it.
import * as T from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp } from './maths.ts';
import { as, part, type Finish, type Part, type Spot } from './models.ts';

const { sin, cos, abs, sign, max, min } = Math;

/** Read a smooth curve through some points. Each row is [where, value, value, ...], and "where" runs downwards. */
export function through(rows: number[][], where: number, k: number): number {
  const last = rows.length - 1, z = clamp(where, rows[last][0], rows[0][0]);
  let i = 0;
  while (i < last - 1 && rows[i + 1][0] > z) i++;
  const slope = (j: number) => { const a = rows[max(0, j - 1)], b = rows[min(last, j + 1)]; return (b[k] - a[k]) / (b[0] - a[0]); };
  const from = rows[i], to = rows[i + 1], wide = to[0] - from[0], t = (z - from[0]) / wide, u = 1 - t;
  return from[k] * (1 + 2 * t) * u * u + to[k] * t * t * (3 - 2 * t) + wide * (slope(i) * t * u * u - slope(i + 1) * t * t * u);
}

/** A place on a surface: z along it, a around it (0 on top, PI underneath, negative on the other side), lifted off it a little. */
export type Surface = (z: number, a: number, lift?: number) => Spot;

/** Lift a surface outwards, whatever its shape. */
export function lifted(point: (z: number, a: number) => Spot): Surface {
  return (z, a, lift = 0) => {
    const p = point(z, a);
    if (!lift) return p;
    const e = 0.02, u = point(z, a + e), v = point(z, a - e), f = point(z + e, a), b = point(z - e, a);
    const n = new T.Vector3(u[0] - v[0], u[1] - v[1], u[2] - v[2]).cross(new T.Vector3(f[0] - b[0], f[1] - b[1], f[2] - b[2])).normalize();
    if (n.x * sin(a) + n.y * cos(a) < 0) n.negate();
    return [p[0] + n.x * lift, p[1] + n.y * lift, p[2] + n.z * lift];
  };
}
/** A round body along z, from rows of [z, radius]. */
export const roundBody = (rows: number[][]): Surface => lifted((z, a) => { const r = through(rows, z, 1); return [sin(a) * r, cos(a) * r, z]; });

/** Skin over a grid of points. */
export function sheet(points: Spot[][], flip = false, crease = 0.75): T.BufferGeometry {
  const g = new T.BufferGeometry(), index: number[] = [], wide = points[0].length;
  for (let i = 0; i + 1 < points.length; i++) for (let j = 0; j + 1 < wide; j++) {
    const a = i * wide + j, b = a + 1, c = a + wide, d = c + 1;
    index.push(...(flip ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
  }
  g.setAttribute('position', new T.Float32BufferAttribute(points.flat(2), 3));
  g.setIndex(index);
  return toCreasedNormals(g, crease);
}

/** The edge of a plate: a fixed angle, or one that changes along the ship so that seams can sweep. */
export type Edge = number | ((z: number) => number);
type Plate = { side?: 1 | -1; lift?: number; deep?: number; corner?: number; slant?: number; finish?: Finish };
export const ARMOUR: Finish = [0.3, 0.38, 0.5, 0];

/** One plate of armour on a surface: flat face, thin bright bevel, straight sides that go down into the hull, corners cut off at an angle. z0 is its front, z1 its back. slant sweeps both ends back towards the belly. */
export function armour(on: Surface, z0: number, z1: number, a0: Edge, a1: Edge, colour: string, { side = 1, lift = 0.04, deep = 0.2, corner = 0.1, slant = 0, finish = ARMOUR }: Plate = {}): Part {
  const at = (e: Edge, z: number) => typeof e === 'number' ? e : e(z), mid = (z0 + z1) / 2, long = z0 - z1, bevel = 0.022;
  const top = on(mid, at(a0, mid)), low = on(mid, at(a1, mid)), wide = max(0.05, Math.hypot(top[0] - low[0], top[1] - low[1])), cut = min(corner, wide * 0.3, long * 0.3);
  // Lines of the grid, measured from the edge: bottom of the side, top of the side, inside of the bevel, end of the cut corner, then evenly.
  const lines = (size: number, step: number, ends: number[]) => {
    const inner = ends[ends.length - 1], n = max(1, Math.ceil((size - 2 * inner) / step));
    return [...ends, ...Array.from({ length: n - 1 }, (_, i) => lerp(inner, size - inner, (i + 1) / n)), ...ends.map(d => size - d).reverse()];
  };
  const along = lines(long, 0.6, [0, 0, bevel, max(cut, bevel * 1.5)]), across = lines(1, 0.34 / wide, [0, 0, bevel / wide]);
  const height = (i: number, all: number) => { const k = min(i, all - 1 - i); return k === 0 ? -deep : k === 1 ? lift - bevel * 0.7 : lift; };
  const points = along.map((d, i) => {
    const end = min(d, long - d), trim = max(0, cut - end) / wide, z = z0 - d, from = at(a0, z), to = at(a1, z);
    return across.map((v, j) => {
      const a = lerp(from, to, lerp(trim, 1 - trim, v));
      return on(z - slant * (abs(a) - 1), a * side, min(height(i, along.length), height(j, across.length)));
    });
  });
  return as(finish, part(sheet(points, (at(a1, mid) > at(a0, mid)) === (side > 0), 0.3), [colour]));
}

/** An arm from the hull to an engine: t runs from 0 to 1 along it. Flat faces with bevelled edges, wider and thicker where it leaves the hull. */
export type Rib = { x: number; y: number; z: number; chord: number; thick: number };
const BLADE = [[1, 0.1], [0.72, 1], [-0.62, 1], [-1, 0.3], [-1, -0.3], [-0.62, -1], [0.72, -1], [1, -0.1], [1, 0.1]]; // [front to back, up and down]
export function wing(rib: (t: number) => Rib, from: number, to: number, steps: number, colour: string, finish: Finish = ARMOUR, grow = 0): Part {
  const rows = Array.from({ length: steps + 1 }, (_, i) => {
    const t = lerp(from, to, i / steps), r = rib(t), a = rib(t - 0.01), b = rib(t + 0.01), dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) * sign(dx);
    return BLADE.map(([c, s]): Spot => { const up = (r.thick / 2 + grow) * s; return [r.x - dy / d * up, r.y + dx / d * up, r.z + (r.chord / 2 + grow) * c]; });
  });
  return as(finish, part(sheet(rows, rib(1).x < rib(0).x, 0.3), [colour]));
}
