// The quarry: a tower on a deck with a bucket wheel on a long boom, and a yard for stone and sand behind it. The shape that stands still, and the parts that move.
import { LOOK } from './look.ts';
import { around, as, box, decal, hoop, housing, lit, pipe, tube, turned, type Decal, type Part, type Spot } from './models.ts';
import { strut } from './structures.ts';

const { PI, sin, cos } = Math, C = LOOK.model;
/** Where things are, for whoever moves them. pin: where the boom hangs. mast: where its cables start. outer, inner: how long the two halves of the boom are; the inner one slides. wheel: its radius. yard: the inside of the two bins at each level. */
export const QUARRY = {
  pin: { y: 3.35, z: 0.7 }, mast: { y: 7.3, z: -0.7 }, outer: 5.6, inner: 6.4, wheel: 1.3, eye: 4.9,
  yard: [{ z: -2.95, wide: 2.5, deep: 1.7, high: 1.2 }, { z: -2.95, wide: 2.5, deep: 1.7, high: 1.6 }, { z: -2.95, wide: 2.5, deep: 1.7, high: 2 }],
} as const;
const SIDE = 1.38; // how far each bin lies from the middle

export function quarryParts(accent: string, level: 1 | 2 | 3): { parts: Part[]; decals: Decal[] } {
  const y = QUARRY.yard[level - 1], top = 0.5 + y.high, p: Part[] = [
    // A deck on eight feet, and the tower with its ring.
    turned([[0, 0.2], [4.35, 0.2], [4.5, 0.28], [4.4, 0.4], [0, 0.4]], 8, C.dark, 0, 0, 0, 0, PI / 8, 0),
    ...around(8, (_, x, z) => [tube(0.16, 0.3, 0.45, 8, C.band, x * 4.05, 0.05, z * 4.05), housing(0.7, 0.12, 0.7, 0.03, C.frame, x * 4.2, 0.02, z * 4.2)], PI / 8),
    turned([[1.75, 0.4], [1.7, 0.6], [1.2, 1.5], [1.2, 2.2], [1.4, 2.35], [1.4, 2.5], [0, 2.5]], 8, C.hull, 0, 0, 0, 0, PI / 8, 0), turned([[1.23, 1.55], [1.24, 1.55], [1.24, 1.68], [1.23, 1.68]], 8, accent, 0, 0, 0, 0, PI / 8, 0),
    turned([[1.3, 2.5], [1.38, 2.52], [1.38, 2.62], [1.2, 2.64]], 32, C.metal, 0, 0, 0), ...around(20, (_, x, z) => [tube(0.035, 0.035, 0.05, 6, C.dark, x * 1.3, 2.65, z * 1.3)]),
    ...around(4, (a, x, z) => [strut([x * 3.7, 0.42, z * 3.7], [x * 1.25, 1.9, z * 1.25], 0.11, C.hull, 6), housing(0.5, 0.18, 0.5, 0.04, C.band, x * 3.7, 0.48, z * 3.7, 0, a)], PI / 4),
    // Two feet in front that take the weight of the boom.
    ...[-1, 1].flatMap(s => [strut([s * 1.1, 0.5, 2.6], [s * 2.2, 0.35, 4.3], 0.13, C.band, 6), tube(0.1, 0.1, 0.7, 10, C.metal, s * 2.2, 0.3, 4.3), tube(0.42, 0.5, 0.12, 14, C.frame, s * 2.2, 0.02, 4.3)]),
    // Where the power comes in, a ladder, a railing, two lamps.
    housing(0.7, 1.4, 0.5, 0.05, C.frame, 3.3, 1.1, 0.9, 0, -PI / 2), lit(box(0.02, 0.22, 0.4, C.airGlow, 3.56, 1.4, 0.9), 1.4), pipe(0.06, C.dark, [3.1, 0.5, 0.9], [2.4, 0.46, 0.7], [1.5, 0.7, 0.4]),
    ...[-0.2, 0.2].map(z => strut([-1.72, 0.4, z], [-1.5, 2.55, z], 0.03, C.metal, 4)), ...Array.from({ length: 7 }, (_, i) => box(0.035, 0.035, 0.4, C.metal, -1.7 + i * 0.03, 0.7 + i * 0.29, 0)),
    ...[-1, 1].flatMap(s => [strut([s * 3.3, 0.4, 2.3], [s * 3.3, 2.9, 2.3], 0.05, C.metal, 6), housing(0.5, 0.26, 0.2, 0.03, C.band, s * 3.3, 2.95, 2.38, 0.35, s * 0.3), lit(box(0.4, 0.17, 0.02, C.lamp, s * 3.3 + s * 0.03, 2.91, 2.49, 0.35, s * 0.3), 6)]),
    // Two bins side by side: stone on the left, sand on the right.
    ...[-1, 1].flatMap(s => { const x = s * SIDE; return [
      housing(y.wide + 0.2, 0.16, y.deep + 0.2, 0.04, C.band, x, 0.46, y.z), ...[-1, 1].flatMap(k => [housing(0.11, y.high, y.deep + 0.22, 0.03, C.hull, x + k * (y.wide / 2 + 0.05), 0.5 + y.high / 2, y.z), housing(y.wide + 0.2, y.high, 0.11, 0.03, C.hull, x, 0.5 + y.high / 2, y.z + k * (y.deep / 2 + 0.05)), box(0.16, y.high + 0.08, 0.16, C.band, x + k * (y.wide / 2 + 0.05), 0.5 + y.high / 2, y.z - y.deep / 2 - 0.05)]),
      ...[-0.6, 0, 0.6].map(k => box(0.09, y.high - 0.1, 0.05, C.band, x + k, 0.5 + y.high / 2, y.z - y.deep / 2 - 0.12)), box(y.wide + 0.22, 0.09, 0.05, s < 0 ? C.metal : accent, x, top - 0.12, y.z - y.deep / 2 - 0.13)]; }),
    // The chute that shares it out.
    ...[-1, 1].flatMap(s => [housing(0.95, 0.09, 1.5, 0.03, C.frame, s * 0.72, top + 0.42, -1.85, -0.35, s * 0.55), strut([s * 0.5, 0.4, -1.75], [s * 0.62, top + 0.3, -1.75], 0.06, C.metal, 5)]), housing(1.2, 0.5, 0.6, 0.05, C.band, 0, top + 0.72, -1.35),
  ];
  if (level > 1) p.push(
    // A motor house on one side, dust filters on the other.
    housing(1.5, 1.1, 1.9, 0.08, C.hull, 2.95, 0.98, -0.75), box(1.52, 0.09, 1.92, accent, 2.95, 1.3, -0.75), ...[0, 1, 2, 3, 4].map(i => box(0.05, 0.62, 0.12, C.metal, 3.71, 0.95, -1.35 + i * 0.3)), tube(0.36, 0.36, 0.1, 18, C.dark, 2.95, 1.56, -0.75), ...[0, 1, 2].map(i => box(0.64, 0.03, 0.05, C.metal, 2.95, 1.62, -0.75, 0, i * 1.05, 0)),
    ...[-0.4, 0.4].flatMap(z => [tube(0.36, 0.36, 1.9, 18, C.hull, -2.95, 1.35, z - 0.7), hoop(0.37, 0.04, C.band, -2.95, 0.8, z - 0.7), hoop(0.37, 0.04, C.band, -2.95, 1.9, z - 0.7), turned([[0, 0.3], [0.2, 0.26], [0.36, 0]], 18, C.metal, -2.95, 2.3, z - 0.7)]), pipe(0.09, C.metal, [-2.95, 2.5, -1.1], [-2.6, 2.9, -1.3], [-1.6, 2.9, -1.5], [-0.6, top + 0.8, -1.4]));
  if (level > 2) p.push(
    // A sorter across both bins, and white armour around the tower.
    housing(3.4, 0.8, 1, 0.08, C.hull, 0, top + 1.25, y.z + 0.25), box(3.42, 0.1, 1.02, C.band, 0, top + 1.02, y.z + 0.25), lit(box(2.6, 0.09, 0.03, C.airGlow, 0, top + 1.36, y.z - 0.26), 2), ...[-1, 1].flatMap(s => [strut([s * 1.5, top, y.z + 0.6], [s * 1.5, top + 0.9, y.z + 0.5], 0.08, C.metal, 5), strut([s * 1.5, top, y.z - 0.7], [s * 1.5, top + 0.9, y.z - 0.1], 0.08, C.metal, 5)]),
    ...around(4, (a, x, z) => [housing(1.15, 1, 0.12, 0.04, C.hull, x * 1.42, 1.65, z * 1.42, 0, a), lit(box(0.7, 0.07, 0.02, accent, x * 1.49, 1.9, z * 1.49, 0, a), 1.6)], 0));
  return { parts: p, decals: [decal('@HELIX', 1.5, 0.42, [-SIDE, 0.5 + y.high * 0.5, y.z - y.deep / 2 - 0.15], 0, PI, C.dark)] };
}

