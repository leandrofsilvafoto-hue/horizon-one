// Draws the mines: the mouths in the hillsides, and the tunnels of the one you are in. Their walls face inwards only, so you always look in past the nearest one.
import * as T from 'three';
import { LOOK } from './look.ts';
import { clamp, distance, lerp, type Point } from './maths.ts';
import { atMouth, mines, rockAt, rough, toRock, tunnelsOf, veinSpots, type Mine } from './mines.ts';
import { as, box, decal, housing, lit, meshes, model, tube, type Decal, type Part, type Spot } from './models.ts';
import { groundAt } from './planet.ts';
import { boulderShapes, pebbleShapes } from './stones.ts';
import { strut } from './structures.ts';
import { cragMaterial, softSpot, tunnelMaterial } from './surfaces.ts';
import { scene } from './world.ts';

const { sin, cos, floor, hypot, max, min, atan2, PI } = Math;
const C = LOOK.model, M = LOOK.mine, S = 0.9; // metres between the corners of the floor
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** A light that never moves. reach: metres within which it counts. */
type Lamp = { x: number; y: number; z: number; colour: T.Color; power: number; reach: number };
const lampAt = (p: Point, up: number, colour: string, power: number, reach = 15): Lamp => ({ x: p.x, y: groundAt(p.x, p.z) + up, z: p.z, colour: new T.Color(colour), power, reach });

/** The open space of a mine on a grid, so that asking how far the rock is costs nothing. */
class Space {
  x0: number; z0: number; nx: number; nz: number; off: Float32Array;
  constructor(m: Mine) {
    const { rooms } = tunnelsOf(m), edge = 6;
    this.x0 = min(...rooms.map(r => r.x - r.r)) - edge; this.z0 = min(...rooms.map(r => r.z - r.r)) - edge;
    this.nx = Math.ceil((max(...rooms.map(r => r.x + r.r)) + edge - this.x0) / S); this.nz = Math.ceil((4.5 - this.z0) / S);
    this.off = new Float32Array((this.nx + 1) * (this.nz + 1));
    for (let j = 0; j <= this.nz; j++) for (let i = 0; i <= this.nx; i++) this.off[j * (this.nx + 1) + i] = rockAt(m, this.x0 + i * S, this.z0 + j * S);
  }
  corner = (i: number, j: number) => ({ x: this.x0 + i * S, z: this.z0 + j * S, off: this.off[j * (this.nx + 1) + i] });
  at(x: number, z: number): number { const i = clamp(Math.round((x - this.x0) / S), 0, this.nx), j = clamp(Math.round((z - this.z0) / S), 0, this.nz); return this.off[j * (this.nx + 1) + i]; }
  /** How much of a lamp can be seen from a place, 0 to 1. */
  clear(l: Lamp, x: number, z: number): number {
    const far = hypot(l.x - x, l.z - z), n = Math.ceil(far / 1.2);
    let open = 1;
    for (let i = 1; i < n; i++) { const t = i / n, off = this.at(lerp(x, l.x, t), lerp(z, l.z, t)); if (t > 0.12 && off > -0.2) { open -= (off + 0.2) * 0.9; if (open <= 0) return 0; } }
    return open;
  }
}

/** Light from all the lamps at a place: its colour, and the way most of it comes from. */
const sum = new T.Color(), mostly = new T.Vector3();
function shine(space: Space, lamps: Lamp[], x: number, y: number, z: number): void {
  sum.setRGB(0, 0, 0); mostly.set(0, 0, 0);
  for (const l of lamps) {
    const dx = l.x - x, dy = l.y - y, dz = l.z - z, far = hypot(dx, dy, dz);
    if (far > l.reach) continue;
    const k = l.power * (1 - (far / l.reach) ** 2) ** 2 / (1 + far * far * 0.13) * space.clear(l, x, z);
    if (k <= 0) continue;
    sum.r += l.colour.r * k; sum.g += l.colour.g * k; sum.b += l.colour.b * k;
    mostly.x += dx / far * k; mostly.y += dy / far * k; mostly.z += dz / far * k;
  }
  mostly.normalize();
}

