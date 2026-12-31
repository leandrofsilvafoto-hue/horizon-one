// Moves the quarries: the boom swings slowly from side to side and follows the rock down, the wheel cuts, the belt carries, and the yard fills. One set of shapes for all of them.
import * as T from 'three';
import { crags } from './crags.ts';
import { GAIN } from './data.ts';
import { clamp, distance, lerp, type Point } from './maths.ts';
import { LOOK } from './look.ts';
import { buildingModel, meshes, model } from './models.ts';
import { PILLARS, TO_PIT, pillarLeft, pillarUnits } from './pillars.ts';
import { groundAt } from './planet.ts';
import { QUARRY, cableParts, heapsOf, houseParts, innerParts, outerParts, wheelParts } from './quarry.ts';
import { lumpParts, pileParts } from './rig.ts';
import { levelOf, type Building } from './state.ts';
import { kitMaterial } from './surfaces.ts';
import { canWear, setWear } from './worn.ts';
import { kickDust, scene } from './world.ts';

const { sin, min, random, atan2, hypot } = Math;
type Part = 'house' | 'outer' | 'inner' | 'wheel' | 'cable' | 'pile' | 'lump';
const LUMPS = 18, BELT = 1.5; // lumps on a belt, and metres a second
let parts: Record<Part, T.InstancedMesh> | null = null, room = 0;
type Moving = { speed: number; time: number; belt: number; turned: number; far: number; high: number };
const states = new WeakMap<Building, Moving>();
const stand = new T.Object3D(), house = new T.Object3D(), boom = new T.Object3D(), piece = new T.Object3D(), pose = new T.Matrix4(), tint = new T.Color(), a = new T.Vector3(), b2 = new T.Vector3(), Z = new T.Vector3(0, 0, 1);
stand.add(house); house.add(boom); boom.position.set(0, QUARRY.pin.y, QUARRY.pin.z);

