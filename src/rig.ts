// The mining rig: a drill mast over an underground deposit. The shape that stands still, and the parts that move.
import { LOOK } from './look.ts';
import { around, as, box, decal, hoop, housing, lit, pipe, tube, turned, type Decal, type Part, type Spot } from './models.ts';
import { strut } from './structures.ts';

const { PI } = Math, C = LOOK.model;
/** Where things are, for whoever moves them. hole: where the drill goes down. bin: the inside of the ore bin at each level. pumps: the wheels that turn. */
export const RIG = {
  hole: { x: 0, z: -0.9 }, low: 2.7, high: 8.4,
  bin: [{ x: 0, z: 3.1, wide: 2.3, deep: 1.5, high: 1.35 }, { x: 0, z: 3.05, wide: 3.7, deep: 1.7, high: 1.6 }, { x: 0, z: 3.05, wide: 3.7, deep: 1.7, high: 1.9 }],
  pumps: [[[-3, 1.25, -0.2]], [[-3, 1.25, -0.2], [3, 1.25, -0.2]], [[-3, 1.25, -0.2], [3, 1.25, -0.2]]] as Spot[][],
};
/** The way the ore goes: out of the hole, up the lift, down along the belt, and over its end into the bin. */
export const beltOf = (level: 1 | 2 | 3): Spot[] => { const { high, z } = RIG.bin[level - 1], y = high + 1.03; return [[0, 0.62, -0.42], [0, y + 0.42, 0.16], [0, y - 0.3, 2.28], [0, 0.5 + high * 0.6, z + 0.05]]; };
const HX = RIG.hole.x, HZ = RIG.hole.z;

/** Four legs that lean together, tied by crossed braces. */
function mast(top: number): Part[] {
  const at = (y: number) => 1.45 - (y - 0.4) / (top - 0.4) * 0.9, levels = [0.4, 2.7, 4.8, 6.7, 8.4, top], corner = (y: number, a: number, b: number): Spot => [HX + a * at(y), y, HZ + b * at(y)], p: Part[] = [];
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.push(strut(corner(0.4, a, b), corner(top, a, b), 0.095, C.hull, 6));
  for (let i = 1; i < levels.length; i++) for (const [a, b, c, d] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
    p.push(strut(corner(levels[i], a, b), corner(levels[i], c, d), 0.05, C.metal, 4));
    // The front stays open at the bottom, so you can see the drill at work.
    if (i > 1 || d !== 1 || b !== 1) p.push(strut(corner(levels[i - 1], a, b), corner(levels[i], c, d), 0.035, C.metal, 4), strut(corner(levels[i - 1], c, d), corner(levels[i], a, b), 0.035, C.metal, 4));
  }
  return p;
}
/** A pump: a finned block with a housing for its wheel. s: which side it stands on. */
const pump = (s: number, accent: string): Part[] => [
  housing(1.5, 0.3, 2.6, 0.05, C.dark, s * 3, 0.45, -0.7), housing(0.95, 0.95, 1.25, 0.1, C.hull, s * 3, 1.05, -1.25), box(0.97, 0.09, 1.27, accent, s * 3, 1.35, -1.25), ...[0, 1, 2, 3].map(i => box(1.05, 0.05, 1.1, C.metal, s * 3, 0.75 + i * 0.13, -1.25)),
  tube(0.16, 0.16, 0.6, 10, C.metal, s * 3, 1.25, -0.5, PI / 2), pipe(0.09, C.metal, [s * 3, 1.5, -1.6], [s * 2.9, 2.1, -1.9], [s * 1.9, 1.9, -1.9], [s * 0.9, 0.7, -1.5]), lit(box(0.3, 0.06, 0.04, C.statusOk, s * 3, 1.42, -0.6), 3)];

