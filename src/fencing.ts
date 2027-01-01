// Draws the fences, walls and gates. Every piece is made of bays about three metres long that lean with the ground, so one small set of shapes serves them all.
import * as T from 'three';
import type { Game } from './game.ts';
import { LOOK } from './look.ts';
import { smooth, type Point } from './maths.ts';
import { as, lit, model, tube, type Finish, type Part } from './models.ts';
import { groundAt } from './planet.ts';
import { levelOf, type Wall } from './state.ts';
import { prism } from './structures.ts';
import { kitMaterial } from './surfaces.ts';
import { WALLS, isMarked, openness, wallLength, wallShare, wallsOf } from './walls.ts';
import { broken, dustOf, harmOf } from './wear.ts';
import { scene } from './world.ts';
import { roomForWear, setWear } from './worn.ts';

const { PI, round, max } = Math, C = LOOK.model, A = LOOK.accent, BAY = 3, FOOT = 0.7; // FOOT: how far everything reaches into the ground
const ROCK = ['#8f9296', '#7d8087', '#9b9c9d', '#74777e'], STONE: Finish = [0, 0.9, 0, 0]; // rough and bare, without the panelling of hulls
/** A block without bevels. There are hundreds of these, so they stay plain. */
const slab = (w: number, h: number, d: number, colour: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): Part => ({ shape: new T.BoxGeometry(w, h, d), colour, at: [x, y, z], turn: [rx, ry, rz] });

