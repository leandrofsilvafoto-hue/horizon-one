// The shape of Veyra: ground height, scattered rocks and mineral deposits. No drawing here.
// Everything comes from one seeded random sequence. Saved games store deposit ids and positions,
// so changing the ORDER of the random calls below would break every existing save.
import { ZERO, type DepositKind } from './data.ts';
import { clamp, lerp, smooth } from './maths.ts';
import { floorBelow, mines, veinSpots } from './mines.ts';

const { sin, cos, max, hypot, floor } = Math;

export const SIZE = 860; // metres across
export const CELLS = 172;
export const CELL = SIZE / CELLS;

let seed = 71;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

const table = Array.from({ length: 4096 }, () => random());
/** Smooth noise from 0 to 1. */
export const noise = (x: number, z: number) => {
  const i = floor(x), j = floor(z), u = x - i, v = z - j;
  const h = (a: number, b: number) => table[((a * 73 + b * 179) % 4096 + 4096) % 4096];
  const s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  return lerp(lerp(h(i, j), h(i + 1, j), s), lerp(h(i, j + 1), h(i + 1, j + 1), s), t);
};

export const exactHeight = (x: number, z: number) => {
  const d = hypot(x, z);
  let h = (noise(x / 90 + 40, z / 90 + 9) - 0.45) * 26 + (noise(x / 34 + 7, z / 34) - 0.5) * 8 + (noise(x / 11, z / 11 + 50) - 0.5) * 1.1;
  h += smooth(0.68, 0.9, noise(x / 60 + 90, z / 60 + 20)) * 20;
  h = lerp(0, h, smooth(46, 120, d)); // flat around the lander
  h = lerp(h, 2, 1 - smooth(16, 34, hypot(x - ZERO.x, z - ZERO.z))); // flat around the wreck
  return h + smooth(340, 415, d) * 70 * (0.6 + noise(x / 25, z / 25) * 0.8); // ridge at the edge
};

export const heights = new Float32Array((CELLS + 1) * (CELLS + 1));
for (let j = 0; j <= CELLS; j++) for (let i = 0; i <= CELLS; i++) heights[j * (CELLS + 1) + i] = exactHeight(i * CELL - SIZE / 2, j * CELL - SIZE / 2);

/** Height of the drawn ground at a point. */
export const groundAt = (x: number, z: number) => {
  if (x > 700) return floorBelow(x, z); // down in a mine
  const gx = clamp((x + SIZE / 2) / CELL, 0, CELLS - 0.001), gz = clamp((z + SIZE / 2) / CELL, 0, CELLS - 0.001);
  const i = floor(gx), j = floor(gz), u = gx - i, v = gz - j, q = j * (CELLS + 1) + i;
  const a = heights[q], d = heights[q + 1], b = heights[q + CELLS + 1], c = heights[q + CELLS + 2];
  return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
};

// Level ground in front of every mine, cut a little into the hill behind it.
for (const m of mines) {
  const level = groundAt(m.x, m.z);
  for (let j = 0; j <= CELLS; j++) for (let i = 0; i <= CELLS; i++) {
    const dx = i * CELL - SIZE / 2 - m.x, dz = j * CELL - SIZE / 2 - m.z, out = dx * sin(m.angle) + dz * cos(m.angle), side = Math.abs(dx * cos(m.angle) - dz * sin(m.angle)), q = j * (CELLS + 1) + i;
    if (out > -10 && out < 11 && side < 8) heights[q] = lerp(level, heights[q], smooth(5, 11, out));
  }
}

/** Star directions on a unit half-sphere: x, y, z, x, y, z ... */
export const stars: number[] = [];
for (let i = 0; i < 900; i++) {
  const a = random() * 6.28, y = random() * 0.95 + 0.04, r = Math.sqrt(1 - y * y);
  stars.push(cos(a) * r, y, sin(a) * r);
}

export type Rock = { x: number; z: number; size: number; flat: number; rx: number; ry: number; rz: number };
export const rocks: Rock[] = [];
for (let i = 0; i < 700; i++) {
  let x, z;
  do { x = (random() - 0.5) * 780; z = (random() - 0.5) * 780; } while (hypot(x, z) < 24);
  const size = (random() ** 5 * 4.5 + 0.18) * (hypot(x, z) < 70 ? 0.35 : 1);
  const rx = random() * 3, ry = random() * 6, rz = random() * 3;
  rocks.push({ x, z, size, flat: 0.6 + random() * 0.7, rx, ry, rz });
}

/** bare: there is nothing here after all, the entry only keeps its number. mine: it lies inside this mine. */
export type DepositSpot = { id: number; kind: DepositKind; x: number; z: number; full: number; size: number; angle: number; bare?: true; mine?: number };
export const depositSpots: DepositSpot[] = [];
const add = (kind: DepositKind, x: number, z: number, full: number) => {
  if (hypot(x, z) > 335 || hypot(x - ZERO.x, z - ZERO.z) < 20) return;
  depositSpots.push({ id: depositSpots.length, kind, x, z, full, size: 0.8 + random() * 0.5, angle: random() * 6 });
};
const nearLander: [DepositKind, number, number][] = [
  ['iron', 17, 17], ['iron', 23, 9], ['iron', 28, 20], ['silica', -20, 15], ['silica', -26, 22], ['silica', -17, 27],
  ['ice', -12, -27], ['ice', -20, -33], ['ice', -3, -34]];
