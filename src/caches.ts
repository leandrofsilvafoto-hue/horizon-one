// What HELIX left on Veyra looks like: supply landers that crashed, sealed depots, and the care package with its fall through the sky.
// Each is made when you come near it. Where they are and what is in them is in sites.ts.
import * as T from 'three';
import { eventNow } from './calendar.ts';
import type { Game } from './game.ts';
import { LOOK } from './look.ts';
import { clamp, distance, near as thisSide, smooth, type Point } from './maths.ts';
import { as, box, decal, decalMaterial, hoop, housing, lit, meshes, model, part, pipe, tube, turned, type Decal, type Finish, type Part, type Spot } from './models.ts';
import { groundAt } from './planet.ts';
import { DROP, dropDown, isOpened, type CacheId } from './salvage.ts';
import { SITES, siteOf, type SiteId } from './sites.ts';
import { strut } from './structures.ts';
import { softSpot } from './surfaces.ts';
import { kickDust, scene, smoke } from './world.ts';

const { sin, cos, PI, max } = Math, C = LOOK.model, A = LOOK.armour;
type Level = (x: number, z: number) => number;
/** lid: what moves when it opens. hinge: where it turns, and how far. lamp: what blinks until then. beam: how high its light stands over it. */
type Shape = { parts: Part[]; decals: Decal[]; lid: { parts: Part[]; decals: Decal[]; hinge: Spot; turn: [x: number, z: number] }; lamp: Spot; face: number; beam: number };
const chance = (i: number, k: number) => { const v = sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
const ROCK: Finish = [0, 0.85, 4, 0], FOIL: Finish = [0.9, 0.28, 0, 0], BLACK: Finish = [0, 1, 0, 0.011], BURNT: Finish = [0.2, 0.9, 3, 0];
const scattered = (level: Level, n: number, from: number, to: number, size: number, seed: number): Part[] => Array.from({ length: n }, (_, i) => {
  const a = chance(i, seed) * 2 * PI, r = from + (to - from) * chance(i, seed + 1), x = sin(a) * r, z = cos(a) * r, s = size * (0.35 + chance(i, seed + 2));
  return as(ROCK, part(new T.IcosahedronGeometry(s, 0).scale(1, 0.6, 1.3), ['#565c63', x, level(x, z) + s * 0.12, z, i, i * 2, i * 3]));
});
/** What lies in an open one: boxes, bottles and something wrapped in foil. */
const goods = (x: number, y: number, z: number, wide: number, deep: number): Part[] => [
  housing(wide * 0.42, 0.22, deep * 0.6, 0.02, C.cloth, x - wide * 0.24, y, z), housing(wide * 0.3, 0.3, deep * 0.5, 0.02, C.metal, x + wide * 0.16, y, z + deep * 0.05), box(wide * 0.3, 0.03, deep * 0.52, A.mark, x + wide * 0.16, y + 0.16, z + deep * 0.05),
  ...[0, 1, 2].map(i => tube(0.06, 0.06, 0.34, 10, i === 1 ? A.mark : C.hull, x + wide * 0.4, y + 0.04, z - deep * 0.25 + i * deep * 0.22)), as(FOIL, housing(wide * 0.3, 0.16, deep * 0.36, 0.05, A.gold, x - wide * 0.24, y + 0.18, z + 0.02, 0, 0.3, 0)),
];

/** A supply lander that flew into the ground: the drum lies tilted in its own furrow, one leg in the air, and its cargo hatch faces up and outwards. */
function landerShape(level: Level, id: SiteId, seed: number): Shape {
  const y = level(0, 0), tilt = 0.5, parts: Part[] = [], m = new T.Matrix4().makeRotationFromEuler(new T.Euler(0.12, 0, tilt)).setPosition(0, y + 1.15, 0), at = (x: number, h: number, z: number): Spot => new T.Vector3(x, h, z).applyMatrix4(m).toArray() as Spot;
  const lean = (p: Part): Part => { p.shape.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...p.turn)).setPosition(...p.at)).applyMatrix4(m); return { ...p, at: [0, 0, 0], turn: [0, 0, 0] }; };
  parts.push(...[
    turned([[0, -1.1], [1.35, -1.1], [1.75, -0.85], [1.8, -0.2], [1.72, -0.14], [1.72, 0.02], [1.8, 0.08], [1.8, 0.85], [1.5, 1.15], [0.7, 1.3], [0, 1.3]], 28, C.wreck),
    hoop(1.79, 0.07, C.wreckDark, 0, -0.06, 0), hoop(1.55, 0.05, A.mark, 0, 1.08, 0), tube(0.5, 0.62, 0.3, 20, C.wreckDark, 0, 1.4, 0),
    // Engine bells underneath, one of them torn off.
    ...[0, 1, 2].map(i => as(BURNT, turned([[0.16, 0.26], [0.2, 0.1], [0.36, -0.26], [0.33, -0.26], [0.15, 0.1]], 16, C.wreckDark, sin(i * 2.1) * 0.8, -1.3, cos(i * 2.1) * 0.8))),
    // Tanks set into its side.
    ...[0.9, 2.2, 4.2].map(a => tube(0.28, 0.28, 0.9, 14, C.metal, sin(a) * 1.74, 0.42, cos(a) * 1.74)), ...[0.9, 2.2, 4.2].map(a => hoop(0.29, 0.025, C.wreckDark, sin(a) * 1.74, 0.42, cos(a) * 1.74)),
    // Legs: two of four still stand out.
    ...[0.6, 3.6].flatMap(a => [strut([sin(a) * 1.6, -0.5, cos(a) * 1.6], [sin(a) * 2.9, -1.5, cos(a) * 2.9], 0.09, C.wreckDark, 8), strut([sin(a) * 1.7, 0.2, cos(a) * 1.7], [sin(a) * 2.6, -1.25, cos(a) * 2.6], 0.05, C.metal), tube(0.36, 0.3, 0.1, 14, C.wreck, sin(a) * 2.9, -1.52, cos(a) * 2.9)]),
    // The open hatch: dark inside.
    as(BLACK, part(new T.PlaneGeometry(1.24, 0.92), ['#020303', 0, 0.3, 1.815])), ...goods(0, 0.02, 1.66, 1.1, 0.4),
    box(1.44, 0.09, 0.14, C.wreckDark, 0, 0.82, 1.8), box(1.44, 0.09, 0.14, C.wreckDark, 0, -0.2, 1.8), box(0.09, 1.1, 0.14, C.wreckDark, 0.7, 0.3, 1.8), box(0.09, 1.1, 0.14, C.wreckDark, -0.7, 0.3, 1.8),
  ].map(lean));
  // The furrow it came down, with what fell off on the way.
  for (let i = 0; i < 30; i++) { const t = chance(i, seed), side = chance(i, seed + 3) < 0.5 ? -1 : 1, x = -1.6 - t * 7, z = side * (1.5 - t * 0.5) + (chance(i, seed + 4) - 0.5) * 0.7, s = 0.16 + chance(i, seed + 5) * 0.34; parts.push(as(ROCK, part(new T.IcosahedronGeometry(s, 0).scale(1.3, 0.55, 1), ['#4d5359', x, level(x, z) + s * 0.1, z, i, i * 2, i]))); }
  const bits: [number, number, number][] = [[-3.6, 2.6, 0.9], [-5.2, -1.4, 0.55], [3.6, 2.4, 0.5], [2.6, -3.2, 0.6]];
  for (const [i, [x, z, s]] of bits.entries()) parts.push(i % 2 ? box(1.5 * s, 0.05, 1.2 * s, C.wreck, x, level(x, z) + 0.12, z, 0.24, i * 2, 0.15) : housing(1.4 * s, 1 * s, 1.1 * s, 0.05, i ? C.wreckDark : C.wreck, x, level(x, z) + 0.3 * s, z, 0.2, i + 0.5, 0.18));
  parts.push(pipe(0.045, C.wreckDark, [1.4, y + 0.5, -1.4], [2.6, level(2.6, -2.2) + 0.5, -2.2], [3.1, level(3.1, -3) + 0.06, -3], [4.2, level(4.2, -2.6) + 0.06, -2.6]));
  // Its parachute drum, and the cloth that never opened.
  parts.push(as([0, 0.95, 0, 0], part(new T.SphereGeometry(1.1, 20, 8, 0, 2 * PI, 0, PI / 2).scale(1.5, 0.22, 0.9), ['#7c8186', -6.6, level(-6.6, 0.4) - 0.02, 0.4, 0, 0.4, 0])), as([0, 0.95, 0, 0], part(new T.SphereGeometry(0.8, 16, 8, 0, 2 * PI, 0, PI / 2).scale(1.6, 0.2, 0.7), [A.mark, -7.4, level(-7.4, 1) - 0.03, 1, 0, 1.2, 0])));
  const letters = (p: Decal): Decal => { p.shape.applyMatrix4(m); return p; };
  return {
    parts: [...parts, ...scattered(level, 12, 3.4, 6.5, 0.26, seed + 9)], face: 0.1, beam: 5,
    decals: [letters(decal(`@C-${id.slice(7).padStart(2, '0')}`, 1, 0.34, [1.28, 0.5, 1.31], 0, 0.78, C.dark))],
    lid: { parts: [housing(1.3, 0.96, 0.08, 0.03, C.wreck, 0, 0, 0), box(1, 0.1, 0.05, A.mark, 0, 0.3, 0.045), box(0.3, 0.12, 0.06, C.wreckDark, 0, -0.3, 0.05)], decals: [decal('@HELIX', 0.9, 0.24, [0, 0, 0.046], 0, 0, C.dark)], hinge: at(0, 0.3, 1.86), turn: [0, 0] }, lamp: at(0, 1.62, 0),
  };
}

