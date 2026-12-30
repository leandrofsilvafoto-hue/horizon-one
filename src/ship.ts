// The HELIX ship: a long white hull, a black glass nose, and four round engine pods on swept arms that swivel to land.
// The nose points along +z. y = 0 is the ground when it stands on its legs.
import * as T from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawEmblem } from './helix.ts';
import { LOOK } from './look.ts';
import { clamp, lerp } from './maths.ts';
import { around, as, ball, box, hoop, lit, meshes, model, part, pipe, tube, turned, type Finish, type Part, type Spot } from './models.ts';

const { sin, cos, abs, sign, PI } = Math;
const C = LOOK.model, WHITE = C.hull, GREY = LOOK.ship.grey, BLACK = LOOK.ship.black;
const ARMOUR: Finish = [0.05, 0.36, 0.55, 0], GLOSS: Finish = [0.85, 0.07, 0, 0], GEAR: Finish = [0.8, 0.45, 0.5, 0];

/* ---------- The shape of the hull ---------- */

const MIDDLE = 3.75; // height of the hull's centre line when landed
// From nose to tail: [along, half width, height above the centre line, depth below it, centre line shift]
const STATIONS = [
  [9.7, 0.42, 0.1, 0.16, -0.62], [9.2, 0.92, 0.34, 0.42, -0.55], [8, 1.36, 0.88, 0.78, -0.34], [6.4, 1.72, 1.36, 1.08, -0.12], [4.6, 1.95, 1.62, 1.34, 0],
  [1.5, 2.08, 1.72, 1.5, 0], [-2.5, 2.1, 1.72, 1.5, 0], [-5.5, 1.95, 1.58, 1.32, 0.05], [-8, 1.6, 1.28, 0.98, 0.16], [-9.2, 1.36, 1.08, 0.82, 0.2]];

function station(z: number): number[] {
  const last = STATIONS.length - 1;
  let i = STATIONS.findIndex(s => s[0] <= z) - 1;
  i = i === -2 ? last - 1 : clamp(i, 0, last - 1);
  const at = (k: number) => STATIONS[clamp(k, 0, last)], t = clamp((z - at(i)[0]) / (at(i + 1)[0] - at(i)[0]), 0, 1);
  return [1, 2, 3, 4].map(k => {
    const a = at(i - 1)[k], b = at(i)[k], c = at(i + 1)[k], d = at(i + 2)[k];
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  });
}
/** A point on the hull. a goes from 0 on top, to PI underneath; negative is the other side. */
function skin(z: number, a: number, lift = 0): Spot {
  const point = (z: number, a: number): Spot => {
    const [w, up, down, shift] = station(z), s = sin(a), c = cos(a), round = 2 / 2.7;
    return [w * sign(s) * abs(s) ** round, MIDDLE + shift + (c > 0 ? up : down) * sign(c) * abs(c) ** round, z];
  };
  const p = point(z, a);
  if (!lift) return p;
  const e = 0.02, u = point(z, a + e), v = point(z, a - e), f = point(z + e, a), b = point(z - e, a);
  const n = new T.Vector3(u[0] - v[0], u[1] - v[1], u[2] - v[2]).cross(new T.Vector3(f[0] - b[0], f[1] - b[1], f[2] - b[2])).normalize();
  if (n.x * sin(a) + n.y * cos(a) < 0) n.negate();
  return [p[0] + n.x * lift, p[1] + n.y * lift, p[2] + n.z * lift];
}

