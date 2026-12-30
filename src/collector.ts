// The organic collector: a hood over a warm vent, arms that sweep the living mats around it, and glass columns the harvest rises through.
import * as T from 'three';
import { LOOK } from './look.ts';
import { around, as, box, decal, housing, lit, pipe, tube, turned, type Decal, type Part, type Spot } from './models.ts';
import { strut } from './structures.ts';

const { PI, sin, cos } = Math, C = LOOK.model;
/** Where things are, for whoever moves them. The vent is in the middle. columns: feet of the glass columns. bin: the inside of the bin. */
export const COLLECT = {
  arms: [2, 3, 4], up: [0, 0.25, 0.45], glass: { from: 0.95, to: 3.38, wide: 0.43 },
  /** The chamber in the middle, between its two collars. */
  core: { from: 1.28, to: 3.12, wide: 0.92 },
  columns: [[[-2.75, 0, 1.15]], [[-2.75, 0, 1.15], [2.75, 0, 1.15]], [[-2.75, 0, 1.15], [2.75, 0, 1.15], [0, 0, -3]]] as Spot[][],
  bin: [{ x: 0, z: 2.95, wide: 1.6, deep: 1, high: 0.8 }, { x: 0, z: 2.95, wide: 2.3, deep: 1, high: 1 }, { x: 0, z: 2.95, wide: 2.7, deep: 1.1, high: 1.2 }],
};
/** A thin ring lying flat, of few triangles. */
const ring = (r: number, thick: number, colour: string, x: number, y: number, z: number, n = 20): Part => turned([[r - thick, y - thick], [r + thick, y - thick], [r + thick, y + thick], [r - thick, y + thick], [r - thick, y - thick]], n, colour, x, 0, z);
/** What stands on the deck: a pump, a rack of bottles or a cooler, each at an angle round the ring. */
const PLANT: [number, 'pump' | 'rack' | 'cooler'][][] = [[[1.95, 'pump'], [3.55, 'rack'], [4.6, 'pump']], [[2.12, 'pump'], [2.6, 'rack'], [3.7, 'rack'], [4.13, 'pump']], [[1.97, 'rack'], [2.32, 'pump'], [4, 'cooler'], [4.38, 'pump']]];
function plant(accent: string, up: number, what: 'pump' | 'rack' | 'cooler', turn: number): Part[] {
  const at = (side: number, far: number): [number, number] => [sin(turn) * far + cos(turn) * side, cos(turn) * far - sin(turn) * side], put = (w: number, h: number, d: number, colour: string, side: number, y: number, far: number) => { const [x, z] = at(side, far); return housing(w, h, d, 0.04, colour, x, y, z, 0, turn); };
  if (what === 'rack') return [put(1.15, 0.12, 0.5, C.band, 0, 0.34, 2.9), put(1.15, 0.08, 0.5, C.metal, 0, 1.1, 2.9), ...[-0.38, 0, 0.38].flatMap(s => { const [x, z] = at(s, 2.9); return [turned([[0, 0.4], [0.16, 0.4], [0.16, 1.42], [0.07, 1.58], [0, 1.58]], 14, s ? C.hull : accent, x, 0, z), tube(0.05, 0.05, 0.12, 8, C.metal, x, 1.62, z)]; })];
  if (what === 'cooler') return [put(1.05, 1.1, 0.55, C.hull, 0, 0.85, 2.9), ...[0, 1, 2, 3, 4].map(i => put(0.85, 0.07, 0.6, C.dark, 0, 0.55 + i * 0.16, 2.9)), put(1.07, 0.06, 0.57, accent, 0, 1.33, 2.9)];
  const [x, z] = at(0, 2.75), [ax, az] = at(0.1, 2.5), [bx, bz] = at(0, 1.7);
  return [put(0.62, 0.2, 0.9, C.band, 0, 0.36, 2.75), tube(0.27, 0.27, 0.75, 16, C.hull, x, 0.72, z, PI / 2, turn), tube(0.285, 0.285, 0.1, 16, accent, x, 0.72, z, PI / 2, turn), tube(0.12, 0.12, 0.28, 10, C.metal, x, 1.06, z),
    // Up into the hood, clear of the arms.
    pipe(0.085, C.metal, [x, 1.1, z], [x, 1.9, z], [ax, 2.8, az], [bx, 3.6 + up, bz])];
}
const legs = (level: number): number => level > 2 ? 6 : level > 1 ? 5 : 4;

