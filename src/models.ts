// Every model, built from simple shapes. Shapes here, colours in look.ts.
import * as T from 'three';
import type { BuildingKind, DepositKind } from './data.ts';
import { LOOK } from './look.ts';

const { sin, cos, PI } = Math;

/* ---------- The kit ---------- */

type Part = { shape: T.BufferGeometry; colour: string; at: [number, number, number]; turn: [number, number, number]; lit?: boolean };
type Rest = [colour: string, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number];
const part = (shape: T.BufferGeometry, [colour, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0]: Rest): Part => ({ shape, colour, at: [x, y, z], turn: [rx, ry, rz] });
const box = (w: number, h: number, d: number, ...r: Rest) => part(new T.BoxGeometry(w, h, d), r);
const tube = (top: number, bottom: number, h: number, sides: number, ...r: Rest) => part(new T.CylinderGeometry(top, bottom, h, sides), r);
const ball = (radius: number, ...r: Rest) => part(new T.SphereGeometry(radius, 14, 10), r);
const rock = (radius: number, ...r: Rest) => part(new T.DodecahedronGeometry(radius), r);
/** Mark a part as shining by itself: windows and lamps. */
const lit = (p: Part): Part => ({ ...p, lit: true });

export type Decal = { text: string; colour: string; shape: T.BufferGeometry };
const decal = (text: string, w: number, h: number, at: [number, number, number], rx = 0, ry = 0, colour = LOOK.ui.ink): Decal => ({
  text, colour, shape: new T.PlaneGeometry(w, h).applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, 0)).setPosition(...at)),
});

/** One model: a solid mesh, a self-lit mesh, and stencilled numbers. */
export type Model = { solid: T.BufferGeometry | null; glow: T.BufferGeometry | null; decals: Decal[] };

function merge(parts: Part[]): T.BufferGeometry | null {
  if (!parts.length) return null;
  const places: number[] = [], colours: number[] = [], colour = new T.Color(), m = new T.Matrix4();
  for (const p of parts) {
    const shape = p.shape.index ? p.shape.toNonIndexed() : p.shape.clone();
    shape.applyMatrix4(m.makeRotationFromEuler(new T.Euler(...p.turn)).setPosition(...p.at));
    const a = shape.attributes.position.array;
    colour.set(p.colour);
    for (let i = 0; i < a.length; i += 3) { places.push(a[i], a[i + 1], a[i + 2]); colours.push(colour.r, colour.g, colour.b); }
    shape.dispose();
    p.shape.dispose();
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  g.computeVertexNormals();
  return g;
}
const model = (parts: Part[], decals: Decal[] = []): Model => ({ solid: merge(parts.filter(p => !p.lit)), glow: merge(parts.filter(p => p.lit)), decals });

/* ---------- Materials ---------- */

export const solidMaterial = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
export const glowMaterial = new T.MeshBasicMaterial({ vertexColors: true });
const decalMaterials = new Map<string, T.Material>();
export function decalMaterial(d: Decal): T.Material {
  const key = d.text + d.colour;
  let found = decalMaterials.get(key);
  if (!found) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = d.colour;
    x.font = '700 120px "Saira Condensed", sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(d.text, 128, 70);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    found = new T.MeshLambertMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    decalMaterials.set(key, found);
  }
  return found;
}

/** Put a model in the scene as ordinary meshes. For one-off things; buildings are instanced in buildings.ts. */
export function meshes(m: Model): T.Group {
  const g = new T.Group();
  if (m.solid) { const s = new T.Mesh(m.solid, solidMaterial); s.castShadow = s.receiveShadow = true; g.add(s); }
  if (m.glow) g.add(new T.Mesh(m.glow, glowMaterial));
  for (const d of m.decals) g.add(new T.Mesh(d.shape, decalMaterial(d)));
  return g;
}

/* ---------- Ships ---------- */

const C = LOOK.model;

