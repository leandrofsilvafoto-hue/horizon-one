// The vehicles. Their shapes are modelled in Blender by the scripts in tools/blender and arrive as files; colours, finishes, lettering and moving parts are given here.
import * as T from 'three';
import { LOOK } from './look.ts';
import { decal, decalMaterial } from './models.ts';
import { packed, type Paint } from './packed.ts';
import { clamp, lerp } from './maths.ts';
import cannonFile from './scans/cannon.bin?url';
import diggerFile from './scans/digger.bin?url';
import lightFile from './scans/light.bin?url';
import heavyFile from './scans/rover.bin?url';
import { kitMaterial } from './surfaces.ts';
import { wearAlone } from './worn.ts';
import type { VehicleKind } from './vehicles.ts';

const C = LOOK.model, { PI, sin, cos, atan2, acos, hypot, min, max, sqrt } = Math;
/** Paints in the order of PAINTS in kit.py. The last number of a finish is how strongly it shines. Seams are modelled, so painted panelling is faint. */
const PAINTS: Paint[] = [
  [C.hull, [0.1, 0.36, 2.3, 0]], [LOOK.ship.pale, [0.15, 0.42, 2.45, 0]], [C.dark, [0.5, 0.5, 2.2, 0]], [C.band, [0.45, 0.42, 2.25, 0]], [C.frame, [0.75, 0.4, 0, 0]], [C.metal, [0.95, 0.28, 0, 0]],
  [LOOK.accent, [0.1, 0.4, 0, 0]], [C.solarCell, [0.9, 0.06, 0, 0]], [C.lamp, [0, 0.5, 0, 5]], [C.lamp, [0, 0.5, 0, 3]], [C.signal, [0, 0.5, 0, 4]], [C.tyre, [0, 0.88, 0, 0]],
  [C.drill, [1, 0.3, 0, 0]], [LOOK.ship.gold, [1, 0.26, 0, 0]], [C.cloth, [0, 0.85, 0, 0]], [C.screen, [0, 0.3, 0, 1]],
];

/** The parts in each file, in the order its script writes them. */
const FILES = { heavy: [heavyFile, 'body', 'wheel', 'arm', 'rack'], light: [lightFile, 'body', 'wheel'], cannon: [cannonFile, 'base', 'gun', 'siege'], digger: [diggerFile, 'base', 'pad', 'house', 'boom', 'stick', 'bucket', 'barrel', 'rod'] } as const;
/** Every vehicle of a kind shares these. They are empty until the file is here. */
const shapes: Record<string, T.BufferGeometry> = {};
for (const [kind, [file, ...names]] of Object.entries(FILES)) for (const [n, s] of Object.entries(packed(file, names, PAINTS))) shapes[kind + n] = s;

const solid = (name: string): T.Mesh => {
  const m = new T.Mesh(shapes[name], kitMaterial);
  m.castShadow = m.receiveShadow = true;
  return m;
};
/** Where the wheels of a vehicle stand, and how far apart its corners are. */
export const STAND = {
  heavy: { x: 1.45, z: [-2, 0, 2], r: 0.74, ahead: 2.2, side: 1.4 }, light: { x: 0.8, z: [-1, 1], r: 0.44, ahead: 1, side: 0.8 }, digger: { x: 1.34, z: [] as number[], r: 0.45, ahead: 1.7, side: 1.34 },
} as const;
export type VehicleMesh = { kind: VehicleKind; group: T.Group; body: T.Group; wheels: T.Mesh[]; arm?: T.Mesh; rack?: T.Mesh; cannon?: { ring: T.Group; gun: T.Group; barrels: T.Mesh[] }; digger?: DiggerMesh; wear?: ReturnType<typeof wearAlone> };

