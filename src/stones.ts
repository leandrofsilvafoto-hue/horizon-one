// Shapes of everything the planet itself is made of: boulders, cliffs, basalt columns, arches, pebbles and mineral outcrops.
import * as T from 'three';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DepositKind } from './data.ts';
import { LOOK } from './look.ts';
import scans from './scans/crags.json';

const { sin, cos, max, hypot, PI } = Math;
/** The same shapes every time. */
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function sheet(places: number[], index: number[], crease = 0.6): T.BufferGeometry {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  g.setIndex(index);
  return mergeVertices(toCreasedNormals(g, crease), 1e-3);
}
/** Scanned boulders, about two metres across, standing on nothing: sink them a little. */
export const boulderShapes = (plain = false) => (plain ? scans.farBoulders : scans.boulders).map(b => sheet(b.places, b.index));
const CLIFF = [[3.4, 2.7, 4], [6, 3.8, 6.6], [0.95, 1.4, 1.3]];
/** Scanned rock faces, all brought to about sixteen metres wide, open side towards +z. */
export const cliffShapes = (plain = false) => (plain ? scans.farCliffs : scans.cliffs).map((c, i) => sheet(c.places, c.index, 0.8).scale(CLIFF[i][0], CLIFF[i][1], CLIFF[i][2]).translate(0, 0, -2));

/** One pillar with uneven sides, a bevelled top that slopes a little, and no floor. */
function pillar(out: { places: number[]; index: number[] }, x: number, z: number, r: number, h: number, leanX: number, leanZ: number, roll: () => number, plain: boolean, sides = 6): void {
  const first = out.places.length / 3, turn = roll() * 0.25, ring = Array.from({ length: sides }, (_, i) => { const a = turn + (i + (roll() - 0.5) * 0.35) / sides * PI * 2, k = r * (0.9 + roll() * 0.18); return [sin(a) * k, cos(a) * k]; });
  const tiltX = (roll() - 0.5) * 0.5, tiltZ = (roll() - 0.5) * 0.5, bevel = r * 0.16;
  const rings = plain ? [[-3, 1.04], [h, 0.92]] : [[-3, 1.04], [h - bevel, 1], [h, 0.82]], last = rings.length - 1;
  for (const [y, k] of rings) for (const [a, b] of ring) {
    const top = y < 0 ? 0 : (a * tiltX + b * tiltZ);
    out.places.push(x + a * k + leanX * max(0, y), y + top, z + b * k + leanZ * max(0, y));
  }
  for (let l = 0; l < last; l++) for (let i = 0; i < sides; i++) { const j = (i + 1) % sides, a = first + l * sides; out.index.push(a + i, a + j, a + sides + i, a + j, a + sides + j, a + sides + i); }
  for (let i = 1; i < sides - 1; i++) out.index.push(first + sides * last, first + sides * last + i, first + sides * last + i + 1);
}
/** A stand of pillars packed like honeycomb, tallest towards the back, leaning out at the front, with fallen ones around. */
function columns(seed: number, wide: number, r: number, tall: number, plain = false): { places: number[]; index: number[] } {
  const roll = dice(seed), out = { places: [] as number[], index: [] as number[] }, pitch = r * 1.76, n = Math.ceil(wide / pitch), all: { x: number; z: number; h: number; from: number }[] = [];
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const x = (i + (j & 1) / 2) * pitch, z = j * pitch * 0.87, d = hypot(x, z * 1.25) / wide, edge = d + (roll() - 0.5) * 0.3;
    if (edge > 1) continue;
    const back = 0.5 - z / wide * 0.5, h = tall * (0.1 + 0.9 * (1 - edge) ** 0.8 * back) * (0.5 + roll() * 0.85);
    if (h > r * 0.5) all.push({ x, z, h, from: out.index.length });
    if (h > r * 0.5) pillar(out, x, z, r * (0.96 + roll() * 0.08), h, x / wide * 0.2 + 0.05, z / wide * 0.24, roll, plain);
  }
  // Far away, leave out the sides that stand against a taller neighbour: nobody can see them.
  if (plain) out.index = all.flatMap((p, k) => out.index.slice(p.from, all[k + 1]?.from).filter((_, i) => {
    const side = Math.floor(i / 6), a = (side + 0.5) / 6 * PI * 2;
    return side > 5 || !all.some(o => o.h > p.h + 0.1 && hypot(o.x - p.x - sin(a) * pitch, o.z - p.z - cos(a) * pitch) < pitch * 0.3);
  }));
  return out;
}
/** 0 to 2: three stands to choose from. plain: without bevels, for far away. */
export const columnShapes = (plain = false) => [columns(17, 4.1, 0.48, 10.5, plain), columns(203, 4.2, 0.58, 7, plain), columns(911, 4.4, 0.46, 8.5, plain)].map(c => sheet(c.places, c.index, 0.35));

