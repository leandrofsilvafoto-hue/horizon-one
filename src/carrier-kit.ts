// Pieces for very big ships: armour with gaps, padded modules, frames, tanks, dishes and engines. Kept to few faces, because there are thousands of them.
// Everything here lies along z.
import * as T from 'three';
import { LOOK } from './look.ts';
import { lerp } from './maths.ts';
import { as, ball, lit, part, turned, type Finish, type Part, type Spot } from './models.ts';
import { sheet } from './surface.ts';

const { sin, cos, max, min, hypot, atan2, round, ceil, PI } = Math;
const C = LOOK.model;
export const PLATE: Finish = [0.28, 0.4, 0.55, 0], BARE: Finish = [0.75, 0.42, 0.5, 0], CLOTH: Finish = [0.05, 0.72, 0, 0], FOIL: Finish = [0.85, 0.3, 0, 0], PAINTED: Finish = [0.2, 0.42, 0.3, 0];
/** Mostly white. The few darker plates keep it from looking like one piece. */
export const WHITES = [C.hull, C.hull, C.hull, LOOK.ship.pale, LOOK.ship.pale, C.hull, C.hull, LOOK.ship.pale, LOOK.ship.worn];

let seed = 7;
export const restart = (n: number) => { seed = n; };
export const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const pick = <X>(list: X[]): X => list[Math.floor(random() * list.length)];

/** A closed skin over rows of points, turned the right way out. */
export function solid(rows: Spot[][], colour: string, finish: Finish, crease = 0.5): Part {
  let inside = 0;
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < rows[i].length; j++) for (const [a, b, c] of [[rows[i][j], rows[i + 1][j], rows[i][j + 1]], [rows[i][j + 1], rows[i + 1][j], rows[i + 1][j + 1]]])
    inside += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  return as(finish, part(sheet(rows, inside < 0, crease), [colour]));
}
const middleOf = (row: Spot[]): Spot => [0, 1, 2].map(k => row.reduce((s, p) => s + p[k], 0) / row.length) as Spot;
/** The same with both ends closed. Each row must come back to where it started. */
const capped = (rows: Spot[][], colour: string, finish: Finish, crease?: number) => { const a = middleOf(rows[0]), b = middleOf(rows[rows.length - 1]); return solid([rows[0].map(() => a), ...rows, rows[0].map(() => b)], colour, finish, crease); };

/** An outline [x, y][] drawn out from z0 to z1. */
export const beam = (outline: [number, number][], z0: number, z1: number, colour: string, finish = BARE): Part => {
  const loop = [...outline, outline[0]];
  return capped([z0, z1].map(z => loop.map(([x, y]): Spot => [x, y, z])), colour, finish, 0.3);
};
/** An outline [radius, z][] swept around the axis from one angle to another. */
export const sweep = (outline: [number, number][], from: number, to: number, steps: number, colour: string, finish = PLATE): Part => {
  const loop = [...outline, outline[0]];
  return capped(Array.from({ length: steps + 1 }, (_, i) => { const a = lerp(from, to, i / steps); return loop.map(([r, z]): Spot => [sin(a) * r, cos(a) * r, z]); }), colour, finish, 0.4);
};
/** A shape turned around the axis, from [radius, z] points. */
export const spun = (points: [number, number][], sides: number, colour: string, finish = BARE, x = 0, y = 0, z = 0): Part => {
  const up = points[0][1] < points[points.length - 1][1] ? points : [...points].reverse();
  return as(finish, turned(up, sides, colour, x, y, z, PI / 2));
};
/** A simple drum with bevelled ends. */
export const drum = (r: number, z0: number, z1: number, colour: string, finish = BARE, sides = 32, x = 0, y = 0, e = min(0.5, r * 0.12)) => spun([[0, z0], [r - e, z0], [r, z0 + e], [r, z1 - e], [r - e, z1], [0, z1]], sides, colour, finish, x, y);

