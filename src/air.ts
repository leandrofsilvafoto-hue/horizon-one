// What hangs in the air: dust blowing past, and steam that rises from cracks in the ground.
import * as T from 'three';
import { crags } from './crags.ts';
import { ZERO } from './data.ts';
import { LOOK } from './look.ts';
import { BENT, bending } from './round.ts';
import { lerp, type Point } from './maths.ts';
import { nearMouth } from './mines.ts';
import { depositSpots, groundAt, roughness } from './planet.ts';
import { pebbleShapes } from './stones.ts';
import { weather } from './world.ts';
import { cragMaterial } from './surfaces.ts';
import { fieldGround, fieldTime } from './fields.ts';
import { fields } from './vents.ts';

const { sin, cos, hypot, PI } = Math, A = LOOK.air;
export const air = new T.Group();
air.add(fieldGround);
const time = { value: 0 }, blown = { value: 0 }, gale = { value: 0 }, middle = { value: new T.Vector3() }, bright = { value: new T.Color() }, fade = { value: 1 };
const chance = (i: number, k: number) => { const v = sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

/* ---------- Dust on the wind ---------- */
// Thin flecks in a box around the camera's subject. One that blows out on one side comes back in on the other.
const FLECKS = 260, BLOWN = 1500, // in a dust storm
   BOX = [70, 16, 70];
const flecks = new T.InstancedBufferGeometry();
flecks.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
flecks.setIndex([0, 1, 2, 0, 2, 3]);
flecks.instanceCount = FLECKS;
flecks.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(Array.from({ length: BLOWN * 4 }, (_, i) => chance(i, 1))), 4));
const dust = new T.Mesh(flecks, new T.ShaderMaterial({
  transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { time, blown, gale, middle, bright, fade, bending },
  vertexShader: `${BENT}attribute vec4 spot; uniform float time, blown, gale; uniform vec3 middle; varying vec2 on; varying float strong;
    void main() {
      vec3 box = vec3(${BOX.map(v => v.toFixed(1)).join()}), wind = vec3(3.4, -.12, 1.5) * (.6 + spot.w * .9);
      vec3 p = spot.xyz * box + wind * blown;
      p.y += sin(time * .7 + spot.w * 40.) * .5;
      p = middle + mod(p - middle, box) - box * .5; p.y += box.y * .42;
      vec3 q = p - middle; strong = smoothstep(.5, .36, abs(q.x) / box.x) * smoothstep(.5, .36, abs(q.z) / box.z);
      vec4 v = viewMatrix * vec4(p, 1.);
      strong *= smoothstep(2., 6., -v.z) * (.35 + .65 * spot.w);
      vec2 way = normalize((viewMatrix * vec4(wind, 0.)).xy + 1e-4);
      float wide = max(.012 + spot.y * .012, -v.z * .00045);
      v.xy += way * position.x * wide * (2. + 6. * spot.x) * (1. + gale * 5.) + vec2(-way.y, way.x) * position.y * wide;
      on = position.xy;
      gl_Position = projectionMatrix * bent(v);
    }`,
  fragmentShader: `uniform vec3 bright; uniform float fade; varying vec2 on; varying float strong;
    void main() { gl_FragColor = vec4(bright, strong * fade * (1. - on.x * on.x) * (1. - on.y * on.y)); }`,
}));
dust.frustumCulled = false;
dust.renderOrder = 4;
air.add(dust);

/* ---------- Metal rain ---------- */
// Drops of molten metal that fall fast and nearly straight, and where they hit, sparks that jump from the ground.
const DROPS = 1500, TALL = 34, HITS = 420, pour = { value: 0 }, dropped = { value: 0 }, hot0 = { value: new T.Color(LOOK.metal.drop[0]) }, hot1 = { value: new T.Color(LOOK.metal.drop[1]) };
const quads = (count: number, k: number) => { const q = new T.InstancedBufferGeometry(); q.setAttribute('position', flecks.attributes.position); q.setIndex([0, 1, 2, 0, 2, 3]); q.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(Array.from({ length: count * 4 }, (_, i) => chance(i, k))), 4)); q.instanceCount = count; return q; };
const hotShade = `uniform vec3 hot0, hot1; varying vec2 on; varying float strong;
    void main() { float a = (1. - on.y * on.y) * (on.x * .5 + .5) * (1. - smoothstep(.8, 1., on.x)); gl_FragColor = vec4(mix(hot1, hot0, a) * (1.2 + 2.6 * a) * strong * a, 1.); }`;
