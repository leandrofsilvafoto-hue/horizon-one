// Draws the creatures of Veyra, their nests, and the acid they spit. What they do is decided in aliens.ts; here they walk, strike and fall.
// All of one shape are drawn at once. The shapes come from tools/blender/aliens.py.
import * as T from 'three';
import { nestCleared, nests, statsOf, TIERS, type Alien, type AlienCall, type AlienKind, type NestKind, type Tier } from './aliens.ts';
import { me, type Game } from './game.ts';
import { LOOK } from './look.ts';
import { angleBetween, clamp, distance, near, smooth } from './maths.ts';
import { packed, type Paint } from './packed.ts';
import { groundAt } from './planet.ts';
import file from './scans/aliens.bin?url';
import { creatureMaterial } from './surfaces.ts';
import { kickDust, puff, scene, showLamplight } from './world.ts';

const { sin, cos, atan2, acos, hypot, min, max, PI, random, exp } = Math, L = LOOK.wild;
/** In the order of the paints in the script. */
const skin = (L: Record<'shell' | 'ridge' | 'flesh' | 'bone' | 'glow' | 'eye' | 'sac' | 'rock', string>): Paint[] => [[L.shell, [0.25, 0.42, 4, 0]], [L.ridge, [0.3, 0.3, 0, 0]], [L.flesh, [0, 0.55, 4, 0]], [L.bone, [0, 0.5, 4, 0]], [L.glow, [0, 0.5, 0, 3.4]], [L.eye, [0, 0.4, 0, 6]], [L.sac, [0, 0.3, 0, 0.75]], [L.rock, [0, 0.95, 4, 0]]];
const COATS = L.tiers.map(t => ({ ...L, ...t }));
const PARTS: Record<AlienKind, string[]> = { skitter: ['Body', 'Head', 'Thigh', 'Shin', 'Blade'], spitter: ['Body', 'Head', 'Thigh', 'Shin'], breaker: ['Body', 'Head', 'Thigh', 'Shin'], matriarch: ['Body', 'Head', 'Arm', 'Thigh', 'Shin'], colossus: ['Body', 'Head', 'Thigh', 'Shin'] };
const parts = (k: AlienKind) => PARTS[k].map(p => k + p), SMALL = ['skitter', 'spitter', 'breaker'] as const;
const shapes = packed(file, [...SMALL.flatMap(parts), 'nest', 'shed', ...SMALL.flatMap(k => [k + 'Two', k + 'Three']), ...parts('matriarch'), ...parts('colossus'), 'little', 'hive', 'pods'], skin(L),
  { 2: skin(COATS[1]), 3: skin(COATS[2]) }, n => SMALL.some(k => n.startsWith(k)));
const material = creatureMaterial();

/** How each is put together. high: of the body over the ground. legs: hip [x, y, z] on the left, how far out the foot stands, which way, and its place in the step, 0 to 1. thigh, shin: how long. lift, long: how high and far one step goes. */
type Build = { high: number; head: [number, number, number]; legs: { hip: [number, number, number]; out: number; yaw: number; beat: number }[]; thigh: number; shin: number; lift: number; long: number };
const BUILDS: Record<AlienKind, Build> = {
  skitter: { high: 0.5, head: [0, 0.04, 0.5], thigh: 0.5, shin: 0.72, lift: 0.24, long: 0.85, legs: [{ hip: [0.2, -0.07, 0.27], out: 0.66, yaw: 0.75, beat: 0 }, { hip: [0.2, -0.07, 0], out: 0.72, yaw: 1.57, beat: 0.5 }, { hip: [0.2, -0.07, -0.3], out: 0.7, yaw: 2.3, beat: 0 }] },
  spitter: { high: 1.55, head: [0, 0.14, 0.58], thigh: 0.9, shin: 1.25, lift: 0.4, long: 1.35, legs: [{ hip: [0.22, -0.03, 0.24], out: 0.95, yaw: 0.8, beat: 0 }, { hip: [0.22, -0.03, -0.22], out: 0.95, yaw: 2.3, beat: 0.5 }] },
  breaker: { high: 1.75, head: [0, 0.1, 1.45], thigh: 0.95, shin: 1, lift: 0.32, long: 1.2, legs: [{ hip: [0.85, -0.05, 0.75], out: 0.5, yaw: 0.9, beat: 0 }, { hip: [0.85, -0.05, -0.95], out: 0.5, yaw: 2.1, beat: 0.5 }] },
  matriarch: { high: 2.9, head: [0, 2.25, 2.5], thigh: 2.3, shin: 3.1, lift: 0.9, long: 2.4, legs: [{ hip: [0.85, 0, 1.1], out: 2.3, yaw: 0.8, beat: 0 }, { hip: [0.95, 0, 0.35], out: 2.6, yaw: 1.5, beat: 0.5 }, { hip: [0.72, 0, -0.45], out: 2.4, yaw: 2.2, beat: 0 }] },
  colossus: { high: 4.6, head: [0, 0.2, 3.4], thigh: 3.2, shin: 5.4, lift: 1.1, long: 2.8, legs: [{ hip: [2.1, -0.4, 1.8], out: 3.2, yaw: 0.8, beat: 0 }, { hip: [2.3, -0.4, -0.3], out: 3.5, yaw: 1.57, beat: 0.5 }, { hip: [2.1, -0.4, -2.4], out: 3.2, yaw: 2.35, beat: 0 }] },
};
/** The blades in front: shoulder on the left, how they are held, how far they open, and how far a blow swings them. */
const ARMS: Partial<Record<AlienKind, { part: string; at: [number, number, number]; pitch: number; yaw: number; swing: number }>> = {
  skitter: { part: 'skitterBlade', at: [0.15, -0.02, 0.42], pitch: -0.4, yaw: 0.3, swing: 1.3 },
  matriarch: { part: 'matriarchArm', at: [0.7, 1.4, 2.05], pitch: -2, yaw: 0.35, swing: 2.4 },
};