function make(many: number): void {
  if (parts) for (const m of Object.values(parts)) { scene.remove(m); m.geometry.dispose(); m.dispose(); }
  room = many + 1;
  const add = (list: Parameters<typeof model>[0], n: number) => { const m = new T.InstancedMesh(model(list).solid, kitMaterial, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
  parts = { house: add(houseParts(LOOK.accent), room), outer: add(outerParts(LOOK.accent), room), inner: add(innerParts(LOOK.accent), room), wheel: add(wheelParts(LOOK.accent), room), cable: add(cableParts(), room * 2), pile: add(pileParts(), room * 2), lump: add(lumpParts(), room * LUMPS) };
  for (const k of ['house', 'outer', 'inner', 'wheel'] as const) canWear([parts[k]], room);
  parts.lump.castShadow = parts.cable.castShadow = parts.pile.castShadow = false; // the heaps lie inside their bins
}
/** One whole quarry standing still, for menus and pictures. In the world the moving parts are drawn below, for all of them at once. */
export function stillQuarry(accent: string, level: 1 | 2 | 3): T.Group {
  const all = meshes(buildingModel.quarry(accent, level)), turning = new T.Group(), arm = new T.Group(), long = QUARRY.outer + QUARRY.inner - 3;
  const add = (to: T.Group, list: Parameters<typeof model>[0], z = 0) => { const m = meshes(model(list)); m.position.z = z; to.add(m); };
  add(turning, houseParts(accent)); add(arm, outerParts(accent)); add(arm, innerParts(accent), long - QUARRY.inner); add(arm, wheelParts(accent), long);
  arm.position.set(0, QUARRY.pin.y, QUARRY.pin.z); arm.rotation.x = 0.16;
  turning.add(arm); turning.rotation.y = 0.35; all.add(turning);
  return all;
}
/** dug: State.seams, how much of every pillar is gone. */
export function showQuarries(all: { b: Building; digging: boolean }[], s: { seams?: Record<string, number> }, eye: Point, d: number): void {
  all = all.filter(o => o.b.built >= 1);
  if (!all.length) { if (parts) for (const m of Object.values(parts)) m.visible = false; return; }
  if (all.length > room) make(all.length);
  const p = parts!, count = { house: 0, outer: 0, inner: 0, wheel: 0, cable: 0, pile: 0, lump: 0 };
  const put = (which: Part, m: T.Matrix4) => { p[which].setMatrixAt(count[which]++, m); };
  for (const { b, digging } of all) {
    const crag = crags[b.seam! - PILLARS], share = crag ? pillarLeft(s, crag) / pillarUnits(crag) : 0, ground = groundAt(b.x, b.z);
    let m = states.get(b);
    if (!m) states.set(b, m = { speed: digging ? 1 : 0, time: b.id * 3, belt: 0, turned: 0, far: 0, high: 0 });
    m.speed = lerp(m.speed, digging ? 1 : 0, min(1, d * 0.6));
    m.time += d * m.speed; m.turned += d * m.speed * 1.5; m.belt += d * m.speed * BELT;
    // The wheel cuts the near face, up and down a little, and goes further in and down as the rock is used up.
    const swing = sin(m.time * 0.21) * lerp(0.2, 0.3, share), pit = crag ? groundAt(crag.x, crag.z) - ground : 0, size = crag?.size ?? 1;
    const far = clamp(TO_PIT - QUARRY.pin.z - lerp(0.6, 3.2 * size + 0.9, share ** 0.6) + sin(m.time * 0.35) * 0.4, QUARRY.inner + 0.3, QUARRY.outer + QUARRY.inner - 0.5);
    const high = pit + QUARRY.wheel * 0.95 + share * size * 2.6 * (0.55 + 0.45 * sin(m.time * 0.13)) - QUARRY.pin.y, ease = m.far ? min(1, d * 0.8) : 1;
    m.far = lerp(m.far, far, ease); m.high = lerp(m.high, high, ease);
    stand.position.set(b.x, ground, b.z); stand.rotation.y = b.angle;
    house.rotation.y = swing;
    boom.rotation.x = -atan2(m.high, m.far);
    stand.updateMatrixWorld(true);
    const long = hypot(m.far, m.high), out = long - QUARRY.inner;
    for (const k of ['house', 'outer', 'inner', 'wheel'] as const) setWear(p[k], count[k], b, b.id);
    put('house', house.matrixWorld); put('outer', boom.matrixWorld);
    const on = (which: Part, x: number, y: number, z: number, rx = 0) => { piece.position.set(x, y, z); piece.rotation.set(rx, 0, 0); piece.scale.set(1, 1, 1); piece.updateMatrix(); put(which, pose.multiplyMatrices(boom.matrixWorld, piece.matrix)); };
    on('inner', 0, 0, out); on('wheel', 0, 0, long, m.turned);
    for (const side of [-0.42, 0.42]) {
      a.set(side * 0.3, QUARRY.mast.y, QUARRY.mast.z).applyMatrix4(house.matrixWorld); b2.set(side * 1.1, 0.5, QUARRY.eye).applyMatrix4(boom.matrixWorld).sub(a);
      piece.position.copy(a); piece.scale.set(1, 1, b2.length()); piece.quaternion.setFromUnitVectors(Z, b2.normalize()); piece.updateMatrix(); put('cable', piece.matrix);
    }
    // Two heaps in the yard. Each bin holds half of what the quarry can keep.
    const level = levelOf(b), half = GAIN.yard[level - 1] / 2;
    heapsOf(level).forEach((h, i) => {
      const full = min(1, (b.tray?.[i ? 'sand' : 'stone'] ?? 0) / half);
      if (full <= 0) return;
      p.pile.setColorAt(count.pile, tint.set(LOOK.mineral[i ? 'sand' : 'stone']).multiplyScalar(0.5));
      piece.position.set(h.x, 0.5 + h.high * (0.12 + full * 0.76), h.z); piece.rotation.set(0, 0, 0); piece.scale.set(h.wide, 1.3, h.deep); piece.updateMatrix(); put('pile', pose.multiplyMatrices(stand.matrixWorld, piece.matrix));
    });
    if (distance(b, eye) < 90) for (let i = 0; i < LUMPS; i++) {
      const at = long - 1.4 - (m.belt + i / LUMPS * (long - 1.4)) % (long - 1.4);
      if (m.speed < 0.1 && i % 2) continue;
      p.lump.setColorAt(count.lump, tint.set(LOOK.mineral[i % 4 ? 'stone' : 'sand']).multiplyScalar(0.5));
      piece.position.set(((i * 0.382) % 1 - 0.5) * 0.4, 0.16, at); piece.rotation.set(i, i * 2.1, i * 0.7); piece.scale.setScalar(0.8 + (i * 0.618 % 1) * 0.6); piece.updateMatrix(); put('lump', pose.multiplyMatrices(boom.matrixWorld, piece.matrix));
    }
    if (m.speed > 0.5 && distance(b, eye) < 80 && random() < d * 14) { a.set(0, -0.6, long + 0.7).applyMatrix4(boom.matrixWorld); kickDust(a.x, a.y, a.z, 1, 2.4, 1.8, 0.6); }
  }
  for (const [k, m] of Object.entries(p) as [Part, T.InstancedMesh][]) { m.count = count[k]; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}
