// The hand drill the commander lands with: its shape, and the part of it that goes round. As with the weapons, the bit points along +z, up is +y, and the right hand closes around 0, 0, 0.
import * as T from 'three';
import { bolts, feel, grip, gunMetal, label, along, plate, ribs, ring, skin, slots, spun } from './guns.ts';
import { LOOK } from './look.ts';
import { around, box, decal, housing, lit, meshes, model, part, pipe, tube, type Model, type Part, type Spot } from './models.ts';

const { PI, sin, cos } = Math, C = LOOK.model, A = LOOK.accent, G = LOOK.guns;
/** How high over the hand the bit turns. */
const AXIS = 0.105;
/** tip: the end of the bit. fore: where the left hand holds the side handle. */
export const DRILL: { tip: Spot; fore: Spot } = { tip: [0, AXIS, 0.94], fore: [0.155, 0.135, 0.3] };

/** One edge of steel that winds around the bit. r0 to r1: from the core outwards. */
function flute(from: number, to: number, r0: number, r1: number, thick: number, turns: number, start: number): Part {
  const n = Math.round(turns * 20), at: number[] = [];
  const corner = (i: number, r: number, z: number): Spot => { const u = i / n, a = start + u * turns * 2 * PI; return [cos(a) * r, sin(a) * r, from + (to - from) * u + z]; };
  const four = (i: number): Spot[] => [corner(i, r0, -thick), corner(i, r1, -thick * 0.55), corner(i, r1, thick * 0.55), corner(i, r0, thick)];
  for (let i = 0; i < n; i++) {
    const a = four(i), b = four(i + 1);
    for (const k of [0, 1, 2]) at.push(...a[k], ...a[k + 1], ...b[k + 1], ...a[k], ...b[k + 1], ...b[k]);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  shape.computeVertexNormals();
  return part(shape, [G.steel]);
}

/** What stands still: motor, gears, handles and battery. */
const body = (): Part[] => [
  ...grip(),
  // The motor: a dark core between white shells, with slots at the back for its air.
  plate([[-0.16, 0.05], [-0.175, 0.085], [-0.165, 0.155], [-0.13, 0.178], [0.16, 0.178], [0.215, 0.158], [0.215, 0.052], [0.12, 0.026], [-0.1, 0.026]], 0.088, C.band, 0, 0.008),
  ...skin([[-0.07, 0.05], [-0.095, 0.085], [-0.09, 0.15], [-0.06, 0.17], [0.03, 0.17], [0.005, 0.05]], 0.043, 0.014, C.hull, 0.005), ...skin([[0.018, 0.05], [0.043, 0.17], [0.15, 0.17], [0.204, 0.15], [0.204, 0.06], [0.14, 0.05]], 0.043, 0.014, C.hull, 0.005),
  plate([[-0.12, 0.174], [-0.11, 0.196], [0.11, 0.196], [0.15, 0.174]], 0.05, C.hull, 0, 0.005), box(0.012, 0.004, 0.16, A, 0, 0.1975, 0),
  ...slots(5, -0.152, 0.0125, 0.112, 0.0445, 0.0055, 0.056, -0.15), ...ribs(5, -0.146, 0.0125, 0.112, 0.0455, 0.056, C.frame, -0.15),
  plate([[-0.155, 0.045], [-0.185, 0.085], [-0.172, 0.162], [-0.15, 0.178], [-0.16, 0.15], [-0.168, 0.09], [-0.145, 0.05]], 0.094, C.tyre, 0, 0.004),
  ...bolts(0.0575, [-0.055, 0.155], [0.06, 0.155], [0.185, 0.14], [0.185, 0.07], [-0.06, 0.064]),
  // The battery under the hand, held by an orange catch.
  plate([[-0.085, -0.092], [-0.09, -0.108], [0.07, -0.122], [0.066, -0.1]], 0.068, C.frame, 0, 0.004), housing(0.094, 0.07, 0.19, 0.012, C.dark, 0, -0.15, -0.004, 0.08), ...[-1, 1].map(s => housing(0.006, 0.046, 0.15, 0.002, C.hull, s * 0.048, -0.15, -0.004, 0.08)), box(0.05, 0.02, 0.01, A, 0, -0.135, 0.094, 0.08),
  ...[0, 1, 2, 3].map(i => lit(box(0.007, 0.006, 0.002, C.airGlow, -0.018 + i * 0.012, -0.161, 0.0935, 0.08), 1.6)),
  // Gears in a ribbed steel nose.
  spun([[0, 0.205], [0.07, 0.205], [0.074, 0.216], [0.074, 0.246], [0.063, 0.262], [0.056, 0.35], [0.047, 0.366], [0, 0.366]], AXIS, G.steel, 24), ...[0.276, 0.292, 0.308, 0.324].map(z => ring(0.0595 - (z - 0.276) * 0.06, 0.0042, AXIS, z, C.dark)), ring(0.0735, 0.0045, AXIS, 0.231, A),
  ...around(6, (_, x, y) => [along(0.006, 0.2, 0.222, AXIS + y * 0.066, C.dark, 8, x * 0.066)]),
  // The side handle for the left hand, clamped around the nose, and a rod that shows how deep it is.
  ring(0.066, 0.0125, AXIS, 0.3, C.dark), housing(0.05, 0.04, 0.034, 0.006, C.dark, 0.083, AXIS + 0.008, 0.3), tube(0.0125, 0.0125, 0.06, 12, G.steel, 0.1, 0.117, 0.3, 0, 0, -1.3), tube(0.0205, 0.0185, 0.125, 16, C.tyre, 0.178, 0.14, 0.3, 0, 0, -1.3), ...[0, 1, 2, 3, 4].map(i => tube(0.0222, 0.0222, 0.006, 16, C.band, 0.136 + i * 0.02, 0.1285 + i * 0.0056, 0.3, 0, 0, -1.3)), tube(0.028, 0.026, 0.012, 16, A, 0.242, 0.158, 0.3, 0, 0, -1.3),
  along(0.005, 0.24, 0.6, AXIS + 0.064, G.steel, 8, -0.042), box(0.016, 0.016, 0.03, A, -0.042, AXIS + 0.064, 0.3),
  pipe(0.007, C.tyre, [-0.03, 0.02, -0.1], [-0.05, -0.02, -0.115], [-0.045, -0.08, -0.1], [-0.03, -0.12, -0.085]),
];
/** What goes round, drawn around its own axis: the chuck, the bit and its hard teeth. */
const turning = (): Part[] => [
  spun([[0, 0.366], [0.046, 0.366], [0.05, 0.372], [0.05, 0.418], [0.043, 0.43], [0.03, 0.468], [0, 0.468]], 0, C.dark, 24), ...around(12, (a, x, y) => [box(0.006, 0.006, 0.036, C.frame, x * 0.05, y * 0.05, 0.395, 0, 0, -a)]), ring(0.0445, 0.0035, 0, 0.428, A), ...around(3, (a, x, y) => [box(0.016, 0.02, 0.05, G.steel, x * 0.024, y * 0.024, 0.462, 0, 0, -a)]),
  along(0.0165, 0.46, 0.9, 0, G.steel, 12), flute(0.5, 0.905, 0.012, 0.0425, 0.013, 3, 0), flute(0.5, 0.905, 0.012, 0.0425, 0.013, 3, PI),
  spun([[0, 0.885], [0.041, 0.89], [0.043, 0.9], [0.034, 0.916], [0.012, 0.928], [0, 0.94]], 0, C.frame, 16), ...around(4, (a, x, y) => [box(0.013, 0.02, 0.026, C.drill, x * 0.031, y * 0.031, 0.912, 0, 0, -a)]),
];

export type Drill = { group: T.Group; bit: T.Object3D; shapes: T.BufferGeometry[] };
/** One drill. bit: turn it around z. */
export function makeDrill(): Drill {
  const metal = gunMetal(), body0 = model(body().map(feel), [...label('HX-D1', 0.066, 0.019, 0.105, 0.132, 0.0575), ...label('HELIX TOOLS', 0.066, 0.0075, 0.105, 0.112, 0.0575), decal('@', 0.02, 0.028, [0.0576, 0.11, -0.03], 0, PI / 2, C.dark), decal('@', 0.02, 0.028, [-0.0576, 0.11, -0.03], 0, -PI / 2, C.dark)]), group = meshes(body0), m: Model = model(turning().map(feel));
  (group.children[0] as T.Mesh).material = metal;
  const bit = new T.Mesh(m.solid, metal);
  bit.position.y = AXIS;
  group.add(bit);
  return { group, bit, shapes: [body0.solid, ...body0.decals.map(d => d.shape), m.solid] };
}
