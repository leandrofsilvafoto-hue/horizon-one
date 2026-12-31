// The shape of Veyra: ground height, scattered rocks and mineral deposits. No drawing here.
// Everything comes from one seeded random sequence. Saved games store deposit ids and positions,
// so changing the ORDER of the random calls below would break every existing save.
import { ZERO, type DepositKind } from './data.ts';
import { HALF, ROUND, distance, lerp, smooth, wrap } from './maths.ts';
import { floorBelow, isBelow, mines, veinSpots } from './mines.ts';
import { fields } from './vents.ts';

const { sin, cos, max, hypot, floor } = Math;

export const CELL = 5; // metres between the corners of the ground
export const CELLS = ROUND / CELL; // corners once around the planet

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

/** The same noise, but it comes out alike after once around the planet. many: how many bumps that is. shift: which of its patterns. */
const roundNoise = (x: number, z: number, many: number, shift: number) => {
  const p = x / ROUND * many, q = z / ROUND * many, i = floor(p), j = floor(q), u = p - i, v = q - j;
  const h = (a: number, b: number) => table[(((a % many + many) % many + shift) * 73 + ((b % many + many) % many + shift * 3) * 179) % 4096];
  const s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  return lerp(lerp(h(i, j), h(i + 1, j), s), lerp(h(i, j + 1), h(i + 1, j + 1), s), t);
};

/** The country around the landing site. It must never change: bases stand on it. */
const HOME = 340, BEYOND = 460; // metres within which it is all there is, and from which the rest of the planet takes over
const homeGround = (x: number, z: number, d: number) => {
  let h = (noise(x / 90 + 40, z / 90 + 9) - 0.45) * 26 + (noise(x / 34 + 7, z / 34) - 0.5) * 8 + (noise(x / 11, z / 11 + 50) - 0.5) * 1.1;
  h += smooth(0.68, 0.9, noise(x / 60 + 90, z / 60 + 20)) * 20;
  h = lerp(0, h, smooth(46, 120, d)); // flat around the lander
  return lerp(h, 2, 1 - smooth(16, 34, hypot(x - ZERO.x, z - ZERO.z))); // flat around the wreck
};

/** Great craters, far from the landing site. A quarry, a crash or a hidden camp could lie in any of them. */
export type Crater = { x: number; z: number; r: number };
export const craters: Crater[] = [];
{
  let own = 611;
  const roll = () => { own = (own * 16807) % 2147483647; return own / 2147483647; };
  for (let tries = 0; craters.length < 17 && tries < 900; tries++) {
    const c = { x: (roll() - 0.5) * ROUND, z: (roll() - 0.5) * ROUND, r: 42 + roll() ** 2 * 105 };
    if (hypot(c.x, c.z) > BEYOND + c.r * 1.7 && craters.every(o => distance(o, c) > (o.r + c.r) * 1.35)) craters.push(c);
  }
}
/** The rest of the planet: rolling plains, two or three stretches of high ridges, and the great craters. */
const farGround = (x: number, z: number) => {
  const plain = smooth(0.56, 0.34, roundNoise(x, z, 7, 11));
  let high = smooth(0.5, 0.74, roundNoise(x, z, 6, 29));
  for (const c of craters) high *= smooth(1, 2.3, distance(c, { x, z }) / c.r); // a crater inside a mountain would have walls nobody gets over
  let h = (roundNoise(x, z, 26, 3) - 0.45) * 28 + (roundNoise(x, z, 70, 17) - 0.5) * 8 + smooth(0.68, 0.9, roundNoise(x, z, 40, 41)) * 20;
  h *= 1 - Math.max(plain * 0.72, high * 0.55);
  const crest = 1 - Math.abs(roundNoise(x, z, 17, 53) * 2 - 1);
  h += high * (crest * crest * 40 + (roundNoise(x, z, 48, 67) - 0.5) * 13);
  for (const c of craters) {
    const far = distance(c, { x, z }) / c.r;
    if (far > 1.7) continue;
    const uneven = far + (roundNoise(x, z, 60, 83) - 0.5) * 0.16, inside = 1 - smooth(0.52, 1, uneven), rim = Math.exp(-(((uneven - 1.04) * 5) ** 2)) * smooth(1.7, 1.35, far);
    h = lerp(h, h * 0.18 - c.r * 0.17, inside) + rim * c.r * 0.1;
  }
  return h + (roundNoise(x, z, 218, 5) - 0.5) * 1.1;
};

