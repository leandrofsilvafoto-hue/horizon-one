// The people: one smooth body with a skeleton inside, and how it walks, runs, works and stands about.
import * as T from 'three';
import type { WeaponId } from './data.ts';
import { DRILL, makeDrill } from './drill.ts';
import { GUNS, makeGun } from './guns.ts';
import { LOOK } from './look.ts';
import { clamp, distance, lerp } from './maths.ts';
import { decalMaterial, model, type Finish, type Model, type Part } from './models.ts';
import { clothMaterial, pieceShape, suitShape } from './clothes.ts';
import { GEAR, type ArmourSlot, type GearId } from './gear.ts';
import { kitMaterial } from './surfaces.ts';
import type { Spot } from './models.ts';

const { sin, cos, min, max, exp, PI } = Math;
const C = LOOK.model;

/* ---------- Skeleton ---------- */
// Everything is modelled standing, arms held out a little from the body. The nose points along +z.
const JOINTS = {
  hips: [null, 0, 1.03, 0], waist: ['hips', 0, 1.174, -0.01], chest: ['waist', 0, 1.36, -0.02], head: ['chest', 0, 1.6, 0.01],
  armL: ['chest', 0.214, 1.49, 0.019], elbowL: ['armL', 0.346, 1.261, 0.014], handL: ['elbowL', 0.487, 1.017, 0.042],
  armR: ['chest', -0.214, 1.49, 0.019], elbowR: ['armR', -0.346, 1.261, 0.014], handR: ['elbowR', -0.487, 1.017, 0.042],
  legL: ['hips', 0.115, 1.009, -0.008], kneeL: ['legL', 0.122, 0.566, 0.029], footL: ['kneeL', 0.137, 0.099, 0.016],
  legR: ['hips', -0.115, 1.009, -0.008], kneeR: ['legR', -0.122, 0.566, 0.029], footR: ['kneeR', -0.137, 0.099, 0.016],
  gripL: ['handL', 0.536, 0.917, 0.047], tipL: ['gripL', 0.536, 0.891, 0.045], gripR: ['handR', -0.536, 0.917, 0.047], tipR: ['gripR', -0.536, 0.891, 0.045], // the fingers, at the knuckles and halfway
} as const;
type Joint = keyof typeof JOINTS;
const NAMES = Object.keys(JOINTS) as Joint[];
const at = (j: Joint): Spot => JOINTS[j].slice(1) as unknown as Spot;
const ARMOUR: Finish = [0.12, 0.44, 2.62, 0], RUBBER: Finish = [0.1, 0.6, 0, 0];

/* ---------- Lamps, badge and tool ---------- */
function fittings(accent: string): [Joint, Model][] {
  const shine = (w: number, h: number, d: number, colour: string, power: number, ...[x, y, z]: Spot): Part => ({ shape: new T.BoxGeometry(w, h, d), colour, at: [x, y, z], turn: [0, 0, 0], finish: [0, 0.5, 0, power] });
  const pin = (joint: Joint, parts: Part[], decals: Parameters<typeof model>[1] = []): [Joint, Model] => {
    const m = model(parts, decals), [x, y, z] = at(joint);
    m.solid.translate(-x, -y, -z);
    for (const d of m.decals) d.shape.translate(-x, -y, -z);
    return [joint, m];
  };
  return [
    pin('chest', [shine(0.05, 0.007, 0.008, C.airGlow, 3, -0.06, 1.553, -0.21), shine(0.016, 0.007, 0.008, accent, 3, 0, 1.553, -0.21)]),
  ];
}
/** The pulse cutter, and what the crew builds and mends with. */
const toolModel = (): Model => {
  const p = (shape: T.BufferGeometry, colour: string, finish: Finish, x: number, y: number, z: number, rx = 0): Part => ({ shape, colour, at: [x, y, z], turn: [rx, 0, 0], finish });
  return model([
    p(new T.CapsuleGeometry(0.05, 0.3, 5, 16), C.cloth, ARMOUR, 0, 0, 0.12, PI / 2), p(new T.CapsuleGeometry(0.03, 0.2, 4, 12), C.dark, RUBBER, 0, -0.05, 0.02, 0.3), p(new T.CapsuleGeometry(0.028, 0.22, 4, 12), C.metal, [0.9, 0.3, 0, 0], 0, 0.01, 0.4, PI / 2),
    p(new T.TorusGeometry(0.05, 0.012, 8, 20), C.band, RUBBER, 0, 0, 0.3), p(new T.SphereGeometry(0.024, 12, 8), C.cutter, [0, 0.5, 0, 4], 0, 0.01, 0.55)]);
};

