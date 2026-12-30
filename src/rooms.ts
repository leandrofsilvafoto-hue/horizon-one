// The rooms you can walk into, seen from above with the roof off. Each wall is its own piece, so the ones between you and the camera can be left out.
import * as T from 'three';
import type { BuildingKind } from './data.ts';
import { LOOK } from './look.ts';
import { as, ball, box, decal, discard, hoop, housing, limbShape, lit, meshes, model, pipe, tube, type Decal, type Part } from './models.ts';
import { PLANS, WALL } from './plans.ts';
import { growingRacks, strut } from './structures.ts';

const { PI } = Math;
const C = LOOK.model;
export type Room = { group: T.Group; walls: { mesh: T.Object3D; x: number; z: number }[]; discard(): void };
type Inside = { floor: Part[]; decals?: Decal[]; /** Things that hang on a wall and go away with it. */ back?: Part[]; left?: Part[]; right?: Part[] };

/* ---------- Furniture ---------- */

/** Tall lockers in a row along x, doors facing +z. */
function lockers(n: number, x: number, z: number, first = 1): { parts: Part[]; decals: Decal[] } {
  const parts: Part[] = [], decals: Decal[] = [], w = 0.68;
  for (let i = 0; i < n; i++) {
    const at = x + (i - (n - 1) / 2) * w;
    parts.push(housing(w - 0.03, 2.05, 0.62, 0.04, C.band, at, 1.1, z), housing(w - 0.1, 1.88, 0.07, 0.025, C.hull, at, 1.12, z + 0.32), box(0.04, 0.42, 0.05, C.dark, at + 0.2, 1.1, z + 0.37), lit(box(0.09, 0.035, 0.02, i ? C.statusOk : LOOK.accent, at + 0.2, 1.42, z + 0.36), 2.6),
      ...[0, 1, 2].map(k => box(0.3, 0.025, 0.02, C.dark, at - 0.04, 1.8 + k * 0.06, z + 0.36)));
    decals.push(decal('0' + (first + i), 0.3, 0.15, [at - 0.1, 1.62, z + 0.362], 0, 0, C.dark));
  }
  parts.push(box(n * w, 0.1, 0.5, C.dark, x, 0.05, z));
  return { parts, decals };
}
/** A heavy case with a lid and orange catches, front facing +z. */
const chest = (x: number, z: number, ry = 0, wide = 1.4): Part[] => spin([
  housing(wide, 0.56, 0.72, 0.06, C.frame, 0, 0.36, 0), housing(wide + 0.05, 0.2, 0.77, 0.05, C.hull, 0, 0.73, 0), ...[-1, 1].flatMap(s => [box(0.12, 0.24, 0.05, LOOK.accent, s * wide * 0.3, 0.62, 0.39), box(0.1, 0.6, 0.8, C.band, s * (wide / 2 - 0.12), 0.38, 0), box(0.04, 0.08, 0.4, C.metal, s * (wide / 2 + 0.04), 0.5, 0)]), lit(box(0.24, 0.05, 0.02, C.airGlow, 0, 0.72, 0.392), 2.2), box(wide, 0.08, 0.6, C.dark, 0, 0.04, 0)], x, z, ry);
/** Turn some parts around their own middle and set them down. */
function spin(parts: Part[], x: number, z: number, ry: number): Part[] {
  const m = new T.Matrix4().makeRotationY(ry).setPosition(x, 0, z);
  return parts.map(p => { const own = new T.Matrix4().makeRotationFromEuler(new T.Euler(...p.turn)).setPosition(...p.at); p.shape.applyMatrix4(own.premultiply(m)); return { ...p, at: [0, 0, 0], turn: [0, 0, 0], round: undefined }; });
}
/** A desk with a tilted screen, for standing at from +z. */
const desk = (x: number, z: number, ry: number, wide = 1.6): Part[] => spin([
  housing(wide, 0.82, 0.5, 0.05, C.band, 0, 0.43, -0.05), housing(wide + 0.12, 0.09, 0.72, 0.03, C.hull, 0, 0.9, 0), box(wide * 0.8, 0.03, 0.34, C.dark, 0, 0.955, 0.12), lit(box(wide * 0.7, 0.012, 0.24, C.airGlow, 0, 0.975, 0.12), 0.5),
  ...[-1, 1].map(s => box(0.06, 0.5, 0.06, C.metal, s * wide * 0.3, 1.15, -0.2)), housing(wide, 0.72, 0.07, 0.025, C.dark, 0, 1.62, -0.22, -0.12), lit(box(wide * 0.9, 0.6, 0.02, C.screen, 0, 1.62, -0.175, -0.12), 0.55), ...[0, 1, 2, 3].map(i => lit(box(wide * (0.16 + (i * 7 % 3) * 0.12), 0.05, 0.02, i === 1 ? LOOK.accent : C.airGlow, -wide * 0.2, 1.8 - i * 0.12, -0.15 - i * 0.012, -0.12), 2)),
  lit(hoop(0.17, 0.014, C.airGlow, wide * 0.24, 1.64, -0.155, -0.12), 2)], x, z, ry);