export function rigParts(accent: string, level: 1 | 2 | 3): { parts: Part[]; decals: Decal[] } {
  const top = 10.6, bin = RIG.bin[level - 1], p: Part[] = [
    // A deck on eight feet, with a round opening for the drill.
    turned([[0.7, 0.2], [4.35, 0.2], [4.5, 0.28], [4.4, 0.4], [0.7, 0.4]], 8, C.dark, 0, 0, 0, 0, PI / 8, 0), turned([[0.62, 0], [0.95, 0], [0.95, 0.52], [0.8, 0.6], [0.62, 0.6]], 24, C.hull, HX, 0, HZ), turned([[0.94, 0.42], [1.1, 0.42], [1.1, 0.46], [0.94, 0.46]], 24, accent, HX, 0, HZ),
    ...around(8, (_, x, z) => [tube(0.16, 0.3, 0.45, 8, C.band, x * 4.05, 0.05, z * 4.05), housing(0.7, 0.12, 0.7, 0.03, C.frame, x * 4.2, 0.02, z * 4.2)], PI / 8),
    ...mast(top),
    housing(1.7, 0.3, 1.7, 0.05, C.hull, HX, top, HZ), housing(0.75, 0.42, 1.15, 0.05, C.band, HX, top + 0.3, HZ), tube(0.3, 0.3, 0.16, 16, C.metal, HX, top - 0.22, HZ, 0, 0, PI / 2), lit(box(1.72, 0.06, 1.72, accent, HX, top - 0.12, HZ), 1.6), lit(box(0.14, 0.14, 0.14, C.signal, HX + 0.6, top + 0.24, HZ + 0.6), 6),
    // Rails the drill head rides on.
    ...[-0.38, 0.38].map(x => box(0.07, 9.6, 0.07, C.metal, HX + x, 5.4, HZ - 0.45)),
    ...pump(-1, accent),
    // The bin the ore falls into, and the chute that fills it.
    housing(bin.wide + 0.24, 0.2, bin.deep + 0.24, 0.04, C.band, bin.x, 0.5, bin.z),
    ...[-1, 1].flatMap(s => [housing(0.12, bin.high, bin.deep + 0.24, 0.03, C.hull, bin.x + s * (bin.wide / 2 + 0.06), 0.5 + bin.high / 2, bin.z), housing(bin.wide + 0.24, bin.high, 0.12, 0.03, C.hull, bin.x, 0.5 + bin.high / 2, bin.z + s * (bin.deep / 2 + 0.06)), box(0.16, bin.high + 0.06, 0.16, C.band, bin.x + s * (bin.wide / 2 + 0.06), 0.5 + bin.high / 2, bin.z + bin.deep / 2 + 0.06)]),
    box(bin.wide + 0.28, 0.1, 0.05, accent, bin.x, bin.high + 0.28, bin.z + bin.deep / 2 + 0.13), housing(0.8, 0.09, 2.2, 0.03, C.frame, 0, bin.high + 0.98, 1.25, 0.32), ...[-0.42, 0.42].map(x => box(0.06, 0.28, 2.2, C.band, x, bin.high + 1.1, 1.25, 0.32)),
    // The lift from the hole up to the belt, with a roller at each turn.
    ...[-0.4, 0.4].map(x => strut([x, 0.5, -0.5], [x, bin.high + 1.42, 0.14], 0.06, C.hull, 5)), strut([0, 0.42, -0.4], [0, bin.high + 1.3, 0.18], 0.16, C.dark, 4),
    ...([[bin.high + 1.36, 0.2], [bin.high + 0.63, 2.28]] as const).map(([y, z]) => tube(0.13, 0.13, 0.92, 12, C.metal, 0, y, z, 0, 0, PI / 2)),
    ...[-1, 1].map(s => strut([s * 0.4, 0.4, 0.75], [s * 0.4, bin.high + 1, 0.95], 0.06, C.metal, 5)),
    // A lamp on each front leg, and a ladder up the back.
    ...[-1, 1].flatMap(s => [housing(0.42, 0.26, 0.2, 0.03, C.band, HX + s * 1.2, 4.3, HZ + 1.1, 0.5), lit(box(0.34, 0.18, 0.02, C.lamp, HX + s * 1.2, 4.27, HZ + 1.21, 0.5), 6)]),
    ...[-0.2, 0.2].map(x => strut([x, 0.4, HZ - 1.62], [x, 8.3, HZ - 0.86], 0.03, C.metal, 4)), ...Array.from({ length: 16 }, (_, i) => box(0.4, 0.035, 0.035, C.metal, 0, 0.8 + i * 0.47, HZ - 1.58 + i * 0.0452)),
    // Where the power comes in.
    housing(0.7, 1.3, 0.45, 0.05, C.frame, -1.9, 1.05, 2.6, 0, 0.5), lit(box(0.4, 0.22, 0.02, C.airGlow, -1.78, 1.35, 2.82, 0, 0.5), 1.4),
  ];
  if (level > 1) p.push(...pump(1, accent), housing(2.3, 0.12, 2.3, 0.03, C.band, HX, 6.7, HZ - 0.02), ...[-1, 1].flatMap(s => [box(0.05, 0.05, 2.3, C.hull, HX + s * 1.13, 7.35, HZ), box(2.3, 0.05, 0.05, C.hull, HX, 7.35, HZ + s * 1.13), ...[-1, 1].map(k => box(0.05, 0.7, 0.05, C.hull, HX + s * 1.13, 7.05, HZ + k * 1.13))]),
    tube(0.34, 0.34, 2.6, 16, C.hull, 2.6, 1.7, -2.6), ...[0.9, 2.5].map(y => hoop(0.35, 0.04, C.band, 2.6, y, -2.6)), pipe(0.07, C.metal, [2.6, 3, -2.6], [2, 3.5, -2.4], [1, 3, -1.9], [0.5, 1.2, -1.4]));
  if (level > 2) p.push(
    // White plates up the mast, side supports, and a sorter over the bin.
    ...[-1, 1].flatMap(s => [housing(0.09, 2.9, 1.15, 0.03, C.hull, HX + s * 0.98, 5.5, HZ, 0, 0, s * 0.088), box(0.1, 0.14, 1.17, accent, HX + s * 0.87, 6.75, HZ, 0, 0, s * 0.088), strut([s * 3.9, 0.35, -2.4], [HX + s * 0.75, 7.6, HZ - 0.5], 0.1, C.hull, 6), housing(0.7, 0.3, 0.7, 0.05, C.band, s * 3.9, 0.45, -2.4)]),
    housing(1.9, 0.9, 1.1, 0.09, C.hull, 0, bin.high + 1.55, 2.55), box(1.92, 0.1, 1.12, C.band, 0, bin.high + 1.3, 2.55), lit(box(1.3, 0.1, 0.03, C.airGlow, 0, bin.high + 1.65, 3.11), 2), ...[-1, 1].map(s => strut([s * 0.85, bin.high + 0.5, 2.3], [s * 0.85, bin.high + 1.2, 2.3], 0.07, C.metal, 5)),
    turned([[0.55, 0.4], [0.75, 0.5], [0.75, 2.7], [0.5, 3.1], [0, 3.15]], 20, C.hull, -2.7, 0, -2.75), hoop(0.76, 0.05, accent, -2.7, 2.2, -2.75), lit(tube(0.755, 0.755, 0.09, 20, C.airGlow, -2.7, 1.5, -2.75), 1.8));
  return { parts: p, decals: [decal('@HELIX', 1.5, 0.42, [bin.x, 0.55 + bin.high * 0.42, bin.z + bin.deep / 2 + 0.125], 0, 0, C.dark)] };
}