/* ---------- Movement ---------- */
/** A smooth loop through a few points, [when, value], with when from 0 to 1. */
const loop = (...keys: [number, number][]) => (t: number): number => {
  t -= Math.floor(t);
  const n = keys.length;
  let i = keys.findIndex(k => k[0] > t);
  i = i < 0 ? n - 1 : i - 1;
  const k = (j: number): [number, number] => { const m = ((j % n) + n) % n; return [keys[m][0] + (j - m) / n, keys[m][1]]; };
  const [a, b, c, d] = [k(i - 1), k(i), k(i + 1), k(i + 2)], long = c[0] - b[0], u = (t - b[0]) / long;
  const m1 = (c[1] - a[1]) / (c[0] - a[0]) * long, m2 = (d[1] - b[1]) / (d[0] - b[0]) * long, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * b[1] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * c[1] + (u3 - u2) * m2;
};
// Joint angles over one stride, in degrees, from the moment the heel lands. [walking, running]
const HIP = [loop([0, 28], [0.12, 23], [0.32, 2], [0.5, -12], [0.62, -2], [0.78, 24], [0.9, 31]), loop([0, 34], [0.14, 20], [0.36, -18], [0.48, -12], [0.66, 32], [0.82, 54], [0.92, 46])];
const KNEE = [loop([0, 5], [0.13, 18], [0.36, 6], [0.5, 32], [0.7, 62], [0.86, 28], [0.95, 5]), loop([0, 20], [0.14, 42], [0.34, 20], [0.48, 58], [0.64, 100], [0.8, 74], [0.93, 24])];
const ANKLE = [loop([0, 2], [0.08, -5], [0.3, 7], [0.46, 9], [0.62, -18], [0.76, 2], [0.9, 3]), loop([0, 6], [0.15, 22], [0.36, -20], [0.5, -16], [0.72, 4], [0.9, 8])];

