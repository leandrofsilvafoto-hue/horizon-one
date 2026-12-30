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

/** A plate or housing with a crisp cut edge of width r. */
const housing = (w: number, h: number, d: number, r: number, ...rest: Rest): Part => part(toCreasedNormals(new RoundedBoxGeometry(w, h, d, 1, r), 0.3), rest);
/** An arched shell lying along z: half as wide as a, b high, t thick, d long. from and to pick part of the arch, 0 and 1 being its feet. */
function arch(a: number, b: number, t: number, d: number, [colour, x, y, z, rx, ry, rz]: Rest, from = 0, to = 1, soft = 0.07): Part {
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
const bent = (text: string, w: number, h: number, radius: number, at: Spot, ry: number, lean = 0, colour = LOOK.model.dark): Decal => {
  const d = decal(text, w, h, [0, 0, 0], 0, 0, colour), g = new T.PlaneGeometry(w, h, 12, 1), p = g.attributes.position as T.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const k = p.getX(i) / radius; p.setXYZ(i, sin(k) * radius, p.getY(i), cos(k) * radius - radius); }
  g.computeVertexNormals();
  d.shape.dispose();
  d.shape = g.rotateX(lean).translate(0, 0, radius).rotateY(ry).translate(...at);
  return d;
};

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
  solar() {
    // A flower of twelve glass petals, tilted to the sun.
    const tilt = 0.52, high = 2.15, p = [
      turned([[0, 0], [1.15, 0], [1.1, 0.14], [0.62, 0.3], [0.34, 0.62], [0.2, 1.1], [0.17, high - 0.1], [0, high - 0.1]], 28, C.dark), ball(0.34, C.hull, 0, high - 0.12, 0),
      housing(0.95, 0.5, 0.7, 0.084, C.hull, 1.35, 0.26, -0.75), lit(box(0.3, 0.06, 0.05, C.statusOk, 1.35, 0.32, -0.4), 4), pipe(0.045, C.dark, [0.1, 0.5, -0.2], [0.55, 0.1, -0.7], [1.1, 0.22, -0.8])];
    const flat = (shape: T.Shape, depth: number, colour: string, up: number, turn: number, finish?: Finish): Part => {
      const g = new T.ExtrudeGeometry(shape, { depth, bevelSize: 0.03, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 6 }).rotateZ(turn).translate(0, 0, up).rotateX(tilt - PI / 2).translate(0, high, 0);
      return finish ? as(finish, part(g, [colour])) : part(g, [colour]);
    };
    const petal = (inner: number, outer: number, half: number) => {
      const o = new T.Shape(), s = (r: number, a: number): [number, number] => [sin(a) * r, cos(a) * r];
      o.moveTo(...s(inner, -half)); o.lineTo(...s(outer - 0.35, -half));
      o.bezierCurveTo(...s(outer, -half), ...s(outer + 0.05, -half * 0.5), ...s(outer + 0.06, 0));
      o.bezierCurveTo(...s(outer + 0.05, half * 0.5), ...s(outer, half), ...s(outer - 0.35, half));
      o.lineTo(...s(inner, half)); o.closePath();
      return o;
    };
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * PI * 2;
      p.push(flat(petal(0.5, 3.1, 0.236), 0.05, C.metal, 0.02, a), flat(petal(0.62, 3, 0.212), 0.03, C.solarCell, 0.08, a, [0.35, 0.34, 0, 0]));
    }
    const ringAt = (r: number, thick: number, up: number, colour: string) => part(new T.TorusGeometry(r, thick, 6, 48).translate(0, 0, up).rotateX(tilt - PI / 2).translate(0, high, 0), [colour]);
    p.push(ringAt(1.35, 0.022, 0.13, C.metal), ringAt(2.15, 0.022, 0.13, C.metal), part(new T.SphereGeometry(0.5, 24, 12).scale(1, 1, 0.45).translate(0, 0, 0.08).rotateX(tilt - PI / 2).translate(0, high, 0), [C.hull]), lit(ringAt(0.46, 0.03, 0.14, C.lamp), 1.6));
    return model(p, [], 0.5);
  },
  battery() {
    const p = [housing(3.9, 0.5, 2.5, 0.101, C.dark, 0, 0.16, 0), housing(3.2, 1.3, 0.7, 0.126, C.frame, 0, 0.95, -0.55)], decals: Decal[] = [];
    for (let i = 0; i < 3; i++) {
      const x = -1.14 + i * 1.14;
      p.push(turned([[0, 0.3], [0.5, 0.3], [0.53, 0.42], [0.53, 1.75], [0.49, 2.05], [0.36, 2.28], [0.16, 2.38], [0, 2.4]], 30, C.hull, x, 0, 0.1), tube(0.545, 0.545, 0.2, 30, C.band, x, 0.62, 0.1), tube(0.545, 0.545, 0.09, 30, C.band, x, 1.72, 0.1), pipe(0.05, C.metal, [x, 2.36, 0.1], [x, 2.5, -0.2], [x, 2, -0.62], [x, 1.4, -0.7]));
      for (let k = 0; k < 4; k++) p.push(lit(tube(0.538, 0.538, 0.05, 30, C.statusOk, x, 0.86 + k * 0.16, 0.1), [2.2, 1.4, 0.7, 0.25][k]));
      if (i === 1) decals.push(bent('@', 0.24, 0.36, 0.54, [x, 1.53, 0.1], 0));
    }
    return model(p, decals, 0.8);
  },
  oxygen() {
    const p = [
      turned([[0, 0], [3.1, 0], [3.06, 0.2], [2.86, 0.38], [0, 0.4]], 48, C.dark), turned([[2.62, 0.395], [2.62, 0.42], [2.54, 0.42], [2.54, 0.395]], 48, C.metal),
      // The compressor, under a round cowl.
      turned([[0, 0.4], [1.3, 0.4], [1.34, 0.55], [1.3, 1.35], [1.16, 1.8], [0.82, 2.14], [0.5, 2.24], [0, 2.26]], 44, C.hull, -1.15, 0, 0.15), tube(1.355, 1.355, 0.14, 44, C.band, -1.15, 0.72, 0.15), lit(tube(1.33, 1.34, 0.07, 44, C.airGlow, -1.15, 1.3, 0.15), 2.4),
      tube(0.42, 0.5, 0.2, 24, C.dark, -1.15, 2.3, 0.15), hoop(0.38, 0.05, C.metal, -1.15, 2.41, 0.15), ...around(8, (a, x, z) => [as([0.7, 0.4, 0, 0], box(0.05, 0.05, 0.3, C.metal, -1.15 + x * 0.2, 2.41, 0.15 + z * 0.2, 0, a, 0))]),
      tube(0.1, 0.16, 3.2, 14, C.frame, 0.1, 2.1, -1.8), lit(tube(0.15, 0.15, 0.12, 14, C.airGlow, 0.1, 3.65, -1.8), 4)];
    for (const z of [-0.85, 1.05]) p.push(
      turned([[0, 0.6], [0.5, 0.66], [0.78, 0.95], [0.8, 1.1], [0.8, 2.75], [0.74, 3.12], [0.52, 3.46], [0.25, 3.62], [0, 3.66]], 36, C.hull, 1.35, 0, z), hoop(0.81, 0.045, C.frame, 1.35, 1.25, z), hoop(0.81, 0.045, C.frame, 1.35, 2.7, z),
      lit(tube(0.812, 0.812, 0.09, 36, C.airGlow, 1.35, 2.2, z), 1.8), ...around(4, (_a, x, k) => [limbShape(0.06, 0.5, C.frame, 1.35 + x * 0.6, 0.6, z + k * 0.6)], 0.8), pipe(0.085, C.metal, [1.35, 3.6, z], [0.9, 3.95, z * 0.8], [0, 3.5, z * 0.4], [-0.7, 2.7, 0.1], [-1.1, 2.3, 0.15]));
    return model(p, [bent('@HELIX', 1.5, 0.4, 1.35, [-1.15, 0.99, 0.15], -PI / 2), bent('@HELIX', 1.5, 0.4, 1.35, [-1.15, 0.99, 0.15], 0.2), ...[-0.85, 1.05].map(z => bent('O2', 0.66, 0.42, 0.81, [1.35, 1.7, z], PI / 2)), bent('O2', 0.66, 0.42, 0.81, [1.35, 1.7, 1.05], 0)], 1);
  },
  habitat() {
    const p = [
      turned([[0, 0.35], [4.55, 0.35], [4.7, 0.5], [4.55, 0.85], [4.2, 0.9], [4.25, 1], [4.15, 1.75], [4, 1.85], [4, 2.65], [4.1, 2.75], [3.95, 3.35], [3.2, 4.2], [2.1, 4.65], [1.9, 4.6], [1.9, 4.75], [0, 4.85]], 48, C.hull),
      turned([[4.02, 1.86], [4.05, 1.9], [4.05, 2.6], [4.02, 2.64]], 48, C.dark), turned([[4.06, 2.95], [4.1, 3], [4.02, 3.28], [3.96, 3.3]], 48, C.band), turned([[1.62, 4.7], [1.6, 4.88], [1.3, 4.98], [0, 5.06]], 40, C.hull), lit(turned([[1.72, 4.72], [1.74, 4.78], [1.6, 4.86], [1.56, 4.84]], 40, C.window), 2.6),
      // Airlock.
      arch(1.2, 2.7, 9, 2, [C.hull, 0, 0.3, 4.35], 0, 1, 0.12), arch(1.26, 2.77, 0.2, 0.3, [C.band, 0, 0.3, 5.05]), box(1.5, 1.95, 0.16, C.dark, 0, 1.4, 5.33), box(0.62, 1.75, 0.08, C.frame, -0.34, 1.35, 5.42), box(0.62, 1.75, 0.08, C.frame, 0.34, 1.35, 5.42), lit(box(1.3, 0.1, 0.1, C.window, 0, 2.48, 5.42), 5), lit(box(0.05, 1.6, 0.06, C.window, 0, 1.35, 5.44), 2), box(1.8, 0.22, 0.7, C.dark, 0, 0.25, 5.2),
      // Mast and dish.
      tube(0.05, 0.07, 1.6, 8, C.frame, 2.2, 5, -1.2), lit(ball(0.07, C.signal, 2.2, 5.85, -1.2), 6), turned([[0.08, 0], [0.5, 0.12], [0.85, 0.4], [0.8, 0.41], [0.06, 0.06]], 28, C.metal, -1.9, 4.95, -1.6, 0.5, 0, 0.4), tube(0.06, 0.08, 0.7, 8, C.frame, -1.9, 4.6, -1.6)];
    p.push(...around(16, (a, x, z, i) => i > 0 && i < 15 ? [lit(box(0.95, 0.4, 0.1, C.window, x * 4.03, 2.25, z * 4.03, 0, a, 0), i % 5 === 2 ? 0.25 : 2.3)] : []));
    p.push(...around(8, (a, x, z) => [box(0.22, 2.2, 0.35, C.frame, x * 4.12, 1.9, z * 4.12, 0, a, 0), tube(0.34, 0.42, 0.45, 14, C.dark, x * 4.3, 0.2, z * 4.3)], PI / 8));
    return model(p, [...[-1, 1].map(s => decal('HELIX', 1.3, 0.34, [s * 1.215, 1.3, 4.3], 0, s * PI / 2, C.dark)), decal('@', 0.9, 1.4, [0, 5.1, 0], -PI / 2, 0, C.dark), decal('HELIX', 0.9, 0.2, [0, 2.72, 5.37], 0, 0, C.dark)], 1.2);
  },
  workshop() {
    const w = -0.75, p = [
      housing(7.3, 0.5, 6, 0.101, C.dark, 0, 0.12, 0),
      // An arched hall, glazed at the front.
      arch(2.75, 3.15, 0.3, 4.7, [C.hull, w, 0.3, -0.25]), arch(2.6, 3, 9, 0.2, [C.frame, w, 0.3, -2.4]), arch(2.5, 2.9, 9, 0.1, [C.dark, w, 0.3, 1.72]), ...[-2.1, -0.25, 1.75].map(z => arch(2.82, 3.23, 0.2, 0.26, [C.band, w, 0.3, z])),
      lit(arch(2.1, 2.45, 9, 0.06, [C.window, w, 0.4, 1.8]), 0.65), arch(2.52, 2.92, 0.1, 0.1, [C.frame, w, 0.3, 1.84]), ...[-0.9, 0, 0.9].map(x => box(0.07, 2.4, 0.1, C.dark, w + x, 1.5, 1.86)), box(4.4, 0.08, 0.12, C.dark, w, 1.2, 1.86), lit(arch(2.46, 2.86, 0.06, 0.06, [C.window, w, 0.3, 2.02]), 3.4),
      lit(arch(2.77, 3.17, 0.1, 3.4, [C.lamp, w, 0.3, -0.25], 0.47, 0.53), 0.8),
      // A round store beside it, with a bench and tanks in front.
      turned([[0, 0.3], [1.35, 0.3], [1.38, 0.45], [1.36, 1.6], [1.2, 2.05], [0.85, 2.38], [0.4, 2.52], [0, 2.54]], 40, C.hull, 2.2, 0, -0.9), tube(1.395, 1.395, 0.16, 40, C.band, 2.2, 0.75, -0.9), lit(tube(1.375, 1.38, 0.08, 40, C.window, 2.2, 1.55, -0.9), 2), tube(0.2, 0.3, 1, 18, C.dark, 2.2, 2.9, -0.9), hoop(0.2, 0.04, C.metal, 2.2, 3.4, -0.9),
      housing(1.5, 0.7, 0.75, 0.067, C.frame, 2.35, 0.65, 1.7), lit(box(0.8, 0.04, 0.4, C.airGlow, 2.35, 1.01, 1.7), 1.2), limbShape(0.24, 0.7, C.metal, 1.1, 0.62, 2.45, 0, 0, PI / 2), limbShape(0.24, 0.7, C.hull, 1.1, 1.02, 2.5, 0, 0, PI / 2), pipe(0.09, C.metal, [1.1, 2.4, -1.6], [1.6, 2.9, -1.5], [2.1, 2.6, -1.1]), pipe(0.07, C.metal, [2.2, 0.5, 0.45], [2.5, 0.5, 0.9], [2.4, 0.8, 1.4])];
    return model(p, [decal('@HELIX', 3, 0.8, [w, 3.52, -1.2], -PI / 2, 0, C.dark), ...[-1, 1].map(s => decal('HELIX', 1.7, 0.44, [w + s * 2.79, 1.15, -1.15], s * 0, s * PI / 2, C.dark))], 1);
  },
  depot(accent) {
    const p = [
      housing(11, 0.56, 9.6, 0.109, C.dark, 0, 0.03, 0),
      // A long arched hangar, open at the front.
      arch(5.1, 4.75, 0.38, 8.2, [C.hull, 0, 0.28, -0.3]), arch(4.8, 4.45, 9, 0.24, [C.frame, 0, 0.28, -4.1]), ...[-4.15, -1.65, 0.95, 3.6].map(z => arch(5.2, 4.86, 0.24, 0.42, [C.band, 0, 0.28, z])),
      lit(arch(4.66, 4.32, 0.09, 0.12, [accent, 0, 0.28, 3.86]), 2.2), ...[0.36, 0.64].map(k => lit(arch(4.7, 4.36, 0.07, 7, [C.window, 0, 0.28, -0.3], k - 0.012, k + 0.012), 3.4)),
      arch(5.13, 4.78, 0.1, 6.6, [C.solarCell, 0, 0.28, -0.35], 0.27, 0.36), arch(5.13, 4.78, 0.1, 6.6, [C.solarCell, 0, 0.28, -0.35], 0.64, 0.73),
      lit(arch(4.1, 3.8, 9, 0.06, [C.window, 0, 0.5, -3.94]), 0.1),
      // Inside: stores, a console and a hoist.
      housing(1.7, 1, 1.1, 0.067, C.frame, -3, 0.8, -3), housing(1.2, 1.6, 0.8, 0.084, C.hull, 3, 1.1, -3.3), lit(box(0.8, 0.4, 0.06, C.airGlow, 3, 1.4, -2.88), 2), limbShape(0.38, 0.6, C.metal, 1.6, 1, -3.3), limbShape(0.38, 0.6, C.hull, 0.7, 1, -3.4),
      tube(0.08, 0.08, 7.6, 12, C.metal, 0, 3.75, 1, 0, 0, PI / 2), ball(0.3, C.band, 1.4, 3.7, 1), pipe(0.035, C.dark, [1.4, 3.6, 1], [1.4, 3.2, 1], [1.4, 2.7, 1])];
    for (let i = 0; i < 7; i++) p.push(box(0.75, 0.03, 0.35, i % 2 ? C.frame : accent, -3.6 + i * 1.2, 0.32, 4.35, 0, 0.5, 0));
    return model(p, [decal('@HELIX', 4.4, 1.15, [0, 5.09, -0.35], -PI / 2, 0, C.dark), ...[-1, 1].map(s => decal('HELIX', 1.7, 0.46, [s * 5.12, 1.5, -0.35], 0, s * PI / 2, C.dark))], 1.1);
  },
  // Plain stand-ins until these three have their own shapes.
  foundry: () => model([housing(10, 0.5, 9, 0.1, C.dark, 0, 0.15, 0), housing(8.4, 4, 6.4, 0.12, C.hull, 0, 2.3, 0), tube(0.7, 0.9, 5, 24, C.band, 2.4, 4.6, -1.4), tube(0.7, 0.9, 4.2, 24, C.band, 0, 4.4, -1.4), lit(box(3, 1.8, 0.2, C.signal, 0, 1.5, 3.2), 2)]),
  hydro: () => model([housing(12.4, 0.5, 9.4, 0.1, C.dark, 0, 0.15, 0), arch(4.2, 4.2, 0.3, 11, [C.hull, 0, 0.3, 0]), lit(arch(4.24, 4.24, 0.1, 9, [C.statusOk, 0, 0.3, 0], 0.2, 0.8), 0.5)]),
  comms: () => model([tube(4.6, 4.8, 0.5, 40, C.dark, 0, 0.2, 0), housing(4, 2.2, 3, 0.1, C.hull, 0, 1.4, 1), tube(0.12, 0.45, 13, 12, C.frame, 0, 7, -1), lit(ball(0.2, C.signal, 0, 13.7, -1), 6), turned([[0.1, 0], [1, 0.25], [1.7, 0.8], [1.6, 0.85], [0.1, 0.1]], 28, C.hull, 0, 9, -0.5, 1.2, 0, 0)]),
  spaceport: accent => model([turned([[0, 0], [15, 0], [14.9, 0.25], [14.4, 0.48], [0, 0.5]], 72, C.dark), turned([[12.5, 0.49], [12.5, 0.53], [12.1, 0.53], [12.1, 0.49]], 72, accent), housing(3, 8, 3, 0.1, C.hull, -11, 4.5, -7)]),
  pad(accent) {
    const p = [
      turned([[0, 0], [8, 0], [7.95, 0.2], [7.5, 0.48], [0, 0.5]], 64, C.dark), turned([[6.9, 0.49], [6.9, 0.53], [6.6, 0.53], [6.6, 0.49]], 64, C.metal), turned([[4.4, 0.49], [4.4, 0.52], [4.25, 0.52], [4.25, 0.49]], 64, accent),
      box(0.6, 0.05, 4.4, C.hull, -1.4, 0.52, 0), box(0.6, 0.05, 4.4, C.hull, 1.4, 0.52, 0), box(2.3, 0.05, 0.6, C.hull, 0, 0.52, 0)];
    p.push(...around(24, (a, x, z, i) => [i % 3 ? lit(box(0.32, 0.06, 0.12, accent, x * 5.7, 0.53, z * 5.7, 0, a, 0), 2.6) : box(0.5, 0.03, 1.1, C.hull, x * 5.7, 0.52, z * 5.7, 0, a, 0)]));
    p.push(...around(8, (a, x, z) => [box(0.6, 0.45, 0.5, C.frame, x * 7.35, 0.65, z * 7.35, 0, a, 0), lit(box(0.36, 0.16, 0.3, C.lamp, x * 7.3, 0.95, z * 7.3, 0, a, 0), 4.5)], PI / 8));
    return model(p, [], 0.4);
  },
};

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
    tube(0.03, 0.04, 1.7, 6, C.dark, 0.95, 4.05, 0.6), lit(ball(0.05, C.signal, 0.95, 4.92, 0.6), 5),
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
