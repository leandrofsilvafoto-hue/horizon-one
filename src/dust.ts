// The dust a ship blows up when it lands: a fast sheet along the ground, billowing clouds that roll out and hang, and flying grit.
// Every speck's path is worked out from the time alone, so the graphics chip does all the moving.
import * as T from 'three';
import { LOOK } from './look.ts';
import { BENT, bending } from './round.ts';
import { groundAt } from './planet.ts';
import { NOISE, scene, sunDirection } from './world.ts';

const { sin, cos, PI, random, sqrt, hypot } = Math;
const CLOUDS = 130, GRIT = 420, REACH = 34; // metres the sheet spreads
const FIRST = -4.2, LAST = 9; // seconds from touchdown when dust starts and has gone

/** Four puffs of smoke on one sheet: which way each point faces in red and green, how thick it is in alpha. */
function puffs(): T.DataTexture {
  const N = 128, grid = Float32Array.from({ length: 64 * 64 }, random), data = new Uint8Array(4 * N * N * 4);
  const noise = (x: number, y: number) => {
    let v = 0, strong = 0.5;
    for (let o = 0; o < 4; o++, x = x * 2.03 + 11, y = y * 2.03 + 5, strong *= 0.42) {
      const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), at = (p: number, q: number) => grid[(q & 63) * 64 + (p & 63)];
      v += strong * ((at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t);
    }
    return v;
  };
  for (let k = 0; k < 4; k++) {
    // A lumpy ball seen from the front. Its height gives both the thickness and the shading.
    const height = (x: number, y: number) => { const u = x / N * 2 - 1, v = y / N * 2 - 1, r = hypot(u, v); return Math.max(0, sqrt(Math.max(0, 1 - r * r)) - (1 - noise(x / 26 + k * 17, y / 26 + k * 9)) * 0.9 + 0.2); };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const q = ((y + (k >> 1) * N) * N * 2 + x + (k & 1) * N) * 4, h = height(x, y), dx = height(x + 6, y) - height(x - 6, y), dy = height(x, y + 6) - height(x, y - 6);
      data[q] = 128 - Math.max(-1, Math.min(1, dx * 1.1)) * 127;
      data[q + 1] = 128 - Math.max(-1, Math.min(1, dy * 1.1)) * 127;
      data[q + 3] = 255 * Math.min(1, h * 1.1) ** 1.9;
    }
  }
  const map = new T.DataTexture(data, N * 2, N * 2);
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const shared = { bending, time: { value: 0 }, lift: { value: 0 }, sun: { value: new T.Vector3() }, tint: { value: new T.Color(LOOK.film.dust) }, flame: { value: new T.Color(LOOK.ship.flame[1]) }, middle: { value: new T.Vector3() } };
const attribute = (list: number[], size: number) => new T.InstancedBufferAttribute(new Float32Array(list), size);
const see = { transparent: true, depthWrite: false };

