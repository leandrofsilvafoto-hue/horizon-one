// Moves the mining rigs: the drill goes round and down, the pumps turn, and the bin fills. One set of shapes for all rigs.
import * as T from 'three';
import { distance, lerp, type Point } from './maths.ts';
import { LOOK } from './look.ts';
import { model } from './models.ts';
import { groundAt } from './planet.ts';
import { RIG, drillParts, pileParts, wheelParts } from './rig.ts';
import { levelOf, type Building } from './state.ts';
import { kitMaterial } from './surfaces.ts';
import { kickDust, scene } from './world.ts';

const { sin, cos, min, random } = Math;
/** What a rig is doing: digging or not, how full its bin is, and the colour of what it digs. */
export type RigNow = { b: Building; digging: boolean; full: number; colour: string };
type Part = 'head' | 'string' | 'wheel' | 'pile';
let parts: Record<Part, T.InstancedMesh> | null = null, room = 0;
/** How fast each rig runs, how far its drill has turned, and how long it has been going down. */
const states = new WeakMap<Building, { speed: number; turned: number; stroke: number }>();
const stand = new T.Object3D(), piece = new T.Object3D(), pose = new T.Matrix4(), tint = new T.Color();
const DOWN = 16, UP = 3; // seconds the head takes to go down, and to come back up

function make(many: number): void {
  if (parts) for (const m of Object.values(parts)) { scene.remove(m); m.geometry.dispose(); m.dispose(); }
  room = Math.ceil(many / 4) * 4;
  const { head, string } = drillParts(LOOK.accent), add = (list: Parameters<typeof model>[0], n: number) => { const m = new T.InstancedMesh(model(list).solid, kitMaterial, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
  parts = { head: add(head, room), string: add(string, room), wheel: add(wheelParts(LOOK.accent), room * 2), pile: add(pileParts(), room) };
}
export function showRigs(rigs: RigNow[], eye: Point, d: number): void {
  rigs = rigs.filter(r => r.b.built >= 1);
  if (!rigs.length) { if (parts) for (const m of Object.values(parts)) m.visible = false; return; }
  if (rigs.length > room) make(rigs.length);
  const p = parts!, count = { head: 0, string: 0, wheel: 0, pile: 0 };
  const put = (which: Part, x: number, y: number, z: number) => { piece.position.set(x, y, z); piece.updateMatrix(); p[which].setMatrixAt(count[which]++, pose.multiplyMatrices(stand.matrix, piece.matrix)); piece.rotation.set(0, 0, 0); piece.scale.set(1, 1, 1); };
  for (const { b, digging, full, colour } of rigs) {
    let s = states.get(b);
    if (!s) states.set(b, s = { speed: digging ? 1 : 0, turned: b.id, stroke: b.id * 5 % DOWN });
    s.speed = lerp(s.speed, digging ? 1 : 0, min(1, d * 0.8));
    s.turned += d * s.speed * 5.5;
    s.stroke = (s.stroke + d * s.speed) % (DOWN + UP);
    const t = s.stroke < DOWN ? s.stroke / DOWN : 1 - (s.stroke - DOWN) / UP, y = lerp(RIG.high, RIG.low, t) + sin(s.turned * 7) * 0.012 * s.speed, level = levelOf(b), { x, z } = RIG.hole, bin = RIG.bin[level - 1], ground = groundAt(b.x, b.z);
    stand.position.set(b.x, ground, b.z); stand.rotation.y = b.angle; stand.updateMatrix();
    put('head', x, y, z);
    piece.rotation.y = s.turned; put('string', x, y, z);
    for (const [wx, wy, wz] of RIG.pumps[level - 1]) { piece.rotation.z = s.turned * 0.8 * Math.sign(wx); put('wheel', wx, wy, wz); }
    if (full > 0.01) { p.pile.setColorAt(count.pile, tint.set(colour).multiplyScalar(0.55)); piece.scale.set(bin.wide, 1, bin.deep); put('pile', bin.x, 0.5 + bin.high * min(1, full) * 0.86, bin.z); }
    // Dust from the hole, close enough to be seen.
    if (s.speed > 0.5 && t < 1 && distance(b, eye) < 70 && random() < d * 9) kickDust(b.x + sin(b.angle) * z + cos(b.angle) * x, ground + 0.6, b.z + cos(b.angle) * z - sin(b.angle) * x, 1, 1.8, 1.3, 1);
  }
  for (const [k, m] of Object.entries(p) as [Part, T.InstancedMesh][]) { m.count = count[k]; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}
