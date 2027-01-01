// The HELIX ship: a long white hull with hard edges, a black glass nose, and four engine pods on swept arms that swivel to land.
// The nose points along +z. y = 0 is the ground when it stands on its legs.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawEmblem } from './helix.ts';
import { LOOK } from './look.ts';
import { RAMP, RAMP_DOWN } from './flight.ts';
import { BENT, bending } from './round.ts';
import { kitMaterial } from './surfaces.ts';
import { clamp, lerp, smooth } from './maths.ts';
import { around, as, ball, box, hoop, lit, meshes, model, part, tube, turned, type Finish, type Part, type Spot } from './models.ts';
import { ARMOUR, armour, lifted, roundBody, sheet, through, wing, type Edge, type Rib } from './surface.ts';

const { sin, abs, sign, max, min, PI } = Math;
const C = LOOK.model, WHITE = C.hull, GREY = LOOK.ship.grey, BLACK = LOOK.ship.black;
const GLOSS: Finish = [0.85, 0.07, 0, 0], GEAR: Finish = [0.8, 0.45, 0.5, 0], SATIN: Finish = [0.35, 0.42, 0, 0], STRIPE: Finish = [0.2, 0.4, 0, 0];

/* ---------- The shape of the hull ---------- */

const MIDDLE = 3.75; // height of the hull's centre line when landed
// From nose to tail: [along, half width, height above the centre line, depth below it, centre line shift]
const STATIONS = [
  [9.8, 0.03, 0.03, 0.03, -0.74], [9.6, 0.34, 0.17, 0.2, -0.71], [9.1, 0.68, 0.38, 0.4, -0.63], [8, 1.12, 0.84, 0.68, -0.43], [6.4, 1.56, 1.34, 0.98, -0.18], [4.4, 1.92, 1.68, 1.24, -0.03],
  [1.6, 2.14, 1.8, 1.42, 0], [-1.6, 2.12, 1.76, 1.42, 0.02], [-4.6, 1.86, 1.56, 1.22, 0.1], [-7.2, 1.44, 1.24, 0.94, 0.22], [-9.2, 1.04, 0.92, 0.7, 0.32]];
/** Hard edges that sweep from nose to tail, as angles: 0 is on top, PI underneath. The hull is flat between them, and the plates end at them. */
const seam = (...rows: number[][]) => (z: number) => through(rows, z, 1);
const ROOF = 0.6, SHOULDER = seam([9.4, 1.2], [6, 1.06], [2, 0.98], [-3, 0.94], [-9, 0.86]), FLANK = seam([9.4, 1.72], [6, 1.84], [1, 1.93], [-9, 1.98]), KEEL = seam([9.4, 2.2], [6, 2.45], [0, 2.6], [-9, 2.5]);
/** A point on the hull at angle a; negative angles are the other side. */
const skin = lifted((z, a) => {
  const [w, up, down, shift] = [1, 2, 3, 4].map(k => through(STATIONS, z, k)), turn = abs(a);
  // The corners of the cross-section: [angle, how far out, how far up or down].
  const corners = [[0, 0, up], [ROOF, 0.5 * w, 0.93 * up], [SHOULDER(z), 0.94 * w, 0.36 * up], [FLANK(z), w, -0.3 * down], [KEEL(z), 0.62 * w, -0.94 * down], [PI, 0, -down]];
  let i = 0;
  while (i < 4 && corners[i + 1][0] < turn) i++;
  const from = corners[i], to = corners[i + 1], t = (turn - from[0]) / (to[0] - from[0]), bow = 0.05 * w * 4 * t * (1 - t) * (i ? 1 : 0);
  return [sign(a) * (lerp(from[1], to[1], t) + (i === 4 ? 0 : bow)), MIDDLE + shift + lerp(from[2], to[2], t) + (i === 1 ? bow : i === 3 ? -bow : 0), z];
});
const canopy = (z: number) => z > 4.9 ? 0.98 * min(1, (z - 4.9) / 2.9) : 0;
const gapAt = (z: number, gap: number) => gap / max(0.3, through(STATIONS, z, 1));
const past = (e: Edge, gap: number): Edge => z => (typeof e === 'number' ? e : e(z)) + gapAt(z, gap);

const SLANT = 0.42, SEAM = 0.014, PALE = LOOK.ship.pale;
const plate = (s: 1 | -1, z0: number, z1: number, a0: Edge, a1: Edge, colour: string, lift = 0.04, finish: Finish = ARMOUR) => armour(skin, z0, z1, past(a0, SEAM), past(a1, -SEAM), colour, { side: s, lift, slant: SLANT, finish });
/** A row of plates between two hard edges. Each is [front, back, colour], and a gap in the list leaves the machinery open. */
const row = (s: 1 | -1, a0: Edge, a1: Edge, list: [number, number, string][]) => list.map(([z0, z1, colour]) => plate(s, z0 - 0.02, z1 + 0.02, a0, a1, colour));
const both = (make: (side: 1 | -1) => Part[]): Part[] => [...make(1), ...make(-1)];