const drops = new T.Mesh(quads(DROPS, 31), new T.ShaderMaterial({
  transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { dropped, middle, pour, hot0, hot1, bending },
  vertexShader: `${BENT}attribute vec4 spot; uniform float dropped, pour; uniform vec3 middle; varying vec2 on; varying float strong;
    void main() {
      vec3 box = vec3(84., ${TALL}., 84.), way = normalize(vec3(.16, -1., -.1));
      vec3 p = spot.xyz * box + way * dropped * (26. + 14. * spot.w);
      p = middle + mod(p - middle, box) - box * .5; p.y += box.y * .47;
      vec3 q = p - middle; strong = smoothstep(.5, .4, abs(q.x) / box.x) * smoothstep(.5, .4, abs(q.z) / box.z) * step(fract(spot.w * 7.3), pour) * (.35 + .65 * spot.x);
      vec4 v = viewMatrix * vec4(p, 1.);
      strong *= smoothstep(1.5, 5., -v.z);
      vec3 along = (viewMatrix * vec4(way, 0.)).xyz; vec2 flat2 = normalize(along.xy + 1e-4);
      float wide = max(.026 + .022 * spot.y, -v.z * .0009);
      v.xyz += along * position.x * (.5 + .8 * spot.y); v.xy += vec2(-flat2.y, flat2.x) * position.y * wide;
      on = position.xy;
      gl_Position = projectionMatrix * bent(v);
    }`,
  fragmentShader: hotShade,
}));
/** The ground under each spark is worked out here, a few at a time. xyz: where. w: when it hit. */
const landed = new T.InstancedBufferAttribute(new Float32Array(HITS * 4).fill(-9), 4).setUsage(T.DynamicDrawUsage), hits = new T.Mesh(quads(HITS, 37), new T.ShaderMaterial({
  transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { dropped, hot0, hot1, bending },
  vertexShader: `${BENT}attribute vec4 spot, landed; uniform float dropped; varying vec2 on; varying float strong;
    void main() {
      float t = (dropped - landed.w) * (1.6 + spot.w), a = spot.x * 40.; strong = t < 0. || t > 1. ? 0. : (1. - t) * (1. - t) * 1.3;
      vec3 go = vec3(sin(a) * 1.5, 3.2 + 2.4 * spot.y, cos(a) * 1.5), p = landed.xyz + go * t * .55 - vec3(0., 2.6 * t * t, 0.);
      vec4 v = viewMatrix * vec4(p, 1.); vec2 way = normalize((viewMatrix * vec4(go - vec3(0., 9.4 * t, 0.), 0.)).xy + 1e-4);
      float wide = max(.03, -v.z * .0011); v.xy += way * position.x * wide * 5. + vec2(-way.y, way.x) * position.y * wide;
      on = position.xy;
      gl_Position = strong > 0. ? projectionMatrix * bent(v) : vec4(2., 2., 2., 1.);
    }`,
  fragmentShader: hotShade,
}));
hits.geometry.setAttribute('landed', landed);
for (const m of [drops, hits]) { m.frustumCulled = false; m.renderOrder = 5; m.visible = false; air.add(m); }
let turnHit = 0;
function showMetal(centre: T.Vector3, d: number, much: number): void {
  const k = weather.metal * much;
  drops.visible = hits.visible = k > 0.01;
  if (!drops.visible) return;
  pour.value = k;
  dropped.value = (dropped.value + d) % 3600;
  for (let n = Math.min(40, Math.round(d * HITS * 1.7 * k + Math.random())); n > 0; n--) {
    const x = centre.x + (Math.random() - 0.5) * 72, z = centre.z + (Math.random() - 0.5) * 72;
    landed.setXYZW(turnHit, x, groundAt(x, z) + 0.05, z, dropped.value);
    turnHit = (turnHit + 1) % HITS;
  }
  landed.needsUpdate = true;
}