function sheet(points: Spot[][], flip = false): T.BufferGeometry {
  const g = new T.BufferGeometry(), index: number[] = [], wide = points[0].length;
  for (let i = 0; i + 1 < points.length; i++) for (let j = 0; j + 1 < wide; j++) {
    const a = i * wide + j, b = a + 1, c = a + wide, d = c + 1;
    index.push(...(flip ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
  }
  g.setAttribute('position', new T.Float32BufferAttribute(points.flat(2), 3));
  g.setIndex(index);
  return toCreasedNormals(g, 0.5);
}

/** One plate of armour standing proud of the hull, with bevelled edges. Cut corners make neighbours read as separate plates. */
function plate(z0: number, z1: number, a0: number, a1: number, colour: string, lift = 0.13, finish: Finish = ARMOUR): Part {
  const rows = Math.max(2, Math.ceil(abs(z1 - z0) / 0.45)), cols = Math.max(2, Math.ceil(abs(a1 - a0) / 0.13)), bevel = 0.05, half = station((z0 + z1) / 2)[0];
  const along = [0, 0, ...Array.from({ length: rows - 1 }, (_, i) => (i + 1) / rows), 1, 1], across = [0, 0, ...Array.from({ length: cols - 1 }, (_, i) => (i + 1) / cols), 1, 1];
  const inset = (list: number[], i: number, size: number) => i === 1 ? bevel / size : i === list.length - 2 ? 1 - bevel / size : list[i];
  const edge = (list: number[], i: number) => i === 0 || i === list.length - 1;
  const points = along.map((_, i) => across.map((_, j) => {
    const u = inset(along, i, abs(z1 - z0)), v = inset(across, j, abs(a1 - a0) * half);
    return skin(lerp(z0, z1, u), lerp(a0, a1, v), edge(along, i) || edge(across, j) ? 0 : lift);
  }));
  return as(finish, part(sheet(points, (z1 > z0) !== (a1 > a0)), [colour]));
}
const both = (make: (side: 1 | -1) => Part[]): Part[] => [...make(1), ...make(-1)];

/** Engine pods, by their hinge: a wide low pair in front, a high pair behind. */
const PODS: Spot[] = [[4.5, 3.75, -1.2], [-4.5, 3.75, -1.2], [3.75, 5.45, -6.3], [-3.75, 5.45, -6.3]];
const ROOT = 4.2; // where the arms leave the hull

/* ---------- The hull ---------- */

let seed = 5;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** A plain block, for small machinery where a bevel would never be seen. */
const block = (w: number, h: number, d: number, colour: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): Part => as(GEAR, part(new T.BoxGeometry(w, h, d), [colour, x, y, z, rx, ry, rz]));
const ringOf = (radius: number, thick: number, colour: string, x: number, y: number, z: number): Part => part(new T.TorusGeometry(radius, thick, 6, 30), [colour, x, y, z]);

/** Machinery in the gaps between the plates. */
function gear(z0: number, z1: number, a0: number, a1: number, count: number): Part[] {
  return Array.from({ length: count }, () => {
    const z = lerp(z0, z1, random()), a = lerp(a0, a1, random()), [x, y] = skin(z, a, 0.01), long = 0.12 + random() * 0.4, pick = random();
    const shape = pick < 0.6 ? block(0.1 + random() * 0.14, 0.08 + random() * 0.18, long, pick < 0.3 ? C.frame : C.metal, x, y, z, 0, 0, -a) : tube(0.04 + random() * 0.04, 0.05, long, 6, C.metal, x, y, z, PI / 2);
    return as(GEAR, shape);
  });
}

function hull(accent: string): Part[] {
  seed = 5;
  const rings = Array.from({ length: 45 }, (_, i) => lerp(9.7, -9.2, i / 44)), turnsAround = Array.from({ length: 41 }, (_, i) => -PI + i / 40 * 2 * PI);
  const p: Part[] = [
    as([0.6, 0.5, 0.8, 0], part(sheet(rings.map(z => turnsAround.map(a => skin(z, a))), true), [C.dark])),
    // Nose: a black heat-proof cap and one sheet of black glass that runs up over the cockpit.
    plate(9.62, 8.15, -PI + 0.02, -1.62, BLACK, 0.06, [0.3, 0.45, 0.4, 0]), plate(9.62, 8.15, 1.62, PI - 0.02, BLACK, 0.06, [0.3, 0.45, 0.4, 0]),
    plate(9.55, 6.35, -0.98, 0.98, C.solarCell, 0.07, GLOSS),
  ];
  for (const a of [-0.36, 0.36]) p.push(plate(9.3, 6.4, a - 0.022, a + 0.022, BLACK, 0.11, [0.5, 0.4, 0, 0]));
  p.push(...both(s => [
    // Plates, front to back: shoulder, side, lower side.
    plate(9.5, 8.2, s * 1.06, s * 1.56, WHITE, 0.09), plate(8.1, 6.25, s * 1.05, s * 1.62, WHITE), plate(8.05, 5.1, s * 1.7, s * 2.3, GREY), plate(6.2, 3.85, s * 0.27, s * 0.98, WHITE), plate(6.15, 3.85, s * 1.05, s * 1.62, WHITE), plate(5, 3.85, s * 1.7, s * 2.3, WHITE),
    plate(3.35, 0.75, s * 0.36, s * 0.98, WHITE), plate(0.65, -1.3, s * 0.36, s * 0.98, WHITE), plate(0.55, -1.3, s * 1.05, s * 1.72, WHITE), plate(3.35, -1.3, s * 2.12, s * 2.6, GREY),
    plate(-3.9, -5.9, s * 0.3, s * 0.98, WHITE), plate(-3.9, -5.9, s * 1.05, s * 1.72, WHITE), plate(-3.9, -7.6, s * 1.8, s * 2.5, GREY), plate(-6, -8.6, s * 0.3, s * 0.72, WHITE), plate(-6, -7.5, s * 0.8, s * 1.72, WHITE), plate(-7.6, -8.6, s * 0.8, s * 1.4, GREY),
    // A thin line of the house colour, and a second skin plate on the shoulders.
    plate(3.32, 0.8, s * 1.005, s * 1.035, accent, 0.09, [0.2, 0.4, 0, 0]), plate(5.9, 4.3, s * 0.45, s * 0.8, WHITE, 0.2), plate(-4.2, -5.6, s * 0.45, s * 0.8, GREY, 0.2),
    ...gear(3.8, 3.4, s * 0.3, s * 2.5, 26), ...gear(-1.4, -3.8, s * 0.3, s * 1, 34), ...gear(-1.4, -3.8, s * 1.7, s * 2.5, 22), ...gear(3.3, -1.3, s * 1.76, s * 2.08, 34), ...gear(-7.6, -9.1, s * 1.4, s * 2.5, 24), ...gear(-8.7, -9.1, s * 0.2, s * 1.4, 14),
    // Windows along the cabin, running lights, thrusters.
...[7.75, 7.25, 6.75].map(z => plate(z, z - 0.36, s * 1.16, s * 1.27, C.window, 0.15, [0, 0.5, 0, 2.6])),
    lit(ball(0.07, s > 0 ? LOOK.ship.starboard : LOOK.ship.port, ...skin(7.2, s * 1.62, 0.14)), 7),
    ...[6.6, -7.1].flatMap(z => { const [x, y] = skin(z, s * 1.45, 0.12); return [as(GEAR, box(0.12, 0.46, 0.5, C.dark, x, y, z)), ...[-0.12, 0.12].map(k => as([0.9, 0.3, 0, 0], tube(0.05, 0.08, 0.1, 12, C.metal, x + s * 0.09, y + k, z, 0, 0, s * PI / 2)))]; }),
    // Pipes along the open flank.
    pipe(0.055, C.metal, skin(3.2, s * 1.9, 0.08), skin(1, s * 1.92, 0.1), skin(-1.2, s * 1.9, 0.08)), pipe(0.04, accent, skin(3.2, s * 2, 0.07), skin(0.5, s * 1.99, 0.09), skin(-1.2, s * 2.02, 0.07)),
  ]));
  // The spine: a dark trench with tanks, a hatch, sensors and a mast.
  const top = (z: number, lift = 0) => skin(z, 0, lift)[1];
  p.push(
    plate(3.35, 0.4, -0.3, 0.3, BLACK, 0.05, [0.5, 0.45, 0.8, 0]), plate(-5.2, -8.4, -0.24, 0.24, BLACK, 0.06, [0.5, 0.45, 0.8, 0]), plate(6.2, 3.85, -0.21, 0.21, GREY, 0.1),
    tube(0.62, 0.66, 0.22, 28, WHITE, 0, top(2.2, 0.12), 2.2), hoop(0.5, 0.04, accent, 0, top(2.2, 0.24), 2.2), as(GEAR, box(0.5, 0.05, 0.12, C.dark, 0, top(2.2, 0.25), 2.2)),
    ...[-0.42, 0.42].map(x => turned([[0, -1.3], [0.2, -1.25], [0.27, -1.1], [0.27, 1.1], [0.2, 1.25], [0, 1.3]], 18, x > 0 ? WHITE : GREY, x, top(-2.6, 0.12), -2.6, PI / 2)),
    ...[-3.4, -2.6, -1.8].map(z => as(GEAR, box(1.5, 0.1, 0.12, C.dark, 0, top(z, 0.3), z))),
    as(GEAR, box(0.7, 0.36, 0.9, C.frame, 0, top(-6.4, 0.16), -6.4)), tube(0.02, 0.05, 1.9, 8, C.metal, 0.2, top(-6.4, 1.2), -6.6), tube(0.015, 0.03, 1.2, 8, C.metal, -0.2, top(-6.4, 0.9), -6.2), lit(ball(0.06, C.signal, 0.2, top(-6.4, 2.15), -6.6), 7),
    turned([[0.05, 0], [0.34, 0.08], [0.56, 0.27], [0.53, 0.28], [0.04, 0.05]], 28, WHITE, 0, top(-0.6, 0.35), -0.6, 0.7), tube(0.05, 0.09, 0.4, 10, C.frame, 0, top(-0.6, 0.16), -0.6),
    ...gear(0.2, -1.2, -0.3, 0.3, 14), ...gear(-3.9, -5.1, -0.26, 0.26, 12),
  );
  // Belly: dark heat shield, two skids of light.
  for (const [a, b] of [[7.9, 4], [3.9, 0.5], [0.4, -3.2], [-3.3, -7.4]]) p.push(plate(a, b, 2.68, 2 * PI - 2.68, BLACK, 0.06, [0.35, 0.6, 1, 0]));
  p.push(...both(s => [2.4, -0.4].map(z => { const [x, y] = skin(z, s * 2.64, 0.06); return lit(box(0.12, 0.06, 0.8, C.lamp, x, y, z), 3.5); })));
  // Swept arms: a white blade from the hull to each engine pod.
  p.push(...PODS.flatMap(([px, py, pz]) => {
    const s = sign(px), out = abs(px) - 0.95, rise = (py - ROOT) / (out - 1.4), long = out - 1.4, tilt = Math.atan(rise), slope = long / cos(tilt);
    const blade = (inset: number, thick: number, colour: string, finish: Finish) => {
      const shape = new T.ExtrudeGeometry(new T.Shape([[0, 2.3 - inset], [slope, 0.75 - inset], [slope, -0.75 + inset], [0, -0.9 + inset]].map(([x, z]) => new T.Vector2(s * x, z))), { depth: thick, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 });
      return as(finish, part(shape.translate(0, 0, -thick / 2).rotateX(PI / 2).rotateZ(s * tilt), [colour, s * 1.4, ROOT, pz]));
    };
    const along = (t: number, up: number, z: number): Spot => [s * (1.4 + long * t), ROOT + (py - ROOT) * t + up, pz + z];
    return [blade(0, 0.3, C.dark, GEAR), blade(0.22, 0.5, WHITE, ARMOUR), as([0.2, 0.4, 0, 0], box(0.1, 0.03, 0.9, accent, ...along(0.82, 0.35, 0), 0, 0, s * tilt)),
      as(GEAR, tube(0.4, 0.4, 0.5, 18, C.frame, s * out, py, pz, 0, 0, PI / 2)), pipe(0.06, C.metal, along(0.1, -0.3, 0.9), along(0.5, -0.32, 0.5), along(0.95, -0.28, 0.2))];
  }));
  // Two fixed engines at the tail, set in a dark collar.
  p.push(...both(s => bell(s * 0.66, MIDDLE + 0.3, -9.1, 0.52)), as(GEAR, box(2.4, 1.5, 0.3, C.dark, 0, MIDDLE + 0.3, -9.1)));
  // The door on the left side, with a lit frame.
  const [x, y] = skin(2, 1.38);
  p.push(as([0, 0.8, 0, 0], box(0.1, 1.5, 1.6, C.dark, x + 0.03, y - 0.25, 2)), lit(box(0.06, 1.1, 1.1, C.window, x + 0.07, y - 0.12, 2), 0.7), lit(box(0.08, 0.06, 1.5, C.window, x + 0.14, y + 0.52, 2), 4.5));
  return p;
}

/** An engine bell facing backwards. */
const bell = (x: number, y: number, z: number, r: number): Part[] => [
  turned([[r * 0.5, 0.2], [r * 0.62, 0.05], [r * 0.95, -0.7], [r * 1.02, -0.72], [r * 0.72, 0.1], [r * 0.7, 0.3]], 32, C.metal, x, y, z, PI / 2),
  ringOf(r * 0.86, 0.035, C.dark, x, y, z - 0.4), ringOf(r * 0.76, 0.03, C.dark, x, y, z - 0.18)];

/* ---------- Boosters, legs, ramp ---------- */

/** A side booster, centred on its hinge, blowing backwards along -z. */
function booster(side: 1 | -1, accent: string): Part[] {
  const R = 1.12, lie = (points: [number, number][], colour: string, finish?: Finish) => { const p = turned([...points].reverse(), 36, colour, 0, 0, 0, PI / 2); return finish ? as(finish, p) : p; };
  const p: Part[] = [
    lie([[0, 1.5], [0.4, 1.5], [0.62, 1.2], [0.72, -1.6], [0.6, -2], [0, -2]], C.dark, GEAR),
    // Intake lip, with a dark grille and hub inside.
    lie([[0.7, 1.2], [0.8, 1.95], [0.92, 2.16], [1.04, 2.12], [R, 1.85], [R + 0.02, 1.3], [0.98, 1.22]], WHITE, ARMOUR), lie([[0, 1.95], [0.12, 1.88], [0.3, 1.5], [0.3, 1.2]], GREY, ARMOUR),
    ...around(14, (a, x, z) => [block(0.05, 0.52, 0.3, C.metal, x * 0.55, z * 0.55, 1.5, 0, 0.5, -a)]),
    // Bare machinery between the lip and the shell.
    ringOf(0.98, 0.07, C.metal, 0, 0, 1.08), ringOf(0.92, 0.05, accent, 0, 0, 0.93),
    ...around(18, (a, x, z, i) => [as(GEAR, i % 3 ? tube(0.045, 0.045, 0.62, 6, C.metal, x * 0.95, z * 0.95, 0.95, PI / 2) : block(0.2, 0.14, 0.44, C.frame, x * 0.93, z * 0.93, 0.95, 0, 0, -a))]),
    // Tail: dark cone, ribs, and the nozzle.
    lie([[0.98, -1.12], [1, -1.2], [0.9, -1.75], [0.76, -1.9], [0.7, -1.9]], C.dark, GEAR), ...bell(0, 0, -1.95, 0.78),
    ...around(12, (a, x, z) => [block(0.1, 0.1, 0.72, C.frame, x * 0.97, z * 0.97, -1.5, 0.16 * -z, 0.16 * x, -a)]),
  ];
  // Six armour plates around the middle, with a gap where the wing joins.
  const arc = (from: number, to: number, y0: number, y1: number, r: number, colour: string) => {
    const points = [[0, r - 0.12], [0, r - 0.05], [0.05, r], [0.95, r], [1, r - 0.05], [1, r - 0.12]].map(([v, radius]) => Array.from({ length: 11 }, (_, i) => {
      const a = lerp(from, to, i / 10), w = i === 0 || i === 10 ? radius - 0.05 : radius;
      return [sin(a) * w, cos(a) * w, lerp(y0, y1, v)] as Spot;
    }));
    return as(ARMOUR, part(sheet(points, y1 < y0), [colour]));
  };
  for (let i = 0; i < 6; i++) p.push(arc(i * PI / 3 + 0.05, (i + 1) * PI / 3 - 0.05, -0.12, 0.72, R + 0.03, i % 3 === 1 ? GREY : WHITE), arc(i * PI / 3 + 0.05, (i + 1) * PI / 3 - 0.05, -1.14, -0.2, R, WHITE));
  // Hinge cap on the outside, and a fin of cooling plates on top.
  p.push(tube(0.36, 0.42, 0.18, 28, GREY, side * (R + 0.06), 0, -0.3, 0, 0, -side * PI / 2), as(GEAR, tube(0.2, 0.2, 0.1, 6, C.dark, side * (R + 0.17), 0, -0.3, 0, 0, PI / 2)), as(GEAR, tube(0.4, 0.4, 0.5, 20, C.frame, -side * 1, 0, 0, 0, 0, PI / 2)),
    ...[0, 1, 2, 3].map(i => block(0.5, 0.2, 0.05, C.dark, 0, R + 0.1, 0.5 - i * 0.12)), lit(ball(0.06, side > 0 ? LOOK.ship.starboard : LOOK.ship.port, side * 0.8, 0.9, 1.6), 7));
  return p;
}

const LEGS: [number, number][] = [[1.35, 5], [-1.35, 5], [1.55, -5.4], [-1.55, -5.4]];
const TUCK = 1.95; // how far a leg slides up into the hull
function leg(x: number, z: number): Part[] {
  const s = sign(x), k = sign(z);
  return [
    as([0.9, 0.25, 0, 0], tube(0.1, 0.1, 1.7, 18, C.metal, s * 0.25, 1.1, 0, 0, 0, s * 0.2)), as(ARMOUR, tube(0.19, 0.16, 1.1, 18, WHITE, s * 0.08, 1.95, 0, 0, 0, s * 0.2)), as(GEAR, tube(0.2, 0.2, 0.12, 18, C.dark, s * 0.19, 1.4, 0, 0, 0, s * 0.2)),
    pipe(0.055, C.metal, [s * 0.35, 0.45, 0], [s * 0.1, 1.1, k * -0.35], [s * -0.1, 2, k * -0.6]),
    as(GEAR, ball(0.15, C.frame, s * 0.42, 0.3, 0)), turned([[0, 0], [0.56, 0], [0.62, 0.05], [0.5, 0.16], [0.2, 0.26], [0, 0.26]], 28, C.dark, s * 0.42, 0, 0), turned([[0.5, 0.165], [0.54, 0.15], [0.4, 0.22], [0.38, 0.215]], 28, WHITE, s * 0.42, 0, 0)];
}

export const RAMP = { x: 2.16, y: 2.8, z: 2, length: 4.5 }; // where the ramp hinges, from the ship's middle
const RAMP_DOWN = Math.asin((RAMP.y - 0.06) / RAMP.length);
export const RAMP_SLOPE = Math.tan(RAMP_DOWN);
/** Lies along +x from its hinge when level. */
const ramp = (accent: string): Part[] => [
  as(ARMOUR, box(RAMP.length, 0.1, 1.7, WHITE, RAMP.length / 2, -0.05, 0)), as(GEAR, box(RAMP.length - 0.2, 0.03, 1.2, C.dark, RAMP.length / 2, 0.01, 0)),
  ...Array.from({ length: 10 }, (_, i) => block(0.05, 0.03, 1.15, C.frame, 0.35 + i * 0.42, 0.04, 0)), ...[-0.68, 0.68].map(z => lit(box(RAMP.length - 0.3, 0.05, 0.05, C.lamp, RAMP.length / 2, 0.03, z), 3)), as([0.2, 0.4, 0, 0], box(0.12, 0.11, 1.5, accent, RAMP.length - 0.05, -0.05, 0))];

/* ---------- Lettering ---------- */

const words = new Map<string, T.Material>();
/** Letters painted on the hull. */
function painted(text: string): T.Material {
  if (!words.has(text)) {
    const c = document.createElement('canvas'), x = c.getContext('2d')!;
    c.width = 640; c.height = 256;
    x.fillStyle = LOOK.ship.letters;
    x.font = `${text === 'HELIX' ? 104 : 190}px Michroma, sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (text === 'HELIX') { drawEmblem(x, 20, 40, 180, LOOK.ship.letters); x.fillText(text, 388, 140, 470); }
    else x.fillText(text, 320, 146, 600);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    words.set(text, new T.MeshStandardMaterial({ map, roughness: 0.5, transparent: true, alphaTest: 0.08, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  }
  return words.get(text)!;
}
/** A patch of hull that carries letters, following its curve. */
function lettering(text: string, side: 1 | -1, z: number, wide: number, a0: number, a1: number): T.Mesh {
  const N = 12, M = 6, points: Spot[][] = [], uv: number[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    points.push(Array.from({ length: M + 1 }, (_, j) => skin(z + side * (0.5 - u) * wide, side * lerp(a0, a1, j / M), 0.145)));
    for (let j = 0; j <= M; j++) uv.push(u, 1 - j / M);
  }
  const g = new T.BufferGeometry(), index: number[] = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
  g.setAttribute('position', new T.Float32BufferAttribute(points.flat(2), 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return new T.Mesh(g, painted(text));
}

/* ---------- Engine flame ---------- */

const flameShape = new T.CylinderGeometry(1, 0.32, 1, 28, 12, true).translate(0, -0.5, 0).rotateX(PI / 2); // from the nozzle back along -z
/** Soft blue-white exhaust. Brightest at the nozzle, with standing ripples like a real engine. */
function flameMaterial(): T.ShaderMaterial {
  return new T.ShaderMaterial({
    uniforms: { thrust: { value: 0 }, time: { value: 0 }, hot: { value: new T.Color(LOOK.ship.flame[0]) }, cool: { value: new T.Color(LOOK.ship.flame[1]) } },
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    vertexShader: 'varying float back; varying vec3 n, see; void main() { back = -position.z; vec4 v = modelViewMatrix * vec4(position, 1.); see = -v.xyz; n = normalMatrix * vec3(position.xy, 0.); gl_Position = projectionMatrix * v; }',
    fragmentShader: `uniform float thrust, time; uniform vec3 hot, cool; varying float back; varying vec3 n, see;
      void main() {
        float facing = abs(dot(normalize(n), normalize(see))), core = pow(facing, 2.5), fade = pow(1. - back, 1.7);
        float ripple = .8 + .2 * sin(back * 34. - time * 60.) * (1. - back);
        gl_FragColor = vec4((mix(cool, hot, core * fade) * (core * 5. + .35) * fade * ripple) * thrust, 1.);
      }`,
  });
}

/* ---------- Shadow ---------- */

/** Plain shapes that cast the ship's shadow in place of the detailed ones, which would cost the iPad ten times as much for the same outline. They sit just under the armour and are never seen themselves. */
const unseen = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
function shadowOf(detailed: T.Group, shape: T.BufferGeometry): void {
  for (const o of detailed.children) o.castShadow = false;
  const mesh = new T.Mesh(shape, unseen);
  mesh.castShadow = true;
  detailed.add(mesh);
}
function hullOutline(): T.BufferGeometry {
  const rings = Array.from({ length: 15 }, (_, i) => lerp(9.7, -9.2, i / 14)), turnsAround = Array.from({ length: 17 }, (_, i) => -PI + i / 16 * 2 * PI);
  const arms = PODS.map(([x, y, z]) => {
    const s = sign(x), run = abs(x) - 1.4, rise = y - ROOT;
    return new T.BoxGeometry(Math.hypot(run, rise), 0.4, 2).rotateZ(s * Math.atan2(rise, run)).translate(s * (1.4 + run / 2), ROOT + rise / 2, z + 0.4).toNonIndexed();
  });
  const parts = [sheet(rings.map(z => turnsAround.map(a => skin(z, a))), true), ...arms];
  for (const g of parts) g.deleteAttribute('uv');
  return mergeGeometries(parts);
}
const podOutline = () => new T.LatheGeometry([[0, -2.6], [0.78, -2.6], [0.55, -1.95], [0.95, -1.2], [1.05, -1.1], [1.05, 1.9], [0.9, 2.1], [0, 1.5]].map(([r, y]) => new T.Vector2(r, y)), 18).rotateX(PI / 2);

/* ---------- The whole ship ---------- */

export type Ship = {
  group: T.Group;
  /** boosters: 0 blows backwards, 1 blows down. legs and ramp: 0 stowed, 1 out. main and lift: engine power, 0 to 1. */
  pose(p: { boosters: number; legs: number; ramp: number; main: number; lift: number; time: number }): void;
  discard(): void;
};
export const LANDED = { boosters: 1, legs: 1, ramp: 0, main: 0, lift: 0, time: 0 };

export function makeShip(accent: string, number = '01'): Ship {
  const group = new T.Group(), body = meshes(model(hull(accent)));
  const flames: { mesh: T.Mesh; material: T.ShaderMaterial; radius: number; long: number; lift: boolean }[] = [];
  const flame = (to: T.Object3D, x: number, y: number, z: number, radius: number, long: number, lift: boolean) => {
    const material = flameMaterial(), mesh = new T.Mesh(flameShape, material);
    mesh.position.set(x, y, z);
    mesh.renderOrder = 3;
    to.add(mesh);
    flames.push({ mesh, material, radius, long, lift });
  };
  shadowOf(body, hullOutline());
  group.add(body);
  for (const s of [1, -1] as const) {
    group.add(lettering('HELIX', s, 5, 2.1, 1.08, 1.5), lettering(number, s, -4.9, 1.7, 1.12, 1.62));
    flame(group, s * 0.66, MIDDLE + 0.3, -9.7, 0.46, 8, false);
  }
  const shapes = { 1: model(booster(1, accent)), '-1': model(booster(-1, accent)) };
  const pods = PODS.map(([x, y, z], i) => {
    const pod = meshes(shapes[x > 0 ? 1 : -1]);
    shadowOf(pod, podOutline());
    pod.position.set(x, y, z);
    pod.scale.setScalar(i < 2 ? 1 : 0.86);
    flame(pod, 0, 0, -2.6, 0.7, 9, true);
    group.add(pod);
    return pod;
  });
  const legs = LEGS.map(([x, z]) => { const l = meshes(model(leg(x, z))); l.position.set(x, 0, z); group.add(l); return l; });
  const door = meshes(model(ramp(accent)));
  door.position.set(RAMP.x, RAMP.y, RAMP.z);
  group.add(door);
  const ship: Ship = {
    group,
    pose({ boosters, legs: out, ramp: down, main, lift, time }) {
      for (const pod of pods) pod.rotation.x = -PI / 2 * boosters;
      for (const l of legs) { l.position.y = (1 - out) * TUCK; l.visible = out > 0.02; }
      door.rotation.z = lerp(PI / 2 + 0.05, -RAMP_DOWN, down); // shut, it stands against the hull and covers the door
      door.scale.x = lerp(0.45, 1, clamp(down * 2.5, 0, 1)); // it slides out of itself as it opens
      for (const f of flames) {
        const power = f.lift ? lift : main;
        f.mesh.visible = power > 0.01;
        f.mesh.scale.set(f.radius, f.radius, f.long * power * (0.94 + 0.06 * sin(time * 71 + f.radius * 9)));
        f.material.uniforms.thrust.value = Math.min(1, power * 1.4);
        f.material.uniforms.time.value = time;
      }
    },
    discard() {
      group.removeFromParent();
      group.traverse(o => { if (o instanceof T.Mesh && o.geometry !== flameShape) o.geometry.dispose(); });
      for (const f of flames) f.material.dispose();
    },
  };
  ship.pose(LANDED);
  return ship;
}