/** Engine pods, by their hinge: a wide low pair in front, a high pair behind. */
const PODS: Spot[] = [[4.5, 3.75, -1.2], [-4.5, 3.75, -1.2], [3.75, 5.45, -6.3], [-3.75, 5.45, -6.3]];
const ROOT = 4.1; // where the wings leave the hull
/** The wing that carries a pod. It leaves the hull level and curves up to the hinge. */
const ribs = ([px, py, pz]: Spot) => (t: number): Rib => {
  const s = sign(px), melt = max(0, 1 - t * 1.5), tip = max(0, t - 0.6) / 0.4;
  return { x: s * lerp(1.35, abs(px) - 0.9, t), y: ROOT + (py - ROOT) * t * t * (3 - 2 * t), z: pz + 0.45 * (1 - t) ** 2, chord: 1.5 + 0.8 * (1 - t) + 0.9 * melt ** 2 + 0.2 * tip, thick: 0.34 + 0.4 * melt ** 2 + 0.2 * tip };
};

/* ---------- The hull ---------- */

let seed = 5;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** A plain block, for small machinery where a bevel would never be seen. */
const block = (w: number, h: number, d: number, colour: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): Part => as(GEAR, part(new T.BoxGeometry(w, h, d), [colour, x, y, z, rx, ry, rz]));
const ringOf = (radius: number, thick: number, colour: string, x: number, y: number, z: number): Part => part(new T.TorusGeometry(radius, thick, 6, 30), [colour, x, y, z]);

/** A thin pipe through some points. The ship has over a hundred, so each is kept to few faces. */
const rod = (thick: number, colour: string, ...points: Spot[]): Part => part(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))), points.length * 2, thick, 5), [colour]);
/** Machinery scattered over a patch of hull, some of it deep and some close to the surface. */
function gear(z0: number, z1: number, a0: number, a1: number, count: number, deep = 0.14): Part[] {
  return Array.from({ length: count }, () => {
    const z = lerp(z0, z1, random()), a = lerp(a0, a1, random()), long = 0.1 + random() * 0.36, pick = random(), [x, y] = skin(z, a, -deep * random());
    const colour = pick < 0.3 ? C.frame : pick < 0.5 ? C.metal : pick < 0.62 ? GREY : C.dark;
    return pick < 0.7 ? block(0.1 + random() * 0.14, 0.08 + random() * 0.2, long, colour, x, y, z, 0, 0, -a) : as(GEAR, tube(0.04 + random() * 0.05, 0.06, long, 8, C.metal, x, y, z, PI / 2));
  });
}
/** An open bay in the side: ribs, pipes, tanks, clutter and work lights, set down into the hull. */
function bay(s: 1 | -1, z0: number, z1: number, a0: number, a1: number, accent: string): Part[] {
  const at = (z: number, v: number, lift: number) => skin(z, s * lerp(a0, a1, v), lift), ribs = Math.round((z0 - z1) / 0.62);
  return [
    ...Array.from({ length: ribs }, (_, i) => rod(0.045, C.frame, at(lerp(z0, z1, (i + 0.5) / ribs), 0, -0.06), at(lerp(z0, z1, (i + 0.5) / ribs), 0.5, -0.03), at(lerp(z0, z1, (i + 0.5) / ribs), 1, -0.06))),
    rod(0.05, C.metal, at(z0, 0.2, -0.1), at((z0 + z1) / 2, 0.24, -0.08), at(z1, 0.2, -0.1)), rod(0.03, accent, at(z0, 0.34, -0.1), at((z0 + z1) / 2, 0.3, -0.07), at(z1, 0.36, -0.1)), rod(0.06, GREY, at(z0, 0.82, -0.1), at((z0 + z1) / 2, 0.8, -0.08), at(z1, 0.82, -0.1)),
    ...[0.3, 0.72].map(k => { const [x, y, z] = at(lerp(z0, z1, k), 0.56, -0.1); return tube(0.15, 0.15, (z0 - z1) * 0.26, 14, k < 0.5 ? WHITE : C.metal, x, y, z, PI / 2); }),
    ...gear(z0 - 0.1, z1 + 0.1, s * a0, s * a1, Math.round((z0 - z1) * 14)),
    ...[0.12, 0.52, 0.9].map(k => { const [x, y, z] = at(lerp(z0, z1, k), 0.06, -0.02); return lit(box(0.04, 0.04, 0.16, C.window, x, y, z), 5); }),
  ];
}

