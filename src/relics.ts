// What the places on Veyra look like: what grows there, the builders' stones and ring, and what Commander Adeyemi left behind.
// Each is made when you come near it and hidden again when you leave. Where they are and what is read there is in places.ts.
import * as T from 'three';
import { RING, isStudied, placeOf, PLACES, type Place, type PlaceId } from './places.ts';
import type { Game } from './game.ts';
import { LOOK } from './look.ts';
import { clamp, distance, lerp, near as thisSide, smooth, type Point } from './maths.ts';
import { arch, as, ball, box, decal, decalMaterial, hoop, housing, limbShape, lit, meshes, model, part, pipe, tube, type Decal, type Finish, type Part, type Spot } from './models.ts';
import { groundAt } from './planet.ts';
import { makeVehicle } from './rover.ts';
import { strut } from './structures.ts';
import { scene, showLamplight } from './world.ts';

const { sin, cos, PI, hypot, max, abs } = Math;
const R = LOOK.relic, C = LOOK.model;
/** STONE is bare rock. SLICK is the builders' stone: no dust lies on it. SKIN is alive. */
const STONE: Finish = [0, 0.85, 4, 0], SLICK: Finish = [0.35, 0.2, 0, 0.012], SKIN: Finish = [0, 0.4, 4, 0.02];
/** The same numbers every time, from 0 to 1. */
const chance = (i: number, k: number) => { const v = sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

/** Height of the ground at so many metres east and south of the middle, measured from the middle. */
type Level = (x: number, z: number) => number;
/** Something that shines, and where it stands. Its colour is changed while it is on the screen. */
type Shine = { shape: T.BufferGeometry; colour: string; x: number; z: number; order: number };
type Shape = { parts: Part[]; decals?: Decal[]; shines?: Shine[]; more?: (group: T.Group) => void };

/* ---------- What grows ---------- */

/** A hollow stalk that leans over, with ribs and joints. broken: it ends in a jagged edge instead of a crown. Returns the line it grows along too. */
function stalk(x: number, z: number, y: number, high: number, wide: number, lean: number, seed: number, colour: string, finish: Finish, broken: boolean): { part: Part; at: (t: number, a: number, out: number) => Spot } {
  const rings = 20, sides = 14, turn = seed * 1.7, places: number[] = [], index: number[] = [];
  const spine = (t: number): Spot => [x + lean * t * t * high * 0.42 + sin(t * 5 + turn) * 0.07 * high * 0.3, y - 0.25 + t * high, z + cos(t * 4 + turn) * 0.06 * high * 0.3];
  const broad = (t: number, a: number) => wide * (lerp(1.25, 0.5, t ** 0.7) + 0.9 * max(0, 0.12 - t) * 4 + 0.13 * max(0, sin(t * 26 + turn)) ** 6 + (broken ? 0 : max(0, t - 0.86) * 3.4)) * (1 + 0.1 * cos(a * 7 + t * 2));
  const at = (t: number, a: number, out: number): Spot => { const [sx, sy, sz] = spine(t), r = broad(t, a) + out; return [sx + sin(a) * r, sy, sz + cos(a) * r]; };
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= sides; j++) {
    const a = j / sides * 2 * PI, t = i / rings, p = at(t, a, 0);
    if (i === rings) p[1] += (broken ? chance(j % sides, seed) * 0.5 : 0.16 * cos(a * 7)) * wide * 2;
    places.push(...p);
  }
  // Down the inside again, so that it is hollow.
  for (let j = 0; j <= sides; j++) places.push(...at(0.86, j / sides * 2 * PI, -wide * 0.22));
  for (let i = 0; i <= rings; i++) for (let j = 0; j < sides; j++) { const q = i * (sides + 1) + j, u = q + sides + 1; index.push(q, q + 1, u, q + 1, u + 1, u); }
  return { part: as(finish, { ...part(solid(places, index), [colour]), round: wide }), at };
}
function solid(places: number[], index: number[]): T.BufferGeometry {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
/** A thin line of light that follows some points. */
const thread = (thick: number, points: Spot[]) => new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))), points.length * 3, thick, 4);
const bead = (r: number, at: Spot) => new T.IcosahedronGeometry(r, 1).translate(...at);
function joined(all: T.BufferGeometry[]): T.BufferGeometry {
  const places: number[] = [];
  for (const g of all) { const flat = g.index ? g.toNonIndexed() : g; places.push(...flat.attributes.position.array); g.dispose(); if (flat !== g) flat.dispose(); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  return g;
}
const rubble = (level: Level, n: number, from: number, to: number, size: number, seed: number, colour: string = R.stalk): Part[] => Array.from({ length: n }, (_, i) => {
  const a = chance(i, seed) * 2 * PI, r = lerp(from, to, chance(i, seed + 1)), x = sin(a) * r, z = cos(a) * r, s = size * (0.35 + chance(i, seed + 2));
  return as(STONE, part(new T.IcosahedronGeometry(s, 0).scale(1, 0.6, 1.3), [colour, x, level(x, z) + s * 0.15, z, i, i * 2, i * 3]));
});

/** Living skin over the rock: thick folds in the middle, thin lobes at the edge. */
function skin(level: Level, cx: number, cz: number, size: number, seed: number): Part {
  const around = 56, rings = 16, places: number[] = [], index: number[] = [];
  const edge = (a: number) => size * (0.72 + 0.16 * sin(a * 3 + seed) + 0.1 * sin(a * 7 + seed * 2) + 0.05 * sin(a * 13 + seed * 5));
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= around; j++) {
    const a = j / around * 2 * PI, t = i / rings, r = t * edge(a), x = cx + sin(a) * r, z = cz + cos(a) * r;
    const fold = abs(sin(x * 2.1 + sin(z * 1.7 + seed) * 1.8)) * 0.6 + abs(sin(z * 2.9 + x * 0.8 + seed)) * 0.4, lip = smooth(0.8, 0.94, t) * (1 - smooth(0.94, 1, t));
    places.push(x, level(x, z) + (t === 1 ? -0.08 : (0.05 + (1 - fold) ** 2 * 0.24 * (1 - t * 0.6) + lip * 0.03) * (1 - 0.9 * smooth(0.72, 0.97, t))), z);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < around; j++) { const q = i * (around + 1) + j, u = q + around + 1; index.push(q, u, q + 1, q + 1, u, u + 1); }
  return as([0, 0.38, 4, 0.02], part(solid(places, index), [seed % 2 ? R.mat[0] : R.mat[1]]));
}
function matShape(level: Level): Shape {
  const patches: [number, number, number][] = [[0, 0, 4.2], [4.3, 2.2, 1.9], [-3.9, 2.8, 1.5], [2.2, -4.3, 1.6], [-4.6, -2.1, 1.1], [0.6, 5.3, 0.9]], pods: Part[] = [], shines: Shine[] = [];
  for (let i = 0; i < 46; i++) { // small cups that stand in groups on the folds
    const group = i % 7, a = group * 0.9 + 0.3, r = 1.1 + group * 0.34, x = sin(a) * r + (chance(i, 1) - 0.5) * 0.9, z = cos(a) * r + (chance(i, 2) - 0.5) * 0.9, h = 0.1 + chance(i, 3) * 0.28, y = level(x, z) + 0.12;
    pods.push(as(SKIN, tube(0.05 + h * 0.18, 0.03, h, 7, R.mat[1], x, y + h / 2, z, (chance(i, 4) - 0.5) * 0.5, 0, (chance(i, 5) - 0.5) * 0.5)));
    if (i % 3 === 0) shines.push({ shape: bead(0.035, [x, y + h + 0.02, z]), colour: R.glow, x, z, order: i });
  }
  return { parts: [...patches.map(([x, z, s], i) => skin(level, x, z, s, i + 1)), ...pods, ...rubble(level, 9, 4.6, 7, 0.4, 3, '#4b4f55')], shines };
}
/** tall: metres east, metres south, height, thickness. The first ones are what you bump into, see places.ts. */
function growth(level: Level, place: Place, alive: boolean): Shape {
  const parts: Part[] = [], shines: Shine[] = [], tall: [number, number, number, number][] = place.solid.map(([x, z, r], i) => [x, z, alive ? 7.2 - i * 0.9 : 5.6 - i * 0.7, r * 0.5]);
  const many = alive ? 26 : 17;
  for (let i = 0; i < many; i++) { const a = i * 2.4, r = 1.9 + 6.4 * ((i + 0.5) / many) ** 0.6; tall.push([sin(a) * r, cos(a) * r, 0.7 + chance(i, 7) * 1.9, 0.09 + chance(i, 8) * 0.1]); }
  tall.forEach(([x, z, high, wide], i) => {
    const big = i < place.solid.length, s = stalk(x, z, level(x, z), high, wide, alive ? (chance(i, 9) - 0.5) * 0.9 : -0.75 - chance(i, 9) * 0.3, i, alive ? R.alive : R.stalk, alive ? SKIN : STONE, !alive);
    parts.push(s.part);
    if (!alive) return;
    const lines: T.BufferGeometry[] = [];
    for (let k = 0; k < (big ? 7 : 3); k++) { const a = (k + 0.5) / (big ? 7 : 3) * 2 * PI; lines.push(thread(big ? 0.022 : 0.012, Array.from({ length: 9 }, (_, n) => s.at(0.12 + n / 8 * 0.84, a + n * 0.04, 0.005)))); }
    for (let k = 0; k < (big ? 9 : 4); k++) lines.push(bead(big ? 0.1 : 0.045, s.at(0.985, k * 2.4, -wide * 0.25)));
    shines.push({ shape: joined(lines), colour: R.glow, x, z, order: i });
  });
  if (!alive) { // one that fell, in pieces, and the one that was bitten
    for (let k = 0; k < 4; k++) { const x = -1.5 - k * 1.35, z = 6.1 + k * 0.35; parts.push(as(STONE, { ...tube(0.3 - k * 0.04, 0.34 - k * 0.04, 1.15, 12, R.stalk, x, level(x, z) + 0.24, z, 0.1 * k, k * 0.2, PI / 2 + 0.06 * k) })); }
  } else parts.push(skin(level, 2.8, 5.6, 1.5, 1), skin(level, -5.8, -3.4, 1.9, 3), skin(level, 6.2, -3, 1.2, 5));
  return { parts: [...parts, ...rubble(level, alive ? 10 : 26, 1, 8.5, alive ? 0.2 : 0.28, 5, alive ? '#3d4046' : R.stalk)], shines };
}