export function shipModel(accent: string): Model {
  const p = [
    tube(1.7, 2.1, 9, 14, C.hull, 0, 7, 0), tube(0.25, 1.7, 3.2, 14, C.hull, 0, 13.1, 0), tube(1.74, 1.8, 1.1, 14, accent, 0, 10.6, 0),
    tube(2.12, 2.14, 0.7, 14, C.dark, 0, 3.4, 0), tube(1, 1.5, 1.3, 12, C.dark, 0, 2, 0), box(1.5, 2.2, 0.3, C.dark, 0, 4.8, 1.95),
    lit(box(0.9, 0.35, 0.1, C.window, 0, 8.6, 1.86)), lit(box(0.12, 0.12, 0.12, C.signal, 0, 14.8, 0))];
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + PI / 4, x = sin(a), z = cos(a);
    p.push(tube(0.16, 0.22, 5, 6, C.frame, x * 2.9, 2.3, z * 2.9, -z * 0.62, 0, x * 0.62), tube(0.75, 0.85, 0.25, 8, C.dark, x * 4.3, 0.15, z * 4.3), box(0.2, 3, 1.2, accent, x * 2.2, 5.2, z * 2.2, 0, a, 0));
  }
  for (let i = 0; i < 6; i++) p.push(box(1.3, 0.1, 0.25, C.frame, 0, 0.5 + i * 0.62, 3.6 - i * 0.27));
  return model(p, [decal('01', 2.4, 1.2, [0, 7.2, 1.99])]);
}

export function wreckModel(): Model {
  return model([
    tube(4, 4.3, 3, 12, C.wreck, 0, 0.6, 0, 0.32, 0, 0.2), tube(2.9, 4, 1, 12, C.wreckDark, -0.4, 2.5, 0.6, 0.32, 0, 0.2), box(5, 0.15, 2.6, C.dark, 6, 0.6, -3, 0.5, 0.4, 0.3),
    tube(0.12, 0.12, 5, 6, C.wreckDark, -5, 1.8, 3, 0.3, 0, 0.5), box(1.2, 1, 1, C.wreck, 3.6, 0.4, 4), box(0.9, 0.7, 0.7, C.wreckDark, 5, 0.3, 3), lit(box(0.7, 0.4, 0.1, C.statusOk, 3.6, 0.6, 4.52)),
  ], [decal('00', 3, 1.5, [0, 1.6, 4.15], 0.27)]);
}

/* ---------- Buildings ---------- */

