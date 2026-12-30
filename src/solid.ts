// Smooth solids. Shapes that melt into one another, described as distances and then covered with a skin.
// This is how the people are made: no blocks, no seams between a shoulder and an arm.
import type { Spot } from './models.ts';

const { min, max, abs, hypot, ceil } = Math;
/** How far a point is from a surface. Below zero is inside. */
export type Solid = { away: (x: number, y: number, z: number) => number; from: Spot; to: Spot };

const around = (r: number, ...points: Spot[]): Pick<Solid, 'from' | 'to'> => ({
  from: [0, 1, 2].map(i => min(...points.map(p => p[i])) - r) as Spot, to: [0, 1, 2].map(i => max(...points.map(p => p[i])) + r) as Spot,
});
/** A limb: from a to b, ra thick at one end and rb at the other. flat below 1 squashes it front to back. */
export function limb(a: Spot, b: Spot, ra: number, rb: number, flat = 1): Solid {
  const [ax, ay, az] = a, bx = b[0] - ax, by = b[1] - ay, bz = (b[2] - az) / flat, long = bx * bx + by * by + bz * bz;
  return { ...around(max(ra, rb), a, b), away(x, y, z) {
    const px = x - ax, py = y - ay, pz = (z - az) / flat, t = min(1, max(0, (px * bx + py * by + pz * bz) / long));
    return (hypot(px - bx * t, py - by * t, pz - bz * t) - ra - (rb - ra) * t) * min(1, flat);
  } };
}
export function egg(at: Spot, rx: number, ry: number, rz: number, lean = 0): Solid {
  const c = Math.cos(lean), s = Math.sin(lean);
  return { ...around(max(rx, ry, rz), at), away(x, y, z) {
    const py = y - at[1], pz = z - at[2], u = (x - at[0]) / rx, v = (py * c + pz * s) / ry, w = (pz * c - py * s) / rz, k = hypot(u, v, w);
    return k < 1e-6 ? -min(rx, ry, rz) : k * (k - 1) / hypot(u / rx, v / ry, w / rz);
  } };
}
/** A block with corners rounded by r. lean tips it forwards. */
export function brick(at: Spot, w: number, h: number, d: number, r: number, lean = 0): Solid {
  const c = Math.cos(lean), s = Math.sin(lean), a = w / 2 - r, b = h / 2 - r, e = d / 2 - r;
  return { ...around(max(w, h, d) * 0.6, at), away(x, y, z) {
    const py = y - at[1], pz = z - at[2], u = abs(x - at[0]) - a, v = abs(py * c + pz * s) - b, q = abs(pz * c - py * s) - e;
    return hypot(max(u, 0), max(v, 0), max(q, 0)) + min(max(u, v, q), 0) - r;
  } };
}
/** Melt shapes together. soft: how wide the join is, in metres. */
export function melt(soft: number, ...all: Solid[]): Solid {
  return { from: [0, 1, 2].map(i => min(...all.map(s => s.from[i]))) as Spot, to: [0, 1, 2].map(i => max(...all.map(s => s.to[i]))) as Spot, away(x, y, z) {
    let d = Infinity;
    for (const s of all) { const e = s.away(x, y, z), k = max(soft - abs(d - e), 0) / soft; d = d === Infinity ? e : min(d, e) - k * k * soft / 4; }
    return d;
  } };
}
/** One shape with others taken out of it. */
export const carve = (soft: number, from: Solid, ...cuts: Solid[]): Solid => ({ from: from.from, to: from.to, away(x, y, z) {
  let d = from.away(x, y, z);
  for (const c of cuts) { const e = -c.away(x, y, z), k = max(soft - abs(d - e), 0) / soft; d = max(d, e) + k * k * soft / 4; }
  return d;
} });
/** Keep only the part on one side of a sheet through `at` facing `way`. */
export const cut = (soft: number, s: Solid, at: Spot, way: Spot): Solid => {
  const l = hypot(...way);
  return carve(soft, s, { from: s.from, to: s.to, away: (x, y, z) => ((x - at[0]) * way[0] + (y - at[1]) * way[1] + (z - at[2]) * way[2]) / l });
};
export const mirror = (s: Solid): Solid => ({ from: [-s.to[0], s.from[1], s.from[2]], to: [-s.from[0], s.to[1], s.to[2]], away: (x, y, z) => s.away(-x, y, z) });