/** A natural arch, about sixteen metres between its feet. */
export function archShape(seed: number): T.BufferGeometry {
  const roll = dice(seed), places: number[] = [], index: number[] = [], N = 26, M = 12, wave = Array.from({ length: 10 }, () => [1 + roll() * 7, roll() * 6.3, roll() * 6.3]);
  const rough = (u: number, a: number) => wave.reduce((s, [f, p, q], i) => s + sin(u * f * 3 + p) * cos(a * (1 + i % 4) + q) / (1.4 + i * 0.4), 0) * 0.42;
  for (let i = 0; i <= N; i++) {
    const u = i / N, k = -0.12 + u * (PI + 0.24), cx = -cos(k) * 8.2, cy = sin(k) * 8.6 - 0.6 + (u - 0.5) * 1.6, foot = max(0, 1 - sin(k)) ** 2;
    for (let j = 0; j < M; j++) {
      const a = j / M * 2 * PI, r = (1.75 + foot * 2.1) * (1 + rough(u, a) * 0.3 + (roll() - 0.5) * 0.16), inward = cos(a) * r, side = sin(a) * r * 1.15;
      places.push(cx - cos(k) * inward, cy + sin(k) * inward * 0.85, side + sin(u * 5 + seed) * 0.8);
      if (i < N) { const q = i * M + j, w = i * M + (j + 1) % M; index.push(q, w, q + M, w, w + M, q + M); }
    }
  }
  return sheet(places, index, 0.5);
}

/** Small loose stones: the boulders again, with very few faces. */
export const pebbleShapes = () => scans.pebbles.map(b => sheet(b.places, b.index, 0.5));

/* ---------- Mineral outcrops ---------- */
// finish: how rough, how much ore runs through the stone, how much it is crystal, and an unused zero that far.ts reads as "not a lamp".
type Lump = { shape: T.BufferGeometry; colour: string; finish: [number, number, number] };
type At = [x: number, y: number, z: number, rx?: number, ry?: number, rz?: number];
const put = (shape: T.BufferGeometry, [x, y, z, rx = 0, ry = 0, rz = 0]: At) => shape.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z));

/** A six-sided crystal: thin, uneven, with an off-centre point. */
function prism(r: number, h: number, roll: () => number): T.BufferGeometry {
  const places: number[] = [], index: number[] = [], sides = Array.from({ length: 6 }, (_, i) => { const a = (i + (roll() - 0.5) * 0.3) / 6 * 2 * PI, k = r * (0.75 + roll() * 0.4); return [sin(a) * k, cos(a) * k]; });
  for (const [a, b] of sides) places.push(a * 0.85, 0, b * 0.85);
  for (const [a, b] of sides) places.push(a, h * (0.7 + roll() * 0.12), b);
  places.push((roll() - 0.5) * r * 0.7, h, (roll() - 0.5) * r * 0.7);
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; index.push(i, j, 6 + i, j, 6 + j, 6 + i, 6 + i, 6 + j, 12); }
  return sheet(places, index, 0.1);
}
/** A broken plate with a crooked outline and bevelled rim. */
function plate(r: number, thick: number, roll: () => number): T.BufferGeometry {
  const places: number[] = [], index: number[] = [], n = 6 + Math.floor(roll() * 3), rim = Array.from({ length: n }, (_, i) => { const a = (i + (roll() - 0.5) * 0.6) / n * 2 * PI, k = r * (0.65 + roll() * 0.5); return [sin(a) * k, cos(a) * k * 0.8]; });
  for (const [y, k] of [[-thick, 0.96], [thick * 0.6, 1], [thick, 0.93]] as const) for (const [a, b] of rim) places.push(a * k, y, b * k);
  for (let l = 0; l < 2; l++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = l * n; index.push(a + i, a + j, a + n + i, a + j, a + n + j, a + n + i); }
  for (let i = 1; i < n - 1; i++) index.push(2 * n, 2 * n + i, 2 * n + i + 1, 0, i + 1, i);
  return sheet(places, index, 0.15);
}

const cube = (r: number): [number[], number[]] => [[-r, -r, -r, r, -r, -r, r, r, -r, -r, r, -r, -r, -r, r, r, -r, r, r, r, r, -r, r, r].map(n => n * 0.6), [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5]];

