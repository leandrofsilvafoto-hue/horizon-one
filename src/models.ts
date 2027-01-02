// Every model, built from simple shapes. Shapes here, colours in look.ts, surface detail in surfaces.ts.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawEmblem } from './helix.ts';
import { LOOK } from './look.ts';
import { kitMaterial } from './surfaces.ts';

const { sin, cos, min, hypot, PI } = Math;

export { buildingModel } from './structures.ts';

/* ---------- The kit ---------- */

export type Finish = [metal: number, rough: number, plating: number, shine: number];
export type Spot = [number, number, number];
export type Part = { shape: T.BufferGeometry; colour: string; at: Spot; turn: Spot; finish?: Finish; round?: number };
export type Rest = [colour: string, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number];
export const part = (shape: T.BufferGeometry, [colour, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0]: Rest): Part => ({ shape, colour, at: [x, y, z], turn: [rx, ry, rz] });

/** One block with cut edges, taken apart once: which corner of the block each point belongs to, and which way it is pushed out from there. */
const block = (() => { const b = new RoundedBoxGeometry(4, 4, 4, 1, 1), at = b.attributes.position.array, n = b.attributes.normal.array.slice(); return { side: at.map((v, i) => Math.sign(v - n[i])), round: n, crisp: toCreasedNormals(b, 0.3).attributes.normal.array }; })();
/** The same shape as RoundedBoxGeometry makes with one step, several times as fast. A single room has hundreds of them, and making them one by one froze the game for a moment. */
function cutBlock(w: number, h: number, d: number, r: number, crisp: boolean): T.BufferGeometry {
  const { side, round } = block, g = new T.BufferGeometry(), at = new Float32Array(side.length);
  r = min(r, w / 2, h / 2, d / 2);
  const half = [w / 2 - r, h / 2 - r, d / 2 - r];
  for (let i = 0; i < at.length; i++) at[i] = half[i % 3] * side[i] + r * round[i];
  g.setAttribute('position', new T.BufferAttribute(at, 3));
  g.setAttribute('normal', new T.BufferAttribute((crisp ? block.crisp : round).slice(), 3));
  return g;
}
/** A block with bevelled edges, so every edge catches the light. */
export const box = (w: number, h: number, d: number, ...r: Rest) => {
  const thin = min(w, h, d);
  return part(thin < 0.14 ? new T.BoxGeometry(w, h, d) : cutBlock(w, h, d, min(0.09, thin * 0.24), false), r);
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
export const housing = (w: number, h: number, d: number, r: number, ...rest: Rest): Part => part(cutBlock(w, h, d, r, true), rest);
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
function panelling(shape: T.BufferGeometry, round: number | undefined, out: Float32Array, o: number): void { // o: where to begin
  const a = shape.attributes.position.array, n = shape.attributes.normal.array, turns = round ? Math.max(1, Math.round(round * 2 * PI / 4)) * 4 / (2 * PI) : 0;
  for (let i = 0; i < a.length; i += 9) {
    const nx = Math.abs(n[i] + n[i + 3] + n[i + 6]), ny = Math.abs(n[i + 1] + n[i + 4] + n[i + 7]), nz = Math.abs(n[i + 2] + n[i + 5] + n[i + 8]);
    if (round && ny < 2.85) {
      const middle = Math.atan2(a[i] + a[i + 3] + a[i + 6], a[i + 2] + a[i + 5] + a[i + 8]);
      for (let k = i; k < i + 9; k += 3) {
        let angle = hypot(a[k], a[k + 2]) < 1e-4 ? middle : Math.atan2(a[k], a[k + 2]);
        if (angle - middle > PI) angle -= 2 * PI; else if (middle - angle > PI) angle += 2 * PI;
        out[o++] = angle * turns; out[o++] = a[k + 1];
      }
    } else for (let k = i; k < i + 9; k += 3) {
      const along = nx > ny && nx > nz; out[o++] = along ? a[k + 2] : a[k]; out[o++] = !along && ny > nz ? a[k + 2] : a[k + 1];
    }
  }
}

/** grime: darken towards the ground over this many metres. */
function merge(parts: Part[], grime = 0, small = false): T.BufferGeometry {
  const n3 = parts.reduce((n, p) => n + (p.shape.index ?? p.shape.attributes.position).count, 0) * 3;
  const places = new Float32Array(n3), normals = new Float32Array(n3), colours = new Float32Array(n3), finishes = new Float32Array(n3 / 3 * 4), panels = new Float32Array(n3 / 3 * 2);
  const colour = new T.Color(), m = new T.Matrix4();
  let o = 0;
  for (const p of parts) {
    const shape = p.shape.index ? p.shape.toNonIndexed() : p.shape.clone();
    panelling(shape, p.round, panels, o / 3 * 2);
    shape.applyMatrix4(m.makeRotationFromEuler(new T.Euler(...p.turn)).setPosition(...p.at));
    const a = shape.attributes.position.array, n = shape.attributes.normal.array, f = p.finish ?? FINISH[p.colour] ?? PAINT;
    colour.set(p.colour);
    places.set(a, o);
    normals.set(n, o);
    const plating = small && f[2] > 0 ? f[2] * 0.6 + 2 : f[2];
    for (let i = 0; i < a.length; i += 3, o += 3) {
      const k = grime && !f[3] ? 0.45 + 0.55 * min(1, Math.max(0, a[i + 1]) / grime) : 1;
      colours[o] = colour.r * k; colours[o + 1] = colour.g * k; colours[o + 2] = colour.b * k;
      const q = o / 3 * 4;
      finishes[q] = f[0]; finishes[q + 1] = f[1]; finishes[q + 2] = plating; finishes[q + 3] = f[3];
    }
    shape.dispose();
    p.shape.dispose();
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(places, 3));
  g.setAttribute('normal', new T.BufferAttribute(normals, 3));
  g.setAttribute('color', new T.BufferAttribute(colours, 3));
  g.setAttribute('panel', new T.BufferAttribute(panels, 2));
  g.setAttribute('finish', new T.BufferAttribute(finishes, 4));
  return g;
}
export const model = (parts: Part[], decals: Decal[] = [], grime = 0, small = false): Model => ({ solid: merge(parts, grime, small), decals });

/** Letters wear off, and sand covers them. */
const fades: T.Material['onBeforeCompile'] = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 wear; varying vec3 vWear;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = wear;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWear;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= 1. - .55 * smoothstep(.1, 1., vWear.x) - .4 * vWear.y;');
};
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
    found.onBeforeCompile = fades;
    decalMaterials.set(key, found);
  }
  return found;
}