/** What somebody works with: the drill takes both hands. */
export type ToolKind = 'drill' | 'cutter';
/** aim: the weapon is up, not held low. pitch: how far up it points, in radians. tool: what they work with. still: they only hold it. */
export type Mood = { tool?: ToolKind; still?: boolean; x: number; z: number; heading: number; working: boolean; aim?: boolean; pitch?: number };
export type Man = {
  group: T.Group;
  /** Move the body to suit how fast it is going. x, z and heading say where it is now. */
  move(m: Mood, d: number, walkSpeed?: number): void;
  /** Which weapons they wear, and which of the two is in their hands. */
  wear(primary: WeaponId | null, sidearm: WeaponId | null, out: WeaponId | null): void;
  /** Which armour they wear: the pieces, in any order. */
  dress(pieces: readonly GearId[]): void;
  /** The weapon in hand has just fired. kick: 0 to 1. */
  kick(kick: number): void;
  /** Where shots leave the weapon in hand, in the world. */
  muzzle(): T.Vector3 | null;
  /** Where the tip of the drill is, in the world, and how hard it pushes, 0 to 1. Null while they hold no drill, or it does not turn. */
  bite(): { at: T.Vector3; push: number } | null;
  /** Draw the finer or the simpler body. */
  close(near: boolean): void;
  /** Flat on the back, feet at the group's place and the head behind them. */
  lie(d: number): void;
  /** At the wheel of an open vehicle. The hips are at the height of the seat, in the group's own space. steer: -1 to 1. */
  sit(seat: number, steer: number, d: number): void;
  /** Stand still in a natural way. */
  rest(time: number): void;
  discard(): void;
};
// Where the grip of a weapon is, from the chest: held low, and up to the shoulder.
const LOW: Spot = [-0.13, -0.17, 0.2], UP: Spot = [-0.095, 0.1, 0.23], UP_BIG: Spot = [-0.13, 0.03, 0.2], LOW_SMALL: Spot = [-0.05, -0.17, 0.27], UP_SMALL: Spot = [-0.035, 0.16, 0.43];
const unseen = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
/** One push of the drill: in slowly, leaning on it, and back out with a jerk. */
const PUSH = loop([0, 0], [0.16, 0.35], [0.5, 0.82], [0.74, 1], [0.86, 0.5], [0.94, 0.08]), PUSHES = 1.9; // seconds
const SLUNG = new T.Vector3(0.5, 0.866, 0), basis = new T.Matrix4(), aim = new T.Vector3(), joint = new T.Vector3(), fore = new T.Vector3(), rest = new T.Vector3();
const holsterModel = (): Model => model([
  { shape: new T.BoxGeometry(0.052, 0.17, 0.085), colour: C.dark, at: [-0.118, -0.185, 0.055], turn: [-0.06, 0, 0.08], finish: RUBBER }, { shape: new T.BoxGeometry(0.02, 0.24, 0.1), colour: C.band, at: [-0.088, -0.17, 0.03], turn: [0, 0, 0.08], finish: RUBBER },
  ...[-0.1, -0.24].map((y): Part => ({ shape: new T.BoxGeometry(0.06, 0.022, 0.1), colour: C.metal, at: [-0.112, y, 0.045], turn: [0, 0, 0.08], finish: ARMOUR }))]);
const X = new T.Vector3(1, 0, 0), Z = new T.Vector3(0, 0, 1), turnA = new T.Quaternion(), turnB = new T.Quaternion(), wide = new T.Vector3();
const DEG = PI / 180;