export function makeVehicle(kind: VehicleKind): VehicleMesh {
  const group = new T.Group(), body = new T.Group(), made: VehicleMesh = { kind, group, body, wheels: [] };
  group.add(body);
  group.rotation.order = 'YXZ';
  const letter = (to: T.Object3D, ...words: ReturnType<typeof decal>[]) => to.add(...words.map(d => new T.Mesh(d.shape, decalMaterial(d))));
  if (kind === 'digger') made.digger = makeDigger(body, letter);
  else body.add(solid(kind + 'body'));
  if (kind === 'heavy') {
    letter(body, ...[-1, 1].flatMap(s => [
      decal('@HELIX', 0.62, 0.16, [s * 1.256, 2.03, -1.48], 0, s * PI / 2, C.dark), decal('07', 0.34, 0.24, [s * 1.236, 2.02, -2.72], 0, s * PI / 2, C.dark),
      decal('PRESSURISED\nCABIN', 0.34, 0.1, [s * 1.274, 1.72, 1.55], 0, s * PI / 2, C.dark),
    ]), decal('@', 0.3, 0.3, [-0.33, 3.262, 1.52], -PI / 2, 0, C.hull), decal('07', 0.42, 0.3, [0.42, 3.262, 1.62], -PI / 2, 0, C.hull));
    body.add(made.arm = solid('heavyarm'), made.rack = solid('heavyrack'));
    const ring = new T.Group(), gun = new T.Group(), barrels = [solid('cannongun'), solid('cannonsiege')];
    ring.position.set(0, 3.25, 0.3); gun.position.y = 0.62;
    gun.add(...barrels); ring.add(solid('cannonbase'), gun); body.add(ring);
    made.cannon = { ring, gun, barrels };
  }
  if (kind === 'light') letter(body, ...[-1, 1].map(s => decal('@HELIX', 0.32, 0.085, [s * 0.632, 0.88, -1.19], 0, s * PI / 2, C.dark)), decal('03', 0.15, 0.11, [0, 0.93, 1.29], -1.03, 0, C.dark));
  const { x, z, r } = STAND[kind];
  for (const s of [-x, x]) for (const along of z) {
    const w = solid(kind + 'wheel');
    w.position.set(s, r, along);
    w.rotation.order = 'YXZ'; // steer, then roll
    group.add(w);
    made.wheels.push(w);
  }
  made.wear = wearAlone(group);
  return made;
}
/** The equipment is only seen once it has been made. */
export function fit(v: VehicleMesh, arm: boolean, rack: boolean, cannon: 0 | 1 | 2 = 0): void {
  if (v.arm) v.arm.visible = arm;
  if (v.rack) v.rack.visible = rack;
  if (v.cannon) { v.cannon.ring.visible = cannon > 0; v.cannon.barrels.forEach((b, i) => b.visible = cannon === i + 1); }
}
/** Point the cannon. yaw: from straight ahead. since: seconds since it fired, when it is thrown back. */
export function aimCannon(v: VehicleMesh, yaw: number, pitch: number, since: number): void {
  if (!v.cannon) return;
  v.cannon.ring.rotation.y = yaw;
  v.cannon.gun.rotation.x = -pitch;
  v.cannon.gun.position.z = -0.38 * Math.exp(-since * 5);
}

/* ---------- The excavator ---------- */
// The pins, as in tools/blender/digger.py. boom and stick: how long each is between its pins. Rams run from a place on one part to a place on the next, as [height, forwards].
const DIGGER = { pin: [-0.12, 1.88, 0.92], boom: 2.95, stick: 1.62, drop: 0.02, axle: 0.52, half: 1.75, turn: 0.5, pads: 37, skip: { x: 0, y: 1.05, z: -3.1, wide: 1.9, deep: 1.25, high: 0.78 } } as const;
const PADS = DIGGER.pads, LOOP = DIGGER.half * 4 + 2 * PI * DIGGER.turn;
/** How the arm stands. swing: the house on its ring. far, high: the pin of the bucket, metres ahead of the middle and above the ground. curl: 0 with its mouth towards the machine, 1.5 with the load held level, below 0 to tip it out. */
export type Reach = { swing: number; far: number; high: number; curl: number };
/** Folded up for driving and for the garage. */
export const FOLDED: Reach = { swing: 0, far: 3.1, high: 1.75, curl: 1.5 };
type Ram = { barrel: T.Mesh; rod: T.Mesh };
type DiggerMesh = { house: T.Group; boom: T.Group; stick: T.Group; bucket: T.Group; rams: Ram[]; pads: T.InstancedMesh; load: T.Mesh; now: Reach; along: [number, number] };
const piece = new T.Object3D();

