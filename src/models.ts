// Every model, built from simple shapes. Shapes here, colours in look.ts, surface detail in surfaces.ts.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BuildingKind, DepositKind } from './data.ts';
import { drawEmblem } from './helix.ts';
import { LOOK } from './look.ts';
import scans from './scans/rocks.json';
import { kitMaterial } from './surfaces.ts';

const { sin, cos, min, hypot, PI } = Math;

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

/** One model: a single mesh, and stencilled numbers. */
export type Model = { solid: T.BufferGeometry; decals: Decal[] };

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

/** Put a model in the scene as ordinary meshes. For one-off things; buildings are instanced in buildings.ts. */
export function meshes(m: Model): T.Group {
  const g = new T.Group(), s = new T.Mesh(m.solid, kitMaterial);
  s.castShadow = s.receiveShadow = true;
  g.add(s);
  for (const d of m.decals) g.add(new T.Mesh(d.shape, decalMaterial(d)));
  return g;
}

/* ---------- Ships ---------- */

export function shipModel(accent: string): Model {
  const p = [
    // Body, from the engine deck to the nose.
    turned([[0, 2.6], [1.5, 2.6], [2.15, 3.1], [2.15, 4.1], [2.02, 4.25], [2.02, 4.45], [2.12, 4.6], [1.98, 8.2], [1.86, 8.35], [1.86, 8.6], [1.95, 8.75], [1.72, 10.9], [1.6, 11], [1.6, 11.2], [1.66, 11.3], [1.2, 12.9], [0.62, 14], [0.18, 14.5], [0, 14.55]], 40, C.hull),
    turned([[2.17, 3.12], [2.2, 3.2], [2.2, 4], [2.17, 4.08]], 40, C.dark), turned([[1.93, 9.05], [1.97, 9.1], [1.86, 10.1], [1.82, 10.15]], 40, accent),
    tube(0.04, 0.04, 1.4, 6, C.frame, 0, 15.1, 0), lit(ball(0.09, C.signal, 0, 15.8, 0), 6),
    // Heat shield panels and a dark flank.
    turned([[2.07, 5.2], [2.13, 5.3], [2.04, 7.85], [1.98, 7.95]], 36, C.dark, 0, 0, 0, 0, 0.62, 0, PI * 2 - 1.24),
    // Airlock, porch light and cockpit glass.
    box(1.7, 2.5, 0.5, C.frame, 0, 4.95, 1.98), box(1.2, 1.95, 0.2, C.dark, 0, 4.85, 2.22), lit(box(1.25, 0.09, 0.1, C.window, 0, 6.05, 2.26), 4), lit(box(0.07, 1.5, 0.08, accent, 0.74, 4.85, 2.25), 2.6),
    ...[-0.42, 0, 0.42].map(a => lit(box(0.62, 0.42, 0.12, C.window, sin(a) * 1.62, 11.85, cos(a) * 1.62 - 0.05, -0.27, a, 0), 3)),
    ...around(12, (a, x, z) => a > 0.6 && a < 5.6 ? [lit(box(0.26, 0.16, 0.08, C.window, x * 1.86, 8.48, z * 1.86, 0, a, 0), 2.2)] : []),
  ];
  // Three engine bells and their pipes.
  p.push(...around(3, (_a, x, z) => [turned([[0.26, 2.3], [0.62, 1.42], [0.7, 1.4], [0.34, 2.4], [0.25, 2.7]], 24, C.metal, x * 0.85, 0, z * 0.85), lit(tube(0.24, 0.3, 0.1, 12, C.signal, x * 0.85, 2.2, z * 0.85), 1.2)]));
  // Four legs with shock struts, wide feet and a fin above each.
  p.push(...around(4, (a, x, z) => [
    pipe(0.17, C.frame, [x * 1.9, 4.3, z * 1.9], [x * 3.1, 2.3, z * 3.1], [x * 4.2, 0.35, z * 4.2]), pipe(0.1, C.metal, [x * 1.7, 2.9, z * 1.7], [x * 2.9, 1.75, z * 2.9], [x * 4.1, 0.5, z * 4.1]),
    tube(0.6, 0.85, 0.28, 16, C.dark, x * 4.25, 0.16, z * 4.25), hoop(0.62, 0.05, accent, x * 4.25, 0.32, z * 4.25),
    part(new T.ExtrudeGeometry(new T.Shape([[0, 0], [1.15, -0.9], [1.15, 0.5], [0, 3.4]].map(([u, v]) => new T.Vector2(u, v))), { depth: 0.12, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }), [accent, x * 2 + z * 0.06, 5.2, z * 2 - x * 0.06, 0, a - PI / 2, 0]),
  ], PI / 4));
  // Ladder.
  for (const s of [-0.42, 0.42]) p.push(pipe(0.045, C.metal, [s, 3.75, 2.35], [s, 2, 3.05], [s, 0.1, 3.85]));
  for (let i = 0; i < 8; i++) p.push(box(0.84, 0.06, 0.12, C.metal, 0, 0.35 + i * 0.45, 3.73 - i * 0.185));
  return model(p, [decal('01', 1.9, 0.95, [0, 7.35, 2.12], -0.04, 0, C.dark)], 3);
}

