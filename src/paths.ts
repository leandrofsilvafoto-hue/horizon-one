// Draws the roads: dark plates with white edges and orange marks, the way in to every building, and lamps along the verge.
import * as T from 'three';
import type { Paving } from './game.ts';
import { LOOK } from './look.ts';
import { distance, type Point } from './maths.ts';
import { housing, lit, model, box, turned } from './models.ts';
import { groundAt } from './planet.ts';
import { FOOT, planOf } from './plans.ts';
import { ROAD, nearestRoad, roadBefore, roadLength, roadPoint, roadSpots, toFoot, type Road } from './roads.ts';
import type { Building } from './state.ts';
import { kitMaterial } from './surfaces.ts';
import { scene } from './world.ts';

const { sin, cos, max, min, round, abs, random } = Math;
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
const flat = (o: T.MeshStandardMaterialParameters, lift: number) => new T.MeshStandardMaterial({ depthWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: -lift, polygonOffsetUnits: -lift, ...o });
const bed = new T.Mesh(new T.BufferGeometry(), flat({ map: plates(), roughness: 0.62, metalness: 0.25 }, 2)), marks = new T.Mesh(new T.BufferGeometry(), flat({ vertexColors: true, roughness: 0.7 }, 4)), aim = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthTest: false }));
bed.renderOrder = -2; marks.renderOrder = -1; aim.renderOrder = 3;
for (const m of [bed, marks]) { m.receiveShadow = true; m.frustumCulled = false; }
aim.frustumCulled = false; aim.visible = false;
const start = new T.Mesh(new T.RingGeometry(1.9, 2.5, 40).rotateX(-Math.PI / 2), aim.material);
start.renderOrder = 3; start.visible = false;
scene.add(bed, marks, aim, start);
const post = model([turned([[0, 0], [0.2, 0], [0.17, 0.1], [0, 0.1]], 8, LOOK.model.dark), housing(0.14, 0.95, 0.14, 0.02, LOOK.model.dark, 0, 0.5, 0), lit(box(0.16, 0.09, 0.16, C.lamp, 0, 0.95, 0), 4)]).solid;
let lamps: T.InstancedMesh | null = null, shown: Road[] | null = null, drawn = '';