/* ---------- Clouds of dust in a storm ---------- */
// Large soft billows that roll past low over the ground, each one a few noisy discs thick.
const CLOUDS = 34, WIDE = 130, thick = { value: 0 }, near = { value: 50 }, rolling = new T.InstancedBufferGeometry();
rolling.setAttribute('position', flecks.attributes.position);
rolling.setIndex([0, 1, 2, 0, 2, 3]);
rolling.instanceCount = CLOUDS;
rolling.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(Array.from({ length: CLOUDS * 4 }, (_, i) => chance(i, 21))), 4));
const billows = new T.Mesh(rolling, new T.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { blown, middle, bright, thick, near, time, bending },
  vertexShader: `${BENT}attribute vec4 spot; uniform float blown, near, time; uniform vec3 middle; varying vec2 on; varying float strong, seed, light, high;
    void main() {
      vec2 p = spot.xy * ${WIDE}. + vec2(2.9, 1.3) * (.8 + spot.w * .5) * blown;
      p = middle.xz + mod(p - middle.xz, ${WIDE}.) - ${WIDE / 2}.; vec2 q = abs(p - middle.xz) / ${WIDE}.;
      float wide = 9. + 12. * spot.z; seed = spot.w * 60.; on = position.xy; light = .75 + .5 * spot.x;
      float up = 2. + wide * .2; vec4 v = viewMatrix * vec4(p.x, middle.y + up, p.y, 1.);
      // How high this corner is over the ground: the cloud thins out there, so the ground never cuts it off in a line.
      high = up + position.y * wide * viewMatrix[1].y;
      strong = smoothstep(.5, .36, q.x) * smoothstep(.5, .36, q.y) * smoothstep(7., 24., -v.z);
      // Thinner in the middle of the picture, so you can still see what you are doing.
      strong *= mix(.35, 1., smoothstep(6., 34., length(p - middle.xz)));
      v.xy += position.xy * vec2(wide * 1.7, wide);
      gl_Position = projectionMatrix * bent(v);
    }`,
  fragmentShader: `uniform vec3 bright; uniform float thick, time; varying vec2 on; varying float strong, seed, light, high;
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      float r = length(on); if (r > 1.) discard;
      vec2 p = on * 2.2 + seed - vec2(time * .5, 0.); float n = soft(p) * .6 + soft(p * 2.3 + 4.) * .4;
      gl_FragColor = vec4(bright * (.34 + .16 * n) * light, thick * strong * smoothstep(1., .25, r) * smoothstep(.25, .8, n) * smoothstep(0., 7., high) * .6);
    }`,
}));
billows.frustumCulled = false;
billows.renderOrder = 5;
billows.visible = false;
air.add(billows);

/* ---------- Steam from cracks ---------- */
/** Where steam comes out of the ground. */
export const vents: (Point & { size: number })[] = [];
for (let i = 0; vents.length < 11 && i < 600; i++) {
  const a = chance(i, 5) * 2 * PI, d = 62 + chance(i, 6) ** 0.8 * 210, x = sin(a) * d, z = cos(a) * d;
  if (hypot(x - ZERO.x, z - ZERO.z) < 34 || hypot(x - 62, z - 120) < 34 || roughness(x, z, 4) > 2 || vents.some(v => hypot(v.x - x, v.z - z) < 48)) continue;
  if (depositSpots.some(o => hypot(o.x - x, o.z - z) < 7) || crags.some(c => hypot(c.x - x, c.z - z) < c.reach + 5) || nearMouth({ x, z }, 8) || fields.some(f => hypot(f.x - x, f.z - z) < f.radius + 40)) continue;
  vents.push({ x, z, size: 0.8 + chance(i, 7) * 0.7 });
}
/** Vapour that is always there. rise: how high it goes, against the plain cracks. */
type Source = Point & { size: number; rise: number; tint: number[] };
const F = LOOK.field, always: Source[] = fields.flatMap(f => [
  ...f.vents.map((v, i): Source => f.kind === 'thermal' ? { ...v, size: 1.05 + i % 3 * 0.2, rise: 1.15, tint: F.steam } : { ...v, size: 1.25, rise: 0.2, tint: F.cold }),
  ...f.lava.map((l): Source => ({ ...l, size: l.r * 0.42, rise: 0.7, tint: F.smoke })),
]);
const MOST = vents.length + always.length, PUFFS = 14, puffs = new T.InstancedBufferGeometry();
puffs.setAttribute('position', flecks.attributes.position);
puffs.setIndex([0, 1, 2, 0, 2, 3]);
const from = new T.InstancedBufferAttribute(new Float32Array(MOST * PUFFS * 4), 4), turnOf = new T.InstancedBufferAttribute(new Float32Array(MOST * PUFFS), 1), manner = new T.InstancedBufferAttribute(new Float32Array(MOST * PUFFS * 4), 4);
puffs.setAttribute('manner', manner);
puffs.setAttribute('from', from);
puffs.setAttribute('age', turnOf);
const steam = new T.Mesh(puffs, new T.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { time, bright, fade, bending },
  vertexShader: `${BENT}attribute vec4 from, manner; attribute float age; varying vec3 tint; uniform float time; varying vec2 on; varying float strong, twist;
    void main() {
      float t = fract(time * .075 + age), s = from.w; twist = age * 40.; tint = manner.rgb; float low = 1. - manner.a;
      vec3 p = from.xyz + vec3(t * t * 7. + sin(t * 9. + age * 30.) * .5 * t, pow(t, .8) * 13. * manner.a + .3 * max(low, 0.), t * t * 3.4) * s;
      vec4 v = viewMatrix * vec4(p, 1.);
      float a = age * 50. + t * 1.6, wide = (.35 + t * 3.1) * s * (1. + max(low, 0.) * .5);
      v.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * wide;
      strong = smoothstep(0., .07, t) * pow(max(1. - t, 0.), 1.5) * smoothstep(5., 14., -v.z);
      on = position.xy;
      gl_Position = projectionMatrix * bent(v);
    }`,
  fragmentShader: `uniform vec3 bright; varying vec2 on; varying vec3 tint; varying float strong, twist;
    void main() {
      float r = length(on), a = atan(on.y, on.x), edge = 1. + .16 * sin(a * 3. + twist) + .1 * sin(a * 5. - twist * 2.);
      gl_FragColor = vec4(bright * tint * (.75 + .25 * on.y), strong * .62 * pow(max(1. - r * edge, 0.), 1.3));
    }`,
}));
steam.frustumCulled = false;
steam.renderOrder = 3;
air.add(steam);

