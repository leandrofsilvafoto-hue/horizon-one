// Shows damage and dust on whatever is drawn: two numbers for each building or vehicle, which the hull material turns into rust, soot and sand (see kitMaterial in surfaces.ts).
import * as T from 'three';
import { distance, type Point } from './maths.ts';
import { groundAt } from './planet.ts';
import type { Game } from './game.ts';
import type { Worn } from './state.ts';
import { kitCopy, kitMaterial } from './surfaces.ts';
import { about, dustOf, harmOf, isBuilding, things } from './wear.ts';
import { SMOKES, puff, smoke } from './world.ts';
import { LOOK } from './look.ts';
import { me } from './game.ts';

/* ---------- Many of one shape: buildings and their moving parts ---------- */

/** Give an instanced mesh, or several that stand in the same places, room for its wear. */
export function canWear(meshes: T.InstancedMesh[], room: number): void {
  const all = new T.InstancedBufferAttribute(new Float32Array(room * 3), 3);
  for (const m of meshes) m.geometry.setAttribute('wear', all);
}
/** Write how worn number i is. seed: any number, so that no two of a kind have the same stains. */
export function setWear(m: T.InstancedMesh, i: number, t: Worn, seed: number): void {
  const a = ((m.userData.fine as T.BufferGeometry | undefined) ?? m.geometry).getAttribute('wear') as T.InstancedBufferAttribute | undefined;
  if (!a || i >= a.count) return;
  const harm = harmOf(t), dust = dustOf(t), z = (seed * 0.618) % 1;
  // Too small a change to be seen is not worth sending to the graphics chip.
  if (Math.abs(a.getX(i) - harm) < 0.004 && Math.abs(a.getY(i) - dust) < 0.004 && (harm < 1) === (a.getX(i) < 1) && Math.abs(a.getZ(i) - z) < 1e-4) return;
  a.setXYZ(i, harm, dust, z);
  a.needsUpdate = true;
}

/* ---------- One of a kind: vehicles, and what the menus show ---------- */

/** Let one thing wear by itself. Returns what to call when its wear has changed. */
export function wearAlone(group: T.Object3D): (t: Worn, seed?: number) => void {
  const { material, wear } = kitCopy();
  group.traverse(o => { if (o instanceof T.Mesh && o.material === kitMaterial) o.material = material; });
  return (t, seed = 0) => { wear.set(harmOf(t), dustOf(t), seed); };
}

/** Smoke from what is badly damaged, and sparks from what is broken. */
export function wearSmoke(g: Game, d: number): void {
  const eye: Point = me(g), smoking = things(g).filter(t => harmOf(t) >= 0.7 && t.mending === undefined && distance(about(t).at, eye) < 120);
  const most = SMOKES / 3.2 / smoking.length; // so that each cloud has time to rise
  for (const t of smoking) {
    const harm = harmOf(t), { at, reach } = about(t);
    if (Math.random() > d * Math.min(harm >= 1 ? 7 : 3, most)) continue;
    const a = isBuilding(t) ? t.id * 2.4 : t.heading, far = isBuilding(t) ? reach * 0.4 : 1.2, x = at.x + Math.sin(a) * far, z = at.z + Math.cos(a) * far, y = groundAt(at.x, at.z) + (isBuilding(t) ? Math.min(4, reach * 0.55) : 2);
    smoke(x, y, z, harm >= 1 ? 2.4 : 1.6);
    if (harm >= 1 && Math.random() < 0.12) puff(x, y, z, LOOK.wear.spark, 5, 5, 0.6);
  }
}