/** A depot: a low vault, half sunk, with a heavy lid in two steps and four names on it. */
function depotShape(level: Level, id: SiteId, seed: number): Shape {
  const y = level(0, 0), old = C.wreck, dark = C.wreckDark, parts: Part[] = [housing(4.2, 0.5, 3, 0.1, '#5b6268', 0, y + 0.06, 0), housing(3.5, 0.95, 2.3, 0.09, old, 0, y + 0.55, 0), box(3.56, 0.1, 2.36, dark, 0, y + 0.42, 0)];
  for (const x of [-1.5, 1.5]) for (const z of [-0.95, 0.95]) parts.push(tube(0.2, 0.26, 1.2, 8, dark, x * 1.13, y + 0.5, z * 1.16), tube(0.11, 0.11, 0.1, 8, C.metal, x * 1.13, y + 1.14, z * 1.16));
  for (let i = -3; i <= 3; i++) parts.push(box(0.07, 0.62, 0.06, dark, i * 0.44, y + 0.66, 1.17));
  parts.push(as(BLACK, part(new T.PlaneGeometry(2.9, 1.7).rotateX(-PI / 2), ['#020303', 0, y + 1.035, 0])), ...goods(-0.5, y + 1.02, 0.1, 1.5, 0.9), ...goods(0.9, y + 0.98, -0.1, 1, 0.8),
    housing(0.62, 0.5, 0.24, 0.03, dark, 0, y + 0.66, 1.25), lit(box(0.24, 0.05, 0.02, C.signal, 0, y + 0.78, 1.38), 1.4), ...[0, 1, 2, 3, 4, 5].map(i => box(0.06, 0.05, 0.02, C.metal, -0.08 + i % 3 * 0.08, y + 0.64 - Math.floor(i / 3) * 0.08, 1.38)));
  // A marker post with a lamp, guyed, and empty crates of those who laid it.
  const px = 3.4, pz = 1.2, py = level(px, pz);
  parts.push(tube(0.3, 0.36, 0.16, 12, dark, px, py + 0.06, pz), strut([px, py, pz], [px + 0.14, py + 3.3, pz], 0.05, old, 8), box(0.5, 0.34, 0.05, old, px + 0.1, py + 2.4, pz, 0, 0, 0.04), ...[0, 2.1, 4.2].map(a => strut([px + 0.1, py + 2.2, pz], [px + sin(a) * 1.2, level(px + sin(a) * 1.2, pz + cos(a) * 1.2), pz + cos(a) * 1.2], 0.012, dark)));
  parts.push(housing(0.9, 0.55, 0.65, 0.04, dark, -3.1, level(-3.1, 1) + 0.22, 1, 0.05, 0.5, 0.08), housing(0.8, 0.5, 0.6, 0.04, old, -3.3, level(-3.3, -0.6) + 0.18, -0.6, 0.1, 1.1, 0.16));
  if (seed === 2) for (let i = 0; i < 4; i++) parts.push(as([0.9, 0.3, 0, 0], box(0.5 - i * 0.07, 0.025, 0.02, '#a7aeb2', 0.55 + i * 0.05, y + 0.95 - i * 0.14, 1.185, 0, 0, 0.5)));
  if (seed === 3) for (let i = 0; i < 9; i++) { const a = i * 0.7, x = sin(a) * 4.4, z = cos(a) * 3.7; parts.push(...[-0.16, 0, 0.16].map(k => as(BLACK, part(new T.CircleGeometry(1, 12).scale(0.05, 0.75, 1).rotateX(-PI / 2), ['#07090a', x + k, level(x, z) + 0.09, z, 0, a + 0.5, 0])))); }
  return {
    parts: [...parts, ...scattered(level, 16, 2.8, 6, 0.3, seed + 31)], face: 0, beam: 4.5,
    decals: [decal(`00\nDEPOT ${id.slice(5)}`, 0.46, 0.3, [px + 0.1, py + 2.4, pz + 0.03], 0, 0, C.dark), decal('MERIDIAN', 0.8, 0.12, [-1.05, y + 0.28, 1.53], 0, 0, C.dark)],
    lid: {
      parts: [housing(3.2, 0.2, 2.02, 0.05, old, 0, 0.1, 1.01), housing(2.6, 0.14, 1.5, 0.04, '#8b9094', 0, 0.24, 1.01), box(2.64, 0.03, 0.12, A.mark, 0, 0.315, 0.5), ...[-0.9, 0.9].map(x => pipe(0.035, dark, [x - 0.25, 0.28, 1.6], [x - 0.2, 0.42, 1.6], [x + 0.2, 0.42, 1.6], [x + 0.25, 0.28, 1.6]))],
      decals: [decal('@HELIX', 1.5, 0.4, [0, 0.318, 1.0], -PI / 2, 0, C.dark)], hinge: [0, y + 1.04, -1.01], turn: [-1.25, 0],
    }, lamp: [px + 0.14, py + 3.38, pz],
  };
}

