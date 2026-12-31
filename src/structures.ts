// The shape of every building, seen from outside. Rooms are in rooms.ts, floor plans in plans.ts, colours in look.ts.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BuildingKind } from './data.ts';
import { LOOK } from './look.ts';
import { lerp } from './maths.ts';
import { arch, around, as, ball, bent, box, decal, hoop, housing, limbShape, lit, model, part, pipe, tube, turned, type Decal, type Door, type Finish, type Model, type Part, type Rest, type Spot } from './models.ts';
import { garden } from './garden.ts';
import { ADDED, aerial, cooler } from './improved.ts';
import { collectorParts } from './collector.ts';
import { rigParts } from './rig.ts';
import { quarryParts } from './quarry.ts';
import { lampParts, searchlightParts, turretParts } from './posts.ts';
import { PLANS, planOf } from './plans.ts';

const { sin, cos, PI } = Math;
const C = LOOK.model;

/** A flat shape with crisp cut edges, pulled out along z. The points are [x, y] in order around it. */
export function prism(points: [number, number][], deep: number, edge: number, ...r: Rest): Part {
  const g = new T.ExtrudeGeometry(new T.Shape(points.map(p => new T.Vector2(...p))), { depth: deep - edge * 2, bevelEnabled: edge > 0, bevelSize: edge, bevelThickness: edge, bevelOffset: -edge, bevelSegments: 1 }).translate(0, 0, edge - deep / 2);
  g.deleteAttribute('uv');
  return part(toCreasedNormals(g, 0.3), r);
}
/** A straight bar between two places. */
export function strut(a: Spot, b: Spot, thick: number, colour: string, sides = 5): Part {
  const from = new T.Vector3(...a), way = new T.Vector3(...b).sub(from), long = way.length();
  const g = new T.CylinderGeometry(thick, thick, long, sides).translate(0, long / 2, 0).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), way.normalize()));
  return part(g.translate(...a), [colour]);
}
/** The outline of a hall and the same outline further in, joined into a shell that is open at the bottom. */
const shell = (outer: [number, number][], inner: [number, number][]): [number, number][] => [...outer, ...[...inner].reverse()];
/** An outline with the doorway cut out of its lower edge. Give the outline from bottom left, over the top, to bottom right. */
const gate = (outline: [number, number][], from: number, to: number, high: number): [number, number][] => { const y = outline[0][1]; return [...outline, [to, y], [to, high], [from, high], [from, y]]; };

/** A door leaf of ribbed sections, and the lit frame around its opening. */
function doorway(kind: BuildingKind, accent: string, sections: number, number: string, level = 1): { leaf: Door; frame: Part[]; decals: Decal[] } {
  const { door, floor } = planOf({ kind, level })!, { x, z, wide, high } = door!, step = high / sections, top = floor + high;
  const leaf = model(Array.from({ length: sections }, (_, i) => [
    box(wide, step - 0.04, 0.1, i % 2 ? C.frame : C.band, 0, -step * (i + 0.5), 0), box(wide, 0.05, 0.06, C.dark, 0, -step * (i + 1) + 0.01, 0),
    ...(i === 1 ? [lit(box(wide * 0.5, 0.05, 0.03, C.window, 0, -step * 1.5, 0.06), 1.6)] : []), ...(i === sections - 1 ? [box(wide, 0.09, 0.03, accent, 0, -step * (i + 0.78), 0.055)] : [])]).flat()).solid;
  return {
    leaf: { shape: leaf, at: [x, top, z - 0.02] },
    frame: [...[-1, 1].flatMap(s => [housing(0.26, high + 0.3, 0.44, 0.05, C.dark, x + s * (wide / 2 + 0.12), floor + high / 2 + 0.05, z + 0.12), lit(box(0.05, high * 0.82, 0.04, accent, x + s * (wide / 2 + 0.12), floor + high * 0.5, z + 0.35), 2.4)]),
      housing(wide + 0.5, 0.34, 0.5, 0.06, C.dark, x, top + 0.14, z + 0.14), lit(box(wide * 0.5, 0.07, 0.06, C.lamp, x, top + 0.02, z + 0.4), 5), prism([[0, 0.02], [1.1, 0.02], [0, floor]], wide, 0, C.band, x, 0, z + 0.16, 0, -PI / 2, 0)],
    decals: [decal(number, Math.min(0.9, wide * 0.3), 0.26, [x + wide * 0.32, top + 0.15, z + 0.395], 0, 0, C.paint)],
  };
}
/** Louvres on a wall: a dark hollow with slats. Faces +x when side is 1, -x when it is -1. */
const louvres = (x: number, y: number, z: number, wide: number, high: number, side: number): Part[] => [box(0.06, high, wide, C.dark, x, y, z), ...Array.from({ length: Math.round(high / 0.16) }, (_, i) => box(0.1, 0.05, wide - 0.1, C.metal, x + side * 0.04, y - high / 2 + 0.1 + i * 0.16, z, 0, 0, -side * 0.5))];

/** The dome's outline, [radius, height], from the wall to the top. It gets taller with every level. */
const domeCurve = (level: number, n = 7): [number, number][] => { const high = [4.5, 5.4, 6][level - 1]; return Array.from({ length: n + 1 }, (_, i) => { const a = i / n * (level === 3 ? 1.32 : PI / 2); return [cos(a) * 5.9, 1.2 + sin(a) * (high - 1.2)]; }); };
/** A round wall with a way in, from an outline of [radius, height]. half: half the angle left open at the door. */
const ringWall = (points: [number, number][], half: number, colour: string, sides = 44): Part => turned(points, sides, colour, 0, 0, 0, 0, half, 0, PI * 2 - half * 2);
/** The porch around a door in a round wall. */
const porch = (z: number, wide: number, high: number, deep: number): Part => prism(gate([[-wide / 2 - 0.55, 0.2], [-wide / 2 - 0.55, high], [-wide / 2 - 0.1, high + 0.6], [wide / 2 + 0.1, high + 0.6], [wide / 2 + 0.55, high], [wide / 2 + 0.55, 0.2]], -wide / 2, wide / 2, high), deep, 0.04, C.hull, 0, 0, z - deep / 2);