/** Shapes one bay long, x from -1.5 to 1.5, and posts that stand between bays. Sizes in metres. */
const SHAPES: Record<string, () => Part[]> = {
  bay1: () => [slab(3, 0.34 + FOOT, 0.1, C.dark, 0, (0.34 - FOOT) / 2), ...[0.62, 2.18].map(y => slab(3, 0.09, 0.07, C.band, 0, y)), ...Array.from({ length: 8 }, (_, i) => slab(0.1, 2.05, 0.045, C.hull, -1.31 + i * 0.374, 1.37, 0.03, 0, 0.5))],
  post1: () => [slab(0.2, 2.6 + FOOT, 0.22, C.frame, 0, (2.6 - FOOT) / 2), slab(0.26, 0.07, 0.28, C.dark, 0, 2.62), slab(0.21, 0.1, 0.23, A, 0, 2.36), slab(0.5, 0.14, 0.5, C.dark, 0, 0.02)],
  // Four courses of cut stone under a flat cap.
  bay2: () => [0, 1, 2, 3].flatMap(r => { const h = 0.72, y = r * 0.74 + h / 2 + 0.04 - (r ? 0 : FOOT / 2), cuts = r % 2 ? [-1.5, -0.95, 0.1, 1.5] : [-1.5, -0.35, 0.7, 1.5]; return cuts.slice(1).map((to, i) => as(STONE, slab(to - cuts[i] - 0.035, h + (r ? 0 : FOOT), 0.5 + ((r * 3 + i * 2) % 4) * 0.025, ROCK[(r * 2 + i * 3) % 4], (to + cuts[i]) / 2, y))); }).concat(slab(3, 2.94 + FOOT, 0.42, C.dark, 0, (2.94 - FOOT) / 2), as(STONE, slab(3, 0.18, 0.66, C.dark, 0, 3.1))),
  post2: () => [prism([[-0.5, -FOOT], [-0.42, 0.9], [-0.36, 3.3], [0.36, 3.3], [0.42, 0.9], [0.5, -FOOT]], 0.42, 0.03, C.frame, 0, 0, 0, 0, PI / 2), slab(0.5, 0.1, 0.82, C.dark, 0, 3.34), slab(0.44, 0.12, 0.76, A, 0, 2.9)],
  // White plates on a graphite core, leaning outwards at the foot, with a line of light.
  bay3: () => [slab(3, 3.9 + FOOT, 0.4, C.dark, 0, (3.9 - FOOT) / 2), ...[-1, 1].flatMap(s => [slab(2.9, 1.5 + FOOT, 0.12, C.hull, 0, 0.6 - FOOT / 2 + 0.02, s * 0.34, s * -0.09), slab(1.42, 1.75, 0.1, C.hull, -0.74, 2.62, s * 0.26), slab(1.42, 1.75, 0.1, C.hull, 0.74, 2.62, s * 0.26), lit(slab(2.7, 0.055, 0.03, C.airGlow, 0, 1.56, s * 0.235), 1.7), slab(2.9, 0.09, 0.03, A, 0, 3.36, s * 0.32)]), as(STONE, slab(3, 0.22, 0.74, C.dark, 0, 3.9))],
  post3: () => [prism([[-0.58, -FOOT], [-0.5, 1.2], [-0.42, 4], [-0.3, 4.2], [0.3, 4.2], [0.42, 4], [0.5, 1.2], [0.58, -FOOT]], 0.5, 0.04, C.band, 0, 0, 0, 0, PI / 2), slab(0.3, 0.5, 1.04, C.dark, 0, 2.5), ...[-1, 1].map(s => lit(slab(0.1, 0.36, 0.03, C.lamp, 0, 2.5, s * 0.53), 3))],
  // Gates: a leaf that sinks into a slot, between two pillars.
  leaf: () => [slab(2.98, 3, 0.14, C.band, 0, 1.5), ...[0.42, 1.5, 2.6].map(y => slab(2.98, 0.16, 0.24, C.frame, 0, y)), ...[-1, 1].flatMap(s => [slab(1.36, 0.86, 0.05, C.hull, -0.72, 0.96, s * 0.09), slab(1.36, 0.86, 0.05, C.hull, 0.72, 0.96, s * 0.09), slab(1.36, 0.86, 0.05, C.hull, -0.72, 2.05, s * 0.09), slab(1.36, 0.86, 0.05, C.hull, 0.72, 2.05, s * 0.09), ...[-0.45, 0.45].map(x => slab(0.12, 0.8, 0.03, A, x, 2.05, s * 0.12, 0, 0, 0.6))]), slab(2.98, 0.1, 0.3, C.dark, 0, 3)],
  pillar: () => [prism([[-0.5, -FOOT], [-0.46, 2.7], [-0.3, 3.2], [0.3, 3.2], [0.46, 2.7], [0.5, -FOOT]], 0.62, 0.05, C.hull, 0, 0, 0, 0, PI / 2), slab(0.66, 0.34, 1.12, C.dark, 0, 0.12), slab(0.3, 2.2, 0.96, C.band, 0, 1.45), ...[-1, 1].map(s => slab(0.64, 0.1, 0.04, A, 0, 2.45, s * 0.45))],
  shut: () => [-1, 1].map(s => lit(slab(0.16, 0.5, 0.04, C.signal, 0, 1.9, s * 0.49), 4)), open: () => [-1, 1].map(s => lit(slab(0.16, 0.5, 0.04, C.statusOk, 0, 1.9, s * 0.49), 3)),
  // What lies about where a stone wall came down.
  rubble: () => [[-1.2, 0.5, 0.6], [-0.5, -0.8, 0.8], [0.1, 0.9, 0.5], [0.7, -0.5, 0.7], [1.25, 0.6, 0.45], [-0.9, -1.4, 0.4], [0.9, 1.5, 0.35], [-0.2, 0.2, 0.9]].map(([x, z, s], i) => as(STONE, slab(s * 1.3, s * 0.8, s, ROCK[i % 4], x, s * 0.3, z, i * 0.7, i * 1.9, i * 0.4))),
  slot: () => [slab(3, 0.5, 0.62, C.dark, 0, -0.2), ...[-1, 1].map(s => slab(3, 0.03, 0.06, C.metal, 0, 0.06, s * 0.24))],
  peg: () => [tube(0.03, 0.035, 1.15, 6, C.metal, 0, 0.42), slab(0.09, 0.16, 0.09, A, 0, 0.94)], cord: () => [slab(3, 0.025, 0.025, A, 0, 0.88), slab(3, 0.03, 0.1, A, 0, 0.05)],
};
const lists = new Map<string, { mesh: T.InstancedMesh; n: number }>(), GATES = new Set(['leaf', 'shut', 'open']);
let whose: Wall | null = null; // the piece being placed, for its damage and dust
function put(name: string, m: T.Matrix4): void {
  let l = lists.get(name);
  if (!l || l.n >= l.mesh.instanceMatrix.count) {
    const old = l?.mesh, mesh = new T.InstancedMesh((old?.userData.fine as T.BufferGeometry | undefined) ?? old?.geometry ?? model(SHAPES[name](), [], name === 'peg' || name === 'cord' ? 0 : 0.5).solid, kitMaterial, (l?.n ?? 8) * 2);
    roomForWear(mesh, old);
    if (old) { mesh.instanceMatrix.array.set(old.instanceMatrix.array); scene.remove(old); old.dispose(); }
    mesh.castShadow = name !== 'cord' && name !== 'peg' && name !== 'slot';
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    lists.set(name, l = { mesh, n: l?.n ?? 0 });
  }
  if (whose) setWear(l.mesh, l.n, whose, whose.id + l.n * 0.37);
  l.mesh.setMatrixAt(l.n++, m);
}
const m = new T.Matrix4(), ax = new T.Vector3(), ay = new T.Vector3(), az = new T.Vector3(), lie = new T.Vector3();
/** One bay from a to b. Its foot follows the ground, everything upright stays upright. tall: how much of its height. thick: how much of its depth. */
function bay(name: string, a: Point, b: Point, tall = 1, thick = 1, down = 0, lean = 0): void {
  const ya = groundAt(a.x, a.z), yb = groundAt(b.x, b.z), dx = b.x - a.x, dz = b.z - a.z, long = Math.hypot(dx, dz) || 1;
  ax.set(dx / BAY, (yb - ya) / BAY, dz / BAY); ay.set(0, tall, 0); az.set(-dz / long * thick, 0, dx / long * thick);
  if (lean) { const s = Math.sin(lean), c = Math.cos(lean); lie.copy(ay); ay.multiplyScalar(c).addScaledVector(az, s); az.multiplyScalar(c).addScaledVector(lie, -s); }
  put(name, m.makeBasis(ax, ay, az).setPosition((a.x + b.x) / 2, (ya + yb) / 2 - down, (a.z + b.z) / 2));
}
function post(name: string, p: Point, way: Point, tall = 1, wide = 1): void {
  ax.set(way.x * wide, 0, way.z * wide); ay.set(0, tall, 0); az.set(-way.z * wide, 0, way.x * wide);
  put(name, m.makeBasis(ax, ay, az).setPosition(p.x, groundAt(p.x, p.z), p.z));
}