/* ---------- Rock ---------- */

/** Heights up the wall, how far out it leans there, how uneven it is, and how much light still reaches it. */
const WALL = [[-0.5, -0.2, 0.2, 0.7], [0.4, 0.05, 0.5, 1], [1.3, 0.15, 0.7, 1], [2.3, 0.05, 0.8, 1], [3.3, 0.2, 0.9, 0.8], [4.3, 0.65, 1, 0.45], [5.2, 1.4, 1, 0.12], [5.9, 2.4, 1, 0]];
function rockShape(m: Mine, space: Space, lamps: Lamp[]): T.BufferGeometry {
  const places: number[] = [], index: number[] = [], shades: number[] = [], opens: number[] = [], shared = new Map<string, number>(), edge: Point[] = [];
  const spot = (x: number, y: number, z: number, shade: number, ox = 0, oz = 0) => { places.push(x, y, z); shades.push(shade); opens.push(ox, oz); return shades.length - 1; };
  // Where the outline crosses a side of a square. grow: draw it this much further out.
  const cutOf = (c: { x: number; z: number; off: number }[], grow: number) => {
    const inside: Point[] = [], cut: Point[] = [];
    c.forEach((a, i) => {
      const b = c[(i + 1) % 4], p = a.off - grow, q = b.off - grow;
      if (p <= 0) inside.push(a);
      if (p <= 0 !== q <= 0) { const t = p / (p - q), o = { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t) }; inside.push(o); cut.push(o); }
    });
    return { inside, cut };
  };
  const floorSpot = (p: Point) => { const key = p.x.toFixed(2) + ',' + p.z.toFixed(2); let q = shared.get(key); if (q === undefined) shared.set(key, q = spot(p.x, groundAt(p.x, p.z), p.z, 1)); return q; };
  const column = (p: Point): number => {
    const key = 'w' + p.x.toFixed(2) + ',' + p.z.toFixed(2);
    let first = shared.get(key);
    if (first !== undefined) return first;
    const way = toRock(m, p.x, p.z), broad = toRock(m, p.x, p.z, 1.6), low = groundAt(p.x, p.z);
    edge.push(p);
    WALL.forEach(([y, out, uneven, shade], i) => {
      const o = max(-0.3, out + uneven * (rough((p.x + y * 0.5) / 1.5, (p.z - y * 0.8) / 1.5) * 0.55 + rough(p.x / 0.8 + y, p.z / 0.8 - y) * 0.22)), q = spot(p.x + way.x * o, low + y + (i > 1 ? rough(p.x / 2.2, p.z / 2.2 + 9) * 0.5 * i / 4 : 0), p.z + way.z * o, shade, i ? -broad.x : 0, i ? -broad.z : 0);
      if (!i) shared.set(key, first = q);
    });
    return first!;
  };
  for (let j = 0; j < space.nz; j++) for (let i = 0; i < space.nx; i++) {
    const c = [space.corner(i, j), space.corner(i, j + 1), space.corner(i + 1, j + 1), space.corner(i + 1, j)];
    if (c.every(o => o.off > 0.5)) continue;
    const q = cutOf(c, 0.5).inside.map(floorSpot);
    for (let k = 2; k < q.length; k++) index.push(q[0], q[k - 1], q[k]);
    const { cut } = cutOf(c, 0);
    for (let k = 1; k < cut.length; k += 2) {
      let [a, b] = [cut[k - 1], cut[k]];
      const way = toRock(m, (a.x + b.x) / 2, (a.z + b.z) / 2);
      if ((b.z - a.z) * way.x - (b.x - a.x) * way.z > 0) [a, b] = [b, a];
      const u = column(a), v = column(b);
      for (let l = 0; l < WALL.length - 1; l++) index.push(u + l, u + l + 1, v + l, v + l, u + l + 1, v + l + 1);
    }
  }
  // Fallen rock along the foot of the walls.
  const roll = dice(m.id * 311 + 17), stones = boulderShapes(true), put = new T.Matrix4(), at = new T.Vector3();
  for (const p of edge) if (roll() < 0.16 && p.z < -2) {
    const way = toRock(m, p.x, p.z), size = 0.22 + roll() ** 2 * 0.95, out = 0.25 - size * 0.5, x = p.x + way.x * out, z = p.z + way.z * out, stone = stones[floor(roll() * stones.length)], first = places.length / 3;
    if (veinSpots.some(v => hypot(v.x - x, v.z - z) < 2)) continue;
    put.makeRotationFromEuler(new T.Euler(roll() * 6, roll() * 6, roll() * 6)).scale(at.set(size, size * (0.8 + roll() * 0.7), size)).setPosition(x, groundAt(x, z) + size * 0.25, z);
    const from = stone.attributes.position;
    for (let i = 0; i < from.count; i++) { at.fromBufferAttribute(from, i).applyMatrix4(put); spot(at.x, at.y, at.z, 1); }
    for (let i = 0; i < stone.index!.count; i++) index.push(first + stone.index!.getX(i));
  }
  // Loose stones on the floor.
  const pebbles = pebbleShapes();
  for (let i = 0; i < 900; i++) {
    const x = space.x0 + roll() * space.nx * S, z = space.z0 + roll() * space.nz * S, size = 0.05 + roll() ** 4 * 0.3, stone = pebbles[floor(roll() * pebbles.length)], first = places.length / 3;
    if (space.at(x, z) > -0.3 || z > -1) continue;
    put.makeRotationFromEuler(new T.Euler(roll(), roll() * 6, roll())).scale(at.set(size, size, size)).setPosition(x, groundAt(x, z) + size * 0.25, z);
    const from = stone.attributes.position;
    for (let k = 0; k < from.count; k++) { at.fromBufferAttribute(from, k).applyMatrix4(put); spot(at.x, at.y, at.z, 1); }
    for (let k = 0; k < stone.index!.count; k++) index.push(first + stone.index!.getX(k));
  }
  [...stones, ...pebbles].forEach(s => s.dispose());
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  // Lamps, and the minerals that show in the walls around each vein.
  const n = shades.length, glow = new Float32Array(n * 4), from = new Float32Array(n * 3), seam = new Float32Array(n * 4), tint = new T.Color(), veins = veinSpots.filter(v => v.mine === m.id);
  for (let i = 0; i < n; i++) {
    const x = places[i * 3], y = places[i * 3 + 1], z = places[i * 3 + 2];
    shine(space, lamps, x, y, z);
    glow.set([sum.r, sum.g, sum.b, shades[i]], i * 4);
    from.set([mostly.x, mostly.y, mostly.z], i * 3);
    let most = 0;
    for (const v of veins) { const k = max(0, 1 - hypot(x - v.x, z - v.z) / 5.2); if (k > most) { most = k; tint.set(LOOK.mineral[v.kind]); } }
    if (most) seam.set([tint.r * M.seam, tint.g * M.seam, tint.b * M.seam, most], i * 4);
  }
  g.setAttribute('open', new T.Float32BufferAttribute(opens, 2));
  g.setAttribute('glow', new T.BufferAttribute(glow, 4)); g.setAttribute('from', new T.BufferAttribute(from, 3)); g.setAttribute('seam', new T.BufferAttribute(seam, 4));
  return g;
}