/** The drill head and the string under it, hanging from its own middle. */
export const drillParts = (accent: string): { head: Part[]; string: Part[] } => ({
  head: [housing(0.95, 0.75, 0.7, 0.07, C.hull, 0, 0.35, 0), box(0.97, 0.1, 0.72, accent, 0, 0.55, 0), housing(1.05, 0.22, 0.3, 0.04, C.band, 0, 0.1, -0.35), ...[-0.62, 0.62].map(x => tube(0.13, 0.13, 0.7, 10, C.metal, x, 0.35, 0))],
  string: [as([0.95, 0.28, 0, 0], tube(0.13, 0.13, 8.6, 8, C.metal, 0, -4.3, 0)), tube(0.24, 0.24, 0.35, 12, C.band, 0, -0.1, 0), ...Array.from({ length: 13 }, (_, i) => housing(0.46, 0.09, 0.16, 0.02, C.drill, 0, -0.9 - i * 0.55, 0, 0.35, i * 1.1, 0))],
});
/** A pump's wheel, turning about z. */
export const wheelParts = (accent: string): Part[] => [hoop(0.52, 0.09, C.hull, 0, 0, 0, 0), tube(0.13, 0.13, 0.24, 10, C.dark, 0, 0, 0, PI / 2), ...[0, 1, 2].map(i => box(0.98, 0.09, 0.07, i ? C.metal : accent, 0, 0, 0, 0, 0, i * PI / 3))];
/** A cleat across the belt, and a lump of ore riding on it. */
export const cleatParts = (): Part[] => [box(0.72, 0.07, 0.05, C.drill, 0, 0, 0)];
export const lumpParts = (): Part[] => [housing(0.26, 0.21, 0.24, 0.06, '#ffffff', 0, 0, 0, 0.3, 0.4, 0.2)];
/** Broken ore as it lies in the bin, one metre wide and deep. */
export const pileParts = (): Part[] => Array.from({ length: 26 }, (_, i) => { const x = ((i * 0.618) % 1 - 0.5) * 0.86, z = ((i * 0.382 + 0.1) % 1 - 0.5) * 0.8, y = 0.12 - (x * x + z * z) * 0.5; return housing(0.24, 0.2, 0.24, 0.06, '#ffffff', x, y, z, i, i * 2.1, i * 0.7); });