export const exactHeight = (x: number, z: number) => {
  x = wrap(x); z = wrap(z);
  const d = hypot(x, z), k = smooth(HOME, BEYOND, d);
  return k === 0 ? homeGround(x, z, d) : k === 1 ? farGround(x, z) : lerp(homeGround(x, z, d), farGround(x, z), k);
};

const around = (i: number) => ((i % CELLS) + CELLS) % CELLS;
// Worked out when first asked for. Doing the whole planet at the start would make everybody wait.
const plainHeights = new Float32Array(CELLS * CELLS).fill(NaN), heights = new Float32Array(CELLS * CELLS).fill(NaN);
const plainCorner = (i: number, j: number): number => {
  const q = around(j) * CELLS + around(i), h = plainHeights[q];
  if (h === h) return h;
  plainHeights[q] = exactHeight(around(i) * CELL - HALF, around(j) * CELL - HALF);
  return plainHeights[q]; // as it was stored, so that asking twice gives the same
};
/** Holes dug by the player: metres below the natural ground, by corner number. Below 0: thrown up around a hole. Set through digging.ts. */
const holes = new Map<number, number>();
/** Corners whose height changed, for whoever draws the ground. */
export const changedCorners = new Set<number>();
export function setHole(q: number, deep: number): void {
  if ((holes.get(q) ?? 0) === deep) return;
  if (deep) holes.set(q, deep); else holes.delete(q);
  heights[q] = NaN;
  changedCorners.add(q);
}
export const holeAtCorner = (i: number, j: number): number => holes.get(around(j) * CELLS + around(i)) ?? 0;
/** How deep the ground is dug out at a place, by its nearest corner. */
export const holeAt = (p: { x: number; z: number }): number => holes.size ? holeAtCorner(Math.round((p.x + HALF) / CELL), Math.round((p.z + HALF) / CELL)) : 0;
/** The height of one corner of the ground. Corner 0, 0 lies at -HALF, -HALF. */
export const cornerAt = (i: number, j: number): number => {
  const q = around(j) * CELLS + around(i);
  let h = heights[q];
  if (h === h) return h;
  h = plainCorner(i, j);
  // Level ground in front of every mine, cut a little into the hill behind it.
  const x = around(i) * CELL - HALF, z = around(j) * CELL - HALF;
  for (const m of mines) {
    const dx = x - m.x, dz = z - m.z;
    if (Math.abs(dx) > 16 || Math.abs(dz) > 16) continue;
    const out = dx * sin(m.angle) + dz * cos(m.angle), side = Math.abs(dx * cos(m.angle) - dz * sin(m.angle));
    if (out > -10 && out < 11 && side < 8) h = lerp(between(m.x, m.z, plainCorner), h, smooth(5, 11, out));
  }
  heights[q] = h - (holes.get(q) ?? 0);
  return heights[q];
};
const between = (x: number, z: number, corner: (i: number, j: number) => number) => {
  const gx = (x + HALF) / CELL, gz = (z + HALF) / CELL, i = floor(gx), j = floor(gz), u = gx - i, v = gz - j;
  const d = corner(i + 1, j), b = corner(i, j + 1);
  if (u + v <= 1) { const a = corner(i, j); return a + (d - a) * u + (b - a) * v; }
  const c = corner(i + 1, j + 1);
  return c + (b - c) * (1 - u) + (d - c) * (1 - v);
};
/** Height of the drawn ground at a point. Places beyond the line where the map joins up are fine too. */
export const groundAt = (x: number, z: number) => isBelow({ x, z }) ? floorBelow(x, z) : between(x, z, cornerAt);

