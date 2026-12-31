// Moves what guards the base: guns and searchlights turn and tilt, barrels slide back, shots fly, beams sweep the ground, and the rings of the base lights float. One set of shapes for all of them.
import * as T from 'three';
import { HALO, BARRELS, MUZZLE, barrelParts, breechParts, drumParts, forkParts, haloParts, yokeParts } from './posts.ts';
import { GUN, isDark } from './defenses.ts';
import type { Game, Gun } from './game.ts';
import { LOOK } from './look.ts';
import { distance, smooth, type Point } from './maths.ts';
import { buildingModel, meshes, model } from './models.ts';
import { groundAt } from './planet.ts';
import { isPowered } from './power.ts';
import { levelOf, type Building } from './state.ts';
import { kitMaterial } from './surfaces.ts';
import { roomForWear, setWear } from './worn.ts';
import { scene, showBeams, showLamplight, type Pool } from './world.ts';

const { sin, cos, min, exp, tan, PI } = Math;
type Post = 'turret' | 'searchlight' | 'lamp';
/** Lists of one shape each, made when first needed and made larger when they run out. */
const lists = new Map<string, { mesh: T.InstancedMesh; n: number }>();
const SHAPE: Record<string, () => T.BufferGeometry> = {
  fork: () => model(forkParts(LOOK.accent)).solid, drum: () => model(drumParts(false)).solid, drumOn: () => model(drumParts(true)).solid, barrel: () => model(barrelParts()).solid, halo: () => model(haloParts(false)).solid, haloOn: () => model(haloParts(true)).solid,
  ...Object.fromEntries(([1, 2, 3] as const).flatMap(l => [['yoke' + l, () => model(yokeParts(LOOK.accent, l)).solid], ['breech' + l, () => model(breechParts(LOOK.accent, l)).solid]])),
  // Along z, one metre long and one wide, for shots and flashes; and a cone for the beam, open at the end.
  bolt: () => new T.CylinderGeometry(0.5, 0.5, 1, 6, 1).rotateX(PI / 2).translate(0, 0, 0.5), flash: () => new T.OctahedronGeometry(0.5, 0), beam: () => new T.CylinderGeometry(SPREAD, 0.42 / LONG, 1, 28, 1, true).rotateX(PI / 2).translate(0, 0, 0.5),
};
const LONG = 62, SPREAD = 0.085; // metres of beam you can see, and how fast it widens
const glow = new T.MeshBasicMaterial({ color: new T.Color(LOOK.model.airGlow).multiplyScalar(3.2), transparent: true, blending: T.AdditiveBlending, depthWrite: false });
const beam = new T.ShaderMaterial({
  defines: { USE_FOG: '' }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { tint: { value: new T.Color(LOOK.light.search).multiplyScalar(0.07) } },
  vertexShader: `varying float along; varying float face; void main() { along = position.z; mat3 turn = mat3(instanceMatrix); vec3 n = normalize(turn * vec3(position.xy, 0.)); vec3 way = normalize(cameraPosition - (instanceMatrix * vec4(position, 1.)).xyz); vec3 axis = normalize(turn[2]); vec3 flat3 = normalize(way - axis * dot(way, axis)); face = abs(dot(n, flat3));
#include <begin_vertex>
#include <project_vertex>
}`,
  fragmentShader: 'uniform vec3 tint; varying float along; varying float face; void main() { float fade = 1. - along; gl_FragColor = vec4(tint * face * face * fade * fade / (.12 + along * 1.6), 1.); }',
});
const FLAT: Record<string, T.Material> = { bolt: glow, flash: glow, beam };
let whose: Building | null = null; // the post whose parts are being placed, for its damage and dust
function put(name: string, at: T.Matrix4): void {
  let l = lists.get(name);
  if (!l || l.n >= l.mesh.instanceMatrix.count) {
    const old = l?.mesh, mesh = new T.InstancedMesh((old?.userData.fine as T.BufferGeometry | undefined) ?? old?.geometry ?? SHAPE[name](), FLAT[name] ?? kitMaterial, (l?.n ?? 4) * 2);
    if (!FLAT[name]) roomForWear(mesh, old);
    if (old) { mesh.instanceMatrix.array.set(old.instanceMatrix.array); scene.remove(old); old.dispose(); }
    mesh.castShadow = mesh.receiveShadow = !FLAT[name];
    mesh.frustumCulled = false;
    if (name === 'beam') mesh.renderOrder = 2;
    scene.add(mesh);
    l = { mesh, n: l?.n ?? 0 };
    lists.set(name, l);
  }
  if (whose) setWear(l.mesh, l.n, whose, whose.id);
  l.mesh.setMatrixAt(l.n++, at);
}