export function wreckModel(): Model {
  return model([
    turned([[0, -2], [4.3, -1.6], [4.45, 0.2], [4.3, 0.35], [4.3, 0.6], [4.4, 0.75], [4, 2.1], [2.9, 3], [2.7, 2.9], [0, 2.6]], 36, C.wreck, 0, 0.6, 0, 0.32, 0, 0.2),
    ...around(7, a => a > 1 ? [box(0.16, 0.5, 3.6, C.wreckDark, sin(a) * 2.2, 2.6 - cos(a) * 0.9, cos(a) * 2.2, 0.32, a, 0.2)] : []),
    box(5, 0.18, 2.6, C.wreckDark, 6, 0.6, -3, 0.5, 0.4, 0.3), box(3.4, 0.14, 1.8, C.wreck, 7.5, 0.25, 1.4, 0.12, 1.1, -0.1),
    pipe(0.1, C.wreckDark, [-3, 2.6, 1], [-4.4, 3.4, 2.4], [-6.4, 0.2, 4.4]), pipe(0.06, C.wreckDark, [2.6, 2, 2.6], [4, 0.9, 3.4], [3.4, 0.3, 4]),
    box(1.2, 1, 1, C.wreck, 3.6, 0.4, 4), box(0.9, 0.7, 0.7, C.wreckDark, 5, 0.3, 3, 0.2, 0.5, 0), lit(box(0.7, 0.4, 0.1, C.statusOk, 3.6, 0.6, 4.52), 4), tube(0.03, 0.03, 2.6, 5, C.wreckDark, 3.3, 2, 3.8, 0.1, 0, 0.1), lit(ball(0.07, C.statusOk, 3.17, 3.3, 3.93), 7),
  ], [decal('00', 3, 1.5, [0, 1.75, 4.62], -0.02)], 2);
}

/* ---------- Buildings ---------- */