function clouds(x: number, z: number): T.Mesh {
  const shape = new T.InstancedBufferGeometry(), flat = new T.PlaneGeometry(1, 1), start: number[] = [], way: number[] = [], kind: number[] = [];
  shape.index = flat.index;
  shape.setAttribute('position', flat.attributes.position);
  shape.setAttribute('uv', flat.attributes.uv);
  for (let i = 0; i < CLOUDS; i++) {
    const a = (i * 0.618) % 1 * 2 * PI, late = sqrt((i + random()) / CLOUDS), speed = 8 + random() * 17; // more of them the closer the engines get
    start.push(FIRST + 0.4 + late * 4.1, 3.4 + random() * 4.4, random() * 6.28);
    way.push(sin(a), cos(a), speed, groundAt(x + sin(a) * speed * 0.7, z + cos(a) * speed * 0.7));
    kind.push(2.4 + random() * 2.6, random() ** 2 * 2.2, i % 4, 0.6 + random() * 0.4);
  }
  shape.setAttribute('start', attribute(start, 3));
  shape.setAttribute('way', attribute(way, 4));
  shape.setAttribute('kind', attribute(kind, 4));
  shape.instanceCount = CLOUDS;
  return new T.Mesh(shape, new T.ShaderMaterial({
    ...see, uniforms: { ...shared, map: { value: puffs() } },
    vertexShader: `${BENT}uniform float time, lift; uniform vec3 middle; attribute vec3 start; attribute vec4 way, kind;
      varying vec2 spot, turn; varying float thick, high, hot, near;
      void main() {
        float age = time - start.x, part = age / start.y;
        // Thrown out hard, then slowed by the air, still swelling and rising.
        float gone = 1. - exp(-1.15 * max(age, 0.)), far = 3. + way.z * gone, size = kind.x * (.55 + 1.75 * gone + .12 * max(age, 0.));
        vec3 at = vec3(middle.x + way.x * far + .55 * max(age, 0.), way.w + size * .24 + kind.y * gone * (.5 + far * .075), middle.z + way.y * far + .3 * max(age, 0.));
        thick = age < 0. || part > 1. ? 0. : smoothstep(0., .5, age) * (1. - smoothstep(.35, 1., part)) * kind.w * smoothstep(-4.4, -1.6, start.x);
        float a = start.z + age * .16 * (kind.w * 4. - 3.2); turn = vec2(sin(a), cos(a));
        vec2 corner = position.xy * size;
        vec4 v = viewMatrix * vec4(at, 1.);
        v.xy += vec2(corner.x * turn.y - corner.y * turn.x, corner.x * turn.x + corner.y * turn.y);
        near = smoothstep(7., 23., -v.z);
        high = (inverse(viewMatrix) * v).y - way.w;
        hot = lift * exp(-far * .16);
        spot = (uv * .96 + .02 + vec2(mod(kind.z, 2.), floor(kind.z / 2.))) * .5;
        gl_Position = thick > 0. ? projectionMatrix * bent(v) : vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 sun, tint, flame; varying vec2 spot, turn; varying float thick, high, hot, near;
      void main() {
        vec4 puff = texture2D(map, spot); float a = puff.a * thick * near * smoothstep(-.1, 1.4, high) * .74; if (a < .004) discard;
        vec2 lean = puff.rg * 2. - 1.; lean = vec2(lean.x * turn.y - lean.y * turn.x, lean.x * turn.x + lean.y * turn.y);
        vec3 n = normalize(vec3(lean, .75)), s = (viewMatrix * vec4(sun, 0.)).xyz;
        float day = max(dot(n, s) * .8 + .2, 0.), through = pow(max(-s.z, 0.), 3.) * (1. - puff.a) * .7; // thin edges glow when the sun is behind them
        gl_FragColor = vec4(tint * (.22 + 1.3 * day + through) + flame * hot * 1.5, a);
      }`,
  }));
}