/** Steepest change in ground height around a circle. */
export const roughness = (x: number, z: number, radius: number) =>
  max(...[0, 1, 2, 3, 4, 5].map(i => Math.abs(groundAt(x + cos(i) * radius, z + sin(i) * radius) - groundAt(x, z))));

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
{ // the rest of the planet, as thickly strewn, with a random sequence of its own
  let own = 90007;
  const roll = () => { own = (own * 16807) % 2147483647; return own / 2147483647; };
  for (let i = 0; i < 6600; i++) {
    const x = (roll() - 0.5) * ROUND, z = (roll() - 0.5) * ROUND, size = roll() ** 5 * 5.5 + 0.18, flat = 0.6 + roll() * 0.7, rx = roll() * 3, ry = roll() * 6, rz = roll() * 3;
    if (Math.max(Math.abs(x), Math.abs(z)) > 390 && !fields.some(f => distance(f, { x, z }) < f.radius)) rocks.push({ x, z, size, flat, rx, ry, rz });
  }
}

/** bare: there is nothing here after all, the entry only keeps its number. late: it was still there until the map grew. mine: it lies inside this mine. */
export type DepositSpot = { id: number; kind: DepositKind; x: number; z: number; full: number; size: number; angle: number; bare?: true; late?: true; mine?: number };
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
const KEEP: Record<DepositKind, number> = { iron: 3, silica: 2, ice: 4, titan: 3, copper: 3, lithium: 3, uranium: 1, iridium: 1, stone: 1, sand: 1 }; // one cluster in this many
/** Since the map grew: fewer still near the base, and rich fields far away instead. */
const KEEP_NOW: Record<DepositKind, number> = { iron: 6, silica: 3, ice: 4, titan: 6, copper: 6, lithium: 6, uranium: 2, iridium: 1, stone: 1, sand: 1 };
for (const kind of Object.keys(KEEP) as DepositKind[]) {
  const clusters: DepositSpot[][] = [];
  for (const d of depositSpots) {
    if (d.kind !== kind) continue;
    const last = clusters.at(-1);
    if (last && d.id - last.at(-1)!.id < 2 && hypot(d.x - last[0].x, d.z - last[0].z) < 25) last.push(d); else clusters.push([d]);
  }
  clusters.sort((a, b) => hypot(a[0].x, a[0].z) - hypot(b[0].x, b[0].z));
  clusters.forEach((c, i) => c.forEach((d, k) => { if (i % KEEP[kind] || k > (kind === 'iron' ? 2 : 1)) d.bare = true; else if (i % KEEP_NOW[kind]) d.bare = d.late = true; }));
}

// Rich fields of ore, spread over the rest of the planet. Their numbers start at 4000: 1000 is for veins, 2000 for what lies deep underground, 3000 for vents.
{
  const FAR: [DepositKind, number, number, number][] = [ // mineral, fields, and from how many metres to how many
    ['iron', 9, 350, 1200], ['silica', 7, 350, 1200], ['ice', 7, 380, 1200], ['copper', 8, 380, 1200], ['lithium', 7, 450, 1200], ['titan', 7, 500, 1300], ['uranium', 4, 650, 1500], ['iridium', 4, 750, 1600],
  ];
  let own = 31337, id = 4000;
  const roll = () => { own = (own * 16807) % 2147483647; return own / 2147483647; }, middles: { x: number; z: number }[] = [];
  for (const [kind, many, from, to] of FAR) for (let n = 0; n < many; n++) for (let tries = 0; tries < 300; tries++) {
    const at = { x: (roll() - 0.5) * (ROUND - 60), z: (roll() - 0.5) * (ROUND - 60) }, d = hypot(at.x, at.z);
    if (d < from || d > to || middles.some(m => distance(m, at) < 95) || fields.some(f => distance(f, at) < f.radius + 30) || roughness(at.x, at.z, 9) > 4) continue;
    middles.push(at);
    const rare = kind === 'uranium' || kind === 'iridium', spots: { x: number; z: number }[] = [];
    for (let k = 0; k < 40 && spots.length < (rare ? 3 : 4 + n % 3); k++) {
      const p = { x: at.x + (roll() - 0.5) * 30, z: at.z + (roll() - 0.5) * 30 };
      if (spots.every(o => hypot(o.x - p.x, o.z - p.z) > 6)) spots.push(p);
    }
    for (const p of spots) depositSpots.push({ id: id++, kind, ...p, full: rare ? 14 + floor(roll() * 8) : 20 + floor(roll() * 16), size: 1.05 + roll() * 0.6, angle: roll() * 6 });
    break;
  }
}

// Veins in the mines have numbers of their own.
depositSpots.push(...veinSpots);