/** The care package: an octagonal pod on four legs, white and orange, with its petals folded up. */
function podShape(level: Level): Shape {
  const y = level(0, 0) + 0.34, parts: Part[] = [turned([[0, 0], [0.7, 0], [0.95, 0.18], [0.98, 1.05], [0.9, 1.12], [0, 1.12]], 8, C.hull, 0, y, 0), hoop(0.95, 0.05, C.dark, 0, y + 0.2, 0), hoop(0.97, 0.05, A.mark, 0, y + 0.9, 0), as(BLACK, part(new T.CircleGeometry(0.84, 8).rotateX(-PI / 2), ['#020303', 0, y + 1.135, 0])), ...goods(0, y + 1.1, 0, 1.1, 0.8)];
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + PI / 4, x = sin(a), z = cos(a), foot = level(x * 1.5, z * 1.5);
    parts.push(strut([x * 0.85, y + 0.5, z * 0.85], [x * 1.5, foot + 0.1, z * 1.5], 0.055, C.dark, 8), strut([x * 0.8, y + 0.1, z * 0.8], [x * 1.42, foot + 0.16, z * 1.42], 0.03, C.metal), tube(0.24, 0.28, 0.08, 14, C.metal, x * 1.5, foot + 0.05, z * 1.5), as(BURNT, turned([[0.07, 0.1], [0.16, -0.12], [0.14, -0.12], [0.05, 0.1]], 12, C.dark, x * 0.55, y - 0.08, z * 0.55)));
    parts.push(housing(0.4, 0.55, 0.07, 0.02, C.cloth, sin(i * PI / 2) * 0.93, y + 0.55, cos(i * PI / 2) * 0.93, 0, i * PI / 2, 0), lit(box(0.24, 0.03, 0.02, C.airGlow, sin(i * PI / 2) * 0.975, y + 0.72, cos(i * PI / 2) * 0.975, 0, i * PI / 2, 0), 2));
  }
  // Scorched ground, and the cloth of the small chute that pulled it straight.
  for (let i = 0; i < 9; i++) { const a = i * 0.7, x = sin(a) * 1.9, z = cos(a) * 1.9; parts.push(as(ROCK, part(new T.IcosahedronGeometry(0.12 + 0.1 * chance(i, 3), 0), ['#2b2f33', x, level(x, z) + 0.03, z, i, i, i]))); }
  parts.push(as([0, 0.95, 0, 0], part(new T.SphereGeometry(0.9, 20, 8, 0, 2 * PI, 0, PI / 2).scale(1.6, 0.2, 0.9), [A.mark, 2.5, level(2.5, -1.5) - 0.02, -1.5, 0, 0.6, 0])), as([0, 0.95, 0, 0], part(new T.SphereGeometry(0.6, 16, 8, 0, 2 * PI, 0, PI / 2).scale(1.5, 0.24, 0.8), ['#c9cdd0', 3.2, level(3.2, -1.9) - 0.02, -1.9, 0, 1.3, 0])), pipe(0.012, C.dark, [0.6, y + 1, -0.5], [1.5, level(1.5, -1.1) + 0.3, -1.1], [2.2, level(2.2, -1.4) + 0.14, -1.4]));
  return {
    parts, face: 0, beam: 7,
    decals: [0, 1, 2, 3].map(i => decal(i % 2 ? '@HELIX' : 'CARE PACKAGE', 0.34, i % 2 ? 0.09 : 0.05, [sin(i * PI / 2) * 0.972, y + 0.5, cos(i * PI / 2) * 0.972], 0, i * PI / 2, C.dark)),
    lid: { parts: [turned([[0, 0], [0.9, 0], [0.84, 0.12], [0.4, 0.3], [0, 0.34]], 8, C.hull, 0, 0, 0.9), hoop(0.5, 0.035, A.mark, 0, 0.27, 0.9), tube(0.12, 0.16, 0.14, 12, C.dark, 0, 0.38, 0.9)], decals: [], hinge: [0, y + 1.13, -0.9], turn: [-1.9, 0] },
    lamp: [0, y + 1.62, 0],
  };
}

