// The shape of every building, seen from outside. Rooms are in rooms.ts, floor plans in plans.ts, colours in look.ts.
import * as T from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BuildingKind } from './data.ts';
import { LOOK } from './look.ts';
import { lerp } from './maths.ts';
import { arch, around, as, ball, bent, box, decal, hoop, housing, limbShape, lit, model, part, pipe, tube, turned, type Decal, type Door, type Finish, type Model, type Part, type Rest, type Spot } from './models.ts';
import { PLANS } from './plans.ts';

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
function doorway(kind: BuildingKind, accent: string, sections: number, number: string): { leaf: Door; frame: Part[]; decals: Decal[] } {
  const { door, floor } = PLANS[kind]!, { x, z, wide, high } = door!, step = high / sections, top = floor + high;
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

/** Shelves of plants for the greenhouse. Also used in its room, because they show through the glass. */
export function growingRacks(): Part[] {
  const p: Part[] = [], GREEN: Finish = [0, 0.7, 0, 0.16], leaf = new T.BufferGeometry();
  leaf.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0.07, 0.17, 0.12, 0, 0.3, 0.34, 0, 0, 0, 0, 0.3, 0.34, -0.07, 0.17, 0.12, 0, 0, 0, 0, 0.3, 0.34, 0.07, 0.17, 0.12, 0, 0, 0, -0.07, 0.17, 0.12, 0, 0.3, 0.34], 3));
  leaf.computeVertexNormals();
  for (const x of [-2.75, 0, 2.75]) for (const [k, y] of [0.78, 1.62].entries()) {
    if (x === 0 && k) continue; // the middle bed is low, so you can see across
    const from = -4.6, to = x ? 3.4 : 1.6, long = to - from, z = (from + to) / 2;
    p.push(housing(0.96, 0.2, long, 0.04, C.hull, x, y, z), box(0.8, 0.04, long - 0.14, C.tyre, x, y + 0.1, z));
    if (!k) p.push(...Array.from({ length: 4 }, (_, i) => box(0.8, 0.44, 0.1, C.frame, x, 0.5, lerp(from + 0.3, to - 0.3, i / 3))));
    if (x) { const s = Math.sign(x); p.push(lit(box(0.16, 0.05, long - 0.4, C.grow, x + s * 0.1, y + 0.72, z), 2.2)); if (!k) p.push(...Array.from({ length: 4 }, (_, i) => box(0.07, 1.9, 0.07, C.frame, x + s * 0.44, 1.3, lerp(from + 0.3, to - 0.3, i / 3)))); }
    const n = Math.round(long / 0.52);
    for (let i = 0; i < n; i++) for (const side of [-0.2, 0.2]) {
      const size = 0.75 + ((i * 7 + k * 3 + (side > 0 ? 5 : 0)) % 5) * 0.13, colour = C.leaf[(i + k + (side > 0 ? 1 : 0)) % C.leaf.length];
      for (let a = 0; a < 5; a++) p.push({ shape: leaf.clone().scale(size, size, size), colour, at: [x + side, y + 0.1, lerp(from + 0.35, to - 0.35, i / (n - 1))], turn: [0, a * 1.257 + i, 0], finish: GREEN });
      if ((i + k) % 4 === 0) p.push(as([0, 0.4, 0, 0.3], ball(0.06, C.fruit, x + side * 1.5, y + 0.26 * size, lerp(from + 0.35, to - 0.35, i / (n - 1)) + 0.1)));
    }
  }
  return p;
}
const VAULT: [number, number][] = [[-3.88, 1.15], [-3.72, 2.5], [-2.85, 3.8], [-1.4, 4.6], [1.4, 4.6], [2.85, 3.8], [3.72, 2.5], [3.88, 1.15]];
export const vault = (out: number): [number, number][] => VAULT.map(([x, y]) => [x + Math.sign(x) * out, y + (y > 1.2 ? out : 0)]);