/* ---------- Moving parts ---------- */
/** What turns on the ring: a cab, the mast, and the weight that balances the boom. Around the middle of the tower. */
export const houseParts = (accent: string): Part[] => { const { mast, pin } = QUARRY, top: Spot = [0, mast.y, mast.z]; return [
  turned([[0, 2.64], [1.32, 2.64], [1.34, 2.72], [1.34, 2.86], [1.24, 2.92], [0, 2.92]], 28, C.band, 0, 0, 0), ...[-1, 1].flatMap(s => [housing(0.16, 1.1, 1.5, 0.04, C.hull, s * 0.62, 3.3, 0.25), tube(0.16, 0.16, 0.1, 14, C.metal, s * 0.74, pin.y, pin.z, 0, 0, PI / 2),
    strut([s * 0.6, 2.9, 0.75], [s * 0.12, mast.y, mast.z], 0.085, C.hull, 6), strut([s * 0.75, 2.9, -0.9], [s * 0.12, mast.y, mast.z], 0.085, C.hull, 6), strut([s * 0.5, 4.5, -0.8 + 0.02], [s * 0.42, 4.5, 0.2], 0.045, C.metal, 4), strut([s * 0.62, 3.5, -2.9], [s * 0.1, mast.y, mast.z], 0.03, C.metal, 4),
    box(0.16, 0.3, 2.9, C.hull, s * 0.55, 3.35, -1.8)]),
  ...[4.5, 5.9].map((y, i) => strut([-0.5 + i * 0.22, y, -0.8 + i * 0.05], [0.5 - i * 0.22, y, -0.8 + i * 0.05], 0.045, C.metal, 4)), tube(0.2, 0.2, 0.34, 16, C.band, ...top, 0, 0, PI / 2), lit(box(0.13, 0.16, 0.13, C.signal, 0, mast.y + 0.3, mast.z), 6),
  // The weight, in slabs.
  ...[0, 1, 2].map(i => housing(1.9, 0.92, 0.34, 0.05, i === 1 ? C.band : C.hull, 0, 3.72, -2.62 - i * 0.37)), box(1.92, 0.08, 0.36, accent, 0, 3.9, -3.36),
  // The cab on its side.
  housing(1, 1.35, 1.35, 0.09, C.hull, 1.35, 3.62, 0.35), as([0.9, 0.08, 0, 0], housing(0.82, 0.72, 0.05, 0.03, C.solarCell, 1.35, 3.82, 1.03)), as([0.9, 0.08, 0, 0], housing(0.05, 0.72, 1.05, 0.03, C.solarCell, 1.86, 3.82, 0.38)), box(1.02, 0.1, 1.37, C.band, 1.35, 3.18, 0.35), box(1.03, 0.05, 1.38, accent, 1.35, 3.3, 0.35), lit(box(0.7, 0.07, 0.03, C.lamp, 1.35, 4.33, 1.03), 5),
]; };
/** A lattice beam along z, square, with a belt lying in it. */
function lattice(long: number, half: number, colour: string, bays: number): Part[] {
  const p: Part[] = [], at = (i: number) => i / bays * long;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) p.push(strut([sx * half, sy * half * 0.8, 0], [sx * half, sy * half * 0.8, long], 0.055, colour, 5));
  for (let i = 0; i < bays; i++) for (const sx of [-1, 1]) p.push(strut([sx * half, (i % 2 ? 1 : -1) * half * 0.8, at(i)], [sx * half, (i % 2 ? -1 : 1) * half * 0.8, at(i + 1)], 0.032, C.metal, 4), strut([sx * half, -half * 0.8, at(i)], [sx * half, half * 0.8, at(i)], 0.03, C.metal, 4));
  for (let i = 0; i <= bays; i++) p.push(strut([-half, -half * 0.8, at(i)], [half, -half * 0.8, at(i)], 0.035, C.metal, 4));
  p.push(box(half * 1.5, 0.04, long, C.tyre, 0, half * 0.1, long / 2));
  return p;
}
/** The half of the boom that hangs in the tower, from its pin on. */
export const outerParts = (accent: string): Part[] => [...lattice(QUARRY.outer, 0.46, C.hull, 6), tube(0.13, 0.13, 1.3, 12, C.metal, 0, 0, 0, 0, 0, PI / 2), ...[-1, 1].flatMap(s => [housing(0.07, 0.5, 1.5, 0.02, C.hull, s * 0.53, 0, 1.6), box(0.02, 0.07, 1.3, accent, s * 0.575, 0.1, 1.6), housing(0.12, 0.34, 0.5, 0.03, C.band, s * 0.5, 0.42, QUARRY.eye)]), housing(0.8, 0.34, 0.6, 0.05, C.band, 0, -0.55, QUARRY.outer - 0.5)];
/** The half that slides out of it, with the fork the wheel turns in. */
export const innerParts = (accent: string): Part[] => { const L = QUARRY.inner; return [...lattice(L - 0.9, 0.36, C.frame, 7), ...[-1, 1].flatMap(s => [strut([s * 0.36, 0.2, L - 1], [s * 0.62, 0, L], 0.1, C.hull, 6), strut([s * 0.36, -0.25, L - 1.3], [s * 0.62, 0, L], 0.07, C.hull, 6), tube(0.2, 0.2, 0.16, 14, C.band, s * 0.64, 0, L, 0, 0, PI / 2)]),
  housing(0.42, 0.5, 0.7, 0.05, C.hull, 0.98, 0, L), box(0.43, 0.08, 0.72, accent, 0.98, 0.12, L), housing(0.9, 0.5, 0.5, 0.05, C.band, 0, 0.42, L - 1.55, 0.4), ...[-1, 1].map(s => lit(box(0.2, 0.1, 0.05, C.lamp, s * 0.4, 0.42, L - 1.25), 5))]; };
