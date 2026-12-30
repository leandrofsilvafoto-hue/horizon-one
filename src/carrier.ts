// The Long Patience: the big ship that carries the crew, asleep, and stays in orbit. Only seen in the opening film.
// 170 metres long, nose along +z. The middle of the ring is at 0, 0, 0.
import * as T from 'three';
import { LOOK } from './look.ts';
import { around, as, box, decal, hoop, housing, lit, meshes, model, tube, turned, type Finish, type Part } from './models.ts';

const { sin, cos, PI } = Math;
const C = LOOK.model, WHITE = C.hull, PALE = LOOK.ship.pale, GREY = LOOK.ship.grey;
const HULL: Finish = [0.3, 0.38, 0.6, 0], GEAR: Finish = [0.7, 0.45, 0.6, 0], ORANGE: Finish = [0.2, 0.4, 0, 0];
const RING = 25;

/** The turning ring where people live when they are awake. Two sleeping halls sit on it, lit blue. */
const ring = (): Part[] => [
  as(GEAR, hoop(RING, 1.5, C.frame, 0, 0, 0, 0)), as(GEAR, hoop(RING - 3.4, 0.35, C.metal, 0, 0, 3, 0)), as(GEAR, hoop(RING - 3.4, 0.35, C.metal, 0, 0, -3, 0)),
  ...around(24, (a, x, y, i) => i % 6 === 3 ? [] : [
    as(HULL, housing(6.1, 4.6, 8.4, 0.5, i % 6 === 0 ? PALE : i % 4 === 1 ? GREY : WHITE, x * RING, y * RING, 0, 0, 0, -a)),
    ...[-1.6, 0, 1.6].map(k => lit(box(1, 0.5, 0.14, i % 12 < 2 ? C.airGlow : C.window, x * (RING + 0.3) + cos(a) * k, y * (RING + 0.3) - sin(a) * k, 4.24, 0, 0, -a), i % 5 === 2 ? 0.2 : 3.4)),
    ...[-1.6, 1.6].map(k => lit(box(1, 0.14, 1, C.window, x * (RING - 2.33) + cos(a) * k, y * (RING - 2.33) - sin(a) * k, 1, 0, 0, -a), 2.4)),
  ]),
  ...around(4, (a, x, y) => [as(GEAR, box(1.7, RING - 6, 1.7, C.frame, x * RING * 0.52, y * RING * 0.52, 0, 0, 0, -a)), as(HULL, box(2.4, 7, 2.6, WHITE, x * RING * 0.55, y * RING * 0.55, 0, 0, 0, -a)), as(ORANGE, box(2.5, 0.5, 2.7, C.signal, x * RING * 0.72, y * RING * 0.72, 0, 0, 0, -a))], PI / 4),
  as(HULL, turned([[0, -6], [5, -6], [5.8, -5], [5.8, 5], [5, 6], [0, 6]], 24, WHITE, 0, 0, 0, PI / 2)),
];