/* ---------- Bringing them onto the screen ---------- */

type Made = { group: T.Group; lid: T.Group; turn: [number, number]; lamp: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>; halo: T.Sprite; beam: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>; open: number; hinge: Spot; flat: boolean };
const LIGHT = new T.Color(A.mark);
function make(id: CacheId, level: Level): Made {
  const number = id === 'drop' ? 0 : SITES.findIndex(o => o.id === id), site = id === 'drop' ? null : siteOf(id), s = !site ? podShape(level) : site.kind === 'lander' ? landerShape(level, site.id, number * 5 + 1) : depotShape(level, site.id, number - 2);
  const group = meshes(model(s.parts)), lid = meshes(model(s.lid.parts));
  for (const d of s.decals) group.add(new T.Mesh(d.shape, decalMaterial(d)));
  for (const d of s.lid.decals) lid.add(new T.Mesh(d.shape, decalMaterial(d)));
  lid.position.set(...s.lid.hinge);
  if (site?.kind === 'lander') lid.rotation.set(0.12, 0, 0.5);
  const lamp = new T.Mesh(new T.IcosahedronGeometry(0.09, 1), new T.MeshBasicMaterial({ color: LIGHT })), halo = new T.Sprite(new T.SpriteMaterial({ map: softSpot, color: LIGHT, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
  // A thin light straight up, so that it can be found in the dark and the dust.
  const beam = new T.Mesh(new T.CylinderGeometry(0.02, 0.1, s.beam, 8, 1, true).translate(0, s.beam / 2, 0), new T.MeshBasicMaterial({ color: LIGHT, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false, side: T.DoubleSide }));
  for (const o of [lamp, halo, beam]) { o.position.set(...s.lamp); group.add(o); }
  group.add(lid);
  return { group, lid, turn: s.lid.turn, lamp, halo, beam, open: 0, hinge: s.lid.hinge, flat: site?.kind === 'lander' };
}
/** lit: 0 to 1. open: 0 shut, 1 open. */
function pose(m: Made, shine: number, open: number): void {
  m.lamp.material.color.copy(LIGHT).multiplyScalar(0.2 + shine * 5);
  m.halo.scale.setScalar(0.4 + shine * 1.7);
  m.halo.material.opacity = shine * 0.8;
  m.beam.material.opacity = shine * 0.35;
  if (open === m.open) return;
  m.open = open;
  const k = smooth(0, 1, open);
  // The hatch of a lander comes off and slides down. Lids swing up and back.
  if (m.flat) { m.lid.position.set(m.hinge[0] + 1.15 * k, m.hinge[1] - 0.75 * k, m.hinge[2] + 0.5 * k); m.lid.rotation.set(0.12 - 0.5 * k, 0.35 * k, 0.5 + 0.5 * k); } else m.lid.rotation.set(m.turn[0] * k, 0, 0);
}

const SHOWN = 260, made = new Map<CacheId, Made>();
let time = 0, dropAt = '';
/** Show what is near. eye: the commander or the vehicle. */
/** Make one of them where it lies. */
function settle(c: { id: CacheId; x: number; z: number }): Made {
  const y = groundAt(c.x, c.z), m = make(c.id, (x, z) => groundAt(c.x + x, c.z + z) - y);
  made.set(c.id, m);
  scene.add(m.group);
  return m;
}
/** Make one before somebody comes near. Returns it, or null when all are there. */
export function readyCache(): T.Object3D | null {
  const c = SITES.find(c => !made.has(c.id)), m = c && settle(c);
  if (m) { pose(m, 0, 0); m.group.visible = false; }
  return m?.group ?? null;
}
export function showCaches(g: Game | null, eye: Point, d: number): void {
  time += d;
  if (!g) { for (const m of made.values()) m.group.visible = false; falling(null, eye, 0); return; }
  const drop = dropDown(g), where = drop ? `${drop.x} ${drop.z}` : '';
  if (where !== dropAt) { const m = made.get('drop'); if (m) { clear(m); made.delete('drop'); } dropAt = where; }
  for (const c of [...SITES, ...drop ? [{ id: 'drop' as const, x: drop.x, z: drop.z }] : []]) {
    const on = distance(c, eye) < SHOWN;
    let m = made.get(c.id);
    if (m) m.group.visible = on;
    if (!on) continue;
    const want = isOpened(g, c.id) ? 1 : 0;
    if (!m) { m = settle(c); pose(m, 0, want); }
    const at = thisSide(eye, c);
    m.group.position.set(at.x, groundAt(c.x, c.z), at.z);
    // Two quick flashes, then a pause. The old ones are slower, and dark once they are open.
    const t = time * (c.id === 'drop' ? 0.9 : 0.45) % 1, shine = want ? 0 : t < 0.07 || (t > 0.16 && t < 0.23) ? 1 : 0;
    pose(m, shine, m.open + clamp(want - m.open, -d, d * 0.8));
  }
  falling(g, eye, d);
}
function clear(m: Made): void { m.group.removeFromParent(); m.group.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); }); for (const o of [m.lamp, m.beam, m.halo]) o.material.dispose(); }