/** A flat plate with a bevel, lying on the plane through (x, y, z) and turned about z by a: its top faces outwards at that angle. */
export function slab(w: number, h: number, d: number, colour: string, x: number, y: number, z: number, a = 0, finish = PLATE): Part {
  const b = min(0.14, h * 0.6, w * 0.2, d * 0.2), g = new T.BufferGeometry(), p: number[] = [], index: number[] = [];
  for (const [inset, up] of [[0, 0], [0, h - b], [b, h]]) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.push(sx * (w / 2 - inset), up, sz * (d / 2 - inset));
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, q = r * 4; index.push(q + i, q + 4 + i, q + j, q + j, q + 4 + i, q + 4 + j); }
  index.push(8, 11, 9, 9, 11, 10);
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return as(finish, part(flat, [colour, x, y, z, 0, 0, -a]));
}
/** A plain block: twelve triangles. */
export const brick = (w: number, h: number, d: number, colour: string, x: number, y: number, z: number, a = 0, finish = BARE): Part => as(finish, part(new T.BoxGeometry(w, h, d), [colour, x, y, z, 0, 0, -a]));
export const pane = (w: number, h: number, d: number, x: number, y: number, z: number, a = 0, power = 3, colour: string = C.window): Part => lit(part(new T.BoxGeometry(w, h, d), [colour, x, y, z, 0, 0, -a]), power);

/** A curved plate of armour on a drum of radius r. */
export function shell(r: number, h: number, z0: number, z1: number, a0: number, a1: number, colour: string, finish = PLATE): Part {
  const b = min(0.12, h * 0.6), n = max(1, ceil((a1 - a0) / 0.16)), turn = b / r;
  const across: [number, number][] = [[a0, 0], [a0, h - b], [a0 + turn, h], ...Array.from({ length: n - 1 }, (_, i): [number, number] => [lerp(a0, a1, (i + 1) / n), h]), [a1 - turn, h], [a1, h - b], [a1, 0]];
  const rows = ([[z0, 0], [z0, h - b], [z0 + b, h], [z1 - b, h], [z1, h - b], [z1, 0]] as const).map(([z, up]) => across.map(([a, k]): Spot => { const l = r + min(up, k); return [sin(a) * l, cos(a) * l, z]; }));
  return as(finish, part(sheet(rows, false, 0.3), [colour]));
}
/** A drum covered in armour: rows of plates with dark gaps, a few left out so that the machinery shows. */
export function armoured(r: number, cuts: number[], n: number, open = 0.12, colours = WHITES, h = 0.35): Part[] {
  const out: Part[] = [drum(r - 0.25, cuts[0], cuts[cuts.length - 1], C.dark)], step = 2 * PI / n;
  for (let k = 0; k + 1 < cuts.length; k++) for (let i = 0; i < n; i++) {
    const a = (i + (k % 2) / 2) * step, gap = 0.09 / r, z0 = cuts[k] + 0.09, z1 = cuts[k + 1] - 0.09;
    if (random() < open) out.push(...clutter(r - 0.3, z0, z1, a, a + step, 7));
    else out.push(shell(r - 0.1, h * (0.75 + random() * 0.6), z0, z1, a + gap, a + step - gap, pick(colours)));
  }
  return out;
}
/** Small machinery scattered over part of a drum. */
export function clutter(r: number, z0: number, z1: number, a0: number, a1: number, count: number, tall = 0.7): Part[] {
  return Array.from({ length: count }, () => {
    const a = lerp(a0, a1, 0.1 + random() * 0.8), long = min(z1 - z0, 0.5 + random() * 2.2), z = lerp(z0 + long / 2, z1 - long / 2, random()), h = 0.2 + random() * tall;
    return brick(0.3 + random() * 1.1, h, long, pick([C.frame, C.metal, C.dark, LOOK.ship.grey, C.metal]), sin(a) * (r + h / 2), cos(a) * (r + h / 2), z, a);
  });
}

/** Small machinery standing on a flat round wall that faces along z: way is 1 or -1. */
export function wallClutter(z: number, way: number, r0: number, r1: number, count: number, tall = 0.9): Part[] {
  return Array.from({ length: count }, () => { const a = random() * 2 * PI, r = lerp(r0, r1, random()), h = 0.2 + random() * tall; return brick(0.4 + random() * 1.6, 0.4 + random() * 1.4, h, pick([C.frame, C.metal, C.dark, LOOK.ship.grey, LOOK.ship.pale]), sin(a) * r, cos(a) * r, z + way * h / 2, a); });
}