function hull(accent: string): Part[] {
  seed = 5;
  const rings = [9.7, 9.5, 9.2, ...Array.from({ length: 24 }, (_, i) => lerp(8.8, -9.2, i / 23))];
  const core = (z: number) => {
    const edges = [0, ROOF, SHOULDER(z), FLANK(z), KEEL(z), PI], turns = edges.flatMap((e, i) => i ? [(edges[i - 1] + e) / 2, e] : [e]), sunk = -min(0.19, through(STATIONS, z, 1) * 0.2);
    return [...turns.slice(1).reverse().map(a => skin(z, -a, sunk)), ...turns.map(a => skin(z, a, sunk))];
  };
  const inside = rings.map(core), DULL: Finish = [0.5, 0.5, 0.6, 0];
  const p: Part[] = [as([0.7, 0.55, 0.5, 0], part(sheet([...inside, inside[0].map((): Spot => [0, MIDDLE + 0.42, -9])], true, 0.4), [C.dark]))];
  // Nose: a black heat-proof wedge, then black glass in flat panes with a frame between them.
  p.push(as(SATIN, box(0.3, 0.2, 0.3, BLACK, 0, MIDDLE - 0.72, 9.62)), armour(skin, 8.95, 4.95, z => -min(canopy(z), ROOF - 0.03), z => min(canopy(z), ROOF - 0.03), C.solarCell, { lift: 0.03, finish: GLOSS, corner: 0 }));
  for (const [z, wide] of [[8.1, 0.56], [7.1, 0.56], [6.2, 0.4]]) p.push(armour(skin, z, z - 0.05, -wide, wide, BLACK, { lift: 0.05, corner: 0, finish: SATIN }));
  p.push(...both(s => [
    ...[[0, ROOF], [ROOF, SHOULDER], [SHOULDER, FLANK], [FLANK, KEEL], [KEEL, PI]].map(([a, b]) => armour(skin, 9.68, 9.02, a as Edge, past(b as Edge, -0.01), BLACK, { side: s, lift: 0.03, deep: 0.02, corner: 0, finish: SATIN })),
    armour(skin, 8.95, 6.75, ROOF + 0.01, canopy, C.solarCell, { side: s, lift: 0.03, finish: GLOSS, corner: 0 }),
    // Roof, shoulder, side and lower side, front to back.
    ...row(s, z => max(canopy(z), 0.2), ROOF, [[6.1, 3.7, WHITE], [3.7, 0.9, PALE], [0.9, -1.2, WHITE], [-1.2, -3.1, GREY], [-3.1, -6, WHITE], [-6, -8.7, PALE]]),
    ...row(s, z => max(canopy(z), ROOF), SHOULDER, [[8.2, 5.6, WHITE], [5.6, 3.2, WHITE], [3.2, 1.7, PALE], [1.7, -0.5, WHITE], [-0.5, -1.9, WHITE], [-1.9, -4.2, PALE], [-4.2, -6.4, WHITE], [-6.4, -8.7, GREY]]),
    ...row(s, past(SHOULDER, 0.05), FLANK, [[8.7, 6.5, WHITE], [6.5, 3.6, WHITE], [3.6, 3.2, GREY], [0.8, 0.3, GREY], [0.3, -2.5, WHITE], [-2.5, -3.5, PALE], ...(s > 0 ? [] : [[-3.5, -6, WHITE]] as [number, number, string][]), [-6, -7.6, WHITE]]),
    ...row(s, FLANK, KEEL, [[8.6, 6.2, GREY], [6.2, 3.5, GREY], [3.5, 0.6, PALE], [0.6, -2, GREY], [-2, -4.4, PALE], [-4.4, -7.4, GREY]]),
    ...row(s, KEEL, PI, [[8.6, 5.6, BLACK], [5.6, 2.4, BLACK], [2.4, -1.4, BLACK], [-1.4, -4.8, BLACK], [-4.8, -8.2, BLACK]]).map(q => as([0.35, 0.6, 0.8, 0], q)),
    // The house colour is a hairline along the shoulder edge, with one short bold block behind the name.
    armour(skin, 8.4, -7.5, past(SHOULDER, 0.012), past(SHOULDER, 0.04), accent, { side: s, lift: 0.03, corner: 0, finish: STRIPE }), plate(s, 3.55, 3.25, past(SHOULDER, 0.1), z => FLANK(z) - 0.06, accent, 0.052, STRIPE),
    // Open bays: the tail on the left, two on the right, where there is no door.
    ...(s > 0 ? bay(s, -3.55, -5.95, 1, 1.9, accent) : bay(s, 3.1, 0.9, 1.04, 1.86, accent)),
    ...gear(-7.7, -9.1, s * 0.95, s * 2.4, 34, 0.18), ...gear(-8.75, -9.15, s * 0.2, s * 0.9, 12), ...gear(-7.5, -8.8, s * 2, s * 2.5, 12),
    // Hatches, vents and thruster blocks on top of the plates.
    armour(skin, 5.1, 4.2, 0.72, 0.94, PALE, { side: s, lift: 0.06, deep: 0, corner: 0.06 }), armour(skin, -0.8, -1.7, 0.7, 0.86, GREY, { side: s, lift: 0.06, deep: 0, corner: 0.06 }), armour(skin, -4.5, -5.2, 0.28, 0.5, GREY, { side: s, lift: 0.06, deep: 0, corner: 0.06 }),
    ...[0, 1, 2, 3, 4].flatMap(i => [armour(skin, 0.6 - i * 0.16, 0.5 - i * 0.16, 0.7, 0.88, C.dark, { side: s, lift: 0.055, deep: 0, corner: 0, finish: DULL }), armour(skin, -6.5 - i * 0.14, -6.58 - i * 0.14, 1.2, 1.7, C.dark, { side: s, lift: 0.055, deep: 0, corner: 0, finish: DULL }), armour(skin, 7.7 - i * 0.12, 7.63 - i * 0.12, 1.95, 2.15, C.dark, { side: s, lift: 0.055, deep: 0, corner: 0, finish: DULL })]),
    ...[6.9, -7.2].flatMap(z => { const [x, y] = skin(z, s * 1.62, 0.06); return [as(GEAR, box(0.1, 0.3, 0.42, C.dark, x, y, z)), ...[-0.1, 0.1].map(k => as([0.9, 0.3, 0, 0], tube(0.04, 0.07, 0.1, 12, C.metal, x + s * 0.07, y, z + k, 0, 0, s * PI / 2)))]; }),
    // Three small windows by the cockpit, and running lights.
    ...[8, 7.62, 7.24].map(z => armour(skin, z, z - 0.28, 1.27, 1.37, C.window, { side: s, lift: 0.05, deep: 0, corner: 0.03, slant: SLANT, finish: [0, 0.5, 0, 2.6] })),
    lit(ball(0.06, s > 0 ? LOOK.ship.starboard : LOOK.ship.port, ...skin(6.3, s * 1.75, 0.08)), 7),
  ]));
  // The spine: an open trench with tanks, straps, a hatch, a sensor and masts.
  const top = (z: number, lift = 0) => skin(z, 0, lift)[1];
  p.push(
    ...gear(4.6, 2.9, -0.15, 0.15, 14, 0.1), ...gear(1.2, -1, -0.16, 0.16, 26, 0.1), ...gear(-4.2, -8.6, -0.16, 0.16, 44, 0.1), ...[-0.11, 0.11].map(a => rod(0.035, C.metal, skin(4.7, a, 0), skin(-2, a, 0), skin(-8.6, a, 0))),
    tube(0.5, 0.56, 0.16, 32, PALE, 0, top(2, 0.06), 2), hoop(0.4, 0.03, accent, 0, top(2, 0.15), 2), as(GEAR, box(0.46, 0.05, 0.1, C.dark, 0, top(2, 0.16), 2)),
    ...[-0.26, 0.26].map(x => turned([[0, -1.3], [0.16, -1.3], [0.23, -1.2], [0.23, 1.2], [0.16, 1.3], [0, 1.3]], 18, x > 0 ? WHITE : GREY, x, top(-2.6, 0.12), -2.6, PI / 2)), ...[-3.5, -2.6, -1.7].map(z => as(GEAR, box(1.08, 0.1, 0.1, C.dark, 0, top(z, 0.32), z))),
    as(GEAR, box(0.5, 0.34, 0.8, C.frame, 0, top(-6.2, 0.14), -6.2)), as(ARMOUR, box(0.56, 0.1, 0.5, WHITE, 0, top(-6.2, 0.36), -6.1)), tube(0.02, 0.045, 1.7, 8, C.metal, 0.16, top(-6.4, 1.1), -6.5), tube(0.012, 0.025, 1.1, 8, C.metal, -0.16, top(-6.4, 0.8), -6.2), lit(ball(0.05, C.signal, 0.16, top(-6.4, 1.97), -6.5), 7),
    ...[-0.1, 0.1].map(x => tube(0.01, 0.02, 0.9, 6, C.metal, x, top(3.9, 0.45), 3.9, -0.3)),
    turned([[0.04, 0], [0.24, 0.05], [0.4, 0.18], [0.38, 0.19], [0.03, 0.04]], 24, WHITE, 0, top(-0.6, 0.34), -0.6, 0.7), tube(0.05, 0.09, 0.36, 10, C.frame, 0, top(-0.6, 0.16), -0.6),
  );
  p.push(...both(s => [2.4, -0.4].map(z => { const [x, y] = skin(z, s * 2.8, 0.05); return lit(box(0.1, 0.05, 1, C.lamp, x, y, z), 3.5); })));
  // Arms out to the engine pods: dark structure, white covers above and below, a cable run between them.
  p.push(...PODS.flatMap(at => {
    const rib = ribs(at), s = sign(at[0]), above = (t: number, z: number, up: number): Spot => { const r = rib(t); return [r.x, r.y + r.thick / 2 + up, r.z + z * r.chord]; };
    const cover = (from: number, to: number, front: number, back: number, colour: string, finish = ARMOUR) => wing(t => { const r = rib(t); return { ...r, z: r.z + (front + back) / 2 * r.chord, chord: (front - back) * r.chord, thick: r.thick + 0.1 }; }, from, to, 3, colour, finish);
    return [wing(rib, 0, 1, 8, C.dark, GEAR), cover(0.12, 0.5, 0.5, 0.06, WHITE), cover(0.52, 0.86, 0.47, 0.06, PALE), cover(0.12, 0.62, -0.1, -0.48, WHITE), cover(0.64, 0.86, -0.1, -0.44, GREY), cover(0.885, 0.93, 0.44, -0.44, accent, STRIPE),
      rod(0.045, C.metal, above(0.1, -0.01, 0.02), above(0.5, -0.01, 0.02), above(0.97, -0.01, 0.02)), as(GEAR, tube(0.42, 0.42, 0.4, 20, C.frame, s * (abs(at[0]) - 0.95), at[1], at[2], 0, 0, PI / 2))];
  }));
  // Two fixed engines at the tail.
  p.push(...both(s => bell(s * 0.5, MIDDLE + 0.42, -9, 0.46)));
  // The door on the left side, with a lit frame.
  const [x, y] = skin(2, 1.38);
  p.push(as([0, 0.8, 0, 0], box(0.1, 1.5, 1.6, C.dark, x - 0.22, y - 0.2, 2)), ...[2.96, 1.04].map(z => rod(0.045, C.metal, skin(z, 1.05, -0.06), skin(z, 1.45, -0.04), skin(z, 1.85, -0.06))), lit(box(0.06, 1.1, 1.1, C.window, x - 0.17, y - 0.12, 2), 0.7), lit(box(0.08, 0.06, 1.5, C.window, x - 0.1, y + 0.5, 2), 4.5));
  return p;
}