function makeDigger(body: T.Group, letter: (to: T.Object3D, ...words: ReturnType<typeof decal>[]) => void): DiggerMesh {
  const part = (name: string) => { const g = new T.Group(); g.add(solid('digger' + name)); return g; };
  const house = part('house'), boom = part('boom'), stick = part('stick'), bucket = part('bucket'), rams = [0, 1, 2, 3].map(() => ({ barrel: solid('diggerbarrel'), rod: solid('diggerrod') }));
  boom.position.set(...DIGGER.pin);
  stick.position.set(0, DIGGER.drop, DIGGER.boom);
  bucket.position.set(0, 0, DIGGER.stick);
  body.add(solid('diggerbase'), house);
  house.add(boom); boom.add(stick); stick.add(bucket);
  house.add(rams[0].barrel, rams[1].barrel); boom.add(rams[0].rod, rams[1].rod, rams[2].barrel); stick.add(rams[2].rod, rams[3].barrel); bucket.add(rams[3].rod);
  const pads = new T.InstancedMesh(shapes.diggerpad, kitMaterial, PADS * 2);
  pads.receiveShadow = true; // no shadow of their own: they lie under the covers and the frame
  pads.frustumCulled = false;
  const load = new T.Mesh(heap(), kitMaterial);
  load.position.set(DIGGER.skip.x, DIGGER.skip.y, DIGGER.skip.z);
  load.receiveShadow = true;
  load.visible = false;
  body.add(pads, load);
  letter(house, ...[-1, 1].map(s => decal('@HELIX', 0.5, 0.13, [s * 1.2, 2.24, -0.33], 0, s * PI / 2, C.dark)), decal('EX-2', 0.46, 0.2, [0, 1.95, -1.688], 0, PI, C.dark));
  letter(body, decal('@HELIX', 0.86, 0.22, [0, 1.44, -3.755], -0.24, PI, C.dark));
  const made: DiggerMesh = { house, boom, stick, bucket, rams, pads, load, now: { ...FOLDED }, along: [0, 0] };
  poseDigger(made, FOLDED);
  rollTracks(made, 0, 0);
  return made;
}
/** A heap of broken rock, one metre across and high, to be stretched over whatever it lies in. */
function heap(): T.BufferGeometry {
  const g = new T.IcosahedronGeometry(0.5, 7), p = g.attributes.position, n = p.count, bump = (x: number, z: number) => sin(x * 19 + z * 7) * 0.018 + sin(z * 29 - x * 13) * 0.014 + sin(x * 61 + z * 37) * 0.008 + sin(z * 71 - x * 53) * 0.006;
  for (let i = 0; i < n; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), k = (v: number) => clamp(v * 1.42, -0.5, 0.5); p.setXYZ(i, k(x), y > 0 ? y * 1.1 + bump(x, z) : 0, k(z)); }
  // Smooth, so that it reads as a heap of loose ground and not as one cut block.
  const slope = (x: number, z: number) => { const e = 0.02, h = (u: number, w: number) => 0.55 * sqrt(max(0, 1 - 4 * (u * u + w * w) / 2.02)) + bump(u, w); return [h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)]; };
  for (let i = 0; i < n; i++) { const [x, y, z] = slope(p.getX(i) / 1.42, p.getZ(i) / 1.42), l = hypot(x, y, z); g.attributes.normal.setXYZ(i, x / l, y / l, z / l); }
  const stone = new T.Color(LOOK.mineral.stone).multiplyScalar(0.36), colours = new Float32Array(n * 3), finish = new Float32Array(n * 4), tone = new T.Color();
  for (let i = 0; i < n; i++) { tone.copy(stone).multiplyScalar(0.9 + bump(p.getZ(i) * 2.3, p.getX(i) * 2.3) * 7).toArray(colours, i * 3); finish.set([0, 0.95, 0, 0], i * 4); }
  g.setAttribute('color', new T.BufferAttribute(colours, 3)); g.setAttribute('finish', new T.BufferAttribute(finish, 4)); g.setAttribute('panel', new T.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}

