// The inside of the lander, seen with the roof off: flight deck, suit bay, hold and the commander's cabin. The floor plan is in aboard.ts.
import * as T from 'three';
import { BULKHEADS, BUNK, DECK, DOORWAY, NOSE, SIDES, TAIL, halfWidth, toShip } from './aboard.ts';
import { chest, lockers, spin } from './rooms.ts';
import { ITEMS, type Stock } from './data.ts';
import { LOOK } from './look.ts';
import { plant } from './garden.ts';
import { clamp } from './maths.ts';
import { as, ball, box, decal, hoop, housing, limbShape, lit, meshes, model, pipe, tube, type Decal, type Part } from './models.ts';
import { groundAt } from './planet.ts';
import { filmLamp, scene } from './world.ts';

const { PI, atan2, hypot, min } = Math;
const C = LOOK.model, HIGH = 2.15;
type Side = { mesh: T.Object3D; x: number; z: number; at: { x: number; z: number } };
let cabin: { group: T.Group; walls: Side[]; crates: T.Object3D[]; blanket: T.Object3D } | null = null;

/** Inside, white surfaces are smooth: no plate seams, which would look like tiles this close. */
const smooth = (parts: Part[]): Part[] => parts.map(p => p.finish || (p.colour !== C.hull && p.colour !== C.cloth && p.colour !== C.paint) ? p : as([0.08, 0.5, 0, 0], p));
/** One stretch of wall along x, its face on z = 0 looking towards +z: soft white panels over a graphite kick plate, ribs between them, and a line of light. */
function panel(long: number, high = HIGH, rib = true): Part[] {
  return [box(long + 0.02, high, 0.14, C.band, 0, high / 2, -0.11), housing(long - 0.05, 0.42, 0.08, 0.02, C.frame, 0, 0.27, -0.01), housing(long - 0.05, high - 0.82, 0.08, 0.03, C.hull, 0, 0.52 + (high - 0.82) / 2, -0.01), box(long, 0.05, 0.07, C.dark, 0, 0.5, 0.005),
    lit(box(long - 0.08, 0.035, 0.04, C.lamp, 0, high - 0.17, 0.03), 2.4), box(long + 0.02, 0.1, 0.24, C.hull, 0, high, -0.08), ...(rib ? [housing(0.12, high - 0.06, 0.2, 0.03, C.frame, long / 2, high / 2, 0)] : [])];
}

/** A seat that faces the nose. */
const seat = (x: number, z: number): Part[] => spin([
  tube(0.2, 0.24, 0.08, 16, C.dark, 0, 0.04, 0), tube(0.06, 0.06, 0.36, 10, C.metal, 0, 0.24, 0), housing(0.56, 0.14, 0.54, 0.05, C.frame, 0, 0.48, 0), housing(0.5, 0.08, 0.48, 0.035, C.cloth, 0, 0.57, 0.02),
  housing(0.54, 0.86, 0.13, 0.05, C.hull, 0, 0.98, -0.27, -0.12), housing(0.44, 0.7, 0.07, 0.03, C.cloth, 0, 0.98, -0.19, -0.12), housing(0.32, 0.22, 0.12, 0.04, C.cloth, 0, 1.5, -0.32, -0.12), box(0.05, 0.5, 0.02, LOOK.accent, -0.12, 1, -0.145, -0.12), box(0.05, 0.5, 0.02, LOOK.accent, 0.12, 1, -0.145, -0.12),
  ...[-1, 1].map(s => housing(0.09, 0.07, 0.42, 0.02, C.dark, s * 0.31, 0.74, 0))], x, z, 0);