/** An engine bell facing backwards. */
const bell = (x: number, y: number, z: number, r: number): Part[] => [
  turned([[r * 0.5, 0.2], [r * 0.62, 0.05], [r * 0.95, -0.7], [r * 1.02, -0.72], [r * 0.72, 0.1], [r * 0.7, 0.3]], 32, C.metal, x, y, z, PI / 2),
  ringOf(r * 0.86, 0.035, C.dark, x, y, z - 0.4), ringOf(r * 0.76, 0.03, C.dark, x, y, z - 0.18)];

/* ---------- Boosters, legs, ramp ---------- */

const POD = [[2.3, 1.06], [1.7, 1.2], [0.7, 1.24], [-0.2, 1.16], [-1.2, 0.98], [-2.1, 0.78]]; // [along, radius]
const podSkin = roundBody(POD);
/** A side booster, centred on its hinge, blowing backwards along -z. An armoured cowl in front, a dark collar, and bare engine behind. */
function booster(side: 1 | -1, accent: string): Part[] {
  const lie = (points: [number, number][], colour: string, finish?: Finish) => { const p = turned([...points].reverse(), 32, colour, 0, 0, 0, PI / 2); return finish ? as(finish, p) : p; };
  const turn = 2 * PI / 6, cowl = (i: number, z0: number, z1: number, colour: string, lift = 0.05) => armour(podSkin, z0, z1, (i + 0.01) * turn, (i + 0.99) * turn, colour, { lift, deep: 0.1, corner: 0.05 });
  const p: Part[] = [
    lie([[0, 1.5], [0.4, 1.5], [0.76, 1.3], [1.1, 1.2], [1.12, 0.1], [0.86, -0.1], [0.72, -1.5], [0.66, -2.05], [0, -2.05]], C.dark, GEAR),
    // Intake: a sharp metal lip, fan blades, and a pointed hub.
    lie([[0.74, 1.25], [0.8, 1.95], [0.95, 2.4], [1, 2.4], [1.1, 2.24], [1.14, 2.02], [1.06, 2]], C.metal, [0.75, 0.28, 0, 0]), lie([[0, 2.05], [0.14, 1.82], [0.3, 1.6], [0.3, 1.3]], GREY, ARMOUR),
    ...around(16, (a, x, z) => [as(GEAR, part(new T.BoxGeometry(0.03, 0.5, 0.26), [C.metal, x * 0.54, z * 0.54, 1.5, 0, 0.7, -a]))]),
    // The collar: a band of the house colour, then black glass.
    lie([[1.05, 0.62], [1.265, 0.62], [1.265, 0.5], [1.05, 0.5]], accent, STRIPE), lie([[1.05, 0.48], [1.235, 0.48], [1.2, 0.02], [1.05, 0.02]], C.solarCell, GLOSS),
    // Bare engine: tanks, pipes and brackets around the core, two rings to hold them, and the nozzle.
    ...around(9, (a, x, z, i) => [i % 3 ? tube(0.13, 0.13, 1, 12, i % 3 === 1 ? C.metal : GREY, x * 0.93, z * 0.93, -0.62, PI / 2) : as(GEAR, box(0.34, 0.2, 0.9, C.frame, x * 0.92, z * 0.92, -0.6, 0, 0, -a))]),
    ...around(9, (a, x, z, i) => [rod(0.035, i % 3 ? C.metal : accent, [x * 1.08, z * 1.08, 0], [x * 1.06, z * 1.06, -0.7], [x * 0.84, z * 0.84, -1.4], [x * 0.74, z * 0.74, -1.95])], 0.35),
    ...around(14, (a, x, z, i) => [block(0.12, 0.1, 0.22 + (i * 7 % 4) * 0.08, i % 2 ? C.frame : C.metal, x * 0.8, z * 0.8, -1.5 + (i * 5 % 3) * 0.12, 0, 0, -a)], 0.1),
    ringOf(1.02, 0.04, C.frame, 0, 0, -0.28), ringOf(1, 0.04, C.frame, 0, 0, -1), ringOf(0.8, 0.05, C.metal, 0, 0, -1.8),
    ...bell(0, 0, -1.95, 0.76),
  ];
  for (let i = 0; i < 6; i++) p.push(cowl(i, 1.98, 1.24, i % 3 === 1 ? PALE : WHITE), cowl(i + 0.5, 1.2, 0.66, i % 3 === 2 ? GREY : WHITE));
  // Armour left on over part of the engine, on the outside and on top.
  for (const i of side > 0 ? [1, 5] : [0, 4]) p.push(armour(podSkin, -0.04, -1.15, i * turn + 0.05, (i + 1) * turn - 0.05, i === 1 || i === 4 ? WHITE : PALE, { lift: 0.08, deep: 0.08, corner: 0.12 }));
  p.push(tube(0.3, 0.36, 0.14, 28, GREY, side * 1.24, 0, 0.24, 0, 0, -side * PI / 2), as(GEAR, tube(0.17, 0.17, 0.08, 6, C.dark, side * 1.34, 0, 0.24, 0, 0, PI / 2)), as(GEAR, tube(0.46, 0.46, 0.5, 24, C.frame, -side * 1.02, 0, 0, 0, 0, PI / 2)),
    lit(ball(0.05, side > 0 ? LOOK.ship.starboard : LOOK.ship.port, side * 0.88, 0.92, 1.5), 7));
  return p;
}

