// Draws the roads: dark plates with white edges and orange marks, the way in to every building, and lamps along the verge.
import * as T from 'three';
import { LOOK } from './look.ts';
import { distance, type Point } from './maths.ts';
import { housing, lit, model, box, turned } from './models.ts';
import { groundAt } from './planet.ts';
import { FOOT, planOf } from './plans.ts';
import { ROAD, nearestRoad, roadBefore, roadLength, roadPoint, roadSpots, toFoot, type Road } from './roads.ts';
import type { Building } from './state.ts';
import { kitMaterial, rock } from './surfaces.ts';
import { scene, showLamplight } from './world.ts';

const { sin, cos, max, min, round, floor, hypot, abs, random } = Math;
const C = LOOK.road, PLATE = 4; // metres of road one picture covers

/** Two plates side by side, with seams, bolts and wheel marks. */
function plates(): T.CanvasTexture {
  const c = document.createElement('canvas'), x = c.getContext('2d')!, S = c.width = c.height = 512;
  x.fillStyle = C.slab; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${random() < 0.5 ? '0,0,0' : '190,200,210'},${random() * 0.05})`; x.fillRect(random() * S, random() * S, 1 + random() * 14, 1 + random() * 3); }
  for (const u of [0.27, 0.73]) { const g = x.createLinearGradient((u - 0.1) * S, 0, (u + 0.1) * S, 0); g.addColorStop(0, C.worn + '00'); g.addColorStop(0.5, C.worn + 'cc'); g.addColorStop(1, C.worn + '00'); x.fillStyle = g; x.fillRect((u - 0.1) * S, 0, 0.2 * S, S); }
  x.fillStyle = C.seam;
  x.fillRect(0, 0, S, 7); x.fillRect(0, S / 2, S / 2, 5); x.fillRect(S / 2 - 3, 0, 6, S);
  for (const [u, v] of [[0.04, 0.05], [0.46, 0.05], [0.04, 0.45], [0.46, 0.45], [0.54, 0.05], [0.96, 0.05], [0.54, 0.95], [0.96, 0.95], [0.04, 0.55], [0.46, 0.55]]) { x.beginPath(); x.arc(u * S, v * S, 5, 0, 7); x.fill(); }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
  return t;
}
/** The fourth number of a corner's colour is how much of the road is left there. Where it runs low, dust lies over the plates in patches. */
function flat(o: T.MeshStandardMaterialParameters, lift: number): T.MeshStandardMaterial {
  const m = new T.MeshStandardMaterial({ depthWrite: false, transparent: true, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -lift, polygonOffsetUnits: -lift, ...o });
  m.onBeforeCompile = s => {
    s.uniforms.rockMap = rock;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOn = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D rockMap; varying vec2 vOn;').replace('#include <color_fragment>', `#include <color_fragment>
      if (vColor.a < .999) { float dust = texture2D(rockMap, vOn * .035, 1.).b * .6 + texture2D(rockMap, vOn.yx * .16).b * .4; diffuseColor.a = smoothstep(0., 1., vColor.a * 2.1 - 1.1 * smoothstep(.3, .75, dust)); }`);
  };
  return m;
}
const bed = new T.Mesh(new T.BufferGeometry(), flat({ map: plates(), roughness: 0.62, metalness: 0.25 }, 2)), marks = new T.Mesh(new T.BufferGeometry(), flat({ roughness: 0.7, side: T.DoubleSide }, 4));
bed.renderOrder = -2; marks.renderOrder = -1;
for (const m of [bed, marks]) { m.receiveShadow = true; m.frustumCulled = false; }
scene.add(bed, marks);
const post = model([turned([[0, 0], [0.2, 0], [0.17, 0.1], [0, 0.1]], 8, LOOK.model.dark), housing(0.14, 0.95, 0.14, 0.02, LOOK.model.dark, 0, 0.5, 0), lit(box(0.16, 0.09, 0.16, C.lamp, 0, 0.95, 0), 4)]).solid;
let lamps: T.InstancedMesh | null = null, shown: Road[] | null = null, drawn = '';

/* ---------- The shape of the whole network ---------- */

const H = ROAD.half, MARGIN = 5;
/** A road, or the way in to a building: a line of places with the metres gone by, and how far it reaches to each side. flat: it stops square instead of round. */
type Lane = { spots: { x: number; z: number; dir: number; gone: number }[]; half: number; flat: boolean; road: Road | null };
/** What a lane is like at a place: metres to its edge, the way there, and where that is along and across it. */
type Hit = { lane: Lane; off: number; end: boolean; nx: number; nz: number; along: number; across: number };

function lane(spots: { x: number; z: number; dir: number }[], half: number, flat: boolean, road: Road | null): Lane {
  let gone = 0;
  return { half, flat, road, spots: spots.map((p, i) => ({ x: p.x, z: p.z, dir: p.dir, gone: i ? gone += distance(p, spots[i - 1]) : 0 })) };
}
function measure(l: Lane, x: number, z: number): Hit | null {
  const s = l.spots;
  let far = l.half + MARGIN, best: Hit | null = null;
  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1], b = s[i], dx = b.x - a.x, dz = b.z - a.z, long = hypot(dx, dz) || 1, t = ((x - a.x) * dx + (z - a.z) * dz) / long, k = max(0, min(long, t)), nx = x - a.x - dx / long * k, nz = z - a.z - dz / long * k, m = hypot(nx, nz);
    if (m >= far) continue;
    far = m;
    const first = i === 1 && t < 0, last = i === s.length - 1 && t > long, across = ((x - a.x) * dz - (z - a.z) * dx) / long;
    // A square end: the further of how far past the end, and how far to the side.
    const off = l.flat && (first || last) ? max(first ? -t : t - long, abs(across) - l.half) : m - l.half;
    best = { lane: l, off, end: first || last, nx: nx / (m || 1), nz: nz / (m || 1), along: a.gone + (first || last ? t : k), across: abs(across) > m || first || last ? across : Math.sign(across) * m };
  }
  return best;
}
/** Lanes sorted into squares, so only those close by are measured. */
class Field {
  near = new Map<number, Lane[]>();
  constructor(lanes: Lane[]) {
    for (const l of lanes) {
      const seen = new Set<number>(), r = l.half + MARGIN;
      for (const p of l.spots) for (const u of [-r, 0, r]) for (const v of [-r, 0, r]) seen.add(this.key(p.x + u, p.z + v));
      for (const k of seen) this.near.set(k, [...this.near.get(k) ?? [], l]);
    }
  }
  key(x: number, z: number): number { return floor(x / 8 + 512) * 1024 + floor(z / 8 + 512); }
  /** Metres to the edge of the network, less than 0 on it. Corners where lanes meet at an angle are rounded off. */
  at(x: number, z: number): number {
    const hits: Hit[] = [];
    for (const l of this.near.get(this.key(x, z)) ?? []) { const h = measure(l, x, z); if (h) hits.push(h); }
    if (!hits.length) return MARGIN;
    const a = hits.reduce((m, h) => h.off < m.off ? h : m);
    let off = a.off;
    for (const b of hits) if (b !== a && !a.end && !b.end) {
      const round = (a.lane.road && b.lane.road ? CORNER : CORNER / 2) * abs(a.nx * b.nz - a.nz * b.nx), k = max(0, round - (b.off - a.off));
      if (round > 0.01) off = min(off, a.off - k * k / round / 4);
    }
    return off;
  }
  /** The lane on top at a place. Roads lie over the ways in. */
  top(x: number, z: number): Lane | null {
    let best: Lane | null = null, least = Infinity;
    for (const l of this.near.get(this.key(x, z)) ?? []) { const h = measure(l, x, z), off = h ? h.off + (l.road ? 0 : 0.4) : Infinity; if (off < least) { least = off; best = l; } }
    return best;
  }
}
const CORNER = 3.4; // how wide junctions are rounded; half of it at a way in

/** Triangles on the ground. */
class Sheet {
  at: number[] = []; uv: number[] = []; paint: number[] = []; index: number[] = [];
  left: (x: number, z: number) => number;
  /** left: how much of the road is there at a place, 0 to 1. */
  constructor(left: (x: number, z: number) => number) { this.left = left; }
  spot(x: number, z: number, high: number, u = 0, v = 0, colour?: T.Color): number {
    this.at.push(x, groundAt(x, z) + high, z); this.uv.push(u, v);
    this.paint.push(colour?.r ?? 1, colour?.g ?? 1, colour?.b ?? 1, this.left(x, z));
    return this.at.length / 3 - 1;
  }
  /** A thin line between two places. */
  stroke(a: Point, b: Point, half: number, colour: T.Color): void {
    const dx = b.x - a.x, dz = b.z - a.z, long = hypot(dx, dz);
    if (long < 0.001) return;
    const nx = dz / long * half, nz = -dx / long * half, ex = dx / long * 0.02, ez = dz / long * 0.02;
    const q = [this.spot(a.x + nx - ex, a.z + nz - ez, 0.07, 0, 0, colour), this.spot(a.x - nx - ex, a.z - nz - ez, 0.07, 0, 0, colour), this.spot(b.x + nx + ex, b.z + nz + ez, 0.07, 0, 0, colour), this.spot(b.x - nx + ex, b.z - nz + ez, 0.07, 0, 0, colour)];
    this.index.push(q[0], q[1], q[2], q[2], q[1], q[3]);
  }
  shape(): T.BufferGeometry {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.at, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(this.paint, 4));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}

/** Walk over a fine grid along the lanes. Each square gets its corners, and the outline that crosses it. */
function cells(lanes: Lane[], field: Field, S: number, edge: number, square: (corners: { x: number; z: number; off: number }[]) => void): void {
  const seen = new Set<number>(), known = new Map<number, number>(), key = (i: number, j: number) => (i + 8192) * 16384 + j + 8192;
  const off = (i: number, j: number) => { const k = key(i, j); let v = known.get(k); if (v === undefined) known.set(k, v = field.at(i * S, j * S) - edge); return v; };
  for (const l of lanes) for (const p of l.spots) {
    const r = l.half + 1.8;
    for (let i = floor((p.x - r) / S); i <= (p.x + r) / S; i++) for (let j = floor((p.z - r) / S); j <= (p.z + r) / S; j++) {
      const k = key(i, j);
      if (seen.has(k)) continue;
      seen.add(k);
      square([[0, 0], [0, 1], [1, 1], [1, 0]].map(([u, v]) => ({ x: (i + u) * S, z: (j + v) * S, off: off(i + u, j + v) })));
    }
  }
}
/** The part of a square that lies on the network, and the ends of the outline through it. */
function clip(c: { x: number; z: number; off: number }[]): { inside: Point[]; cut: Point[] } {
  const inside: Point[] = [], cut: Point[] = [];
  c.forEach((a, i) => {
    const b = c[(i + 1) % 4];
    if (a.off <= 0) inside.push(a);
    if (a.off <= 0 !== b.off <= 0) { const t = a.off / (a.off - b.off), p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }; inside.push(p); cut.push(p); }
  });
  return { inside, cut };
}

/** The way from a building's door to the road. */
function wayIn(roads: Road[], b: Building): Lane | null {
  const way = roadBefore(roads, b), door = planOf(b)?.door;
  if (!way) return null;
  // It starts under the edge of the building itself, which may be smaller than the ground it takes up.
  const s = sin(b.angle), c = cos(b.angle), back = FOOT[b.kind].front - (door ? door.z - 0.1 : FOOT[b.kind].front - 1), from = { x: way.from.x - s * back, z: way.from.z - c * back }, n = max(2, round(distance(from, way.to) / 1.2));
  return lane(Array.from({ length: n + 1 }, (_, i) => ({ x: from.x + (way.to.x - from.x) * i / n, z: from.z + (way.to.z - from.z) * i / n, dir: b.angle })), planOf(b)?.bays ? planOf(b)!.door!.wide / 2 - 0.3 : 1.2, true, null);
}
/** The ends where no other road goes on. dir points out of the road; long is how many metres it takes to run out into the dirt. */
type End = { road: Road; x: number; z: number; dir: number; long: number };
const openEnds = (roads: Road[]): End[] => roads.flatMap(r => [r.a, r.b].flatMap((p, last) => {
  if (nearestRoad(roads.filter(o => o !== r), p, 0.6)) return [];
  const s = roadSpots(r), [from, to] = last ? s.slice(-2) : [s[1], s[0]];
  return [{ road: r, x: p.x, z: p.z, dir: Math.atan2(to.x - from.x, to.z - from.z), long: min(abs(hypot(p.x, p.z) - ROAD.ship) < 0.6 ? 5 : 13, roadLength(r) * 0.6) }]; // shorter at the ship
}));
/** How much of the road is left at a place, 0 to 1. Another road that passes there stays whole. */
const fading = (roads: Road[]) => {
  const ends = openEnds(roads);
  return (x: number, z: number): number => {
    let left = 1;
    for (const e of ends) {
      const dx = x - e.x, dz = z - e.z, out = dx * sin(e.dir) + dz * cos(e.dir), across = abs(dx * cos(e.dir) - dz * sin(e.dir));
      if (out < -e.long || out > H + 1 || across > H + 1.5 || nearestRoad(roads.filter(o => o !== e.road), { x, z }, H)) continue;
      left = min(left, max(0, min(1, (H * 0.8 - out) / (e.long + H * 0.8))));
    }
    return left;
  };
};

export function showRoads(roads: Road[], buildings: Building[]): void {
  const key = roads.length + ':' + buildings.map(b => b.built >= 1 ? b.level ?? 1 : 0).join('') + (roads.at(-1)?.id ?? '');
  if (shown === roads && drawn === key) return;
  shown = roads; drawn = key;
  const left = fading(roads), slabs = new Sheet(left), paint = new Sheet(left), white = new T.Color(C.line), orange = new T.Color(C.dash), posts: Point[] = [];
  const own = roads.map(r => lane(roadSpots(r), H, false, r)), lanes = [...own, ...buildings.map(b => wayIn(roads, b)).filter(w => !!w)], field = new Field(lanes);
  cells(lanes, field, 1, 0, c => {
    const { inside } = clip(c);
    if (inside.length < 3) return;
    const l = field.top((c[0].x + c[2].x) / 2, (c[0].z + c[2].z) / 2) ?? own[0], q = inside.map(p => { const h = measure(l, p.x, p.z); return slabs.spot(p.x, p.z, 0.05, (h?.across ?? H) / (H * 2) + 0.5, (h?.along ?? 0) / PLATE); });
    for (let i = 2; i < q.length; i++) slabs.index.push(q[0], q[i - 1], q[i]);
  });
  // One white line along the edge of it all, so it runs round every junction and every end.
  cells(lanes, field, 0.7, -0.3, c => { const { cut } = clip(c); for (let i = 1; i < cut.length; i += 2) paint.stroke(cut[i - 1], cut[i], 0.07, white); });
  for (const r of roads) {
    const near = roads.filter(o => o !== r && min(distance(o.a, r.c), distance(o.b, r.c), distance(o.c, r.c)) < 90);
    // Orange dashes down the middle, two metres on, three off.
    const long = roadLength(r), dashes = max(1, round(long / 5));
    for (let i = 0; i < dashes; i++) {
      const mid = (i + 0.5) / dashes, half = min(1, long / 4) / long, part = [-1, 0, 1].map(k => roadPoint(r, mid + k * half));
      // None on a junction. A road that goes on in the same line is no junction.
      if (part.every(p => near.every(o => { const n = nearestRoad([o], p, H); return !n || (n.end && abs(sin(n.dir - p.dir)) < 0.3); }))) for (const k of [1, 2]) paint.stroke(part[k - 1], part[k], 0.08, orange);
    }
    // A lamp every nine metres, on alternate sides.
    const spots = roadSpots(r), every = max(2, round(9 / (long / (spots.length - 1))));
    for (let i = round(every / 2), side = r.id % 2 ? 1 : -1; i < spots.length; i += every, side = -side) {
      const s = spots[i], p = { x: s.x + cos(s.dir) * side * (H + 0.45), z: s.z - sin(s.dir) * side * (H + 0.45) };
      if (field.at(p.x, p.z) > 0.3 && buildings.every(b => abs(b.x - p.x) > 20 || toFoot(b, p) > 0.2)) posts.push(p);
    }
  }
  for (const [m, r] of [[bed, slabs], [marks, paint]] as const) { m.geometry.dispose(); m.geometry = r.shape(); m.visible = r.index.length > 0; }
  if (lamps) { scene.remove(lamps); lamps.dispose(); lamps = null; }
  showLamplight('roads', posts.map(p => ({ ...p, radius: 5, colour: LOOK.light.verge })));
  if (!posts.length) return;
  lamps = new T.InstancedMesh(post, kitMaterial, posts.length);
  lamps.frustumCulled = false;
  const m = new T.Matrix4();
  posts.forEach((p, i) => lamps!.setMatrixAt(i, m.makeTranslation(p.x, groundAt(p.x, p.z), p.z)));
  scene.add(lamps);
}
export function resetRoads(): void { shown = null; showRoads([], []); }