function furniture(): { parts: Part[]; decals: Decal[] } {
  const p: Part[] = [], decals: Decal[] = [];
  /* The flight deck: a console that wraps around the nose, screens on it, two seats. */
  p.push(housing(2, 0.72, 0.7, 0.06, C.band, 0, 0.36, 6.55), housing(2.3, 0.1, 0.72, 0.03, C.hull, 0, 0.78, 6.42, -0.16), box(2.05, 0.02, 0.5, C.dark, 0, 0.845, 6.4, -0.16));
  for (const s of [-1, 1]) {
    p.push(housing(0.36, 0.72, 1.05, 0.05, C.band, s * 1.2, 0.36, 5.72, 0, s * -0.24), housing(0.42, 0.09, 1.1, 0.03, C.hull, s * 1.18, 0.77, 5.72, 0, s * -0.24), box(0.3, 0.02, 0.9, C.dark, s * 1.17, 0.825, 5.72, 0, s * -0.24),
      ...Array.from({ length: 10 }, (_, i) => lit(box(0.045, 0.02, 0.045, i % 4 === 1 ? LOOK.accent : i % 3 ? C.airGlow : C.lamp, s * (1.1 + (i % 2) * 0.12), 0.84, 5.4 + (i >> 1) * 0.14), 2.2)));
    p.push(housing(0.62, 0.42, 0.05, 0.02, C.dark, s * 0.66, 1.16, 6.72, -0.18, s * -0.3), lit(box(0.56, 0.36, 0.015, C.screen, s * 0.655, 1.16, 6.69, -0.18, s * -0.3), 0.8), ...[0, 1, 2].map(i => lit(box(0.36 - i * 0.09, 0.03, 0.012, i ? C.airGlow : LOOK.accent, s * 0.6, 1.26 - i * 0.08, 6.665, -0.18, s * -0.3), 2)));
    p.push(...seat(s * 0.74, 5.42), box(0.03, 0.2, 0.03, C.metal, s * 0.74, 0.94, 6.22, 0.3), ball(0.045, C.dark, s * 0.74, 1.05, 6.18));
  }
  p.push(housing(0.6, 0.5, 0.05, 0.02, C.dark, 0, 1.2, 6.82, -0.18), lit(box(0.54, 0.44, 0.015, C.screen, 0, 1.2, 6.79, -0.18), 0.8), lit(hoop(0.15, 0.012, C.airGlow, 0, 1.2, 6.77, -0.18), 2.4), lit(hoop(0.07, 0.01, LOOK.accent, 0, 1.2, 6.77, -0.18), 2.4));
  // A handle under a guard on the bulkhead beside the way in: the base alarm. Nothing rings it yet.
  p.push(housing(0.46, 0.62, 0.1, 0.03, C.dark, 1.2, 1.3, 3.9), box(0.4, 0.06, 0.02, LOOK.accent, 1.2, 1.56, 3.96), box(0.4, 0.06, 0.02, LOOK.accent, 1.2, 1.04, 3.96), tube(0.07, 0.07, 0.05, 14, C.metal, 1.2, 1.3, 3.97, PI / 2), limbShape(0.03, 0.2, LOOK.accent, 1.2, 1.36, 4.02), lit(ball(0.03, C.signal, 1.33, 1.47, 3.96), 4));

  /* The suit bay, across from the door: a spare suit on its rack, bottles and air hoses. */
  p.push(housing(0.5, 0.12, 1.9, 0.03, C.dark, -1.62, 0.06, 2), housing(0.42, 0.08, 1.9, 0.03, C.hull, -1.66, 2.02, 2), ...[1.12, 2, 2.88].map(z => box(0.36, 1.95, 0.05, C.frame, -1.68, 1, z)));
  for (const [z, i] of [[1.56, 0], [2.44, 1]] as const) if (!i) {
    p.push(housing(0.28, 0.5, 0.46, 0.07, C.cloth, -1.58, 1.28, z), housing(0.3, 0.09, 0.3, 0.03, C.metal, -1.58, 1.56, z), ball(0.17, C.cloth, -1.58, 1.74, z), ball(0.135, C.visor, -1.5, 1.74, z), housing(0.24, 0.14, 0.4, 0.04, C.suit, -1.58, 0.97, z),
      ...[-0.12, 0.12].flatMap(k => [limbShape(0.09, 0.5, C.cloth, -1.58, 0.6, z + k), housing(0.3, 0.12, 0.15, 0.03, C.dark, -1.52, 0.18, z + k)]), ...[-0.3, 0.3].map(k => limbShape(0.065, 0.44, C.cloth, -1.56, 1.2, z + k)), box(0.02, 0.05, 0.16, LOOK.accent, -1.435, 1.4, z));
  } else p.push(...[-0.24, 0, 0.24].map((k, n) => limbShape(0.1, 0.72, n === 1 ? LOOK.accent : C.hull, -1.62, 0.62, z + k)), ...[-0.24, 0, 0.24].map(k => tube(0.035, 0.035, 0.12, 8, C.metal, -1.62, 1.14, z + k)), housing(0.12, 0.36, 0.6, 0.03, C.dark, -1.72, 1.52, z), lit(hoop(0.11, 0.014, C.airGlow, -1.65, 1.54, z - 0.12, 0, PI / 2), 2.6), lit(box(0.02, 0.05, 0.16, C.statusOk, -1.65, 1.58, z + 0.16), 2.6),
    pipe(0.03, C.tyre, [-1.62, 1.18, z], [-1.4, 1.34, z + 0.1], [-1.34, 0.9, z + 0.3], [-1.38, 0.5, z + 0.36], [-1.44, 0.8, z + 0.42]));
  decals.push(decal('AIR', 0.34, 0.12, [-1.44, 2.02, 2.44], 0, PI / 2, C.dark), decal('01', 0.7, 0.4, [0.7, 0.012, 2], -PI / 2, PI / 2, C.paint));

  /* The hold: racks down both sides. The crates on them come and go with what is in it, see showHold. */
  for (const s of [-1, 1]) {
    p.push(...[0.09, 0.8, 1.5].map(y => housing(0.72, 0.06, 2.25, 0.02, C.frame, s * 1.53, y, -0.58)), ...[-1.66, -0.58, 0.5].flatMap(z => [box(0.05, 1.6, 0.05, C.metal, s * 1.2, 0.8, z), box(0.05, 1.6, 0.05, C.metal, s * 1.84, 0.8, z)]), ...[0.13, 0.84, 1.54].map(y => box(0.02, 0.05, 2.2, LOOK.accent, s * 1.165, y - 0.03, -0.58)));
  }
  p.push(...[-1.4, -1, -0.6, -0.2, 0.2].map(z => box(1.5, 0.015, 0.06, C.metal, 0, 0.012, z)));

  /* The cabin: a bunk with drawers under it, a shelf, a galley with a table, and lockers across the tail. */
  p.push(housing(1.02, 0.5, 2.24, 0.04, C.band, BUNK.x, 0.25, BUNK.z), ...[-0.72, 0, 0.72].flatMap(z => [housing(0.04, 0.34, 0.64, 0.015, C.hull, BUNK.x + 0.52, 0.27, BUNK.z + z), box(0.03, 0.03, 0.2, C.dark, BUNK.x + 0.55, 0.36, BUNK.z + z)]),
    housing(1.06, 0.08, 2.28, 0.03, C.hull, BUNK.x, 0.53, BUNK.z), housing(0.9, 0.16, 2.12, 0.06, C.cloth, BUNK.x, 0.65, BUNK.z), housing(0.62, 0.13, 0.36, 0.05, C.paint, BUNK.x, 0.76, BUNK.z - 0.82), lit(box(0.03, 0.03, 2, C.lamp, BUNK.x + 0.53, 0.06, BUNK.z), 1.6));
  p.push(housing(0.24, 0.05, 1.5, 0.02, C.hull, -1.5, 1.42, BUNK.z), ...[[0, C.airGlow], [0.09, LOOK.accent], [0.18, C.hull], [0.27, C.frame], [0.36, C.leaf[2]]].map(([z, colour], i) => box(0.16, 0.22 + (i % 3) * 0.03, 0.05, colour as string, -1.5, 1.56, BUNK.z - 0.6 + (z as number))), ...plant(-1.48, 1.45, BUNK.z + 0.5, 3, false, 0.45), tube(0.07, 0.055, 0.1, 10, '#9a5638', -1.48, 1.47, BUNK.z + 0.5));
  p.push(housing(0.62, 0.86, 1.1, 0.04, C.band, 1.44, 0.43, -2.76), housing(0.66, 0.06, 1.14, 0.02, C.hull, 1.43, 0.89, -2.76), box(0.36, 0.02, 0.4, C.metal, 1.4, 0.925, -2.5), tube(0.02, 0.02, 0.24, 8, C.metal, 1.56, 1.03, -2.5), box(0.14, 0.02, 0.02, C.metal, 1.5, 1.15, -2.5), housing(0.3, 0.36, 0.34, 0.03, C.dark, 1.5, 1.1, -3.06), lit(box(0.015, 0.08, 0.2, C.airGlow, 1.345, 1.18, -3.06), 1.6), tube(0.045, 0.038, 0.1, 12, C.paint, 1.3, 0.97, -2.8));
  p.push(tube(0.05, 0.05, 0.68, 10, C.metal, 1.26, 0.36, -3.96), tube(0.22, 0.24, 0.04, 16, C.dark, 1.26, 0.03, -3.96), tube(0.44, 0.44, 0.05, 28, C.hull, 1.26, 0.73, -3.96), housing(0.2, 0.015, 0.28, 0.005, C.dark, 1.2, 0.765, -3.9, 0, 0.4), lit(box(0.16, 0.012, 0.22, C.airGlow, 1.2, 0.775, -3.9, 0, 0.4), 1), tube(0.045, 0.038, 0.1, 12, LOOK.accent, 1.42, 0.8, -4.12));
  const store = lockers(3, 0, -6.42, 1);
  p.push(...store.parts, ...chest(1.12, -5.45, -PI / 2, 0.9));
  decals.push(...store.decals);
  return { parts: p, decals };
}

