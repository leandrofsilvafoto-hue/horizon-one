// What firing looks like: tracers, the flash, hits, balls of plasma and the practice drones. Nothing here is a real lamp, it only shines.
import * as T from 'three';
import { WEAPONS, type WeaponId } from './data.ts';
import type { Game } from './game.ts';
import { droneModel } from './guns.ts';
import { LOOK } from './look.ts';
import { near } from './maths.ts';
import { discard, meshes } from './models.ts';
import { groundAt } from './planet.ts';
import { softSpot } from './surfaces.ts';
import type { Mark } from './weapons.ts';
import { kickDust, puff, scene } from './world.ts';

const { min, max, random, sin, cos } = Math, L = LOOK.shots;
export const glowing = (colour: string, power: number, more: T.MeshBasicMaterialParameters = {}) => new T.MeshBasicMaterial({ color: new T.Color(colour).multiplyScalar(power), transparent: true, blending: T.AdditiveBlending, depthWrite: false, ...more });
const helper = new T.Object3D(), from = new T.Vector3(), way = new T.Vector3(), AHEAD = new T.Vector3(0, 0, 1);

/* Tracers: thin bright darts that fly to where the shot landed. */
const FAST = 170, MANY = 64;
type Dart = { from: T.Vector3; way: T.Vector3; far: number; gone: number; long: number };
const darts: Dart[] = [], tracers = new T.InstancedMesh(new T.CylinderGeometry(0.022, 0.007, 1, 5).rotateX(Math.PI / 2), glowing(L.round, 3.4), MANY);
tracers.frustumCulled = false;
tracers.count = 0;
scene.add(tracers);

/* Flashes: a few soft spots of light that always face the camera, each with its own colour, size and time. */
type Flash = { mesh: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>; at: T.Vector3; left: number; whole: number; size: number; grows: number; power: number };
const spot = new T.PlaneGeometry(1, 1), flashes: Flash[] = Array.from({ length: 14 }, () => { const mesh = new T.Mesh(spot, glowing('#fff', 1, { map: softSpot })); mesh.visible = false; mesh.renderOrder = 3; scene.add(mesh); return { mesh, at: new T.Vector3(), left: 0, whole: 1, size: 1, grows: 0, power: 1 }; });
let next = 0;
/** flat: lies on the ground, as the light something throws on it. */
export function flash(x: number, y: number, z: number, colour: string, power: number, size: number, time: number, grows = 0, flat = false): void {
  const f = flashes[next = (next + 1) % flashes.length];
  f.mesh.position.set(x, y, z);
  f.at.set(x, y, z);
  f.mesh.material.color.set(colour).multiplyScalar(power);
  Object.assign(f, { left: time, whole: time, size, grows, power });
  f.mesh.userData.flat = flat;
  f.mesh.visible = true;
}
export const onGround = (x: number, z: number, colour: string, power: number, size: number, time: number) => flash(x, groundAt(x, z) + 0.14, z, colour, power, size, time, 0, true);