/* ---------- What people left behind ---------- */

/** Turn some parts and set them down. */
function spin(parts: Part[], x: number, y: number, z: number, ry: number): Part[] {
  const m = new T.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  return parts.map(p => { p.shape.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...p.turn)).setPosition(...p.at).premultiply(m)); return { ...p, at: [0, 0, 0], turn: [0, 0, 0], round: undefined }; });
}
/** A steel frame that holds up the roof, across a tunnel that runs along z. */
const frame = (half: number, on: boolean): Part[] => [
  ...[-1, 1].flatMap(s => [housing(0.26, 3.5, 0.34, 0.03, C.band, s * half, 1.75, 0), housing(0.34, 1.05, 0.42, 0.04, C.hull, s * half, 0.55, 0), box(0.36, 0.09, 0.44, LOOK.accent, s * half, 1.16, 0), strut([s * half, 2.6, 0], [s * (half - 0.9), 3.42, 0], 0.07, C.metal, 6)]),
  housing(half * 2 + 0.5, 0.3, 0.36, 0.03, C.band, 0, 3.56, 0), housing(1.5, 0.2, 0.46, 0.04, C.hull, 0, 3.36, 0),
  ...(on ? [lit(box(1.2, 0.05, 0.24, M.lamp, 0, 3.25, 0), 5)] : [box(1.2, 0.05, 0.24, C.dark, 0, 3.25, 0)]),
];
/** A work light on three legs, shining along +z. */
const workLight = (colour: string): Part[] => [
  ...[0, 1, 2].map(i => strut([0, 1.7, 0], [sin(i * 2.1) * 0.55, 0, cos(i * 2.1) * 0.55], 0.03, C.metal, 5)), tube(0.04, 0.04, 0.7, 6, C.dark, 0, 1.95, 0),
  ...[-0.3, 0.3].flatMap(x => [housing(0.5, 0.36, 0.16, 0.03, C.hull, x, 2.35, 0, 0.35), lit(box(0.42, 0.28, 0.02, colour, x, 2.33, 0.09, 0.35), 6)]), box(0.5, 0.3, 0.36, LOOK.accent, 0.5, 0.15, -0.3),
];
const crate = (hull: string): Part[] => [housing(1.15, 0.8, 0.8, 0.05, hull, 0, 0.42, 0), ...[-0.38, 0.38].map(x => box(0.1, 0.84, 0.84, C.band, x, 0.42, 0)), box(0.3, 0.1, 0.03, LOOK.accent, 0, 0.6, 0.405)];
/** An ore cart with its load, along z. */
const cart = (ore: string): Part[] => [
  housing(1.25, 0.75, 1.9, 0.08, C.hull, 0, 0.95, 0), box(1.05, 0.06, 1.7, C.dark, 0, 1.31, 0), box(1.3, 0.1, 1.95, C.band, 0, 0.72, 0), box(1.27, 0.08, 1.92, LOOK.accent, 0, 1.2, 0),
  ...[-0.6, 0.6].flatMap(z => [-0.5, 0.5].map(x => tube(0.24, 0.24, 0.1, 12, C.metal, x, 0.36, z, 0, 0, PI / 2))), ...[0, 1, 2, 3, 4, 5].map(i => housing(0.5, 0.4, 0.5, 0.14, ore, sin(i * 2.4) * 0.27, 1.38 + (i % 2) * 0.1, (i - 2.5) * 0.27, i, i * 2, 0)), tube(0.03, 0.03, 0.9, 6, C.metal, 0, 0.9, 1.2, 1.1)];