export function depositShape(kind: DepositKind): T.BufferGeometry {
  const [ore, pale] = LOOK.deposit[kind], nugget = pebbleShapes()[1], roll = dice(kind.length * 977 + kind.charCodeAt(0) * 31), boulders = boulderShapes(), lumps: Lump[] = [];
  const stone = (which: number, size: number, tall: number, much: number, ...at: At) => lumps.push({ shape: put(boulders[which].clone().scale(size, size * tall, size), at), colour: ore, finish: [0.9, much, 0] });
  /** Crystals fanning out from one place. */
  const spray = (n: number, x: number, y: number, z: number, r: number, h: number, open: number, rough = 0.3) => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + roll() * 0.6, out = open * (i / n) ** 0.7, k = 1 - 0.55 * i / n;
      lumps.push({ shape: put(prism(r * (0.55 + roll() * 0.6) * (0.6 + k * 0.5), h * k * (0.7 + roll() * 0.5), roll), [x + sin(a) * out * 0.95, y, z + cos(a) * out * 0.95, cos(a) * out, 0, -sin(a) * out]), colour: roll() < 0.4 ? pale : ore, finish: [rough, 0, 1] });
    }
  };
  switch (kind) {
    case 'iron': // banded, rusty boulders
      stone(2, 1.15, 0.95, 1, 0, 0.45, 0, 0, 0.4); stone(0, 1, 1.2, 0.9, 1.05, 0.25, 0.55, 0.1, 2.1, 0.2); stone(3, 0.8, 1.3, 1, -0.95, 0.2, 0.7, 0, 4); stone(1, 0.5, 1, 0.8, 0.3, 0.15, -1.25, 0.3, 1);
      break;
    case 'copper': // green crusts over dark stone, with raw metal breaking out
      stone(1, 1.15, 1.1, 1, 0, 0.4, 0, 0, 1.2); stone(2, 0.75, 1.15, 0.9, 1, 0.25, -0.5, 0, 3); stone(0, 0.8, 1.1, 1, -0.85, 0.2, -0.6, 0, 5.1);
      for (let i = 0; i < 5; i++) lumps.push({ shape: put(nugget.clone().scale(0.3, 0.26, 0.3), [sin(i * 2.2) * 0.6, 0.75 + (i % 2) * 0.12, cos(i * 2.2) * 0.55, i, i * 2, 0]), colour: pale, finish: [0.5, 1.6, 0] });
      break;
    case 'silica': // milky quartz growing out of the ground in sprays
      stone(3, 1.1, 0.9, 0.25, 0, 0, 0, 0, 0.6); stone(0, 0.7, 0.9, 0.25, 0.8, -0.05, 0.3, 0, 2);
      spray(8, 0, 0, 0, 0.34, 2.3, 0.42); spray(7, 0.7, 0, 0.3, 0.24, 1.15, 0.5); spray(6, -0.65, 0, 0.35, 0.2, 0.85, 0.55); spray(5, 0.1, 0, -0.75, 0.17, 0.7, 0.6);
      break;
    case 'ice': // plates of old ice pushed up against each other
      for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.25 + i * 0.16; lumps.push({ shape: put(plate(1.05 - i * 0.05, 0.13 + roll() * 0.1, roll), [sin(a) * d, 0.32 - i * 0.025, cos(a) * d, cos(a) * (1.05 - i * 0.09), roll() * 6, -sin(a) * (1.05 - i * 0.09)]), colour: roll() < 0.45 ? pale : ore, finish: [0.24, 0, 0.8] }); }
      for (let i = 0; i < 7; i++) lumps.push({ shape: put(plate(0.3, 0.09, roll), [sin(i * 0.9 + 0.3) * 1.75, 0.03, cos(i * 0.9 + 0.3) * 1.65, roll() * 0.4, i, roll() * 0.4]), colour: pale, finish: [0.35, 0, 0.7] });
      break;
    case 'titan': { // dark metal pillars with light in the cracks between them
      const c = columns(77, 1.35, 0.27, 3.3);
      lumps.push({ shape: sheet(c.places, c.index, 0.35), colour: ore, finish: [0.42, 0.75, 0] });
      stone(1, 0.7, 0.8, 0.7, 1.15, 0.05, 0.6, 0, 1); stone(2, 0.5, 0.8, 0.7, -1.1, 0.05, 0.75);
      break;
    }
    case 'uranium': { // pitch-black, split rock, with fans of thin yellow-green leaves growing out of the splits
      const black = (which: number, size: number, tall: number, ...at: At) => lumps.push({ shape: put(boulders[which].clone().scale(size, size * tall, size), at), colour: LOOK.uraniumRock, finish: [0.55, 0.35, 0] });
      black(1, 1.05, 1.15, -0.5, 0.35, 0, 0.1, 2.2, 0.28); black(2, 0.95, 1.3, 0.62, 0.3, 0.1, 0, 0.6, -0.3); black(3, 0.6, 0.9, 0.1, 0.05, 1.15, 0, 3); black(0, 0.45, 1, -1.3, 0.05, 0.85, 0.2, 1);
      for (const [x, y, z, n, r] of [[0.05, 0.95, 0.05, 18, 0.24], [0.12, 0.75, 0.6, 14, 0.2], [0.05, 0.75, -0.5, 14, 0.2], [-0.8, 0.95, 0.35, 10, 0.15], [0.95, 0.9, 0.35, 10, 0.15], [-0.5, 0.05, 1.05, 9, 0.15], [0.75, 0.05, 1.0, 8, 0.13], [-1.3, 0.1, -0.4, 8, 0.14]])
        for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + roll(), open = 0.2 + roll() * 0.95, k = r * (0.7 + roll() * 0.6), leaf = sheet(...cube(k), 0.1).scale(1, 1.25, 0.09).translate(0, k * 0.6, 0); lumps.push({ shape: put(leaf, [x + sin(a) * r * 0.7, y, z + cos(a) * r * 0.7, cos(a) * open, a, -sin(a) * open]), colour: roll() < 0.35 ? pale : ore, finish: [0.3, 0, 1] }); }
      break;
    }
    case 'iridium': { // cold, mirror-bright metal grown in steps, block upon block, out of a broken grey shell
      stone(3, 1.25, 0.6, 0.1, 0, 0, 0, 0, 1.4); stone(0, 0.65, 0.9, 0.1, 1.15, 0, -0.45, 0, 3); stone(2, 0.55, 0.9, 0.1, -1.15, 0, 0.5, 0.2, 5);
      const block = (r: number, at: At, colour: string) => lumps.push({ shape: put(sheet(...cube(r), 0.1), at), colour, finish: [0.16, 1.1, 0.28] });
      for (const [x, z, r, tall, turn, lean] of [[0, 0, 0.72, 4, 0.5, 0.1], [0.72, 0.42, 0.5, 3, 1.3, -0.25], [-0.68, 0.3, 0.54, 3, 0.1, 0.3], [0.15, -0.72, 0.46, 3, 2, -0.12], [-0.25, 0.95, 0.36, 2, 0.8, 0.35]])
        for (let i = 0; i < tall; i++) { const k = r * 0.8 ** i, y = 0.2 + r * i * 0.5; block(k, [x + sin(lean) * y * 0.8 + (roll() - 0.5) * 0.14, y, z + (roll() - 0.5) * 0.14, lean * 0.6 + (roll() - 0.5) * 0.9, turn + roll() * 1.2, -lean + (roll() - 0.5) * 0.9], i % 2 ? pale : ore); if (i < tall - 1) block(k * 0.45, [x + sin(turn + i * 2) * k * 0.62, y + k * 0.35, z + cos(turn + i * 2) * k * 0.62, roll() * 1.5, turn, roll() * 1.5], pale); }
      break;
    }
    case 'lithium': // stacked leaves, like the pages of a book
      stone(0, 1.05, 1.1, 0.35, 0, 0.1, 0, 0, 0.3); stone(3, 0.65, 1, 0.35, 0.95, 0, 0.35);
      for (let b = 0; b < 4; b++) { const a = b * 1.75 + 0.4; for (let i = 0; i < 4; i++) { const p = plate(0.52 - b * 0.05, 0.035, roll); p.rotateZ(PI / 2).translate(i * 0.115, 0.35 - i * 0.05, 0); lumps.push({ shape: put(p, [sin(a) * 0.5, 0.35, cos(a) * 0.5, cos(a) * 0.35, a, -sin(a) * 0.35]), colour: i % 2 ? pale : ore, finish: [0.3, 0, 0.75] }); } }
  }
  const places: number[] = [], normals: number[] = [], colours: number[] = [], finishes: number[] = [], index: number[] = [], c = new T.Color();
  for (const { shape, colour, finish } of lumps) {
    const first = places.length / 3, n = shape.attributes.position.count;
    c.set(colour);
    places.push(...shape.attributes.position.array); normals.push(...shape.attributes.normal.array);
    for (let i = 0; i < n; i++) { colours.push(c.r, c.g, c.b); finishes.push(...finish, 0); }
    if (shape.index) for (const i of shape.index.array) index.push(first + i); else for (let i = 0; i < n; i++) index.push(first + i);
    shape.dispose();
  }
  const g = new T.BufferGeometry();
  for (const [name, list, size] of [['position', places, 3], ['normal', normals, 3], ['color', colours, 3], ['finish', finishes, 4]] as const) g.setAttribute(name, new T.Float32BufferAttribute(list, size));
  return g.setIndex(index);
}