export const buildingModel: Record<BuildingKind, (accent: string) => Model> = {
  solar(accent) {
    const p = [tube(0.55, 0.8, 0.35, 16, C.dark, 0, 0.17, 0), tube(0.16, 0.24, 2, 14, C.metal, 0, 1.2, 0), box(0.5, 0.5, 0.7, C.frame, 0, 2, -0.1), box(1.1, 0.55, 0.8, C.hull, 1.5, 0.3, -0.7), lit(box(0.3, 0.07, 0.06, C.statusOk, 1.5, 0.42, -0.28), 4), pipe(0.05, C.dark, [0, 0.5, -0.2], [0.6, 0.15, -0.8], [1.2, 0.25, -0.8])];
    // Two wings tilted to the sun. y and z follow the tilt.
    const tilt = 0.5, on = (u: number, v: number, up: number): Spot => [u, 2.2 - sin(tilt) * v + cos(tilt) * up, cos(tilt) * v + sin(tilt) * up];
    for (const s of [-1, 1]) {
      p.push(box(3, 0.1, 2.9, C.dark, ...on(s * 1.65, 0, 0), tilt), box(3.08, 0.14, 0.09, C.metal, ...on(s * 1.65, 1.46, 0.02), tilt), box(3.08, 0.14, 0.09, C.metal, ...on(s * 1.65, -1.46, 0.02), tilt), box(0.12, 0.16, 2.9, C.band, ...on(s * 3.17, 0, 0.02), tilt));
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) p.push(box(0.68, 0.03, 0.66, C.solarCell, ...on(s * 1.65 - 1.08 + i * 0.72, -1.05 + j * 0.7, 0.07), tilt));
    }
    return model(p, [], 0.8);
  },
  battery(accent) {
    const p = [box(3.6, 0.3, 2.6, C.dark, 0, 0.15, 0), box(3.3, 0.16, 0.5, C.frame, 0, 2.25, -0.5)];
    for (let i = 0; i < 3; i++) {
      const x = -1.08 + i * 1.08;
      p.push(box(0.94, 1.95, 1.8, C.hull, x, 1.25, 0), box(0.96, 0.22, 1.83, C.band, x, 1.98, 0), box(0.66, 1.05, 0.1, C.dark, x, 1.12, 0.9), pipe(0.06, C.dark, [x, 2.2, 0.3], [x, 2.5, 0], [x, 2.3, -0.5]));
      for (let k = 0; k < 4; k++) p.push(lit(box(0.44, 0.09, 0.05, C.statusOk, x, 0.78 + k * 0.22, 0.96), 3.2 - k * 0.5));
    }
    return model(p, [decal('HELIX', 1.4, 0.4, [1.56, 1.35, 0], 0, PI / 2, C.dark), decal('HELIX', 1.4, 0.4, [-1.56, 1.35, 0], 0, -PI / 2, C.dark)], 1);
  },
  oxygen(accent) {
    const p = [
      tube(2.95, 3.1, 0.4, 32, C.dark, 0, 0.2, 0), box(2, 1.9, 2.3, C.hull, -1.3, 1.3, 0.2), box(2.06, 0.26, 2.36, C.band, -1.3, 1.95, 0.2), box(1.3, 0.5, 0.2, C.dark, -1.3, 1.15, 1.32), lit(box(1.1, 0.3, 0.08, C.airGlow, -1.3, 1.15, 1.42), 3.4),
      box(1.2, 0.35, 1.2, C.frame, -1.3, 2.4, 0), tube(0.42, 0.42, 0.2, 20, C.dark, -1.3, 2.62, 0), hoop(0.42, 0.05, C.metal, -1.3, 2.72, 0),
      tube(0.13, 0.17, 3.4, 14, C.frame, 0.1, 2.2, -1.7), lit(tube(0.18, 0.18, 0.12, 12, C.airGlow, 0.1, 3.75, -1.7), 4)];
    for (const z of [-0.85, 1.05]) p.push(
      turned([[0, 0.6], [0.5, 0.66], [0.78, 0.95], [0.8, 1.1], [0.8, 2.9], [0.74, 3.25], [0.45, 3.58], [0, 3.7]], 32, C.hull, 1.35, 0, z), hoop(0.82, 0.05, C.frame, 1.35, 1.3, z), hoop(0.82, 0.05, C.frame, 1.35, 2.7, z),
      lit(tube(0.815, 0.815, 0.14, 32, C.airGlow, 1.35, 2.05, z), 1.8), ...around(4, (_a, x, k) => [box(0.12, 0.6, 0.12, C.frame, 1.35 + x * 0.6, 0.6, z + k * 0.6)], 0.8), pipe(0.09, C.metal, [1.35, 3.65, z], [0.6, 3.75, z * 0.7], [-0.4, 3.1, z * 0.3], [-1.1, 2.5, 0]));
    return model(p, [decal('@HELIX', 1.9, 0.5, [-2.31, 1.35, 0.2], 0, -PI / 2, C.dark), ...[-0.85, 1.05].map(z => decal('O2', 0.66, 0.42, [2.16, 1.66, z], 0, PI / 2, C.dark)), decal('O2', 0.66, 0.42, [1.35, 1.66, 1.86], 0, 0, C.dark)], 1.2);
  },
  habitat(accent) {
    const p = [
      turned([[0, 0.35], [4.55, 0.35], [4.7, 0.5], [4.55, 0.85], [4.2, 0.9], [4.25, 1], [4.15, 1.75], [4, 1.85], [4, 2.65], [4.1, 2.75], [3.95, 3.35], [3.2, 4.2], [2.1, 4.65], [1.9, 4.6], [1.9, 4.75], [0, 4.85]], 48, C.hull),
      turned([[4.02, 1.86], [4.05, 1.9], [4.05, 2.6], [4.02, 2.64]], 48, C.dark), turned([[4.06, 2.95], [4.1, 3], [4.02, 3.28], [3.96, 3.3]], 48, C.band), tube(1.5, 1.6, 0.25, 32, C.dark, 0, 4.85, 0), lit(tube(1.15, 1.15, 0.1, 32, C.window, 0, 4.97, 0), 1.1),
      // Airlock.
      box(2.2, 2.5, 2, C.hull, 0, 1.6, 4.35), box(2.26, 0.3, 0.6, C.band, 0, 2.75, 4.9), box(1.5, 1.95, 0.16, C.dark, 0, 1.4, 5.33), box(0.62, 1.75, 0.08, C.frame, -0.34, 1.35, 5.42), box(0.62, 1.75, 0.08, C.frame, 0.34, 1.35, 5.42), lit(box(1.3, 0.1, 0.1, C.window, 0, 2.48, 5.42), 5), lit(box(0.05, 1.6, 0.06, C.window, 0, 1.35, 5.44), 2), box(1.8, 0.22, 0.7, C.dark, 0, 0.25, 5.2),
      // Mast and dish.
      tube(0.05, 0.07, 1.6, 8, C.frame, 2.2, 5, -1.2), lit(ball(0.07, C.signal, 2.2, 5.85, -1.2), 6), turned([[0.08, 0], [0.5, 0.12], [0.85, 0.4], [0.8, 0.41], [0.06, 0.06]], 28, C.metal, -1.9, 4.95, -1.6, 0.5, 0, 0.4), tube(0.06, 0.08, 0.7, 8, C.frame, -1.9, 4.6, -1.6)];
    p.push(...around(16, (a, x, z, i) => i > 0 && i < 15 ? [lit(box(0.95, 0.4, 0.1, C.window, x * 4.03, 2.25, z * 4.03, 0, a, 0), i % 5 === 2 ? 0.25 : 2.3)] : []));
    p.push(...around(8, (a, x, z) => [box(0.22, 2.2, 0.35, C.frame, x * 4.12, 1.9, z * 4.12, 0, a, 0), tube(0.34, 0.42, 0.45, 14, C.dark, x * 4.3, 0.2, z * 4.3)], PI / 8));
    return model(p, [...[-1, 1].map(s => decal('@HELIX', 1.7, 0.45, [s * 1.115, 2.05, 4.45], 0, s * PI / 2, C.dark)), decal('HELIX', 1.3, 0.26, [0, 2.75, 5.21])], 1.6);
  },
  workshop(accent) {
    const p = [
      box(7, 0.3, 6, C.dark, 0, 0.15, 0), box(6.4, 2.7, 4.5, C.hull, 0, 1.65, -0.45), box(6.7, 0.3, 4.9, C.dark, 0, 3.1, -0.45), box(6.76, 0.18, 0.4, C.band, 0, 3.12, 1.86),
      // Open bay with a lit workbench inside.
      box(3.3, 2.2, 0.16, C.dark, -1, 1.4, 1.82), lit(box(2.9, 1.7, 0.06, C.window, -1, 1.35, 1.9), 0.55), box(2.9, 0.12, 0.3, C.frame, -1, 0.95, 1.98), box(0.1, 1.7, 0.12, C.dark, -0.2, 1.35, 1.95), box(0.1, 1.7, 0.12, C.dark, -1.8, 1.35, 1.95), lit(box(3, 0.1, 0.1, C.window, -1, 2.6, 1.95), 5),
      box(1.1, 1.05, 1, C.frame, 2, 0.85, 2.35), box(0.9, 0.5, 0.06, C.dark, 2, 1, 2.87), lit(box(0.7, 0.3, 0.05, C.airGlow, 2, 1, 2.9), 1.8), box(1.9, 0.7, 0.8, C.metal, -1.3, 0.65, 2.55), tube(0.22, 0.22, 0.9, 14, C.band, -0.9, 1.2, 2.55, 0, 0, PI / 2),
      // Roof: vents, stack, crane.
      box(1.7, 0.55, 1.4, C.frame, -1.8, 3.5, -1), tube(0.45, 0.45, 0.14, 20, C.dark, -1.8, 3.82, -1), tube(0.2, 0.26, 1.5, 16, C.dark, 2.3, 3.9, -1.6), tube(0.17, 0.2, 1.1, 16, C.dark, 1.7, 3.7, -1.6), pipe(0.09, C.band, [0.4, 3.2, 0.3], [0.5, 4.4, 0.6], [0.3, 4.6, 1.8], [0.2, 3.9, 2.7]), pipe(0.12, C.metal, [3.2, 0.5, -1.8], [3.45, 1.8, -1.8], [3, 3.2, -1.7])];
    for (const x of [-3.2, 3.2]) for (const z of [-2.6, 1.7]) p.push(box(0.36, 2.9, 0.36, C.frame, x, 1.65, z));
    return model(p, [decal('@HELIX', 3.2, 0.85, [3.21, 2, -0.4], 0, PI / 2, C.dark), decal('@HELIX', 3.2, 0.85, [-3.21, 2, -0.4], 0, -PI / 2, C.dark), decal('HELIX', 1.9, 0.42, [1.95, 2.35, 1.81], 0, 0, C.dark)], 1.4);
  },
  depot(accent) {
    const p = [
      box(10.4, 0.3, 9.4, C.dark, 0, 0.15, 0), box(9.8, 4.2, 0.5, C.frame, 0, 2.3, -4.1),
      box(10.7, 0.5, 9, C.hull, 0, 4.75, 0), box(10.8, 0.34, 0.5, C.band, 0, 4.75, 4.3), box(3, 0.4, 5, C.dark, 0, 5.1, -0.6), tube(0.6, 0.6, 0.3, 24, C.frame, -3.2, 5.1, -2), tube(0.6, 0.6, 0.3, 24, C.frame, -3.2, 5.1, 0),
      box(1.6, 0.9, 1, C.frame, -3.4, 0.75, -3), box(1.2, 1.6, 0.8, C.hull, 3.4, 1.1, -3.3), lit(box(0.8, 0.4, 0.06, C.airGlow, 3.4, 1.4, -2.88), 2), tube(0.4, 0.4, 1.1, 18, C.band, 1.8, 0.85, -3.3), tube(0.4, 0.4, 1.1, 18, C.metal, 0.9, 0.85, -3.4),
      box(8.4, 0.2, 0.3, C.metal, 0, 4.2, 1), box(0.7, 0.5, 0.6, C.band, 1.4, 3.9, 1), pipe(0.035, C.dark, [1.4, 3.7, 1], [1.4, 3.2, 1], [1.4, 2.9, 1])];
    for (const s of [-1, 1]) {
      p.push(box(0.55, 4.3, 8.6, C.hull, s * 4.6, 2.35, 0), lit(box(0.1, 0.12, 8, C.window, s * 4.28, 4.3, 0), 3.6), lit(box(0.08, 3.6, 0.1, accent, s * 4.6, 2.3, 4.33), 2.4));
      for (let i = 0; i < 4; i++) p.push(box(0.4, 4.4, 0.45, C.frame, s * 4.8, 2.4, -3.6 + i * 2.35));
    }
    for (let i = 0; i < 7; i++) p.push(box(0.75, 0.03, 0.35, i % 2 ? C.dark : accent, -3.6 + i * 1.2, 0.32, 4.4, 0, 0.5, 0));
    return model(p, [decal('@HELIX', 6, 1.5, [0, 2.5, -4.36], 0, PI, C.paint), decal('HELIX', 1.9, 0.32, [0, 4.75, 4.56]), ...[-1, 1].map(s => decal('HELIX', 1.7, 0.5, [s * 4.89, 2.8, 1.1], 0, s * PI / 2, C.dark))], 1.6);
  },
  pad(accent) {
    const p = [
      turned([[0, 0], [8, 0], [7.95, 0.2], [7.5, 0.48], [0, 0.5]], 64, C.dark), turned([[6.9, 0.49], [6.9, 0.53], [6.6, 0.53], [6.6, 0.49]], 64, C.metal), turned([[4.4, 0.49], [4.4, 0.52], [4.25, 0.52], [4.25, 0.49]], 64, accent),
      box(0.6, 0.05, 4.4, C.hull, -1.4, 0.52, 0), box(0.6, 0.05, 4.4, C.hull, 1.4, 0.52, 0), box(2.3, 0.05, 0.6, C.hull, 0, 0.52, 0)];
    p.push(...around(24, (a, x, z, i) => [i % 3 ? lit(box(0.32, 0.06, 0.12, accent, x * 5.7, 0.53, z * 5.7, 0, a, 0), 2.6) : box(0.5, 0.03, 1.1, C.hull, x * 5.7, 0.52, z * 5.7, 0, a, 0)]));
    p.push(...around(8, (a, x, z) => [box(0.6, 0.45, 0.5, C.frame, x * 7.35, 0.65, z * 7.35, 0, a, 0), lit(box(0.36, 0.16, 0.3, C.lamp, x * 7.3, 0.95, z * 7.3, 0, a, 0), 4.5)], PI / 8));
    return model(p, [], 0.4);
  },
};

