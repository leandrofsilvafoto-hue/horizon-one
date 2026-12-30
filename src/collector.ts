// The organic collector: a hood over a warm vent, arms that sweep the living mats around it, and glass columns the harvest rises through.
import { LOOK } from './look.ts';
import { around, as, box, decal, hoop, housing, lit, pipe, tube, turned, type Decal, type Part, type Spot } from './models.ts';
import { strut } from './structures.ts';

const { PI, sin, cos } = Math, C = LOOK.model;
/** Where things are, for whoever moves them. The vent is in the middle. columns: feet of the glass columns. bin: the inside of the bin. */
export const COLLECT = {
  arms: [2, 3, 4], armAt: 0.62, glass: { from: 0.95, to: 3.35, wide: 0.42 },
  columns: [[[-2.75, 0, 1.15]], [[-2.75, 0, 1.15], [2.75, 0, 1.15]], [[-2.75, 0, 1.15], [2.75, 0, 1.15], [0, 0, -3]]] as Spot[][],
  bin: [{ x: 0, z: 3.1, wide: 1.6, deep: 1, high: 0.8 }, { x: 0, z: 3.1, wide: 2.3, deep: 1, high: 1 }, { x: 0, z: 3.1, wide: 2.7, deep: 1.1, high: 1.2 }],
};
const legs = (level: number): number => level > 2 ? 6 : level > 1 ? 5 : 4;

export function collectorParts(accent: string, level: 1 | 2 | 3): { parts: Part[]; decals: Decal[]; glass: Part[] } {
  const bin = COLLECT.bin[level - 1], up = [0, 0.35, 0.8][level - 1], n = legs(level), g = COLLECT.glass, p: Part[] = [
    // A ring on the ground, open in the middle where the vent breathes.
    turned([[1.75, 0.02], [3.9, 0.02], [3.95, 0.12], [3.8, 0.26], [1.9, 0.26], [1.75, 0.16]], 40, C.dark), turned([[1.9, 0.26], [2.06, 0.26], [2.06, 0.31], [1.9, 0.31]], 40, accent), turned([[3.45, 0.26], [3.55, 0.26], [3.55, 0.33], [3.45, 0.33]], 40, C.metal),
    // The hood: a white bell with a dark throat, on bent legs.
    turned([[0.42, 5.05 + up], [0.62, 4.9 + up], [0.8, 4.45 + up], [1.25, 3.85 + up], [1.95, 3.5 + up], [2.05, 3.38 + up], [1.98, 3.3 + up], [1.85, 3.34 + up], [1.15, 3.68 + up], [0.62, 4.3 + up], [0.4, 4.8 + up]], 36, C.hull),
    turned([[1.99, 3.44 + up], [2.08, 3.4 + up], [2.08, 3.34 + up], [2.0, 3.31 + up]], 36, accent), lit(hoop(1.72, 0.035, C.grow, 0, 3.4 + up, 0), 2.6), turned([[0, 5.0 + up], [0.5, 5.0 + up], [0.52, 5.35 + up], [0.4, 5.5 + up], [0, 5.52 + up]], 24, C.band), lit(tube(0.525, 0.525, 0.06, 24, C.statusOk, 0, 5.2 + up, 0), 2.2),
    ...around(n, (a, x, z) => [strut([x * 2.95, 0.2, z * 2.95], [x * 2.6, 2.3, z * 2.6], 0.1, C.hull, 8), strut([x * 2.6, 2.3, z * 2.6], [x * 1.75, 3.55 + up, z * 1.75], 0.1, C.hull, 8), housing(0.42, 0.24, 0.6, 0.05, C.band, x * 2.95, 0.34, z * 2.95, 0, a), hoop(0.13, 0.04, C.band, x * 2.6, 2.3, z * 2.6)], PI / n),
    // A hub under the hood that the arms hang from.
    tube(0.2, 0.2, 0.9, 14, C.metal, 0, 3.75 + up, 0),
    housing(bin.wide + 0.2, 0.16, bin.deep + 0.2, 0.03, C.band, bin.x, 0.36, bin.z),
    ...[-1, 1].flatMap(s => [housing(0.1, bin.high, bin.deep + 0.2, 0.025, C.hull, bin.x + s * (bin.wide / 2 + 0.05), 0.42 + bin.high / 2, bin.z), housing(bin.wide + 0.2, bin.high, 0.1, 0.025, C.hull, bin.x, 0.42 + bin.high / 2, bin.z + s * (bin.deep / 2 + 0.05))]), box(bin.wide + 0.23, 0.08, 0.04, accent, bin.x, bin.high + 0.24, bin.z + bin.deep / 2 + 0.11),
  ], glass: Part[] = [];
  for (const [x, , z] of COLLECT.columns[level - 1]) {
    const far = Math.hypot(x, z), ix = x / far, iz = z / far;
    p.push(turned([[0, 0.2], [0.62, 0.2], [0.62, 0.7], [0.5, 0.95], [0, 0.95]], 20, C.hull, x, 0, z), hoop(0.63, 0.035, accent, x, 0.62, z), turned([[0, 3.35], [0.5, 3.35], [0.55, 3.5], [0.42, 3.78], [0, 3.85]], 20, C.hull, x, 0, z), lit(hoop(0.5, 0.03, C.grow, x, 3.33, z), 3), ...[1.55, 2.75].map(y => hoop(0.45, 0.022, C.metal, x, y, z)),
      ...[0, 1, 2].map(i => strut([x + sin(i * 2.1 + 0.5) * 0.52, 0.9, z + cos(i * 2.1 + 0.5) * 0.52], [x + sin(i * 2.1 + 0.5) * 0.52, 3.4, z + cos(i * 2.1 + 0.5) * 0.52], 0.03, C.metal, 5)),
      // From the hood into the top of the column, and from its foot around to the bin.
      pipe(0.1, C.band, [ix * 0.7, 4.6 + up, iz * 0.7], [ix * 1.7, 4.75 + up * 0.8, iz * 1.7], [x, 4.4, z], [x, 3.75, z]));
    if (z > 0) p.push(pipe(0.11, C.metal, [x * 0.86, 0.6, z + 0.35], [x * 0.7, 1.0 + bin.high * 0.4, z + 1.3], [Math.sign(x) * bin.wide * 0.42, bin.high + 0.95, bin.z - 0.1], [Math.sign(x) * bin.wide * 0.26, bin.high + 0.42, bin.z]));
    glass.push(tube(g.wide, g.wide, g.to - g.from, 20, C.glass, x, (g.from + g.to) / 2, z));
  }
  if (level > 1) p.push(...around(n, (a, x, z) => [housing(0.75, 0.05, 0.5, 0.015, C.metal, x * 1.62, 4.02 + up, z * 1.62, 0.5, a), as([0.35, 0.34, 0, 0], box(0.66, 0.03, 0.42, C.solarCell, x * 1.64, 4.06 + up, z * 1.64, 0.5, a))]), housing(0.8, 1.2, 0.55, 0.06, C.frame, 2.6, 0.85, -1.5, 0, 2.1), lit(box(0.45, 0.3, 0.02, C.airGlow, 2.84, 1.1, -1.64, 0, 2.1), 1.3));
  if (level > 2) p.push(turned([[2.2, 3.3 + up], [2.3, 3.34 + up], [2.3, 3.46 + up], [2.2, 3.5 + up]], 40, C.hull), ...around(6, (_, x, z) => [strut([x * 2, 3.4 + up, z * 2], [x * 2.25, 3.4 + up, z * 2.25], 0.05, C.metal, 5), lit(box(0.16, 0.05, 0.16, C.grow, x * 2.25, 3.27 + up, z * 2.25), 4)]));
  else p.push(housing(0.6, 0.9, 0.4, 0.05, C.frame, 2.45, 0.7, -1.3, 0, 2.1), lit(box(0.32, 0.2, 0.02, C.airGlow, 2.62, 0.9, -1.4, 0, 2.1), 1.3));
  return { parts: p, glass, decals: [decal('@HELIX', Math.min(1.3, bin.wide * 0.6), 0.32, [bin.x, 0.42 + bin.high * 0.45, bin.z + bin.deep / 2 + 0.105], 0, 0, C.dark)] };
}