/** Posts that stand already, so two pieces that meet share one. */
let stood = new Set<string>();
function posts(name: string, spots: Point[], way: Point, tall: number, wide = 1): void {
  for (const p of spots) { const key = `${name[0] === 'p' && name !== 'peg' ? 'post' : name} ${p.x.toFixed(1)} ${p.z.toFixed(1)}`; if (stood.has(key)) continue; stood.add(key); post(name, p, way, tall, wide); }
}
function draw(w: Wall): void {
  whose = w;
  const long = wallLength(w), n = max(1, round(long / BAY)), at = (i: number): Point => ({ x: w.a.x + (w.b.x - w.a.x) * i / n, z: w.a.z + (w.b.z - w.a.z) * i / n }), spots = Array.from({ length: n + 1 }, (_, i) => at(i)), way = { x: (w.b.x - w.a.x) / long, z: (w.b.z - w.a.z) / long };
  if (isMarked(w)) { posts('peg', spots, way, w.gate ? 1.5 : 1); for (let i = 0; i < n; i++) bay('cord', at(i), at(i + 1)); return; }
  const level = levelOf(w), grown = w.built < 1 ? max(0.04, smooth(0, 1, w.built)) : 1, high = WALLS.high[level - 1] / 3;
  if (w.gate) {
    posts('pillar', [w.a, w.b], way, (high * 1.12) * grown, 0.8 + level * 0.1);
    for (let i = 0; i < n; i++) bay('slot', at(i), at(i + 1), 1, 0.7 + level * 0.1);
    return;
  }
  if (broken(w)) {
    // The posts at its ends belong to the next pieces too, so they stay. In between it lies on the ground.
    posts('post' + level, [w.a, w.b], way, 1);
    for (let i = 0; i < n; i++) {
      if (level === 1) bay('bay1', at(i), at(i + 1), 1, 1, 0, (i % 2 ? -1 : 1) * (1.36 - (i % 3) * 0.12));
      else { bay('bay' + level, at(i), at(i + 1), [0.24, 0.42, 0.16, 0.34][(i + w.id) % 4]); bay('rubble', at(i), at(i + 1), 1, i % 2 ? 1 : -1); }
    }
    return;
  }
  for (let i = 0; i < n; i++) bay('bay' + level, at(i), at(i + 1), grown);
  posts('post' + level, spots, way, grown);
  if (w.improving === undefined) return;
  // The next level goes up around the old one.
  const up = max(0.05, wallShare(w));
  for (let i = 0; i < n; i++) bay(`bay${level + 1}`, at(i), at(i + 1), up, 1.04);
  posts(`post${level + 1}`, spots, way, up, 1.03);
}
function leaves(g: Game, w: Wall): void {
  if (isMarked(w)) return;
  whose = w;
  const long = wallLength(w), n = max(1, round(long / BAY)), at = (i: number): Point => ({ x: w.a.x + (w.b.x - w.a.x) * i / n, z: w.a.z + (w.b.z - w.a.z) * i / n }), way = { x: (w.b.x - w.a.x) / long, z: (w.b.z - w.a.z) / long };
  const level = levelOf(w), high = WALLS.high[level - 1] / 3, open = openness(g, w), k = smooth(0, 1, open), wide = 0.8 + level * 0.1;
  if (broken(w)) { for (let i = 0; i < n; i++) bay('leaf', at(i), at(i + 1), high, 1, 0, (i % 2 ? -1 : 1) * 1.38); return; }
  if (w.built >= 1) for (const p of [w.a, w.b]) post(open > 0.5 ? 'open' : 'shut', p, way, high * 1.12, wide);
  if (k < 0.99) for (let i = 0; i < n; i++) bay('leaf', at(i), at(i + 1), high * (w.built < 1 ? max(0.04, smooth(0.3, 1, w.built)) : 1), 0.8 + level * 0.25, k * (WALLS.high[level - 1] + 0.12));
}