nearLander.forEach(([kind, x, z]) => add(kind, x, z, 9));
for (let c = 0; c < 62; c++) {
  const a = random() * 6.28, d = 48 + random() * 275, kind = (['iron', 'silica', 'iron', 'ice'] as const)[c % 4];
  for (let k = 0; k < 3 + random() * 2; k++) add(kind, cos(a) * d + (random() - 0.5) * 17, sin(a) * d + (random() - 0.5) * 17, 8 + floor(random() * 7));
}
for (let c = 0; c < 11; c++) {
  const a = c / 11 * 6.28 + random() * 0.4, d = 165 + random() * 130;
  for (let k = 0; k < 3; k++) add('titan', cos(a) * d + (random() - 0.5) * 18, sin(a) * d + (random() - 0.5) * 18, 12);
}

// Copper and lithium came later. They have their own random sequence and come after everything above, so older saves keep their deposits.
let laterSeed = 1907;
const later = () => { laterSeed = (laterSeed * 16807) % 2147483647; return laterSeed / 2147483647; };
const addLater = (kind: DepositKind, x: number, z: number, full: number) => {
  if (hypot(x, z) > 335 || hypot(x - ZERO.x, z - ZERO.z) < 20 || depositSpots.some(d => hypot(d.x - x, d.z - z) < 4)) return;
  depositSpots.push({ id: depositSpots.length, kind, x, z, full, size: 0.8 + later() * 0.5, angle: later() * 6 });
};
([['copper', 38, -20], ['copper', 43, -26], ['copper', 45, -17], ['lithium', -44, -12], ['lithium', -50, -6], ['lithium', -49, -17]] as [DepositKind, number, number][]).forEach(([kind, x, z]) => addLater(kind, x, z, 10));
for (let c = 0; c < 24; c++) {
  const a = later() * 6.28, d = 60 + later() * 255, kind = c % 5 < 3 ? 'copper' : 'lithium';
  for (let k = 0; k < 3; k++) addLater(kind, cos(a) * d + (later() - 0.5) * 17, sin(a) * d + (later() - 0.5) * 17, 9 + floor(later() * 6));
}

// The two rarest came last: a few pairs of rocks, far out.
let rareSeed = 4421;
const rare = () => { rareSeed = (rareSeed * 16807) % 2147483647; return rareSeed / 2147483647; };
for (const [kind, turn] of [['uranium', 0.4], ['iridium', 1.2]] as [DepositKind, number][]) for (let c = 0; c < 4; c++) {
  const a = turn + c * 1.57 + (rare() - 0.5) * 0.5, d = 215 + c * 22 + rare() * 15;
  for (let k = 0, left = 2; k < 12 && left; k++) {
    const x = cos(a) * d + (rare() - 0.5) * 18, z = sin(a) * d + (rare() - 0.5) * 18;
    if (hypot(x - ZERO.x, z - ZERO.z) < 24 || depositSpots.some(o => hypot(o.x - x, o.z - z) < 5)) continue;
    depositSpots.push({ id: depositSpots.length, kind, x, z, full: 10 + floor(rare() * 5), size: 0.9 + rare() * 0.4, angle: rare() * 6 });
    left--;
  }
}

// Minerals are scarce: only some of the clusters above are real. The nearest of each kind always is, so nobody gets stuck.
const KEEP: Record<DepositKind, number> = { iron: 3, silica: 2, ice: 4, titan: 3, copper: 3, lithium: 3, uranium: 1, iridium: 1 }; // one cluster in this many
for (const kind of Object.keys(KEEP) as DepositKind[]) {
  const clusters: DepositSpot[][] = [];
  for (const d of depositSpots) {
    if (d.kind !== kind) continue;
    const last = clusters.at(-1);
    if (last && d.id - last.at(-1)!.id < 2 && hypot(d.x - last[0].x, d.z - last[0].z) < 25) last.push(d); else clusters.push([d]);
  }
  clusters.sort((a, b) => hypot(a[0].x, a[0].z) - hypot(b[0].x, b[0].z));
  clusters.forEach((c, i) => c.forEach((d, k) => { if (i % KEEP[kind] || k > (kind === 'iron' ? 2 : 1)) d.bare = true; }));
}

// Veins in the mines have numbers of their own.
depositSpots.push(...veinSpots);

/** Steepest change in ground height around a circle. */
export const roughness = (x: number, z: number, radius: number) =>
  max(...[0, 1, 2, 3, 4, 5].map(i => Math.abs(groundAt(x + cos(i) * radius, z + sin(i) * radius) - groundAt(x, z))));