/** Thin sheets racing outwards along the ground, streaked like the dust under a real moon lander. */
function sheet(x: number, z: number): T.Mesh {
  const places: number[] = [], polar: number[] = [], index: number[] = [], A = 72, R = 14;
  for (let layer = 0; layer < 3; layer++) for (let r = 0; r <= R; r++) for (let a = 0; a <= A; a++) {
    const way = a / A * 2 * PI, far = 2 + (REACH - 2) * (r / R) ** 1.3, px = x + sin(way) * far, pz = z + cos(way) * far;
    places.push(px, groundAt(px, pz) + 0.12 + layer * 0.38 + layer * far * 0.018, pz);
    polar.push(way, far, layer);
    if (r < R && a < A) { const i = layer * (R + 1) * (A + 1) + r * (A + 1) + a, j = i + A + 1; index.push(i, j, i + 1, i + 1, j, j + 1); }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  shape.setAttribute('polar', new T.Float32BufferAttribute(polar, 3));
  shape.setIndex(index);
  return new T.Mesh(shape, new T.ShaderMaterial({
    ...see, side: T.DoubleSide, uniforms: shared,
    vertexShader: BENT + 'attribute vec3 polar; varying vec3 q; varying float near; void main() { q = polar; vec4 v = viewMatrix * vec4(position, 1.); near = smoothstep(2., 9., -v.z); gl_Position = projectionMatrix * bent(v); }',
    fragmentShader: `uniform float time, lift; uniform vec3 sun, tint, flame; varying vec3 q; varying float near;\n${NOISE.replace('i < 6', 'i < 3')}
      void main() {
        float speed = 15. + q.z * 4., from = q.y - time * speed;
        vec2 round = vec2(sin(q.x), cos(q.x));
        float streaks = soft(vec3(round * (13. + q.z * 5.), from * .07 + q.z * 9.)), lumps = cloud(vec3(round * 4., from * .16 + q.z * 31.));
        float much = smoothstep(.3, .85, streaks * .62 + lumps * .62);
        float edge = 4. + (time + 4.2) * 11., reach = smoothstep(2., 6., q.y) * (1. - smoothstep(12., 34., q.y)) * (1. - smoothstep(edge - 5., edge, q.y));
        float a = much * reach * near * lift * (.62 - q.z * .13); if (a < .004) discard;
        gl_FragColor = vec4(tint * (.2 + 1.1 * max(sun.y + .25, 0.)) * (.7 + .5 * lumps) + flame * lift * exp(-q.y * .17) * 1.1, a);
      }`,
  }));
}

/** Pebbles and sand thrown low and far. */
function grit(): T.Points {
  const shape = new T.BufferGeometry(), throwing: number[] = [], start: number[] = [];
  for (let i = 0; i < GRIT; i++) { throwing.push(random() * 6.28, 11 + random() * 24, 0.6 + random() * 4.2); start.push(FIRST + 0.8 + sqrt(random()) * 3.4); }
  shape.setAttribute('position', new T.Float32BufferAttribute(throwing, 3));
  shape.setAttribute('start', new T.Float32BufferAttribute(start, 1));
  return new T.Points(shape, new T.ShaderMaterial({
    ...see, uniforms: shared,
    vertexShader: `${BENT}uniform float time; uniform vec3 middle; attribute float start; varying float show;
      void main() {
        float age = time - start, high = .1 + position.z * age - 2.6 * age * age; show = age > 0. && high > 0. ? min(1., age * 6.) : 0.;
        vec4 v = viewMatrix * vec4(middle + vec3(sin(position.x) * (3. + position.y * age), high, cos(position.x) * (3. + position.y * age)), 1.);
        gl_PointSize = min(7., 95. / -v.z); gl_Position = show > 0. ? projectionMatrix * bent(v) : vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: 'uniform vec3 tint; varying float show; void main() { if (length(gl_PointCoord - .5) > .5) discard; gl_FragColor = vec4(tint * .8, show * .8); }',
  }));
}

let all: T.Group | null = null, now = Infinity;
/** Show the dust at this moment. t: seconds from touchdown. lift: engine power, 0 to 1. */
export function landingDust(x: number, z: number, t: number, lift: number): void {
  now = t;
  if (t < FIRST || t > LAST) return clearDust();
  if (!all) {
    all = new T.Group();
    all.add(sheet(x, z), grit(), clouds(x, z));
    all.children.forEach((o, i) => { o.frustumCulled = false; o.renderOrder = 2 + i * 0.1; });
    scene.add(all);
  }
  shared.time.value = t;
  shared.lift.value = lift * Math.min(1, (t - FIRST) / 1.6);
  shared.middle.value.set(x, groundAt(x, z), z);
  shared.sun.value.copy(sunDirection);
}
/** After the film, what still hangs in the air drifts off. After a skipped film there is nothing to show. */
export function settleDust(d: number): void { if (all) { if (now > 0) landingDust(shared.middle.value.x, shared.middle.value.z, now + d, 0); else clearDust(); } }
function clearDust(): void {
  if (!all) return;
  scene.remove(all);
  for (const o of all.children as T.Mesh<T.BufferGeometry, T.ShaderMaterial>[]) { o.geometry.dispose(); o.material.uniforms.map?.value.dispose(); o.material.dispose(); }
  all = null;
}