/* Landing gear: a dark well in the belly, two doors over it, and a leg that swings down out of it. */
const GEAR_AT: [number, number][] = [[0.68, 4.6], [-0.68, 4.6], [0.64, -4.4], [-0.64, -4.4]]; // where each leg hinges
const WELL = { wide: 0.72, long: 2.7 }, SPLAY = 0.38, RAKE = 0.14;
/** The height of the belly beside a leg, and how it slopes along the well. */
function belly(x: number, z: number): { y: number; middle: number; slope: number } {
  const under = (z: number) => { const [cx, cy] = skin(z, KEEL(z)), low = skin(z, PI)[1]; return lerp(low, cy, abs(x) / cx); };
  const middle = z - sign(z) * (WELL.long / 2 - 0.35), a = under(middle + 1), b = under(middle - 1);
  return { y: (a + b) / 2, middle, slope: -Math.atan2(a - b, 2) };
}
const well = (): Part[] => [
  as([0.2, 0.9, 0, 0], box(WELL.wide, 0.05, WELL.long, '#050608')), ...[-0.3, 0.3].map(x => as(GEAR, box(0.05, 0.05, WELL.long, C.frame, x, -0.02, 0))),
  ...[-1, -0.35, 0.3, 0.95].map(z => as(GEAR, box(WELL.wide, 0.05, 0.05, C.frame, 0, -0.01, z))), lit(box(0.3, 0.03, 0.05, C.window, 0, -0.03, 1.2), 4)];