/** A drill on tracks, its arm up, facing +z. */
const drillRig = (): Part[] => [
  ...[-0.62, 0.62].map(x => housing(0.4, 0.55, 2.3, 0.16, C.tyre, x, 0.3, 0)), housing(1.15, 0.7, 1.7, 0.1, C.hull, 0, 0.92, -0.2), housing(0.8, 0.5, 0.7, 0.08, C.band, 0, 1.5, -0.55), lit(box(0.6, 0.08, 0.03, M.lamp, 0, 1.6, -0.19), 4), box(1.17, 0.1, 1.72, LOOK.accent, 0, 1.18, -0.2),
  strut([0, 1.1, 0.5], [0, 2.1, 1.5], 0.13, C.hull, 8), strut([0, 2.1, 1.5], [0, 1.5, 2.3], 0.1, C.metal, 8), strut([0, 1.62, 2.14], [0, 1.0, 2.95], 0.09, C.drill, 7), strut([0.1, 1.2, 0.3], [0.1, 1.9, 1.2], 0.05, C.metal, 6)];

/** The shortest way through the mine from the way in to its last room, for the rails. */
function longWay(m: Mine): Point[] {
  const { rooms, ways } = tunnelsOf(m), ends = ways.map(w => [w[0], w.at(-1)!].map(p => rooms.findIndex(r => distance(r, p) < 0.01))), from = new Map<number, { by: number; back: boolean; room: number }>(), line = [0];
  while (line.length) { const at = line.shift()!; ends.forEach(([a, b], w) => { const to = a === at ? b : b === at ? a : -1; if (to > 0 && !from.has(to)) { from.set(to, { by: w, back: b === at, room: at }); line.push(to); } }); }
  const out: Point[] = [];
  for (let at = rooms.length - 1; at > 0;) { const f = from.get(at)!, w = f.back ? [...ways[f.by]] : [...ways[f.by]].reverse(); out.push(...w.slice(out.length ? 1 : 0)); at = f.room; }
  return out.reverse();
}

