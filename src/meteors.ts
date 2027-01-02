// What a shower of meteorites looks like: burning rocks with a tail of fire, rings on the ground where they come down, the impact, and the craters that stay. Nothing here is a real lamp.
import * as T from 'three';
import { FALLING, showerAt, type Scar } from './falling.ts';
import { isAboard, type Game } from './game.ts';
import { LOOK } from './look.ts';
import { near, type Point } from './maths.ts';
import { isBelow } from './mines.ts';
import { groundAt } from './planet.ts';
import { flash, glowing, onGround } from './shots.ts';
import { jolt } from './view.ts';
import { kickDust, puff, scene, smoke } from './world.ts';

const { min, max, random, sin, cos, hypot, PI } = Math, M = LOOK.meteor, MOST = 20, FAST = 92, SLOW = 46; // metres a second, near and far
/** From the ground back up the way they came. All of a shower come from one side of the sky. */
const WAY = new T.Vector3(0.62, 1, -0.38).normalize(), AIM = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), WAY);
const helper = new T.Object3D(), tint = new T.Color();

/* A tail, white hot at the rock and fading to nothing. One long open cone, a thinner and brighter one inside it. */
const cone = (wide: number, long: number, colours: string[], power: number): T.BufferGeometry => {
  const g = new T.CylinderGeometry(wide * 0.1, wide, long, 9, 5, true).translate(0, long / 2, 0), p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = 1 - p.getY(i) / long; tint.set(colours[1]).lerp(new T.Color(colours[0]), k ** 3).multiplyScalar(power * k * k); c.set([tint.r, tint.g, tint.b], i * 3); }
  return g.setAttribute('color', new T.BufferAttribute(c, 3));
};
const many = (shape: T.BufferGeometry, material: T.Material, count = MOST, order = 3): T.InstancedMesh => { const m = new T.InstancedMesh(shape, material, count); m.frustumCulled = false; m.count = 0; m.renderOrder = order; scene.add(m); return m; };
const fire = glowing('#fff', 1, { vertexColors: true, side: T.DoubleSide });
const tails = many(cone(0.62, 30, M.fire, 1.1), fire), cores = many(cone(0.24, 15, ['#ffffff', M.fire[0]], 2.4), fire), heads = many(new T.IcosahedronGeometry(0.55, 1), glowing(M.fire[0], 5));
const rings = many(new T.RingGeometry(0.93, 1, 48).rotateX(-PI / 2), glowing(M.ring, 1.6, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), MOST, 2), discs = many(new T.CircleGeometry(1, 40).rotateX(-PI / 2), glowing(M.ring, 0.16, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), MOST, 2);

/* Craters: a dark bowl with a pale rim, and broken rock around it. They follow the ground. */
const ROUNDS = [0, 0.3, 0.62, 0.82, 0.92, 1.12, 2.1], SPOKES = 26;
const pits = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 1, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
pits.receiveShadow = true; pits.frustumCulled = false; pits.renderOrder = 1; pits.visible = false;
scene.add(pits);
const rubble = many(new T.DodecahedronGeometry(1, 0), new T.MeshStandardMaterial({ color: M.rubble, roughness: 0.9, flatShading: true }), FALLING.scars * 7, 0);
rubble.castShadow = rubble.receiveShadow = true;
const chance = (i: number, k: number) => { const v = sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
let drawn: Scar[] | undefined;
function showScars(scars: Scar[] | undefined): void {
  if (scars === drawn) return;
  drawn = scars;
  const at: number[] = [], colours: number[] = [], up: number[] = [], index: number[] = [];
  let stones = 0;
  // Colour and how much of the ground it hides, from the middle outwards. The light comes from the sun like on everything else, so the slope of the bowl is in the normals.
  const shades = [[M.pit, 1], [M.pit, 1], [M.pit, 1], [M.wall, 1], [M.rim, 0.95], [M.soot, 0.6], [M.soot, 0]] as [string, number][], lean = [0, 0.25, 0.7, 0.9, 0.1, -0.5, 0];
  (scars ?? []).forEach(([x, z, size], n) => {
    const first = at.length / 3, wide = size * 0.62;
    ROUNDS.forEach((r, i) => {
      for (let k = 0; k < SPOKES; k++) {
        const a = k / SPOKES * 2 * PI, rough = r * wide * (1 + (chance(k + n * 31, i) - 0.5) * (i > 4 ? 0.6 : i > 2 ? 0.16 : 0.08)), px = x + sin(a) * rough, pz = z + cos(a) * rough, l = hypot(lean[i], 1);
        at.push(px, groundAt(px, pz) + 0.03, pz);
        up.push(-sin(a) * lean[i] / l, 1 / l, -cos(a) * lean[i] / l);
        tint.set(shades[i][0]);
        colours.push(tint.r, tint.g, tint.b, shades[i][1]);
        if (!i) continue;
        const p = first + (i - 1) * SPOKES + k, q = first + (i - 1) * SPOKES + (k + 1) % SPOKES;
        index.push(p, p + SPOKES, q, q, p + SPOKES, q + SPOKES);
      }
    });
    for (let k = 0; k < 7; k++) {
      const a = chance(n * 13 + size, k) * 2 * PI, far = wide * (0.8 + chance(k, n + 3) * 0.9), px = x + sin(a) * far, pz = z + cos(a) * far, s = 0.1 + 0.28 * chance(k, n + 9) ** 2 * size / 4;
      helper.position.set(px, groundAt(px, pz) + s * 0.3, pz); helper.rotation.set(a * 3, a * 7, k); helper.scale.set(s * 1.3, s, s); helper.updateMatrix();
      rubble.setMatrixAt(stones++, helper.matrix);
    }
  });
  pits.geometry.dispose();
  pits.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(at, 3)).setAttribute('normal', new T.Float32BufferAttribute(up, 3)).setAttribute('color', new T.Float32BufferAttribute(colours, 4)).setIndex(index);
  pits.visible = at.length > 0;
  rubble.count = stones; rubble.instanceMatrix.needsUpdate = true;
}