/* A package on its way down: a streak of fire high up, then the pod on its engines. */
/** A thin cone of light from its wide end at 0 up to 1, that fades out on the way. */
function streak(wide: number, tip: number, colour: T.Color): T.Mesh<T.BufferGeometry, T.MeshBasicMaterial> {
  const g = new T.CylinderGeometry(tip, wide, 1, 14, 6, true).translate(0, 0.5, 0), y = g.attributes.position, shade = new Float32Array(y.count * 3);
  for (let i = 0; i < y.count; i++) shade.fill((1 - y.getY(i)) ** 2, i * 3, i * 3 + 3);
  g.setAttribute('color', new T.BufferAttribute(shade, 3));
  return new T.Mesh(g, new T.MeshBasicMaterial({ color: colour, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false, side: T.DoubleSide }));
}
let jets: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>[] = [];
let pod: T.Group | null = null, trail: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial> | null = null, flare: T.Sprite | null = null, podDust = 0;
/** How high it is so many seconds before it is down. */
export const heightAt = (left: number): number => left < 4 ? left * left * 2.2 + left * 0.6 : 37.6 + (left - 4) * 42 + (left - 4) ** 2 * 1.5;
function falling(g: Game | null, eye: Point, d: number): void {
  const e = g && eventNow(g), to = g?.s.loot?.drop, on = e?.kind === 'drop' && e.stage === 'warn' && e.left! < DROP.falls && !!to && !to.down;
  if (!on) { for (const o of [pod, trail, flare, ...jets]) if (o) o.visible = false; return; }
  if (!pod) {
    pod = new T.Group();
    const s = podShape(() => -0.34);
    pod.add(meshes(model(s.parts.slice(0, -3))), meshes(model(s.lid.parts)));
    pod.children[1].position.set(...s.lid.hinge);
    trail = streak(1.2, 0.05, new T.Color(LOOK.caches.fall).multiplyScalar(3));
    flare = new T.Sprite(new T.SpriteMaterial({ map: softSpot, color: new T.Color(LOOK.ship.flame[1]).multiplyScalar(3), transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
    // Four engines brake it over the last stretch.
    jets = [0, 1, 2, 3].map(() => streak(0.16, 0.02, new T.Color(LOOK.ship.flame[1]).multiplyScalar(5)));
    scene.add(pod, trail, flare, ...jets);
  }
  const left = e.left!, high = heightAt(left), at = thisSide(eye, to), ground = groundAt(to.x, to.z), y = ground + high, side = max(0, left - 4) * 9, fire = smooth(3, 7, left);
  pod.visible = trail!.visible = flare!.visible = true;
  pod.position.set(at.x + side, y, at.z);
  trail!.position.set(at.x + side, y + 0.6, at.z);
  trail!.rotation.z = -0.21;
  trail!.scale.set(1, 4 + fire * 60, 1);
  trail!.material.opacity = fire * 0.7;
  const brake = smooth(5.5, 4.5, left);
  jets.forEach((j, i) => { const a = i * PI / 2 + PI / 4; j.visible = brake > 0; j.position.set(at.x + side + sin(a) * 0.55, y - 0.1, at.z + cos(a) * 0.55); j.rotation.x = PI; j.scale.set(1, 2.4 + sin(time * 70 + i) * 0.3, 1); j.material.opacity = brake; });
  flare!.position.set(at.x + side, y - 0.5, at.z);
  flare!.scale.setScalar(2 + fire * 14 + sin(time * 60) * 0.3);
  flare!.material.color.set(fire > 0.05 ? LOOK.caches.fall : LOOK.ship.flame[1]).multiplyScalar(1 + fire * 2);
  if (left < 2.5 && d && (podDust += d) > 0.05) { podDust = 0; for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28; kickDust(at.x + sin(a) * 2, ground + 0.4, at.z + cos(a) * 2, 1, 9, 2.6, 0.2); } if (left < 0.6) smoke(at.x, ground + 1, at.z, 1.4); }
}

/** One of them on a flat floor, for the menus, standing open. */
export function stillCache(id: CacheId): T.Group { const m = make(id, () => 0); pose(m, 0.6, 1); return m.group; }
/** How much room each takes there: [radius, height]. */
export const cacheRoom = (id: CacheId): [number, number] => id === 'drop' ? [2.2, 2.4] : siteOf(id).kind === 'lander' ? [4, 3] : [3.6, 2.8];
