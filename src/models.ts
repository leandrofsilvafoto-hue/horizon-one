// Every model, built from simple shapes. Shapes here, colours in look.ts, surface detail in surfaces.ts.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DepositKind } from './data.ts';
import { drawEmblem } from './helix.ts';
import { LOOK } from './look.ts';
import scans from './scans/rocks.json';
import { kitMaterial } from './surfaces.ts';

const { sin, cos, min, hypot, PI } = Math;

export { buildingModel } from './structures.ts';

/* ---------- The kit ---------- */

export type Finish = [metal: number, rough: number, plating: number, shine: number];
export type Spot = [number, number, number];
export type Part = { shape: T.BufferGeometry; colour: string; at: Spot; turn: Spot; finish?: Finish; round?: number };
export type Rest = [colour: string, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number];
export const part = (shape: T.BufferGeometry, [colour, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0]: Rest): Part => ({ shape, colour, at: [x, y, z], turn: [rx, ry, rz] });

/** A block with bevelled edges, so every edge catches the light. */
export const box = (w: number, h: number, d: number, ...r: Rest) => {
  const thin = min(w, h, d);
  return part(thin < 0.14 ? new T.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, min(0.09, thin * 0.24)), r);
};
/** A shape turned on a lathe, from [radius, height] points listed bottom to top. */
export const turned = (points: [number, number][], sides: number, ...[colour, x, y, z, rx, ry, rz, sweep]: [...Rest, sweep?: number]) =>
  ({ ...part(toCreasedNormals(new T.LatheGeometry(points.map(([a, b]) => new T.Vector2(a, b)), sides, 0, sweep), 0.55), [colour, x, y, z, rx, ry, rz]), round: Math.max(...points.map(p => p[0])) });
export const tube = (top: number, bottom: number, h: number, sides: number, ...r: Rest) => {
  const e = min(0.08, h * 0.2, min(top, bottom) * 0.3);
  if (sides < 12 || e < 0.02) return { ...part(new T.CylinderGeometry(top, bottom, h, sides), r), round: Math.max(top, bottom) };
  return turned([[0, -h / 2], [bottom - e, -h / 2], [bottom, -h / 2 + e], [top, h / 2 - e], [top - e, h / 2], [0, h / 2]], sides, ...r);
};
export const ball = (radius: number, ...r: Rest) => part(new T.SphereGeometry(radius, 24, 16), r);
export const limbShape = (radius: number, length: number, ...r: Rest) => part(new T.CapsuleGeometry(radius, length, 4, 12), r);
export const hoop = (radius: number, thick: number, ...[colour, x, y, z, rx = PI / 2, ry, rz]: Rest) => part(new T.TorusGeometry(radius, thick, 8, 40), [colour, x, y, z, rx, ry, rz]);
/** A bent pipe or cable through some points. */
export const pipe = (thick: number, colour: string, ...points: Spot[]) =>
  part(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))), points.length * 5, thick, 7), [colour]);
/** Repeat something evenly around a circle. a is the angle, x and z its direction. */
export const around = (n: number, make: (a: number, x: number, z: number, i: number) => Part[], from = 0) =>
  Array.from({ length: n }, (_, i) => { const a = from + i / n * PI * 2; return make(a, sin(a), cos(a), i); }).flat();