export type Skin = { places: number[]; normals: number[] };
/** The same skin on the other side of the body. */
export const mirrored = (k: Skin): Skin => {
  const turn = (list: number[]) => { const out: number[] = []; for (let i = 0; i < list.length; i += 9) for (const j of [i, i + 6, i + 3]) out.push(-list[j], list[j + 1], list[j + 2]); return out; };
  return { places: turn(k.places), normals: turn(k.normals) };
};
/** Cover a solid with triangles about `size` across. Corners land exactly on hard edges, so cut metal stays crisp and only true curves are smooth. */
export function cover(s: Solid, size: number): Skin {
  const lo = s.from.map(v => v - size * 2), n = s.to.map((v, i) => ceil((v + size * 2 - lo[i]) / size) + 1), [nx, ny, nz] = n;
  const f = new Float32Array(nx * ny * nz), id = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  // Look at blocks of the grid first: one that is far from the surface needs no closer look.
  const B = 5, far = size * B * 2;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const m = (B - 1) / 2, d = s.away(lo[0] + (i + m) * size, lo[1] + (j + m) * size, lo[2] + (k + m) * size), skip = Math.abs(d) > far;
    for (let c = k; c < min(k + B, nz); c++) for (let b = j; b < min(j + B, ny); b++) for (let a = i; a < min(i + B, nx); a++) f[id(a, b, c)] = skip ? d : s.away(lo[0] + a * size, lo[1] + b * size, lo[2] + c * size);
  }
  const places: number[] = [], normals: number[] = [], e = size * 0.02, step = [1, nx, nx * ny];
  const slope = (x: number, y: number, z: number): Spot => {
    const a = s.away(x + e, y - e, z - e), b = s.away(x - e, y - e, z + e), c = s.away(x - e, y + e, z - e), d = s.away(x + e, y + e, z + e);
    const g: Spot = [a - b - c + d, c + d - a - b, b + d - a - c], l = hypot(...g) || 1;
    return [g[0] / l, g[1] / l, g[2] / l];
  };
  // Where the surface crosses each line of the grid, and which way it faces there: [t, nx, ny, nz].
  const crossings = new Map<number, number[]>();
  const crossing = (q: number, a: number, x: number, y: number, z: number): number[] => {
    const key = q * 3 + a;
    let c = crossings.get(key);
    if (!c) { const t = f[q] / (f[q] - f[q + step[a]]); crossings.set(key, c = [t, ...slope(x + (a === 0 ? t * size : 0), y + (a === 1 ? t * size : 0), z + (a === 2 ? t * size : 0))]); }
    return c;
  };
  const corner = new Map<number, Spot>();
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const q = id(i, j, k);
    let inside = 0;
    for (let c = 0; c < 8; c++) if (f[q + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * step[2]] < 0) inside++;
    if (!inside || inside === 8) continue;
    const hits: number[][] = [], mid = [0, 0, 0];
    for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) {
      if (c >> a & 1) continue;
      const at = [c & 1, c >> 1 & 1, c >> 2], u = q + at[0] + at[1] * nx + at[2] * step[2];
      if (f[u] < 0 === f[u + step[a]] < 0) continue;
      const [t, x, y, z] = crossing(u, a, lo[0] + (i + at[0]) * size, lo[1] + (j + at[1]) * size, lo[2] + (k + at[2]) * size);
      at[a] += t;
      hits.push([...at, x, y, z]);
      for (let m = 0; m < 3; m++) mid[m] += at[m];
    }
    for (let m = 0; m < 3; m++) mid[m] /= hits.length;
    // The spot that best fits all the faces passing through this cell.
    let a = 0.015, b = 0, c = 0, d = 0.015, g = 0, h = 0.015, u = 0, v = 0, w = 0;
    for (const [x, y, z, p, r, o] of hits) {
      const off = p * (x - mid[0]) + r * (y - mid[1]) + o * (z - mid[2]);
      a += p * p; b += p * r; c += p * o; d += r * r; g += r * o; h += o * o; u += p * off; v += r * off; w += o * off;
    }
    const A = d * h - g * g, B = c * g - b * h, D = b * g - c * d, all = a * A + b * B + c * D, keep = (v: number, m: number) => min(1.05, max(-0.05, mid[m] + v / all));
    corner.set(q, [
      lo[0] + (i + keep(A * u + B * v + D * w, 0)) * size,
      lo[1] + (j + keep(B * u + (a * h - c * c) * v + (b * c - a * g) * w, 1)) * size,
      lo[2] + (k + keep(D * u + (b * c - a * g) * v + (a * d - b * b) * w, 2)) * size]);
  }
  const face = (p: Spot, q: Spot, r: Spot) => {
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], flat = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = hypot(...flat);
    if (l < size * size * 1e-4) return;
    for (const c of [p, q, r]) {
      const n = slope(c[0] * 0.7 + (p[0] + q[0] + r[0]) * 0.1, c[1] * 0.7 + (p[1] + q[1] + r[1]) * 0.1, c[2] * 0.7 + (p[2] + q[2] + r[2]) * 0.1);
      places.push(...c);
      // Beside an edge the slope can belong to the face round the corner. Then the triangle's own direction is right.
      normals.push(...(n[0] * flat[0] + n[1] * flat[1] + n[2] * flat[2] < l * 0.88 ? flat.map(m => m / l) : n));
    }
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const q = id(i, j, k);
    for (let a = 0; a < 3; a++) {
      const p = f[q] < 0, r = f[q + step[a]] < 0;
      if (p === r) continue;
      const b = step[(a + 1) % 3], c = step[(a + 2) % 3], quad = [q, q - b, q - b - c, q - c].map(v => corner.get(v)!);
      if (!p) quad.reverse();
      // Fold each patch along the line that stays on the surface, or a slanting edge comes out like a saw.
      const [t, u, v, w] = quad, off = (m: Spot, o: Spot) => Math.abs(s.away((m[0] + o[0]) / 2, (m[1] + o[1]) / 2, (m[2] + o[2]) / 2));
      if (off(u, w) < off(t, v)) { face(t, u, w); face(u, v, w); } else { face(t, u, v); face(t, v, w); }
    }
  }
  return { places, normals };
}
