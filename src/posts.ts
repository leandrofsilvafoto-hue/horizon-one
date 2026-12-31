// The shapes of the things that guard the base: turrets, searchlights and base lights. What stands still, and the parts that guard.ts moves.
import { GUN } from './defenses.ts';
import { LOOK } from './look.ts';
import { around, as, box, housing, lit, pipe, tube, turned, type Part, type Spot } from './models.ts';
import { strut } from './structures.ts';

const { PI } = Math, C = LOOK.model;
type Level = 1 | 2 | 3;
/** Where the barrels sit in the gun, across and up, at each level. */
export const BARRELS: [number, number][][] = [[[0, 0]], [[-0.27, 0], [0.27, 0]], [[-0.3, 0.17], [0.3, 0.17], [-0.3, -0.17], [0.3, -0.17]]];
export const MUZZLE = 2.75; // metres from the pivot to the end of a barrel
/** How high the ring of a base light floats, and how high the lens of a searchlight sits before its pivot. */
export const HALO = 3.92;

export function turretParts(accent: string, level: Level): Part[] {
  const p: Part[] = [
    turned([[0, 0], [1.55, 0], [1.6, 0.1], [1.5, 0.28], [0, 0.3]], 8, C.dark, 0, 0, 0, 0, PI / 8), turned([[1.05, 0.3], [0.95, 0.75], [0.62, 1.15], [0.5, 2.7], [0.72, 3.25], [0.78, 3.45], [0, 3.45]], 8, C.hull, 0, 0, 0, 0, PI / 8),
    ...around(4, (a, x, z) => [strut([x * 1.36, 0.3, z * 1.36], [x * 0.52, 2.35, z * 0.52], 0.075, C.band, 6), housing(0.42, 0.14, 0.42, 0.03, C.frame, x * 1.32, 0.32, z * 1.32, 0, a), box(0.05, 0.05, 0.05, C.metal, x * 1.45, 0.41, z * 1.45, 0, a)], PI / 4),
    turned([[0.56, 2.42], [0.57, 2.42], [0.61, 2.56], [0.6, 2.56]], 8, accent, 0, 0, 0, 0, PI / 8), turned([[0, 3.45], [0.82, 3.45], [0.86, 3.5], [0.86, 3.6], [0.7, 3.64], [0, 3.64]], 24, C.metal),
    // Where the power goes in: a box at the foot, a ladder and a cable up the side.
    housing(0.55, 0.75, 0.34, 0.04, C.frame, 0, 0.68, -1.12), lit(box(0.24, 0.1, 0.02, C.statusOk, 0, 0.86, -1.3), 2), pipe(0.045, C.dark, [0.2, 1, -1.05], [0.2, 1.5, -0.72], [0.2, 2.6, -0.56], [0.2, 3.4, -0.66]),
    ...[-0.14, 0.14].map(x => strut([x + 0.72, 0.3, 0.72], [x + 0.42, 3.3, 0.6], 0.02, C.metal, 4)), ...Array.from({ length: 8 }, (_, i) => box(0.3, 0.025, 0.025, C.metal, 0.7 - i * 0.034, 0.65 + i * 0.34, 0.71 - i * 0.013)),
  ];
  // More power needs more coils around the column.
  if (level > 1) p.push(...around(4, (_, x, z) => [tube(0.15, 0.15, 1, 12, C.band, x * 0.72, 1.65, z * 0.72), tube(0.16, 0.16, 0.1, 12, C.metal, x * 0.72, 2.18, z * 0.72), lit(box(0.05, 0.5, 0.05, C.airGlow, x * 0.87, 1.65, z * 0.87, 0, PI / 4), 1.6)], 0.4));
  if (level > 2) p.push(...around(4, (a, x, z) => [housing(1.15, 0.85, 0.1, 0.03, C.hull, x * 1.18, 0.78, z * 1.18, -0.28, a), box(0.8, 0.06, 0.03, accent, x * 1.17, 1.05, z * 1.17, -0.28, a)], 0));
  return p;
}
/** Turns from side to side: the fork that carries the gun, and its eye. */
export const yokeParts = (accent: string, level: Level): Part[] => { const wide = level === 1 ? 0.46 : 0.66, y = GUN.up; return [
  turned([[0, 3.64], [0.7, 3.64], [0.74, 3.7], [0.72, 3.84], [0, 3.88]], 20, C.band), ...[-1, 1].flatMap(s => [housing(0.16, 0.95, 0.85, 0.04, C.hull, s * wide, y - 0.12, -0.05), tube(0.2, 0.2, 0.1, 14, C.metal, s * (wide + 0.1), y, 0, 0, 0, PI / 2), box(0.17, 0.07, 0.6, accent, s * wide, y - 0.42, -0.05)]),
  // A round eye on the right side, a short aerial on the left.
  housing(0.3, 0.34, 0.46, 0.04, C.band, wide + 0.28, y + 0.42, 0.05), lit(tube(0.095, 0.095, 0.03, 14, C.signal, wide + 0.28, y + 0.45, 0.29, PI / 2), 4), box(0.06, 0.5, 0.06, C.frame, wide + 0.14, y + 0.3, 0), strut([-wide, y + 0.3, -0.3], [-wide, y + 1.05, -0.36], 0.018, C.metal, 4), lit(box(0.05, 0.05, 0.05, C.signal, -wide, y + 1.07, -0.36), 4),
]; };
/** Tilts up and down. Around the pivot, looking along z. */
export const breechParts = (accent: string, level: Level): Part[] => { const wide = level === 1 ? 0.62 : 1.02, high = level === 3 ? 0.78 : 0.56; return [
  housing(wide, high, 1.35, 0.07, C.hull, 0, 0, 0), housing(wide * 0.82, high * 0.8, 0.5, 0.05, C.band, 0, 0, -0.85), ...[0, 1, 2].map(i => box(wide * 0.84, 0.05, 0.05, C.metal, 0, high * 0.42, -0.72 - i * 0.14)), box(wide + 0.02, 0.07, 0.5, accent, 0, high * 0.28, 0.25),
  housing(wide * 0.92, high * 0.9, 0.2, 0.04, C.dark, 0, 0, 0.76), ...[-1, 1].map(s => lit(box(0.02, 0.06, 0.7, C.airGlow, s * (wide / 2 + 0.008), -high * 0.18, 0), 1.6)),
]; };
/** One barrel. It slides back when it fires. */
export const barrelParts = (): Part[] => [tube(0.075, 0.1, 1.9, 12, C.metal, 0, 0, 1.7, PI / 2), tube(0.135, 0.135, 0.42, 12, C.band, 0, 0, 1.15, PI / 2), ...[-1, 1].map(s => box(0.035, 0.16, 1, C.dark, s * 0.105, 0, 1.7)), tube(0.125, 0.115, 0.3, 12, C.dark, 0, 0, 2.6, PI / 2), as([0, 1, 0, 0], tube(0.07, 0.07, 0.02, 12, '#000', 0, 0, 2.75, PI / 2))];