export function collectorParts(accent: string, level: 1 | 2 | 3): { parts: Part[]; decals: Decal[]; glass: Part[] } {
  const bin = COLLECT.bin[level - 1], up = COLLECT.up[level - 1], n = legs(level), g = COLLECT.glass, p: Part[] = [
    // A ring on the ground, open in the middle where the vent breathes.
    turned([[1.75, 0.02], [3.65, 0.02], [3.7, 0.12], [3.58, 0.26], [1.9, 0.26], [1.75, 0.16]], 32, C.dark), turned([[1.9, 0.26], [2.06, 0.26], [2.06, 0.31], [1.9, 0.31], [1.9, 0.26]], 32, accent), turned([[3.4, 0.33], [3.4, 0.26], [3.5, 0.26], [3.5, 0.33], [3.4, 0.33]], 32, C.metal),
    // The hood: a white bell with a dark throat, on bent legs.
    turned([[0.42, 5.05 + up], [0.62, 4.9 + up], [0.8, 4.45 + up], [1.25, 3.85 + up], [1.95, 3.5 + up], [2.05, 3.38 + up], [1.98, 3.3 + up], [1.85, 3.34 + up], [1.15, 3.68 + up], [0.62, 4.3 + up], [0.4, 4.8 + up]], 28, C.hull),
    turned([[1.99, 3.44 + up], [2.08, 3.4 + up], [2.08, 3.34 + up], [2.0, 3.31 + up]], 28, accent), lit(ring(1.72, 0.035, C.grow, 0, 3.4 + up, 0, 28), 1.1), turned([[0, 5.0 + up], [0.5, 5.0 + up], [0.52, 5.35 + up], [0.4, 5.5 + up], [0, 5.52 + up]], 24, C.band), lit(tube(0.525, 0.525, 0.06, 24, C.statusOk, 0, 5.2 + up, 0), 2.2),
    ...around(n, (a, x, z) => [strut([x * 2.8, 0.2, z * 2.8], [x * 2.5, 2.3, z * 2.5], 0.1, C.hull, 8), strut([x * 2.5, 2.3, z * 2.5], [x * 1.75, 3.55 + up, z * 1.75], 0.1, C.hull, 8), box(0.42, 0.24, 0.6, C.band, x * 2.8, 0.34, z * 2.8, 0, a), tube(0.17, 0.17, 0.12, 10, C.band, x * 2.5, 2.3, z * 2.5)], PI / n),
    // The chamber in the middle: a glass drum between two collars, with a wide mouth over the vent and a trunk up into the hood.
    turned([[1.32, 0.86], [1.38, 0.9], [1.08, 1.16], [1.08, 1.3], [0.7, 1.3], [0.7, 1.12], [1.32, 0.86]], 28, C.hull), lit(ring(1.33, 0.025, C.grow, 0, 0.88, 0, 28), 1.2), ring(1.09, 0.035, accent, 0, 1.22, 0, 28),
    turned([[0.6, 3.1], [1.06, 3.1], [1.08, 3.2], [1.08, 3.3], [0.9, 3.42], [0.75, 3.75 + up], [0.6, 4.3 + up]], 28, C.hull), ring(1.09, 0.035, accent, 0, 3.24, 0, 28), lit(ring(0.88, 0.03, C.grow, 0, 3.07, 0, 24), 1.6), ring(1.34, 0.07, C.metal, 0, 3.4, 0, 32),
    ...around(6, (_, x, z) => [strut([x * 1.02, 1.25, z * 1.02], [x * 1.02, 3.15, z * 1.02], 0.035, C.metal, 6)]), ring(0.98, 0.022, C.metal, 0, 2.2, 0, 28),
    // Round the edge, between the legs: pumps, bottles and a cooler.
    ...PLANT[level - 1].flatMap(([turn, what]) => plant(accent, up, what, turn)),
    housing(bin.wide + 0.2, 0.16, bin.deep + 0.2, 0.03, C.band, bin.x, 0.36, bin.z),
    ...[-1, 1].flatMap(s => [housing(0.1, bin.high, bin.deep + 0.2, 0.025, C.hull, bin.x + s * (bin.wide / 2 + 0.05), 0.42 + bin.high / 2, bin.z), housing(bin.wide + 0.2, bin.high, 0.1, 0.025, C.hull, bin.x, 0.42 + bin.high / 2, bin.z + s * (bin.deep / 2 + 0.05))]), box(bin.wide + 0.23, 0.08, 0.04, accent, bin.x, bin.high + 0.24, bin.z + bin.deep / 2 + 0.11),
  ], glass: Part[] = [];
  const core = COLLECT.core;
  glass.push(tube(core.wide + 0.06, core.wide + 0.06, core.to - core.from, 28, C.glass, 0, (core.from + core.to) / 2, 0));
  for (const [x, , z] of COLLECT.columns[level - 1]) {
    const far = Math.hypot(x, z), ix = x / far, iz = z / far;
    p.push(turned([[0, 0.2], [0.62, 0.2], [0.62, 0.7], [0.5, 0.95], [0, 0.95]], 20, C.hull, x, 0, z), ring(0.63, 0.035, accent, x, 0.62, z), turned([[0, 3.35], [0.5, 3.35], [0.55, 3.5], [0.42, 3.78], [0, 3.85]], 20, C.hull, x, 0, z), lit(ring(0.5, 0.03, C.grow, x, 3.33, z), 1.6), ...[1.55, 2.75].map(y => ring(0.45, 0.022, C.metal, x, y, z)),
      ...[0, 1, 2].map(i => strut([x + sin(i * 2.1 + 0.5) * 0.52, 0.9, z + cos(i * 2.1 + 0.5) * 0.52], [x + sin(i * 2.1 + 0.5) * 0.52, 3.4, z + cos(i * 2.1 + 0.5) * 0.52], 0.03, C.metal, 5)),
      // From the hood into the top of the column, and from its foot around to the bin.
      pipe(0.1, C.band, [ix * 0.7, 4.6 + up, iz * 0.7], [ix * 1.7, 4.75 + up * 0.8, iz * 1.7], [x, 4.4, z], [x, 3.75, z]));
    if (z > 0) p.push(pipe(0.11, C.metal, [x * 0.86, 0.6, z + 0.35], [x * 0.7, 1.0 + bin.high * 0.4, z + 1.3], [Math.sign(x) * bin.wide * 0.42, bin.high + 0.95, bin.z - 0.1], [Math.sign(x) * bin.wide * 0.26, bin.high + 0.42, bin.z]));
    glass.push(tube(g.wide, g.wide, g.to - g.from, 16, C.glass, x, (g.from + g.to) / 2, z));
  }
  if (level > 1) p.push(...around(n, (a, x, z) => [box(0.75, 0.05, 0.5, C.metal, x * 1.62, 4.02 + up, z * 1.62, 0.5, a), as([0.2, 0.7, 0, 0], box(0.66, 0.03, 0.42, C.solarCell, x * 1.64, 4.06 + up, z * 1.64, 0.5, a))]));
  if (level > 2) p.push(turned([[2.2, 3.3 + up], [2.3, 3.34 + up], [2.3, 3.46 + up], [2.2, 3.5 + up]], 40, C.hull), ...around(6, (_, x, z) => [strut([x * 2, 3.4 + up, z * 2], [x * 2.25, 3.4 + up, z * 2.25], 0.05, C.metal, 5), lit(box(0.16, 0.05, 0.16, C.grow, x * 2.25, 3.27 + up, z * 2.25), 4)]));
  return { parts: p, glass, decals: [decal('@HELIX', Math.min(1.3, bin.wide * 0.6), 0.32, [bin.x, 0.42 + bin.high * 0.45, bin.z + bin.deep / 2 + 0.105], 0, 0, C.dark)] };
}