/** A plate or housing with a crisp cut edge of width r. */
export const housing = (w: number, h: number, d: number, r: number, ...rest: Rest): Part => part(toCreasedNormals(new RoundedBoxGeometry(w, h, d, 1, r), 0.3), rest);
/** An arched shell lying along z: half as wide as a, b high, t thick, d long. from and to pick part of the arch, 0 and 1 being its feet. */
export function arch(a: number, b: number, t: number, d: number, [colour, x, y, z, rx, ry, rz]: Rest, from = 0, to = 1, soft = 0.07): Part {
  const edge = (inset: number, n = 28) => Array.from({ length: n + 1 }, (_, i) => {
    const k = (from + (to - from) * i / n) * PI, c = cos(k), w = Math.max(0, sin(k));
    return new T.Vector2(Math.sign(c) * Math.abs(c) ** 0.8 * (a - inset), w ** 0.8 * (b - inset));
  });
  const outline = t >= min(a, b) ? edge(0) : [...edge(0), ...edge(t).reverse()], thick = min(soft, d * 0.3, t * 0.3);
  const g = new T.ExtrudeGeometry(new T.Shape(outline), { depth: d - thick * 2, bevelSize: thick, bevelThickness: thick, bevelOffset: -thick, bevelSegments: 1 }).translate(0, 0, -d / 2 + thick);
  g.deleteAttribute('uv');
  return part(toCreasedNormals(g, 0.5), [colour, x, y, z, rx, ry, rz]);
}

/** A scanned moon rock. */
function scannedRock(r: { places: number[]; normals: number[]; uvs: number[]; index: number[] }): T.BufferGeometry {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(r.places, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(r.normals, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(r.uvs, 2));
  return g.setIndex(r.index);
}
/** The same rock evened out to a rounder lump, for crystals to grow from. */
function rock(radius: number, ...r: Rest): Part {
  const from = scans[radius > 1 ? 'big' : 'small'], g = scannedRock(from[Math.round(radius * 10) % from.length]);
  g.computeBoundingBox();
  const half = g.boundingBox!.getSize(new T.Vector3()).multiplyScalar(0.5 / (radius * 1.08));
  return part(g.scale(1 / half.x, 1 / half.y, 1 / half.z), r);
}
/** A crystal with flat faces and a point. */
const crystal = (radius: number, h: number, ...r: Rest) =>
  part(new T.LatheGeometry([[0, 0], [radius * 0.8, 0], [radius, h * 0.66], [0, h]].map(([a, b]) => new T.Vector2(a, b)), 6).toNonIndexed(), r);

export const as = (finish: Finish, p: Part): Part => ({ ...p, finish });
/** Mark a part as shining by itself: windows and lamps. */
export const lit = (p: Part, power = 2.6): Part => as([0, 0.5, 0, power], p);

/** Lettering on a hull. Start the text with @ for the HELIX emblem. A second line, after a line break, is smaller. */
export type Decal = { text: string; colour: string; wide: number; shape: T.BufferGeometry };
export const decal = (text: string, w: number, h: number, at: Spot, rx = 0, ry = 0, colour = LOOK.model.paint): Decal => ({
  text, colour, wide: w / h, shape: new T.PlaneGeometry(w, h).applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, 0, 'YXZ')).setPosition(...at)),
});

/** Lettering bent around a tank or dome of this radius, standing at `at` and facing `ry`. */
export const bent = (text: string, w: number, h: number, radius: number, at: Spot, ry: number, lean = 0, colour = LOOK.model.dark): Decal => {
  const d = decal(text, w, h, [0, 0, 0], 0, 0, colour), g = new T.PlaneGeometry(w, h, 12, 1), p = g.attributes.position as T.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const k = p.getX(i) / radius; p.setXYZ(i, sin(k) * radius, p.getY(i), cos(k) * radius - radius); }
  g.computeVertexNormals();
  d.shape.dispose();
  d.shape = g.rotateX(lean).translate(0, 0, radius).rotateY(ry).translate(...at);
  return d;
};

/** One model: a single mesh, and stencilled numbers. Some have clear glass, or a door that opens. */
export type Model = { solid: T.BufferGeometry; decals: Decal[]; glass?: T.BufferGeometry; door?: Door };
/** A door leaf, hanging down from `at`. It rolls up into the wall. */
export type Door = { shape: T.BufferGeometry; at: Spot };