/** The wheel, around its own axle, which lies along x: two rims, spokes, and ten buckets with teeth. */
export const wheelParts = (accent: string): Part[] => { const R = QUARRY.wheel; return [
  ...[-0.3, 0.3].flatMap(x => [hoop(R * 0.8, 0.07, C.hull, x, 0, 0, 0, PI / 2), hoop(R * 0.42, 0.045, C.metal, x, 0, 0, 0, PI / 2)]), tube(0.24, 0.24, 0.8, 16, C.band, 0, 0, 0, 0, 0, PI / 2), tube(0.12, 0.12, 1.24, 12, C.metal, 0, 0, 0, 0, 0, PI / 2),
  ...Array.from({ length: 5 }, (_, i) => { const a = i / 5 * 2 * PI; return [-0.3, 0.3].map(x => strut([x, 0, 0], [x, sin(a) * R * 0.8, cos(a) * R * 0.8], 0.06, C.hull, 5)); }).flat(),
  ...Array.from({ length: 10 }, (_, i) => { const a = i / 10 * 2 * PI, at = (r: number, x: number, o = 0): Spot => [x, sin(a + o) * r, cos(a + o) * r]; return [
    housing(0.74, 0.3, 0.36, 0.04, i % 5 ? C.band : accent, ...at(R * 0.92, 0), -a, 0, 0), box(0.78, 0.09, 0.05, C.metal, ...at(R * 1.05, 0, 0.13), -a, 0, 0), ...[-0.28, 0, 0.28].map(x => box(0.09, 0.07, 0.2, C.drill, ...at(R * 1.12, x, 0.14), -a, 0, 0))]; }).flat()]; };
/** A cable one metre long, along z. */
export const cableParts = (): Part[] => [strut([0, 0, 0], [0, 0, 1], 0.028, C.metal, 4)];
/** Where the two heaps lie, by level. */
export const heapsOf = (level: 1 | 2 | 3) => { const y = QUARRY.yard[level - 1]; return [{ x: -SIDE, ...y }, { x: SIDE, ...y }]; };
