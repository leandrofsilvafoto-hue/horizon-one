// The opening film: the HELIX ship crosses to the planet, burns down through the air, and lands.
// Space has its own scene. The landing happens in the real one, so nothing has to be swapped when play begins.
import * as T from 'three';
import { landerShip, settleShip } from './actors.ts';
import { FILM, between, glide } from './flight.ts';
import type { Game } from './game.ts';
import { LOOK } from './look.ts';
import { clamp, lerp, smooth } from './maths.ts';
import { el, show } from './page.ts';
import { groundAt } from './planet.ts';
import { engineSound } from './sound.ts';
import { groundScan, kitMaterial, cragMaterial } from './surfaces.ts';
import { camera, gameLens, renderer } from './view.ts';
import { discardPrologue, endPrologue, makePrologue, playPrologue, type Prologue } from './prologue.ts';
import { NOISE, centreSky, farGiant, filmLamp, nebulaMap, scene } from './world.ts';

const { sin, cos } = Math;
const F = LOOK.film, SIZE = 2000; // the planet's radius here
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- The planet from above ---------- */

const planetMap = new T.WebGLCubeRenderTarget(768, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
/** Craters and plains, worked out once and kept on a cube: height in red, brightness in green. */
function paintPlanet(): void {
  const ball = new T.Mesh(new T.SphereGeometry(10, 48, 32), new T.ShaderMaterial({
    side: T.BackSide, vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 p;\n${NOISE}
      vec2 craters(vec3 d, float size, float most) {
        vec3 q = d * size, cell = floor(q); vec2 sum = vec2(0.);
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
          vec3 c = cell + vec3(x, y, z); float odds = hash(c + 3.7); if (odds > most) continue;
          vec3 at = c + .2 + .6 * vec3(hash(c), hash(c + 11.3), hash(c + 23.9)); float r = .16 + .34 * hash(c + 41.) * hash(c + 5.);
          float m = length(q - at) / r; if (m > 2.2) continue;
          float bowl = m < 1. ? m * m * 1.15 - 1. : 0., rim = exp(-pow((m - 1.05) * 5., 2.)) * .42, peak = exp(-m * m * 60.) * .3;
          sum += vec2((bowl + rim + peak) * r / size, (m > .9 ? exp(-(m - .9) * 2.6) : .25) * (hash(c + 77.) > .72 ? .5 : .08));
        }
        return sum;
      }
      void main() {
        vec3 d = normalize(p);
        float plains = smoothstep(.44, .6, cloud(d * 1.7 + 4.)), rough = cloud(d * 7.) - .5;
        vec2 c = craters(d, 2.6, .5) * .8 + craters(d, 6., .6) + craters(d, 14., .65) + craters(d, 32., .7) + craters(d, 70., .75);
        gl_FragColor = vec4(c.x * mix(1., .55, plains) + rough * .035 + cloud(d * 30.) * .006, (.58 - .17 * plains) * (.85 + rough * .5) + c.y * .35, 0., 1.);
      }`,
  })), room = new T.Scene();
  room.add(ball);
  new T.CubeCamera(0.1, 20, planetMap).update(renderer, room);
  ball.geometry.dispose();
  ball.material.dispose();
}
const colour = (c: string) => ({ value: new T.Color(c) }), sunWay = { value: new T.Vector3(-0.5, 0.45, 0.5).normalize() };
const planetView = `varying vec3 d, w; varying mat3 spin; void main() { d = normalize(position); spin = mat3(modelMatrix); vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`;

/** lights: how strongly towns and refineries shine on its night side. */
function makePlanet(ground: string, sky: string, lights = 0): T.Mesh {
  const planet = new T.Mesh(new T.SphereGeometry(SIZE, 160, 100), new T.ShaderMaterial({
    uniforms: { map: { value: planetMap.texture }, scan: groundScan, sunWay, tint: colour(ground), air: colour(sky), lights: { value: lights } }, vertexShader: planetView,
    fragmentShader: `uniform samplerCube map; uniform sampler2D scan; uniform vec3 sunWay, tint, air; uniform float lights; varying vec3 d, w; varying mat3 spin;\n${NOISE.replace('i < 6', 'i < 4')}
      vec4 at(vec3 v) { return textureCube(map, vec3(-v.x, v.yz)); }
      void main() {
        vec3 n = normalize(d), side = normalize(cross(n, vec3(.13, .97, .2))), up = cross(side, n), toEye = cameraPosition - w;
        float e = .0022, far = length(toEye); vec4 here = at(n);
        vec2 slope = vec2(at(n + side * e).r - here.r, at(n + up * e).r - here.r) / e;
        // Up close, the scanned ground takes over where the map runs out of detail.
        vec3 b = pow(abs(n), vec3(6.)); b /= b.x + b.y + b.z;
        vec3 fine = texture2D(scan, n.yz * 17.).rgb * b.x + texture2D(scan, n.xz * 17.).rgb * b.y + texture2D(scan, n.xy * 17.).rgb * b.z;
        vec3 finer = texture2D(scan, n.yz * 71.).rgb * b.x + texture2D(scan, n.xz * 71.).rgb * b.y + texture2D(scan, n.xy * 71.).rgb * b.z;
        float close = 1. - smoothstep(500., 2600., far);
        slope += (fine.rg - .5) * (.25 + .5 * close) + (finer.rg - .5) * .6 * close;
        vec3 face = normalize(spin * normalize(n - (side * slope.x + up * slope.y) * 1.25)), out3 = normalize(spin * n), see = normalize(toEye);
        float sun = dot(face, sunWay), high = dot(out3, sunWay), lit = max(sun, 0.) * smoothstep(-.06, .12, high);
        vec3 c = tint * here.g * mix(1., .55 + .9 * fine.b, .4 + .5 * close) * mix(1., .5 + finer.b, close) * (lit * 2.3 + .014);
        if (lights > 0.) {
          // Refinery towns: bright cores, streets on a grid, and single lamps out in the dark.
          float town = smoothstep(.52, .7, cloud(n * 9. + 3.)), dark = 1. - smoothstep(.02, .5, high);
          vec3 q = n * 300., k = abs(fract(q) - .5); vec2 grid = b.x > .5 ? k.yz : b.y > .5 ? k.xz : k.xy;
          float street = max(smoothstep(.43, .5, grid.x), smoothstep(.43, .5, grid.y)) * smoothstep(.35, .75, soft(n * 90.)), lamp = step(.45, hash(floor(n * 1300.))) * smoothstep(.5, .12, length(fract(n * 1300.) - .5)) * smoothstep(.35, .6, soft(n * 160. + 9.));
          c += vec3(1., .5, .18) * lights * dark * (town * (street * .45 + lamp * 3.4) + lamp * .25 * smoothstep(.4, .6, cloud(n * 20.)));
        }
        float edge = pow(1. - max(dot(out3, see), 0.), 3.);
        gl_FragColor = vec4(mix(c, air * (smoothstep(-.2, .5, high) * .8 + .01), edge * .6), 1.);
      }`,
  }));
  const shell = new T.Mesh(new T.SphereGeometry(SIZE * 1.022, 120, 80), new T.ShaderMaterial({
    side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { sunWay, air: colour(sky) }, vertexShader: planetView,
    fragmentShader: `uniform vec3 sunWay, air; varying vec3 d, w; varying mat3 spin;
      void main() { vec3 o = normalize(spin * d); float thin = max(-dot(o, normalize(cameraPosition - w)), 0.); gl_FragColor = vec4(air * pow(thin * 4.6, 2.4) * smoothstep(-.25, .45, dot(o, sunWay)) * .9, 1.); }`,
  }));
  planet.add(shell);
  return planet;
}

/* ---------- Fire around the ship ---------- */

/** One rounded shell whose back is drawn out into a tail, so it reads as a comet with the ship at its head. */
function makeFire(): T.Mesh<T.BufferGeometry, T.ShaderMaterial> {
  const fire = new T.Mesh(new T.SphereGeometry(1, 64, 48), new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { heat: { value: 0 }, time: { value: 0 }, hot: colour(F.fire[0]), warm: colour(F.fire[1]), edge: colour(F.fire[2]) },
    vertexShader: `uniform float heat, time; varying vec3 n, see, q; varying float back; const vec3 flow = vec3(0., -.5, .866);
      void main() { vec3 o = normalize(position); float along = dot(o, flow); back = max(-along, 0.); q = o;
        vec3 p = o * vec3(5.9, 2.7, 10.6) * (1. - .55 * back * back); p -= flow * back * back * (26. + 26. * heat) - vec3(0., 0., 0.); p += flow * .7;
        vec4 v = modelViewMatrix * vec4(p, 1.); see = -v.xyz; n = normalMatrix * normalize(o / vec3(6.6, 3.1, 11.2) + flow * back * .1); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float heat, time; uniform vec3 hot, warm, edge; varying vec3 n, see, q; varying float back;\n${NOISE.replace('i < 6', 'i < 3')}
      void main() {
        const vec3 flow = vec3(0., -.5, .866);
        vec3 around = q - flow * dot(q, flow), way = around / max(length(around), .001);
        float ahead = max(dot(q, flow), 0.), facing = abs(dot(normalize(n), normalize(see))), rim = pow(1. - facing, 1.4) * smoothstep(.02, .42, facing) * 2.;
        float licks = cloud(way * 5. + vec3(0., 0., back * 3. - time * 5.)) * 1.5 + soft(way * 17. + vec3(0., back * 5. - time * 14., 0.)) * .5 - .55; licks = mix(licks, .45, smoothstep(.55, .95, ahead));
        float front = pow(ahead, 2.4) * (.1 + .75 * rim) * (.7 + .5 * licks), tail = pow(max(licks, 0.), 1.4) * (1. - smoothstep(.1, .8, back)) * (.2 + rim) * smoothstep(0., .3, facing);
        float power = (front + tail * 1.1) * heat * (gl_FrontFacing ? .4 : 1.1); // most of it burns behind the ship, so the hull stays clear
        vec3 c = mix(edge, warm, smoothstep(.05, .5, power)); c = mix(c, hot, smoothstep(.45, 1.1, power));
        gl_FragColor = vec4(c * power * 3.2, 1.);
      }`,
  }));
  fire.position.y = 3.6;
  fire.frustumCulled = false;
  fire.renderOrder = 4;
  return fire;
}

/* ---------- The space scene ---------- */

const farLight = new T.Vector3(); // sunlight as the giant sees it

type Space = { room: T.Scene; planet: T.Mesh; giant: T.Object3D; fire: ReturnType<typeof makeFire>; motes: T.Points; sun: T.DirectionalLight; rim: T.DirectionalLight; sky: T.Group; ship: T.Group; before: Prologue };
let space: Space | null = null;

function makeSpace(): Space {
  paintPlanet();
  const room = new T.Scene(), sky = new T.Group(), ship = new T.Group();
  room.fog = new T.Fog('#000', 1e6, 2e6); // there is none in space, but the rock surface asks how far away it is
  room.environment = scene.environment;
  room.environmentIntensity = 0.42;
  const dome = new T.Mesh(new T.SphereGeometry(20000, 24, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: { map: { value: nebulaMap } }, vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform samplerCube map; varying vec3 p; void main() { vec3 d = normalize(p); gl_FragColor = vec4(textureCube(map, vec3(-d.x, d.yz)).rgb * .8, 1.); }',
  }));
  const dots = new T.BufferGeometry(), places: number[] = [], tints: number[] = [], sizes: number[] = [], v = new T.Vector3();
  for (let i = 0; i < 2200; i++) {
    v.randomDirection().multiplyScalar(18000);
    const bright = 0.12 + Math.random() ** 7 * 1.5, warm = Math.random();
    places.push(v.x, v.y, v.z);
    tints.push(bright * lerp(0.75, 1, warm), bright * 0.9, bright * lerp(1, 0.75, warm));
    sizes.push(1.4 + bright * 1.6);
  }
  dots.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  dots.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  dots.setAttribute('size', new T.Float32BufferAttribute(sizes, 1));
  const starDots = new T.Points(dots, new T.ShaderMaterial({
    depthWrite: false, transparent: true, blending: T.AdditiveBlending, uniforms: { sharp: { value: renderer.getPixelRatio() } },
    vertexShader: 'attribute float size; attribute vec3 color; uniform float sharp; varying vec3 c; void main() { c = color; gl_PointSize = size * sharp; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec3 c; void main() { gl_FragColor = vec4(c * pow(max(1. - length(gl_PointCoord - .5) * 2., 0.), 1.2) * 2., 1.); }',
  }));
  dome.renderOrder = -3;
  starDots.renderOrder = -2;
  dome.frustumCulled = starDots.frustumCulled = false;
  const giant = farGiant(farLight);
  giant.scale.setScalar(12);
  sky.add(dome, starDots, giant);
  // Specks of dust drifting past, so speed can be seen.
  const specks = new T.BufferGeometry();
  specks.setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: 900 }, () => (Math.random() - 0.5) * 160), 3));
  const motes = new T.Points(specks, new T.PointsMaterial({ color: '#9fb4c8', size: 0.07, transparent: true, opacity: 0.55, depthWrite: false }));
  motes.frustumCulled = false;
  const sun = new T.DirectionalLight(LOOK.light.sunDay, F.sun), rim = new T.DirectionalLight(F.rim, 3), fire = makeFire(), planet = makePlanet(F.ground, F.air);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 80 });
  sun.shadow.normalBias = 0.04;
  ship.rotation.order = 'YXZ';
  ship.add(fire);
  room.add(sky, planet, motes, ship, sun, sun.target, rim, rim.target, new T.HemisphereLight(F.fill[0], F.fill[1], 0.4));
  return { room, planet, giant, fire, motes, sun, rim, sky, ship, before: makePrologue(room, makePlanet(F.mars[0], F.mars[1], 1), landerShip(), sunWay) };
}

/* ---------- Shots ---------- */

const eye = new T.Vector3(), aim = new T.Vector3(), jolt = new T.Vector3(), endEye = new T.Vector3(), endTurn = new T.Quaternion(), middle = new T.Vector3();
const wideness = () => innerWidth < innerHeight ? 1.32 : 1;
function shake(t: number, power: number): void {
  if (calm.matches) power = 0;
  jolt.set(sin(t * 61) + sin(t * 97 + 1), sin(t * 71 + 2) + sin(t * 113), sin(t * 83 + 4)).multiplyScalar(power * 0.5);
  eye.add(jolt);
  aim.addScaledVector(jolt, 0.6);
}
function shoot(lens: number): void {
  camera.position.copy(eye);
  camera.up.set(0, 1, 0);
  camera.lookAt(aim);
  camera.fov = Math.min(80, lens * wideness());
  camera.updateProjectionMatrix();
}

function inSpace(t: number): T.Scene {
  const s = space ??= makeSpace(), body = landerShip(), power = { boosters: 0, legs: 0, ramp: 0, main: 1, lift: 0.8, time: t };
  if (body.group.parent !== s.ship) { s.ship.add(body.group); body.group.position.set(0, 0, 0); body.group.rotation.set(0, 0, 0); }
  camera.near = 0.5;
  camera.far = 42000;
  let heat = 0, drift = 60, lens = 42, far = 13, lit: T.Vector3 | undefined; // far: how wide the shadows reach, much wider for the big ship
  s.ship.position.set(0, -3.75, 0);
  if (t >= FILM.leave) endPrologue(s.before, s);
  if (t < FILM.leave) {
    const take = playPrologue(s.before, { planet: s.planet, giant: s.giant, ship: s.ship, sun: sunWay.value, eye, aim, power }, t);
    ({ lens, reach: far } = take);
    lit = take.middle;
    drift = t < FILM.crossing ? 30 : t < FILM.patience ? 60 : 6;
  } else if (t < FILM.alongside) {
    // The ship comes over our shoulder and heads for the planet.
    const u = t - FILM.leave + 0.8, k = u - 1.6;
    s.ship.position.set(4.5 + k * 1.1, 2.4 - k * 0.45, -34 + k * 21 + Math.max(0, k - 3) ** 2 * 5);
    s.ship.rotation.set(0.05, 0.05, glide(u, 1, 8, 0.12, -0.16));
    s.planet.position.set(1250, -420, 5300);
    s.planet.rotation.set(0.35, 1.2 + u * 0.002, 0.1);
    s.giant.position.set(-5200, 3300, 15000);
    sunWay.value.set(-0.86, 0.42, 0.1).normalize();
    eye.set(-1.2 + u * 0.08, 0, 0);
    aim.set(glide(u, 0, 8, 7, 14), glide(u, 0, 8, 6, 1), 100);
    shake(t, 0.05 * smooth(2.4, 3.2, u) * (1 - smooth(3.6, 5.5, u)));
    lens = 46;
  } else if (t < FILM.entry) {
    // Alongside, with the planet turning below.
    const k = between(t, FILM.alongside, FILM.entry), a = lerp(-1.95, -0.72, k), far = lerp(29, 25, smooth(0, 1, k));
    s.ship.rotation.set(0.03 + sin(t * 0.5) * 0.02, 0, glide(k, 0, 1, -0.3, 0.22));
    s.planet.position.set(1500, -2060, 700);
    s.planet.rotation.set(0.65 - (t - FILM.alongside) * 0.012, 0.4, 0.2);
    s.giant.position.set(15000, 5600, -5200);
    sunWay.value.set(-0.62, 0.5, 0.6).normalize();
    eye.set(sin(a) * far, glide(k, 0, 1, 1.5, 9), cos(a) * far);
    aim.set(lerp(1.5, 0, k), lerp(1.4, 0, k), lerp(-1, 2.4, k));
    lens = 40;
  } else {
    // Down into the air, belly first.
    const k = between(t, FILM.entry, FILM.sky);
    heat = smooth(0.1, 0.62, k);
    drift = 160;
    power.main = 1 - smooth(0, 0.15, k);
    power.lift = 0.8 * (1 - smooth(0.02, 0.2, k));
    s.ship.rotation.set(-0.42 + sin(t * 1.3) * 0.02, 0, sin(t * 0.9) * 0.06);
    s.planet.position.set(0, -SIZE - lerp(240, 80, smooth(0, 1, k)), 0);
    s.planet.rotation.set(2.45 - k * 0.55, 0.3, 0); // the ground slides back under the ship, never forwards
    s.giant.position.set(-5200, 5200, -15500);
    sunWay.value.set(-0.72, 0.34, 0.5).normalize();
    const a = lerp(-0.95, -0.42, k), far = lerp(30, 24, k);
    eye.set(sin(a) * far, lerp(8, 4, k), cos(a) * far);
    aim.set(0, lerp(-3, -1.6, k), -2);
    shake(t, 0.32 * heat);
    lens = 44;
  }
  if (t >= FILM.alongside) {
    // Mirrored, so the ship crosses the picture from right to left here too, as it does in the sky and at the landing.
    for (const v of [s.planet.position, s.giant.position, sunWay.value, eye, aim]) v.x *= -1;
    for (const o of [s.ship, s.planet]) o.rotation.set(o.rotation.x, -o.rotation.y, -o.rotation.z);
  }
  // The sun lies along sunWay, and shadows follow the ship.
  if (lit) middle.copy(lit); else middle.copy(s.ship.position).y += 3.75;
  if (s.sun.shadow.camera.right !== far) { Object.assign(s.sun.shadow.camera, { left: -far, right: far, top: far, bottom: -far, far: far * 5 }); s.sun.shadow.normalBias = far * 0.003; s.sun.shadow.camera.updateProjectionMatrix(); }
  s.sun.position.copy(middle).addScaledVector(sunWay.value, far * 2.5);
  s.sun.target.position.copy(middle);
  // A cool light from behind, on the far side from the sun, draws a bright line along every curve.
  s.rim.position.copy(middle).add(jolt.copy(middle).sub(eye).setY(0).normalize().multiplyScalar(30)).addScaledVector(sunWay.value, -14).setY(middle.y + 16);
  s.rim.target.position.copy(middle);
  s.sun.intensity = F.sun * (1 - 0.45 * heat);
  s.rim.intensity = lit ? 1.1 : 3;
  body.pose(power);
  s.giant.updateMatrixWorld();
  farLight.copy(sunWay.value).applyQuaternion(s.giant.getWorldQuaternion(new T.Quaternion()).invert());
  s.fire.visible = heat > 0.01;
  s.fire.material.uniforms.heat.value = heat;
  s.fire.material.uniforms.time.value = t;
  s.motes.visible = heat < 0.5;
  s.motes.position.set(eye.x, eye.y, eye.z - (t * drift) % 160);
  const spots = s.motes.geometry.attributes.position;
  for (let i = 0; i < spots.count; i++) { const z = spots.getZ(i) - (t * drift) % 160; if (z < -80) spots.setZ(i, spots.getZ(i) + 160); else if (z > 80) spots.setZ(i, spots.getZ(i) - 160); }
  spots.needsUpdate = true;
  shoot(lens);
  s.sky.position.copy(camera.position);
  engineSound(t < FILM.leave ? 0.16 : t < FILM.alongside ? 0.25 + 0.75 * Math.exp(-((t - FILM.leave - 2.4) ** 2) / 1.6) : t < FILM.entry ? 0.45 : 0.3 + 0.7 * heat, t < FILM.entry ? 0.35 : 0.35 + 0.6 * heat);
  return s.room;
}

const CROSSING = 4.1, GEAR_DOWN = 7.6; // seconds before the view cuts to the landing gear, then to the landing place
/** The landing, seen from the ground. The game camera has already been aimed, and the film ends by easing into it. */
function onGround(g: Game, t: number): void {
  // It arrives still burning, and the fire dies as it slows.
  const heat = 1.3 * smooth(FILM.sky + 4.4, FILM.sky + 1.6, t);
  if (heat > 0 && !skyFire) landerShip().group.add(skyFire = makeFire());
  if (skyFire) {
    skyFire.visible = heat > 0.01;
    skyFire.scale.setScalar(2);
    skyFire.material.uniforms.heat.value = heat;
    skyFire.material.uniforms.time.value = t;
  }
  if (t < FILM.sky + CROSSING) {
    // From a hill to the side: it crosses the sky over the mountains.
    eye.set(250, groundAt(250, 40) + 2.5, 40);
    aim.copy(landerShip().group.position);
    aim.y = lerp(eye.y, aim.y, 0.8);
    shoot(38);
    centreSky(camera.position);
    engineSound(0.5, 0.5);
    return;
  }
  if (t < FILM.sky + GEAR_DOWN) {
    // Flying beside the belly, close enough to see the doors open and the legs swing down.
    const k = between(t, FILM.sky + CROSSING, FILM.sky + GEAR_DOWN), ship = landerShip().group;
    ship.updateMatrixWorld();
    ship.localToWorld(eye.set(lerp(9.5, 8, k), lerp(-0.4, 0.5, k), lerp(9.5, 12.5, k)));
    ship.localToWorld(aim.set(0.6, lerp(2.7, 1.9, k), lerp(2.2, 2.8, k)));
    filmLamp(ship.localToWorld(middle.set(6.5, -1.5, 8)), F.workLight, F.rim);
    shake(t, 0.035);
    shoot(44);
    centreSky(camera.position);
    engineSound(0.8, 0.6);
    return;
  }
  const left = FILM.touchdown - t, k = between(t, FILM.sky + CROSSING, FILM.touchdown + 1.5), body = landerShip().group.position;
  endEye.copy(camera.position);
  endTurn.copy(camera.quaternion);
  // It starts low in front of the landing place, then swings round to the ramp and climbs, so it ends where the game looks from.
  const a = glide(k, 0.2, 1, -0.75, 0.42), far = glide(k, 0.2, 1, 36, 29), x = sin(a) * far, z = cos(a) * far;
  eye.set(x, groundAt(x, z) + glide(k, 0.35, 1, 1.6, 8.5), z);
  aim.copy(body).y += 2.6;
  aim.lerp(middle.set(0, body.y + 1.6, 0), smooth(30, 0, body.y) * 0.4);
  shake(t, 0.05 * smooth(60, 6, body.y) * smooth(-0.4, 0.2, left));
  shoot(glide(left, 6.9, 3, 20, 50));
  const home = smooth(FILM.touchdown + 2.4, FILM.end, t);
  if (home > 0) {
    camera.position.lerp(endEye, home);
    camera.quaternion.slerp(endTurn, home);
    camera.fov = lerp(camera.fov, gameLens(), home);
    camera.updateProjectionMatrix();
  }
  centreSky(camera.position);
  engineSound(left > 0 ? 0.25 + 0.75 * smooth(500, 10, body.length()) : 1 - smooth(0, 1, -left), 0.7);
}

/* ---------- Words on the screen ---------- */

const L = FILM.leave, A = FILM.alongside, D = FILM.touchdown;
const CAPTIONS: [from: number, to: number, title: string, line: string][] = [
  [1.2, FILM.moon - 0.7, 'Private space', 'Private corporations took over space, and gave people a way to the stars.'],
  [FILM.moon + 0.5, FILM.mars - 0.7, 'The Moon', 'First they built on the Moon.'],
  [FILM.mars + 0.5, FILM.belt - 0.7, 'Mars', 'Then on Mars, mission after mission.'],
  [FILM.belt + 0.5, FILM.crossing - 0.7, 'The outer worlds', 'Then on every world within reach of Earth. After that, there was only further.'],
  [FILM.crossing + 0.7, FILM.patience - 0.8, 'Horizon One', 'HELIX went first. One mission, to a new galaxy.'],
  [FILM.patience + 0.7, FILM.hangar - 0.7, 'Long Patience', 'It carried the crew across, asleep.'],
  [FILM.hangar + 0.6, FILM.depart - 0.8, 'Commander Salazar', 'You pioneered this mission. You go down first, and you go alone.'],
  [L + 0.6, A - 0.9, 'The first of many', 'Lay the foundations here, and other colonies will follow.'],
  [A + 0.6, FILM.entry - 0.9, 'Veyra', 'Metal in the rock, and ice under it. A place to begin.'],
  [FILM.entry + 0.9, FILM.sky - 2.1, 'Atmosphere entry', 'Hull 1,640 °C'],
  [FILM.sky + 0.4, FILM.sky + 3.4, 'Landing site 01', 'No one has stood here before'],
  [D + 0.7, FILM.end - 0.5, 'Your orders', 'Build a staging base. From here, we go further out.'],
];
let shown = -1;
function write(t: number): void {
  const i = CAPTIONS.findIndex(([from, to]) => t >= from && t < to), box = el('caption');
  if (i !== shown) {
    shown = i;
    if (i >= 0) { box.children[0].textContent = CAPTIONS[i][2]; box.children[1].textContent = CAPTIONS[i][3]; }
    box.classList.toggle('on', i >= 0);
  }
  // Dark at the start and between places, white-hot at the end of the fall.
  const dark = Math.max(1 - smooth(0.2, 1.8, t), ...[FILM.moon, FILM.mars, FILM.belt, FILM.crossing, FILM.patience, FILM.hangar, FILM.depart, L, A].map(cut => 1 - Math.abs(t - cut) / 0.45), 1 - Math.abs(t - FILM.entry) / 0.35), blaze = t < FILM.sky ? smooth(FILM.sky - 1, FILM.sky - 0.1, t) : 1 - smooth(FILM.sky, FILM.sky + 1.1, t);
  const veil = el('veil').style;
  veil.background = blaze > 0 ? F.blaze : 'var(--shade)';
  veil.opacity = String(clamp(Math.max(dark, blaze), 0, 1));
}

let playing = false, skyFire: ReturnType<typeof makeFire> | null = null;
/** Draw this moment of the film. Returns the scene to show, or null for the real one. */
export function showArrival(g: Game | null, t: number): T.Scene | null {
  if (!g || g.cutscene?.kind !== 'landing') { if (playing) endFilm(); return null; }
  if (!playing) { playing = true; shown = -1; show(el('film'), true); show(el('hud'), false); }
  write(t);
  if (t < FILM.sky) return inSpace(t);
  comeBack();
  onGround(g, t);
  return null;
}
/** Take the ship out of the space scene, and give the camera its own reach again. */
function comeBack(): void {
  if (camera.far < 2000) return;
  scene.add(landerShip().group);
  settleShip();
  camera.near = 0.3;
  camera.far = 1600;
  camera.updateProjectionMatrix();
}
function endFilm(): void {
  playing = false;
  if (skyFire) { skyFire.removeFromParent(); skyFire.geometry.dispose(); skyFire.material.dispose(); skyFire = null; }
  comeBack();
  engineSound(0, 0);
  show(el('film'), false);
  camera.fov = gameLens();
  camera.updateProjectionMatrix();
  if (space) { // the space scene is only seen once a game, so give its memory back
    discardPrologue(space.before);
    space.room.traverse(o => { if (o instanceof T.Mesh || o instanceof T.Points) { o.geometry.dispose(); if (o.material !== kitMaterial && o.material !== cragMaterial) (o.material as T.Material).dispose(); } });
    space.sun.shadow.dispose();
    planetMap.dispose();
    space = null;
  }
}