function build(): NonNullable<typeof cabin> {
  const group = new T.Group(), walls: Side[] = [], { parts, decals } = furniture();
  // The floor: plates in the shape of the hull, and a rim over the cut edge of it.
  const outline = (out: number) => { const s = new T.Shape(); SIDES.forEach(([z, w], i) => i ? s.lineTo(w + out, z) : s.moveTo(w + out, z)); [...SIDES].reverse().forEach(([z, w]) => s.lineTo(-w - out, z)); s.closePath(); return s; };
  const slab = (shape: T.Shape, thick: number, top: number, colour: string): Part => { const g = new T.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }); g.deleteAttribute('uv'); return { shape: g.rotateX(PI / 2).scale(1, 1, 1), colour, at: [0, top, 0], turn: [0, 0, 0] }; };
  parts.push(slab(outline(0.2), 0.3, -0.03, C.hull), slab(outline(0.02), 0.06, -0.012, C.dark));
  for (let z = TAIL + 0.36; z < NOSE - 0.2; z += 0.72) {
    const w = min(halfWidth(z - 0.33), halfWidth(z + 0.33)) - 0.05;
    for (const [from, to] of [[-w, -0.56], [-0.52, 0.52], [0.56, w]]) if (to - from > 0.1) parts.push(box(to - from, 0.03, 0.68, from === -0.52 ? C.band : C.frame, (from + to) / 2, -0.012, z));
  }
  for (const s of [-1, 1]) parts.push(lit(box(0.025, 0.012, 11.4, C.lamp, s * 0.54, 0.004, -0.6), 1.3));
  // The bulkheads are low, so nothing hides behind them, with a frame to walk through.
  for (const { z, gap } of BULKHEADS) for (const s of [-1, 1]) {
    const w = halfWidth(z) - gap;
    parts.push(housing(w, 1, 0.13, 0.03, C.hull, s * (gap + w / 2), 0.5, z), housing(w - 0.1, 0.3, 0.16, 0.02, C.frame, s * (gap + w / 2), 0.2, z), box(w, 0.05, 0.18, C.dark, s * (gap + w / 2), 1.02, z), housing(0.12, 1.24, 0.24, 0.03, C.frame, s * (gap + 0.02), 0.62, z), lit(box(0.03, 1, 0.03, LOOK.accent, s * (gap - 0.05), 0.62, z), 1.5));
  }
  group.add(meshes(model(smooth(parts), decals)));

  const add = (parts: Part[], x: number, z: number, nx: number, nz: number) => {
    const mesh = meshes(model(smooth(parts)));
    mesh.position.set(x, 0, z);
    mesh.rotation.y = atan2(nx, nz);
    group.add(mesh);
    walls.push({ mesh, x: nx, z: nz, at: { x, z } });
  };
  for (const s of [-1, 1]) {
    // Shorter pieces than the corners of the plan, and a gap for the door.
    const cuts = [...SIDES.map(k => k[0]), 0, -3.2, ...(s > 0 ? [DOORWAY.z - 0.85, DOORWAY.z + 0.85] : [])].sort((a, b) => a - b).filter((z, i, all) => !i || z - all[i - 1] > 0.01);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [a, b] = [cuts[i], cuts[i + 1]], mid = (a + b) / 2;
      if (s > 0 && Math.abs(mid - DOORWAY.z) < 0.85) continue;
      const wa = halfWidth(a), wb = halfWidth(b), long = hypot(b - a, wb - wa), nx = -s * (b - a) / long, nz = (wb - wa) / long;
      add(panel(long), s * (wa + wb) / 2, mid, nx, nz);
    }
  }
  // The door frame, with a lit edge.
  const w = halfWidth(DOORWAY.z);
  add([...[-1, 1].map(s => housing(0.16, HIGH, 0.3, 0.04, C.frame, s * 0.85, HIGH / 2, -0.06)), housing(1.86, 0.2, 0.3, 0.04, C.frame, 0, HIGH - 0.06, -0.06), ...[-1, 1].map(s => lit(box(0.03, HIGH - 0.3, 0.03, LOOK.accent, s * 0.75, HIGH / 2 - 0.05, 0.08), 2.2))], w, DOORWAY.z, -1, 0);
  add(panel(SIDES[0][1] * 2, HIGH, false), 0, TAIL, 0, 1);
  // The nose: dark glass over the console.
  add([box(NOSE_WIDE * 2, 0.8, 0.12, C.band, 0, 0.4, -0.08), box(NOSE_WIDE * 2 - 0.06, HIGH - 0.95, 0.05, C.solarCell, 0, 0.8 + (HIGH - 0.95) / 2, -0.06), ...[-0.33, 0.33].map(k => box(0.05, HIGH - 0.9, 0.09, C.frame, k * NOSE_WIDE * 2 * 0.52, 0.8 + (HIGH - 0.95) / 2, -0.04)), box(NOSE_WIDE * 2, 0.1, 0.24, C.hull, 0, HIGH, -0.08)], 0, NOSE, 0, -1);

  // Crates for the hold, brought out as it fills.
  const crates: T.Object3D[] = [];
  for (let i = 0; i < 18; i++) {
    const s = i % 2 ? 1 : -1, slot = i >> 1, y = 0.13 + (slot % 3) * 0.71, z = -1.3 + Math.floor(slot / 3) * 0.74, tall = 0.42 + (i * 7 % 3) * 0.06;
    const crate = meshes(model(smooth([housing(0.58, tall, 0.62, 0.04, [C.hull, C.frame, C.hull, C.band][i % 4], 0, tall / 2, 0), box(0.6, 0.05, 0.64, C.dark, 0, tall * 0.72, 0), box(0.03, 0.12, 0.2, LOOK.accent, -s * 0.3, tall * 0.36, 0), lit(box(0.02, 0.03, 0.08, C.airGlow, -s * 0.3, tall * 0.86, 0.16), 2)])));
    crate.position.set(s * 1.53, y, z);
    group.add(crate);
    crates.push(crate);
  }
  const blanket = meshes(model([housing(0.96, 0.05, 1.05, 0.02, C.suit, 0, 0, 0), box(0.97, 0.055, 0.08, LOOK.accent, 0, 0, -0.4)]));
  blanket.position.set(BUNK.x, 0.755, BUNK.z + 0.52);
  group.add(blanket);
  return { group, walls, crates, blanket };
}
const NOSE_WIDE = SIDES[SIDES.length - 1][1];