/** A shot has left the weapon. at: its muzzle in the world. */
export function showShot(id: WeaponId, at: T.Vector3, ends: { x: number; z: number; up: number; hit: boolean }[]): void {
  const w = WEAPONS[id], big = 0.55 + w.kick, plasma = !!w.flies, colour = plasma ? L.plasma[1] : L.flash;
  flash(at.x, at.y, at.z, colour, plasma ? 3 : 3.5, (plasma ? 0.75 : 0.5) * big, plasma ? 0.12 : 0.05, plasma ? 1 : 0.6);
  flash(at.x, at.y, at.z, plasma ? L.plasma[0] : L.round, 7, 0.22 * big, 0.05);
  onGround(at.x, at.z, colour, 0.6, 4.5 * big, 0.07);
  for (const e of ends) {
    const to = near(at, e), dart: Dart = { from: at.clone(), way: new T.Vector3(to.x - at.x, e.up - at.y, to.z - at.z), far: 0, gone: 2.5, long: 2.4 + random() * 2 };
    dart.far = dart.way.length();
    dart.way.normalize();
    if (darts.length < MANY) darts.push(dart);
    if (!e.hit || random() > 8 / (ends.length + 7)) continue;
    puff(to.x, e.up, to.z, L.spark, 3, 3.4, 0.4);
    if (e.up - groundAt(e.x, e.z) < 0.7) kickDust(to.x, e.up + 0.15, to.z, 2, 1.8, 0.9, 1.2);
  }
}
/** The cannon on the rover: a bolt as thick as an arm, and a blast where it lands. */
export function showCannon(e: { from: { x: number; z: number; up: number }; end: { x: number; z: number; up: number }; hit: boolean; level: 1 | 2 }): void {
  const at = new T.Vector3(e.from.x, e.from.up, e.from.z), to = near(at, e.end), line = new T.Vector3(to.x - at.x, e.end.up - at.y, to.z - at.z), big = e.level > 1 ? 1.35 : 1, [white, blue] = L.plasma;
  flash(at.x, at.y, at.z, blue, 5, 2.6 * big, 0.2, 2); flash(at.x, at.y, at.z, white, 9, 1 * big, 0.1, 2); onGround(at.x, at.z, blue, 1.1, 16, 0.2);
  kickDust(at.x, groundAt(at.x, at.z) + 0.3, at.z, 10, 6, 2.4, 0.8);
  // The bolt leaves sparks all the way, and they hang in the air for a moment.
  const far = line.length(), n = min(46, Math.ceil(far / 1.6));
  for (let i = 1; i <= n; i++) { const k = i / n; puff(at.x + line.x * k, at.y + line.y * k, at.z + line.z * k, i % 3 ? blue : white, 2, 0.7, 0.55); }
  const unit = line.clone().normalize();
  for (let i = 0; i < 3; i++) if (darts.length < MANY) darts.push({ from: at.clone(), way: unit, far, gone: 4 + i * 3, long: 11 });
  if (!e.hit) return;
  const ground = groundAt(e.end.x, e.end.z);
  flash(to.x, e.end.up, to.z, L.flash, 6, 4.5 * big, 0.45, 5); flash(to.x, e.end.up, to.z, white, 9, 2.2 * big, 0.16, 3); onGround(to.x, to.z, blue, 1.6, 20 * big, 0.5);
  puff(to.x, e.end.up, to.z, L.spark, 34 * big, 14, 1); puff(to.x, e.end.up, to.z, blue, 18, 9, 0.8);
  if (e.end.up - ground < 5) kickDust(to.x, ground + 0.5, to.z, 22, 10, 3.4, 1.8);
}
/** Plasma lets go of everything at once. */
export function showBurst(b: { x: number; z: number; up: number }): void {
  flash(b.x, b.up, b.z, L.plasma[1], 4, 2.6, 0.4, 3.5);
  flash(b.x, b.up, b.z, L.plasma[0], 7, 1.5, 0.14, 2);
  onGround(b.x, b.z, L.plasma[1], 1.4, 13, 0.5);
  puff(b.x, b.up, b.z, L.plasma[1], 26, 11, 1.1);
  puff(b.x, b.up, b.z, L.plasma[0], 10, 6, 0.7);
  if (b.up - groundAt(b.x, b.z) < 3) kickDust(b.x, groundAt(b.x, b.z) + 0.4, b.z, 12, 8, 2.6, 1.4);
}
export function showStruck(e: { x: number; z: number; up: number; down: boolean; kind?: Mark['kind'] }): void {
  if (e.kind === 'alien' || e.kind === 'nest') return puff(e.x, e.up, e.z, LOOK.wild.glow, 4, 3.5, 0.5); // how they fall is in wild.ts
  puff(e.x, e.up, e.z, L.spark, e.down ? 22 : 3, e.down ? 8 : 4, e.down ? 0.9 : 0.5);
  if (!e.down) return;
  flash(e.x, e.up, e.z, L.flash, 5, 2.4, 0.3, 4);
  onGround(e.x, e.z, L.flash, 0.7, 9, 0.35);
  kickDust(e.x, e.up, e.z, 7, 3, 1.5, 0.2);
}

/* Balls of plasma on their way. */
const core = new T.SphereGeometry(0.17, 14, 10), hot = glowing(L.plasma[0], 6), halo = glowing(L.plasma[1], 2.6, { map: softSpot });
const balls: T.Group[] = [];
function showBolts(g: Game, facing: T.Quaternion, d: number): void {
  const all = g.arms.bolts;
  while (balls.length < all.length) { const b = new T.Group(); b.add(new T.Mesh(core, hot), new T.Mesh(spot, halo)); b.renderOrder = 3; scene.add(b); balls.push(b); }
  balls.forEach((b, i) => {
    const o = all[i];
    b.visible = !!o;
    if (!o) return;
    b.position.set(o.x, o.up, o.z);
    b.children[1].quaternion.copy(facing);
    b.children[1].scale.setScalar(1.25 + random() * 0.4);
    b.children[0].scale.set(1, 1, 1).multiplyScalar(0.9 + random() * 0.25);
    if (d) puff(o.x, o.up, o.z, L.plasma[1], 1, 0.4, 0.26);
  });
}