/** One door, hinged along its outer edge at x = 0 and reaching towards the other. */
const wellDoor = (side: 1 | -1, accent: string): Part[] => [
  as(ARMOUR, box(WELL.wide / 2, 0.035, WELL.long, GREY, -side * WELL.wide / 4, 0, 0)), as(STRIPE, box(0.03, 0.04, WELL.long, accent, -side * (WELL.wide / 2 - 0.02), 0, 0)),
  ...[-0.9, 0, 0.9].map(z => as(GEAR, box(WELL.wide / 2 - 0.08, 0.05, 0.08, C.frame, -side * WELL.wide / 4, 0.03, z)))];
/** The upper half of a leg, hanging down from its hinge: a cast sleeve under white covers, a folding brace, and hoses. k is the way it faces along the ship. */
const upperLeg = (k: number): Part[] => [
  as(GEAR, tube(0.17, 0.17, 0.62, 16, C.frame, 0, 0, 0, 0, 0, PI / 2)), as(GEAR, tube(0.15, 0.13, 1.35, 16, C.dark, 0, -0.68, 0)), as(GEAR, tube(0.18, 0.18, 0.1, 16, C.metal, 0, -1.33, 0)), as(GEAR, tube(0.18, 0.18, 0.08, 16, C.frame, 0, -0.72, 0)),
  as(ARMOUR, box(0.3, 0.9, 0.07, WHITE, 0, -0.62, k * 0.17)), as(ARMOUR, box(0.22, 0.24, 0.06, PALE, 0, -1.18, k * 0.16)), ...[-0.18, 0.18].map(x => as(ARMOUR, box(0.05, 0.8, 0.26, PALE, x, -0.56, 0.02 * k))),
  // The brace runs back up into the well, with a ram beside it.
  ...[-0.1, 0.1].map(x => as(GEAR, rod(0.045, C.frame, [x, -1.02, -k * 0.12], [x, -0.5, -k * 0.62], [x, 0.02, -k * 1.1]))), as([0.9, 0.22, 0, 0], rod(0.05, C.metal, [0, -0.72, -k * 0.14], [0, -0.38, -k * 0.42], [0, -0.05, -k * 0.7])), as(GEAR, box(0.3, 0.12, 0.12, C.dark, 0, -0.5, -k * 0.62)),
  ...[-0.13, 0.13].map(x => rod(0.02, C.dark, [x, -0.1, k * 0.1], [x * 1.5, -0.7, -k * 0.12], [x, -1.35, -k * 0.1]))];
/** The lower half slides out of the upper one: a bright piston, a scissor link behind it, and the ankle. */
const lowerLeg = (k: number, long: number): Part[] => [
  as([0.95, 0.16, 0, 0], tube(0.095, 0.095, long, 18, C.metal, 0, -long / 2, 0)), as(GEAR, tube(0.14, 0.12, 0.22, 16, C.frame, 0, -long + 0.12, 0)), as(GEAR, tube(0.1, 0.1, 0.44, 14, C.metal, 0, -long, 0, 0, 0, PI / 2)),
  ...[-0.08, 0.08].map(x => as(GEAR, rod(0.03, C.frame, [x, -long + 0.12, -k * 0.1], [x, -long + 0.42, -k * 0.36], [x, -long + 0.76, -k * 0.12])))];
