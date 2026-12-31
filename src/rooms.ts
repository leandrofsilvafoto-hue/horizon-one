// The rooms you can walk into, seen from above with the roof off. Each wall is its own piece, so the ones between you and the camera can be left out.
import * as T from 'three';
import type { BuildingKind } from './data.ts';
import type { WeaponId } from './data.ts';
import { plainParts } from './guns.ts';
import { LOOK } from './look.ts';
import { around, as, ball, box, decal, discard, hoop, housing, limbShape, lit, meshes, model, part, pipe, tube, turned, type Decal, type Part } from './models.ts';
import { WALL, planOf } from './plans.ts';
import { garden, plant, sector } from './garden.ts';
import { strut } from './structures.ts';

const { PI, sin, cos } = Math;
const C = LOOK.model;
export type Room = { group: T.Group; walls: { mesh: T.Object3D; x: number; z: number }[]; discard(): void };
type Inside = { floor: Part[]; decals?: Decal[]; /** Things that hang on a wall and go away with it. */ back?: Part[]; left?: Part[]; right?: Part[] };

/* ---------- Furniture ---------- */

/** Tall lockers in a row along x, doors facing +z. */
export function lockers(n: number, x: number, z: number, first = 1): { parts: Part[]; decals: Decal[] } {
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
export const chest = (x: number, z: number, ry = 0, wide = 1.4): Part[] => spin([
  housing(wide, 0.56, 0.72, 0.06, C.frame, 0, 0.36, 0), housing(wide + 0.05, 0.2, 0.77, 0.05, C.hull, 0, 0.73, 0), ...[-1, 1].flatMap(s => [box(0.12, 0.24, 0.05, LOOK.accent, s * wide * 0.3, 0.62, 0.39), box(0.1, 0.6, 0.8, C.band, s * (wide / 2 - 0.12), 0.38, 0), box(0.04, 0.08, 0.4, C.metal, s * (wide / 2 + 0.04), 0.5, 0)]), lit(box(0.24, 0.05, 0.02, C.airGlow, 0, 0.72, 0.392), 2.2), box(wide, 0.08, 0.6, C.dark, 0, 0.04, 0)], x, z, ry);
/** Turn some parts around their own middle and set them down. */
export function spin(parts: Part[], x: number, z: number, ry: number): Part[] {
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

/** A weapon as part of the furniture: laid on its side or hung up. */
function gun(id: WeaponId, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Part[] {
  const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z);
  return plainParts(id).map(p => { p.shape.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...p.turn)).setPosition(...p.at).premultiply(m)); return { ...p, at: [0, 0, 0], turn: [0, 0, 0], round: undefined }; });
}
/** A short rod along x, for parts on a bench. */
const along = (r: number, long: number, x: number, y: number, z: number): Part => tube(r, r, long, 10, C.metal, x, y, z, 0, 0, PI / 2);
const slide = (p: Part): Part => ({ ...p, at: [p.at[0] - 0.15, p.at[1], p.at[2]] });
/** A stackable box of ammunition. */
const rounds = (x: number, y: number, z: number, ry: number, colour: string = C.frame): Part[] => spin([housing(0.5, 0.26, 0.32, 0.025, colour, 0, y + 0.13, 0), box(0.52, 0.05, 0.34, C.dark, 0, y + 0.24, 0), box(0.12, 0.08, 0.02, LOOK.accent, 0, y + 0.13, 0.165), box(0.2, 0.025, 0.04, C.metal, 0, y + 0.285, 0)], x, z, ry);