/** An arm on a turntable, as on a car line. */
const robot = (x: number, z: number, ry: number): Part[] => spin([
  tube(0.3, 0.36, 0.22, 20, C.dark, 0, 0.11, 0), tube(0.24, 0.28, 0.34, 20, C.hull, 0, 0.36, 0), tube(0.17, 0.17, 0.46, 16, C.band, 0, 0.7, 0, 0, 0, PI / 2), strut([0, 0.7, 0], [0, 1.6, -0.25], 0.12, C.hull, 8), tube(0.15, 0.15, 0.4, 16, C.band, 0, 1.6, -0.25, 0, 0, PI / 2), strut([0, 1.6, -0.25], [0, 1.72, 0.55], 0.09, C.hull, 8), tube(0.1, 0.1, 0.26, 14, C.dark, 0, 1.72, 0.55, 0, 0, PI / 2), strut([0, 1.72, 0.55], [0, 1.36, 0.72], 0.05, C.metal, 8), lit(ball(0.035, C.cutter, 0, 1.33, 0.735), 5),
  pipe(0.028, C.tyre, [0.14, 0.5, -0.1], [0.24, 1.2, -0.3], [0.16, 1.75, -0.3], [0.1, 1.86, 0.2], [0.06, 1.74, 0.5]), box(0.03, 0.3, 0.1, LOOK.accent, 0.125, 1.2, -0.14)], x, z, ry);