/** Make the inside of the ship before somebody walks in. Returns it, or null when it is there. It is kept from then on. */
export function readyCabin(): T.Object3D | null { return cabin ? null : (cabin = build()).group; }
/** The inside of the ship, for drawing it once. */
export const cabinMade = (): T.Object3D[] => cabin ? [cabin.group] : [];
/** Show the inside of the ship, or put it away. */
export function showCabin(heading: number, on: boolean, hold: Readonly<Stock>, asleep: boolean): void {
  if (!on) { cabin?.group.removeFromParent(); return; }
  cabin ??= build();
  const { group, crates, blanket } = cabin;
  if (!group.parent) scene.add(group);
  group.position.set(0, groundAt(0, 0) + DECK, 0);
  group.rotation.y = heading;
  // One crate for every 25 units, and always one while there is anything at all.
  const units = ITEMS.reduce((n, k) => n + hold[k], 0), many = units ? clamp(Math.ceil(units / 25), 1, crates.length) : 0;
  crates.forEach((c, i) => { c.visible = i < many; });
  blanket.visible = !asleep;
}

const lampAt = new T.Vector3();
/** Leave out the walls between the camera and the room, and light it. Returns the side of the ship the camera is on. */
export function viewCabin(heading: number, camera: T.Vector3, asleep: number): 1 | -1 {
  const eye = toShip(heading, camera);
  if (cabin) for (const w of cabin.walls) w.mesh.visible = (eye.x - w.at.x) * w.x + (eye.z - w.at.z) * w.z > 0;
  filmLamp(lampAt.set(0, groundAt(0, 0) + DECK + 5.5, 0), 70 - 58 * asleep, '#ffe9cf');
  return eye.x > 0 ? 1 : -1;
}