const from = new T.Vector3(), to = new T.Vector3(), way = new T.Vector3(), Z = new T.Vector3(0, 0, 1);
/** Stand a ram between a place on one part and a place on the next. a, b: [side, height, forwards]. */
function setRam(r: Ram, a: readonly [number, number, number], b: readonly [number, number, number], lower: T.Object3D, upper: T.Object3D, long: number): void {
  from.set(...a); to.set(...b);
  r.barrel.position.copy(from); r.rod.position.copy(to);
  upper.updateMatrix();
  way.copy(to).applyMatrix4(upper.matrix).sub(from); // both in the lower part's own space
  const far = way.length();
  way.normalize();
  r.barrel.quaternion.setFromUnitVectors(Z, way); r.barrel.scale.setZ(long);
  r.rod.quaternion.copy(upper.quaternion).invert().multiply(r.barrel.quaternion); r.rod.scale.setZ(min(long * 1.1, far * 0.94));
  void lower;
}
/** Bend the arm so that the pin of the bucket is where it is wanted, or as near to it as the arm allows. */
export function poseDigger(m: DiggerMesh, at: Reach): void {
  m.now = { ...at };
  const [, py, pz] = DIGGER.pin, a = DIGGER.boom, b = DIGGER.stick, z = at.far - pz, y = at.high - py, far = clamp(hypot(z, y), 1.55, a + b - 0.02), lift = atan2(y, z);
  const up = lift + acos(clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1)), fold = acos(clamp((a * a + b * b - far * far) / (2 * a * b), -1, 1)), down = up - (PI - fold); // both seen from level
  m.house.rotation.y = at.swing;
  m.boom.rotation.x = -up;
  m.stick.rotation.x = up - down;
  m.bucket.rotation.x = down + at.curl;
  for (const [i, s] of [[0, -0.33], [1, 0.33]] as const) setRam(m.rams[i], [DIGGER.pin[0] + s, 1.52, 1.27], [i ? 0.23 : -0.23, 0.47, 1.42], m.house, m.boom, 0.86);
  setRam(m.rams[2], [0, 0.88, 1.45], [0, 0.12, -0.52], m.boom, m.stick, 0.72);
  setRam(m.rams[3], [0, 0.32, 0.35], [0, 0.24, 0.07], m.stick, m.bucket, 0.74);
}
/** Move the tracks on. left, right: metres each has gone. */
export function rollTracks(m: DiggerMesh, left: number, right: number): void {
  const { half, turn, axle } = DIGGER;
  m.along = [((m.along[0] + left) % LOOP + LOOP) % LOOP, ((m.along[1] + right) % LOOP + LOOP) % LOOP];
  for (let s = 0; s < 2; s++) for (let i = 0; i < PADS; i++) {
    // Along the ground to the back, up and round, forwards over the top, and down in front.
    let at = (m.along[s] + i / PADS * LOOP) % LOOP;
    let y: number, z: number, a: number;
    if (at < half * 2) { y = -turn; z = half - at; a = 0; }
    else if ((at -= half * 2) < PI * turn) { a = at / turn; y = -turn * cos(a); z = -half - turn * sin(a); }
    else if ((at -= PI * turn) < half * 2) { a = PI; y = turn; z = -half + at; }
    else { at -= half * 2; a = PI + at / turn; y = -turn * cos(a); z = half - turn * sin(a); }
    piece.position.set(s ? -STAND.digger.x : STAND.digger.x, axle + y, z);
    piece.rotation.x = a;
    piece.updateMatrix();
    m.pads.setMatrixAt(s * PADS + i, piece.matrix);
  }
  m.pads.instanceMatrix.needsUpdate = true;
}
/** How much lies in the skip, 0 to 1. */
export function loadSkip(m: DiggerMesh, full: number): void {
  const s = DIGGER.skip;
  m.load.visible = full > 0.005;
  m.load.scale.set(lerp(s.wide * 0.7, s.wide * 1.1, full), (0.35 + 0.75 * full) * s.high * 1.6, lerp(s.deep * 0.6, s.deep * 1.0, full));
}