export const buildingModel: Record<BuildingKind, (accent: string) => Model> = {
  solar() {
    const p = [tube(0.18, 0.25, 2, 8, C.dark, 0, 1, 0), box(6.2, 0.12, 2.9, C.dark, 0, 2.1, 0, 0.5)];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) p.push(box(1.38, 0.06, 1.28, (j + i) & 1 ? C.panelA : C.panelB, -2.25 + i * 1.5, 2.2 + (j ? -0.33 : 0.33), j ? 0.68 : -0.6, 0.5));
    p.push(box(1.2, 0.5, 1, C.metal, 0, 0.25, 0));
    return model(p);
  },
  battery(accent) {
    const p = [box(3.4, 0.3, 2.4, C.dark, 0, 0.15, 0)];
    for (let i = 0; i < 3; i++) { const x = -1.05 + i * 1.05; p.push(box(0.85, 1.9, 1.7, C.hull, x, 1.2, 0), box(0.87, 0.3, 1.72, accent, x, 1.8, 0), lit(box(0.4, 0.1, 0.05, C.statusOk, x, 1.3, 0.87))); }
    return model(p);
  },
  oxygen(accent) {
    const p = [tube(2.9, 3.1, 0.4, 10, C.dark, 0, 0.2, 0), box(2, 1.7, 2.2, C.hull, -1.3, 1.2, 0.2), box(2.05, 0.35, 2.25, accent, -1.3, 1.7, 0.2), tube(0.16, 0.16, 3.2, 6, C.frame, 0.3, 2.9, -1.6), lit(box(0.8, 0.3, 0.06, C.airGlow, -1.3, 1.1, 1.32))];
    for (const z of [-0.8, 1]) p.push(tube(0.75, 0.75, 2.6, 12, C.hull, 1.3, 1.9, z), ball(0.75, C.hull, 1.3, 3.2, z), tube(0.77, 0.77, 0.3, 12, C.ice, 1.3, 2.4, z));
    return model(p);
  },
  habitat(accent) {
    const p = [
      tube(4.4, 4.7, 0.5, 12, C.dark, 0, 0.5, 0), tube(4, 4.3, 2.9, 12, C.hull, 0, 2.2, 0), tube(2.9, 4, 1.1, 12, C.metal, 0, 4.2, 0), tube(4.12, 4.18, 0.45, 12, accent, 0, 3.3, 0),
      box(1.9, 2.3, 2, C.frame, 0, 1.5, 4.4), box(1.3, 1.8, 0.1, C.dark, 0, 1.4, 5.43), tube(0.05, 0.05, 2.4, 5, C.dark, 1.4, 5.8, 0), tube(0.9, 0.2, 0.4, 10, C.hull, -1, 5.1, 0, 0.5, 0, 0.3), lit(box(0.9, 0.1, 0.1, C.window, 0, 2.5, 5.46))];
    for (let i = 1; i < 6; i++) { const a = i * PI / 3; p.push(lit(box(1.4, 0.6, 0.12, C.window, sin(a) * 4.05, 2.2, cos(a) * 4.05, 0, a, 0))); }
    for (let i = 0; i < 6; i++) { const a = i * PI / 3 + 0.5; p.push(box(0.4, 0.7, 0.4, C.dark, sin(a) * 4.3, 0.3, cos(a) * 4.3)); }
    return model(p);
  },
  workshop(accent) {
    return model([
      box(7, 0.3, 6, C.dark, 0, 0.15, 0), box(6.4, 2.8, 4.6, C.hull, 0, 1.7, -0.4), box(6.8, 0.35, 5.2, accent, 0, 3.3, -0.4, 0.06), box(3, 2.1, 0.1, C.dark, -1, 1.35, 1.92), box(1, 0.9, 0.9, C.frame, 2, 0.75, 2.4),
      box(2, 0.8, 0.8, C.metal, -1.2, 0.7, 2.6), tube(0.2, 0.2, 1.6, 6, C.dark, 2.2, 4.1, -1.4), box(1.6, 0.5, 1.2, C.frame, -1.6, 3.8, -1), lit(box(2.6, 0.12, 0.06, C.window, -1, 2.5, 1.96))]);
  },
  depot(accent) {
    const p = [
      box(10.4, 0.3, 9.4, C.dark, 0, 0.15, 0), box(0.6, 4.4, 8.6, C.hull, -4.6, 2.4, 0), box(0.6, 4.4, 8.6, C.hull, 4.6, 2.4, 0), box(9.8, 4.4, 0.5, C.metal, 0, 2.4, -4.1), box(10.6, 0.5, 9, C.hull, 0, 4.8, 0),
      box(10.7, 0.55, 1, accent, 0, 4.8, 4.1), box(1.6, 0.8, 1, C.frame, -3.4, 0.7, -3), lit(box(6, 0.12, 0.2, C.window, 0, 4.5, 3)), lit(box(6, 0.12, 0.2, C.window, 0, 4.5, -1))];
    for (let i = 0; i < 5; i++) p.push(box(0.9, 0.03, 0.4, accent, -3.2 + i * 1.6, 0.32, 4.3, 0, 0.5, 0));
    return model(p, [decal('07', 3, 1.5, [4.92, 2.5, 0], 0, PI / 2)]);
  },
  pad(accent) {
    const p = [tube(7.6, 8, 0.5, 24, C.dark, 0, 0.25, 0), tube(6.4, 6.4, 0.06, 24, C.frame, 0, 0.53, 0), tube(5.9, 5.9, 0.07, 24, C.dark, 0, 0.54, 0), box(0.8, 0.06, 5, C.hull, -1.5, 0.58, 0), box(0.8, 0.06, 5, C.hull, 1.5, 0.58, 0), box(2.4, 0.06, 0.8, C.hull, 0, 0.58, 0)];
    for (let i = 0; i < 8; i++) { const a = i * PI / 4, x = sin(a) * 7.3, z = cos(a) * 7.3; p.push(box(0.5, 0.5, 0.5, accent, x, 0.7, z), lit(box(0.3, 0.15, 0.3, C.lamp, x, 1, z))); }
    return model(p);
  },
};