/* ---------- What was built ---------- */

/** A standing stone: a slab with sharp edges that gets a little thinner towards the top. Its foot is at 0. */
function slab(wide: number, high: number, deep: number): T.BufferGeometry {
  const g = housing(wide, high, deep, 0.05, R.stone).shape, p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 - 0.12 * (p.getY(i) / high + 0.5); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  g.computeVertexNormals();
  return g.translate(0, high / 2, 0);
}
/** The lines down one side of a stone, as thin strips: they run side by side and turn corners together. */
function lines(wide: number, high: number, deep: number, seed: number): T.BufferGeometry {
  const strips: T.BufferGeometry[] = [], n = 6, step = wide * 0.66 / n;
  const strip = (x: number, y: number, w: number, h: number) => strips.push(new T.BoxGeometry(w, h, 0.02).translate(x, y, deep / 2 * (1 - 0.12 * y / high) + 0.004));
  for (let i = 0; i < n; i++) {
    let x = (i - (n - 1) / 2) * step, y = high * (0.93 - 0.05 * chance(i, seed));
    for (let k = 0; k < 3; k++) {
      const down = high * (0.13 + 0.16 * chance(i + k * 7, seed + 1)), to = k === 2 ? y - down : max(high * 0.1, y - down), side = (chance(k, seed + 2) < 0.5 ? -1 : 1) * step * (k < 2 ? 1 : 0) * (i > 0 && i < n - 1 ? 1 : 0);
      strip(x, (y + to) / 2, 0.022, y - to);
      if (side) strip(x + side / 2, to, abs(side) + 0.022, 0.022);
      x += side; y = to - (side ? 0 : high * 0.03);
    }
    if (i % 2) strip(x, y - 0.05, 0.1, 0.1);
  }
  return joined(strips);
}
/** Turn a shape about the middle of a place, and put it somewhere. */
const put = (g: T.BufferGeometry, x: number, y: number, z: number, turn = 0, lean = 0, roll = 0) => g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(lean, turn, roll, 'YXZ')).setPosition(x, y, z));
const home = (p: Point) => { const at = thisSide(p, { x: 0, z: 0 }); return Math.atan2(at.x - p.x, at.z - p.z); };