const interiors: Partial<Record<BuildingKind, (level: number) => Inside>> = {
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
  armory(level) {
    const store = lockers(3, 0, 0, 4), hook = (x: number, y: number): Part[] => [-0.14, 0.2].map(k => box(0.03, 0.05, 0.14, C.metal, x + k, y - 0.02, 0.12));
    // Each row of the rack shows what this armory is able to make.
    const rack = (row: number, id: WeaponId, on: boolean): Part[] => [box(3.5, 0.03, 0.05, C.frame, 1.75, 1.02 + row * 0.46, 0.09), lit(box(3.1, 0.02, 0.03, C.lamp, 1.7, 1.46 + row * 0.46, 0.1), 2.2), ...[0.62, 1.68, 2.74].flatMap(x => [...hook(x, 1.22 + row * 0.46), ...on ? gun(id, x, 1.22 + row * 0.46, 0.2, 0, PI / 2, 0) : [lit(box(0.5, 0.02, 0.01, C.airGlow, x + 0.1, 1.25 + row * 0.46, 0.075), 0.35)]]), lit(box(0.05, 0.3, 0.02, on ? C.statusOk : LOOK.accent, 3.42, 1.24 + row * 0.46, 0.09), 1.6)];
    return {
      floor: [
        // The weapon bench: a rifle in its vice, a scope on an arm, and trays of parts.
        housing(2.8, 0.1, 1, 0.03, C.hull, -2.35, 0.92, -2.27), ...[-3.45, -2.35, -1.25].map(x => housing(0.56, 0.86, 0.86, 0.04, C.band, x, 0.45, -2.3)), ...[-3.45, -2.35, -1.25].flatMap(x => [0.28, 0.56, 0.78].map(y => box(0.36, 0.03, 0.03, C.metal, x, y, -1.86))),
        box(1.5, 0.015, 0.6, C.tyre, -2.2, 0.978, -2.15), housing(0.12, 0.16, 0.16, 0.02, C.frame, -2.3, 1.05, -2.2), housing(0.12, 0.16, 0.16, 0.02, C.frame, -1.9, 1.05, -2.2), ...gun(level > 1 ? 'rifle' : 'shotgun', -2.32, 1.13, -2.2, 0, PI / 2, 0), ...gun('pistol', -1.45, 1, -1.98, 0, 0.7, PI / 2),
        ...[0, 1, 2, 3].map(i => along(0.018, 0.16 + i % 2 * 0.1, -3.2 + i * 0.09, 1, -2.0)), ...[0, 1, 2].map(i => box(0.16, 0.06, 0.2, i ? C.frame : LOOK.accent, -3.5 + i * 0.2, 1.0, -2.45)), ...spin(robot(0, 0, 0), -3.15, -2.45, 0.9).map(p => lift(p, 0.9)), housing(0.7, 0.44, 0.05, 0.02, C.dark, -1.35, 1.55, -2.6), lit(box(0.62, 0.36, 0.02, C.screen, -1.35, 1.55, -2.56), 0.7), lit(hoop(0.1, 0.008, LOOK.accent, -1.35, 1.55, -2.545, 0), 2), box(0.05, 0.4, 0.05, C.metal, -1.35, 1.15, -2.62),
        // Low drawers under the rack.
        housing(4.3, 0.78, 0.5, 0.04, C.band, 1.6, 0.4, -2.52), box(4.34, 0.05, 0.54, C.hull, 1.6, 0.81, -2.52), ...[0, 1, 2, 3, 4].flatMap(i => [0.22, 0.56].map(y => housing(0.78, 0.28, 0.04, 0.012, C.frame, -0.1 + i * 0.85, y, -2.26))), ...[0, 1, 2, 3, 4].flatMap(i => [0.22, 0.56].map(y => box(0.26, 0.03, 0.03, C.metal, -0.1 + i * 0.85, y + 0.07, -2.23))),
        // Ammunition along the left wall, on steel shelves.
        ...[-0.7, 0.95, 2.6].flatMap(z => [-3.7, -2.98].map(x => box(0.06, 1.7, 0.06, C.frame, x, 0.85, z))), ...[0.12, 0.7, 1.28].flatMap((y, k) => [box(0.8, 0.05, 3.4, C.dark, -3.34, y, 0.95), ...[-0.35, 0.25, 0.85, 1.6, 2.25].flatMap((z, i) => (i * 3 + k * 2) % 7 === 3 ? [] : [...rounds(-3.34, y + 0.025, z, PI / 2, (i + k) % 3 ? C.frame : C.hull), ...((i + k) % 2 && k < 2 ? rounds(-3.34, y + 0.29, z, PI / 2, C.band) : [])])]),
        ...spin(store.parts, 3.46, -0.15, -PI / 2),
        // Marks on the floor: where to stand, and a crate being filled.
        ...[1.15, 1.55].map(r => lit(hoop(r, 0.012, r > 1.2 ? LOOK.accent : C.airGlow, 0.4, 0.012, 0.6), 0.9)), ...[0, 1, 2, 3].map(i => box(i % 2 ? 0.5 : 0.04, 0.012, i % 2 ? 0.04 : 0.5, LOOK.accent, 0.4 + sin(i * PI / 2) * 1.35, 0.012, 0.6 + cos(i * PI / 2) * 1.35)), ...rounds(-1.7, 0, 2.3, 0.3), ...rounds(-1.65, 0.28, 2.32, 0.1, C.hull), ...rounds(-1.1, 0, 2.4, -0.2),
        ...level > 2 ? [housing(0.9, 0.5, 0.9, 0.06, C.dark, 2.9, 0.25, 2), ...gun('plasma', 2.82, 0.72, 1.86, 0.1, 0.4, 0), lit(hoop(0.4, 0.02, C.airGlow, 2.9, 0.52, 2), 2.4)] : [],
      ],
      decals: store.decals.map(d => { d.shape.rotateY(-PI / 2).translate(3.46, 0, -0.15); return d; }),
      back: [box(4.3, 1.75, 0.06, C.frame, 1.6, 1.86, 0.05), ...rack(0, 'shotgun', true).map(slide), ...rack(1, 'rifle', level > 1).map(slide), ...rack(2, 'plasma', level > 2).map(slide), lit(box(4.1, 0.05, 0.08, C.lamp, 1.6, 2.78, 0.14), 4), box(2.7, 0.9, 0.05, C.dark, -2.3, 2.1, 0.04), ...[0, 1, 2, 3, 4, 5].map(i => box(0.045, 0.36 - i % 3 * 0.07, 0.04, i % 2 ? C.metal : LOOK.accent, -3.4 + i * 0.22, 2.1, 0.1))],
      left: [box(2.4, 0.5, 0.05, C.dark, 0, 2.3, 0.05), lit(box(2.2, 0.06, 0.04, LOOK.accent, 0, 2.3, 0.1), 1.6)],
    };
  },
  depot(level) {
    const plan = planOf({ kind: 'depot', level })!, out = plan.room![1] - 4.5, bays = plan.bays!.map(b => b.x), left = (q: Part): Part => ({ ...q, at: [q.at[0] - out, q.at[1], q.at[2]] }), right = (q: Part): Part => ({ ...q, at: [q.at[0] + out, q.at[1], q.at[2]] }), at = (x: number) => (q: Part): Part => ({ ...q, at: [q.at[0] + x, q.at[1], q.at[2]] });
    const store = lockers(4, 0, 0), tyres = (x: number, z: number) => [0, 1].flatMap(k => [-0.5, 0.5].map(d => as([0, 0.9, 0, 0], tube(0.5, 0.5, 0.36, 24, C.tyre, x, 0.56 + k * 1.1, z + d * 1.02, 0, 0, PI / 2)))).concat([0, 1].flatMap(k => [-0.5, 0.5].map(d => tube(0.24, 0.24, 0.38, 16, C.metal, x, 0.56 + k * 1.1, z + d * 1.02, 0, 0, PI / 2))));
    return {
      floor: [
        // The bays: a lift plate, guide lines and a charging arm for each.
        ...bays.flatMap(x => [housing(4.3, 0.06, 7, 0.02, C.band, 0, 0.02, 0.1), ...[-1.45, 1.45].flatMap(x => [box(0.9, 0.03, 6.4, C.frame, x, 0.055, 0.1), ...Array.from({ length: 12 }, (_, i) => box(0.8, 0.02, 0.06, C.metal, x, 0.075, -2.8 + i * 0.53))]),
        ...[-2.3, 2.3].flatMap(x => Array.from({ length: 7 }, (_, i) => lit(box(0.08, 0.03, 0.5, i % 6 ? C.lamp : LOOK.accent, x, 0.04, -3 + i * 1.03), i % 6 ? 1.1 : 2.4))), box(3.4, 0.16, 0.18, LOOK.accent, 0, 0.12, -3.55), tube(0.14, 0.18, 1.3, 14, C.hull, 2.4, 0.65, -3.3), lit(tube(0.145, 0.145, 0.08, 14, C.statusOk, 2.4, 1.05, -3.3), 3), pipe(0.05, C.tyre, [2.4, 1.25, -3.3], [2.2, 1.7, -3.3], [1.9, 1.1, -3.1], [2, 0.3, -2.9], [2.3, 0.12, -2.6])].map(at(x))),
        ...[...spin(store.parts, -4.16, -2.1, PI / 2), ...chest(-4.05, 2.7, PI / 2, 1.2), ...[0.3, 1.1].map(z => limbShape(0.22, 0.8, z > 1 ? C.hull : LOOK.accent, -4.2, 0.66, z)), box(0.5, 0.08, 1.8, C.dark, -4.2, 0.04, 0.7), box(0.04, 0.06, 1.8, C.metal, -3.94, 0.7, 0.7)].map(left),
        ...[...desk(4.22, 1.4, -PI / 2, 1.8), ...tyres(4.08, -2.75), box(0.08, 2.4, 0.08, C.frame, 4.4, 1.2, -1.75), box(0.08, 2.4, 0.08, C.frame, 4.4, 1.2, -3.75), box(0.6, 0.06, 2.1, C.frame, 4.15, 0.04, -2.75), box(0.5, 0.05, 2.1, C.frame, 4.15, 1.14, -2.75)].map(right),
      ],
      decals: [...store.decals.map(d => { d.shape.rotateY(PI / 2).translate(-4.16 - out, 0, -2.1); return d; }), ...bays.map((x, i) => decal('0' + (i + 1), 1.7, 0.9, [x, 0.075, 2.9], -PI / 2, 0, C.paint))],
      back: [box(2.6, 1.5, 0.1, C.dark, 0, 2.4, 0.04), lit(box(2.4, 1.3, 0.02, C.screen, 0, 2.4, 0.1), 0.35), ...[0, 1, 2].map(i => lit(box(0.9 - i * 0.2, 0.06, 0.02, i ? C.airGlow : LOOK.accent, -0.6, 2.8 - i * 0.2, 0.12), 1.8)), lit(hoop(0.4, 0.02, C.airGlow, 0.6, 2.4, 0.12, 0), 1.8), pipe(0.09, C.metal, [-4.3 - out, 3.6, 0.1], [-2.5, 3.6, 0.12], [2.5, 3.6, 0.12], [4.3 + out, 3.6, 0.1])],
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
        ...chest(-3.8, 1.7, PI / 2, 1.5),
        // A quench tank under the pipe, with bars standing in the bright water.
        housing(1.35, 0.8, 1.15, 0.05, C.frame, 2.4, 0.41, -2.9), lit(box(1.12, 0.04, 0.92, C.airGlow, 2.4, 0.8, -2.9), 1.1), ...[-0.3, 0, 0.3].map(x => glow(box(0.1, 0.5, 0.14, HOT, 2.4 + x, 0.98, -2.75, 0.2), 0.9)), box(1.4, 0.07, 0.07, LOOK.accent, 2.4, 0.84, -2.33),
        // An anvil with a hammer and a bar still hot.
        tube(0.26, 0.3, 0.5, 14, C.dark, -0.4, 0.25, 0.6), housing(0.62, 0.2, 0.28, 0.04, C.metal, -0.4, 0.62, 0.6), box(0.3, 0.1, 0.16, C.metal, -0.78, 0.64, 0.6), glow(box(0.4, 0.05, 0.08, HOT, -0.36, 0.75, 0.6), 3), box(0.05, 0.04, 0.42, '#6b4a30', -0.16, 0.76, 0.72, 0, 0.5, 0), box(0.18, 0.1, 0.1, C.frame, -0.06, 0.79, 0.54, 0, 0.5, 0),
        // The control desk, facing into the room, and gas bottles in a cage.
        ...desk(-1, 2.55, PI, 2), ...[0.75, 1.15].flatMap((z, i) => [limbShape(0.17, 0.95, i ? LOOK.accent : C.hull, 3.95, 0.68, z + 0.75), tube(0.05, 0.05, 0.14, 8, C.metal, 3.95, 1.36, z + 0.75)]), box(0.5, 0.05, 1, C.dark, 3.92, 0.03, 1.7),
        // An overhead crane that carries the ladle from the furnace to the moulds.
        box(8.3, 0.16, 0.12, C.band, 0, 2.87, -0.75), box(8.3, 0.04, 0.16, C.frame, 0, 2.97, -0.75), ...[-4, 4].map(x => box(0.3, 0.05, 0.17, LOOK.accent, x, 2.975, -0.75)), housing(0.62, 0.3, 0.5, 0.05, C.hull, -1.3, 2.7, -0.75), ...[-0.12, 0.12].map(x => box(0.025, 0.75, 0.025, C.metal, -1.3 + x, 2.25, -0.75)), turned([[0, 1.32], [0.3, 1.32], [0.4, 1.9], [0.34, 1.9], [0.3, 1.8]], 24, C.dark, -1.3, 0, -0.75), glow(tube(0.32, 0.32, 0.03, 24, HOT, -1.3, 1.82, -0.75), 5), hoop(0.4, 0.04, C.metal, -1.3, 1.72, -0.75),
        // A channel of melt runs under a grate in the floor.
        glow(box(0.26, 0.012, 2.2, HOT, 1.3, 0.004, 0.4), 1.9), ...Array.from({ length: 12 }, (_, i) => box(0.4, 0.03, 0.05, C.dark, 1.3, 0.02, -0.62 + i * 0.185)), ...[1.02, 1.58].map(x => box(0.05, 0.03, 2.3, LOOK.accent, x, 0.02, 0.4)),
        // Slag buckets and a barrow of ore.
        ...[[2.75, -0.9], [2.85, -0.25]].flatMap(([x, z]) => [tube(0.26, 0.2, 0.42, 16, C.frame, x, 0.22, z), as([0, 0.95, 4, 0], tube(0.22, 0.22, 0.03, 14, '#4a2c24', x, 0.42, z))]),
      ],
      left: [box(2.2, 0.9, 0.05, C.dark, -0.6, 1.75, 0.05), ...Array.from({ length: 7 }, (_, i) => [box(0.04, 0.6 - (i % 3) * 0.1, 0.04, C.metal, -1.5 + i * 0.3, 1.78, 0.1), i % 2 ? box(0.18, 0.1, 0.08, C.frame, -1.5 + i * 0.3, 2.04, 0.1) : hoop(0.07, 0.018, C.metal, -1.5 + i * 0.3, 2.1, 0.1, 0)]).flat(), lit(box(2, 0.04, 0.07, C.lamp, -0.6, 2.28, 0.1), 3)],
      back: [pipe(0.24, C.metal, [-2.9, 3, 0.5], [-1.6, 3, 0.3], [0.6, 2.95, 0.3], [2.2, 2.95, 0.3], [2.6, 2.4, 0.25], [2.6, 0.2, 0.25]), ...[-1.4, 0.4, 1.8].map(x => box(0.09, 0.62, 0.5, C.dark, x, 2.95, 0.2)), box(1, 0.7, 0.06, C.dark, 2, 1.6, 0.06), lit(box(0.88, 0.58, 0.02, C.screen, 2, 1.6, 0.1), 0.5), ...[0, 1, 2].map(i => glow(box(0.14, 0.12 + i * 0.13, 0.02, HOT, 1.76 + i * 0.22, 1.42 + i * 0.065, 0.12), 1.6))],
    };
  },
  hydro(level) {
    const crate = (x: number, y: number, z: number, i: number, ry = 0): Part[] => spin([housing(0.62, 0.26, 0.42, 0.03, C.hull, 0, y + 0.13, 0), box(0.54, 0.02, 0.34, C.tyre, 0, y + 0.25, 0), ...[-0.17, 0, 0.17].flatMap(k => [-0.08, 0.09].map(d => as([0, 0.6, 0, 0.12], part(new T.SphereGeometry(0.085, 8, 6), [i % 3 ? C.leaf[(i + (d > 0 ? 1 : 0)) % 4] : C.fruit, k, y + 0.3, d]))))], x, z, ry);
    // A tool with a long handle, leaning on the rack. x: along the rack.
    const handle = (x: number, head: Part[]): Part[] => [strut([x, 0.12, 0.34], [x, 1.62, 0.1], 0.025, '#7a5a3c', 6), ...head];
    const tools = spin([
      housing(1.7, 0.1, 0.5, 0.03, C.dark, 0, 0.05, 0.16), box(1.7, 0.08, 0.06, C.frame, 0, 1.4, 0.06), ...[-0.8, 0.8].map(x => box(0.07, 1.75, 0.07, C.frame, x, 0.88, 0)),
      ...handle(-0.6, [box(0.24, 0.32, 0.035, C.metal, -0.6, 0.24, 0.33, -0.16), box(0.16, 0.035, 0.05, LOOK.accent, -0.6, 1.64, 0.09)]), // spade
      ...handle(-0.28, [box(0.36, 0.04, 0.05, C.metal, -0.28, 0.2, 0.33), ...[0, 1, 2, 3, 4].map(k => box(0.02, 0.12, 0.02, C.metal, -0.43 + k * 0.075, 0.13, 0.35))]), // rake
      ...handle(0.04, [box(0.2, 0.05, 0.16, C.metal, 0.04, 0.17, 0.4, 0.4)]), // hoe
      ...handle(0.34, [...[0, 1, 2].map(k => box(0.022, 0.3, 0.022, C.metal, 0.27 + k * 0.07, 0.24, 0.34, -0.16)), box(0.18, 0.03, 0.03, C.metal, 0.34, 0.38, 0.31)]), // fork
      hoop(0.2, 0.045, C.leaf[2], 0.62, 1.05, 0.12, 0), hoop(0.15, 0.045, C.leaf[2], 0.62, 1.05, 0.16, 0), // hose
    ], sin(0.62) * 4.9, cos(0.62) * 4.9, 0.62 + PI);
    const can = (x: number, z: number, ry: number): Part[] => spin([tube(0.13, 0.15, 0.26, 14, LOOK.accent, 0, 0.13, 0), strut([0.12, 0.08, 0], [0.32, 0.3, 0], 0.022, LOOK.accent, 6), tube(0.05, 0.03, 0.05, 8, C.metal, 0.33, 0.31, 0, 0, 0, -0.9), hoop(0.1, 0.016, C.dark, -0.05, 0.28, 0, 0)], x, z, ry);
    return {
      floor: [...garden(level),
        // By the door on one side: spades, rakes, a hoe and a hose, a barrow of soil and watering cans.
        ...tools, ...can(2.35, 3.2, 0.6), ...can(2.72, 2.95, 2),
        ...spin([housing(0.62, 0.28, 0.85, 0.05, LOOK.accent, 0, 0.5, 0, 0.08), box(0.5, 0.04, 0.72, C.tyre, 0, 0.64, 0, 0.08), as([0, 0.9, 0, 0], tube(0.17, 0.17, 0.09, 16, C.tyre, 0, 0.17, 0.5, 0, 0, PI / 2)), ...[-0.24, 0.24].flatMap(x => [strut([x, 0.42, 0.4], [x * 1.1, 0.62, -0.95], 0.022, C.metal, 6), box(0.04, 0.38, 0.04, C.frame, x, 0.2, -0.3)]), ...plant(0, 0.64, 0.1, 3, false, 0.8)], -3.15, 1.9, 2.3),
        // On the other side: a potting bench with seedlings under a lamp, and sacks of soil.
        ...spin([housing(1.9, 0.08, 0.66, 0.03, C.hull, 0, 0.86, 0), ...[-0.85, 0.85].map(x => box(0.07, 0.84, 0.6, C.frame, x, 0.42, 0)), box(1.7, 0.05, 0.56, C.metal, 0, 0.32, 0), ...Array.from({ length: 10 }, (_, i) => tube(0.065, 0.05, 0.1, 8, '#9a5638', -0.72 + (i % 5) * 0.2, 0.95, i > 4 ? 0.14 : -0.1)), ...Array.from({ length: 10 }, (_, i) => plant(-0.72 + (i % 5) * 0.2, 0.98, i > 4 ? 0.14 : -0.1, i * 2 + 1, true, 0.42)).flat(),
          ...[-0.85, 0.35].map(x => box(0.04, 0.85, 0.04, C.frame, x, 1.3, -0.28)), lit(box(1.2, 0.05, 0.12, C.grow, -0.25, 1.7, -0.2), 2.4), housing(0.42, 0.3, 0.05, 0.02, C.dark, 0.66, 1.1, 0, -0.35), lit(box(0.36, 0.24, 0.02, C.airGlow, 0.66, 1.105, 0.03, -0.35), 0.9), ...[0, 1, 2].map(i => housing(0.5, 0.17, 0.4, 0.07, i === 1 ? C.cloth : '#8a7c62', -0.5 + i * 0.5, 0.44, 0))], -sin(0.66) * 4.75, cos(0.66) * 4.75, PI - 0.66),
        // The harvest, crated and ready for the galley.
        ...[[0, 0], [0.7, 0], [0.32, 1]].flatMap(([x, k], i) => crate(3 + x * 0.35, k * 0.28 + 0.02, 1.7 + x, i, -1.05)),
        // Water runs in bright channels from the beds to the tree.
        ...[1.57, 3.14, 4.71].map(a => lit(box(0.07, 0.015, 2.6, C.airGlow, sin(a) * 2.7, 0.006, cos(a) * 2.7, 0, a, 0), 1)), ...[2.05, 3.3].map(k => sector([[k, 0.004], [k + 0.05, 0.004]].reverse() as [number, number][], 0, PI * 2, C.band))],
    };
  },
  medical(level) {
    const bed = (x: number, on: boolean): Part[] => [
      housing(0.95, 0.4, 2.2, 0.08, C.frame, x, 0.3, -1.45), housing(1.05, 0.16, 2.3, 0.05, C.hull, x, 0.56, -1.45), as([0, 0.9, 0, 0], housing(0.86, 0.1, 2.05, 0.05, '#dfe9ec', x, 0.67, -1.4)), as([0, 0.9, 0, 0], housing(0.6, 0.12, 0.36, 0.05, C.airGlow, x, 0.75, -2.2)), lit(box(1.07, 0.03, 2.2, C.airGlow, x, 0.46, -1.45), 1.5),
      // The scanner: a wide ring that rides along the bed on two rails.
      ...[-0.6, 0.6].map(k => box(0.06, 0.05, 2.3, C.metal, x + k, 0.1, -1.45)), hoop(0.72, 0.1, C.hull, x, 0.86, on ? -1.75 : -2.35, 0), lit(hoop(0.62, 0.02, on ? LOOK.accent : C.airGlow, x, 0.86, on ? -1.69 : -2.29, 0), 3), housing(0.4, 0.2, 0.26, 0.04, C.dark, x, 1.63, on ? -1.75 : -2.35),
      // A drip on a stand.
      tube(0.018, 0.018, 1.7, 6, C.metal, x - 0.66, 0.85, -0.75), tube(0.16, 0.18, 0.05, 12, C.dark, x - 0.66, 0.03, -0.75), as([0, 0.2, 0, 0.8], limbShape(0.07, 0.16, on ? C.statusOk : C.airGlow, x - 0.66, 1.58, -0.75)), pipe(0.01, C.paint, [x - 0.66, 1.45, -0.75], [x - 0.6, 0.95, -0.85], [x - 0.4, 0.75, -1])];
    const screen = (x: number, y: number, w: number, h: number): Part[] => [housing(w, h, 0.08, 0.03, C.dark, x, y, 0.08), lit(box(w * 0.9, h * 0.86, 0.02, C.screen, x, y, 0.13), 0.6), ...Array.from({ length: 11 }, (_, i) => lit(box(w * 0.07, 0.025 + (i === 4 ? h * 0.5 : i === 5 ? h * 0.26 : 0), 0.02, C.statusOk, x + (i - 5) * w * 0.078, y + 0.05, 0.145), 2)), lit(box(w * 0.5, 0.03, 0.02, LOOK.accent, x - w * 0.15, y - h * 0.3, 0.145), 2)];
    const pod: Part[] = [tube(0.55, 0.6, 0.16, 28, C.dark, 3.05, 0.08, 2), tube(0.6, 0.55, 0.16, 28, C.hull, 3.05, 2.3, 2), ...around(8, (_, x, z) => [tube(0.02, 0.02, 2.1, 6, C.metal, 3.05 + x * 0.52, 1.2, 2 + z * 0.52)]), lit(hoop(0.4, 0.03, C.airGlow, 3.05, 2.2, 2), 3), lit(hoop(0.5, 0.02, LOOK.accent, 3.05, 0.18, 2), 2)];
    return {
      floor: [...bed(-2.35, true), ...bed(2.35, level > 1),
        // Medicine and instruments along the back.
        housing(2.1, 0.9, 0.52, 0.04, C.hull, 0, 0.46, -2.42), box(2.14, 0.05, 0.56, C.metal, 0, 0.93, -2.42), ...[-0.68, 0, 0.68].flatMap(x => [box(0.6, 0.02, 0.03, C.dark, x, 0.64, -2.15), box(0.16, 0.03, 0.04, C.metal, x, 0.76, -2.14)]), ...Array.from({ length: 9 }, (_, i) => as([0, 0.3, 0, 0.3], tube(0.045, 0.045, 0.14 + (i % 3) * 0.05, 10, [C.airGlow, LOOK.accent, C.paint, C.statusOk][i % 4], -0.85 + i * 0.13, 1.05, -2.45 + (i % 2) * 0.12))), housing(0.4, 0.3, 0.3, 0.03, C.frame, 0.72, 1.1, -2.42), lit(box(0.3, 0.12, 0.02, C.airGlow, 0.72, 1.14, -2.26), 1),
        // The doctor's desk, a stool, and a shower that washes dust off a suit.
        ...desk(-3.1, 1.7, PI / 2, 1.4), tube(0.24, 0.26, 0.08, 18, C.band, -2.25, 0.56, 1.7), tube(0.04, 0.04, 0.5, 8, C.metal, -2.25, 0.28, 1.7), tube(0.22, 0.26, 0.05, 18, C.dark, -2.25, 0.03, 1.7), ...pod,
        ...[0, 1].map(k => lit(box(k ? 0.42 : 1.3, 0.012, k ? 1.3 : 0.42, LOOK.accent, 0, 0.006, 0.7), 0.7)), ...(level > 2 ? robot(0, -1.55, 0).map(p => p) : [])],
      back: [...screen(-2.35, 2.05, 1.3, 0.6), ...screen(2.35, 2.05, 1.3, 0.6), box(1.9, 0.75, 0.24, C.hull, 0, 1.95, 0.12), ...[-0.62, 0, 0.62].map(x => as([0, 0.15, 0, 0.25], box(0.54, 0.6, 0.02, C.airGlow, x, 1.95, 0.25)))],
      left: [box(1.5, 0.05, 0.3, C.hull, -0.9, 1.75, 0.15), ...[0, 1, 2, 3, 4].map(i => housing(0.2, 0.18, 0.2, 0.03, i % 2 ? C.hull : LOOK.accent, -1.4 + i * 0.26, 1.87, 0.16))],
    };
  },
  command(level) {
    // Consoles around the wall, and the table in the middle that shows the base.
    const p: Part[] = [turned([[0, 0], [1.25, 0], [1.2, 0.3], [0.95, 0.5], [0.95, 0.72], [1.3, 0.86], [1.34, 0.98], [1.18, 1], [0, 0.96]], 40, C.dark), lit(turned([[1.12, 1.005], [0, 1.0]], 40, C.screen), 0.7), hoop(1.26, 0.03, LOOK.accent, 0, 1, 0), ...[0.45, 0.8].map(r => lit(hoop(r, 0.012, C.airGlow, 0, 1.02, 0), 2)),
      // The little base standing in light on it: more of it with every level.
      ...Array.from({ length: 4 + level * 3 }, (_, i) => { const a = i * 2.4, r = 0.2 + (i * 0.37 % 0.65), h = 0.08 + (i * 5 % 7) * 0.03; return lit(box(0.13, h, 0.13, i % 4 === 1 ? LOOK.accent : C.airGlow, sin(a) * r, 1.02 + h / 2, cos(a) * r, 0, a, 0), 1.5); }), lit(tube(0.02, 0.05, 0.9, 10, C.airGlow, 0, 1.4, 0), 1.2), lit(hoop(0.34, 0.012, C.airGlow, 0, 1.75, 0), 2.4)];
    // The improvement terminal: a slot for materials and a panel, on the side of the door.
    p.push(housing(0.9, 0.5, 0.5, 0.05, C.hull, 0, 0.72, 1.32), box(0.6, 0.12, 0.06, C.dark, 0, 0.78, 1.58), lit(box(0.54, 0.04, 0.03, LOOK.accent, 0, 0.78, 1.61), 3), housing(0.95, 0.06, 0.42, 0.02, C.dark, 0, 1.02, 1.36, 0.3), lit(box(0.82, 0.02, 0.32, C.airGlow, 0, 1.05, 1.37, 0.3), 1));
    for (let i = 0; i < 7; i++) { const a = PI + (i - 3) * 0.62; p.push(...desk(sin(a) * 4.45, cos(a) * 4.45, a + PI, 1.5)); if (i % 2) p.push(...spin([tube(0.24, 0.24, 0.07, 14, C.dark, 0, 0.04, 0), tube(0.04, 0.04, 0.4, 8, C.metal, 0, 0.25, 0), housing(0.46, 0.1, 0.46, 0.04, C.frame, 0, 0.5, 0), housing(0.44, 0.6, 0.08, 0.04, C.hull, 0, 0.86, -0.22)], sin(a) * 3.35, cos(a) * 3.35, a)); }
    for (const s of [-1, 1]) p.push(...spin([housing(0.9, 2.1, 0.5, 0.05, C.frame, 0, 1.05, 0), ...Array.from({ length: 7 }, (_, i) => box(0.7, 0.18, 0.04, C.dark, 0, 0.35 + i * 0.25, 0.26)), ...Array.from({ length: 7 }, (_, i) => lit(box(0.05, 0.05, 0.02, i % 3 ? C.statusOk : LOOK.accent, -0.25 + (i * 3 % 5) * 0.12, 0.35 + i * 0.25, 0.285), 2.5))], s * sin(0.72) * 4.6, cos(0.72) * 4.6, PI + s * 0.72));
    p.push(sector([[2.32, 0.006], [2.24, 0.006]], 0, PI * 2, LOOK.accent), lit(sector([[3.62, 0.008], [3.56, 0.008]], 0, PI * 2, C.lamp), 0.9));
    return { floor: p };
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
export function makeRoom(kind: BuildingKind, level = 1): Room {
  const { room, high, door, floor, round } = planOf({ kind, level })!, [x0, x1, z0, z1] = room!, inside = interiors[kind]!(level), w = x1 - x0, d = z1 - z0, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, group = new T.Group(), walls: Room['walls'] = [];
  if (round) {
    // A round room: rings of plates, and the wall in sixteen pieces with one left out for the door.
    const R = round.wall, n = 16, half = PI / n, plates: Part[] = [turned([[0, -0.22], [R + 0.1, -0.22], [R + 0.1, -0.03], [0, -0.03]], 48, C.dark)];
    for (const [k, [a, b]] of [[0.1, 1.9], [1.94, 3.7], [3.74, R]].entries()) { const m = [6, 12, 20][k]; for (let i = 0; i < m; i++) plates.push(turned([[b, -0.03], [b, 0], [a, 0]], 3, (i * 3 + k) % 7 === 2 ? C.band : C.frame, 0, 0, 0, 0, (i + 0.02) / m * 2 * PI, 0, 0.96 / m * 2 * PI)); }
    const gap = door!.wide / 2 / R + 0.03;
    plates.push(sector([[R, 0.12], [R, 0.14], [R + WALL, 0.14], [R + WALL, -0.1]], gap, 2 * PI - gap, C.hull, 48), box(door!.wide, 0.1, 0.9, C.frame, door!.x, -0.05, R + 0.3));
    group.add(meshes(model([...plates, ...inside.floor], inside.decals)));
    for (let i = 0; i < n; i++) {
      if (i === 0) continue;
      const a = i * 2 * half, long = 2 * R * Math.tan(half) + 0.02, mesh = meshes(model(wall(long, high)));
      mesh.position.set(sin(a) * R, 0, cos(a) * R);
      mesh.rotation.y = a + PI;
      group.add(mesh);
      walls.push({ mesh, x: -sin(a), z: -cos(a) });
    }
    group.userData.floor = floor;
    return { group, walls, discard: () => discard(group) };
  }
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