const interiors: Partial<Record<BuildingKind, () => Inside>> = {
  workshop() {
    const store = lockers(4, 1.93, -2.16), tool = (x: number, y: number, n: number): Part[] => [[box(0.05, 0.4, 0.05, C.metal, x, y, 0.1), box(0.16, 0.07, 0.06, C.dark, x, y + 0.2, 0.1)], [tube(0.05, 0.05, 0.34, 8, LOOK.accent, x, y, 0.12), tube(0.03, 0.03, 0.2, 8, C.metal, x, y + 0.26, 0.12)], [hoop(0.09, 0.02, C.metal, x, y + 0.12, 0.1, 0), box(0.035, 0.34, 0.04, C.metal, x, y - 0.1, 0.1)]][n % 3];
    return {
      floor: [
        // Workbench along the back, with a vice, a lathe and parts being worked on.
        housing(2.7, 0.1, 0.92, 0.03, C.hull, -1.98, 0.92, -2.03), ...[-3.1, -2.2, -0.85].map(x => housing(0.5, 0.86, 0.8, 0.04, C.band, x, 0.45, -2.05)), ...[-3.1, -2.2, -0.85].flatMap(x => [0.28, 0.56, 0.78].map(y => box(0.34, 0.03, 0.03, C.metal, x, y, -1.63))),
        housing(0.34, 0.14, 0.3, 0.03, C.frame, -1.05, 1.04, -1.9), box(0.3, 0.16, 0.07, C.metal, -1.05, 1.17, -1.98), box(0.3, 0.16, 0.07, C.metal, -1.05, 1.17, -1.8), lit(box(0.1, 0.05, 0.5, C.hot, -1.05, 1.25, -1.88), 2.6),
        housing(1, 0.22, 0.4, 0.04, C.frame, -2.05, 1.08, -2.1), tube(0.14, 0.14, 0.3, 16, C.metal, -2.4, 1.28, -2.1, 0, 0, PI / 2), tube(0.05, 0.05, 0.5, 12, C.drill, -2.05, 1.28, -2.1, 0, 0, PI / 2), housing(0.22, 0.3, 0.3, 0.03, C.hull, -1.68, 1.3, -2.1), box(0.5, 0.04, 0.3, C.airGlow, -1.5, 0.98, -1.72),
        // A cutting cell down the left side.
        housing(0.9, 0.62, 2.4, 0.05, C.frame, -2.9, 0.33, -0.34), box(0.8, 0.05, 2.2, C.dark, -2.9, 0.66, -0.34), ...Array.from({ length: 9 }, (_, i) => box(0.78, 0.03, 0.04, C.metal, -2.9, 0.7, -1.3 + i * 0.24)), box(0.5, 0.05, 0.7, C.metal, -2.86, 0.75, -0.1), lit(box(0.34, 0.02, 0.03, C.hot, -2.86, 0.785, 0.02), 4), ...spin(robot(0, 0, 0), -3, -1, 0.25).map(p => lift(p, 0.62)), box(0.03, 0.12, 2.3, LOOK.accent, -2.44, 0.5, -0.34),
        ...chest(-2.1, 2.1, PI), ...store.parts,
        // A trolley and spare plate by the door side.
        ...[0, 1, 2].map(i => box(0.05, 1.1 - i * 0.1, 1.3, [C.hull, C.frame, C.metal][i], 3.24 - i * 0.09, 0.56, -0.6 + i * 0.08, 0, 0, 0.09)), housing(0.5, 0.5, 0.7, 0.04, C.dark, 2.98, 0.27, 0.75), ...[-0.18, 0, 0.18].map(z => limbShape(0.09, 0.42, z ? C.hull : LOOK.accent, 2.98, 0.72, 0.75 + z)),
      ],
      decals: store.decals,
      back: [box(2.6, 1, 0.06, C.dark, -1.98, 1.72, 0.05), ...Array.from({ length: 8 }, (_, i) => tool(-3.05 + i * 0.3, 1.74, i)).flat(), lit(box(2.4, 0.05, 0.08, C.lamp, -1.98, 2.34, 0.12), 4)],
    };
  },
  depot() {
    const store = lockers(4, 0, 0), tyres = (x: number, z: number) => [0, 1].flatMap(k => [-0.5, 0.5].map(d => as([0, 0.9, 0, 0], tube(0.5, 0.5, 0.36, 24, C.tyre, x, 0.56 + k * 1.1, z + d * 1.02, 0, 0, PI / 2)))).concat([0, 1].flatMap(k => [-0.5, 0.5].map(d => tube(0.24, 0.24, 0.38, 16, C.metal, x, 0.56 + k * 1.1, z + d * 1.02, 0, 0, PI / 2))));
    return {
      floor: [
        // The bay: a lift plate, guide lines and a charging arm.
        housing(4.3, 0.06, 7, 0.02, C.band, 0, 0.02, 0.1), ...[-1.45, 1.45].flatMap(x => [box(0.9, 0.03, 6.4, C.frame, x, 0.055, 0.1), ...Array.from({ length: 12 }, (_, i) => box(0.8, 0.02, 0.06, C.metal, x, 0.075, -2.8 + i * 0.53))]),
        ...[-2.3, 2.3].flatMap(x => Array.from({ length: 7 }, (_, i) => lit(box(0.08, 0.03, 0.5, i % 6 ? C.lamp : LOOK.accent, x, 0.04, -3 + i * 1.03), i % 6 ? 1.1 : 2.4))), box(3.4, 0.16, 0.18, LOOK.accent, 0, 0.12, -3.55),
        ...spin(store.parts, -4.16, -2.1, PI / 2), ...desk(4.22, 1.4, -PI / 2, 1.8), ...tyres(4.08, -2.75), box(0.08, 2.4, 0.08, C.frame, 4.4, 1.2, -1.75), box(0.08, 2.4, 0.08, C.frame, 4.4, 1.2, -3.75), box(0.6, 0.06, 2.1, C.frame, 4.15, 0.04, -2.75), box(0.5, 0.05, 2.1, C.frame, 4.15, 1.14, -2.75),
        ...chest(-4.05, 2.7, PI / 2, 1.2), ...[0.3, 1.1].map(z => limbShape(0.22, 0.8, z > 1 ? C.hull : LOOK.accent, -4.2, 0.66, z)), box(0.5, 0.08, 1.8, C.dark, -4.2, 0.04, 0.7), box(0.04, 0.06, 1.8, C.metal, -3.94, 0.7, 0.7),
        tube(0.14, 0.18, 1.3, 14, C.hull, 2.75, 0.65, -3), lit(tube(0.145, 0.145, 0.08, 14, C.statusOk, 2.75, 1.05, -3), 3), pipe(0.05, C.tyre, [2.75, 1.25, -3], [2.5, 1.7, -3], [2.2, 1.1, -2.8], [2.3, 0.3, -2.6], [2.6, 0.12, -2.3]),
      ],
      decals: [...store.decals.map(d => { d.shape.rotateY(PI / 2).translate(-4.16, 0, -2.1); return d; }), decal('01', 1.7, 0.9, [0, 0.075, 2.9], -PI / 2, 0, C.paint)],
      back: [box(2.6, 1.5, 0.1, C.dark, 0, 2.4, 0.04), lit(box(2.4, 1.3, 0.02, C.screen, 0, 2.4, 0.1), 0.35), ...[0, 1, 2].map(i => lit(box(0.9 - i * 0.2, 0.06, 0.02, i ? C.airGlow : LOOK.accent, -0.6, 2.8 - i * 0.2, 0.12), 1.8)), lit(hoop(0.4, 0.02, C.airGlow, 0.6, 2.4, 0.12, 0), 1.8), pipe(0.09, C.metal, [-4.3, 3.6, 0.1], [-2.5, 3.6, 0.12], [2.5, 3.6, 0.12], [4.3, 3.6, 0.1])],
    };
  },
  foundry() {
    const HOT = C.hot, glow = (p: Part, n = 3): Part => lit(p, n);
    return {
      floor: [
        // The furnace: a banded drum with an open mouth, on a graphite plinth.
        housing(2.5, 0.34, 2.3, 0.05, C.dark, -2.95, 0.17, -2.35), tube(0.98, 1.08, 1.9, 28, C.hull, -2.95, 1.3, -2.45), ...[0.62, 1.32, 2.1].map(y => tube(1.1 - y * 0.03, 1.1 - y * 0.03, 0.16, 28, C.band, -2.95, y, -2.45)), tube(0.5, 0.95, 0.55, 28, C.frame, -2.95, 2.5, -2.45), tube(0.36, 0.42, 0.6, 20, C.hull, -2.95, 2.95, -2.45),
        housing(1.1, 0.95, 0.3, 0.06, C.dark, -2.95, 1.12, -1.44), glow(box(0.8, 0.62, 0.05, HOT, -2.95, 1.12, -1.3), 5), ...[-0.24, 0, 0.24].map(x => box(0.05, 0.66, 0.07, C.dark, -2.95 + x, 1.12, -1.26)), box(1.3, 0.1, 0.4, C.metal, -2.95, 0.6, -1.32), ...[0, 1, 2, 3, 4].map(i => glow(box(0.05, 0.2, 0.03, HOT, -2.95 + (i - 2) * 0.13, 1.82, -1.44), 2.2)),
        // Moulds of bright metal, cooling as they go along.
        housing(0.5, 0.44, 2, 0.04, C.band, -1.42, 0.24, -2.45), ...Array.from({ length: 6 }, (_, i) => lit(box(0.36, 0.07, 0.18, HOT, -1.42, 0.49, -3.2 + i * 0.3), 0.7 + i * 0.75)),
        // Rolling press.
        housing(2.2, 0.62, 1.1, 0.05, C.frame, 0.3, 0.32, -2.85), ...[-0.62, 0.62].map(x => housing(0.3, 1.5, 0.9, 0.05, C.hull, 0.3 + x, 1.35, -2.9)), housing(1.7, 0.42, 1, 0.06, C.band, 0.3, 2.2, -2.9), ...[1.02, 1.42].map(y => tube(0.17, 0.17, 0.96, 20, C.metal, 0.3, y, -2.85, 0, 0, PI / 2)), glow(box(0.7, 0.05, 1.05, HOT, 0.3, 1.22, -2.72), 2.4), tube(0.16, 0.16, 0.5, 16, C.metal, 0.3, 2.6, -2.9), box(0.5, 0.06, 0.03, LOOK.accent, 0.3, 2.2, -2.38), lit(box(0.16, 0.1, 0.03, C.statusOk, 1.02, 1.6, -2.44), 3),
        // Bars on a rack along the right.
        ...[-2.5, -1.2, 0.1].flatMap(z => [box(0.08, 1.7, 0.08, C.frame, 3.4, 0.85, z), box(0.08, 1.7, 0.08, C.frame, 4.1, 0.85, z)]), ...[0.3, 0.85, 1.4].flatMap((y, k) => [box(0.8, 0.05, 2.7, C.dark, 3.75, y, -1.2), ...Array.from({ length: 5 - k }, (_, i) => housing(0.6, 0.13, 0.3, 0.03, k === 1 ? C.drill : C.metal, 3.75, y + 0.1, -2.25 + i * 0.46)), ...Array.from({ length: 3 - k }, (_, i) => housing(0.6, 0.13, 0.3, 0.03, k === 1 ? C.drill : C.metal, 3.75, y + 0.24, -2.02 + i * 0.46))]),
        // The chute the ore comes in by.
        ...spin([housing(0.9, 0.7, 0.9, 0.05, C.frame, 0, 0.36, 0), box(0.74, 0.04, 0.74, C.tyre, 0, 0.72, 0), ...[0, 1, 2, 3, 4].map(i => as([0, 0.95, 4, 0], ball(0.17, '#4a2c24', -0.2 + (i % 3) * 0.2, 0.76, -0.15 + (i >> 1) * 0.16)))], 3.7, 1.1, 0),
        ...chest(-3.8, 1.7, PI / 2, 1.5), ...[-0.55, 0.55].map(x => box(0.07, 0.015, 3.4, LOOK.accent, 0.3 + x * 3.4, 0.004, 0.6)),
      ],
      back: [pipe(0.24, C.metal, [-2.9, 3, 0.5], [-1.6, 3, 0.3], [0.6, 2.95, 0.3], [2.2, 2.95, 0.3], [2.6, 2.4, 0.25], [2.6, 0.2, 0.25]), ...[-1.4, 0.4, 1.8].map(x => box(0.09, 0.62, 0.5, C.dark, x, 2.95, 0.2)), box(1, 0.7, 0.06, C.dark, 2, 1.6, 0.06), lit(box(0.88, 0.58, 0.02, C.screen, 2, 1.6, 0.1), 0.5), ...[0, 1, 2].map(i => glow(box(0.14, 0.12 + i * 0.13, 0.02, HOT, 1.76 + i * 0.22, 1.42 + i * 0.065, 0.12), 1.6))],
    };
  },
  hydro() {
    return {
      floor: [...growingRacks(),
        // Drip channels in the walkways, a water tank and a trolley of trays by the door.
        ...[-1.4, 1.4].flatMap(x => [box(0.5, 0.02, 9.6, C.band, x, 0.008, -0.4), ...[-0.3, 0.3].map(k => lit(box(0.03, 0.02, 9.2, C.airGlow, x + k, 0.014, -0.4), 0.9))]),
        tube(0.44, 0.48, 1.5, 24, C.hull, 3.1, 0.78, 4.6), tube(0.49, 0.49, 0.1, 24, C.band, 3.1, 0.4, 4.6), lit(tube(0.478, 0.482, 0.34, 24, C.airGlow, 3.1, 0.95, 4.6), 0.8), pipe(0.05, C.metal, [3.1, 1.5, 4.6], [3.1, 1.8, 4.3], [2.9, 1.2, 3.7], [2.8, 0.85, 3.4]),
        ...spin([box(0.7, 0.05, 1.1, C.metal, 0, 0.75, 0), box(0.7, 0.05, 1.1, C.metal, 0, 0.3, 0), ...[-0.3, 0.3].flatMap(x => [-0.5, 0.5].map(z => box(0.05, 0.8, 0.05, C.frame, x, 0.4, z))), ...[-0.3, 0.05, 0.38].flatMap((z, i) => [housing(0.56, 0.16, 0.28, 0.03, C.hull, 0, 0.86, z), ...[-0.16, 0, 0.16].map(x => as([0, 0.6, 0, 0.12], ball(0.1, C.leaf[(i + (x > 0 ? 1 : 0)) % C.leaf.length], x, 0.98, z)))])], -2.95, 4.5, 0)],
    };
  },
};
const lift = (p: Part, by: number): Part => { p.shape.translate(0, by, 0); return p; };