/* Practice drones. */
const beacon = glowing(L.round, 1.1, { map: softSpot });
const drones = new Map<Mark, T.Group>();
let time = 0;
const way4 = new T.Quaternion();
function showDrones(g: Game, facing: T.Quaternion, d: number): void {
  for (const [m, o] of drones) if (!g.marks.includes(m)) { discard(o); drones.delete(m); }
  for (const m of g.marks) {
    if (m.kind === 'alien' || m.kind === 'nest') continue; // see wild.ts
    let o = drones.get(m);
    if (!o) { drones.set(m, o = meshes(droneModel())); o.rotation.order = 'YXZ'; o.scale.setScalar(1.5); o.add(new T.Mesh(spot, beacon)); o.userData.was = new T.Vector3(m.x, 0, m.z); scene.add(o); }
    const to = near(g.s, m), was = o.userData.was as T.Vector3, ease = min(1, d * 14), gone = d > 0 ? { x: (m.x - was.x) / d, z: (m.z - was.z) / d } : { x: 0, z: 0 };
    was.set(m.x, 0, m.z);
    o.position.set(to.x, groundAt(m.x, m.z) + m.up, to.z);
    // Its eye follows the commander, and it leans into the way it flies.
    const look = Math.atan2(g.s.x - to.x, g.s.z - to.z), s = sin(look), c = cos(look), ahead = gone.x * s + gone.z * c, side = gone.x * c - gone.z * s;
    o.children[o.children.length - 1].quaternion.copy(way4.copy(o.quaternion).invert().multiply(facing));
    o.rotation.y = look;
    o.rotation.x += (min(0.4, max(-0.4, ahead * 0.06)) - o.rotation.x) * ease;
    o.rotation.z += (min(0.4, max(-0.4, -side * 0.06)) - o.rotation.z) * ease + sin(time * 3 + m.id) * 0.0015;
    if (m.health < m.whole * 0.5 && random() < d * 9) kickDust(to.x, o.position.y + 0.1, to.z, 1, 0.6, 0.7, 1.6);
  }
}

/** Every frame. d: 0 while the game stands still. */
export function showShots(g: Game | null, d: number, facing: T.Quaternion): void {
  time += d;
  tracers.count = darts.length;
  tracers.visible = darts.length > 0;
  darts.forEach((o, i) => {
    const head = min(o.far, o.gone), tail = max(0, o.gone - o.long), long = max(0.05, head - tail);
    helper.position.copy(from.copy(o.from).addScaledVector(o.way, (head + tail) / 2));
    helper.quaternion.setFromUnitVectors(AHEAD, way.copy(o.way));
    helper.scale.set(1, 1, long);
    helper.updateMatrix();
    tracers.setMatrixAt(i, helper.matrix);
  });
  if (darts.length) tracers.instanceMatrix.needsUpdate = true;
  // They move on after they are drawn, so that a close shot is seen as well.
  for (let i = darts.length - 1; i >= 0; i--) if ((darts[i].gone += d * FAST) - darts[i].long > darts[i].far) darts.splice(i, 1);
  for (const f of flashes) {
    if (!f.mesh.visible) continue;
    if ((f.left -= d) <= 0) { f.mesh.visible = false; continue; }
    const k = f.left / f.whole;
    f.mesh.material.opacity = k;
    f.mesh.scale.setScalar(f.size + f.grows * (1 - k) * f.whole * 3);
    if (f.mesh.userData.flat) f.mesh.rotation.set(-Math.PI / 2, 0, 0); else {
      // Held a little towards the camera, so that the ground does not cut it off in a straight line.
      f.mesh.quaternion.copy(facing);
      f.mesh.position.copy(f.at).add(way.set(0, 0, f.mesh.scale.x * 0.45).applyQuaternion(facing));
    }
  }
  if (g) { showBolts(g, facing, d); showDrones(g, facing, d); }
}
export function resetShots(): void {
  darts.length = 0;
  for (const f of flashes) f.mesh.visible = false;
  for (const b of balls) b.visible = false;
  for (const o of drones.values()) discard(o);
  drones.clear();
}