/** Clear panes that only catch the light. */
export const glassMaterial = new T.MeshStandardMaterial({ color: LOOK.model.glass, roughness: 0.3, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false });
/** Sand lies on top of it, and soot sticks to it. */
glassMaterial.onBeforeCompile = s => {
  s.uniforms.sand = { value: new T.Color(LOOK.wear.sand) }; s.uniforms.soot = { value: new T.Color(LOOK.wear.soot) };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 wear; varying vec3 vWear, vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = wear; vSpot = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 sand, soot; varying vec3 vWear, vSpot;').replace('#include <color_fragment>', `#include <color_fragment>
    float up = abs(dot(normalize(vNormal), viewMatrix[1].xyz)), uneven = .5 + .5 * sin(vSpot.x * 2.1 + vWear.z * 9.) * sin(vSpot.z * 1.7 - vSpot.y), lies = vWear.y * (.25 + .7 * smoothstep(.15, .9, up + uneven * .3)), black = smoothstep(.4, 1., vWear.x) * uneven * .7;
    diffuseColor.rgb = mix(mix(diffuseColor.rgb, sand, min(1., vWear.y * 3.)), soot, black);
    diffuseColor.a = max(diffuseColor.a, max(lies, black));`);
};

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

/** Free a one-off group's shapes. Materials are shared and stay. */
export function discard(group: T.Object3D): void {
  group.removeFromParent();
  group.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
}