/* ---------- Putting a room together ---------- */

/** One wall, its face on z = 0 looking towards +z: graphite below, white plates above, a strip of light along the top. */
function wall(long: number, high: number, gap?: { x: number; wide: number; high: number }): Part[] {
  const p: Part[] = [], half = long / 2, piece = (from: number, to: number) => {
    const w = to - from, x = (from + to) / 2;
    if (w < 0.05) return;
    p.push(box(w, high, WALL - 0.08, C.band, x, high / 2, -WALL / 2 - 0.04));
    if (high < 1.5) { p.push(housing(w, high - 0.16, 0.09, 0.025, C.hull, x, high / 2, 0), lit(box(w - 0.1, 0.04, 0.03, C.lamp, x, high - 0.05, 0.04), 1.6)); return; } // the low wall under a glass roof
    const n = Math.max(1, Math.round(w / 1.35)), each = w / n;
    for (let i = 0; i < n; i++) { const at = from + each * (i + 0.5); p.push(housing(each - 0.06, 0.8, 0.09, 0.025, C.frame, at, 0.5, 0), housing(each - 0.06, high - 1.42, 0.09, 0.03, C.hull, at, 0.98 + (high - 1.42) / 2, 0)); if (i % 2) p.push(...[0, 1, 2].map(k => box(each * 0.4, 0.03, 0.02, C.dark, at, high - 0.8 + k * 0.07, 0.05))); }
    p.push(box(w, 0.12, 0.07, C.dark, x, high - 0.22, 0.02), lit(box(w - 0.1, 0.05, 0.03, C.lamp, x, high - 0.22, 0.07), 2.6), box(w, 0.1, 0.06, C.dark, x, 0.05, 0.03));
  };
  if (!gap) piece(-half, half);
  else {
    piece(-half, gap.x - gap.wide / 2); piece(gap.x + gap.wide / 2, half);
    if (high > gap.high + 0.1) p.push(box(gap.wide, high - gap.high, WALL, C.band, gap.x, (high + gap.high) / 2, -WALL / 2));
    p.push(...[-1, 1].map(s => lit(box(0.05, Math.min(high, gap.high), 0.04, LOOK.accent, gap.x + s * (gap.wide / 2 + 0.05), Math.min(high, gap.high) / 2, 0.06), 1.8)));
  }
  return p;
}
export const hasRoom = (kind: BuildingKind) => !!interiors[kind];
export function makeRoom(kind: BuildingKind): Room {
  const { room, high, door, floor } = PLANS[kind]!, [x0, x1, z0, z1] = room!, inside = interiors[kind]!(), w = x1 - x0, d = z1 - z0, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, group = new T.Group(), walls: Room['walls'] = [];
  // The floor: dark plates with thin gaps, and the cut edge of the walls all round.
  const plates: Part[] = [box(w + 0.1, 0.2, d + 0.1, C.dark, mx, -0.12, mz)], nx = Math.round(w / 1.25), nz = Math.round(d / 1.25);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) plates.push(housing(w / nx - 0.035, 0.05, d / nz - 0.035, 0.015, (i * 3 + j) % 7 === 2 ? C.band : C.frame, x0 + (i + 0.5) * w / nx, -0.025, z0 + (j + 0.5) * d / nz));
  const curb = (a: number, b: number, c: number, e: number) => plates.push(box(b - a, 0.24, e - c, C.dark, (a + b) / 2, 0, (c + e) / 2), box(b - a - 0.08, 0.02, e - c - 0.12, C.hull, (a + b) / 2, 0.125, (c + e) / 2));
  curb(x0 - WALL, x0, z0 - WALL, z1 + WALL); curb(x1, x1 + WALL, z0 - WALL, z1 + WALL); curb(x0, x1, z0 - WALL, z0); curb(x0, door!.x - door!.wide / 2, z1, z1 + WALL); curb(door!.x + door!.wide / 2, x1, z1, z1 + WALL);
  const base = meshes(model([...plates, ...inside.floor], inside.decals));
  group.add(base);
  const add = (parts: Part[], x: number, z: number, ry: number) => { const mesh = meshes(model(parts)); mesh.position.set(x, 0, z); mesh.rotation.y = ry; group.add(mesh); walls.push({ mesh, x: Math.sin(ry), z: Math.cos(ry) }); };
  add([...wall(w, high), ...inside.back ?? []], mx, z0, 0);
  add(wall(w, high, { x: -(door!.x - mx), wide: door!.wide, high: door!.high }), mx, z1, PI);
  add([...wall(d, high), ...inside.left ?? []], x0, mz, PI / 2);
  add([...wall(d, high), ...inside.right ?? []], x1, mz, -PI / 2);
  group.children.forEach(c => { c.position.y = 0; });
  group.userData.floor = floor;
  return { group, walls, discard: () => discard(group) };
}
