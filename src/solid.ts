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

export type Skin = { places: number[]; normals: number[]; index: number[] };
/** Cover a solid with triangles about `size` across, with smooth normals taken from the solid itself. */
export function cover(s: Solid, size: number): Skin {
  const lo = s.from.map(v => v - size * 2), n = s.to.map((v, i) => ceil((v + size * 2 - lo[i]) / size) + 1), [nx, ny, nz] = n;
  const f = new Float32Array(nx * ny * nz), id = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) f[id(i, j, k)] = s.away(lo[0] + i * size, lo[1] + j * size, lo[2] + k * size);
  const places: number[] = [], normals: number[] = [], index: number[] = [], own = new Int32Array(f.length).fill(-1), e = size * 0.2;
  const slope = (x: number, y: number, z: number): Spot => {
    const g: Spot = [s.away(x + e, y, z) - s.away(x - e, y, z), s.away(x, y + e, z) - s.away(x, y - e, z), s.away(x, y, z + e) - s.away(x, y, z - e)], l = hypot(...g) || 1;
    return [g[0] / l, g[1] / l, g[2] / l];
  };
  const step = [1, nx, nx * ny];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const q = id(i, j, k);
    let inside = 0, count = 0, x = 0, y = 0, z = 0;
    for (let c = 0; c < 8; c++) if (f[q + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * step[2]] < 0) inside++;
    if (!inside || inside === 8) continue;
    for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) {
      if (c >> a & 1) continue;
      const u = q + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * step[2], p = f[u], r = f[u + step[a]];
      if (p < 0 === r < 0) continue;
      const t = p / (p - r);
      x += (c & 1) + (a === 0 ? t : 0); y += (c >> 1 & 1) + (a === 1 ? t : 0); z += (c >> 2) + (a === 2 ? t : 0); count++;
    }
    let at: Spot = [lo[0] + (i + x / count) * size, lo[1] + (j + y / count) * size, lo[2] + (k + z / count) * size], g = slope(...at);
    for (let r = 0; r < 2; r++) { const d = max(-size, min(size, s.away(...at))) * 0.8; at = [at[0] - g[0] * d, at[1] - g[1] * d, at[2] - g[2] * d]; g = slope(...at); }
    own[q] = places.length / 3;
    places.push(...at);
    normals.push(...g);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const q = id(i, j, k);
    for (let a = 0; a < 3; a++) {
      const p = f[q] < 0, r = f[q + step[a]] < 0;
      if (p === r) continue;
      const b = step[(a + 1) % 3], c = step[(a + 2) % 3], quad = [own[q], own[q - b], own[q - b - c], own[q - c]];
      if (!p) quad.reverse();
      index.push(quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]);
    }
  }
  return { places, normals, index };
}