/* ---------- Rover and commander ---------- */

export type RoverMesh = { group: T.Group; wheels: T.Mesh[]; arm: T.Group; rack: T.Group };
export function makeRover(accent: string): RoverMesh {
  const group = new T.Group();
  const side = (points: [number, number][]) => part(new T.ExtrudeGeometry(new T.Shape(points.map(([z, y]) => new T.Vector2(z, y))), { depth: 2.3, bevelSize: 0.09, bevelThickness: 0.12, bevelSegments: 2 }), [C.hull, 1.15, 0, 0, 0, -PI / 2, 0]);
  group.add(meshes(model([
    box(2, 0.5, 5.7, C.dark, 0, 1.18, 0), box(2.5, 0.16, 5.2, C.frame, 0, 1.42, 0),
    // Tall cab with a raked black windscreen framed in white, a heavy bumper and square lamps.
    side([[0.25, 1.5], [2.95, 1.5], [3.2, 1.72], [3.2, 2.2], [2.62, 3.14], [2.4, 3.24], [0.45, 3.24], [0.25, 3.05]]),
    as([0.9, 0.08, 0, 0], box(2.14, 0.06, 0.98, C.solarCell, 0, 2.72, 2.985, 1.02)), as([0.9, 0.08, 0, 0], box(2.62, 0.62, 0.95, C.solarCell, 0, 2.68, 1.85)), as([0.9, 0.08, 0, 0], box(2.62, 0.4, 0.42, C.solarCell, 0, 2.76, 0.95)),
    box(2.62, 0.09, 2.5, C.band, 0, 1.78, 1.6), box(2.5, 0.42, 0.36, C.dark, 0, 1.44, 3.2), box(1.5, 0.2, 0.08, C.band, 0, 1.93, 3.31), box(1.9, 0.16, 1.5, C.hull, 0, 3.36, 1.5), box(1.3, 0.12, 0.3, C.dark, 0, 3.36, 2.3), box(0.07, 0.34, 0.24, C.dark, -1.42, 2.72, 2.55), box(0.07, 0.34, 0.24, C.dark, 1.42, 2.72, 2.55), tube(0.13, 0.16, 0.22, 16, C.hull, -0.6, 3.52, 1.2), tube(0.15, 0.13, 0.07, 16, C.dark, -0.6, 3.66, 1.2),
    // Body, load bed and gear.
    box(2.5, 1, 2.9, C.hull, 0, 1.86, -1.45), box(2.54, 0.1, 2.94, C.band, 0, 2.3, -1.45), box(2, 0.12, 2.2, C.dark, 0, 2.37, -1.5), box(1.2, 0.5, 0.12, C.dark, 0, 1.8, -2.9), box(0.3, 0.12, 0.05, accent, 0, 2.13, -2.91), box(2.3, 0.3, 0.3, C.dark, 0, 1.4, -2.85),
    tube(0.03, 0.04, 1.7, 6, C.dark, 0.95, 4.1, 0.75), lit(ball(0.05, C.signal, 0.95, 4.97, 0.75), 5), pipe(0.05, C.metal, [-1.1, 3.2, 0.4], [-1.15, 3.2, -0.1], [-1.15, 2.8, -1], [-1.15, 2.35, -2.8]), pipe(0.05, C.metal, [1.1, 3.2, 0.4], [1.15, 3.2, -0.1], [1.15, 2.8, -1], [1.15, 2.35, -2.8]),
    // Mudguards and suspension arms.
    ...[-1, 1].flatMap(s => [-2, 0, 2].flatMap(z => [box(0.72, 0.09, 1.25, C.hull, s * 1.52, 1.82, z), box(0.72, 0.09, 0.42, C.hull, s * 1.52, 1.68, z + 0.76, 0.75), box(0.72, 0.09, 0.42, C.hull, s * 1.52, 1.68, z - 0.76, -0.75), pipe(0.08, C.metal, [s * 0.8, 1.25, z - 0.3], [s * 1.1, 1.1, z - 0.15], [s * 1.35, 0.9, z])])),
    ...[-0.92, 0.92].flatMap(x => [box(0.5, 0.28, 0.1, C.dark, x, 1.93, 3.3), lit(box(0.17, 0.13, 0.05, C.lamp, x - 0.11, 1.93, 3.36), 6), lit(box(0.17, 0.13, 0.05, C.lamp, x + 0.11, 1.93, 3.36), 6), lit(box(0.26, 0.08, 0.05, C.lamp, x * 0.75, 1.46, 3.39), 4), lit(box(0.34, 0.09, 0.16, C.lamp, x * 0.7, 3.36, 2.42), 4), lit(box(0.3, 0.12, 0.06, C.signal, x, 2, -2.92), 3)]),
  ], [...[-1, 1].map(s => decal('@HELIX', 1.7, 0.42, [s * 1.262, 2.03, -1.45], 0, s * PI / 2, C.dark)), decal('HELIX', 0.95, 0.2, [0, 2.12, 3.325], 0, 0, C.dark)], 1.2, true)));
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
    box(1.1, 0.9, 1.05, C.hull, -0.6, 2.7, -0.95), box(1.14, 0.12, 1.09, C.band, -0.6, 2.9, -0.95), box(1.1, 0.9, 1.05, C.band, 0.6, 2.7, -2.1), box(0.3, 0.1, 0.02, accent, 0.6, 2.9, -2.64), box(1.1, 0.7, 1.05, C.metal, 0.6, 2.6, -0.95), box(1.1, 0.6, 1.05, C.dark, -0.6, 2.55, -2.1)]));
  group.add(arm, rack);
  group.rotation.order = 'YXZ';
  return { group, wheels, arm, rack };
}