export function searchlightParts(accent: string): Part[] {
  const foot = (x: number, z: number): Spot => [x * 1.05, 0.2, z * 1.05], at = (x: number, z: number, y: number): Spot => { const k = 1.05 - (y - 0.2) / 5.7 * 0.62; return [x * k, y, z * k]; }, corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  return [
    ...corners.flatMap(([x, z], i) => { const [u, v] = corners[(i + 1) % 4]; return [strut(foot(x, z), at(x, z, 5.9), 0.065, C.hull, 6), housing(0.46, 0.2, 0.46, 0.04, C.dark, x * 1.05, 0.1, z * 1.05), ...[0.6, 2.1, 3.6].flatMap((y, k) => [strut(at(x, z, y), at(u, v, y + 1.5), 0.028, C.metal, 4), strut(at(x, z, y + 1.5), at(u, v, y + 1.5), 0.034, k === 1 ? accent : C.band, 4)])]; }),
    // The platform with its railing, and the box that feeds it.
    housing(1.5, 0.14, 1.5, 0.03, C.band, 0, 5.92, 0), ...corners.flatMap(([x, z], i) => { const [u, v] = corners[(i + 1) % 4]; return [strut([x * 0.7, 5.98, z * 0.7], [x * 0.7, 6.5, z * 0.7], 0.022, C.metal, 4), strut([x * 0.7, 6.5, z * 0.7], [u * 0.7, 6.5, v * 0.7], 0.022, C.metal, 4)]; }),
    housing(0.6, 0.8, 0.4, 0.04, C.frame, 0, 0.62, -0.95), lit(box(0.24, 0.1, 0.02, C.statusOk, 0, 0.8, -1.16), 2), pipe(0.04, C.dark, [0.1, 1, -0.9], [0.1, 3, -0.6], [0.1, 5.85, -0.35]), tube(0.32, 0.36, 0.3, 16, C.dark, 0, 6.12, 0),
    ...[-0.13, 0.13].map(x => strut([x, 0.2, 1.05], [x, 5.9, 0.47], 0.02, C.metal, 4)), ...Array.from({ length: 13 }, (_, i) => box(0.28, 0.025, 0.025, C.metal, 0, 0.6 + i * 0.4, 1.01 - i * 0.0405)),
  ];
}
export const forkParts = (accent: string): Part[] => [tube(0.34, 0.34, 0.12, 16, C.band, 0, 6.33, 0), box(1.35, 0.1, 0.3, C.hull, 0, 6.4, 0), ...[-1, 1].flatMap(s => [housing(0.1, 0.68, 0.32, 0.03, C.hull, s * 0.66, 6.7, 0), tube(0.11, 0.11, 0.08, 12, accent, s * 0.74, GUN.light, 0, 0, 0, PI / 2)])];
/** The drum of a searchlight, around its pivot, looking along z. on: the lens shines. */
export const drumParts = (on: boolean): Part[] => { const lens = turned([[0, 0], [0.44, 0], [0.4, 0.05], [0, 0.09]], 24, on ? C.lamp : C.solarCell, 0, 0, 0.4, PI / 2); return [
  turned([[0, -0.52], [0.2, -0.5], [0.4, -0.34], [0.5, -0.1], [0.52, 0.42], [0.55, 0.46], [0.55, 0.52], [0.47, 0.52], [0.46, 0.38], [0, 0.38]], 24, C.hull, 0, 0, 0, PI / 2), ...[-0.3, -0.15, 0].map(z => turned([[0.5, z], [0.57, z], [0.57, z + 0.05], [0.5, z + 0.05]], 24, C.band, 0, 0, 0, PI / 2)), on ? lit(lens, 9) : as([0.7, 0.12, 0, 0], lens), box(0.96, 0.03, 0.03, C.dark, 0, 0, 0.51), box(0.03, 0.96, 0.03, C.dark, 0, 0, 0.51),
]; };