type Kit = { parts: Part[]; decals: Decal[]; lamps: Lamp[] };
function furnish(m: Mine): Kit {
  const { rooms, ways } = tunnelsOf(m), roll = dice(m.id * 97 + 5), parts: Part[] = [], decals: Decal[] = [], lamps: Lamp[] = [], veins = veinSpots.filter(v => v.mine === m.id);
  const down = (list: Part[], x: number, z: number, ry: number, up = 0) => parts.push(...spin(list, x, groundAt(x, z) + up, z, ry));
  // The way in, with the light of the sky behind it.
  down(frame(2.35, true), m.middle, -0.6, 0); down(frame(2.35, true), m.middle, -4.6, 0);
  lamps.push(lampAt({ x: m.middle, z: 1.5 }, 2.6, M.day, 15, 18), lampAt({ x: m.middle, z: -4.6 }, 2.9, M.lamp, 7));
  decals.push(decal(m.name.toUpperCase(), 1.3, 0.22, [m.middle, groundAt(m.middle, -4.6) + 3.56, -4.41]));
  // Frames along the tunnels. Some of their lamps have failed.
  ways.forEach((w, n) => { for (let i = 1; i < w.length - 1; i += 2) {
    const a = w[i], ry = atan2(w[i + 1].x - w[i - 1].x, w[i + 1].z - w[i - 1].z), on = n === 0 || roll() < 0.62, side = (s: number) => { let far = 1; while (far < 5 && rockAt(m, a.x + cos(ry) * s * far, a.z - sin(ry) * s * far) < -0.25) far += 0.1; return far; };
    const l = side(-1), r = side(1), mid = { x: a.x + cos(ry) * (r - l) / 2, z: a.z - sin(ry) * (r - l) / 2 };
    if ((l + r) / 2 > 3.6 || veins.some(v => distance(v, mid) < 4)) continue;
    down(frame((l + r) / 2, on), mid.x, mid.z, ry);
    if (on) lamps.push(lampAt(mid, 2.9, M.lamp, 9));
  } });
  // Every room has a work light, and things standing around the walls.
  rooms.slice(1).forEach((r, n) => {
    const cold = n % 3 === 2, from = roll() * 6.28;
    let set = 0;
    for (let k = 0; k < 24 && set < 4; k++) {
      const a = from + k * 0.9, clearOf = (p: Point, far: number) => veins.every(v => distance(v, p) > far) && ways.every(w => w.every((q, i) => !i || [0, 0.25, 0.5, 0.75].every(t => hypot(lerp(q.x, w[i - 1].x, t) - p.x, lerp(q.z, w[i - 1].z, t) - p.z) > 2.6 || distance(q, r) < 3.5)));
      let far = 1; while (far < 14 && rockAt(m, r.x + sin(a) * far, r.z + cos(a) * far) < -0.95) far += 0.1;
      const p = { x: r.x + sin(a) * far, z: r.z + cos(a) * far };
      if (far < 2.5 || !clearOf(p, 3.4) || rails.some(q => distance(q, p) < 1.9)) continue;
      const face = a + PI, what = set++;
      if (what === 0) { down(workLight(cold ? M.cold : M.lamp), p.x, p.z, face); lamps.push(lampAt({ x: p.x + sin(face) * 0.5, z: p.z + cos(face) * 0.5 }, 2.35, cold ? M.cold : M.lamp, 17, 20)); }
      else if (what === 1 && r.r > 6.5) down(drillRig(), p.x + sin(face) * 0.9, p.z + cos(face) * 0.9, a + 0.3);
      else { down(crate(roll() < 0.5 ? C.hull : C.frame), p.x, p.z, face + roll() * 0.4 - 0.2); if (roll() < 0.5) down(crate(C.hull), p.x, p.z, face + roll() * 0.8 - 0.4, 0.82); }
    }
  });
  return { parts, decals, lamps };
}
let rails: Point[] = [];
/** Two rails on sleepers, half sunk in the floor, and a cart that never made it out. */
function layRails(m: Mine): Part[] {
  const way = longWay(m).map(p => new T.Vector3(p.x, 0, p.z)), curve = new T.CatmullRomCurve3(way), N = Math.round(curve.getLength() / 1.1), list = curve.getSpacedPoints(N), parts: Part[] = [];
  rails = list.map(p => ({ x: p.x, z: p.z }));
  const last = N - 7;
  for (let i = 1; i < last; i++) {
    const a = list[i], b = list[i + 1], ry = atan2(b.x - a.x, b.z - a.z), y = groundAt(a.x, a.z), y2 = groundAt(b.x, b.z);
    parts.push(...spin([box(1.7, 0.1, 0.24, C.wreckDark, 0, 0.02, 0)], a.x, y, a.z, ry));
    for (const s of [-0.5, 0.5]) { const p: Spot = [a.x + cos(ry) * s, y + 0.12, a.z - sin(ry) * s], ry2 = i + 2 <= N ? atan2(list[i + 2].x - b.x, list[i + 2].z - b.z) : ry, q: Spot = [b.x + cos(ry2) * s, y2 + 0.12, b.z - sin(ry2) * s]; parts.push(as([0.9, 0.3, 0, 0], strut(p, q, 0.055, C.metal, 4))); }
  }
  const c = list[floor(last * 0.72)], d = list[floor(last * 0.72) + 1];
  parts.push(...spin(cart(LOOK.deposit[m.kind][1]), c.x, groundAt(c.x, c.z) - 0.02, c.z, atan2(d.x - c.x, d.z - c.z)));
  return parts;
}

