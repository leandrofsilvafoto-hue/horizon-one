// Smooth curved surfaces for the ship: a hull drawn through a few cross-sections, rounded shells that lie on it, and wings that melt into it.
import * as T from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp } from './maths.ts';
import { as, part, type Finish, type Part, type Spot } from './models.ts';

const { sin, cos, abs, sign, sqrt, max, min, PI } = Math;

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

/** The edge of a shell: a fixed angle, or one that changes along the ship so that seams can sweep. */
export type Edge = number | ((z: number) => number);
type Shell = { side?: 1 | -1; lift?: number; round?: number; slant?: number; finish?: Finish };
export const ARMOUR: Finish = [0.05, 0.34, 0.1, 0];

/** One shell of armour on a surface, with round corners and soft edges. z0 is its front, z1 its back. slant sweeps both ends back towards the belly. */
export function shell(on: Surface, z0: number, z1: number, a0: Edge, a1: Edge, colour: string, { side = 1, lift = 0.12, round = 0.32, slant = 0, finish = ARMOUR }: Shell = {}): Part {
  const at = (e: Edge, z: number) => typeof e === 'number' ? e : e(z), mid = (z0 + z1) / 2, long = z0 - z1;
  const top = on(mid, at(a0, mid)), low = on(mid, at(a1, mid)), span = abs(at(a1, mid) - at(a0, mid));
  const wide = max(Math.hypot(top[0] - low[0], top[1] - low[1]), span * 0.4), soft = min(0.09, wide * 0.2), r = min(round, wide * 0.48, long * 0.48);
  // How far in from the edge each line of the grid runs: close together over the soft edge and the corner, then evenly.
  const rim = [0, 0.12, 0.45, 1].map(k => k * soft), corner = r > soft * 1.3 ? [0.45, 1].map(k => lerp(soft, r, k)) : [];
  const lines = (size: number, step: number, ends: number[]) => {
    const inner = ends[ends.length - 1], n = max(1, Math.ceil((size - 2 * inner) / step));
    return [...ends, ...Array.from({ length: n - 1 }, (_, i) => lerp(inner, size - inner, (i + 1) / n)), ...ends.map(d => size - d).reverse()];
  };
  const along = lines(long, 0.5, [...rim, ...corner]), across = lines(1, 0.2 / wide, rim.map(d => d / wide));
  const points = along.map(d => {
    const end = min(d, long - d), cut = end < r ? r - sqrt(r * r - (r - end) ** 2) : 0;
    return across.map(v => {
      const edge = min(end, min(v, 1 - v) * wide), up = lift * sqrt(1 - (1 - min(1, edge / soft)) ** 2), z = z0 - d;
      const from = at(a0, z), to = at(a1, z), a = lerp(from, to, lerp(cut / wide, 1 - cut / wide, v));
      return on(z - slant * (abs(a) - 1), a * side, up - (edge < 1e-6 ? 0.03 : 0));
    });
  });
  return as(finish, part(sheet(points, (at(a1, mid) > at(a0, mid)) === (side > 0)), [colour]));
}

/** A wing from the hull to an engine: t runs from 0 to 1 along it. Wide and thick where it leaves the hull, so the two flow into one another. */
export type Rib = { x: number; y: number; z: number; chord: number; thick: number };
export function wing(rib: (t: number) => Rib, from: number, to: number, steps: number, colour: string, finish: Finish = ARMOUR, grow = 0): Part {
  const around = 20, rows = Array.from({ length: steps + 1 }, (_, i) => {
    const t = lerp(from, to, i / steps), r = rib(t), a = rib(t - 0.01), b = rib(t + 0.01), dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) * sign(dx);
    return Array.from({ length: around + 1 }, (_, j): Spot => {
      // Blunt at the front, thin at the back, like a real wing.
      const c = cos(j / around * 2 * PI), s = sin(j / around * 2 * PI), up = (r.thick / 2 + grow) * s * (0.68 + 0.32 * c);
      return [r.x - dy / d * up, r.y + dx / d * up, r.z + (r.chord / 2 + grow) * sign(c) * abs(c) ** 0.9];
    });
  });
  return as(finish, part(sheet(rows, rib(1).x < rib(0).x), [colour]));
}
