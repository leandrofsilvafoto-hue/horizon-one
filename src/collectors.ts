// Moves the organic collectors: arms sweep round the vent, brushes roll, the harvest rises through the glass, and the bin fills. One set of shapes for all.
import * as T from 'three';
import { distance, lerp, type Point } from './maths.ts';
import { LOOK } from './look.ts';
import { model } from './models.ts';
import { groundAt } from './planet.ts';
import { COLLECT, armParts, blobParts, brushParts, fluidShape } from './collector.ts';
import { pileParts } from './rig.ts';
import type { RigNow } from './rigs.ts';
import { levelOf, type Building } from './state.ts';
import { kitMaterial } from './surfaces.ts';
import { scene } from './world.ts';

const { sin, cos, min, max } = Math;
type Part = 'arm' | 'brush' | 'pile' | 'fluid' | 'blob';
const BLOBS = 9, RISE = 0.45; // in each column, and metres a second
let parts: Record<Part, T.InstancedMesh> | null = null, room = 0;
const states = new WeakMap<Building, { speed: number; turned: number }>();
const stand = new T.Object3D(), piece = new T.Object3D(), pose = new T.Matrix4(), tint = new T.Color();
piece.rotation.order = 'YXZ';
/** The liquid in the glass gives off a little light of its own. */
const fluidMaterial = new T.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false });

function make(many: number): void {
  if (parts) for (const m of Object.values(parts)) { scene.remove(m); m.geometry.dispose(); m.dispose(); }
  room = Math.ceil(many / 4) * 4;
  const add = (shape: T.BufferGeometry, n: number, material: T.Material = kitMaterial) => { const m = new T.InstancedMesh(shape, material, room * n); m.castShadow = m.receiveShadow = material === kitMaterial; m.frustumCulled = false; scene.add(m); return m; };
  parts = { arm: add(model(armParts(LOOK.accent)).solid, 4), brush: add(model(brushParts()).solid, 4), pile: add(model(pileParts()).solid, 1), fluid: add(fluidShape(), 3, fluidMaterial), blob: add(model(blobParts()).solid, 3 * BLOBS) };
  parts.blob.castShadow = false;
}
export function showCollectors(list: RigNow[], eye: Point, d: number): void {
  list = list.filter(r => r.b.built >= 1);
  if (!list.length) { if (parts) for (const m of Object.values(parts)) m.visible = false; return; }
  if (list.length > room) make(list.length);
  const p = parts!, count = { arm: 0, brush: 0, pile: 0, fluid: 0, blob: 0 }, { glass } = COLLECT;
  const put = (which: Part, x: number, y: number, z: number, colour?: string, shade = 1) => { if (colour) p[which].setColorAt(count[which], tint.set(colour).multiplyScalar(shade)); piece.position.set(x, y, z); piece.updateMatrix(); p[which].setMatrixAt(count[which]++, pose.multiplyMatrices(stand.matrix, piece.matrix)); piece.rotation.set(0, 0, 0); piece.scale.set(1, 1, 1); };
  for (const { b, digging, full, colour } of list) {
    let s = states.get(b);
    if (!s) states.set(b, s = { speed: digging ? 1 : 0, turned: b.id });
    s.speed = lerp(s.speed, digging ? 1 : 0, min(1, d * 0.8));
    s.turned += d * s.speed;
    const level = levelOf(b), up = COLLECT.up[level - 1], arms = COLLECT.arms[level - 1], bin = COLLECT.bin[level - 1], near = distance(b, eye) < 90;
    stand.position.set(b.x, groundAt(b.x, b.z), b.z); stand.rotation.y = b.angle; stand.updateMatrix();
    for (let i = 0; i < arms; i++) {
      // Each arm swings a little back and forth as it goes round, like a hand feeling its way.
      const a = i / arms * 2 * Math.PI + s.turned * 0.45 + sin(s.turned * 1.3 + i * 2) * 0.16, lift = 0.05 + sin(s.turned * 2.1 + i * 1.7) * 0.04;
      piece.rotation.y = a; piece.scale.y = 1 + up * 0.27; put('arm', 0, lift, 0);
      piece.rotation.set(0, a, -s.turned * 5); put('brush', sin(a) * 1.25, 0.42 + lift, cos(a) * 1.25);
    }
    if (full > 0.01) { piece.scale.set(bin.wide, 1, bin.deep); put('pile', bin.x, 0.42 + bin.high * min(1, full) * 0.86, bin.z, colour, 0.5); }
    // The glass shows how much is in store, and lumps of the harvest drift up through it.
    const high = (glass.to - glass.from) * max(0.12, min(1, full * 0.8 + 0.2));
    COLLECT.columns[level - 1].forEach(([x, , z], c) => {
      piece.scale.y = high; put('fluid', x, glass.from, z, colour, 0.2);
      if (near) for (let i = 0; i < BLOBS; i++) {
        const t = (i / BLOBS + s.turned * RISE / high * (0.8 + c * 0.15)) % 1, turn = i * 2.4 + s.turned * 0.7, wide = 0.08 + (i * 0.618 % 1) * 0.16;
        piece.rotation.set(turn, i, turn * 0.6); piece.scale.setScalar(min(1, t * 6, (1 - t) * 6) * (0.5 + (i * 0.382 % 1) * 0.7) + 0.01);
        put('blob', x + sin(turn) * wide, glass.from + 0.08 + t * (high - 0.16), z + cos(turn) * wide, colour, 0.9);
      }
    });
  }
  for (const [k, m] of Object.entries(p) as [Part, T.InstancedMesh][]) { m.count = count[k]; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}