let shown = '', wait = 0, moved = '';
/** Call every frame. Without a game everything is put away. */
export function showWalls(g: Game | null, d: number): void {
  const all = g ? wallsOf(g.s) : [];
  wait -= d;
  if (!all.length && !shown) return;
  // Work grows them slowly, so a few looks a second are enough. Something new shows at once.
  const list = all.length + ':' + (all.at(-1)?.id ?? 0), fresh = !shown.startsWith(list + ' ');
  if (fresh || wait <= 0) {
    wait = 0.25;
    const key = all.length ? list + ' ' + all.reduce((n, w) => n + w.id * (levelOf(w) + round(w.built * 300) + (w.fed ? 0.5 : 0) + round(harmOf(w) * 60) * 0.013 + round(dustOf(w) * 40) * 0.0171 + (w.improving === undefined ? 0 : wallShare(w) + 0.25)), 0).toFixed(3) : '';
    if (key !== shown) {
      shown = key; moved = '';
      for (const [name, l] of lists) if (!GATES.has(name)) l.n = 0;
      stood = new Set();
      for (const w of [...all].sort((a, b) => +!!b.gate - +!!a.gate || levelOf(b) - levelOf(a))) draw(w); // gates and strong walls set the posts they share
      finish(name => !GATES.has(name));
    }
  }
  const gates = g ? all.filter(w => w.gate) : [], now = gates.map(w => openness(g!, w).toFixed(3) + round(harmOf(w) * 40) + round(dustOf(w) * 30)).join() + gates.length;
  if (now === moved) return;
  moved = now;
  for (const name of GATES) { const l = lists.get(name); if (l) l.n = 0; }
  for (const w of gates) leaves(g!, w);
  finish(name => GATES.has(name));
}
function finish(which: (name: string) => boolean): void { for (const [name, l] of lists) if (which(name)) { l.mesh.count = l.n; l.mesh.visible = l.n > 0; l.mesh.instanceMatrix.needsUpdate = true; } }