const C = LOOK.model;
/** What each paint feels like. Anything not listed is painted metal, such as corporation colours. */
const FINISH: Record<string, Finish> = {
  [C.hull]: [0.1, 0.42, 1, 0], [C.dark]: [0.6, 0.5, 0.8, 0], [C.frame]: [0.75, 0.42, 0.4, 0], [C.metal]: [0.9, 0.34, 0.6, 0],
  [C.suit]: [0, 0.75, 0, 0], [C.cloth]: [0, 0.85, 0, 0], [C.visor]: [1, 0.12, 0, 0], [C.tyre]: [0, 0.9, 0, 0], [C.drill]: [1, 0.3, 0, 0], [C.solarCell]: [0.75, 0.16, 0, 0],
  [C.wreck]: [0.4, 0.75, 1, 0], [C.wreckDark]: [0.4, 0.85, 0.8, 0], [C.ice]: [0.2, 0.2, 0, 0.35],
};
const PAINT: Finish = [0.25, 0.42, 0.7, 0];

/** Where each corner sits on the sheet of panelling, in metres. Panels wrap around round shapes and lie flat on the faces of blocks. */
function panelling(shape: T.BufferGeometry, round: number | undefined, out: number[]): void {
  const a = shape.attributes.position.array, n = shape.attributes.normal.array, turns = round ? Math.max(1, Math.round(round * 2 * PI / 4)) * 4 / (2 * PI) : 0;
  for (let i = 0; i < a.length; i += 9) {
    const nx = Math.abs(n[i] + n[i + 3] + n[i + 6]), ny = Math.abs(n[i + 1] + n[i + 4] + n[i + 7]), nz = Math.abs(n[i + 2] + n[i + 5] + n[i + 8]);
    if (round && ny < 2.85) {
      const middle = Math.atan2(a[i] + a[i + 3] + a[i + 6], a[i + 2] + a[i + 5] + a[i + 8]);
      for (let k = i; k < i + 9; k += 3) {
        let angle = hypot(a[k], a[k + 2]) < 1e-4 ? middle : Math.atan2(a[k], a[k + 2]);
        if (angle - middle > PI) angle -= 2 * PI; else if (middle - angle > PI) angle += 2 * PI;
        out.push(angle * turns, a[k + 1]);
      }
    } else for (let k = i; k < i + 9; k += 3) {
      if (nx > ny && nx > nz) out.push(a[k + 2], a[k + 1]); else if (ny > nz) out.push(a[k], a[k + 2]); else out.push(a[k], a[k + 1]);
    }
  }
}