// Stones baked dark around each crack.
const rims = new T.InstancedMesh(pebbleShapes()[0], cragMaterial, vents.length * 9), helper = new T.Object3D(), burnt = new T.Color(A.crack);
rims.castShadow = rims.receiveShadow = true;
rims.frustumCulled = false;
air.add(rims);

let gone = 'nothing yet';
/** Cracks give way to whatever is built near them. */
function openVents(built: Point[]): Point[] {
  const open = vents.filter(v => !built.some(b => hypot(b.x - v.x, b.z - v.z) < 17)), key = open.map(v => v.x | 0).join();
  if (key === gone) return open;
  gone = key;
  let stones = 0, puff = 0;
  const breathe = (v: Source) => { for (let k = 0; k < PUFFS; k++) { from.setXYZW(puff, v.x, groundAt(v.x, v.z) + 0.1, v.z, v.size); manner.setXYZW(puff, v.tint[0], v.tint[1], v.tint[2], v.rise); turnOf.setX(puff++, k / PUFFS + chance(k, v.x) * 0.04); } };
  always.forEach(breathe);
  for (const v of open) {
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * 2 * PI + chance(k, v.x) * 0.5, r = (0.25 + chance(k, v.z) ** 2 * 1.3) * v.size, x = v.x + sin(a) * r * 1.6, z = v.z + cos(a) * r * 0.8, s = (0.16 + chance(k, v.x + 9) ** 2 * 0.6) * v.size;
      helper.position.set(x, groundAt(x, z) + s * 0.2, z);
      helper.rotation.set(chance(k, 3) - 0.5, a, chance(k, 4) - 0.5);
      helper.scale.set(s, s * 1.2, s);
      helper.updateMatrix();
      rims.setMatrixAt(stones, helper.matrix);
      rims.setColorAt(stones++, burnt);
    }
    breathe({ ...v, rise: 1, tint: [1, 1, 1] });
  }
  rims.count = stones;
  rims.instanceMatrix.needsUpdate = from.needsUpdate = manner.needsUpdate = turnOf.needsUpdate = true;
  if (rims.instanceColor) rims.instanceColor.needsUpdate = true;
  puffs.instanceCount = puff;
  return open;
}

/** centre: what the camera looks at. day: 0 to 1. much: 0 when nothing should blow about, as inside a room. */
let was = 0;
export function showAir(centre: T.Vector3, distance: number, day: number, colour: T.Color, much: number, built: Point[]): void {
  air.visible = true;
  time.value = performance.now() / 1000 % 3600;
  fieldTime.value = time.value;
  const now = performance.now() / 1000, k = weather.dust;
  blown.value = (blown.value + Math.min(0.2, now - was) * (1 + 6 * k)) % 7000;
  showMetal(centre, Math.min(0.1, now - was), much);
  was = now;
  gale.value = k;
  flecks.instanceCount = Math.round(lerp(FLECKS, BLOWN, k));
  billows.visible = k > 0.02 && much > 0.02;
  thick.value = k * much;
  near.value = distance;
  middle.value.copy(centre);
  bright.value.copy(colour).multiplyScalar(lerp(A.night, A.day, day));
  fade.value = much * A.dust * (1 + 1.2 * k);
  dust.visible = much > 0.02 && distance < 80;
  const open = openVents(built);
  fieldGround.visible = much > 0;
  steam.visible = rims.visible = much > 0.02 && [...open, ...always].some(v => hypot(v.x - centre.x, v.z - centre.z) < 260);
}