function body(): Part[] {
  const p: Part[] = [];
  // The backbone: four long beams with frames between them, and pipes inside.
  for (const x of [-2.6, 2.6]) for (const y of [-2.6, 2.6]) p.push(as(GEAR, box(0.7, 0.7, 112, C.frame, x, y, -16)));
  for (let z = -68; z <= 38; z += 5.3) p.push(as(GEAR, box(6.2, 0.45, 0.6, C.metal, 0, 2.6, z)), as(GEAR, box(6.2, 0.45, 0.6, C.metal, 0, -2.6, z)), as(GEAR, box(0.45, 5.4, 0.6, C.metal, 2.6, 0, z)), as(GEAR, box(0.45, 5.4, 0.6, C.metal, -2.6, 0, z)));
  p.push(as(GEAR, tube(1.1, 1.1, 108, 14, GREY, 0, 0.4, -16, PI / 2)), as(ORANGE, tube(0.35, 0.35, 108, 8, C.signal, 1.5, -1.2, -16, PI / 2)));
  // The bridge in front: a long wedge with a dark band of glass.
  p.push(as(HULL, housing(13, 9, 26, 1.4, WHITE, 0, 0, 52)), as(HULL, housing(10, 6.4, 12, 1.2, PALE, 0, -0.6, 69)), as([0.4, 0.4, 0.4, 0], housing(6.6, 3.8, 8, 1, C.dark, 0, -1.1, 77)), as([0.85, 0.08, 0, 0], box(10.2, 1.5, 9, C.solarCell, 0, 1.1, 70)),
    as(HULL, housing(9, 3, 16, 0.8, GREY, 0, 5.4, 49)), as(ORANGE, box(13.1, 0.5, 26.1, C.signal, 0, -2.9, 52)), as(GEAR, housing(9.4, 3, 20, 0.6, C.frame, 0, -5.4, 50)));
  for (const s of [1, -1]) {
    for (let i = 0; i < 9; i++) p.push(lit(box(0.12, 0.7, 1.4, C.window, s * 6.52, 2.6, 42 + i * 2.3), i % 4 === 2 ? 0.2 : 3.2));
    p.push(as(GEAR, box(0.4, 3, 5, C.dark, s * 6.5, -0.6, 63)), tube(0.08, 0.16, 11, 6, C.metal, s * 2.4, 11, 45));
    // Cargo: two rows of containers along each side.
    for (let i = 0; i < 6; i++) for (const y of [-4.3, 4.3]) p.push(as(HULL, housing(6.6, 7.6, 8.6, 0.4, [WHITE, GREY, PALE, WHITE, C.signal, PALE][(i * 2 + (y > 0 ? 1 : 0) + (s > 0 ? 0 : 3)) % 6], s * 7.4, y, -14 - i * 9.4)), as(GEAR, box(0.3, 6.2, 1, C.frame, s * 10.75, y, -14 - i * 9.4)));
    // Radiators glow faintly.
    p.push(as([0.4, 0.5, 0.8, 0], box(34, 0.35, 15, C.dark, s * 22, 7 * s, -78, 0, 0, s * 0.32)), as([0.4, 0.5, 0.8, 0], box(34, 0.35, 15, C.dark, s * 22, -7 * s, -78, 0, 0, -s * 0.32)));
    for (let i = 0; i < 5; i++) for (const k of [1, -1]) p.push(lit(box(30, 0.42, 0.25, C.hot, s * 22, k * 7 * s, -83.5 + i * 2.7, 0, 0, k * s * 0.32), 0.7));
  }
  // Tanks, the engine block, and four engines.
  p.push(...around(4, (_, x, y) => [as(HULL, turned([[0, -8], [2.6, -7.6], [4, -6], [4, 6], [2.6, 7.6], [0, 8]], 22, WHITE, x * 7.4, y * 7.4, -78, PI / 2)), as(ORANGE, hoop(4.03, 0.16, C.signal, x * 7.4, y * 7.4, -74, 0))], PI / 4));
  p.push(as(HULL, housing(15, 15, 7, 1, GREY, 0, 0, -91)), as(GEAR, housing(11, 11, 4, 0.6, C.dark, 0, 0, -96)));
  p.push(...around(4, (_, x, y) => [turned([[3.6, -6.5], [3.5, -6.4], [2.2, -1.5], [1.6, 0], [0, 0.4]].map(([r, h]) => [r, h] as [number, number]), 26, C.metal, x * 5.4, y * 5.4, -98, PI / 2)], PI / 4));
  // The dock under the bridge, with work lights.
  p.push(as(GEAR, box(3, 3.4, 5, C.frame, 0, -8.4, 48)), as(ORANGE, box(3.2, 0.5, 5.2, C.signal, 0, -9.8, 48)), ...[-3.4, 3.4].flatMap(x => [as(GEAR, box(0.6, 5, 0.8, C.metal, x, -9, 50)), lit(box(0.5, 0.2, 1.6, C.lamp, x, -11.5, 50), 5)]));
  return p;
}

/** Ground dust settles on the lowest metre of everything built. There is none in space, so the shapes sit high in their own space. */
function clean(group: T.Group): T.Group {
  const whole = new T.Group();
  for (const o of group.children as T.Mesh[]) o.geometry.translate(0, 60, 0);
  group.position.y = -60;
  return whole.add(group);
}
export type Carrier = { group: T.Group; ring: T.Object3D };
export function makeCarrier(): Carrier {
  const name = (s: 1 | -1) => [decal('@HELIX', 14, 4, [s * 6.56, -0.2, 53], 0, s * PI / 2, C.dark), decal('LONG PATIENCE', 8.4, 0.9, [s * 6.56, -2.1, 53], 0, s * PI / 2, C.dark)];
  const group = clean(meshes(model(body(), [...name(1), ...name(-1)]))), wheel = clean(meshes(model(ring())));
  group.add(wheel);
  return { group, ring: wheel };
}