export const buildingModel: Record<BuildingKind, (accent: string) => Model> = {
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
  depot(accent) {
    // A wide armoured garage: leaning walls between heavy ribs, and one big door.
    const outer: [number, number][] = [[-4.95, 0.25], [-4.95, 3.3], [-3.7, 5.15], [3.7, 5.15], [4.95, 3.3], [4.95, 0.25]], inner: [number, number][] = [[-4.55, 0.25], [-4.55, 3.2], [-3.5, 4.78], [3.5, 4.78], [4.55, 3.2], [4.55, 0.25]];
    const rib: [number, number][] = [[-5.2, 0.1], [-5.2, 3.42], [-3.84, 5.4], [3.84, 5.4], [5.2, 3.42], [5.2, 0.1]], d = doorway('depot', accent, 6, '01');
    const p = [housing(10.6, 0.42, 9.3, 0.08, C.dark, 0, 0.08, 0), prism(shell(outer, inner), 8.1, 0.03, C.hull, 0, 0, -0.1), prism(outer, 0.26, 0.03, C.hull, 0, 0, -4.18), prism(gate(outer, -3.2, 3.2, 4.72), 0.3, 0.03, C.hull, 0, 0, 4.12), ...d.frame];
    const slope = Math.atan2(1.85, 1.25), away: Spot = [4.42, 4.3, 0];
    for (const z of [-4, -1.35, 1.35, 4]) p.push(prism(shell(rib, outer), 0.42, 0.05, C.band, 0, 0, z));
    for (const z of [-2.67, 0, 2.67]) for (const s of [-1, 1]) p.push(
      housing(0.1, 1.5, 1.9, 0.03, C.hull, s * 4.97, 2.2, z), box(0.08, 0.7, 2, C.band, s * 4.98, 0.72, z), as([0.75, 0.16, 0, 0], box(0.06, 1.7, 1.9, C.solarCell, s * (away[0] - 0.04), away[1], z, 0, 0, s * (PI / 2 - slope))), box(0.05, 0.04, 1.92, C.metal, s * (away[0]), away[1], z, 0, 0, s * (PI / 2 - slope)));
    // Roof: walkway, cooling units, beacon.
    p.push(...[-2.67, 0, 2.67].map(z => housing(3.2, 0.12, 2, 0.04, C.hull, -1.5, 5.18, z)), box(1.1, 0.06, 7.4, C.frame, 1.2, 5.2, 0), ...[0.62, 1.78].map(x => box(0.05, 0.05, 7.4, C.metal, x, 5.42, 0)), ...[-3, -1.6, 0, 1.6, 3].flatMap(z => [0.62, 1.78].map(x => box(0.05, 0.3, 0.05, C.metal, x, 5.3, z))),
      ...[-2.67, 0].flatMap(z => [housing(1.05, 0.6, 1.5, 0.06, C.frame, 2.72, 5.42, z), tube(0.38, 0.38, 0.12, 20, C.dark, 2.72, 5.75, z), ...[0, 1, 2].map(i => box(0.7, 0.03, 0.05, C.metal, 2.72, 5.82, z, 0, i * 1.05, 0))]),
      ...[-1, 1].flatMap(s => [tube(0.09, 0.12, 0.3, 10, C.dark, s * 3.5, 5.5, 4), lit(tube(0.1, 0.1, 0.18, 10, accent, s * 3.5, 5.7, 4), 4)]),
      ...[-1, 1].flatMap(s => [housing(0.5, 1.1, 0.24, 0.05, C.dark, s * 4.1, 1.7, 4.32), lit(box(0.26, 0.5, 0.04, s < 0 ? C.statusOk : C.airGlow, s * 4.1, 1.85, 4.45), 1.2), tube(0.12, 0.14, 1, 12, accent, s * 3.75, 0.5, 5), lit(tube(0.125, 0.125, 0.08, 12, C.lamp, s * 3.75, 0.92, 5), 2)]),
      ...Array.from({ length: 6 }, (_, i) => box(0.7, 0.03, 0.28, i % 2 ? C.frame : accent, -2.6 + i * 1.04, 0.3, 4.5, 0, 0.5, 0)), pipe(0.1, C.metal, [-3.4, 0.4, -4.5], [-3.4, 2, -4.55], [-2.6, 3.4, -4.5], [-1.4, 3.6, -4.4]), pipe(0.1, C.metal, [-3.1, 0.4, -4.5], [-3.1, 1.8, -4.55], [-2.4, 3.1, -4.5], [-1.4, 3.3, -4.4]), housing(1.6, 1.5, 0.5, 0.06, C.frame, 2.2, 1.05, -4.5));
    return { ...model(p, [...d.decals, decal('@HELIX', 2.8, 0.74, [-1.5, 5.25, 0], -PI / 2, 0, C.dark), ...[-1, 1].map(s => decal('HELIX', 1.6, 0.42, [s * 5.03, 2.3, 0], 0, s * PI / 2, C.dark))], 1.1), door: d.leaf };
  },
  pad(accent) {
    const p = [
      turned([[0, 0], [8, 0], [7.95, 0.2], [7.5, 0.48], [0, 0.5]], 64, C.dark), turned([[6.9, 0.49], [6.9, 0.53], [6.6, 0.53], [6.6, 0.49]], 64, C.metal), turned([[4.4, 0.49], [4.4, 0.52], [4.25, 0.52], [4.25, 0.49]], 64, accent),
      box(0.6, 0.05, 4.4, C.hull, -1.4, 0.52, 0), box(0.6, 0.05, 4.4, C.hull, 1.4, 0.52, 0), box(2.3, 0.05, 0.6, C.hull, 0, 0.52, 0)];
    p.push(...around(24, (a, x, z, i) => [i % 3 ? lit(box(0.32, 0.06, 0.12, accent, x * 5.7, 0.53, z * 5.7, 0, a, 0), 2.6) : box(0.5, 0.03, 1.1, C.hull, x * 5.7, 0.52, z * 5.7, 0, a, 0)]));
    p.push(...around(8, (a, x, z) => [box(0.6, 0.45, 0.5, C.frame, x * 7.35, 0.65, z * 7.35, 0, a, 0), lit(box(0.36, 0.16, 0.3, C.lamp, x * 7.3, 0.95, z * 7.3, 0, a, 0), 4.5)], PI / 8));
    return model(p, [], 0.4);
  },

};