const TALL = 7.2, BROAD = 1.9, DEEP = 0.95;
function stoneShape(level: Level, place: Place, seed: number): Shape {
  const turn = home(place), foot = -0.5;
  return { parts: [as(SLICK, part(put(slab(BROAD, TALL, DEEP), 0, foot, 0, turn), [R.stone])), ...rubble(level, 15, 1.5, 4.4, 0.4, seed, '#565c63')], shines: [{ shape: put(lines(BROAD, TALL, DEEP, seed), 0, foot, 0, turn), colour: R.line, x: 0, z: 0, order: 0 }] };
}
/** The one that was pushed over: it lies on its back, its hollow foot beside the shaft it stood on. */
function fallenShape(level: Level): Shape {
  const at = (g: T.BufferGeometry) => put(g.rotateX(-PI / 2).rotateY(-PI / 2).rotateZ(0.07), 0, 0.62, 0, 0, 0, 0), foot = -TALL / 2 - 1.5, y = level(foot, 0), dark: Finish = [0, 1, 0, 0.011], parts: Part[] = [];
  parts.push(as(SLICK, part(at(slab(BROAD, TALL, DEEP)), [R.stone])), as(dark, part(new T.CircleGeometry(1.25, 28).rotateX(-PI / 2), ['#000', foot, y + 0.07, 0])));
  for (let i = 0; i < 9; i++) { const a = i / 9 * 2 * PI + 0.2, x = foot + sin(a) * 1.5, z = cos(a) * 1.5; parts.push(as(STONE, part(new T.BoxGeometry(0.95, 0.42, 0.6), ['#4a5057', x, level(x, z) + 0.12 + 0.1 * chance(i, 4), z, (chance(i, 1) - 0.5) * 0.5, a, 0.25 + chance(i, 2) * 0.35]))); }
  parts.push(as(SLICK, hoop(1.22, 0.09, R.stone, foot, y + 0.1, 0)));
  return { parts: [...parts, ...rubble(level, 34, 1.9, 6, 0.42, 11, '#4a5057')], shines: [{ shape: at(lines(BROAD, TALL, DEEP, 9)), colour: R.line, x: 0, z: 0, order: 0 }, { shape: new T.TorusGeometry(1.1, 0.025, 5, 40).rotateX(PI / 2).translate(foot, y + 0.12, 0), colour: R.line, x: foot, z: 0, order: 2 }] };
}
function gateShape(level: Level): Shape {
  const parts: Part[] = [], shines: Shine[] = [], high = 6.2;
  RING.forEach((o, i) => {
    const y = level(o.x, o.z) - 0.4, turn = o.a + PI, lean = 0.09;
    parts.push(as(SLICK, part(put(slab(1.7, high, 0.8), o.x, y, o.z, turn, lean), [R.stone])));
    shines.push({ shape: put(lines(1.7, high, 0.8, 20 + i), o.x, y, o.z, turn, lean), colour: R.line, x: o.x, z: o.z, order: i + 1 });
    // A channel in the ground from each stone to the middle.
    const run: T.BufferGeometry[] = [];
    for (let r = 2.1; r < 9.9; r += 0.65) { const x = sin(o.a) * r, z = cos(o.a) * r; run.push(new T.BoxGeometry(0.07, 0.03, 0.5).rotateY(o.a).translate(x, level(x, z) + 0.08, z)); }
    shines.push({ shape: joined(run), colour: R.line, x: o.x / 2, z: o.z / 2, order: i + 1 });
  });
  // The eye: a black ball, half sunk, in a stepped collar.
  parts.push(as([0.6, 0.08, 0, 0.012], part(new T.SphereGeometry(1.35, 48, 32), ['#050608', 0, 0.35, 0])), as(SLICK, tube(1.75, 1.95, 0.5, 48, R.stone, 0, 0.05, 0)), as(SLICK, tube(2.05, 2.3, 0.3, 48, R.stone, 0, -0.02, 0)));
  shines.push({ shape: joined([new T.TorusGeometry(0.62, 0.03, 6, 48).rotateX(PI / 2).translate(0, 1.56, 0), new T.TorusGeometry(1.36, 0.025, 6, 64).rotateX(PI / 2).translate(0, 0.42, 0)]), colour: R.line, x: 0, z: 0, order: 0 });
  return { parts: [...parts, ...rubble(level, 24, 12, 15, 0.5, 13, '#565c63')], shines };
}
/** The picture the eye shows once it is awake: a white world with nine burning rings. */
function vision(): { group: T.Group; turn: (time: number, strength: number) => void } {
  const group = new T.Group(), strength = { value: 0 }, time = { value: 0 };
  const material = new T.ShaderMaterial({
    defines: { USE_FOG: '' }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { strength, time, tint: { value: new T.Color(R.line) } },
    vertexShader: 'varying vec3 n, see, q; void main() { q = position; n = normalMatrix * normal;\n#include <begin_vertex>\n#include <project_vertex>\nsee = -mvPosition.xyz; }',
    fragmentShader: `uniform float strength, time; uniform vec3 tint; varying vec3 n, see, q;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float soft(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + 1.), f.x), f.y), f.z); }
      void main() {
        vec3 p = normalize(q); float cracks = abs(soft(p * 4.) - .5) + .5 * abs(soft(p * 9. + 4.) - .5), rim = 1. - abs(dot(normalize(n), normalize(see)));
        float ice = .1 + .3 * smoothstep(.02, .3, cracks) + .12 * soft(p * 22.), scan = .75 + .25 * sin(gl_FragCoord.y * 1.4 - time * 5.);
        gl_FragColor = vec4(mix(vec3(.85, .95, 1.), tint, .35 + rim * .4) * (ice + 1.1 * rim * rim * rim) * scan * strength, 1.);
      }`,
  });
  const world = new T.Mesh(new T.SphereGeometry(1.9, 48, 32), material);
  const spots = Array.from({ length: 9 }, (_, i) => { const y = 1 - (i + 0.5) / 9 * 2, r = Math.sqrt(1 - y * y), a = i * 2.4, at = new T.Vector3(sin(a) * r, y, cos(a) * r); return new T.TorusGeometry(0.2, 0.022, 6, 28).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), at)).translate(...at.multiplyScalar(1.93).toArray()); });
  const burning = new T.Mesh(joined(spots), new T.MeshBasicMaterial({ color: '#ffb36a', transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
  const ray = new T.Mesh(new T.CylinderGeometry(1.7, 0.5, 3.1, 32, 1, true).translate(0, -3.2, 0), new T.MeshBasicMaterial({ color: R.line, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
  world.add(burning);
  group.add(world, ray);
  group.position.y = 6.2;
  return { group, turn(t, much) {
    group.visible = much > 0.01;
    strength.value = much; time.value = t;
    world.rotation.y = t * 0.12; world.scale.setScalar(0.3 + 0.7 * much);
    (burning.material as T.MeshBasicMaterial).opacity = much * (0.75 + 0.25 * sin(t * 2));
    (ray.material as T.MeshBasicMaterial).opacity = much * 0.05;
  } };
}

/* ---------- What Commander Adeyemi left ---------- */

const CLOTH: Finish = [0, 0.9, 0, 0];
function campShape(level: Level): Shape {
  const parts: Part[] = [], y = (x: number, z: number) => level(x, z), old = C.wreck, dark = C.wreckDark;
  // A tunnel tent on hoops. Its far end has come down.
  for (let i = 0; i < 4; i++) parts.push(as(CLOTH, arch(1.75 - i * 0.05, 1.95 - i * 0.16, 0.05, 1.02, [i % 2 ? R.tent : '#7c8186', 0, y(0, 0) - 0.05, 1.5 - i, -0.02 * i, 0, 0.02 * i], 0, 1, 0.02)));
  for (let i = 0; i < 5; i++) parts.push(arch(1.84 - i * 0.05, 2.04 - i * 0.16, 0.07, 0.09, [dark, 0, y(0, 0) - 0.05, 2 - i, 0, 0, 0.02 * i], 0, 1, 0.02));
  parts.push(as([0, 1, 0, 0.011], part(new T.CircleGeometry(1.6, 24, 0, PI).scale(1, 1.1, 1), ['#020303', 0, y(0, 0), 0.9])), // the dark inside
    as(CLOTH, part(new T.PlaneGeometry(1.3, 1.9, 6, 6).rotateY(0.5), ['#6d7277', -1.55, y(0, 2) + 0.75, 2.3, 0, 0, 0.3])),
    box(0.7, 0.16, 1.7, '#3c4650', 0.7, y(0, 1) + 0.28, 1.1), box(0.6, 0.1, 0.4, C.cloth, 0.7, y(0, 1) + 0.4, 0.45));
  for (const [x, z] of [[2.5, 2.1], [-2.5, 2.1], [2.5, -1.7], [-2.5, -1.7]] as const) parts.push(strut([x, y(x, z), z], [x * 0.68, y(0, 0) + 1.3, z], 0.018, dark), tube(0.03, 0.03, 0.3, 6, old, x, y(x, z) + 0.08, z, 0.3, 0, x * 0.1));
  // The mast, bent halfway, with its dish hanging.
  const mx = 4.4, mz = 1.6, my = y(mx, mz);
  parts.push(tube(0.07, 0.09, 3.4, 10, old, mx, my + 1.6, mz), strut([mx, my + 3.25, mz], [mx + 1.3, my + 4.5, mz + 0.5], 0.055, old, 8), ...[0, 1, 2].map(i => strut([mx, my + 1, mz], [mx + sin(i * 2.1) * 0.75, my, mz + cos(i * 2.1) * 0.75], 0.035, dark)),
    as([0.5, 0.5, 1, 0], part(new T.SphereGeometry(0.62, 24, 8, 0, 2 * PI, 0, 1.1).scale(1, 0.6, 1), [old, mx + 1.35, my + 4.1, mz + 0.5, 2.5, 0.4, 0.5])), pipe(0.014, dark, [mx, my + 3, mz], [mx + 0.5, my + 1.6, mz + 0.5], [mx + 0.9, my + 0.05, mz + 1.1], [1.6, y(1.6, 2.6) + 0.04, 2.6]));
  // Crates, and the recorder on top of one.
  const cx = -3.6, cz = 2.8, cy = y(cx, cz);
  parts.push(housing(1, 0.62, 0.7, 0.05, old, cx, cy + 0.28, cz, 0, 0.3, 0), housing(0.8, 0.5, 0.6, 0.05, '#50575c', cx + 0.1, cy + 0.84, cz - 0.05, 0, 0.1, 0), housing(0.9, 0.6, 0.7, 0.05, old, cx - 1, cy + 0.2, cz + 0.9, 0.25, 0.9, 0.2), box(0.34, 0.12, 0.24, dark, cx + 0.15, cy + 1.15, cz), lit(box(0.05, 0.02, 0.05, C.signal, cx + 0.25, cy + 1.215, cz + 0.06), 2),
    strut([2.1, y(2.1, 3.9), 3.9], [2.5, y(2.5, 4) + 0.9, 4.2], 0.03, dark), strut([2.7, y(2.7, 3.7), 3.7], [2.3, y(2.5, 4) + 0.9, 4.2], 0.03, dark), box(0.8, 0.04, 0.5, old, 2.4, y(2.4, 4.1) + 0.72, 4.1, 0.1, 0.2, 0.12));
  return { parts: [...parts, ...rubble(level, 12, 3, 6.5, 0.16, 21, '#565c63')], decals: [decal('00', 0.5, 0.25, [cx + 0.25, cy + 0.3, cz + 0.37], 0, 0.3)], shines: [{ shape: bead(0.035, [cx + 0.25, cy + 1.24, cz + 0.06]), colour: C.signal, x: cx, z: cz, order: -1 }] };
}
function lostShape(level: Level): Shape {
  const y = level(0, 0), parts: Part[] = [], x = 2.9, bits = [[3.6, 1.8], [4.3, -0.9], [2.6, 3.1], [-2.9, 2.6]] as const;
  for (const [i, [bx, bz]] of bits.entries()) parts.push(i % 2 ? box(0.8, 0.05, 0.5, C.wreck, bx, level(bx, bz) + 0.08, bz, 0.2, i, 0.1) : housing(0.5, 0.35, 0.4, 0.04, C.wreckDark, bx, level(bx, bz) + 0.12, bz, 0.2, i * 2, 0.3));
  // A wheel that came off, and footprints' worth of empty cases.
  parts.push(as([0, 0.95, 0, 0], tube(0.62, 0.62, 0.42, 20, C.tyre, x + 1.5, level(x + 1.5, 2.4) + 0.2, 2.4, 0.1, 0, 0.12)), tube(0.3, 0.3, 0.46, 14, C.wreck, x + 1.5, level(x + 1.5, 2.4) + 0.2, 2.4, 0.1, 0, 0.12));
  return { parts: [...parts, ...rubble(level, 12, 3, 6, 0.3, 31, '#565c63')], more: group => {
    const v = makeVehicle('heavy'), lying = new T.Group();
    v.wheels[1].visible = false;
    v.arm!.visible = false;
    v.wear!({ harm: 1, dust: 0.75 }, 3);
    lying.add(v.group);
    // Three cuts through the door, which now faces the sky.
    const cuts = meshes(model([0, 1, 2].flatMap(i => [as([0, 1, 0, 0.011], part(new T.CircleGeometry(1, 20).scale(0.075, 0.92 - i * 0.1, 1).rotateZ(0.5).rotateY(PI / 2), ['#000', 1.3, 1.95, 0.35 - i * 0.42])),
      ...[-1, 1].map(s => as([0.9, 0.3, 0, 0], part(new T.BoxGeometry(0.05, 1.5 - i * 0.2, 0.03).rotateX(-0.5), ['#a7aeb2', 1.315, 1.95, 0.35 - i * 0.42 + s * 0.085])))])));
    lying.add(cuts);
    lying.rotation.set(0.06, 0.5, 1.42, 'YXZ');
    lying.position.set(1.5, y + 1.1, 0.2);
    group.add(lying);
  } };
}
function drillShape(level: Level): Shape {
  const parts: Part[] = [], top = 5.4, y = level(0, 0), old = C.wreck, dark = C.wreckDark, ice: Finish = [0.1, 0.15, 0, 0.12];
  parts.push(as([0, 1, 0, 0.011], part(new T.CircleGeometry(0.62, 28).rotateX(-PI / 2), ['#000', 0, y + 0.09, 0])), as(ice, hoop(0.7, 0.12, '#7fa9ba', 0, y + 0.06, 0)), hoop(0.64, 0.05, old, 0, y + 0.18, 0));
  for (let i = 0; i < 3; i++) { const a = i * 2 * PI / 3 + 0.5, x = sin(a) * 1.75, z = cos(a) * 1.75; parts.push(strut([x, level(x, z), z], [sin(a) * 0.16, y + top, cos(a) * 0.16], 0.075, old, 8), strut([x * 0.62, y + top * 0.38, z * 0.62], [sin(a + 2.1) * 1.09, y + top * 0.38, cos(a + 2.1) * 1.09], 0.035, dark), tube(0.24, 0.28, 0.09, 12, dark, x, level(x, z) + 0.04, z)); }
  parts.push(tube(0.28, 0.34, 0.3, 12, dark, 0, y + top, 0), tube(0.2, 0.2, 0.12, 16, old, 0, y + top - 0.32, 0, PI / 2), strut([0, y + top - 0.4, 0], [0, y + 0.05, 0], 0.016, '#9aa2a7'), box(0.5, 0.4, 0.5, old, 0.95, y + 1.5, 0.3, 0, 0.5, 0), tube(0.17, 0.17, 0.56, 14, dark, 0.95, y + 1.85, 0.3, PI / 2, 0.5, 0));
  // The generator and the ice cores, in a row as she laid them out.
  const gx = 4.8, gz = 2.2, gy = level(gx, gz);
  parts.push(housing(1.5, 0.9, 0.95, 0.06, old, gx, gy + 0.5, gz, 0, -0.4, 0), tube(0.07, 0.07, 0.7, 8, dark, gx + 0.4, gy + 1.2, gz), pipe(0.035, dark, [gx - 0.6, gy + 0.3, gz], [3, level(3, 1.9) + 0.05, 1.9], [1.9, level(1.9, 0.6) + 0.05, 0.6], [1, y + 1.3, 0.3]));
  for (let i = 0; i < 6; i++) { const z = -2.4 - i * 0.34, x = -2.2; parts.push(as(i === 5 ? [0, 0.9, 0, 0.011] : ice, tube(0.11, 0.11, 1.7 - i * 0.08, 12, i === 5 ? '#0a0c0e' : '#8fb4c4', x, level(x, z) + 0.16, z, 0, 0, PI / 2))); }
  parts.push(box(0.09, 0.1, 2.3, dark, -2.8, level(-2.8, -3.2) + 0.05, -3.2), box(0.09, 0.1, 2.3, dark, -1.6, level(-1.6, -3.2) + 0.05, -3.2));
  // Her helmet, on its strap.
  const hx = sin(0.5) * 1.12, hz = cos(0.5) * 1.12, hy = y + 1.72;
  parts.push(as([0.1, 0.5, 0, 0.011], part(new T.SphereGeometry(0.2, 24, 18), ['#aab0b3', hx, hy, hz + 0.16])), as([1, 0.1, 0, 0.011], part(new T.SphereGeometry(0.17, 24, 16).scale(1, 0.8, 0.9), [C.visor, hx, hy, hz + 0.24])), hoop(0.15, 0.025, dark, hx, hy - 0.16, hz + 0.16), limbShape(0.012, 0.3, dark, hx, hy + 0.3, hz + 0.08, 0.3), ball(0.03, '#c65a33', hx + 0.17, hy + 0.05, hz + 0.16));
  return { parts: [...parts, ...rubble(level, 20, 1.6, 6, 0.24, 41, '#8fa4ad')], decals: [decal('@HELIX', 0.8, 0.22, [gx - 0.19, gy + 0.56, gz + 0.44], 0, -0.4)], shines: [{ shape: bead(0.06, [0, y + top + 0.22, 0]), colour: C.signal, x: 0, z: 0, order: -1 }] };
}

/* ---------- Bringing them onto the screen ---------- */

const MAKE: Record<PlaceId, (level: Level, place: Place) => Shape> = {
  mat: matShape, garden: (l, p) => growth(l, p, false), grove: (l, p) => growth(l, p, true), stone1: (l, p) => stoneShape(l, p, 1), stone2: (l, p) => stoneShape(l, p, 5), stone3: fallenShape, gate: gateShape,
  camp: campShape, lostRover: lostShape, drill: drillShape,
};
/** Turns one on: how brightly each light in it shines now, 0 to about 3. eye: where you are, measured from its middle. */
type Relic = { group: T.Group; shine: (bright: (s: Shine) => number) => void };
function make(id: PlaceId, level: Level): Relic {
  const shape = MAKE[id](level, placeOf(id)), group = meshes(model(shape.parts));
  for (const d of shape.decals ?? []) group.add(new T.Mesh(d.shape, decalMaterial(d)));
  shape.more?.(group);
  const all = (shape.shines ?? []).map(s => { const m = new T.Mesh(s.shape, new T.MeshBasicMaterial({ color: s.colour })); group.add(m); return { s, m: m.material, full: new T.Color(s.colour) }; });
  return { group, shine: bright => { for (const { s, m, full } of all) m.color.copy(full).multiplyScalar(bright(s)); } };
}
/** How the lights behave at each place. near: 0 far away, 1 right beside it. woken: 0 to 1, after it has been studied. */
function bright(id: PlaceId, s: Shine, time: number, eye: Point, woken: number): number {
  const far = hypot(s.x - eye.x, s.z - eye.z), near = clamp(1 - far / 9, 0, 1);
  if (s.order < 0) return time * 0.7 % 1 < 0.12 ? 3 : 0.12; // a lamp that still blinks
  if (id === 'mat') return 0.25 + 0.35 * sin(time * 0.8 + s.order) ** 2;
  if (id === 'grove') return 0.16 + 0.1 * sin(time * 0.6 + s.order * 1.9) + 1.9 * near * near * (3 - 2 * near); // it greets you as you walk by
  if (id === 'gate') { const lit = clamp(woken * 11 - s.order, 0, 1); return 0.05 + lit * (1.5 + 0.35 * sin(time * 1.6 - s.order * 0.7)); }
  return 0.14 + 0.5 * near + woken * (0.75 + 0.35 * sin(time * 1.2 + s.order));
}

const SHOWN = 260; // metres: beyond this the haze hides them
const made = new Map<PlaceId, Relic>(), woken = new Map<PlaceId, number>();
let time = 0, dream: ReturnType<typeof vision> | null = null, lamps = '';
/** Show what is near. eye: the commander or the vehicle. */
/** Make one of them where it stands. */
function settle(p: (typeof PLACES)[number]): Relic {
  const y = groundAt(p.x, p.z), r = make(p.id, (x, z) => groundAt(p.x + x, p.z + z) - y);
  made.set(p.id, r);
  scene.add(r.group);
  if (p.id === 'gate') r.group.add((dream = vision()).group);
  return r;
}
/** Make one before somebody comes near. Returns it, or null when all are there. */
export function readyRelic(): T.Object3D | null {
  const p = PLACES.find(p => !made.has(p.id)), r = p && settle(p);
  if (r) r.group.visible = false;
  return r?.group ?? null;
}
export function showRelics(g: Game | null, eye: Point, d: number): void {
  time += d;
  if (!g) { woken.clear(); for (const r of made.values()) r.group.visible = false; lamps = ''; showLamplight('relics', []); return; }
  let glow = '';
  for (const p of PLACES) {
    const far = distance(p, eye), on = far < SHOWN;
    let r = made.get(p.id);
    if (r) r.group.visible = on;
    if (!on) { woken.delete(p.id); continue; }
    r ??= settle(p);
    const at = thisSide(eye, p), busy = g.study?.id === p.id && p.verb === 'Wake' ? 1 - g.study.left / p.seconds : 0, want = isStudied(g, p.id) ? 1 : busy * 0.9, was = woken.get(p.id) ?? want, now = was + clamp(want - was, -d * 0.5, d * 0.25);
    woken.set(p.id, now);
    r.group.position.set(at.x, groundAt(p.x, p.z), at.z);
    if (far < 160) r.shine(s => bright(p.id, s, time, { x: eye.x - at.x, z: eye.z - at.z }, now));
    if (p.id === 'gate') { dream!.turn(time, smooth(0.9, 1, now)); }
    if (p.id === 'grove') glow += `${p.id} ${at.x} ${at.z};`;
    else if (p.id === 'gate' && now > 0.5) glow += `${p.id} ${at.x} ${at.z};`;
  }
  if (glow !== lamps) { lamps = glow; showLamplight('relics', glow.split(';').filter(Boolean).map(s => { const [id, x, z] = s.split(' '); return { x: +x, z: +z, radius: id === 'gate' ? 14 : 11, colour: id === 'gate' ? R.line : R.glow }; })); }
}

/** One of them on a flat floor, for the menus, with how much room it takes: [radius, height]. */
export const ROOMY: Record<PlaceId, [number, number]> = { mat: [5, 1], garden: [8.5, 5.5], grove: [8.5, 7], stone1: [3.5, 6.8], stone2: [3.5, 6.8], stone3: [5.5, 2], gate: [13, 7], camp: [5.5, 4], lostRover: [5, 3], drill: [5, 5.6] };
export function stillRelic(id: PlaceId): T.Group {
  const r = make(id, () => 0);
  r.shine(s => bright(id, s, 0.5, { x: 2, z: 3 }, 1));
  if (id === 'gate') { const v = vision(); v.turn(1, 1); r.group.add(v.group); }
  return r.group;
}