const lists = new Map<string, { mesh: T.InstancedMesh; n: number }>();
function put(name: string, at: T.Matrix4): void {
  let l = lists.get(name);
  if (!l || l.n >= l.mesh.instanceMatrix.count) {
    const old = l?.mesh, mesh = new T.InstancedMesh((old?.userData.fine as T.BufferGeometry | undefined) ?? old?.geometry ?? shapes[name], material, (l?.n ?? 6) * 2);
    if (old) { mesh.instanceMatrix.array.set(old.instanceMatrix.array); scene.remove(old); old.dispose(); }
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    l = { mesh, n: l?.n ?? 0 };
    lists.set(name, l);
  }
  l.mesh.setMatrixAt(l.n++, at);
}

/** How one of them looks right now. low: 0 standing, 1 flat on the ground. roll: on its side. ahead, rear: a push forward, and the head thrown up. curl: legs drawn in. */
type Pose = { low: number; roll: number; ahead: number; rear: number; look: number; curl: number; sink: number };
const body = new T.Object3D(), part = new T.Object3D(), all = new T.Matrix4(), back = new T.Matrix4(), foot = new T.Vector3();
body.rotation.order = part.rotation.order = 'YXZ';
const place = (name: string, x: number, y: number, z: number, pitch: number, yaw: number, roll = 0) => { part.position.set(x, y, z); part.rotation.set(pitch, yaw, roll); part.updateMatrix(); put(name, all.multiplyMatrices(body.matrix, part.matrix)); };