/** A straight bar between two points. */
export function bar(a: Spot, b: Spot, thick: number, colour: string = C.frame, finish = BARE, sides = 4): Part {
  const way = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), long = way.length();
  const turn = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), way.normalize()));
  return as(finish, part(new T.CylinderGeometry(thick, thick, long, sides, 1, true), [colour, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, turn.x, turn.y, turn.z]));
}
/** An open frame of long beams and crossed struts. */
export function truss(z0: number, z1: number, half: number, step: number, colour: string = C.metal, thick = 0.28): Part[] {
  const corner: [number, number][] = [[half, half], [half, -half], [-half, -half], [-half, half]], n = max(1, round((z1 - z0) / step)), out: Part[] = [];
  corner.forEach(([x, y], i) => {
    const [u, v] = corner[(i + 1) % 4];
    out.push(bar([x, y, z0], [x, y, z1], thick * 1.5, colour));
    for (let k = 0; k <= n; k++) {
      const z = lerp(z0, z1, k / n), next = lerp(z0, z1, (k + 1) / n);
      out.push(bar([x, y, z], [u, v, z], thick, colour));
      if (k < n) out.push(k % 2 ? bar([x, y, z], [u, v, next], thick * 0.7, colour) : bar([u, v, z], [x, y, next], thick * 0.7, colour));
    }
  });
  return out;
}
/** A bent pipe. */
export const hose = (thick: number, colour: string, ...points: Spot[]): Part => as(FOIL, part(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)), false, 'catmullrom', 0.3), points.length * 3, thick, 6), [colour]));

/** A module wrapped in padded blankets, sewn into squares. */
export function padded(r: number, z0: number, z1: number, x: number, y: number, colour: string, n = 10, m = round((z1 - z0) / (r * 0.62))): Part {
  const fine = 3, rows: Spot[][] = [], at = (rad: number, a: number, z: number): Spot => [x + sin(a) * rad, y + cos(a) * rad, z];
  const loose = Array.from({ length: n * m }, () => 0.85 + random() * 0.3), long = z1 - z0;
  const ring = (rad: number, z: number) => Array.from({ length: n * fine + 1 }, (_, j) => at(rad, j / (n * fine) * 2 * PI, z));
  rows.push(ring(0, z0 - 0.6), ring(r * 0.7, z0 - 0.5));
  for (let i = 0; i <= m * fine; i++) rows.push(Array.from({ length: n * fine + 1 }, (_, j) => {
    const u = (i % fine) / fine, v = (j % fine) / fine, puff = i % fine && j % fine ? 1 : i % fine || j % fine ? 0.25 : 0, cell = loose[min(m - 1, Math.floor(i / fine)) * n + Math.floor(j / fine) % n] ?? 1;
    const wobble = puff ? sin(u * 5 + j * 1.7) * cos(v * 4 + i * 2.3) * 0.018 * r : 0;
    return at(r * (0.87 + 0.13 * puff * cell) + wobble, j / (n * fine) * 2 * PI, z0 + long * i / (m * fine));
  }));
  rows.push(ring(r * 0.7, z1 + 0.5), ring(0, z1 + 0.6));
  return solid(rows, colour, CLOTH, 0.62);
}