/* ---------- The mine you are in ---------- */
let shown: { m: Mine; group: T.Group; lamps: Lamp[]; space: Space; motes: T.Points } | null = null;
function build(m: Mine): NonNullable<typeof shown> {
  const group = new T.Group(), track = layRails(m), kit = furnish(m), veins = veinSpots.filter(v => v.mine === m.id), space = new Space(m);
  // Veins shine a little of their own colour onto the floor and walls.
  const lamps = [...kit.lamps, ...veins.map(v => lampAt({ x: v.x + sin(v.angle) * 0.9, z: v.z + cos(v.angle) * 0.9 }, 1.3, LOOK.mineral[v.kind], 6, 10))];
  const rock = new T.Mesh(rockShape(m, space, lamps), tunnelMaterial);
  group.add(rock);
  const kitModel = model([...track, ...kit.parts], kit.decals), shape = kitModel.solid, at = shape.attributes.position, face = shape.attributes.normal, finish = shape.attributes.finish;
  // The same lamps on everything people left behind.
  for (let i = 0; i < at.count; i++) if (!finish.getW(i)) {
    shine(space, lamps, at.getX(i), at.getY(i), at.getZ(i));
    finish.setW(i, min(0.3, 0.011 + (sum.r + sum.g + sum.b) / 3 * (0.06 + 0.32 * max(0, mostly.x * face.getX(i) + mostly.y * face.getY(i) + mostly.z * face.getZ(i)))));
  }
  const things = meshes(kitModel);
  things.traverse(o => { o.castShadow = o.receiveShadow = false; });
  group.add(things);
  // A soft halo around every lamp, and dust hanging in the air.
  const points = (list: { x: number; y: number; z: number; colour: T.Color }[], size: number, opacity: number) => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(list.flatMap(p => [p.x, p.y, p.z]), 3));
    g.setAttribute('color', new T.Float32BufferAttribute(list.flatMap(p => [p.colour.r, p.colour.g, p.colour.b]), 3));
    const p = new T.Points(g, new T.PointsMaterial({ map: softSpot, size, opacity, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
    p.frustumCulled = false; p.renderOrder = 2;
    group.add(p);
    return p;
  };
  points(lamps.filter(l => l.power > 6.5), 6.5, 0.3);
  const roll = dice(m.id + 41), specks: { x: number; y: number; z: number; colour: T.Color }[] = [];
  for (let k = 0; k < 6000 && specks.length < 700; k++) { const x = space.x0 + roll() * space.nx * S, z = space.z0 + roll() * space.nz * S; if (space.at(x, z) > -0.4) continue; const y = groundAt(x, z) + 0.3 + roll() * 3.6; shine(space, lamps, x, y, z); specks.push({ x, y, z, colour: sum.clone().multiplyScalar(0.5) }); }
  const motes = points(specks, 0.09, 0.8);
  scene.add(group);
  return { m, group, lamps, space, motes };
}
/** Draw the mine somebody is in, or none. */
export function showTunnels(m: Mine | null): void {
  if (shown?.m === m || (!shown && !m)) return;
  if (shown) {
    scene.remove(shown.group);
    shown.group.traverse(o => { const g = (o as T.Mesh).geometry; g?.dispose(); if (o instanceof T.Points) (o.material as T.Material).dispose(); });
    shown = null;
  }
  if (m) shown = build(m);
}
/** The light where somebody stands, for the one real lamp there is. */
export function lampHere(p: Point): { colour: T.Color; strength: number } {
  if (!shown) return { colour: sum, strength: 0 };
  const t = performance.now() / 1000;
  shown.motes.position.set(sin(t * 0.13) * 0.5, sin(t * 0.21) * 0.25, cos(t * 0.17) * 0.5);
  shine(shown.space, shown.lamps, p.x, groundAt(p.x, p.z) + 1.4, p.z);
  const strength = max(sum.r, sum.g, sum.b);
  if (strength > 0) sum.multiplyScalar(1 / strength);
  return { colour: sum, strength };
}

/* ---------- The mouths ---------- */
const mouthOf = (pose: T.Matrix4): Mine => { const p = { x: pose.elements[12], z: pose.elements[14] }; return mines.reduce((a, b) => distance(b, p) < distance(a, p) ? b : a); };
{
  const boulders = boulderShapes(), roll = dice(77), spots: { shape: T.BufferGeometry; pose: T.Matrix4 }[] = [], turn = new T.Quaternion(), at = new T.Vector3(), size = new T.Vector3();
  for (const m of mines) {
    const y = groundAt(m.x, m.z);
    const stone = (which: number, side: number, up: number, out: number, big: number, tall = 1, deep = 1) => { const p = atMouth(m, side, out); spots.push({ shape: boulders[which], pose: new T.Matrix4().compose(at.set(p.x, y + up, p.z), turn.setFromEuler(new T.Euler((roll() - 0.5) * 0.5, m.angle + roll() * 6, (roll() - 0.5) * 0.5)), size.set(big, big * tall, big * deep)) }); };
    // Shoulders on both sides, and a roof of blocks over the frame.
    for (const s of [-1, 1]) { stone(0, s * 4.2, 1.1, -0.6, 2.1, 1.5); stone(2, s * 4.7, 1.4, -3.6, 2.7, 1.5); stone(3, s * 6.6, 0.4, -1.2, 1.7); stone(1, s * 3.9, 0.3, 1.9, 0.9); stone(2, s * 5.6, 0.2, 2.2, 0.7); stone(0, s * 7.6, 1, -4.6, 2.6, 1.3); stone(3, s * 2.9, 4.6, -2.3, 1.7, 0.9); }
    stone(1, 0.4, 5.1, -2.6, 2.4, 0.8); stone(2, -1.2, 5.3, -4.6, 2.9, 0.9); stone(0, 2, 5.2, -5.2, 2.7, 0.9); stone(3, 0, 2.4, -7.6, 3.6, 1.2);
    const lampsOn = lit(box(1.7, 0.07, 0.2, M.lamp, 0, 3.5, 0.45), 6), parts: Part[] = [
      box(4.3, 0.12, 5.6, C.band, 0, 0.0, -1.9), ...[0, 1, 2, 3].flatMap(i => [-1, 1].flatMap(s => [housing(0.34, 3.9, 0.34, 0.04, C.band, s * 2.25, 1.95, 0.35 - i * 1.35)]).concat(housing(4.8, 0.34, 0.34, 0.04, C.band, 0, 3.85, 0.35 - i * 1.35))),
      ...[-1, 1].flatMap(s => [housing(0.62, 3.0, 0.7, 0.07, C.hull, s * 2.3, 1.5, 0.45), box(0.64, 0.14, 0.72, LOOK.accent, s * 2.3, 2.5, 0.45), box(0.06, 3.8, 5, C.dark, s * 2.42, 1.9, -2), lit(box(0.1, 0.5, 0.05, M.lamp, s * 2.3, 1.7, 0.82), 4)]),
      housing(5.4, 0.8, 0.75, 0.08, C.hull, 0, 4.1, 0.45), box(5.42, 0.08, 0.77, LOOK.accent, 0, 3.74, 0.45), lampsOn, box(4.8, 0.06, 5, C.dark, 0, 3.95, -2),
      as([0, 1, 0, 0], box(4.8, 4, 0.05, '#020304', 0, 2, -4.4)), ...[-0.5, 0.5].map(x => box(0.09, 0.1, 5.2, C.metal, x, 0.1, -1.7)), ...[0, 1, 2, 3, 4].map(i => box(1.7, 0.08, 0.24, C.wreckDark, 0, 0.08, 0.6 - i)),
      ...spin(crate(C.hull), 3.5, 0, 3.1, 0.4), ...spin(crate(C.frame), 4.3, 0, 4.3, -0.3), ...spin(workLight(M.lamp), -3.6, 0, 3.2, 0.5),
    ];
    const g = meshes(model(parts, [decal(m.name.toUpperCase(), 2.6, 0.44, [0, 4.12, 0.835], 0, 0, C.dark)], 2.4));
    g.position.set(m.x, y, m.z); g.rotation.y = m.angle;
    scene.add(g);
  }
  // One group for each mouth, so that only those in the picture cost anything.
  for (const m of mines) for (const shape of boulders) { const mine = spots.filter(s => s.shape === shape && mouthOf(s.pose) === m); if (!mine.length) continue; const mesh = new T.InstancedMesh(shape, cragMaterial, mine.length); mine.forEach((s, i) => mesh.setMatrixAt(i, s.pose)); mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); scene.add(mesh); }
}