/* More of them come down far outside the base, where they only light up the horizon. */
type Far = Point & { size: number; left: number };
const far: Far[] = [];

/** A meteorite has come down. eyes: how far the camera is from what it looks at. */
export function showImpact(g: Game, e: { x: number; z: number; size: number }): void {
  const p = near(g.s, e), y = groundAt(p.x, p.z), big = e.size / 4, gap = hypot(p.x - g.s.x, p.z - g.s.z);
  flash(p.x, y + 1.2, p.z, M.fire[0], 5, 5 * big, 0.3, 9);
  flash(p.x, y + 0.8, p.z, M.fire[1], 3, 7 * big, 0.9, 4);
  onGround(p.x, p.z, M.fire[1], 1.3, 20 * big, 0.5);
  onGround(p.x, p.z, M.fire[1], 0.9, 4.5 * big, 5); // it glows on for a while
  puff(p.x, y + 0.6, p.z, M.fire[0], 16, 13, 1);
  puff(p.x, y + 0.4, p.z, M.fire[1], 10, 8, 1.4);
  kickDust(p.x, y + 0.5, p.z, 16, 9 * big, 3.6, 2.4);
  for (let i = 0; i < 4; i++) smoke(p.x + random() * 2 - 1, y + 0.6, p.z + random() * 2 - 1, 2.4);
  jolt(big * max(0, 1 - gap / 90) ** 1.5);
}

/** Every frame. d: 0 while the game stands still. */
export function showMeteors(g: Game | null, d: number): void {
  const calm = !g || !!g.cutscene || isBelow(g.s), thick = calm ? 0 : showerAt(g.s);
  showScars(g?.s.scars);
  rubble.visible = !!g; pits.visible = !!g && !!drawn?.length;
  if (thick && random() < d * thick * 2.6) { const a = random() * 2 * PI, m = 130 + random() * 200; far.push({ x: g!.s.x + sin(a) * m, z: g!.s.z + cos(a) * m, size: 4 + random() * 4, left: 5 }); }
  for (let i = far.length - 1; i >= 0; i--) {
    const f = far[i];
    if ((f.left -= d) > 0) continue;
    const y = groundAt(f.x, f.z);
    flash(f.x, y + 2, f.z, M.fire[1], 4, 13, 0.5, 9);
    kickDust(f.x, y + 1, f.z, 3, 7, 8, 2.5);
    far.splice(i, 1);
  }
  const all = calm ? [] : [...g.falls.map(f => ({ ...near(g.s, f), size: f.size, left: f.left, ring: !f.quiet, slow: false })), ...far.map(f => ({ ...f, ring: false, slow: true }))].slice(0, MOST);
  let circles = 0;
  all.forEach((f, i) => {
    const y = groundAt(f.x, f.z), s = f.size / 4 * (f.slow ? 1.5 : 1);
    helper.position.set(f.x, y, f.z).addScaledVector(WAY, max(0, f.left) * (f.slow ? SLOW : FAST));
    helper.quaternion.copy(AIM);
    helper.scale.set(s * (0.92 + random() * 0.16), s * (0.9 + random() * 0.2), s * (0.92 + random() * 0.16));
    helper.updateMatrix();
    for (const m of [tails, cores, heads]) m.setMatrixAt(i, helper.matrix);
    if (!f.ring) return;
    if (d && f.left < 1.4 && random() < d * 26) smoke(helper.position.x, helper.position.y, helper.position.z, 1.5 * s);
    // The ring closes in on the spot, brighter and brighter.
    const k = 1 - f.left / FALLING.drops, wide = f.size * (1 + 0.5 * (1 - min(1, k * 3)) ** 2), power = (0.35 + 0.65 * k) * (0.75 + 0.25 * sin(k * k * 60));
    helper.position.set(f.x, y + 0.16, f.z);
    helper.rotation.set(0, 0, 0); helper.scale.set(wide, 1, wide); helper.updateMatrix();
    rings.setMatrixAt(circles, helper.matrix); rings.setColorAt(circles, tint.setScalar(power));
    helper.scale.set(f.size * k, 1, f.size * k); helper.updateMatrix();
    discs.setMatrixAt(circles, helper.matrix); discs.setColorAt(circles++, tint.setScalar(power));
  });
  for (const m of [tails, cores, heads]) { m.count = all.length; m.visible = all.length > 0; m.instanceMatrix.needsUpdate = true; }
  for (const m of [rings, discs]) { m.count = circles; m.visible = circles > 0 && !isAboard(g!); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}
/** Over the line where the map joins up. */
export function shiftMeteors(dx: number, dz: number): void { for (const f of far) { f.x += dx; f.z += dz; } }
