// How buildings change when they are improved: the parts level 2 and level 3 add. Level 3 keeps those of level 2. Everything stays on the building's own ground.
import type { BuildingKind } from './data.ts';
import { LOOK } from './look.ts';
import { around, as, ball, box, hoop, housing, limbShape, lit, pipe, tube, turned, type Part } from './models.ts';
import { strut } from './structures.ts';

const { PI } = Math, C = LOOK.model;
/** A cooling unit with a fan. */
export const cooler = (x: number, y: number, z: number, w = 1.1, d = 1.3): Part[] => [housing(w, 0.55, d, 0.06, C.frame, x, y + 0.27, z), tube(w * 0.34, w * 0.34, 0.12, 16, C.dark, x, y + 0.6, z), ...[0, 1, 2].map(i => box(w * 0.62, 0.03, 0.05, C.metal, x, y + 0.67, z, 0, i * 1.05, 0))];
export const aerial = (x: number, y: number, z: number, high: number): Part[] => [tube(0.03, 0.06, high, 8, C.metal, x, y + high / 2, z), lit(ball(0.08, C.signal, x, y + high, z), 6)];

export const ADDED: Partial<Record<BuildingKind, Record<2 | 3, (accent: string) => Part[]>>> = {
  solar: {
    // Small panels around the foot, then a second flower above the first.
    2: () => around(6, (a, x, z) => [strut([x * 2.1, 0, z * 2.1], [x * 2.3, 0.6, z * 2.3], 0.05, C.frame, 6), housing(1.25, 0.07, 0.95, 0.02, C.metal, x * 2.42, 0.7, z * 2.42, 0.6, a, 0), as([0.35, 0.34, 0, 0], box(1.12, 0.03, 0.82, C.solarCell, x * 2.45, 0.75, z * 2.45, 0.6, a, 0))], 0.52),
    3: accent => [tube(0.1, 0.15, 2, 12, C.hull, 0, 3.05, 0), hoop(0.17, 0.05, accent, 0, 3.1, 0), ...around(8, (a, x, z) => [housing(0.62, 0.05, 1.15, 0.015, C.metal, x * 0.85, 4, z * 0.85, -0.3, a, 0), as([0.35, 0.34, 0, 0], box(0.52, 0.03, 1.02, C.solarCell, x * 0.85, 4.035, z * 0.85, -0.3, a, 0))]), ball(0.26, C.hull, 0, 3.95, 0), lit(hoop(0.27, 0.03, C.lamp, 0, 4.02, 0), 2)],
  },
  battery: {
    2: () => [housing(3.5, 0.5, 0.9, 0.06, C.frame, 0, 2.66, -0.45), ...[-1.1, 0, 1.1].flatMap(x => [tube(0.3, 0.3, 0.14, 18, C.dark, x, 2.96, -0.45), ...[0, 1, 2].map(i => box(0.52, 0.03, 0.05, C.metal, x, 3.05, -0.45, 0, i * 1.05, 0))]), lit(box(3.2, 0.06, 0.03, C.statusOk, 0, 2.62, 0.02), 1.6)],
    3: accent => [...[-1, 1].flatMap(s => [tube(0.36, 0.4, 3.4, 20, C.hull, s * 1.72, 1.9, -1.08), ...[1, 2, 3].map(y => tube(0.42, 0.42, 0.12, 20, C.band, s * 1.72, y, -1.08)), lit(tube(0.38, 0.38, 0.3, 20, C.statusOk, s * 1.72, 3.3, -1.08), 1.8), turned([[0, 3.6], [0.36, 3.6], [0.2, 3.85], [0, 3.88]], 20, C.dark, s * 1.72, 0, -1.08)]), pipe(0.08, accent, [-1.7, 3.7, -1.08], [-0.8, 3.95, -1.1], [0.8, 3.95, -1.1], [1.7, 3.7, -1.08])],
  },
  oxygen: {
    // Two more tanks, then a tall column.
    2: () => [-1, 1].flatMap(s => { const x = s * 0.75 - 0.75; return [turned([[0, 0.4], [0.4, 0.45], [0.58, 0.7], [0.58, 2.1], [0.4, 2.5], [0, 2.6]], 24, C.hull, x, 0, 2.05), hoop(0.59, 0.035, C.frame, x, 0.95, 2.05), lit(tube(0.592, 0.592, 0.07, 24, C.airGlow, x, 1.6, 2.05), 1.8), pipe(0.06, C.metal, [x, 2.55, 2.05], [x * 0.9 - 0.1, 2.9, 1.5], [-1.1, 2.3, 0.7])]; }),
    3: accent => [tube(0.55, 0.62, 4.8, 24, C.hull, -1.15, 2.8, -1.95), ...[1.4, 2.5, 3.6, 4.7].map(y => tube(0.68, 0.68, 0.12, 24, C.band, -1.15, y, -1.95)), ...[1.9, 3.05, 4.2].map(y => lit(tube(0.6, 0.61, 0.1, 24, C.airGlow, -1.15, y, -1.95), 2)), turned([[0, 5.2], [0.56, 5.2], [0.3, 5.5], [0, 5.55]], 24, C.dark, -1.15, 0, -1.95), hoop(0.5, 0.04, accent, -1.15, 5.24, -1.95), pipe(0.12, C.metal, [-1.15, 5.5, -1.95], [-0.2, 5.9, -1.5], [0.9, 4.8, -1.1], [1.35, 3.6, -0.85])],
  },
  foundry: {
    // More chimneys and cooling, then a hopper that feeds the ore from above.
    2: accent => [tube(0.4, 0.5, 2.8, 24, C.hull, 0.6, 4.6, -2.6), ...[4.2, 5.4].map(y => tube(0.54, 0.54, 0.14, 24, C.band, 0.6, y, -2.6)), lit(tube(0.36, 0.36, 0.06, 20, C.hot, 0.6, 6.02, -2.6), 3), ...cooler(2.9, 3.62, -1.6), ...cooler(2.9, 3.62, 0.2), pipe(0.16, C.metal, [0.6, 4, -2.1], [1.4, 4.4, -1.6], [2.4, 4, -1.4]), box(2.2, 0.08, 0.1, accent, 2.6, 3.72, 1.6)],
    3: accent => [tube(0.4, 0.5, 3.6, 24, C.hull, 2, 5, -2.9), ...[4.4, 5.6, 6.5].map(y => tube(0.53, 0.53, 0.13, 24, C.band, 2, y, -2.9)), lit(tube(0.36, 0.36, 0.06, 20, C.hot, 2, 6.82, -2.9), 3), ...[-1, 1].flatMap(s => [-1, 1].map(k => box(0.14, 2.2, 0.14, C.frame, 5.05 + s * 0.6, 1.1, -2.6 + k * 0.6))), housing(1.5, 1.7, 1.5, 0.08, C.frame, 5.05, 2.9, -2.6), turned([[0.2, 1.3], [0.95, 2.1]], 4, C.band, 5.05, 0, -2.6, 0, PI / 4), box(1.6, 0.12, 0.06, accent, 5.05, 3.4, -1.83), lit(box(1.1, 0.5, 0.05, C.hot, 5.05, 2.75, -1.84), 1.4)],
  },
  habitat: {
    // An upper floor, then a glazed lounge on top and two sleeping pods.
    2: () => [turned([[0, 4.5], [2.5, 4.5], [2.55, 4.85], [2.45, 5.75], [2.1, 6.2], [1.2, 6.5], [0, 6.55]], 40, C.hull), turned([[2.53, 4.95], [2.56, 5], [2.5, 5.62], [2.47, 5.66]], 40, C.dark), ...around(10, (a, x, z) => [lit(box(0.95, 0.34, 0.08, C.window, x * 2.52, 5.32, z * 2.52, 0, a, 0), 2)]), ...around(4, (_, x, z) => [strut([x * 3.5, 3.8, z * 3.5], [x * 2.4, 5.2, z * 2.4], 0.07, C.frame, 7)], PI / 4)],
    3: () => [turned([[1.45, 6.42], [1.5, 6.6], [1.3, 7.2], [0.8, 7.62], [0, 7.75]], 32, C.solarCell), ...around(8, (_, x, z) => [strut([x * 1.5, 6.55, z * 1.5], [x * 0.8, 7.64, z * 0.8], 0.04, C.hull, 5)]), lit(hoop(1.52, 0.05, C.lamp, 0, 6.55, 0), 2), ...[-1, 1].flatMap(s => [limbShape(0.95, 1.6, C.hull, s * 3.8, 1.15, -2.4, PI / 2, s * 0.5, 0), hoop(0.97, 0.06, C.band, s * 3.8, 1.15, -2.4, 0, s * 0.5, 0), lit(box(0.06, 0.35, 0.9, C.window, s * 4.74, 1.35, -2.1, 0, s * 0.5, 0), 2)]), ...aerial(0, 7.7, 0, 1.3)],
  },
  workshop: {
    // A travelling crane over the roof, then a tool store on the side.
    2: accent => [...[-1, 1].flatMap(s => [box(0.18, 4.4, 0.18, C.frame, s * 3.85, 2.2, 1.7), box(0.18, 4.4, 0.18, C.frame, s * 3.85, 2.2, -2.1), box(0.18, 0.18, 4.1, C.frame, s * 3.85, 4.4, -0.2)]), housing(8, 0.3, 0.4, 0.05, accent, 0, 4.62, 0.4), housing(0.7, 0.42, 0.7, 0.05, C.dark, 1.3, 4.5, 0.4), tube(0.02, 0.02, 0.5, 6, C.metal, 1.3, 4.1, 0.4), hoop(0.1, 0.03, C.metal, 1.3, 3.8, 0.4, 0)],
    3: accent => [...cooler(0.2, 3.75, -1.9, 1, 1), housing(1, 1.9, 2.6, 0.08, C.hull, -4, 1, -0.4), box(0.06, 0.7, 2.2, C.dark, -4.5, 1.4, -0.4), lit(box(0.04, 0.5, 2, C.airGlow, -4.53, 1.4, -0.4), 1.1), box(1.04, 0.08, 2.64, C.band, -4, 1.98, -0.4), ...[-0.5, 0.5].map(z => limbShape(0.2, 0.7, z > 0 ? accent : C.hull, -4.05, 2.4, -0.4 + z)), ...aerial(3.2, 3.3, -2.3, 2)],
  },
  medical: {
    // A glazed ward on the roof, then a round isolation pod on each side of it.
    2: accent => [housing(3.6, 1.3, 3.2, 0.25, C.hull, 0, 4.75, -0.5), box(3.66, 0.5, 2.6, C.dark, 0, 4.85, -0.5), lit(box(3.7, 0.36, 2.4, C.airGlow, 0, 4.85, -0.5), 1.1), housing(3.2, 0.14, 2.8, 0.05, C.band, 0, 5.45, -0.5), box(0.5, 0.03, 0.16, accent, 0, 5.54, -0.5), box(0.16, 0.03, 0.5, accent, 0, 5.54, -0.5), ...cooler(-2.7, 3.35, 1.1, 0.9, 1)],
    3: accent => [...[-1, 1].flatMap(s => [turned([[0, 3.2], [0.95, 3.25], [1.05, 3.7], [0.9, 4.4], [0.5, 4.85], [0, 5]], 28, C.hull, s * 2.75, 0, -1.4), lit(turned([[1.06, 3.72], [1.07, 3.8], [0.98, 4.15], [0.96, 4.18]], 28, C.airGlow, s * 2.75, 0, -1.4), 1.6), hoop(1.03, 0.05, accent, s * 2.75, 3.5, -1.4)]), ...aerial(1.3, 5.5, -1.6, 1.5)],
  },
  armory: {
    // A range tower with a sensor head and plates over the shoulders, then a cell for testing plasma with its coils in the open.
    2: accent => [turned([[0, 3.6], [0.75, 3.6], [0.6, 4.1], [0.5, 5.2], [0.62, 5.35], [0, 5.4]], 8, C.hull, 2.6, 0, 0.9, 0, PI / 8), housing(1.25, 0.5, 1.25, 0.08, C.dark, 2.6, 5.62, 0.9), lit(box(1.28, 0.12, 0.9, C.airGlow, 2.6, 5.66, 0.9), 1.8), lit(box(0.9, 0.12, 1.28, C.airGlow, 2.6, 5.66, 0.9), 1.8), box(1.1, 0.08, 1.1, accent, 2.6, 5.92, 0.9), ...aerial(2.6, 5.9, 0.9, 1.1), ...[-1, 1].flatMap(s => [-1.67, 0, 1.67].map(z => housing(0.14, 1.05, 1.05, 0.04, C.hull, s * 4.02, 3.05, z, 0, 0, s * 0.56)))],
    3: accent => [housing(4.6, 0.5, 1.5, 0.08, C.dark, -0.9, 4, -1.75), tube(0.34, 0.34, 3.9, 20, C.metal, -0.9, 4.75, -1.75, 0, 0, PI / 2), ...[-2.3, -1.6, -0.9, -0.2, 0.5].flatMap(x => [lit(hoop(0.5, 0.06, C.airGlow, x, 4.75, -1.75, 0, PI / 2, 0), 2.4), housing(0.16, 1.2, 1.2, 0.05, C.frame, x + 0.35, 4.75, -1.75)]), ...[-3.05, 1.25].map(x => housing(0.5, 1.4, 1.4, 0.1, C.hull, x, 4.75, -1.75)), box(4.2, 0.07, 0.1, accent, -0.9, 5.42, -1.75), pipe(0.09, C.metal, [1.4, 4.8, -1.75], [2.1, 4.9, -1.2], [2.5, 4.4, 0]), housing(1.1, 0.3, 1.4, 0.05, accent, -3.6, 0.5, 3.0)],
  },
  comms: {
    // A ring of panel aerials, then a second ring and a server cabin.
    2: () => [turned([[1.5, 9.05], [1.55, 9.1], [1.55, 9.2], [1.5, 9.25]], 24, C.hull, 0, 0, -0.6), ...around(6, (a, x, z) => [strut([0, 9.15, -0.6], [x * 1.5, 9.15, z * 1.5 - 0.6], 0.035, C.metal, 4), housing(0.42, 1.1, 0.14, 0.03, C.hull, x * 1.6, 9.2, z * 1.6 - 0.6, 0, a, 0)]), ...cooler(2.2, 2.52, 1.4, 0.9, 0.7)],
    3: accent => [turned([[1.05, 11.3], [1.1, 11.36], [1.1, 11.46], [1.05, 11.5]], 24, accent, 0, 0, -0.6), ...around(4, (_, x, z) => [strut([0, 11.4, -0.6], [x * 1.05, 11.4, z * 1.05 - 0.6], 0.03, C.metal, 4), tube(0.05, 0.05, 1.5, 8, C.hull, x * 1.1, 11.9, z * 1.1 - 0.6), lit(ball(0.06, C.airGlow, x * 1.1, 12.7, z * 1.1 - 0.6), 4)]), housing(1.3, 1.5, 1.5, 0.08, C.hull, -2.7, 1.1, -2.1), box(1.36, 0.3, 1.56, C.band, -2.7, 1.2, -2.1), lit(box(0.9, 0.3, 0.04, C.airGlow, -2.7, 1.6, -1.33), 1)],
  },
};