type Maker = (accent: string, level: 1 | 2 | 3) => Model;
const SHAPES: Record<BuildingKind, Maker> = {
  solar() {
    // A flower of twelve glass petals, tilted to the sun.
    const tilt = 0.52, high = 2.15, p = [
      turned([[0, 0], [1.15, 0], [1.1, 0.14], [0.62, 0.3], [0.34, 0.62], [0.2, 1.1], [0.17, high - 0.1], [0, high - 0.1]], 28, C.dark), ball(0.34, C.hull, 0, high - 0.12, 0),
      housing(0.95, 0.5, 0.7, 0.084, C.hull, 1.35, 0.26, -0.75), lit(box(0.3, 0.06, 0.05, C.statusOk, 1.35, 0.32, -0.4), 4), pipe(0.045, C.dark, [0.1, 0.5, -0.2], [0.55, 0.1, -0.7], [1.1, 0.22, -0.8])];
    const flat = (shape: T.Shape, depth: number, colour: string, up: number, turn: number, finish?: Finish): Part => {
      const g = new T.ExtrudeGeometry(shape, { depth, bevelSize: 0.03, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 6 }).rotateZ(turn).translate(0, 0, up).rotateX(tilt - PI / 2).translate(0, high, 0);
      return finish ? as(finish, part(g, [colour])) : part(g, [colour]);
    };
    const petal = (inner: number, outer: number, half: number) => {
      const o = new T.Shape(), s = (r: number, a: number): [number, number] => [sin(a) * r, cos(a) * r];
      o.moveTo(...s(inner, -half)); o.lineTo(...s(outer - 0.35, -half));
      o.bezierCurveTo(...s(outer, -half), ...s(outer + 0.05, -half * 0.5), ...s(outer + 0.06, 0));
      o.bezierCurveTo(...s(outer + 0.05, half * 0.5), ...s(outer, half), ...s(outer - 0.35, half));
      o.lineTo(...s(inner, half)); o.closePath();
      return o;
    };
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * PI * 2;
      p.push(flat(petal(0.5, 3.1, 0.236), 0.05, C.metal, 0.02, a), flat(petal(0.62, 3, 0.212), 0.03, C.solarCell, 0.08, a, [0.35, 0.34, 0, 0]));
    }
    const ringAt = (r: number, thick: number, up: number, colour: string) => part(new T.TorusGeometry(r, thick, 6, 48).translate(0, 0, up).rotateX(tilt - PI / 2).translate(0, high, 0), [colour]);
    p.push(ringAt(1.35, 0.022, 0.13, C.metal), ringAt(2.15, 0.022, 0.13, C.metal), part(new T.SphereGeometry(0.5, 24, 12).scale(1, 1, 0.45).translate(0, 0, 0.08).rotateX(tilt - PI / 2).translate(0, high, 0), [C.hull]), lit(ringAt(0.46, 0.03, 0.14, C.lamp), 1.6));
    return model(p, [], 0.5);
  },
  battery() {
    // Upright cells in a rack, like blades in a server.
    const p = [housing(3.9, 0.42, 2.6, 0.08, C.dark, 0, 0.14, 0), prism([[-1.95, 0.3], [-1.95, 1.7], [-1.6, 2.05], [1.6, 2.05], [1.95, 1.7], [1.95, 0.3]], 0.5, 0.05, C.frame, 0, 0, -0.92)];
    for (let i = 0; i < 5; i++) {
      const x = -1.44 + i * 0.72;
      p.push(prism([[-0.66, 0.34], [-0.66, 2.3], [0.42, 2.3], [0.8, 1.9], [0.8, 0.34]], 0.52, 0.035, C.hull, x, 0, 0.1, 0, -PI / 2, 0), box(0.36, 1.1, 0.05, C.dark, x, 1.12, 0.9), ...[0, 1, 2, 3].map(k => lit(box(0.24, 0.14, 0.03, C.statusOk, x, 0.74 + k * 0.23, 0.93), i === 4 && k > 1 ? 0.12 : 1.7)),
        ...[0, 1, 2].map(k => box(0.34, 0.12, 0.05, C.band, x, 2.33, -0.4 + k * 0.24)), pipe(0.045, C.metal, [x, 2.2, -0.5], [x, 2.36, -0.75], [x, 1.9, -1]));
    }
    p.push(box(3.6, 0.1, 0.12, C.band, 0, 0.42, 1.02), housing(0.5, 0.5, 0.4, 0.05, C.frame, 1.55, 0.55, 1.12), pipe(0.07, C.dark, [-1.9, 0.4, -0.9], [-2.05, 0.7, -0.4], [-2.02, 0.4, 0.5], [-1.8, 0.35, 0.9]));
    return model(p, [decal('@', 0.26, 0.4, [0, 1.98, 0.79], -0.78, 0, C.dark)], 0.7);
  },
  oxygen() {
    const p = [
      turned([[0, 0], [3.1, 0], [3.06, 0.2], [2.86, 0.38], [0, 0.4]], 48, C.dark), turned([[2.62, 0.395], [2.62, 0.42], [2.54, 0.42], [2.54, 0.395]], 48, C.metal),
      // The compressor, under a round cowl.
      turned([[0, 0.4], [1.3, 0.4], [1.34, 0.55], [1.3, 1.35], [1.16, 1.8], [0.82, 2.14], [0.5, 2.24], [0, 2.26]], 44, C.hull, -1.15, 0, 0.15), tube(1.355, 1.355, 0.14, 44, C.band, -1.15, 0.72, 0.15), lit(tube(1.33, 1.34, 0.07, 44, C.airGlow, -1.15, 1.3, 0.15), 2.4),
      tube(0.42, 0.5, 0.2, 24, C.dark, -1.15, 2.3, 0.15), hoop(0.38, 0.05, C.metal, -1.15, 2.41, 0.15), ...around(8, (a, x, z) => [as([0.7, 0.4, 0, 0], box(0.05, 0.05, 0.3, C.metal, -1.15 + x * 0.2, 2.41, 0.15 + z * 0.2, 0, a, 0))]),
      tube(0.1, 0.16, 3.2, 14, C.frame, 0.1, 2.1, -1.8), lit(tube(0.15, 0.15, 0.12, 14, C.airGlow, 0.1, 3.65, -1.8), 4)];
    for (const z of [-0.85, 1.05]) p.push(
      turned([[0, 0.6], [0.5, 0.66], [0.78, 0.95], [0.8, 1.1], [0.8, 2.75], [0.74, 3.12], [0.52, 3.46], [0.25, 3.62], [0, 3.66]], 36, C.hull, 1.35, 0, z), hoop(0.81, 0.045, C.frame, 1.35, 1.25, z), hoop(0.81, 0.045, C.frame, 1.35, 2.7, z),
      lit(tube(0.812, 0.812, 0.09, 36, C.airGlow, 1.35, 2.2, z), 1.8), ...around(4, (_a, x, k) => [limbShape(0.06, 0.5, C.frame, 1.35 + x * 0.6, 0.6, z + k * 0.6)], 0.8), pipe(0.085, C.metal, [1.35, 3.6, z], [0.9, 3.95, z * 0.8], [0, 3.5, z * 0.4], [-0.7, 2.7, 0.1], [-1.1, 2.3, 0.15]));
    return model(p, [bent('@HELIX', 1.5, 0.4, 1.35, [-1.15, 0.99, 0.15], -PI / 2), bent('@HELIX', 1.5, 0.4, 1.35, [-1.15, 0.99, 0.15], 0.2), ...[-0.85, 1.05].map(z => bent('O2', 0.66, 0.42, 0.81, [1.35, 1.7, z], PI / 2)), bent('O2', 0.66, 0.42, 0.81, [1.35, 1.7, 1.05], 0)], 1);
  },
  habitat() {
    const p = [
      turned([[0, 0.35], [4.55, 0.35], [4.7, 0.5], [4.55, 0.85], [4.2, 0.9], [4.25, 1], [4.15, 1.75], [4, 1.85], [4, 2.65], [4.1, 2.75], [3.95, 3.35], [3.2, 4.2], [2.1, 4.65], [1.9, 4.6], [1.9, 4.75], [0, 4.85]], 48, C.hull),
      turned([[4.02, 1.86], [4.05, 1.9], [4.05, 2.6], [4.02, 2.64]], 48, C.dark), turned([[4.06, 2.95], [4.1, 3], [4.02, 3.28], [3.96, 3.3]], 48, C.band), turned([[1.62, 4.7], [1.6, 4.88], [1.3, 4.98], [0, 5.06]], 40, C.hull), lit(turned([[1.72, 4.72], [1.74, 4.78], [1.6, 4.86], [1.56, 4.84]], 40, C.window), 2.6),
      // Airlock.
      arch(1.2, 2.7, 9, 2, [C.hull, 0, 0.3, 4.35], 0, 1, 0.12), arch(1.26, 2.77, 0.2, 0.3, [C.band, 0, 0.3, 5.05]), box(1.5, 1.95, 0.16, C.dark, 0, 1.4, 5.33), box(0.62, 1.75, 0.08, C.frame, -0.34, 1.35, 5.42), box(0.62, 1.75, 0.08, C.frame, 0.34, 1.35, 5.42), lit(box(1.3, 0.1, 0.1, C.window, 0, 2.48, 5.42), 5), lit(box(0.05, 1.6, 0.06, C.window, 0, 1.35, 5.44), 2), box(1.8, 0.22, 0.7, C.dark, 0, 0.25, 5.2),
      // Mast and dish.
      tube(0.05, 0.07, 1.6, 8, C.frame, 2.2, 5, -1.2), lit(ball(0.07, C.signal, 2.2, 5.85, -1.2), 6), turned([[0.08, 0], [0.5, 0.12], [0.85, 0.4], [0.8, 0.41], [0.06, 0.06]], 28, C.metal, -1.9, 4.95, -1.6, 0.5, 0, 0.4), tube(0.06, 0.08, 0.7, 8, C.frame, -1.9, 4.6, -1.6)];
    p.push(...around(16, (a, x, z, i) => i > 0 && i < 15 ? [lit(box(0.95, 0.4, 0.1, C.window, x * 4.03, 2.25, z * 4.03, 0, a, 0), i % 5 === 2 ? 0.25 : 2.3)] : []));
    p.push(...around(8, (a, x, z) => [box(0.22, 2.2, 0.35, C.frame, x * 4.12, 1.9, z * 4.12, 0, a, 0), tube(0.34, 0.42, 0.45, 14, C.dark, x * 4.3, 0.2, z * 4.3)], PI / 8));
    return model(p, [...[-1, 1].map(s => decal('HELIX', 1.3, 0.34, [s * 1.215, 1.3, 4.3], 0, s * PI / 2, C.dark)), decal('@', 0.9, 1.4, [0, 5.1, 0], -PI / 2, 0, C.dark), decal('HELIX', 0.9, 0.2, [0, 2.72, 5.37], 0, 0, C.dark)], 1.2);
  },
  medical(accent) {
    // A low ward with rounded shoulders: white shell, a band of cool light, and the cross in HELIX orange over the door.
    const outer: [number, number][] = [[-4.05, 0.25], [-4.1, 2.3], [-3.75, 3.05], [-2.9, 3.5], [2.9, 3.5], [3.75, 3.05], [4.1, 2.3], [4.05, 0.25]], inner: [number, number][] = [[-3.72, 0.25], [-3.75, 2.25], [-3.45, 2.85], [-2.75, 3.2], [2.75, 3.2], [3.45, 2.85], [3.75, 2.25], [3.72, 0.25]];
    const d = doorway('medical', accent, 4, '09'), cross = (x: number, y: number, z: number, size: number, flat = false): Part[] => [0, 1].map(k => lit(flat ? box(size * (k ? 0.32 : 1), 0.05, size * (k ? 1 : 0.32), accent, x, y, z) : box(size * (k ? 0.32 : 1), size * (k ? 1 : 0.32), 0.06, accent, x, y, z), 2.2));
    return { ...model([
      housing(8.5, 0.42, 6.3, 0.08, C.dark, 0, 0.08, 0), prism(shell(outer, inner), 5.2, 0.04, C.hull, 0, 0, 0), prism(outer, 0.24, 0.04, C.hull, 0, 0, -2.75), prism(gate(outer, -1.1, 1.1, 2.76), 0.26, 0.04, C.hull, 0, 0, 2.75), ...d.frame,
      // Ribs over the shell, the band of light along the sides, and the windows of the front.
      ...[-2.3, -0.75, 0.8].map(z => prism(shell(outer.map(([x, y]) => [x * 1.02, y + 0.07]), outer), 0.22, 0.02, C.band, 0, 0, z)),
      ...[-1, 1].flatMap(s => [box(0.1, 0.62, 5, C.dark, s * 4.07, 1.85, 0), ...[-1.5, 0.03, 1.7].map(z => lit(box(0.05, 0.4, 1.1, C.airGlow, s * 4.12, 1.85, z), 1.3)), box(0.12, 0.8, 5.2, C.band, s * 4.08, 0.7, 0), housing(1.6, 0.9, 0.12, 0.05, C.dark, s * 2.6, 1.9, 2.86), lit(box(1.35, 0.62, 0.05, C.airGlow, s * 2.6, 1.9, 2.92), 0.9), box(1.7, 0.7, 0.1, C.band, s * 2.6, 0.72, 2.87)]),
      housing(1.15, 1.15, 0.12, 0.05, C.dark, 2.6, 2.92, 2.88), ...cross(2.6, 2.92, 2.96, 0.8),
      // On the roof: a large cross to find from the air, air filters and tanks at the back.
      housing(2.2, 0.1, 2.2, 0.04, C.dark, 1.5, 3.54, -0.75), ...cross(1.5, 3.6, -0.75, 1.7, true), ...cooler(-1.9, 3.5, -1.5, 1.1, 1.1),
      ...[-0.5, 0.5].flatMap(k => [limbShape(0.32, 1.3, k > 0 ? C.hull : C.metal, -2.4 + k * 0.8, 1.2, -3.02), hoop(0.33, 0.03, k > 0 ? C.airGlow : accent, -2.4 + k * 0.8, 1.5, -3.02)]), pipe(0.07, C.metal, [-2, 2.1, -3.02], [-1.6, 2.6, -3.02], [-1.4, 3.3, -2.8], [-1.6, 3.6, -2]),
    ], [...d.decals, decal('@HELIX', 1.5, 0.39, [-2.6, 2.78, 2.885], 0, 0, C.dark), ...[-1, 1].map(s => decal('MEDICAL', 2, 0.44, [s * 4.1, 2.55, 0], 0, s * PI / 2, C.dark))], 0.7), door: d.leaf };
  },
  armory(accent) {
    // A bunker: walls that lean inwards, thick ribs of dark armour, a blast door, and the drones asleep in their hatches on the roof.
    const outer: [number, number][] = [[-4.55, 0.25], [-4.55, 0.85], [-4.15, 2.5], [-3.45, 3.6], [3.45, 3.6], [4.15, 2.5], [4.55, 0.85], [4.55, 0.25]], inner: [number, number][] = [[-3.92, 0.25], [-3.92, 2.6], [-3.4, 3.32], [3.4, 3.32], [3.92, 2.6], [3.92, 0.25]];
    const d = doorway('armory', accent, 3, '10'), grown = (by: number) => outer.map(([x, y]): [number, number] => [x + Math.sign(x) * by, y + by * (y > 1 ? 0.7 : 0)]);
    const hatch = (x: number, z: number): Part[] => [tube(0.72, 0.8, 0.16, 8, C.dark, x, 3.66, z, 0, PI / 8), tube(0.52, 0.52, 0.05, 24, C.tyre, x, 3.75, z), lit(hoop(0.56, 0.022, C.airGlow, x, 3.77, z), 1.8), tube(0.3, 0.34, 0.1, 20, C.hull, x, 3.8, z), hoop(0.33, 0.016, accent, x, 3.8, z)];
    return { ...model([
      housing(9.4, 0.42, 6.6, 0.08, C.dark, 0, 0.08, 0), prism(shell(outer, inner), 5.4, 0.05, C.hull, 0, 0, 0), prism(outer, 0.28, 0.05, C.hull, 0, 0, -2.84), prism(gate(outer, 0.5, 2.7, 2.86), 0.28, 0.05, C.hull, 0, 0, 2.84), ...d.frame,
      // Ribs of armour, and a dark skirt along the ground.
      ...[-2.5, -0.85, 0.85, 2.5].map(z => prism(shell(grown(0.16), outer), 0.46, 0.05, C.frame, 0, 0, z)), ...[-1, 1].flatMap(s => [prism([[-3.1, 0.2], [-3.1, 0.9], [-2.9, 1.12], [2.9, 1.12], [3.1, 0.9], [3.1, 0.2]], 0.16, 0.03, C.band, s * 4.6, 0, 0, 0, PI / 2, 0), ...[-1.67, 0, 1.67].flatMap(z => [box(0.1, 0.2, 0.9, C.dark, s * 4.2, 2.1, z, 0, 0, s * 0.24), lit(box(0.05, 0.07, 0.75, z ? C.window : accent, s * 4.25, 2.1, z, 0, 0, s * 0.24), 2)])]),
      // The front: a buttress on either side of the blast door, slits of light, and a sight as its sign.
      ...[0.18, 3.02].map(x => prism([[2.9, 0.2], [3.5, 0.2], [3.42, 1.3], [3.1, 3.35], [2.9, 3.35]], 0.3, 0.04, C.frame, x, 0, 0, 0, -PI / 2, 0)), prism([[-3.9, 0.35], [-3.9, 1.0], [-3.7, 1.25], [-0.5, 1.25], [-0.3, 1.0], [-0.3, 0.35]], 0.2, 0.04, C.band, 0, 0, 3.02), ...[0, 1, 2, 3, 4, 5].map(i => prism([[0, 0], [0.16, 0], [0.34, 0.34], [0.18, 0.34]], 0.03, 0, i % 2 ? C.dark : accent, -3.5 + i * 0.5, 0.62, 3.14)),
      housing(1.5, 1.5, 0.14, 0.06, C.dark, -2.1, 2.36, 3), lit(hoop(0.5, 0.035, accent, -2.1, 2.36, 3.09, 0), 2.6), ...[0, 1, 2, 3].map(i => lit(box(i % 2 ? 0.34 : 0.05, i % 2 ? 0.05 : 0.34, 0.04, accent, -2.1 + sin(i * PI / 2) * 0.5, 2.36 + cos(i * PI / 2) * 0.5, 3.09), 2.6)), lit(ball(0.05, C.lamp, -2.1, 2.36, 3.09), 3),
      // Roof: three hatches for the drones, an air unit, and a mast with a camera.
      housing(5.2, 0.12, 2.1, 0.04, C.band, -0.6, 3.62, 0.9), ...hatch(-2.4, 0.9), ...hatch(-0.6, 0.9), ...hatch(1.2, 0.9), ...cooler(2.5, 3.55, -1.6, 1.2, 1.1), housing(2.6, 0.4, 1.2, 0.08, C.frame, -1.6, 3.74, -1.7), ...louvres(-0.28, 3.74, -1.7, 1, 0.3, 1),
      // Behind: sealed tubes of powder and gas, well away from the door.
      ...[-2.4, -1.4, 1.6, 2.6].flatMap((x, i) => [limbShape(0.34, 1.2, i % 3 ? C.metal : C.hull, x, 1.2, -3.24), hoop(0.35, 0.03, i % 3 ? C.band : accent, x, 1.5, -3.24)]), pipe(0.07, C.metal, [-1.4, 2.1, -3.24], [-0.6, 2.7, -3.2], [0.6, 2.7, -3.2], [1.6, 2.1, -3.24]),
    ], [...d.decals, ...[-1, 1].map(s => decal('ARMORY', 1.8, 0.36, [s * 4.72, 0.68, 0], 0, s * PI / 2, C.paint)), decal('@HELIX', 1.15, 0.3, [-2.1, 1.46, 3], 0, 0, C.dark)], 0.7), door: d.leaf };
  },
  workshop(accent) {
    // A machine shop under a saw-tooth roof, with north-facing glass in every tooth.
    const lean = (x: number) => { const k = ((x + 3.63) / 2.42) % 1; return 3.86 - k * 0.96; };
    const outer: [number, number][] = [[-3.63, 0.25], [-3.63, 3.86], [-1.21, 2.9], [-1.21, 3.86], [1.21, 2.9], [1.21, 3.86], [3.63, 2.9], [3.63, 0.25]];
    const inner: [number, number][] = [[-3.4, 0.25], [-3.4, 3.4], [-1.4, 2.66], [1, 2.66], [1.4, 3.4], [3.4, 2.66], [3.4, 0.25]];
    const d = doorway('workshop', accent, 5, '03');
    const p = [housing(7.9, 0.42, 6.3, 0.08, C.dark, 0, 0.08, 0), prism(shell(outer, inner), 5.1, 0.03, C.hull, 0, 0, -0.1), prism(outer, 0.24, 0.03, C.hull, 0, 0, -2.66), prism(gate(outer, 0.6, 2.8, 2.86), 0.3, 0.03, C.hull, 0, 0, 2.62), ...d.frame];
    for (const x of [-3.63, -1.21, 1.21]) {
      p.push(box(0.1, 0.78, 4.9, C.dark, x - 0.02, 3.36, -0.02), lit(box(0.05, 0.6, 4.6, C.window, x - 0.06, 3.38, -0.02), 1.25), ...[-1.55, 0, 1.55].map(z => box(0.1, 0.8, 0.09, C.frame, x - 0.06, 3.38, z)));
      // Roof plates, each with a raised seam.
      const g = Math.atan2(0.96, 2.42);
      p.push(box(2.42, 0.08, 5.6, C.band, x + 1.25, 3.42, 0, 0, 0, -g), ...[-1.72, 0, 1.72].map(z => housing(2.2, 0.1, 1.6, 0.03, C.hull, x + 1.27, 3.48, z, 0, 0, -g)));
    }
    p.push(as([0.75, 0.16, 0, 0], box(1.8, 0.05, 1.3, C.solarCell, 2.4, 3.56, -1.72, 0, 0, -0.378)), as([0.75, 0.16, 0, 0], box(1.8, 0.05, 1.3, C.solarCell, 2.4, 3.56, 0, 0, 0, -0.378)));
    // Graphite footing, corner posts, a window on the front, ducts down the side.
    p.push(...[-1, 1].map(s => box(0.12, 0.85, 5.5, C.band, s * 3.66, 0.72, 0)), box(3.9, 0.85, 0.12, C.band, -1.6, 0.72, 2.8), box(7.2, 0.85, 0.12, C.band, 0, 0.72, -2.8), ...[-1, 1].flatMap(s => [-2.66, 2.66].map(z => housing(0.34, 2.75, 0.34, 0.05, C.frame, s * 3.56, 1.6, z))),
      housing(2.5, 0.95, 0.16, 0.05, C.dark, -1.75, 1.95, 2.78), lit(box(2.2, 0.62, 0.05, C.window, -1.75, 1.95, 2.87), 1.2), ...[-0.55, 0, 0.55].map(x => box(0.05, 0.66, 0.05, C.dark, -1.75 + x, 1.95, 2.9)),
      ...louvres(3.68, 1.9, -1.5, 1.3, 0.9, 1), pipe(0.13, C.metal, [3.8, 0.4, 0.4], [3.86, 1.6, 0.4], [3.84, 2.7, 0.4], [3.3, 3.25, 0.4]), pipe(0.09, C.metal, [3.8, 0.4, 0.8], [3.86, 1.4, 0.8], [3.84, 2.6, 0.8], [3.3, 3.2, 0.8]), ...[1.1, 2.1].map(y => box(0.2, 0.08, 0.8, C.dark, 3.8, y, 0.6)),
      // Dust extractor on the back tooth.
      tube(0.42, 0.42, 0.9, 20, C.hull, -2.3, 3.7, -1.72), tube(0.46, 0.46, 0.16, 20, C.band, -2.3, 3.95, -1.72), tube(0.3, 0.36, 0.2, 20, C.dark, -2.3, 4.22, -1.72), pipe(0.16, C.metal, [-2.3, 3.6, -1.8], [-2.3, 3.5, -2.7], [-2.3, 2.2, -3], [-2.3, 0.5, -2.98]),
      ...[0, 1, 2].map(i => limbShape(0.17, 1, i === 1 ? C.metal : C.hull, -3.2 + i * 0.38, 0.95, -3.05)));
    void lean;
    return { ...model(p, [...d.decals, decal('@HELIX', 1.7, 0.44, [-1.75, 2.72, 2.785], 0, 0, C.dark), ...[-1, 1].map(s => decal('HELIX', 1.7, 0.44, [s * 3.645, 2, 0.9 * -s - 0.2], 0, s * PI / 2, C.dark))], 1), door: d.leaf };
  },
  depot(accent, level) {
    // A wide armoured garage: leaning walls between heavy ribs, and one big door. It gets wider for every vehicle.
    const plan = planOf({ kind: 'depot', level })!, W = plan.room![1] + 0.45, D = plan.door!.wide / 2, roof = W - 1.25, shape = (o: number, foot: number): [number, number][] => [[-W - o, foot], [-W - o, 3.3 + o * 0.48], [-roof - o * 0.56, 5.15 + o], [roof + o * 0.56, 5.15 + o], [W + o, 3.3 + o * 0.48], [W + o, foot]];
    const outer = shape(0, 0.25), inner: [number, number][] = [[-W + 0.4, 0.25], [-W + 0.4, 3.2], [-roof + 0.2, 4.78], [roof - 0.2, 4.78], [W - 0.4, 3.2], [W - 0.4, 0.25]], rib = shape(0.25, 0.1), d = doorway('depot', accent, 6, '0' + level, level), bays = plan.bays!.map(b => b.x);
    const p = [housing(W * 2 + 0.7, 0.42, 9.3, 0.08, C.dark, 0, 0.08, 0), prism(shell(outer, inner), 8.1, 0.03, C.hull, 0, 0, -0.1), prism(outer, 0.26, 0.03, C.hull, 0, 0, -4.18), prism(gate(outer, -D - 0.2, D + 0.2, 4.72), 0.3, 0.03, C.hull, 0, 0, 4.12), ...d.frame];
    const slope = Math.atan2(1.85, 1.25), away: Spot = [W - 0.53, 4.3, 0];
    for (const z of [-4, -1.35, 1.35, 4]) p.push(prism(shell(rib, outer), 0.42, 0.05, C.band, 0, 0, z));
    for (const z of [-2.67, 0, 2.67]) for (const s of [-1, 1]) p.push(
      housing(0.1, 1.5, 1.9, 0.03, C.hull, s * (W + 0.02), 2.2, z), box(0.08, 0.7, 2, C.band, s * (W + 0.03), 0.72, z), as([0.75, 0.16, 0, 0], box(0.06, 1.7, 1.9, C.solarCell, s * (away[0] - 0.04), away[1], z, 0, 0, s * (PI / 2 - slope))), box(0.05, 0.04, 1.92, C.metal, s * (away[0]), away[1], z, 0, 0, s * (PI / 2 - slope)));
    // Roof: plates, a walkway and cooling over every bay, beacons at the corners.
    for (const [i, x] of bays.entries()) p.push(...[-2.67, 0, 2.67].map(z => housing(3.2, 0.12, 2, 0.04, C.hull, x - 1.5 + (i ? 0.4 : 0), 5.18, z)), box(1.1, 0.06, 7.4, C.frame, x + 1.2, 5.2, 0), ...[0.62, 1.78].map(k => box(0.05, 0.05, 7.4, C.metal, x + k, 5.42, 0)), ...[-3, 0, 3].flatMap(z => [0.62, 1.78].map(k => box(0.05, 0.3, 0.05, C.metal, x + k, 5.3, z))), ...(i === bays.length - 1 ? [-2.67, 0].flatMap(z => cooler(x + 2.6, 5.15, z, 1.05, 1.5)) : []),
      ...Array.from({ length: 5 }, (_, k) => box(0.6, 0.03, 0.28, k % 2 ? C.frame : accent, x - 1.9 + k * 0.95, 0.3, 4.5, 0, 0.5, 0)), ...(i ? [housing(0.3, 0.5, 0.36, 0.04, accent, x - 2.5, 4.5, 4.34)] : []));
    p.push(...[-1, 1].flatMap(s => [tube(0.09, 0.12, 0.3, 10, C.dark, s * (roof - 0.2), 5.5, 4), lit(tube(0.1, 0.1, 0.18, 10, accent, s * (roof - 0.2), 5.7, 4), 4), housing(0.5, 1.1, 0.24, 0.05, C.dark, s * (D + 1.1), 1.7, 4.32), lit(box(0.26, 0.5, 0.04, s < 0 ? C.statusOk : C.airGlow, s * (D + 1.1), 1.85, 4.45), 1.2), tube(0.12, 0.14, 1, 12, accent, s * (D + 0.75), 0.5, 4.9), lit(tube(0.125, 0.125, 0.08, 12, C.lamp, s * (D + 0.75), 0.92, 4.9), 2)]),
      pipe(0.1, C.metal, [-3.4, 0.4, -4.4], [-3.4, 2, -4.45], [-2.6, 3.4, -4.4], [-1.4, 3.6, -4.3]), pipe(0.1, C.metal, [-3.1, 0.4, -4.4], [-3.1, 1.8, -4.45], [-2.4, 3.1, -4.4], [-1.4, 3.3, -4.3]), housing(1.6, 1.5, 0.4, 0.06, C.frame, 2.2, 1.05, -4.42));
    return { ...model(p, [...d.decals, decal('@HELIX', 2.8, 0.74, [bays[0] - 1.5, 5.25, 0], -PI / 2, 0, C.dark), ...[-1, 1].map(s => decal('HELIX', 1.6, 0.42, [s * (W + 0.08), 2.3, 0], 0, s * PI / 2, C.dark))], 1.1), door: d.leaf };
  },
  pad(accent) {
    const p = [
      turned([[0, 0], [8, 0], [7.95, 0.2], [7.5, 0.48], [0, 0.5]], 64, C.dark), turned([[6.9, 0.49], [6.9, 0.53], [6.6, 0.53], [6.6, 0.49]], 64, C.metal), turned([[4.4, 0.49], [4.4, 0.52], [4.25, 0.52], [4.25, 0.49]], 64, accent),
      box(0.6, 0.05, 4.4, C.hull, -1.4, 0.52, 0), box(0.6, 0.05, 4.4, C.hull, 1.4, 0.52, 0), box(2.3, 0.05, 0.6, C.hull, 0, 0.52, 0)];
    p.push(...around(24, (a, x, z, i) => [i % 3 ? lit(box(0.32, 0.06, 0.12, accent, x * 5.7, 0.53, z * 5.7, 0, a, 0), 2.6) : box(0.5, 0.03, 1.1, C.hull, x * 5.7, 0.52, z * 5.7, 0, a, 0)]));
    p.push(...around(8, (a, x, z) => [box(0.6, 0.45, 0.5, C.frame, x * 7.35, 0.65, z * 7.35, 0, a, 0), lit(box(0.36, 0.16, 0.3, C.lamp, x * 7.3, 0.95, z * 7.3, 0, a, 0), 4.5)], PI / 8));
    return model(p, [], 0.4);
  },
  foundry(accent) {
    // Heavy industry: a tall furnace bay with glowing vents beside a lower casting hall, and a stack.
    const outer: [number, number][] = [[-4.5, 0.25], [-4.5, 4.5], [-3.9, 5.2], [-1.2, 5.2], [-0.5, 4.3], [-0.5, 3.75], [4.1, 3.35], [4.5, 2.9], [4.5, 0.25]];
    const inner: [number, number][] = [[-4.25, 0.25], [-4.25, 4.3], [-3.7, 4.9], [-1.4, 4.9], [-0.8, 4], [-0.8, 3.45], [3.9, 3.05], [4.25, 2.7], [4.25, 0.25]], d = doorway('foundry', accent, 5, '05');
    const p = [housing(9.4, 0.42, 7.5, 0.08, C.dark, 0, 0.08, -0.1), prism(shell(outer, inner), 6.6, 0.04, C.hull, 0, 0, -0.35), prism(outer, 0.26, 0.04, C.hull, 0, 0, -3.72), prism(gate(outer, 0.6, 3, 2.86), 0.32, 0.04, C.hull, 0, 0, 3.08), ...d.frame];
    // Armour bands over the furnace bay, and slits where the heat shows.
    for (const z of [-3.4, -1.2, 1, 2.9]) p.push(prism([[-4.72, 0.2], [-4.72, 4.58], [-4, 5.4], [-1.1, 5.4], [-0.3, 4.4], [-0.3, 3.6], [-0.62, 3.6], [-0.62, 4.2], [-1.3, 5.1], [-3.8, 5.1], [-4.42, 4.4], [-4.42, 0.2]], 0.34, 0.04, C.band, 0, 0, z));
    for (const z of [-2.3, -0.1, 1.95]) p.push(box(0.1, 0.62, 1.5, C.dark, -4.5, 3.6, z), ...[0, 1, 2].map(i => lit(box(0.05, 0.07, 1.4, C.hot, -4.56, 3.42 + i * 0.18, z), 3.2)), box(1.8, 0.1, 1.5, C.dark, -2.55, 5.22, z), ...[0, 1, 2, 3].map(i => lit(box(0.09, 0.05, 1.3, C.hot, -3.2 + i * 0.42, 5.28, z), 1.9)), housing(0.1, 1.5, 1.6, 0.03, C.hull, -4.52, 2.1, z));
    p.push(tube(0.72, 0.9, 1, 24, C.band, -3, 5.4, -2.6), tube(0.5, 0.62, 1.7, 24, C.hull, -3, 6.2, -2.6), ...[5.75, 6.35].map(y => tube(0.66, 0.66, 0.1, 24, C.dark, -3, y, -2.6)), tube(0.56, 0.5, 0.2, 24, C.dark, -3, 7, -2.6), lit(tube(0.4, 0.4, 0.06, 20, C.hot, -3, 7.09, -2.6), 2.5), pipe(0.24, C.metal, [-2.4, 5.4, -2.6], [-1.4, 5.9, -2.7], [-0.4, 4.8, -2.8], [0.4, 3.4, -2.9]),
      // Casting hall: roof plates, cooler, side pipes.
      ...[-2.4, -0.3, 1.8].map(z => housing(4.2, 0.12, 1.9, 0.04, C.hull, 1.85, 3.63, z, 0, 0, -0.087)), housing(1.4, 0.6, 1.4, 0.06, C.frame, 2.6, 3.85, -2.2), ...[-0.35, 0.35].map(z => tube(0.27, 0.27, 0.1, 16, C.dark, 2.6, 4.18, -2.2 + z)), ...louvres(4.55, 1.9, -2, 1.5, 1, 1),
      // Ore goes in from a hopper outside, up a covered belt.
      prism([[-0.75, 1.5], [0.75, 1.5], [0.35, 0.7], [-0.35, 0.7]], 1.5, 0.04, C.hull, 5.05, 0, 0.6), box(1.3, 0.06, 1.3, C.dark, 5.05, 1.5, 0.6), ...[-0.5, 0.5].flatMap(x => [-0.5, 0.5].map(z => box(0.1, 0.7, 0.1, C.frame, 5.05 + x, 0.35, 0.6 + z))), ...Array.from({ length: 6 }, (_, i) => as([0, 0.95, 4, 0], ball(0.24 + (i % 3) * 0.05, '#3a2622', 4.75 + (i % 3) * 0.32, 1.52, 0.3 + (i >> 1) * 0.3))), housing(0.6, 0.6, 2.6, 0.05, C.band, 4.85, 1.9, -0.9, 0.5), box(3.6, 0.9, 0.12, C.band, -2.3, 0.72, 3.26),
      housing(2.2, 1.5, 0.14, 0.05, C.dark, -2.5, 2.4, 3.24), ...[0, 1, 2, 3].map(i => lit(box(1.9, 0.13, 0.05, C.hot, -2.5, 1.98 + i * 0.28, 3.32), 1.5)));
    return { ...model(p, [...d.decals, decal('@HELIX', 1.8, 0.47, [-2.5, 3.6, 3.25], 0, 0, C.dark), decal('@HELIX', 2.4, 0.63, [1.6, 3.72, -0.3], -PI / 2, 0, C.dark)], 1.3), door: d.leaf };
  },
  hydro(accent, level) {
    // A glass dome on a low white wall, green inside.
    const d = doorway('hydro', accent, 5, '07'), curve = domeCurve(level), top = curve[curve.length - 1], open = 0.27;
    const p = [turned([[0, 0], [6.35, 0], [6.35, 0.16], [6.2, 0.3], [0, 0.3]], 48, C.dark), ringWall([[5.7, 0.3], [6.06, 0.3], [6.06, 1.05], [5.98, 1.2], [5.7, 1.2]], open, C.hull), ringWall([[6.07, 0.34], [6.12, 0.38], [6.12, 0.66], [6.07, 0.7]], open, C.band), lit(ringWall([[6.065, 1], [6.05, 1.06]], open, C.grow), 1.2),
      ...garden(level, true).map(q => ({ ...q, at: [q.at[0], q.at[1] + 0.3, q.at[2]] as Spot })), porch(5.98, 2.2, 2.72, 0.7), ...d.frame];
    // Ribs from the wall to the top, and rings across them.
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) * PI / 6; curve.forEach(([r, y], k) => { if (k) p.push(strut([sin(a) * curve[k - 1][0], curve[k - 1][1], cos(a) * curve[k - 1][0]], [sin(a) * r, y, cos(a) * r], i % 3 === 1 ? 0.085 : 0.05, i % 3 === 1 ? C.hull : C.metal, 5)); }); }
    for (const k of [2, 4]) p.push(part(new T.TorusGeometry(curve[k][0], 0.05, 5, 48), [C.metal, 0, curve[k][1], 0, PI / 2]));
    // The crown: a vent on the first two, a lantern with light in it on the third.
    if (level < 3) p.push(turned([[0, top[1] - 0.06], [1.1, top[1] - 0.12], [1.12, top[1] + 0.06], [0.9, top[1] + 0.24], [0, top[1] + 0.3]], 28, C.hull), hoop(0.62, 0.05, C.dark, 0, top[1] + 0.28, 0));
    else p.push(...around(8, (_, x, z) => [strut([x * top[0], top[1], z * top[0]], [x * 1.3, top[1] + 1.1, z * 1.3], 0.05, C.hull, 5)]), hoop(1.47, 0.09, C.hull, 0, top[1], 0), turned([[0, top[1] + 1.05], [1.5, top[1] + 1.02], [1.52, top[1] + 1.14], [0.8, top[1] + 1.5], [0, top[1] + 1.6]], 28, C.hull), lit(hoop(1.1, 0.06, C.grow, 0, top[1] + 1, 0), 2.4), lit(ball(0.08, C.signal, 0, top[1] + 1.7, 0), 5));
    // Water tanks and pumps at the back, one more pair with every level.
    for (let i = 0; i < level * 2; i++) { const a = PI + (i % 2 ? 1 : -1) * (0.17 + (i >> 1) * 0.3), x = sin(a) * 6.2, z = cos(a) * 6.2; p.push(turned([[0, 0.1], [0.42, 0.1], [0.45, 0.25], [0.45, 1.5], [0.34, 1.75], [0, 1.82]], 18, C.hull, x, 0, z), tube(0.465, 0.465, 0.1, 18, C.band, x, 0.6, z), lit(tube(0.462, 0.462, 0.06, 18, C.airGlow, x, 1.2, z), 1.8)); }
    const pane = turned([[5.92, 1.18], ...curve.slice(1)], 48, C.hull);
    return { ...model(p, [...d.decals, bent('@HELIX', 1.9, 0.5, 6.07, [0, 0.86, 0], 0.72), bent('@HELIX', 1.9, 0.5, 6.07, [0, 0.86, 0], -0.72)], 0.8), door: d.leaf, glass: pane.shape };
  },
  command(accent, level) {
    // The heart of the base: a round hall with a bridge above it. Each level adds a deck.
    const d = doorway('command', accent, 5, '00'), open = 0.3, p = [
      turned([[0, 0], [6, 0], [6, 0.2], [5.8, 0.4], [0, 0.4]], 48, C.dark),
      ringWall([[5.1, 0.4], [5.55, 0.4], [5.62, 1.2], [5.36, 3.1], [5.1, 3.1]], open, C.hull), turned([[5.05, 3.08], [5.5, 3.02], [5.56, 3.2], [5.2, 3.5], [3.6, 3.95], [0, 4]], 48, C.hull), ringWall([[5.6, 0.42], [5.68, 0.46], [5.7, 1], [5.64, 1.05]], open, C.band), porch(5.6, 2.2, 2.82, 0.8), ...d.frame,
      lit(ringWall([[5.52, 1.98], [5.47, 2.32]], 0.42, C.window, 44), 1.5), ...around(16, (a, x, z, i) => i ? [box(0.16, 2.7, 0.3, C.frame, x * 5.52, 1.75, z * 5.52, 0.12, a, 0)] : []),
      ...around(4, (a, x, z) => [housing(1.5, 0.5, 0.9, 0.06, C.band, x * 4.5, 3.72, z * 4.5, 0.2, a, 0), box(1.1, 0.05, 0.05, C.dark, x * 4.72, 3.96, z * 4.72, 0.2, a, 0)], PI / 4)];
    const deck = (y: number, r: number): Part[] => [turned([[0, y - 0.1], [r * 0.86, y - 0.1], [r, y + 0.35], [r, y + 0.5]], 40, C.band), turned([[r * 0.98, y + 0.5], [r * 1.05, y + 1.25]], 40, C.solarCell), ...around(12, (_, x, z) => [strut([x * r * 0.99, y + 0.45, z * r * 0.99], [x * r * 1.07, y + 1.28, z * r * 1.07], 0.045, C.hull, 5)]), lit(turned([[r * 0.96, y + 0.42], [r * 1.02, y + 0.5]], 40, C.window), 2), turned([[r * 1.04, y + 1.24], [r * 1.14, y + 1.3], [r * 1.1, y + 1.5], [r * 0.7, y + 1.75], [0, y + 1.8]], 40, C.hull)];
    p.push(...deck(3.9, 2.9));
    if (level > 1) p.push(...deck(5.75, 2.15), ...[-1, 1].flatMap(s => [strut([s * 4.3, 3.7, -1.4], [s * 2.2, 5.9, -0.6], 0.09, C.hull, 8), ...cooler(s * 2.1, 3.98, -3.4, 0.9, 1)]));
    if (level > 2) p.push(...deck(7.6, 1.45), ...around(3, (_, x, z) => [strut([x * 0.9, 9.35, z * 0.9], [x * 0.12, 11.4, z * 0.12], 0.05, C.metal, 5)]), hoop(0.75, 0.07, accent, 0, 9.75, 0), lit(hoop(0.5, 0.05, C.airGlow, 0, 10.3, 0), 3));
    // On the roof: a radar bar, or the spire of the last level.
    const roof = [5.7, 7.55, 9.4][level - 1];
    p.push(...(level < 3 ? [tube(0.12, 0.2, 0.7, 14, C.frame, 0, roof + 0.3, 0), housing(2.1, 0.34, 0.2, 0.05, C.hull, 0, roof + 0.8, 0, -0.12, 0.6, 0)] : []), ...aerial(level < 3 ? 1.1 : 0, level < 3 ? roof - 0.15 : 11.2, level < 3 ? -0.7 : 0, 1.7));
    return { ...model(p, [...d.decals, decal('@HELIX', 1.7, 0.44, [0, 3.14, 5.63], 0, 0, C.dark), decal('@', 0.9, 1.4, [0, 3.72, 4.45], -1.35, 0, C.dark)], 1), door: d.leaf };
  },
  reactor(accent, level) {
    // A containment dome behind a ring wall, with one cooling tower for each level.
    const p = [turned([[0, 0], [6, 0], [6, 0.2], [5.8, 0.36], [0, 0.36]], 48, C.dark),
      turned([[0, 0.3], [2.85, 0.3], [2.9, 0.5], [2.9, 2.9], [2.78, 3.6], [2.3, 4.5], [1.5, 5.15], [0.7, 5.42], [0, 5.46]], 44, C.hull, 0, 0, 0.9), ...[0.8, 2.75].map(y => tube(2.98, 2.98, 0.26, 44, C.band, 0, y, 0.9)), lit(tube(2.93, 2.93, 0.16, 44, C.airGlow, 0, 1.85, 0.9), 2.6), ...around(8, (a, x, z) => [box(0.3, 2.9, 0.3, C.frame, x * 2.95, 1.75, 0.9 + z * 2.95, 0, a, 0), strut([x * 2.95, 3.1, 0.9 + z * 2.95], [x * 1.5, 5.12, 0.9 + z * 1.5], 0.09, C.frame, 6)], PI / 8), tube(0.75, 0.8, 0.3, 24, C.dark, 0, 5.5, 0.9), lit(hoop(0.62, 0.06, C.signal, 0, 5.68, 0.9), 3),
      // Control room in front, with a hazard stripe.
      housing(3.2, 1.9, 1.5, 0.08, C.hull, 0, 1.25, 4.7), box(3.24, 0.4, 1.54, C.band, 0, 0.55, 4.7), box(1, 1.6, 0.1, C.dark, 0, 1.1, 5.46), lit(box(0.8, 0.08, 0.05, C.lamp, 0, 1.98, 5.5), 4), ...[-1.05, 1.05].map(x => lit(box(0.7, 0.45, 0.05, C.airGlow, x, 1.45, 5.47), 1)), ...Array.from({ length: 8 }, (_, i) => box(0.36, 0.05, 0.3, i % 2 ? C.dark : accent, -1.4 + i * 0.4, 0.37, 5.65, 0, 0.5, 0))];
    const towers: [number, number, number][] = [[-3.7, -3.1, 1], [3.7, -3.1, 1], [0, -4.1, 1.15]];
    for (const [x, z, k] of towers.slice(0, level)) p.push(turned([[1.62 * k, 0.3], [1.5 * k, 1.2], [1.12 * k, 3.4 * k], [1.02 * k, 4.6 * k], [1.12 * k, 6 * k], [1.2 * k, 6.7 * k], [1.08 * k, 6.7 * k], [0.94 * k, 4.7 * k]], 32, C.hull, x, 0, z), ...[1.3, 6.1].map(y => { const r = y < 2 ? 1.52 : 1.16; return tube(r * k, r * k, 0.24, 32, C.band, x, y * (y < 2 ? 1 : k), z); }), lit(tube(0.95 * k, 0.95 * k, 0.05, 24, C.airGlow, x, 5.6 * k, z), 0.9), lit(ball(0.08, C.signal, x + 1.15 * k, 6.85 * k, z), 5), pipe(0.24, C.metal, [x, 0.8, z], [x * 0.8, 0.95, z * 0.6], [x * 0.55, 1.1, -0.6], [x * 0.4, 1.2, 0.4]));
    for (let i = 1; i < level; i++) p.push(tube(3.02, 3.02, 0.12, 44, accent, 0, 3.05 + i * 0.22, 0.9));
    if (level > 1) p.push(...[-1, 1].flatMap(s => cooler(s * 4.3, 0.36, 2.2, 1.3, 1.5)));
    return model(p, [bent('@HELIX', 2, 0.52, 2.915, [0, 2.3, 0.9], PI / 2), bent('@HELIX', 2, 0.52, 2.915, [0, 2.3, 0.9], -PI / 2), decal('HELIX', 1.2, 0.3, [0, 2.1, 5.46], 0, 0, C.dark)], 0.9);
  },
  rig(accent, level) { const r = rigParts(accent, level); return model(r.parts, r.decals, 0.7); },
  collector(accent, level) { const c = collectorParts(accent, level); return { ...model(c.parts, c.decals, 0.7), glass: model(c.glass).solid }; },
  well(accent, level) { const c = collectorParts(accent, level); return { ...model(c.parts, c.decals, 0.7), glass: model(c.glass).solid }; },
  quarry(accent, level) { const q = quarryParts(accent, level); return model(q.parts, q.decals, 0.7); },
  comms(accent) {
    // A slim lattice mast on three legs with a great dish, and a small cabin at its foot.
    const p: Part[] = [turned([[0, 0], [4.7, 0], [4.6, 0.24], [4.3, 0.36], [0, 0.38]], 6, C.dark, 0, 0, 0), turned([[0, 0.3], [2.3, 0.3], [2.2, 0.7], [0, 0.75]], 6, C.band, 0, 0, -0.6)];
    const leg = (i: number, y: number): Spot => { const a = i * PI * 2 / 3 + PI, r = lerp(1.75, 0.24, (y - 0.7) / 12); return [sin(a) * r, y, cos(a) * r - 0.6]; }, floors = [0.7, 3.1, 5.3, 7.3, 9.1, 10.7, 12.2];
    for (let i = 0; i < 3; i++) {
      p.push(strut(leg(i, 0.5), leg(i, 12.7), 0.095, C.hull, 6));
      floors.forEach((y, k) => { if (k) p.push(strut(leg(i, y), leg(i + 1, y), 0.045, C.metal, 4)); if (k < floors.length - 1) p.push(strut(leg(i + k % 2, y), leg(i + 1 - k % 2, floors[k + 1]), 0.035, C.metal, 4)); });
      p.push(housing(0.5, 0.5, 0.5, 0.06, C.frame, ...leg(i, 0.7)));
    }
    // The dish turns on a yoke two thirds of the way up.
    const dish = (r: number, x: number, y: number, z: number, lean: number, face: number): Part[] => {
      const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(lean, face, 0, 'YXZ')).setPosition(x, y, z), put = (q: Part): Part => { q.shape.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...q.turn)).setPosition(...q.at).premultiply(m)); return { ...q, at: [0, 0, 0], turn: [0, 0, 0], round: undefined }; };
      const cup = Array.from({ length: 7 }, (_, i): [number, number] => [r * (0.12 + 0.88 * i / 6), r * 0.32 * (i / 6) ** 2]), rear = cup.map(([a, b]): [number, number] => [a, b - 0.09]).reverse();
      return [turned([...cup, ...rear], 32, C.hull), turned([[0, -0.42], [r * 0.24, -0.4], [r * 0.26, 0], [0, 0.03]], 20, C.band), ...[0, 1, 2].map(i => strut([sin(i * 2.09) * r * 0.86, r * 0.24, cos(i * 2.09) * r * 0.86], [0, r * 0.62, 0], 0.03, C.metal, 4)), tube(0.09, 0.14, 0.3, 12, C.dark, 0, r * 0.62, 0), lit(ball(0.06, accent, 0, r * 0.62 + 0.18, 0), 4), ...around(8, (a, sx, cz) => [box(0.05, 0.06, r * 0.5, C.metal, sx * r * 0.5, r * 0.07 - 0.12, cz * r * 0.5, -0.18, a, 0)])].map(put);
    };
    p.push(housing(0.8, 0.9, 0.8, 0.06, C.band, 0, 8.2, -0.6), housing(0.4, 0.4, 0.9, 0.05, C.frame, 0, 8.4, 0), ...dish(2.35, 0, 8.6, 0.7, 0.95, 0), ...dish(0.75, -0.75, 5.5, -1, 1.2, -2.2), ...dish(0.6, 0.85, 10.8, -0.75, 1.3, 1.7),
      tube(0.05, 0.09, 1.3, 8, C.metal, 0, 13.3, -0.6), lit(ball(0.12, C.signal, 0, 13.95, -0.6), 7), ...[5.3, 9.1].map(y => lit(ball(0.075, C.signal, ...leg(0, y)), 5)),
      // Cabin with a console under a small roof.
      prism([[-1.25, 0.3], [-1.25, 2.1], [-0.9, 2.5], [1.25, 2.5], [1.25, 0.3]], 2.2, 0.05, C.hull, 2.75, 0, 0.9), box(0.06, 0.7, 1.5, C.dark, 1.47, 1.55, 0.9), lit(box(0.04, 0.5, 1.3, C.airGlow, 1.44, 1.55, 0.9), 0.8), housing(2.6, 0.5, 2.3, 0.05, C.band, 2.75, 0.5, 0.9), housing(0.9, 0.36, 1.3, 0.05, C.frame, 2.9, 2.66, 0.7), tube(0.2, 0.2, 0.08, 14, C.dark, 2.9, 2.87, 0.7),
      housing(1.3, 0.85, 0.45, 0.05, C.band, -1.7, 0.78, 2.1), box(1.15, 0.62, 0.06, C.dark, -1.7, 1.42, 1.98, -0.3), lit(box(1.02, 0.5, 0.02, C.airGlow, -1.7, 1.425, 2.02, -0.3), 0.9), ...[-1, 1].map(s => housing(0.7, 1.1, 0.6, 0.05, s > 0 ? C.hull : C.frame, -2.9, 0.9, s * 0.5 - 0.7)), pipe(0.07, C.tyre, [-2.5, 0.5, -0.9], [-1.8, 0.45, -1.2], [-1, 0.8, -1.4]), pipe(0.07, C.tyre, [1.5, 0.5, 0.4], [1.1, 0.42, 0], [0.8, 0.8, 0]));
    return model(p, [decal('@HELIX', 1.5, 0.4, [2.75, 1.9, 2.012], 0, 0, C.dark), decal('09', 0.8, 0.4, [2.75, 1.35, 2.012], 0, 0, C.dark)], 0.8);
  },
  turret: (accent, level) => model(turretParts(accent, level), [], 0.6),
  searchlight: accent => model(searchlightParts(accent), [], 0.6),
  lamp: accent => model(lampParts(accent), [], 0.3),
  spaceport(accent) {
    const { deck, floor } = PLANS.spaceport!, { x: X, z: Z } = deck!, R = 10.6, p: Part[] = [], flat = (x: number, z: number): Spot => [X + x, floor, Z + z];
    const eight = (r: number, h: number, y: number, colour: string) => { const g = turned([[0, y], [r, y], [r, y + h - 0.08], [r - 0.08, y + h], [0, y + h]], 8, colour); g.shape.rotateY(PI / 8).translate(X, 0, Z); return { ...g, round: undefined }; };
    p.push(eight(R / cos(PI / 8) - 0.35, 0.5, 0, C.band), eight(R / cos(PI / 8), 0.28, floor - 0.28, C.dark));
    // Deck: rings, a landing cross, numbers, lights set into the edge.
    const ring = (r: number, wide: number, colour: string, finish?: Finish): Part => { const g = new T.RingGeometry(r - wide, r, 64).rotateX(-PI / 2).translate(X, floor + 0.012, Z), q = part(g.toNonIndexed(), [colour]); return finish ? as(finish, q) : q; };
    p.push(ring(8.6, 0.16, C.hull), ring(6.2, 0.5, accent, [0, 0.6, 0, 0.04]), ring(5.4, 0.07, C.hull), ...[0, 1, 2, 3].flatMap(i => { const a = i * PI / 2; return [box(0.34, 0.02, 2.6, C.hull, ...flat(sin(a) * 3.6, cos(a) * 3.6), 0, a, 0), ...(i ? [-1, 1] : []).map(s => box(0.18, 0.02, 1.3, C.hull, ...flat(sin(a) * 7.4 + cos(a) * s * 0.5, cos(a) * 7.4 - sin(a) * s * 0.5), 0, a, 0))]; }),
      ...around(24, (a, x, z, i) => [lit(box(0.34, 0.05, 0.14, i % 3 ? C.lamp : accent, ...flat(x * 9.5, z * 9.5), 0, a, 0), i % 3 ? 2.6 : 3.4)]), ...around(8, (a, x, z) => [housing(6.2, 0.3, 0.16, 0.05, C.hull, X + x * (R - 0.02), 0.3, Z + z * (R - 0.02), 0, a, 0)]));
    // Ramp towards the base, with lamps.
    p.push(prism([[0, 0], [3, 0], [0, floor]], 4, 0.02, C.frame, X, 0, Z + R - 0.05, 0, -PI / 2, 0), ...[-1, 1].flatMap(s => [0, 1, 2].map(i => lit(box(0.1, 0.12, 0.1, C.lamp, X + s * 2.05, floor * (1 - i * 0.36) + 0.06, Z + R + i * 1.1), 4))));
    // Blast walls behind the ship.
    for (const a of [PI - 0.42, PI + 0.42]) for (const k of [0, 1]) { const x = sin(a) * (R - 0.6), z = cos(a) * (R - 0.6); p.push(k ? housing(6, 0.3, 0.6, 0.06, C.band, ...flat(x, z), 0, a, 0) : housing(5.6, 1.9, 0.2, 0.05, C.hull, X + x * 1.02, floor + 1, Z + z * 1.02, 0, a, 0)); if (!k) for (const s of [-1.8, 0, 1.8]) p.push(strut([X + x * 1.03 + cos(a) * s, floor + 1.7, Z + z * 1.03 - sin(a) * s], [X + x * 1.14 + cos(a) * s, floor - 0.3, Z + z * 1.14 - sin(a) * s], 0.09, C.frame, 5)); }
    // Terminal along the right side, with a bridge that reaches out to the ship.
    const T0 = 10.9, body: [number, number][] = [[-1.55, 0.1], [-1.55, 2.5], [-1, 3.3], [1.2, 3.3], [1.55, 2.9], [1.55, 0.1]];
    p.push(prism(body, 8.4, 0.05, C.hull, T0, 0, 1.4), ...[-2.6, 0.1, 2.8, 5.5].map(z => prism([[-1.68, 0.05], [-1.68, 2.56], [-1.08, 3.44], [1.28, 3.44], [1.68, 2.98], [1.68, 0.05]], 0.34, 0.04, C.band, T0, 0, z)), ...[-1.25, 1.45, 4.15].flatMap(z => [box(0.08, 0.8, 2, C.dark, T0 - 1.56, 1.9, z), lit(box(0.04, 0.6, 1.86, C.window, T0 - 1.61, 1.9, z), 1.4), ...[-0.5, 0.1, 0.6].map(k => box(0.06, 0.62, 0.06, C.dark, T0 - 1.63, 1.9, z + k)), housing(1.7, 0.12, 1.9, 0.04, C.frame, T0 + 0.1, 3.36, z)]),
      housing(3, 1.5, 1.5, 0.06, C.hull, 8.3, 2.6, 1.45), housing(1.7, 1.7, 1.75, 0.07, C.band, 6.3, 2.6, 1.45), housing(0.3, 1.9, 1.95, 0.05, C.dark, 5.4, 2.6, 1.45), lit(box(0.05, 1.5, 0.08, accent, 5.22, 2.6, 2.3), 3), lit(box(0.05, 1.5, 0.08, accent, 5.22, 2.6, 0.6), 3), ...[0.8, 2.1].map(z => box(0.22, 1.9, 0.22, C.frame, 6.3, 1.2, z)), ...[-0.6, 0.6].map(x => lit(box(0.8, 0.3, 0.03, C.window, 8.3 + x, 2.75, 2.215), 1.4)));
    // Control tower: a tapering shaft with a glass cab leaning outwards.
    const TX = 10.4, TZ = -6.2, four = (r0: number, r1: number, y0: number, y1: number, colour: string, finish?: Finish): Part => { const g = new T.CylinderGeometry(r1, r0, y1 - y0, 8).rotateY(PI / 8).translate(TX, (y0 + y1) / 2, TZ), q = part(g, [colour]); return finish ? as(finish, q) : q; };
    p.push(four(1.7, 1.5, 0, 0.9, C.band), four(1.2, 0.85, 0.9, 5.6, C.hull), ...[2.2, 3.7].map(y => four(1.1 - y * 0.03, 1.1 - y * 0.035, y, y + 0.18, C.dark)), box(0.3, 4.4, 0.12, C.dark, TX - 0.98, 3.2, TZ, 0, PI / 2, -0.07), lit(box(0.05, 3.8, 0.06, accent, TX - 1.06, 3.2, TZ, 0, 0, -0.07), 2), four(0.95, 1.75, 5.6, 6.2, C.band), four(1.75, 1.8, 6.2, 6.4, C.hull), four(1.62, 1.95, 6.4, 7.4, C.window, [0.2, 0.2, 0, 0.75]), four(2.1, 2.05, 7.4, 7.62, C.hull), four(1.7, 1.2, 7.62, 7.95, C.band),
      ...around(8, (_a, x, z) => [strut([TX + x * 1.62, 6.4, TZ + z * 1.62], [TX + x * 1.97, 7.42, TZ + z * 1.97], 0.06, C.dark, 4)], PI / 8), tube(0.03, 0.05, 1.1, 6, C.metal, TX + 0.4, 8.4, TZ), lit(ball(0.08, C.signal, TX + 0.4, 8.98, TZ), 6), turned([[0.05, 0], [0.4, 0.1], [0.62, 0.3], [0.05, 0.05]], 20, C.hull, TX - 0.5, 8.1, TZ, 0.5, 0, 0.5), tube(0.05, 0.05, 0.4, 6, C.metal, TX - 0.5, 8, TZ));
    // Fuel: three tanks on a frame, and a boom with a hose.
    for (const [i, z] of [7.9, 9.7].entries()) p.push(part(new T.SphereGeometry(0.95, 24, 16), [C.hull, 9.6 - i * 1.3, 1.45, z]), tube(0.965, 0.965, 0.16, 24, C.band, 9.6 - i * 1.3, 1.45, z), ...around(4, (_a, x, k) => [strut([9.6 - i * 1.3 + x * 0.75, 1.1, z + k * 0.75], [9.6 - i * 1.3 + x * 0.95, 0, z + k * 0.95], 0.07, C.frame, 5)], 0.4), lit(box(0.3, 0.06, 0.04, C.airGlow, 9.6 - i * 1.3, 1.7, z + 0.95), 3));
    p.push(pipe(0.1, C.metal, [9.6, 2.4, 7.9], [9.2, 2.7, 8.6], [8.3, 2.4, 9.7]), pipe(0.09, C.tyre, [7.6, 1.2, 9], [6.4, 0.75, 8], [5, 0.72, 7.2], [3.6, 0.72, 6.6]), housing(0.7, 0.9, 0.5, 0.05, C.frame, 3.3, 1.1, 6.6), lit(box(0.3, 0.2, 0.03, C.statusOk, 3.3, 1.25, 6.87), 2));
    // Floodlights on masts, and the console by the ramp.
    for (const [x, z, a] of [[-12.6, -4.6, 1.2], [-12.6, 6.4, 1.9], [3.4, -11.6, -0.35]]) p.push(housing(0.8, 0.5, 0.8, 0.05, C.band, x, 0.25, z), strut([x, 0.4, z], [x, 6, z], 0.09, C.frame, 6), housing(1.3, 0.5, 0.2, 0.04, C.dark, x, 6, z, 0.5, a, 0), ...[-0.4, 0, 0.4].map(k => lit(box(0.32, 0.32, 0.06, C.lamp, x + cos(a) * k + sin(a) * 0.12, 5.95, z - sin(a) * k + cos(a) * 0.12, 0.5, a, 0), 5)));
    p.push(housing(1.4, 0.9, 0.5, 0.05, C.band, 1.6, floor + 0.44, 9.3), box(1.25, 0.6, 0.06, C.dark, 1.6, floor + 1.1, 9.2, -0.3), lit(box(1.1, 0.48, 0.02, C.airGlow, 1.6, floor + 1.105, 9.24, -0.3), 0.9));
    return model(p, [decal('@', 2.2, 3.3, [X, floor + 0.02, Z], -PI / 2, 0, C.paint), decal('H1', 2.6, 1.3, [X, floor + 0.02, Z + 7.6], -PI / 2, 0, C.paint), decal('@HELIX', 3, 0.8, [T0, 3.45, 1.45], -PI / 2, -PI / 2, C.dark), decal('HELIX', 2, 0.52, [8.3, 3.36, 1.45], -PI / 2, 0, C.dark), decal('@HELIX', 1.7, 0.44, [T0 - 0.1, 2.4, 5.62], 0, 0, C.dark)], 1);
  },
};
/** Every building at every level. */
export const buildingModel = Object.fromEntries(Object.entries(SHAPES).map(([kind, make]) => [kind, (accent: string, level: 1 | 2 | 3 = 1) => {
  const m = make(accent, level), more = ADDED[kind as BuildingKind], parts = more && level > 1 ? [...more[2](accent), ...(level > 2 ? more[3](accent) : [])] : [];
  if (!parts.length) return m;
  const extra = model(parts, [], 0.7).solid, solid = mergeGeometries([m.solid, extra])!;
  m.solid.dispose(); extra.dispose();
  return { ...m, solid };
}])) as Record<BuildingKind, (accent: string, level?: 1 | 2 | 3) => Model>;