function drawOne(what: AlienKind, tier: Tier, x: number, z: number, heading: number, gone: number, speed: number, time: number, p: Pose): void {
  const b = BUILDS[what], big = TIERS[tier - 1].size, coat = tier > 1 ? String(tier) : '', s = sin(heading), c = cos(heading), pace = min(1, speed / 1.2), step = gone / (b.long * 2 * big), run = b.long * (0.35 + 0.65 * min(1, speed / 3)) * pace;
  const ground = groundAt(x, z), slope = atan2(groundAt(x + s, z + c) - groundAt(x - s, z - c), 2), tilt = atan2(groundAt(x + c, z - s) - groundAt(x - c, z + s), 2);
  const bob = sin(step * 4 * PI) * b.high * 0.035 * pace + sin(time * 1.9) * b.high * 0.012;
  body.position.set(x + s * p.ahead, ground + (b.high * (1 - 0.72 * p.low) + bob) * big - p.sink, z + c * p.ahead);
  body.rotation.set(-slope * 0.8 - p.rear * 0.25, heading, tilt * 0.8 + p.roll + sin(step * 2 * PI) * 0.03 * pace);
  body.scale.setScalar(big);
  body.updateMatrix();
  put(what + 'Body' + coat, body.matrix);
  if (tier > 1) put(what + (tier > 2 ? 'Three' : 'Two') + coat, body.matrix);
  const [hx, hy, hz] = b.head;
  place(what + 'Head' + coat, hx, hy, hz, sin(time * 0.9) * 0.04 - p.rear * 0.7 + p.low * 0.25, p.look);
  const arm = ARMS[what];
  if (arm) for (const k of [-1, 1]) place(arm.part + coat, k * arm.at[0], arm.at[1], arm.at[2], arm.pitch - p.rear * arm.swing + sin(time * 2.3 + k) * 0.05, k * (arm.yaw + p.rear * 0.5));
  back.copy(body.matrix).invert();
  for (const l of b.legs) for (const k of [-1, 1]) {
    // Where the foot is: it stands still while the body passes over it, and then swings ahead.
    const phase = (((step + l.beat + (k > 0 ? 0.5 : 0)) % 1) + 1) % 1, down = phase < 0.6, along = (down ? 0.5 - phase / 0.6 : -0.5 + smooth(0, 1, (phase - 0.6) / 0.4)) * run, lift = down ? 0 : sin((phase - 0.6) / 0.4 * PI) * b.lift * pace;
    const out = l.out * (1 - 0.45 * p.curl), fx = big * k * (l.hip[0] + sin(l.yaw) * out), fz = big * (l.hip[2] + cos(l.yaw) * out + along), wx = x + c * fx + s * fz, wz = z - s * fx + c * fz;
    foot.set(wx, groundAt(wx, wz) + (lift + p.curl * b.high * 0.5) * big - p.sink, wz).applyMatrix4(back);
    const x0 = k * l.hip[0], dx = foot.x - x0, dz = foot.z - l.hip[2], r = hypot(dx, dz), v = l.hip[1] - foot.y, far = clamp(hypot(r, v), 0.12, b.thigh + b.shin - 0.01), yaw = atan2(dx, dz);
    const first = atan2(r, v) + acos(clamp((b.thigh ** 2 + far ** 2 - b.shin ** 2) / (2 * b.thigh * far), -1, 1)), kr = b.thigh * sin(first), kv = b.thigh * cos(first), g = hypot(r, v) || 1, second = atan2(r / g * far - kr, v / g * far - kv);
    place(what + 'Thigh' + coat, x0, l.hip[1], l.hip[2], -first, yaw);
    place(what + 'Shin' + coat, x0 + sin(yaw) * kr, l.hip[1] - kv, l.hip[2] + cos(yaw) * kr, -second, yaw);
  }
}

/* ---------- Everything that is about ---------- */

type Seen = { a: Alien; look: number };
type Dead = { what: AlienKind; tier: Tier; x: number; z: number; heading: number; gone: number; t: number; side: number };
const seen = new Map<number, Seen>();
let dead: Dead[] = [], time = 0, lit = '';
const LIES = 16, SINKS = 4;
const spitShape = new T.IcosahedronGeometry(0.16, 1), spits = new T.InstancedMesh(spitShape, new T.MeshBasicMaterial(), 48), GLOW = COATS.map(c => new T.Color(c.glow).multiplyScalar(3));
for (let i = 0; i < 48; i++) spits.setColorAt(i, GLOW[0]);
spits.frustumCulled = false;
spits.count = 0;
scene.add(spits);

/** Something happened to one of them. */
export function wildEvent(e: { name: AlienCall; what: AlienKind; tier: Tier; x: number; z: number; id?: number }): void {
  const y = groundAt(e.x, e.z), o = e.id === undefined ? undefined : seen.get(e.id), glow = COATS[e.tier - 1].glow, size = statsOf(e), huge = !!size.boss;
  if (e.name === 'die') {
    if (o) { dead.push({ what: e.what, tier: e.tier, x: e.x, z: e.z, heading: o.a.heading, gone: o.a.gone, t: 0, side: random() < 0.5 ? -1 : 1 }); if (dead.length > 14) dead.shift(); }
    const big = (huge ? 5 : e.what === 'breaker' ? 2.4 : e.what === 'spitter' ? 1.5 : 1) * TIERS[e.tier - 1].size;
    puff(e.x, y + big * 0.6, e.z, glow, 12 * big, 3.5 * min(3, big), huge ? 1.8 : 0.8);
    kickDust(e.x, y + 0.3, e.z, 6 * big, 2.5, 1.4 * big, 0.5);
  } else if (e.name === 'splash') { puff(e.x, y + 0.2, e.z, glow, 16, 4.5, 0.9); kickDust(e.x, y + 0.2, e.z, 4, 2.5, 1, 0.6); }
  else if (e.name === 'burst') { puff(e.x, y + 1.4, e.z, L.glow, 50, 10, 1.6); kickDust(e.x, y + 1, e.z, 30, 9, 3.4, 1.6); }
  else if (e.name === 'bite') { const k = o?.a.heading ?? 0, heavy = huge || e.what === 'breaker', far = huge ? 6 : heavy ? 2.8 * TIERS[e.tier - 1].size : 1; puff(e.x + sin(k) * far, y + 0.8, e.z + cos(k) * far, LOOK.shots.spark, heavy ? 10 : 3, 3, 0.5); if (heavy) kickDust(e.x + sin(k) * far, y + 0.4, e.z + cos(k) * far, huge ? 26 : 8, huge ? 8 : 4, huge ? 3.4 : 1.8, 0.7); }
}