/** A slim mast with a coil at its tip. The ring above it touches nothing: it hangs in the field that feeds it. */
export const lampParts = (accent: string): Part[] => [
  turned([[0, 0], [0.34, 0], [0.35, 0.06], [0.2, 0.14], [0.1, 0.42], [0, 0.42]], 16, C.dark), tube(0.045, 0.075, 3, 10, C.hull, 0, 1.75, 0), ...[1.05, 1.13].map(y => tube(0.085, 0.085, 0.03, 10, accent, 0, y, 0)),
  tube(0.11, 0.07, 0.16, 12, C.band, 0, 3.3, 0), ...[0, 1, 2, 3].map(i => tube(0.12 - i * 0.014, 0.12 - i * 0.014, 0.045, 12, i % 2 ? C.band : '#8a5a34', 0, 3.42 + i * 0.06, 0)), tube(0.02, 0.05, 0.14, 8, C.metal, 0, 3.72, 0),
];
/** The ring, around its own middle. on: it shines on its underside and inside. */
export const haloParts = (on: boolean): Part[] => { const glow = turned([[0.33, -0.05], [0.47, -0.05], [0.47, -0.035], [0.31, -0.01], [0.31, 0.05], [0.325, 0.05]].reverse() as [number, number][], 24, on ? C.lamp : C.solarCell); return [
  turned([[0.32, 0.05], [0.33, -0.03], [0.47, -0.045], [0.52, 0], [0.49, 0.06], [0.4, 0.085], [0.32, 0.05]], 24, C.hull), on ? lit(glow, 7) : glow, ...around(3, (a, x, z) => [box(0.09, 0.03, 0.05, C.band, x * 0.42, 0.09, z * 0.42, 0, a)])]; };