/** A ribbon on the ground, drawn through places with a direction. */
type Line = { x: number; z: number; dir: number }[];
class Ribbon {
  at: number[] = []; uv: number[] = []; paint: number[] = []; index: number[] = [];
  /** across: where the ribbon's columns lie, in metres to the side. keep: leave out what is not wanted. */
  add(line: Line, across: number[], high: number, colour?: T.Color, keep: (x: number, z: number) => boolean = () => true): this {
    let long = 0;
    line.forEach((p, i) => {
      if (i) long += distance(p, line[i - 1]);
      const first = this.at.length / 3, nx = cos(p.dir), nz = -sin(p.dir), n = across.length;
      for (const w of across) {
        const x = p.x + nx * w, z = p.z + nz * w;
        this.at.push(x, groundAt(x, z) + high, z);
        this.uv.push(w / (ROAD.half * 2) + 0.5, long / PLATE);
        if (colour) this.paint.push(colour.r, colour.g, colour.b);
      }
      const next = line[i + 1];
      if (!next) return;
      const mx = (p.x + next.x) / 2 + nx * (across[0] + across[n - 1]) / 2, mz = (p.z + next.z) / 2 + nz * (across[0] + across[n - 1]) / 2;
      if (keep(mx, mz)) for (let k = 0; k < n - 1; k++) this.index.push(first + k, first + n + k, first + k + 1, first + k + 1, first + n + k, first + n + k + 1);
    });
    return this;
  }
  shape(): T.BufferGeometry {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.at, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    if (this.paint.length) g.setAttribute('color', new T.Float32BufferAttribute(this.paint, 3));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}
const H = ROAD.half, WIDE = [-H, -H / 2, 0, H / 2, H];
const line = (r: Road, step: number): Line => { const n = max(2, round(roadLength(r) / step)); return Array.from({ length: n + 1 }, (_, i) => roadPoint(r, i / n)); };

/** The way from a building's door to the road. */
function wayIn(roads: Road[], b: Building): { line: Line; half: number } | null {
  const way = roadBefore(roads, b), door = planOf(b)?.door;
  if (!way) return null;
  // It starts at the building itself, which may be smaller than the ground it takes up, and ends well inside the edge line.
  const s = sin(b.angle), c = cos(b.angle), back = FOOT[b.kind].front - (door ? door.z + 0.9 : FOOT[b.kind].front - 0.3), from = { x: way.from.x - s * back, z: way.from.z - c * back }, to = { x: way.to.x, z: way.to.z }, n = max(2, round(distance(from, to) / 1.2));
  return { half: planOf(b)?.bays ? planOf(b)!.door!.wide / 2 - 0.3 : 1.1, line: Array.from({ length: n + 1 }, (_, i) => ({ x: from.x + (to.x - from.x) * i / n, z: from.z + (to.z - from.z) * i / n, dir: b.angle })) };
}

export function showRoads(roads: Road[], buildings: Building[]): void {
  const key = roads.length + ':' + buildings.map(b => b.built >= 1 ? b.level ?? 1 : 0).join('') + (roads.at(-1)?.id ?? '');
  if (shown === roads && drawn === key) return;
  shown = roads; drawn = key;
  const floor = new Ribbon(), paint = new Ribbon(), white = new T.Color(C.line), orange = new T.Color(C.dash), posts: Point[] = [], ways = buildings.map(b => wayIn(roads, b)).filter(w => !!w);
  for (const w of ways) floor.add(w.line, [-w.half, 0, w.half], 0.05);
  for (const r of roads) floor.add(line(r, 1.5), WIDE, 0.05);
  const others = (r: Road) => roads.filter(o => o !== r && min(distance(o.a, r.c), distance(o.b, r.c), distance(o.c, r.c)) < 90);
  for (const r of roads) {
    const near = others(r), fine = line(r, 0.75), open = (x: number, z: number) => !nearestRoad(near, { x, z }, H - 0.25) && !ways.some(w => w.line.some(p => distance(p, { x, z }) < w.half));
    for (const k of [-1, 1]) paint.add(fine, [k * (H - 0.3) - 0.07, k * (H - 0.3) + 0.07], 0.07, white, open);
    // Orange dashes down the middle, two metres on, three off.
    const long = roadLength(r), dashes = max(1, round(long / 5));
    for (let i = 0; i < dashes; i++) {
      const mid = (i + 0.5) / dashes, half = min(1, long / 4) / long, part = [-1, 0, 1].map(k => roadPoint(r, mid + k * half));
      if (part.every(p => !nearestRoad(near, p, H))) paint.add(part, [-0.08, 0.08], 0.07, orange);
    }
    // A lamp every nine metres, on alternate sides.
    const spots = roadSpots(r), every = max(2, round(9 / (long / (spots.length - 1))));
    for (let i = round(every / 2), side = r.id % 2 ? 1 : -1; i < spots.length; i += every, side = -side) {
      const s = spots[i], p = { x: s.x + cos(s.dir) * side * (H + 0.45), z: s.z - sin(s.dir) * side * (H + 0.45) };
      if (!nearestRoad(near, p, H + 0.3) && buildings.every(b => abs(b.x - p.x) > 20 || toFoot(b, p) > 0.2) && !ways.some(w => w.line.some(q => distance(q, p) < w.half + 0.4))) posts.push(p);
    }
  }
  for (const [m, r] of [[bed, floor], [marks, paint]] as const) { m.geometry.dispose(); m.geometry = r.shape(); m.visible = r.index.length > 0; }
  if (lamps) { scene.remove(lamps); lamps.dispose(); lamps = null; }
  if (!posts.length) return;
  lamps = new T.InstancedMesh(post, kitMaterial, posts.length);
  lamps.frustumCulled = false;
  const m = new T.Matrix4();
  posts.forEach((p, i) => lamps!.setMatrixAt(i, m.makeTranslation(p.x, groundAt(p.x, p.z), p.z)));
  scene.add(lamps);
}
export function resetRoads(): void { shown = null; showRoads([], []); showRoadAim(null); }

/** The piece being laid, and the place it starts from. */
export function showRoadAim(v: Paving | null): void {
  const from = v && (v.from ?? v.near);
  aim.visible = !!v?.piece; start.visible = !!from;
  if (from) start.position.set(from.at.x, groundAt(from.at.x, from.at.z) + 0.3, from.at.z);
  if (!v) return;
  aim.material.color.set(v.problem && v.piece ? LOOK.placing.bad : LOOK.placing.ok);
  if (!v.piece || aim.userData.of === v.piece) return;
  aim.userData.of = v.piece;
  aim.geometry.dispose();
  aim.geometry = new Ribbon().add(line(v.piece, 1), WIDE, 0.2).shape();
}