const lump = new T.Object3D();
/** The shape of each kind of nest, its size, how deep and flat it lies once it is empty, how many empty shells lie around it, and how far its light reaches. */
const HOMES: Record<NestKind, { shape: string; size: number; falls: number; flat: number; sheds: number; light: number }> = {
  burrow: { shape: 'nest', size: 1, falls: 0.9, flat: 0.6, sheds: 5, light: 9 }, little: { shape: 'little', size: 1, falls: 0.35, flat: 0.35, sheds: 0, light: 6 },
  hive: { shape: 'hive', size: 1, falls: 1.2, flat: 0.3, sheds: 7, light: 17 }, pod: { shape: 'little', size: 1.3, falls: 0.4, flat: 0.35, sheds: 0, light: 7 },
};
/** Every frame. d: 0 while the game stands still. */
export function showWild(g: Game | null, d: number): void {
  for (const l of lists.values()) l.n = 0;
  spits.count = 0;
  time += d;
  if (!g) { seen.clear(); dead = []; if (lit) { lit = ''; showLamplight('nests', []); } }
  else {
    const eye = me(g), here = nests.filter(n => distance(n, eye) < 420), now = new Set<number>();
    for (const n of here) {
      const at = near(eye, n), empty = nestCleared(g, n.id), m = g.wild.nests.get(n.id), hurt = m ? 1 - m.health / m.whole : 0, k = HOMES[n.kind], big = (n.big ? 1.35 : 1) * k.size;
      lump.position.set(at.x, groundAt(n.x, n.z) - 0.25 - (empty ? k.falls : 0), at.z); lump.rotation.set(0, n.id * 1.9, 0); lump.scale.set(big, big * (empty ? k.flat : 1 + sin(time * (1.1 + hurt * 5)) * (0.008 + hurt * 0.012)), big); lump.updateMatrix();
      put(k.shape, lump.matrix);
      for (let i = 0; i < k.sheds; i++) { // what they have grown out of lies about
        const a = n.id * 2.1 + i * 2.4, r = 16 + (i * 37 + n.id * 11) % 46, x = at.x + sin(a) * r, z = at.z + cos(a) * r;
        lump.position.set(x, groundAt(x, z) - 0.03, z); lump.rotation.set(0, a * 3, 0.1); lump.scale.setScalar(0.8 + (i % 3) * 0.3); lump.updateMatrix();
        put('shed', lump.matrix);
      }
      lump.scale.setScalar(1);
    }
    const key = here.filter(n => !nestCleared(g, n.id)).map(n => n.id).join();
    if (key !== lit) { lit = key; showLamplight('nests', here.filter(n => !nestCleared(g, n.id)).map(n => ({ x: n.x, z: n.z, radius: HOMES[n.kind].light, colour: L.light }))); }
    for (const o of g.s.wild?.loot ?? []) { // what is left of a nest or a boss, until somebody collects it
      if (distance(o, eye) > 300) continue;
      const at = near(eye, o), big = 0.7 + min(1.3, (o.organics + o.iridium) / 80);
      lump.position.set(at.x, groundAt(o.x, o.z) - 0.05, at.z); lump.rotation.set(0, o.x * 3, 0); lump.scale.setScalar(big * (1 + sin(time * 2 + o.x) * 0.02)); lump.updateMatrix();
      put('pods', lump.matrix);
      if (d && random() < d * 2) puff(at.x + (random() - 0.5) * 2 * big, groundAt(o.x, o.z) + 0.6, at.z + (random() - 0.5) * 2 * big, L.glow, 1, 0.5, 1.2);
    }
    lump.scale.setScalar(1);
    for (const a of g.wild.all) {
      now.add(a.id);
      let o = seen.get(a.id);
      if (!o) seen.set(a.id, o = { a, look: 0 });
      const at = near(eye, a), goal = a.goal && ('me' in a.goal ? eye : 'who' in a.goal ? a.goal.who : 'a' in a.goal.thing ? a.goal.thing.a : a.goal.thing), to = goal && near(a, goal), turned = to ? clamp(angleBetween(a.heading, atan2(to.x - a.x, to.z - a.z)), -0.7, 0.7) : sin(time * 0.5 + a.id) * 0.35;
      o.look += (turned - o.look) * min(1, d * 5);
      // A blow: drawn back just before, then thrown forward.
      const t = a.hit, hits = exp(-t * 7), about = a.goal && a.cool < 0.28 && a.speed < 1 ? 1 - max(0, a.cool) / 0.28 : 0, huge = a.what === 'matriarch' || a.what === 'colossus', far = huge ? 1.6 : a.what === 'breaker' ? 0.8 : a.what === 'skitter' ? 0.35 : 0.2;
      drawOne(a.what, a.tier, at.x, at.z, a.heading, a.gone, a.speed, time + a.id * 1.7, { low: 0, roll: 0, ahead: far * (hits * 1.2 - about * 0.5), rear: about * 0.9 - hits * 0.5, look: o.look, curl: 0, sink: 0 });
      if (a.what === 'breaker' && a.speed > 1 && random() < d * 7) kickDust(at.x, groundAt(at.x, at.z) + 0.1, at.z, 1, 1, 1.2, 0.5);
      if (huge && a.speed > 0.6 && random() < d * 9) { const q = random() * 6.28, r = 2.5 + random() * 2.5, x = at.x + sin(q) * r, z = at.z + cos(q) * r; kickDust(x, groundAt(x, z) + 0.2, z, 3, 1.6, 2.2, 0.6); }
      if (a.health < a.whole * 0.45 && random() < d * 6) puff(at.x, groundAt(at.x, at.z) + a.up, at.z, COATS[a.tier - 1].glow, huge ? 3 : 1, huge ? 3 : 1, 0.5);
    }
    for (const id of seen.keys()) if (!now.has(id)) seen.delete(id);
    dead = dead.filter(o => (o.t += d) < LIES + SINKS);
    for (const o of dead) {
      const at = near(eye, o), k = smooth(0, 0.55, o.t), b = BUILDS[o.what];
      drawOne(o.what, o.tier, at.x, at.z, o.heading, o.gone, 0, 0, { low: k, roll: o.side * 0.5 * k, ahead: 0, rear: -0.2 * k, look: 0.4 * o.side * k, curl: smooth(0.15, 1, o.t), sink: max(0, (o.t - LIES) / SINKS) * b.high * 1.6 * TIERS[o.tier - 1].size });
    }
    for (const o of g.wild.spits) {
      if (o.t < 0) continue;
      const k = min(1, o.t / o.whole), from = near(eye, o.from), to = near(eye, o.to), x = from.x + (to.x - from.x) * k, z = from.z + (to.z - from.z) * k, y = o.from.up + (o.to.up - o.from.up) * k + sin(k * PI) * min(3, o.whole * 1.6);
      if (spits.count >= 48) break;
      lump.position.set(x, y, z); lump.rotation.set(time * 7, time * 5, 0); lump.scale.set(1, 1, 1 + 0.4 * sin(time * 20)).multiplyScalar(o.what === 'matriarch' ? 1.9 : 1); lump.updateMatrix();
      spits.setColorAt(spits.count, GLOW[o.tier - 1]);
      spits.setMatrixAt(spits.count++, lump.matrix);
      if (d && random() < 0.8) puff(x, y, z, COATS[o.tier - 1].glow, 1, 0.5, 0.45);
    }
    lump.scale.setScalar(1);
  }
  spits.visible = spits.count > 0;
  if (spits.count) spits.instanceMatrix.needsUpdate = spits.instanceColor!.needsUpdate = true;
  for (const l of lists.values()) { l.mesh.count = l.n; l.mesh.visible = l.n > 0; l.mesh.instanceMatrix.needsUpdate = true; }
}