/** One arm, reaching along +z from the hub, with a brush that rolls over the ground. Turned about the vent. drop: how much further down it hangs under a taller hood. */
export const armParts = (accent: string): Part[] => [strut([0, 3.5, 0], [0, 2.5, 0.95], 0.07, C.hull, 7), strut([0, 2.5, 0.95], [0, 0.75, 1.3], 0.06, C.metal, 6), hoop(0.1, 0.035, accent, 0, 2.5, 0.95, 0, PI / 2), housing(0.3, 0.2, 1.5, 0.04, C.hull, 0, 0.72, 1.25), box(0.31, 0.05, 1.5, accent, 0, 0.8, 1.25), pipe(0.035, C.tyre, [0.09, 3.3, 0.15], [0.2, 2.6, 0.8], [0.12, 1.6, 1.25], [0.08, 0.8, 1.2])];
export const brushParts = (): Part[] => [tube(0.07, 0.07, 1.45, 8, C.dark, 0, 0, 0, PI / 2), ...Array.from({ length: 6 }, (_, i) => box(0.035, 0.36, 1.35, i % 2 ? C.drill : C.tyre, sin(i * PI / 3) * 0.1, cos(i * PI / 3) * 0.1, 0, 0, 0, -i * PI / 3))];
/** Something soft: what rises through the glass and lies in the bin. */
export const blobParts = (): Part[] => [as([0, 0.6, 0, 0.12], tube(0.05, 0.13, 0.16, 7, '#ffffff', 0, 0, 0, 0.3, 0, 0.4))];