/** grime: darken towards the ground over this many metres. */
function merge(parts: Part[], grime = 0, small = false): T.BufferGeometry {
  const places: number[] = [], normals: number[] = [], colours: number[] = [], finishes: number[] = [], panels: number[] = [];
  const colour = new T.Color(), m = new T.Matrix4();
  for (const p of parts) {
    const shape = p.shape.index ? p.shape.toNonIndexed() : p.shape.clone();
    panelling(shape, p.round, panels);
    shape.applyMatrix4(m.makeRotationFromEuler(new T.Euler(...p.turn)).setPosition(...p.at));
    const a = shape.attributes.position.array, n = shape.attributes.normal.array, f = p.finish ?? FINISH[p.colour] ?? PAINT;
    colour.set(p.colour);
    for (let i = 0; i < a.length; i += 3) {
      const k = grime && !f[3] ? 0.45 + 0.55 * min(1, Math.max(0, a[i + 1]) / grime) : 1;
      places.push(a[i], a[i + 1], a[i + 2]);
      normals.push(n[i], n[i + 1], n[i + 2]);
      colours.push(colour.r * k, colour.g * k, colour.b * k);
      finishes.push(f[0], f[1], small && f[2] > 0 ? f[2] * 0.6 + 2 : f[2], f[3]);
    }
    shape.dispose();
    p.shape.dispose();
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  g.setAttribute('panel', new T.Float32BufferAttribute(panels, 2));
  g.setAttribute('finish', new T.Float32BufferAttribute(finishes, 4));
  return g;
}
export const model = (parts: Part[], decals: Decal[] = [], grime = 0, small = false): Model => ({ solid: merge(parts, grime, small), decals });

const decalMaterials = new Map<string, T.Material>();
export function decalMaterial(d: Decal): T.Material {
  const key = d.text + d.colour + d.wide.toFixed(2);
  let found = decalMaterials.get(key);
  if (!found) {
    const c = document.createElement('canvas'), emblem = d.text.startsWith('@'), [first, second] = d.text.replace('@', '').split('\n');
    c.height = 160;
    c.width = Math.min(1024, Math.round(160 * d.wide));
    const x = c.getContext('2d')!, left = emblem && first ? 108 : 0, space = c.width - left - 8;
    x.fillStyle = x.strokeStyle = d.colour;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (emblem) drawEmblem(x, first ? 4 : (c.width - 90) / 2, 5, 150, d.colour);
    const line = (text: string, y: number, size: number) => {
      x.font = `${size}px Michroma, sans-serif`;
      size *= Math.min(1, space / x.measureText(text).width);
      x.font = `${size}px Michroma, sans-serif`;
      x.lineWidth = size * 0.05;
      x.fillText(text, left + space / 2, y);
      x.strokeText(text, left + space / 2, y);
    };
    if (first) line(first, second ? 58 : 86, second ? 88 : 112);
    if (second) line(second, 134, 34);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    found = new T.MeshStandardMaterial({ map, roughness: 0.6, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    decalMaterials.set(key, found);
  }
  return found;
}

/** Clear panes that only catch the light. */
export const glassMaterial = new T.MeshStandardMaterial({ color: LOOK.model.glass, roughness: 0.3, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false });

/** Put a model in the scene as ordinary meshes. For one-off things; buildings are instanced in buildings.ts. */
export function meshes(m: Model): T.Group {
  const g = new T.Group(), s = new T.Mesh(m.solid, kitMaterial);
  s.castShadow = s.receiveShadow = true;
  g.add(s);
  for (const d of m.decals) g.add(new T.Mesh(d.shape, decalMaterial(d)));
  if (m.glass) { const pane = new T.Mesh(m.glass, glassMaterial); pane.renderOrder = 1; g.add(pane); }
  if (m.door) { const leaf = new T.Mesh(m.door.shape, kitMaterial); leaf.castShadow = leaf.receiveShadow = true; leaf.position.set(...m.door.at); g.add(leaf); }
  return g;
}

/* ---------- Ships ---------- */

export function wreckModel(): Model {
  return model([
    turned([[0, -2], [4.3, -1.6], [4.45, 0.2], [4.3, 0.35], [4.3, 0.6], [4.4, 0.75], [4, 2.1], [2.9, 3], [2.7, 2.9], [0, 2.6]], 36, C.wreck, 0, 0.6, 0, 0.32, 0, 0.2),
    ...around(7, a => a > 1 ? [box(0.16, 0.5, 3.6, C.wreckDark, sin(a) * 2.2, 2.6 - cos(a) * 0.9, cos(a) * 2.2, 0.32, a, 0.2)] : []),
    box(5, 0.18, 2.6, C.wreckDark, 6, 0.6, -3, 0.5, 0.4, 0.3), box(3.4, 0.14, 1.8, C.wreck, 7.5, 0.25, 1.4, 0.12, 1.1, -0.1),
    pipe(0.1, C.wreckDark, [-3, 2.6, 1], [-4.4, 3.4, 2.4], [-6.4, 0.2, 4.4]), pipe(0.06, C.wreckDark, [2.6, 2, 2.6], [4, 0.9, 3.4], [3.4, 0.3, 4]),
    box(1.2, 1, 1, C.wreck, 3.6, 0.4, 4), box(0.9, 0.7, 0.7, C.wreckDark, 5, 0.3, 3, 0.2, 0.5, 0), lit(box(0.7, 0.4, 0.1, C.statusOk, 3.6, 0.6, 4.52), 4), tube(0.03, 0.03, 2.6, 5, C.wreckDark, 3.3, 2, 3.8, 0.1, 0, 0.1), lit(ball(0.07, C.statusOk, 3.17, 3.3, 3.93), 7),
  ], [decal('00', 3, 1.5, [0, 1.75, 4.62], -0.02)], 2);
}

/* ---------- Rover ---------- */

export type RoverMesh = { group: T.Group; wheels: T.Mesh[]; arm: T.Group; rack: T.Group };
export function makeRover(accent: string): RoverMesh {
  const group = new T.Group();
  // Folded metal: a cab with a raked nose and cut corners, black glass set into it, and a boxed load bay full of machinery.
  const slab = (points: [number, number][], wide: number, cutBack: number, ...r: Rest) => part(new T.ExtrudeGeometry(new T.Shape(points.map(([z, y]) => new T.Vector2(-z, y))), { depth: wide - cutBack * 2, bevelSize: cutBack, bevelThickness: cutBack, bevelOffset: -cutBack, bevelSegments: 1 }).translate(0, 0, cutBack - wide / 2).rotateY(PI / 2), r);
  const GLASS: Finish = [0.9, 0.07, 0, 0], rake = Math.atan2(0.78, 0.98);
  group.add(meshes(model([
    box(1.9, 0.5, 5.7, C.dark, 0, 1.16, 0), box(2.3, 0.14, 5.3, C.frame, 0, 1.4, 0),
    slab([[0.1, 1.46], [2.86, 1.46], [3.16, 1.74], [3.16, 2.14], [2.38, 3.12], [2.1, 3.2], [0.5, 3.2], [0.1, 2.86]], 2.46, 0.2, C.hull),
    as(GLASS, box(1.86, 1.02, 0.07, C.solarCell, 0, 2.63, 2.775, -rake)), box(0.07, 1.04, 0.1, C.hull, 0.42, 2.63, 2.785, -rake), box(2, 0.07, 0.12, C.frame, 0, 2.17, 3.12), box(1.98, 0.06, 0.12, C.frame, 0, 3.08, 2.4),
    as(GLASS, slab([[1.42, 2.24], [2.72, 2.24], [2.16, 2.94], [1.42, 2.94]], 2.5, 0.01, C.solarCell)), as(GLASS, slab([[0.48, 2.36], [1.28, 2.36], [1.28, 2.94], [0.62, 2.94], [0.48, 2.8]], 2.5, 0.01, C.solarCell)),
    // Door lines, hinges, handles and vents.
    ...[-1, 1].flatMap(s => [box(0.02, 1.3, 0.03, C.dark, s * 1.232, 2.1, 1.35), box(0.02, 1.3, 0.03, C.dark, s * 1.232, 2.1, 0.4), box(0.02, 0.03, 0.95, C.dark, s * 1.232, 1.5, 0.87), box(0.06, 0.05, 0.22, C.metal, s * 1.245, 2.08, 1.1), ...[1.7, 2.7].map(y => box(0.05, 0.14, 0.06, C.frame, s * 1.24, y, 0.38)), ...[0, 1, 2, 3].map(i => box(0.04, 0.03, 0.42, C.dark, s * 1.235, 1.62 + i * 0.08, 1.95))]),
    housing(2.6, 0.34, 0.42, 0.07, C.dark, 0, 1.44, 3.12), box(2.1, 0.1, 0.1, C.metal, 0, 1.36, 3.36), box(1.3, 0.2, 0.06, C.frame, 0, 1.94, 3.16), ...[0, 1, 2].map(i => box(1.2, 0.03, 0.05, C.dark, 0, 1.88 + i * 0.06, 3.19)),
    housing(1.7, 0.16, 1.3, 0.05, C.frame, 0, 3.26, 1.25), housing(0.7, 0.18, 0.5, 0.04, C.hull, 0.4, 3.4, 0.95), tube(0.13, 0.16, 0.22, 18, C.hull, -0.45, 3.44, 1.1), tube(0.15, 0.13, 0.07, 18, C.dark, -0.45, 3.58, 1.1),
    // Load bay: side walls with ribs, a flat bed, gear along the flanks.
    housing(2.36, 0.5, 3, 0.06, C.frame, 0, 1.72, -1.45), box(2.1, 0.08, 2.7, C.dark, 0, 2.02, -1.45), ...[-1, 1].flatMap(s => [slab([[-2.95, 1.62], [-0.05, 1.62], [-0.05, 2.62], [-0.45, 2.62], [-0.8, 2.3], [-2.95, 2.3]], 0.12, 0.03, C.hull, s * 1.2, 0, 0), ...[-2.6, -1.85, -1.1].map(z => box(0.07, 0.6, 0.09, C.band, s * 1.27, 1.96, z)), pipe(0.035, C.metal, [s * 1.24, 1.55, 0.1], [s * 1.27, 1.52, -1.4], [s * 1.24, 1.55, -2.8])]),
    box(2.3, 0.62, 0.1, C.hull, 0, 1.96, -2.93), box(1.2, 0.4, 0.06, C.dark, 0, 1.94, -2.99), ...[0, 1, 2, 3].map(i => box(1.1, 0.03, 0.05, C.frame, 0, 1.82 + i * 0.08, -3.02)), box(0.3, 0.1, 0.05, accent, 0, 2.2, -2.99), housing(2.3, 0.24, 0.34, 0.05, C.dark, 0, 1.42, -2.95),
    tube(0.03, 0.04, 0.9, 6, C.dark, 0.95, 3.65, 0.6), lit(ball(0.05, C.signal, 0.95, 4.12, 0.6), 5),
    // Mudguards and suspension arms.
    ...[-1, 1].flatMap(s => [-2, 0, 2].flatMap(z => [arch(1.02, 1.06, 0.1, 0.74, [C.hull, s * 1.5, 0.74, z, 0, PI / 2, 0], 0.2, 0.8, 0.02), arch(1.05, 1.09, 0.05, 0.1, [C.band, s * 1.86, 0.74, z, 0, PI / 2, 0], 0.2, 0.8, 0.01), pipe(0.08, C.metal, [s * 0.8, 1.25, z - 0.3], [s * 1.1, 1.1, z - 0.15], [s * 1.35, 0.9, z])])),
    ...[-0.92, 0.92].flatMap(x => [box(0.36, 0.26, 0.1, C.dark, x * 0.98, 1.93, 3.16), lit(box(0.13, 0.12, 0.05, C.lamp, x * 0.98 - 0.08, 1.95, 3.22), 6), lit(box(0.13, 0.12, 0.05, C.lamp, x * 0.98 + 0.08, 1.95, 3.22), 6), lit(box(0.26, 0.07, 0.05, C.lamp, x * 0.75, 1.5, 3.345), 4), lit(box(0.3, 0.07, 0.1, C.lamp, x * 0.7, 3.27, 1.93), 4), lit(box(0.3, 0.1, 0.06, C.signal, x * 0.95, 1.98, -3), 3)]),
  ], [...[-1, 1].map(s => decal('@HELIX', 0.66, 0.17, [s * 1.272, 2.13, -1.47], 0, s * PI / 2, C.dark)), decal('HELIX', 0.9, 0.24, [-0.25, 3.35, 1.65], -PI / 2, 0, C.dark)], 1.2, true)));
  // Fat tyres with deep lugs and a dished hub.
  const wheel = merge([
    turned([[0.42, -0.36], [0.66, -0.38], [0.78, -0.28], [0.81, 0], [0.78, 0.28], [0.66, 0.38], [0.42, 0.36]], 32, C.tyre, 0, 0, 0, 0, 0, PI / 2),
    turned([[0, -0.3], [0.2, -0.3], [0.36, -0.2], [0.44, -0.34], [0.47, -0.3], [0.47, 0.3], [0.44, 0.34], [0.36, 0.2], [0.2, 0.3], [0, 0.3]], 24, C.metal, 0, 0, 0, 0, 0, PI / 2), tube(0.14, 0.14, 0.72, 12, C.dark, 0, 0, 0, 0, 0, PI / 2),
    ...around(18, (a, x, z, i) => [box(0.36, 0.09, 0.13, C.tyre, i % 2 ? 0.17 : -0.17, x * 0.81, z * 0.81, PI / 2 - a, 0, 0)])]);
  const wheels: T.Mesh[] = [];
  for (const x of [-1.45, 1.45]) for (const z of [-2, 0, 2]) {
    const w = new T.Mesh(wheel, kitMaterial);
    w.castShadow = w.receiveShadow = true;
    w.position.set(x, 0.74, z);
    group.add(w);
    wheels.push(w);
  }
  const arm = meshes(model([
    box(0.5, 0.4, 0.5, C.frame, 0, 2, 2.9), box(0.32, 0.32, 1.6, C.metal, 0, 2.25, 3.5, 0.35), pipe(0.05, C.dark, [0.2, 2.2, 2.9], [0.3, 2.6, 3.5], [0.2, 2.1, 4.2]), tube(0.4, 0.4, 0.5, 20, C.dark, 0, 1.95, 4.3, 0.5),
    ...[0, 1, 2, 3].map(i => tube(0.36 - i * 0.09, 0.27 - i * 0.09 + 0.02, 0.3, 14, C.drill, 0, 1.6 - i * 0.26, 4.5 + i * 0.14, -0.5))]));
  const rack = meshes(model([
    ...[-1, 1].flatMap(s => [box(0.08, 1.1, 0.08, C.frame, s * 1.25, 2.65, -0.4), box(0.08, 1.1, 0.08, C.frame, s * 1.25, 2.65, -2.7), box(0.08, 0.08, 2.4, C.frame, s * 1.25, 3.15, -1.55)]),
    housing(1.12, 0.85, 1.08, 0.084, C.hull, -0.6, 2.75, -0.95), housing(1.12, 0.85, 1.08, 0.084, C.band, 0.6, 2.75, -2.1), box(0.3, 0.1, 0.02, accent, 0.6, 2.9, -2.65), ...[-0.27, 0.27].flatMap(k => [limbShape(0.25, 0.55, C.metal, 0.6 + k, 2.62, -0.95, PI / 2), limbShape(0.25, 0.55, C.hull, -0.6 + k, 2.62, -2.1, PI / 2)])]));
  group.add(arm, rack);
  group.rotation.order = 'YXZ';
  return { group, wheels, arm, rack };
}

/** Free a one-off group's shapes. Materials are shared and stay. */
export function discard(group: T.Object3D): void {
  group.removeFromParent();
  group.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
}

/* ---------- Scenery ---------- */

/** Boulders to scatter about. Big ones get a finer shape than the many small stones. */
export const rockShapes = (big: boolean) => scans[big ? 'big' : 'small'].map(scannedRock);

export function depositShape(kind: DepositKind): T.BufferGeometry {
  const [a, b, c, d] = LOOK.deposit[kind], stone: Finish = [0, 0.95, 4, 0];
  const base = (radius: number, colour: string, ...at: number[]) => as(stone, rock(radius, colour, ...at));
  const dim = (p: Part) => as([0.15, 0.1, -1, 0.35], p), hot = (p: Part) => as([0.1, 0.12, -1, 1.1], p);
  return merge(({
    iron: () => [base(1.1, a, 0, 0.45, 0), base(0.8, b, 1, 0.3, 0.5), base(0.6, a, -0.8, 0.2, 0.6), hot(crystal(0.2, 0.9, d, 0.3, 1.1, 0.4, 0.3, 0, -0.2)), dim(crystal(0.24, 0.8, c, -0.5, 0.8, 0.5, 0.5, 0, 0.5)), hot(crystal(0.16, 0.7, d, 1.1, 0.7, 0.8, 0.6, 0, -0.4)), dim(crystal(0.2, 0.7, c, 0.6, 0.9, -0.3, -0.4, 0, -0.5))],
    silica: () => [base(0.8, a, 0, 0, 0), base(0.6, b, 0.7, 0, 0.2), dim(crystal(0.34, 2.5, c, 0, 0, 0, 0.1, 0, 0.1)), hot(crystal(0.16, 1.7, d, 0.35, 0.1, 0.35, 0.3, 0.4, -0.25)), dim(crystal(0.26, 1.8, c, 0.5, 0, 0.2, 0.2, 0, -0.5)), dim(crystal(0.24, 1.6, d, -0.4, 0, 0.3, 0.3, 0, 0.5)), dim(crystal(0.2, 1.3, c, 0.1, 0, -0.5, -0.5, 0, 0))],
    ice: () => [base(0.9, a, 0, -0.1, 0), as([0.1, 0.12, 0, 0.12], tube(1.7, 2, 0.3, 9, b, 0, 0.1, 0)), dim(crystal(0.6, 1.5, c, 0.3, 0, 0.1, 0.1, 0, -0.2)), hot(crystal(0.2, 1.1, d, -0.1, 0.1, 0.7, 0.4, 0, 0.1)), dim(crystal(0.42, 1.1, c, -0.7, 0, 0.4, 0, 0, 0.35)), dim(crystal(0.3, 0.8, d, 0.7, 0, -0.7, -0.4, 0, -0.3))],
    titan: () => [base(1, a, 0, 0.1, 0), base(0.7, b, 0.9, 0.1, 0.3), as([0.7, 0.25, 0, 0], crystal(0.55, 3.6, a, 0, 0, 0, 0.08, 0, 0.12)), as([0.7, 0.25, 0, 0], crystal(0.4, 2.4, b, 0.7, 0, 0.3, 0.1, 0, -0.35)), hot(crystal(0.17, 2.2, d, 0.2, 0.2, 0.55, 0.22, 0, -0.1)), dim(crystal(0.24, 1.5, c, -0.4, 0.1, 0.5, 0.4, 0, 0.4)), hot(crystal(0.12, 1.2, d, 0.9, 0.3, 0.7, 0.5, 0, -0.5))],
    copper: () => [base(1, a, 0, 0.35, 0), base(0.75, b, 0.9, 0.25, -0.4), base(0.6, a, -0.8, 0.2, -0.5), dim(crystal(0.42, 0.7, c, 0.2, 0.9, 0.3, 0.2, 0, 0.3)), hot(crystal(0.24, 0.6, d, 0.9, 0.7, 0, 0.3, 0, -0.5)), dim(crystal(0.34, 0.6, c, -0.6, 0.6, 0, -0.2, 0, 0.6)), hot(crystal(0.18, 0.5, d, 0, 0.8, 0.8, 0.8, 0, 0))],
    lithium: () => [base(0.9, a, 0, 0.05, 0), base(0.6, b, 0.8, 0.05, 0.4), ...[0, 1, 2, 3, 4].map(i => (i % 2 ? hot : dim)(crystal(0.17, 1.1 + i * 0.22, i % 2 ? d : c, (i - 2) * 0.3, 0.1, sin(i * 2) * 0.35, sin(i) * 0.35, 0, (2 - i) * 0.24)))],
  } as Record<DepositKind, () => Part[]>)[kind]());
}