/** One arm, reaching along +z from the ring under the hood, with a brush that rolls over the ground. Turned about the vent. */
export const armParts = (accent: string): Part[] => [housing(0.34, 0.24, 0.3, 0.04, C.band, 0, 3.36, 1.34), strut([0, 3.3, 1.34], [0, 2.1, 1.62], 0.075, C.hull, 8), strut([0, 2.1, 1.62], [0, 0.78, 1.42], 0.06, C.metal, 7), strut([0.13, 3.1, 1.36], [0.13, 2.3, 1.6], 0.035, C.drill, 6), tube(0.14, 0.14, 0.24, 12, accent, 0, 2.1, 1.62, 0, 0, PI / 2), housing(0.34, 0.2, 1.5, 0.04, C.hull, 0, 0.72, 1.25), box(0.35, 0.05, 1.5, accent, 0, 0.8, 1.25), pipe(0.035, C.tyre, [-0.1, 3.2, 1.4], [-0.2, 2.2, 1.8], [-0.14, 1.4, 1.62], [-0.08, 0.8, 1.35])];
/** The core that turns inside the chamber: a shaft with a winding stair of blades. */
export const rotorParts = (accent: string): Part[] => { const { from, to, wide } = COLLECT.core, n = 22; return [tube(0.12, 0.12, to - from, 10, C.metal, 0, (from + to) / 2, 0), ...Array.from({ length: n }, (_, i) => box(wide * 1.55, 0.035, 0.2, i % 11 ? C.hull : accent, 0, from + 0.1 + (i + 0.5) / n * (to - from - 0.2), 0, 0.3, i * 0.42))]; };
export const brushParts = (): Part[] => [tube(0.07, 0.07, 1.45, 8, C.dark, 0, 0, 0, PI / 2), ...Array.from({ length: 6 }, (_, i) => box(0.035, 0.36, 1.35, i % 2 ? C.drill : C.tyre, sin(i * PI / 3) * 0.1, cos(i * PI / 3) * 0.1, 0, 0, 0, -i * PI / 3))];
/** Something soft: what rises through the glass and lies in the bin. */
export const blobParts = (): Part[] => [as([0, 0.6, 0, 0.12], tube(0.05, 0.13, 0.16, 7, '#ffffff', 0, 0, 0, 0.3, 0, 0.4))];
/** What stands in the glass, one metre high and as wide as the column, and a bubble in it. */
export const fluidShape = (): T.BufferGeometry => new T.CylinderGeometry(COLLECT.glass.wide - 0.05, COLLECT.glass.wide - 0.05, 1, 16).translate(0, 0.5, 0);