/** portrait: for a menu, where armour throws a shadow of its own. */
export function makeMan(accent: string, seed = 0, portrait = false): Man {
  const group = new T.Group();
  group.rotation.order = 'YXZ';
  const bones = Object.fromEntries(NAMES.map(n => [n, new T.Bone()])) as Record<Joint, T.Bone>;
  for (const n of NAMES) {
    const [parent] = JOINTS[n], [x, y, z] = at(n), from = parent ? at(parent) : [0, 0, 0];
    bones[n].position.set(x - from[0], y - from[1], z - from[2]);
    if (parent) bones[parent].add(bones[n]);
  }
  group.add(bones.hips);
  group.updateMatrixWorld(true);
  const skeleton = new T.Skeleton(NAMES.map(n => bones[n])), levels = ([0, 1] as const).map(l => {
    const body = new T.SkinnedMesh(suitShape(l, new Set()), clothMaterial('suit'));
    body.bind(skeleton);
    body.castShadow = body.receiveShadow = true;
    body.frustumCulled = false;
    group.add(body);
    return body;
  });
  levels[1].visible = false;
  const extras: T.BufferGeometry[] = [];
  const pin = (to: T.Object3D, m: Model) => {
    to.add(new T.Mesh(m.solid, kitMaterial), ...m.decals.map(d => new T.Mesh(d.shape, decalMaterial(d))));
    extras.push(m.solid, ...m.decals.map(d => d.shape));
  };
  for (const [joint, m] of fittings(accent)) pin(bones[joint], m);
  const tool = new T.Group();
  pin(tool, toolModel());
  group.add(tool);
  tool.visible = false;
  // The drill is only made for those who use one.
  let drill: ReturnType<typeof makeDrill> | null = null, holds: ToolKind = 'cutter', turns = 0, force = 0;
  const takeDrill = () => {
    drill = makeDrill();
    drill.group.rotation.order = 'YXZ';
    drill.group.traverse(o => { if (o instanceof T.Mesh) { o.castShadow = o.receiveShadow = false; } });
    const bar = new T.Mesh(new T.BoxGeometry(0.07, 0.11, 1.05), unseen); // throws its shadow, as for the weapons
    bar.position.set(0, 0.09, 0.4); bar.castShadow = true;
    drill.group.add(bar);
    extras.push(...drill.shapes, bar.geometry);
    group.add(drill.group);
    return drill;
  };
  /** Both hands on the drill, leaning into it. It shakes all the time it turns, and harder when it is pushed. */
  function holdDrill(w: number, d: number): void {
    const { group: o, bit } = drill ?? takeDrill(), k = clamp(w * 1.4, 0, 1), run = turns * turns, far = PUSH(time / PUSHES);
    force = run * far;
    bit.rotation.z -= d * 21 * turns;
    group.updateMatrixWorld(true);
    group.worldToLocal(bones.chest.getWorldPosition(o.position));
    const shake = run * (0.5 + force);
    o.position.x += -0.085 + sin(time * 83) * 0.0028 * shake;
    o.position.y += -0.3 + sin(time * 97 + 1) * 0.0042 * shake - 0.035 * force;
    o.position.z += 0.21 + sin(time * 71) * 0.0055 * shake + 0.1 * force;
    o.rotation.set(0.3 + 0.05 * force + sin(time * 89) * 0.006 * shake, 0.06 + sin(time * 1.7) * 0.02 * run, 0.05 * force + sin(time * 61) * 0.012 * shake);
    o.scale.setScalar(max(0.01, k) * 1.1); // a little larger than life, or it would be lost from up there
    o.updateMatrix();
    const wrist = (x: number, y: number, z: number) => aim.set(x, y, z).applyMatrix4(o.matrix), [fx, fy, fz] = DRILL.fore;
    reachFor('R', wrist(-0.004, -0.02, -0.085), k);
    bones.chest.updateMatrixWorld(true);
    reachFor('L', wrist(fx + 0.045, fy + 0.03, fz - 0.07), k);
    bones.handR.rotation.set(0.25 * k, 0, 0.12);
    bones.handL.rotation.set(0.1 * k, 0, -0.12);
    close('R', k * 0.85); close('L', k * 0.85);
  }

  // Armour goes over the suit and bends with the same bones.
  const plates = new Map<GearId, T.SkinnedMesh[]>();
  let closeBy = true;
  function dress(pieces: readonly GearId[]): void {
    for (const [id, both] of plates) if (!pieces.includes(id)) { for (const p of both) p.removeFromParent(); plates.delete(id); }
    const off = new Set(pieces.flatMap((id): ArmourSlot[] => GEAR[id].slot ? [GEAR[id].slot!] : []));
    levels.forEach((b, l) => { b.geometry = suitShape(l as 0 | 1, off); });
    for (const id of pieces) if (!plates.has(id)) plates.set(id, ([0, 1] as const).map((l, i) => {
      const { set, slot } = GEAR[id], p = new T.SkinnedMesh(pieceShape(set!, slot!, l), clothMaterial(set!));
      p.bind(skeleton, levels[0].bindMatrix); // without it, the pose of this moment would count as standing straight
      p.castShadow = portrait; // out on the planet the suit under it throws nearly the same shadow
      p.receiveShadow = true;
      p.frustumCulled = false;
      p.visible = closeBy === !i;
      group.add(p);
      return p;
    }));
  }

  // Weapons: in the hands, on the back, or on the thigh.
  const held = new T.Group(), guns = new Map<WeaponId, T.Group>();
  held.rotation.order = 'YXZ';
  group.add(held);
  let worn = '', inHand: WeaponId | null = null, armed = 0, raised = 0, pitch = 0, recoil = 0;
  function wear(primary: WeaponId | null, sidearm: WeaponId | null, out: WeaponId | null): void {
    const key = [primary, sidearm, out].join();
    if (key === worn) return;
    worn = key;
    if (out) inHand = out;
    for (const [id, o] of guns) if (id !== primary && id !== sidearm) { o.removeFromParent(); }
    for (const id of [primary, sidearm]) {
      if (!id) continue;
      let o = guns.get(id);
      if (!o) { // The shadow map is far coarser than a gun, and would cover it in its own shadow.
        guns.set(id, o = makeGun(id)); o.traverse(m => { if (m instanceof T.Mesh) { extras.push(m.geometry); m.receiveShadow = m.castShadow = false; } });
        // A plain bar throws the shadow for it, which nobody can tell apart on the ground.
        const long = GUNS[id].muzzle[2] + (id === 'pistol' ? 0.07 : 0.28), bar = new T.Mesh(new T.BoxGeometry(0.04, 0.09, long), unseen);
        bar.position.set(0, 0.07, GUNS[id].muzzle[2] - long / 2); bar.castShadow = true; extras.push(bar.geometry); o.add(bar);
      }
      if (id === out) { held.add(o); o.position.set(0, 0, 0); o.quaternion.identity(); }
      else if (id === primary) {
        // Slung across the air pack, muzzle over the left shoulder.
        bones.chest.add(o);
        const up = SLUNG, flat = wide.set(up.y, -up.x, 0);
        o.quaternion.setFromRotationMatrix(basis.makeBasis(Z, flat, up));
        o.position.set(0, 0.06, id === 'plasma' ? -0.3 : -0.27).addScaledVector(up, -0.13).addScaledVector(flat, -0.07);
      } else {
        // Down the right thigh, grip to the back.
        bones.legR.add(o);
        o.position.set(-0.118, -0.09, 0.0);
        o.rotation.set(PI / 2 + 0.06, 0, 0.08);
      }
    }
    if (sidearm && !holster) { holster = new T.Mesh(holsterModel().solid, kitMaterial); extras.push(holster.geometry); bones.legR.add(holster); }
    if (holster) holster.visible = !!sidearm;
  }
  let holster: T.Mesh | null = null;
  /** Bring a hand to a place in the group's own space, with the elbow down and out. much: 0 to 1. */
  function reachFor(s: 'L' | 'R', to: T.Vector3, much: number): void {
    const arm = bones[`arm${s}`], elbow = bones[`elbow${s}`], hand = bones[`hand${s}`], k = s === 'L' ? 1 : -1, l1 = elbow.position.length(), l2 = hand.position.length();
    const line = to.applyMatrix4(group.matrixWorld).applyMatrix4(basis.copy(bones.chest.matrixWorld).invert()).sub(arm.position), far = clamp(line.length(), 0.09, l1 + l2 - 0.004);
    line.normalize();
    const bend = (l1 * l1 + far * far - l2 * l2) / (2 * l1 * far), out = wide.set(k * 0.6, -0.8, -0.1);
    out.addScaledVector(line, -out.dot(line)).normalize();
    joint.copy(line).multiplyScalar(bend * l1).addScaledVector(out, Math.sqrt(max(0, 1 - bend * bend)) * l1);
    fore.copy(line).multiplyScalar(far).sub(joint).normalize();
    turnA.setFromUnitVectors(rest.copy(elbow.position).normalize(), joint.normalize());
    arm.quaternion.slerp(turnA, much);
    fore.applyQuaternion(turnA.invert());
    turnB.setFromUnitVectors(rest.copy(hand.position).normalize(), fore);
    elbow.quaternion.slerp(turnB, much);
  }
  /** Weapon up to the shoulder, or held low across the body while walking. */
  function holdWeapon(): void {
    const id = inHand!, small = id === 'pistol', a = raised, g = going * (1 - a * 0.6), step = phase * 2 * PI, still = 1 - going, breath = sin(time * 1.5) * 0.004 * still;
    group.updateMatrixWorld(true);
    group.worldToLocal(bones.chest.getWorldPosition(held.position));
    const low = small ? LOW_SMALL : LOW, up = small ? UP_SMALL : id === 'plasma' ? UP_BIG : UP, jolt = recoil * (small ? 0.5 : 1);
    held.position.x += lerp(low[0], up[0], a) + sin(step) * 0.012 * g;
    held.position.y += lerp(low[1], up[1], a) + breath + Math.abs(sin(step)) * 0.012 * g + jolt * 0.012;
    held.position.z += lerp(low[2], up[2], a) - jolt * 0.06;
    held.rotation.set(lerp(small ? 0.95 : 0.62, -pitch, a) - jolt * 0.13, lerp(small ? 0.3 : 0.85, 0, a) + sin(step) * 0.04 * g, lerp(small ? 0 : -0.18, 0, a));
    held.updateMatrix();
    const wrist = (x: number, y: number, z: number) => aim.set(x, y, z).applyMatrix4(held.matrix), [fx, fy, fz] = GUNS[id].fore;
    reachFor('R', wrist(-0.004, -0.045, small ? -0.075 : -0.05), armed);
    bones.chest.updateMatrixWorld(true);
    reachFor('L', small ? wrist(0.04, -0.1, -0.06) : wrist(fx + 0.03, fy - 0.045, fz - 0.065), armed);
    bones.handR.rotation.set(0.25 * armed, 0, 0.12);
    bones.handL.rotation.set((small ? 0 : -0.1) * armed, 0, -0.12);
    close('R', armed * 0.85); close('L', armed * (small ? 0.8 : 0.6));
  }

  // Everything here eases towards what is wanted, so nothing ever snaps.
  let phase = seed, going = 0, running = 0, working = 0, leanSide = 0, leanAhead = 0, time = seed * 7, heading = NaN, lastX = 0, lastZ = 0, high = 1.03;
  /** Close the fingers. much: 0 open and relaxed, 1 a fist. */
  const close = (s: 'L' | 'R', much: number) => {
    const k = s === 'L' ? 1 : -1;
    wide.set(-k * 0.113, -0.214, 0.97);
    bones[`grip${s}`].quaternion.setFromAxisAngle(wide, -k * much * 78 * DEG);
    bones[`tip${s}`].quaternion.setFromAxisAngle(wide, -k * much * 74 * DEG);
  };
  const swingArm = (s: 'L' | 'R', ahead: number, out: number, elbow: number, twist = 0) => {
    const k = s === 'L' ? 1 : -1;
    // Down from the held-out pose to the side, then forwards or back.
    turnA.setFromAxisAngle(Z, -k * (30 - out) * DEG);
    bones[`arm${s}`].quaternion.setFromAxisAngle(X, -ahead * DEG).multiply(turnA);
    wide.set(-0.87, -k * 0.5, 0).normalize(); // across the elbow
    bones[`elbow${s}`].quaternion.setFromAxisAngle(wide, elbow * DEG);
    if (twist) bones[`arm${s}`].quaternion.premultiply(turnB.setFromAxisAngle(wide.set(0, 1, 0), k * twist * DEG));
    bones[`hand${s}`].rotation.set(0, 0, -k * 0.12);
  };
  const reach = (hip: number, knee: number, ankle: number) => { // how far below the hips a sole hangs, heel and toe
    const a = hip * DEG, b = a - knee * DEG, c = b + ankle * DEG, y = 0.021 + 0.443 * cos(a) + 0.467 * cos(b);
    return max(y + 0.099 * cos(c) - 0.1 * sin(-c), y + 0.099 * cos(c) - 0.185 * sin(c));
  };
  function pose(d: number): void {
    time += d;
    const run = running, g = going, still = 1 - g, breath = sin(time * 1.5), w = working, idle = still * (1 - w), sway = sin(time * 0.42 + seed) * idle;
    const legs = [phase, phase + 0.5].map(t => ({ hip: lerp(HIP[0](t), HIP[1](t), run) * g, knee: lerp(KNEE[0](t), KNEE[1](t), run) * g, ankle: lerp(ANKLE[0](t), ANKLE[1](t), run) * g }));
    // Standing: soft knees, weight shifting slowly from one leg to the other. Working: feet apart, one ahead.
    (['L', 'R'] as const).forEach((s, i) => {
      const k = i ? -1 : 1, l = legs[i], bend = idle * (5 + 5 * max(0, -k * sway)) + w * 20 * still;
      l.hip += bend * 0.6 + still * (w * k * 17 + idle * k * 2.5); l.knee += bend; l.ankle += bend * 0.4 - still * w * k * 14;
      bones[`leg${s}`].rotation.set(-l.hip * DEG, still * k * (0.12 + w * 0.12), still * k * (0.035 + w * 0.05) - bones.hips.rotation.z);
      bones[`knee${s}`].rotation.x = l.knee * DEG;
      bones[`foot${s}`].rotation.x = -l.ankle * DEG;
    });
    const step = phase * 2 * PI, hop = run * g * max(0, sin((phase * 2 - 0.72) * 2 * PI)) * 0.075;
    const wanted = max(...legs.map(l => reach(l.hip, l.knee, l.ankle))) + hop;
    high = lerp(high, wanted, min(1, d * 26 + 0.02));
    bones.hips.position.set(sway * 0.022 - cos(step - 0.7) * 0.018 * g * (1 - run * 0.5), high, 0);
    const ahead = leanAhead + g * lerp(2.5, 11, run) * DEG + w * 0.12;
    bones.hips.rotation.set(ahead * 0.45, sin(step + 0.4) * -lerp(5, 8, run) * DEG * g, sin(step - 0.4) * 3.2 * DEG * g + leanSide * 0.6 - sway * 0.035);
    bones.waist.rotation.set(ahead * 0.35 + breath * 0.004 + (holds === 'drill' ? w * 0.07 * force : 0), sin(step + 0.4) * lerp(5, 9, run) * DEG * g, -bones.hips.rotation.z * 0.6 + leanSide * 0.5);
    const stance = armed * raised;
    bones.chest.rotation.set(ahead * 0.3 - breath * 0.012 * still, sin(step + 0.4) * lerp(6, 10, run) * DEG * g * (1 - stance * 0.8) - w * 0.25 - stance * 0.38, -bones.hips.rotation.z * 0.3 + leanSide * 0.4);
    // The head stays level and now and then looks about.
    const glance = idle * sin(time * 0.31 + seed * 3) * max(0, sin(time * 0.17 + seed)) * 0.75;
    bones.head.rotation.set(-ahead * 0.75 + sin(step * 2) * 0.015 * g + w * 0.2, glance - (bones.hips.rotation.y + bones.waist.rotation.y + bones.chest.rotation.y) * 0.8, -leanSide * 0.9);
    // Arms swing against the legs, bent when running.
    (['L', 'R'] as const).forEach((s, i) => {
      const k = i ? -1 : 1, wave = -k * sin(step + 1.35), swing = wave * lerp(20, 36, run) * g + lerp(2, -6, run) * g;
      const elbow = g * lerp(14 + 9 * wave, 82 + 16 * wave, run) + still * (11 + breath * 1.2 + 4 * sway * k);
      const out = lerp(9, 13, g * run) + breath * 0.5 * still;
      swingArm(s, lerp(swing + still * 3, i ? 6 : 40, w), lerp(out, 14, w), lerp(elbow, i ? 68 : 38, w), lerp(g * run * -14, i ? -16 : -34, w));
    });
    close('L', g * run * 0.55 + w * 0.5); close('R', g * run * 0.55 + w * 0.85);
    held.visible = armed > 0.02;
    if (held.visible && inHand) { bones.head.rotation.x += stance * 0.1 - pitch * stance * 0.5; holdWeapon(); }
    const drilling = holds === 'drill' && w > 0.05;
    if (drill) drill.group.visible = drilling;
    if (drilling) holdDrill(w, d); else force = 0;
    tool.visible = w > 0.05 && !drilling;
    tool.scale.setScalar(clamp(w * 1.4, 0.01, 1));
    if (!tool.visible) return;
    bones.hips.updateWorldMatrix(true, true);
    group.worldToLocal(bones.handR.getWorldPosition(tool.position));
    tool.position.add(wide.set(0.03, 0.035 + sin(time * 47) * 0.004, 0.06 + sin(time * 61) * 0.006));
    tool.rotation.set(0.42, 0.16, 0);
  }
  return {
    group, wear, dress,
    kick(kick) { recoil = max(recoil, 0.35 + kick * 0.65); },
    muzzle() { return inHand && held.visible ? held.localToWorld(new T.Vector3(...GUNS[inHand].muzzle)) : null; },
    bite() { return drill?.group.visible && turns > 0.3 ? { at: drill.group.localToWorld(new T.Vector3(...DRILL.tip)), push: force } : null; },
    move(m, d, walkSpeed = 7) {
      if (heading !== heading || distance(m, { x: lastX, z: lastZ }) > 3) { heading = m.heading; lastX = m.x; lastZ = m.z; }
      const moved = distance(m, { x: lastX, z: lastZ }), speed = d > 0 ? moved / d : 0, ease = (rate: number) => 1 - exp(-rate * d);
      let turned = m.heading - heading;
      turned -= Math.round(turned / (2 * PI)) * 2 * PI;
      const before = going * (1 + running);
      going += (clamp(speed / 1.2, 0, 1) - going) * ease(speed > 0.3 ? 9 : 7);
      running += (clamp((speed - 2.2) / (walkSpeed * 0.8 - 2.2), 0, 1) - running) * ease(6);
      const out = held.children.length > 0;
      armed += ((out ? 1 : 0) - armed) * ease(out ? 12 : 9);
      raised += ((out && m.aim ? 1 : 0) - raised) * ease(m.aim ? 24 : 5);
      pitch += ((m.aim ? m.pitch ?? 0 : 0) - pitch) * ease(16);
      recoil *= exp(-d * 13);
      working += ((m.working ? 1 : 0) - working) * ease(8);
      if (m.working) holds = m.tool ?? 'cutter';
      const spins = m.working && !m.still && holds === 'drill';
      turns += ((spins ? 1 : 0) - turns) * ease(spins ? 6 : 9);
      // Backwards, away from what they face.
      const back = m.aim && moved > 1e-4 && (m.x - lastX) * sin(m.heading) + (m.z - lastZ) * cos(m.heading) < -0.3 * moved;
      phase += moved / lerp(1.55, 3.7, running) * (back ? -1 : 1);
      if (d > 0) {
        leanSide += (clamp(-turned / d * 0.055, -0.3, 0.3) * running - leanSide) * ease(6);
        leanAhead += (clamp((going * (1 + running) - before) / d * 0.06, -0.22, 0.2) - leanAhead) * ease(7);
      }
      heading = m.heading; lastX = m.x; lastZ = m.z;
      pose(d);
      group.position.x = m.x;
      group.position.z = m.z;
      group.rotation.set(0, m.heading, 0); // it may have been leaning with a vehicle
    },
    lie(d) { going = running = working = leanSide = leanAhead = 0; pose(d); group.rotation.x = -PI / 2; },
    close(near) { closeBy = near; levels[0].visible = near; levels[1].visible = !near; for (const [a, b] of plates.values()) { a.visible = near; b.visible = !near; } },
    sit(seat, steer, d) {
      going = running = working = leanSide = leanAhead = 0; heading = NaN; high = seat; time += d; tool.visible = false; if (drill) drill.group.visible = false;
      const breath = sin(time * 1.5);
      bones.hips.position.set(0, seat, 0); bones.hips.rotation.set(-0.12, 0, 0); bones.waist.rotation.set(0.04, 0, 0); bones.chest.rotation.set(0.1 - breath * 0.012, steer * 0.08, 0); bones.head.rotation.set(0.02, steer * 0.35, 0);
      (['L', 'R'] as const).forEach((s, i) => {
        const k = i ? -1 : 1;
        bones[`leg${s}`].rotation.set(-78 * DEG, 0, k * 0.1); bones[`knee${s}`].rotation.x = 62 * DEG; bones[`foot${s}`].rotation.x = 8 * DEG;
        swingArm(s, 37 + k * steer * 9, 6, 34, 12);
        close(s, 0.7);
      });
    },
    rest(now) { going = running = working = leanSide = leanAhead = 0; const d = clamp(now - time, 0, 0.1); time = now - d; high = 0; pose(d); high = 1.03; pose(1); time = now; },
    discard() { group.removeFromParent(); extras.forEach(g => g.dispose()); skeleton.dispose(); },
  };
}