/* ---------- Rover and commander ---------- */

export type RoverMesh = { group: T.Group; wheels: T.Mesh[]; arm: T.Group; rack: T.Group };
export function makeRover(accent: string): RoverMesh {
  const group = new T.Group();
  group.add(meshes(model([
    box(2.5, 0.5, 5.6, C.dark, 0, 1.15, 0), box(2.7, 1.25, 2.5, accent, 0, 2, 1.2), box(2.3, 0.9, 0.9, accent, 0, 1.75, 2.7, -0.35), box(2.72, 0.55, 1.7, C.dark, 0, 2.35, 1.5), box(2.6, 0.18, 2.6, C.hull, 0, 2.72, 1.1),
    box(2.5, 0.8, 2.4, accent, 0, 1.7, -1.5), box(2.1, 0.1, 2, C.dark, 0, 2.12, -1.5), tube(0.04, 0.04, 1.6, 4, C.dark, 1, 3.5, 0.1), lit(box(0.5, 0.2, 0.1, C.lamp, -0.8, 1.6, 3.12)), lit(box(0.5, 0.2, 0.1, C.lamp, 0.8, 1.6, 3.12)),
  ], [-1, 1].map(s => decal('01', 1.2, 0.6, [s * 1.27, 1.72, -1.5], 0, s * PI / 2, C.hull)))));
  const wheel = merge([tube(0.72, 0.72, 0.6, 14, C.dark, 0, 0, 0, 0, 0, PI / 2), tube(0.36, 0.36, 0.64, 8, accent, 0, 0, 0, 0, 0, PI / 2), box(0.62, 1.52, 0.2, C.tyre), box(0.62, 0.2, 1.52, C.tyre)])!;
  const wheels: T.Mesh[] = [];
  for (const x of [-1.45, 1.45]) for (const z of [-2, 0, 2]) {
    const w = new T.Mesh(wheel, solidMaterial);
    w.castShadow = true;
    w.position.set(x, 0.72, z);
    group.add(w);
    wheels.push(w);
  }
  const arm = meshes(model([box(0.35, 0.35, 2.2, C.metal, 0, 2.2, 3.4, 0.5), tube(0.5, 0.08, 1.4, 8, C.drill, 0, 1.25, 4.6, 0.5), tube(0.55, 0.55, 0.3, 8, C.dark, 0, 1.95, 4.25, 0.5)]));
  const rack = meshes(model([box(2.7, 0.12, 2.6, C.frame, 0, 2.3, -1.6), box(1.1, 0.9, 1.1, C.hull, -0.65, 2.8, -1.1), box(1.1, 0.9, 1.1, accent, 0.65, 2.8, -2.1), box(1.1, 0.7, 1.1, C.metal, 0.65, 2.7, -0.9)]));
  group.add(arm, rack);
  group.rotation.order = 'YXZ';
  return { group, wheels, arm, rack };
}

