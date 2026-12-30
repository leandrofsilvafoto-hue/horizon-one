// What grows in the hydroponics dome. Drawn once with few leaves, to show through the glass, and once in full for the room.
import * as T from 'three';
import { LOOK } from './look.ts';
import { lerp } from './maths.ts';
import { as, box, lit, part, tube, turned, type Finish, type Part } from './models.ts';
import { strut } from './structures.ts';

const { sin, cos, PI } = Math;
const C = LOOK.model, GREEN: Finish = [0, 0.7, 0, 0.1], BARK = '#4b3a2e';
/** The beds start this far round from the door, on both sides. */
export const BED = 0.95;

const leaf = (() => {
  // One broad, cupped leaf, both sides.
  const [o, l, r, u, v, t] = [[0, 0, 0], [-0.13, 0.13, 0.08], [0.13, 0.13, 0.08], [-0.12, 0.23, 0.15], [0.12, 0.23, 0.15], [0, 0.27, 0.2]], g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([o, r, l, l, r, v, l, v, u, u, v, t, o, l, r, l, v, r, l, u, v, u, t, v].flat(), 3));
  g.computeVertexNormals();
  return g;
})();
const fruit = (x: number, y: number, z: number, outside: boolean) => as([0, 0.4, 0, 0.3], part(new T.SphereGeometry(0.07, outside ? 4 : 8, outside ? 3 : 6), [C.fruit, x, y, z]));
export function plant(x: number, y: number, z: number, i: number, outside = false, big = 1): Part[] {
  const size = (0.8 + (i * 7 % 5) * 0.13) * big, n = outside ? 3 : 6;
  return [...Array.from({ length: n }, (_, a): Part => ({ shape: leaf.clone().scale(size, size, size), colour: C.leaf[(i + (i >> 2)) % C.leaf.length], at: [x, y, z], turn: [a % 2 ? -0.35 : 0.2, a * 2 * PI / n + i, 0], finish: GREEN })), ...(i % 4 ? [] : [fruit(x + 0.12, y + 0.24 * size, z + 0.12, outside)])];
}
/** Part of a ring around the middle, from an outline of [radius, height]. Angles are 0 at the door. */
export const sector = (points: [number, number][], from: number, to: number, colour: string, sides = 36) => turned(points, sides, colour, 0, 0, 0, 0, from, 0, to - from);

/** Beds in a ring and a tree in the middle. Level 2 adds trays above the beds, level 3 a tower of growing rings. */
export function garden(level: number, outside = false): Part[] {
  const from = BED, to = PI * 2 - BED, sides = outside ? 24 : 44, p: Part[] = [];
  const ring = (r: number, y: number, n: number, big = 1, a0 = from + 0.08, a1 = to - 0.08) => { for (let i = 0; i < n; i++) { const a = lerp(a0, a1, i / (n - 1)); p.push(...plant(sin(a) * r, y, cos(a) * r, i, outside, big)); } };
  p.push(sector([[4.08, 0], [4.05, 0.62], [4.15, 0.68], [4.22, 0.6], [5.3, 0.6], [5.42, 0.68], [5.5, 0.6], [5.5, 0]], from, to, C.hull, sides), sector([[5.34, 0.612], [4.2, 0.612]], from, to, C.tyre, sides), lit(sector([[4.02, 0.12], [4.03, 0.2]], from, to, C.airGlow, sides), 1.4),
    ...[from, to].map(a => box(0.05, 0.62, 1.4, C.band, sin(a) * 4.78, 0.31, cos(a) * 4.78, 0, a, 0)));
  ring(4.5, 0.62, outside ? 22 : 30, 1.15);
  ring(5.02, 0.62, outside ? 24 : 32, 1.35);
  p.push(turned([[0, 0], [1.3, 0], [1.32, 0.5], [1.22, 0.56], [1.14, 0.48], [0, 0.48]], sides, C.hull), turned([[1.14, 0.49], [0, 0.49]], sides, C.tyre), lit(turned([[1.33, 0.1], [1.33, 0.17]], sides, C.airGlow), 1.6));
  if (level < 3) {
    p.push(strut([0, 0.45, 0], [0.08, 1.5, 0.05], 0.09, BARK, 7), ...([[0.6, 2.1, 0.2], [-0.5, 2.2, 0.35], [0, 2.5, -0.5], [0.1, 2.75, 0.2]] as const).flatMap(([x, y, z], i) => [strut([0.08, 1.45, 0.05], [x * 0.8, y - 0.1, z * 0.8], 0.045, BARK, 5), as([0, 0.75, 0, 0.08], part(new T.IcosahedronGeometry(0.55 - i * 0.04, outside ? 0 : 1), [C.leaf[i], x, y, z, i, i * 2, 0])),
      ...(outside ? [] : [0, 1, 2].map(k => fruit(x + sin(k * 2 + i) * 0.5, y - 0.16, z + cos(k * 2 + i) * 0.5, false)))]));
    ring(0.95, 0.5, 9, 0.9, 0, PI * 16 / 9);
  } else {
    p.push(tube(0.16, 0.2, 5, 12, C.hull, 0, 2.9, 0));
    [1.4, 2.4, 3.4, 4.4].forEach((y, k) => {
      const r = 1.15 - k * 0.17, n = 9 - k;
      p.push(turned([[0.15, y], [r, y + 0.02], [r, y + 0.2], [r - 0.08, y + 0.2], [r - 0.1, y + 0.12], [0.15, y + 0.1]], outside ? 16 : 28, C.hull), lit(turned([[r - 0.3, y - 0.03], [r - 0.05, y - 0.02]], outside ? 16 : 28, C.grow), 0.7));
      ring(r - 0.23, y + 0.12, n, 1, 0, PI * 2 * (n - 1) / n);
    });
  }
  if (level > 1) {
    p.push(sector([[4.8, 1.92], [5.3, 1.92], [5.3, 2.12], [5.22, 2.12], [5.22, 2.04], [4.88, 2.04], [4.88, 2.12], [4.8, 2.12]], from + 0.1, to - 0.1, C.hull, sides), lit(sector([[4.92, 1.9], [5.1, 1.9]], from + 0.1, to - 0.1, C.grow, sides), 1.8),
      ...Array.from({ length: 9 }, (_, i) => { const a = lerp(from + 0.12, to - 0.12, i / 8); return box(0.06, 1.5, 0.06, C.frame, sin(a) * 5.26, 1.3, cos(a) * 5.26, 0, a, 0); }));
    ring(5.05, 2.05, outside ? 26 : 36, 1, from + 0.15, to - 0.15);
  }
  return p;
}