const FOOT = 0.26; // from the ankle down to the ground
/** A broad pad with four toes, so it doesn't sink into dust. */
const foot = (): Part[] => [
  ...[-0.27, 0.27].map(x => as(GEAR, box(0.09, 0.24, 0.26, C.frame, x, -0.08, 0))), as(ARMOUR, turned([[0, 0.05], [0.52, 0.05], [0.52, 0.09], [0.4, 0.15], [0, 0.15]], 8, GREY, 0, -FOOT, 0, 0, PI / 8)), as([0.1, 0.9, 0, 0], turned([[0, 0], [0.5, 0], [0.55, 0.05], [0, 0.05]], 8, C.dark, 0, -FOOT, 0, 0, PI / 8)),
  ...around(4, (a, x, z) => [as(ARMOUR, box(0.3, 0.07, 0.3, WHITE, x * 0.5, 0.1 - FOOT, z * 0.5, 0.18 * z, a, -0.18 * x)), as(GEAR, box(0.32, 0.05, 0.08, C.dark, x * 0.67, 0.03 - FOOT, z * 0.67, 0, a, 0))])];

const HATCH = 3.3; // where the hatch's front edge is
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
    points.push(Array.from({ length: M + 1 }, (_, j) => skin(z + side * (0.5 - u) * wide, side * lerp(a0, a1, j / M), 0.055)));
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
/** Soft blue-white exhaust. Brightest near the nozzle, with standing ripples like a real engine. Both ends are round and soft, also where it meets the ground: a straight cut looks like a square. */
function flameMaterial(): T.ShaderMaterial {
  return new T.ShaderMaterial({
    uniforms: { bending, thrust: { value: 0 }, time: { value: 0 }, ground: { value: 0 }, hot: { value: new T.Color(LOOK.ship.flame[0]) }, cool: { value: new T.Color(LOOK.ship.flame[1]) } },
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    vertexShader: BENT + 'uniform float ground; varying float back, above; varying vec3 n, see; void main() { back = -position.z; above = (modelMatrix * vec4(position, 1.)).y - ground; vec4 v = modelViewMatrix * vec4(position, 1.); see = -v.xyz; n = normalMatrix * vec3(position.xy, 0.); gl_Position = projectionMatrix * bent(v); }',
    fragmentShader: `uniform float thrust, time; uniform vec3 hot, cool; varying float back, above; varying vec3 n, see;
      void main() {
        // At the rim the numbers run a hair past their ends, and pow of less than nothing is a white spot on an iPad. So every pow here is kept above 0.
        float facing = min(abs(dot(normalize(n), normalize(see))), 1.), core = pow(facing, 3.2), start = smoothstep(0., .13, back - .07 * (1. - facing)), end = smoothstep(0., 2.2, above - .7 * (1. - facing));
        float fade = pow(max(1. - back, 0.), 1.7) * start * end;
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
  const rings = Array.from({ length: 15 }, (_, i) => lerp(9.75, -9.2, i / 14)), turnsAround = Array.from({ length: 17 }, (_, i) => -PI + i / 16 * 2 * PI);
  const parts = [sheet(rings.map(z => turnsAround.map(a => skin(z, a))), true), ...PODS.map(at => wing(ribs(at), 0.1, 1, 4, WHITE).shape)];
  for (const g of parts) g.deleteAttribute('uv');
  return mergeGeometries(parts);
}
const podOutline = () => new T.LatheGeometry([[0, -2.65], [0.76, -2.65], ...[...POD].reverse().map(([z, r]) => [r - 0.03, z]), [0.8, 2.3], [0, 1.5]].map(([r, y]) => new T.Vector2(r, y)), 20).rotateX(PI / 2);

/* ---------- With the roof off ---------- */

/** Split the hull in what lies under the cabin's floor, and the arms on either side. What is above the cabin is left out. */
function sliced(whole: T.BufferGeometry): { low: T.BufferGeometry; left: T.BufferGeometry; right: T.BufferGeometry } {
  const at = whole.attributes.position, low: number[] = [], left: number[] = [], right: number[] = [];
  for (let i = 0; i < at.count; i += 3) {
    const [x, , z] = [0, 1, 2].map(k => (at.getComponent(i, k) + at.getComponent(i + 1, k) + at.getComponent(i + 2, k)) / 3), top = max(at.getY(i), at.getY(i + 1), at.getY(i + 2));
    if (top < RAMP.y - 0.02 || z < -7.05) low.push(i);
    else if (abs(x) > through(STATIONS, clamp(z, -9, 9), 1) + 0.1) (x > 0 ? left : right).push(i);
  }
  const cut = (from: number[]) => {
    const g = new T.BufferGeometry();
    for (const [name, a] of Object.entries(whole.attributes)) {
      const n = a.itemSize, out = new Float32Array(from.length * 3 * n);
      from.forEach((i, k) => { for (let c = 0; c < 3; c++) for (let m = 0; m < n; m++) out[(k * 3 + c) * n + m] = a.getComponent(i + c, m); });
      g.setAttribute(name, new T.BufferAttribute(out, n));
    }
    return g;
  };
  return { low: cut(low), left: cut(left), right: cut(right) };
}

/* ---------- The whole ship ---------- */

export type Ship = {
  group: T.Group;
  /** boosters: 0 blows backwards, 1 blows down. legs and ramp: 0 stowed, 1 out. main and lift: engine power, 0 to 1. */
  pose(p: { boosters: number; legs: number; ramp: number; main: number; lift: number; time: number; ground?: number }): void; // ground: how high it lies, for flames that reach it
  /** Take the roof off, to look inside. from: which side the camera is on, 1 is the left. 0 puts it back. */
  open(from: 0 | 1 | -1): void;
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
  const fullHull = (body.children[0] as T.Mesh).geometry;
  shadowOf(body, hullOutline());
  group.add(body);
  for (const s of [1, -1] as const) {
    group.add(lettering('HELIX', s, 5, 2.1, 1.16, 1.58), lettering(number, s, -5, 1.6, 1.16, 1.68));
    flame(group, s * 0.5, MIDDLE + 0.42, -9.6, 0.4, 8, false);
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
  const legs = GEAR_AT.map(([x, z]) => {
    const k = sign(z), under = belly(x, z), place = new T.Group(), swing = new T.Group(), piston = meshes(model([])), ankle = meshes(model(foot()));
    const hinge = under.y + 0.06, reach = (hinge - FOOT) / (Math.cos(SPLAY) * Math.cos(RAKE)), long = reach - 0.7; // how far it must reach, and the length of the piston
    piston.add(...meshes(model(lowerLeg(k, long))).children);
    const pit = new T.Group(), doors = ([1, -1] as const).map(side => { const d = meshes(model(wellDoor(side, accent))); d.position.set(side * WELL.wide / 2, -0.07, 0); pit.add(d); return d; });
    pit.add(meshes(model(well())));
    pit.position.set(x, under.y - 0.045, under.middle);
    pit.rotation.x = under.slope;
    swing.add(meshes(model(upperLeg(k))), piston, ankle);
    place.position.set(x, hinge, z);
    place.add(swing);
    group.add(pit, place);
    return { side: sign(x), k, hinge, reach, long, place, swing, piston, ankle, doors };
  });
  const door = meshes(model(ramp(accent)));
  door.position.set(RAMP.x, RAMP.y, RAMP.z);
  door.rotation.z = -RAMP_DOWN;
  // The hatch is a piece of the hull's own skin. Its front edge stays put while the rest slides into the hull.
  const hatch = meshes(model([{ ...armour(skin, 3.18, 0.82, past(SHOULDER, 0.07), past(FLANK, -SEAM), WHITE, { slant: SLANT, deep: 0.02 }), at: [0, 0, -HATCH] }]));
  group.add(door, hatch);
  const letters = group.children.filter(o => o instanceof T.Mesh && o.geometry !== flameShape);
  let parts: { low: T.Object3D; left: T.Object3D; right: T.Object3D } | null = null, hatchOpen = false;
  const ship: Ship = {
    group,
    pose({ boosters, legs: out, ramp: down, main, lift, time, ground = -1e6 }) {
      for (const pod of pods) pod.rotation.x = -PI / 2 * boosters;
      // Doors first, then the leg swings down, then the piston runs out and locks.
      const doorsOut = smooth(0, 0.35, out), swung = smooth(0.18, 0.8, out), run = smooth(0.62, 1, out);
      for (const l of legs) {
        l.doors[0].rotation.z = 1.85 * doorsOut;
        l.doors[1].rotation.z = -1.85 * doorsOut;
        l.place.visible = out > 0.05;
        l.place.position.y = l.hinge + 0.5 * (1 - swung);
        l.place.rotation.z = l.side * SPLAY * swung;
        l.swing.rotation.x = l.k * lerp(PI / 2, -RAKE, swung);
        l.piston.position.y = -0.7 + 0.55 * (1 - run);
        l.ankle.position.y = l.piston.position.y - l.long;
        l.ankle.quaternion.copy(l.place.quaternion).multiply(l.swing.quaternion).invert(); // the foot stays level all the way
      }
      const open = clamp(down / 0.45, 0, 1), slid = clamp((down - 0.3) / 0.7, 0, 1);
      hatch.visible = open < 1 && !hatchOpen;
      hatch.position.set(-0.12 * Math.min(1, open * 4), 0, HATCH);
      hatch.scale.z = Math.max(0.01, 1 - open);
      door.visible = slid > 0;
      door.scale.x = Math.max(0.01, slid); // it glides out from under the doorway
      for (const f of flames) {
        const power = f.lift ? lift : main;
        f.mesh.visible = power > 0.01;
        f.mesh.scale.set(f.radius, f.radius, f.long * power * (0.94 + 0.06 * sin(time * 71 + f.radius * 9)));
        f.material.uniforms.thrust.value = Math.min(1, power * 1.4);
        f.material.uniforms.time.value = time;
        f.material.uniforms.ground.value = ground;
      }
    },
    open(from) {
      if (from && !parts) {
        const cut = sliced(fullHull), whole = (g: T.BufferGeometry) => { const m = new T.Mesh(g, kitMaterial); m.castShadow = m.receiveShadow = true; group.add(m); return m; };
        parts = { low: whole(cut.low), left: whole(cut.left), right: whole(cut.right) };
      }
      hatchOpen = !!from;
      body.visible = !from;
      for (const l of letters) l.visible = !from;
      if (from) hatch.visible = false;
      if (parts) { parts.low.visible = !!from; parts.left.visible = from === -1; parts.right.visible = from === 1; }
      pods.forEach((pod, i) => { pod.visible = !from || sign(PODS[i][0]) !== from; });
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