const stand = new T.Object3D(), head = new T.Object3D(), piece = new T.Object3D(), all = new T.Matrix4(), from = new T.Vector3(), to = new T.Vector3(), Z = new T.Vector3(0, 0, 1);
type Shot = { from: T.Vector3; to: T.Vector3; t: number };
let shots: Shot[] = [], litShown = '', time = 0;
/** Where a barrel ends, on Veyra. */
function muzzle(b: Building, o: Gun, barrel: number): T.Vector3 {
  const set = BARRELS[levelOf(b) - 1], [x, y] = set[barrel % set.length];
  stand.position.set(b.x, groundAt(b.x, b.z) + GUN.up, b.z); stand.rotation.set(o.pitch, o.yaw, 0, 'YXZ'); stand.updateMatrix();
  return new T.Vector3(x, y, MUZZLE).applyMatrix4(stand.matrix);
}
export function turretShot(g: Game, e: { gun: number; barrel: number; to: Point & { up: number } }): void {
  const b = g.s.buildings.find(o => o.id === e.gun), o = g.guns.get(e.gun);
  if (b && o) shots.push({ from: muzzle(b, o, e.barrel), to: new T.Vector3(e.to.x, groundAt(e.to.x, e.to.z) + e.to.up, e.to.z), t: 0 });
}
/** The parts of one post that move, still, for menus and pictures. The rest is its building model. */
export function stillPost(kind: Post, accent: string, level: 1 | 2 | 3): T.Group {
  const group = meshes(buildingModel[kind](accent, level)), add = (parts: Parameters<typeof model>[0], x = 0, y = 0, z = 0, tilt = 0) => { const m = meshes(model(parts)); m.position.set(x, y, z); m.rotation.x = tilt; group.add(m); };
  if (kind === 'lamp') add(haloParts(true), 0, HALO);
  else if (kind === 'searchlight') { add(forkParts(accent)); add(drumParts(true), 0, GUN.light, 0, 0.19); }
  else { add(yokeParts(accent, level)); add(breechParts(accent, level), 0, GUN.up); for (const [x, y] of BARRELS[level - 1]) add(barrelParts(), x, GUN.up + y); }
  return group;
}

/** Call every frame. eye: who looks. Without a game everything is put away. */
export function showPosts(g: Game | null, eye: Point, d: number): void {
  for (const l of lists.values()) l.n = 0;
  time += d;
  const pools: Pool[] = [];
  if (!g) { shots = []; litShown = ''; showLamplight('lamps', []); }
  else for (const b of g.s.buildings) {
    if (b.built < 1 || (b.kind !== 'turret' && b.kind !== 'searchlight' && b.kind !== 'lamp')) continue;
    const y = groundAt(b.x, b.z);
    whose = b;
    if (b.kind === 'lamp') {
      const on = g.lit.has(b.id), k = time * 0.9 + b.id;
      stand.position.set(b.x, y + HALO + (on ? sin(k) * 0.035 : -0.05), b.z); stand.rotation.set(on ? sin(k * 0.7) * 0.03 : 0.05, b.angle + (on ? time * 0.12 : 0), on ? cos(k * 0.6) * 0.03 : 0, 'YXZ'); stand.updateMatrix();
      put(on ? 'haloOn' : 'halo', stand.matrix);
      continue;
    }
    const o = g.guns.get(b.id) ?? { yaw: b.angle, pitch: 0.2, shots: 0, since: 99 } as Gun, gun = b.kind === 'turret', level = levelOf(b);
    stand.position.set(b.x, y, b.z); stand.rotation.set(0, o.yaw, 0, 'YXZ'); stand.updateMatrix();
    put(gun ? 'yoke' + level : 'fork', stand.matrix);
    head.position.set(0, gun ? GUN.up : GUN.light, 0); head.rotation.set(o.pitch, 0, 0); head.updateMatrix();
    all.multiplyMatrices(stand.matrix, head.matrix);
    if (gun) {
      put('breech' + level, all);
      const set = BARRELS[level - 1], last = (o.shots - 1 + set.length) % set.length;
      set.forEach(([x, up], i) => { piece.position.set(x, up, i === last ? -0.34 * exp(-o.since * 9) : 0); piece.updateMatrix(); put('barrel', piece.matrix.premultiply(all)); });
      continue;
    }
    const on = isDark(g.s) && isPowered(g, b);
    put(on ? 'drumOn' : 'drum', all);
    if (!on) continue;
    put('beam', all.scale(from.set(LONG, LONG, LONG)));
    // Where the beam meets the ground: a few steps along it.
    const top = y + GUN.light, sx = sin(o.yaw), sz = cos(o.yaw), drop = tan(o.pitch);
    let far = 4;
    while (far < LONG && top - drop * far > groundAt(b.x + sx * far, b.z + sz * far)) far += 1.5;
    if (far < LONG && distance(b, eye) < 260) { const wide = far * SPREAD * 1.5 + 0.6; pools.push({ x: b.x + sx * far, z: b.z + sz * far, radius: wide, long: min(4, 0.9 / (drop + 0.12)), angle: o.yaw, colour: LOOK.light.search }); }
  }
  whose = null;
  if (g) {
    const key = [...g.lit].join();
    if (key !== litShown) { litShown = key; showLamplight('lamps', g.s.buildings.filter(b => g.lit.has(b.id)).map(b => ({ x: b.x, z: b.z, radius: 10, colour: LOOK.light.flood }))); }
  }
  showBeams(pools);
  shots = shots.filter(s => (s.t += d) < 0.16);
  for (const s of shots) {
    const way = to.copy(s.to).sub(s.from), long = way.length(), k = s.t / 0.12, tail = smooth(0, 1, k - 0.35) * long, head2 = min(1, k * 1.3) * long;
    piece.quaternion.setFromUnitVectors(Z, way.normalize());
    piece.position.copy(s.from).addScaledVector(way, tail); piece.scale.set(0.09, 0.09, Math.max(0.01, head2 - tail)); piece.updateMatrix(); put('bolt', piece.matrix);
    if (s.t < 0.06) { piece.position.copy(s.from); piece.scale.set(0.5, 0.5, 1.1); piece.updateMatrix(); put('flash', piece.matrix); }
    if (s.t > 0.08) { piece.position.copy(s.to); piece.scale.setScalar(0.7 * (1 - s.t / 0.16) + 0.1); piece.updateMatrix(); put('flash', piece.matrix); }
  }
  piece.quaternion.identity(); piece.scale.setScalar(1);
  for (const l of lists.values()) { l.mesh.count = l.n; l.mesh.visible = l.n > 0; l.mesh.instanceMatrix.needsUpdate = true; }
}