/** A round tank of gold panels held by a white band. */
export const goldTank = (r: number, x: number, y: number, z: number, a: number): Part[] => {
  const g = new T.IcosahedronGeometry(r, 4);
  g.computeVertexNormals();
  return [as([0.72, 0.36, 0, 0], part(g, [LOOK.ship.gold, x, y, z, 0.4, a, 0.2])), as(PLATE, part(new T.TorusGeometry(r, 0.3, 4, 36), [C.hull, x, y, z, 0, PI / 2, 0])), as(BARE, part(new T.TorusGeometry(r + 0.05, 0.16, 4, 36), [C.metal, x, y, z]))];
};
/** A long tank with round ends, bands and a pipe down its back. */
export function longTank(r: number, z0: number, z1: number, x: number, y: number, colour: string): Part[] {
  const cap = (k: number) => [[r * 0.38, 0], [r * 0.72, 0.16 * r], [r * 0.93, 0.42 * r], [r, 0.8 * r]].map(([a, b]): [number, number] => k > 0 ? [a, z0 + b] : [a, z1 - b]), a = atan2(x, y), far = hypot(x, y) + r;
  const out = [spun([[0, z0], ...cap(1), ...cap(-1).reverse(), [0, z1]], 24, colour, [0.35, 0.36, 0.7, 0], x, y)];
  for (const k of [0.12, 0.34, 0.37, 0.63, 0.66, 0.88]) out.push(spun([[r, -0.35], [r + 0.16, -0.25], [r + 0.16, 0.25], [r, 0.35]], 24, k === 0.37 || k === 0.63 ? C.signal : LOOK.ship.pale, PAINTED, x, y, lerp(z0, z1, k)));
  out.push(hose(0.16, C.metal, [sin(a) * (far - 1.6), cos(a) * (far - 1.6), z0 + 0.6], [sin(a) * (far + 0.3), cos(a) * (far + 0.3), z0 + r], [sin(a) * (far + 0.3), cos(a) * (far + 0.3), z1 - r], [sin(a) * (far - 1.6), cos(a) * (far - 1.6), z1 - 0.6]));
  return out;
}
/** A dish on an arm. `turn` points it. */
export function dish(r: number, x: number, y: number, z: number, turn: Spot): Part[] {
  const set = (p: Part): Part => ({ ...p, at: [x, y, z], turn }), feed = new T.Euler(...turn);
  const tip = (rad: number, a: number, h: number): Spot => { const v = new T.Vector3(sin(a) * rad, h, cos(a) * rad).applyEuler(feed); return [x + v.x, y + v.y, z + v.z]; };
  return [set(as(PAINTED, turned([[0, -0.1 * r], [r * 0.5, 0], [r, 0.34 * r], [r * 0.97, 0.37 * r], [r * 0.5, 0.05 * r], [0, -0.03 * r]], 28, C.hull))), set(as(BARE, turned([[0, -0.4 * r], [0.2 * r, -0.36 * r], [0.24 * r, -0.05 * r], [0, -0.04 * r]], 12, C.frame))),
    ...[0, 2.1, 4.2].map(a => bar(tip(r * 0.8, a, 0.24 * r), tip(0, 0, 0.72 * r), 0.03 * r, C.metal)), set(as(BARE, turned([[0, 0.6 * r], [0.09 * r, 0.62 * r], [0.07 * r, 0.78 * r], [0, 0.8 * r]], 8, C.metal)))];
}

/** A main engine: bronze neck, dark tiled bell, bronze lip, and a hot throat. It blows towards -z; z is where the bell begins. */
export function engine(r: number, x: number, y: number, z: number): Part[] {
  const curve = (t: number) => r * (0.3 + 0.7 * t ** 0.62), long = r * 1.9, out: Part[] = [], N = 9, sides = r > 6 ? 44 : 28;
  for (let i = 0; i < N; i++) {
    const a = i / N, b = (i + 1) / N, colour = i < 2 || i === N - 1 ? LOOK.ship.bronze : i === N - 2 ? C.frame : C.dark;
    out.push(spun([[curve(b) - 0.02 * r, -b * long + 0.004 * r], [curve(b), -b * long + 0.02 * r], [curve(a) + 0.012 * r, -a * long - 0.004 * r], [curve(a) - 0.02 * r, -a * long]], sides, colour, i < 2 || i === N - 1 ? [0.85, 0.34, 0.5, 0] : [0.6, 0.42, 0.8, 0], x, y, z));
  }
  // The inside, seen from behind.
  const inner = Array.from({ length: 7 }, (_, i): [number, number] => [curve(i / 6) - (i < 6 ? 0.03 * r : 0), -i / 6 * long]);
  out.push(as([0.5, 0.5, 0.4, 0], turned(inner, sides, C.frame, x, y, z, PI / 2)));
  out.push(lit(part(new T.CircleGeometry(curve(0), 24).rotateY(PI), [LOOK.ship.flame[1], x, y, z - 0.04 * r]), 1.6));
  // Ribs down the outside, and the ring of machinery that feeds it.
  for (let i = 0; i < (r > 6 ? 24 : 12); i++) { const a = i / (r > 6 ? 24 : 12) * 2 * PI; for (const [p, q] of [[0.04, 0.4], [0.4, 0.96]]) out.push(bar([x + sin(a) * curve(p) * 1.02, y + cos(a) * curve(p) * 1.02, z - p * long], [x + sin(a) * curve(q) * 1.015, y + cos(a) * curve(q) * 1.015, z - q * long], 0.014 * r, C.metal)); }
  for (const [t, k] of [[0, 0.07], [0.12, 0.035], [0.5, 0.02]]) out.push(as(BARE, part(new T.TorusGeometry(curve(t) + 0.04 * r, k * r, 6, sides), [C.metal, x, y, z - t * long])));
  return out;
}
export const beacon = (x: number, y: number, z: number, colour: string, r = 0.4, power = 7): Part => lit({ ...ball(r, colour, x, y, z), shape: new T.OctahedronGeometry(r, 1) }, power);