export type ManMesh = { group: T.Group; legs: T.Group[]; arms: T.Group[] };
export function makeMan(accent: string): ManMesh {
  const group = new T.Group();
  const limb = (x: number, y: number, ...p: Part[]) => { const m = meshes(model(p, [], 0, true)); m.position.set(x, y, 0); group.add(m); return m; };
  // A thick white pressure suit with black joints, armour on the chest and a large air pack.
  const shell = (rx: number, ry: number, rz: number, ...r: Rest) => part(new T.SphereGeometry(1, 24, 16).scale(rx, ry, rz), r);
  const sleeve = (points: [number, number][], ...r: Rest) => turned(points, 18, ...r);
  const smooth = (p: Part): Part => as([0.05, 0.3, 0, 0], p);
  group.add(meshes(model([
    part(new T.CapsuleGeometry(0.27, 0.3, 6, 22).scale(1.12, 1, 0.84), [C.cloth, 0, 1.36, 0]), ...[1.13, 1.19].map(y => part(new T.TorusGeometry(0.25, 0.03, 6, 26).scale(1.1, 0.86, 1), [C.suit, 0, y, 0, PI / 2])),
    shell(0.17, 0.15, 0.17, C.cloth, -0.27, 1.6, 0), shell(0.17, 0.15, 0.17, C.cloth, 0.27, 1.6, 0),
    // Chest armour with its control panel.
    box(0.4, 0.27, 0.14, C.hull, 0, 1.49, 0.22, -0.1), box(0.26, 0.13, 0.05, C.dark, 0.03, 1.5, 0.3, -0.1), lit(box(0.07, 0.07, 0.02, C.airGlow, 0.03, 1.51, 0.328, -0.1), 2), box(0.05, 0.03, 0.03, accent, -0.14, 1.55, 0.3, -0.1),
    shell(0.27, 0.17, 0.215, C.cloth, 0, 1, 0), tube(0.265, 0.26, 0.07, 24, C.dark, 0, 1.08, 0), box(0.13, 0.15, 0.1, C.hull, 0.26, 1.02, 0.08, 0, 1), box(0.13, 0.15, 0.1, C.hull, -0.26, 1.02, 0.08, 0, -1), box(0.11, 0.07, 0.05, accent, 0, 1.08, 0.24),
    turned([[0.17, 0], [0.225, 0.01], [0.235, 0.05], [0.19, 0.09]], 28, C.metal, 0, 1.74, 0),
    // Air pack: a white shell with the emblem, a dark service strip, two bottles and hoses.
    part(new RoundedBoxGeometry(0.54, 0.74, 0.27, 3, 0.09), [C.hull, 0, 1.47, -0.37]), part(new RoundedBoxGeometry(0.42, 0.16, 0.24, 2, 0.06), [C.cloth, 0, 1.86, -0.35]), box(0.34, 0.12, 0.04, C.dark, 0, 1.73, -0.495), box(0.4, 0.09, 0.2, C.dark, 0, 1.1, -0.37),
    lit(box(0.16, 0.026, 0.02, C.airGlow, -0.06, 1.75, -0.52), 3), lit(box(0.16, 0.016, 0.02, C.airGlow, -0.06, 1.71, -0.52), 1.5), lit(box(0.04, 0.05, 0.02, accent, 0.11, 1.73, -0.52), 2.5),
    limbShape(0.062, 0.4, C.metal, -0.32, 1.42, -0.36), limbShape(0.062, 0.4, C.metal, 0.32, 1.42, -0.36), ...[-0.32, 0.32].flatMap(x => [tube(0.068, 0.068, 0.05, 16, C.dark, x, 1.32, -0.36), tube(0.068, 0.068, 0.05, 16, C.dark, x, 1.54, -0.36)]),
    pipe(0.024, C.dark, [0.17, 1.82, -0.3], [0.31, 1.76, -0.08], [0.2, 1.52, 0.24]), pipe(0.024, C.dark, [-0.17, 1.82, -0.3], [-0.31, 1.76, -0.08], [-0.2, 1.44, 0.25]), pipe(0.03, C.cloth, [0.13, 1.5, 0.05], [0.2, 1.72, 0.06], [0.2, 1.74, -0.22]), pipe(0.03, C.cloth, [-0.13, 1.5, 0.05], [-0.2, 1.72, 0.06], [-0.2, 1.74, -0.22]),
    // Helmet with a wide dark visor and a thin stripe.
    smooth(shell(0.245, 0.255, 0.27, C.hull, 0, 2.01, -0.03)), shell(0.225, 0.18, 0.25, C.visor, 0, 2.02, 0.07), part(new T.TorusGeometry(0.2, 0.018, 8, 32).scale(1.08, 0.87, 1), [C.dark, 0, 2.02, 0.12]),
    ...[-1, 1].flatMap(s => [tube(0.062, 0.062, 0.05, 18, C.dark, s * 0.245, 2.01, -0.04, 0, 0, PI / 2), box(0.045, 0.05, 0.1, C.dark, s * 0.245, 2.1, 0.03), lit(box(0.035, 0.035, 0.02, C.lamp, s * 0.245, 2.1, 0.085), 4)])], [decal('@', 0.17, 0.26, [0, 1.49, -0.508], 0, PI, C.dark), decal('HELIX', 0.36, 0.085, [0, 1.29, -0.508], 0, PI, C.dark)], 0, true)));
  const leg = () => [
    sleeve([[0.1, -0.36], [0.135, -0.34], [0.155, -0.2], [0.16, -0.06], [0.12, 0.04], [0, 0.06]], C.cloth), sleeve([[0.09, -0.46], [0.122, -0.44], [0.13, -0.4], [0.122, -0.36], [0.09, -0.33]], C.suit), box(0.15, 0.14, 0.07, C.hull, 0, -0.4, 0.11), box(0.09, 0.02, 0.02, C.band, 0, -0.4, 0.15),
    sleeve([[0.1, -0.76], [0.135, -0.74], [0.142, -0.6], [0.125, -0.46], [0.09, -0.43]], C.cloth), sleeve([[0.12, -0.83], [0.145, -0.81], [0.145, -0.74], [0.12, -0.72]], C.dark), part(new RoundedBoxGeometry(0.22, 0.14, 0.38, 2, 0.055), [C.cloth, 0, -0.85, 0.05]), box(0.235, 0.05, 0.41, C.dark, 0, -0.925, 0.05)];
  const arm = () => [
    sleeve([[0.08, -0.3], [0.105, -0.28], [0.118, -0.14], [0.125, -0.02], [0.08, 0.06], [0, 0.08]], C.cloth), sleeve([[0.12, -0.22], [0.128, -0.21], [0.142, -0.04], [0.12, 0.05]], C.hull), box(0.03, 0.05, 0.08, accent, 0.13, -0.17, 0), box(0.03, 0.05, 0.08, accent, -0.13, -0.17, 0), sleeve([[0.07, -0.38], [0.097, -0.36], [0.1, -0.32], [0.07, -0.28]], C.suit),
    sleeve([[0.08, -0.6], [0.104, -0.58], [0.108, -0.46], [0.095, -0.37], [0.07, -0.35]], C.cloth), sleeve([[0.08, -0.65], [0.1, -0.64], [0.1, -0.59], [0.08, -0.58]], C.metal), limbShape(0.068, 0.07, C.suit, 0, -0.71, 0.01)];
  const legs = [limb(-0.16, 0.95, ...leg()), limb(0.16, 0.95, ...leg())];
  const arms = [limb(-0.38, 1.62, ...arm()), limb(0.38, 1.62, ...arm(), box(0.12, 0.16, 0.66, C.dark, 0, -0.76, 0.26), box(0.13, 0.05, 0.3, C.hull, 0, -0.68, 0.2), tube(0.035, 0.05, 0.3, 12, C.metal, 0, -0.76, 0.7, PI / 2), lit(tube(0.038, 0.038, 0.03, 12, C.cutter, 0, -0.76, 0.86, PI / 2), 2.5))];
  return { group, legs, arms };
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
  return merge({
    iron: () => [base(1.1, a, 0, 0.45, 0), base(0.8, b, 1, 0.3, 0.5), base(0.6, a, -0.8, 0.2, 0.6), hot(crystal(0.2, 0.9, d, 0.3, 1.1, 0.4, 0.3, 0, -0.2)), dim(crystal(0.24, 0.8, c, -0.5, 0.8, 0.5, 0.5, 0, 0.5)), hot(crystal(0.16, 0.7, d, 1.1, 0.7, 0.8, 0.6, 0, -0.4)), dim(crystal(0.2, 0.7, c, 0.6, 0.9, -0.3, -0.4, 0, -0.5))],
    silica: () => [base(0.8, a, 0, 0, 0), base(0.6, b, 0.7, 0, 0.2), dim(crystal(0.34, 2.5, c, 0, 0, 0, 0.1, 0, 0.1)), hot(crystal(0.16, 1.7, d, 0.35, 0.1, 0.35, 0.3, 0.4, -0.25)), dim(crystal(0.26, 1.8, c, 0.5, 0, 0.2, 0.2, 0, -0.5)), dim(crystal(0.24, 1.6, d, -0.4, 0, 0.3, 0.3, 0, 0.5)), dim(crystal(0.2, 1.3, c, 0.1, 0, -0.5, -0.5, 0, 0))],
    ice: () => [base(0.9, a, 0, -0.1, 0), as([0.1, 0.12, 0, 0.12], tube(1.7, 2, 0.3, 9, b, 0, 0.1, 0)), dim(crystal(0.6, 1.5, c, 0.3, 0, 0.1, 0.1, 0, -0.2)), hot(crystal(0.2, 1.1, d, -0.1, 0.1, 0.7, 0.4, 0, 0.1)), dim(crystal(0.42, 1.1, c, -0.7, 0, 0.4, 0, 0, 0.35)), dim(crystal(0.3, 0.8, d, 0.7, 0, -0.7, -0.4, 0, -0.3))],
    titan: () => [base(1, a, 0, 0.1, 0), base(0.7, b, 0.9, 0.1, 0.3), as([0.7, 0.25, 0, 0], crystal(0.55, 3.6, a, 0, 0, 0, 0.08, 0, 0.12)), as([0.7, 0.25, 0, 0], crystal(0.4, 2.4, b, 0.7, 0, 0.3, 0.1, 0, -0.35)), hot(crystal(0.17, 2.2, d, 0.2, 0.2, 0.55, 0.22, 0, -0.1)), dim(crystal(0.24, 1.5, c, -0.4, 0.1, 0.5, 0.4, 0, 0.4)), hot(crystal(0.12, 1.2, d, 0.9, 0.3, 0.7, 0.5, 0, -0.5))],
  }[kind]());
}