export type ManMesh = { group: T.Group; legs: T.Group[]; arms: T.Group[] };
export function makeMan(accent: string): ManMesh {
  const group = new T.Group();
  const limb = (x: number, y: number, ...p: Part[]) => { const m = meshes(model(p)); m.position.set(x, y, 0); group.add(m); return m; };
  group.add(meshes(model([
    box(0.78, 0.85, 0.5, C.hull, 0, 1.35, 0), box(0.8, 0.2, 0.52, C.dark, 0, 0.98, 0), box(0.34, 0.34, 0.08, accent, 0, 1.42, 0.27), box(0.66, 0.85, 0.34, accent, 0, 1.42, -0.4), tube(0.1, 0.1, 0.7, 6, C.dark, 0.2, 1.6, -0.6),
    ball(0.36, C.hull, 0, 2.08, 0), ball(0.3, C.visor, 0, 2.09, 0.13), lit(box(0.12, 0.07, 0.05, C.lamp, 0.3, 2.3, 0.2))])));
  const leg = () => [box(0.3, 0.62, 0.34, C.hull, 0, -0.32, 0), box(0.34, 0.26, 0.46, C.dark, 0, -0.8, 0.05), box(0.32, 0.12, 0.36, accent, 0, -0.45, 0)];
  const arm = () => [box(0.24, 0.72, 0.28, C.hull, 0, -0.34, 0), box(0.26, 0.14, 0.3, accent, 0, -0.1, 0), box(0.24, 0.18, 0.26, C.dark, 0, -0.76, 0)];
  const legs = [limb(-0.21, 0.95, ...leg()), limb(0.21, 0.95, ...leg())];
  const arms = [limb(-0.52, 1.7, ...arm()), limb(0.52, 1.7, ...arm(), box(0.16, 0.16, 0.8, C.frame, 0, -0.76, 0.35), lit(box(0.1, 0.1, 0.12, C.cutter, 0, -0.76, 0.8)))];
  return { group, legs, arms };
}

/** Free a one-off group's shapes. Materials are shared and stay. */
export function discard(group: T.Object3D): void {
  group.removeFromParent();
  group.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
}

/* ---------- Scenery ---------- */

export const rockShape = () => merge([rock(1, LOOK.rock[0]), rock(0.6, LOOK.rock[1], 0.9, -0.3, 0.4)])!;

export function depositShape(kind: DepositKind): T.BufferGeometry {
  const [a, b, c, d] = LOOK.deposit[kind];
  return merge({
    iron: () => [rock(1.1, a, 0, 0.5, 0), rock(0.8, b, 1, 0.3, 0.5), rock(0.45, c, 0.3, 1.3, 0.5), rock(0.38, d, -0.7, 0.8, 0.6), rock(0.32, c, 1.2, 0.95, 0.7)],
    silica: () => [tube(0.02, 0.42, 2.5, 5, a, 0, 1.1, 0, 0.1, 0, 0.1), tube(0.02, 0.34, 1.7, 5, b, 0.6, 0.7, 0.2, 0.2, 0, -0.45), tube(0.02, 0.3, 1.5, 5, c, -0.55, 0.6, 0.3, 0.3, 0, 0.5), tube(0.02, 0.28, 1.2, 5, d, 0.1, 0.5, -0.6, -0.5)],
    ice: () => [tube(1.7, 2, 0.35, 7, a, 0, 0.15, 0), tube(0.5, 0.8, 1, 6, b, 0.3, 0.6, 0.1, 0.1, 0, 0.2), tube(0.35, 0.6, 0.7, 6, c, -0.7, 0.5, 0.4, 0, 0, -0.2), rock(0.4, d, 0.6, 0.4, -0.8)],
    titan: () => [tube(0.1, 0.8, 3.6, 5, a, 0, 1.6, 0, 0.08, 0, 0.12), tube(0.08, 0.55, 2.4, 5, b, 0.9, 1, 0.3, 0.1, 0, -0.35), rock(0.42, c, 0.1, 1.5, 0.5), rock(0.34, d, 0.7, 1.1, 0.6), rock(0.3, c, -0.4, 0.7, 0.6)],
  }[kind]())!;
}
