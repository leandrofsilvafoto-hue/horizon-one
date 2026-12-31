// The start of the opening film: how private companies took over space, and why HELIX went further.
// Earth, the Moon, Mars, the outer worlds, the crossing to a new galaxy, then the Long Patience above Veyra.
import * as T from 'three';
import { HANGAR, makeCarrier, type Carrier } from './carrier.ts';
import { makeFreighter, makeStation } from './companies.ts';
import { makeBurn, makeEarth, makeGalaxy, putEarthAway, turnEarth } from './earth.ts';
import { FILM, between, glide } from './flight.ts';
import { LOOK } from './look.ts';
import { lerp, smooth } from './maths.ts';
import { LANDED, type Ship } from './ship.ts';
import { boulderShapes } from './stones.ts';
import { cragMaterial, softSpot } from './surfaces.ts';
import { farGiant } from './world.ts';

const { sin } = Math;
const F = LOOK.film;
/** The big rocks of each shape: place and half their length, in metres. */
const GIANTS = [[[-74, -30, 160, 40], [250, 20, 520, 70]], [[120, 46, 260, 46]], [[-150, 70, 330, 60], [70, -74, 300, 38]], [[230, -60, 420, 66], [-20, 34, 420, 34]]];
let seed = 11;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

type Shaded = T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
export type Prologue = {
  /** Mars, and with other colours the Moon. */ mars: T.Mesh; earth: T.Mesh; jupiter: { ball: T.Mesh; light: T.Vector3 }; belt: T.Group; galaxy: T.Mesh; burn: T.Group;
  carrier: Carrier; station: T.Group; freighters: T.Group[]; fleet: T.Object3D[]; /** The lander in the other bay: standing, and hovering. */ second: T.Object3D[]; lamp: T.PointLight;
};
/** Everything a shot needs from the space scene. */
export type Stage = { planet: T.Mesh; giant: T.Object3D; ship: T.Object3D; sun: T.Vector3; eye: T.Vector3; aim: T.Vector3; power: Parameters<Ship['pose']>[0] };
/** The lens, how many metres around `middle` cast shadows, and where that is. */
export type Take = { lens: number; reach: number; middle?: T.Vector3 };
const middle = new T.Vector3(), way = new T.Vector3();

const face = new T.Quaternion(), place = new T.Object3D(), tint = new T.Color();
/** The belt: a few giants close by, and hundreds of smaller rocks behind them. */
function makeBelt(): T.Group {
  seed = 11;
  const belt = new T.Group();
  const fill = (shape: T.BufferGeometry, count: number, put: (i: number) => void) => {
    const mesh = new T.InstancedMesh(shape, cragMaterial, count);
    for (let i = 0; i < count; i++) {
      put(i);
      place.rotation.set(random() * 6, random() * 6, random() * 6);
      place.updateMatrix();
      mesh.setMatrixAt(i, place.matrix);
      mesh.setColorAt(i, tint.set(LOOK.film.asteroid).multiplyScalar(0.7 + random() * 0.6));
    }
    mesh.frustumCulled = false;
    belt.add(mesh);
  };
  boulderShapes().forEach((shape, k) => fill(shape, GIANTS[k].length, i => {
    const [x, y, z, size] = GIANTS[k][i];
    place.position.set(x, y, z);
    place.scale.set(size, size * 1.35, size * 1.2);
  }));
  boulderShapes(true).forEach(shape => fill(shape, 110, () => {
    const far = random();
    place.position.set((random() - 0.5) * (260 + far * 900), (random() - 0.5) * (120 + far * 260), 40 + far * 1100);
    place.scale.set(1, 1.2 + random() * 0.6, 1 + random() * 0.4).multiplyScalar(0.6 + random() ** 4 * 11);
  }));
  // The haze of grit between them, catching the sun.
  const haze = new T.BufferGeometry();
  haze.setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: 1500 }, () => [(random() - 0.5) * 900, (random() - 0.5) * 260, random() * 900]).flat(), 3));
  belt.add(new T.Points(haze, new T.PointsMaterial({ map: softSpot, color: F.grit, size: 1.1, transparent: true, opacity: 0.5, depthWrite: false })));
  return belt;
}

/** Jupiter is the giant over Veyra without its rings, in other colours. */
function makeJupiter(): Prologue['jupiter'] {
  const light = new T.Vector3(), ball = farGiant(light) as Shaded;
  for (const o of [...ball.children] as Shaded[]) { o.geometry.dispose(); o.material.dispose(); o.removeFromParent(); }
  (['pale', 'deep', 'storm'] as const).forEach((name, i) => { ball.material.uniforms[name] = { value: new T.Color(F.jupiter[i]) }; });
  ball.scale.setScalar(13);
  return { ball, light };
}
/** Where the mothership's engines end: the big one, and six around it. */
const BURNS = [[10.4, 0, 0, -187], ...[0, 1, 2, 3, 4, 5].map(i => { const a = Math.PI / 6 + i * Math.PI / 3; return [4.9, sin(a) * 17.4, Math.cos(a) * 17.4, -179.5]; })] as [number, number, number, number][];

export function makePrologue(room: T.Scene, mars: T.Mesh, lander: Ship, sunWay: { value: T.Vector3 }): Prologue {
  // Copies of the lander: standing on its legs, tied up with its engines off, and in full flight.
  const still = (pose: Stage['power']) => { lander.pose(pose); return lander.group.clone(); };
  const belt = makeBelt(), carrier = makeCarrier(still({ boosters: 0, legs: 0, ramp: 0, main: 0, lift: 0, time: 0 }));
  const second = [still(LANDED), still({ ...LANDED, ramp: 0, lift: 0.5 })];
  const first = still({ boosters: 0, legs: 0, ramp: 0, main: 1, lift: 0.8, time: 0 }), fleet = [first, first.clone()];
  for (const f of fleet) f.position.set(0, 0, 0);
  // One warm lamp for the hangar. It stays in the room all the time, because adding a lamp makes every surface be prepared again.
  const lamp = new T.PointLight(LOOK.model.lamp, 0, 75, 1.5);
  lamp.position.set(HANGAR.out + 3, HANGAR.roof - 2.5, 38);
  const earth = makeEarth(sunWay), jupiter = makeJupiter(), galaxy = makeGalaxy(), burn = makeBurn(BURNS, 7), station = makeStation(F.companies[0]), freighters = F.companies.map((c, i) => makeFreighter(c, 70 + i));
  room.add(...second, mars, earth, jupiter.ball, belt, galaxy, burn, carrier.group, lamp, station, ...freighters, ...fleet);
  return { mars, earth, jupiter, belt, galaxy, burn, carrier, station, freighters, fleet, second, lamp };
}

/** Set the stage for a moment before the lander sets off. */
export function playPrologue(p: Prologue, s: Stage, t: number): Take {
  const { ship, sun, eye, aim, planet, giant } = s, atEarth = t < FILM.moon, atMoon = !atEarth && t < FILM.mars, atMars = !atEarth && !atMoon && t < FILM.belt, atBelt = t >= FILM.belt && t < FILM.crossing, crossing = t >= FILM.crossing && t < FILM.patience, above = t >= FILM.patience;
  p.earth.visible = atEarth || atMoon;
  p.mars.visible = atMoon || atMars;
  p.lamp.intensity = above ? F.workLight * 2.4 : 0;
  p.belt.visible = p.jupiter.ball.visible = atBelt;
  p.galaxy.visible = p.burn.visible = crossing;
  p.carrier.group.visible = crossing || above;
  planet.visible = giant.visible = above;
  p.station.visible = atEarth;
  p.freighters.forEach((f, i) => { f.visible = atEarth || (atMoon && i === 1); });
  for (const f of p.fleet) f.visible = atEarth || atMoon || atMars || atBelt;
  ship.visible = !crossing;
  const { deck, out, bays } = HANGAR, [resting, hovering] = p.second;
  resting.visible = crossing || above;
  hovering.visible = false;
  resting.position.set(out, deck + 0.1, bays[1]);
  resting.rotation.set(0, Math.PI / 2, 0);
  p.carrier.pass([]);
  if (atEarth) {
    // Dawn over Europe, and the sky above it is full of company ships.
    const k = between(t, 0, FILM.moon), [vanta, kestrel, solace] = p.freighters;
    eye.set(lerp(6, -4, k), lerp(2, 8, k), lerp(-14, 8, k));
    aim.set(lerp(-8, -14, k), lerp(-6, -2, k), 200);
    p.earth.scale.setScalar(1);
    p.earth.position.set(-260, -1330, 3330);
    turnEarth(p.earth, eye, 27 + k, 9 + k * 2, 0.12);
    p.station.position.set(-92, 24, 250);
    p.station.rotation.set(0.32, 0.75, t * 0.06);
    vanta.position.set(lerp(150, 112, k), lerp(-12, -8, k), lerp(226, 250, k));
    vanta.rotation.set(0.04, -1, 0.1);
    kestrel.position.set(lerp(-104, -150, k), -78, lerp(330, 350, k));
    kestrel.rotation.set(0, -1.15, -0.1);
    solace.position.set(lerp(70, 104, k), 66, lerp(460, 420, k));
    solace.rotation.set(0, 2.2, 0.06);
    ship.position.set(lerp(17, -15, k), lerp(-6, -10, k), lerp(34, 84, k));
    ship.rotation.set(-0.05, -0.62, 0.2);
    p.fleet[0].position.set(lerp(40, 0, k), 12, lerp(84, 136, k));
    p.fleet[0].rotation.set(-0.05, -0.62, 0.16);
    p.fleet[1].position.set(lerp(-20, -64, k), 22, lerp(120, 170, k));
    p.fleet[1].rotation.set(-0.05, -0.7, 0.1);
    sun.set(-0.95, 0.24, 0.02).normalize();
    return { lens: 44, reach: 120, middle: middle.set(-30, 0, 190) };
  }
  // The same ball is the Moon first, then Mars.
  const { uniforms } = p.mars.material as T.ShaderMaterial;
  uniforms.tint.value.set(atMoon ? F.moon[0] : F.mars[0]);
  uniforms.air.value.set(atMoon ? F.moon[1] : F.mars[1]);
  uniforms.lights.value = atMoon ? 1.7 : 1;
  p.mars.children[0].visible = !atMoon; // no air on the Moon
  if (atMoon) {
    // Low over the towns on the Moon, with Earth coming up behind.
    const u = t - FILM.moon, k = between(t, FILM.moon, FILM.mars);
    eye.set(lerp(20, 12, k), lerp(8, 14, k), lerp(-46, -38, k));
    aim.set(lerp(2, -2, k), lerp(-6, -3, k), 60);
    p.mars.position.set(160, -2090, 380);
    p.mars.rotation.set(0.4 - u * 0.012, 2.4, 0.6);
    p.earth.scale.setScalar(0.42);
    p.earth.position.set(-1500, lerp(620, 860, k), 6200);
    turnEarth(p.earth, eye, 14, 16, 0.3);
    p.freighters[1].position.set(lerp(64, 48, k), lerp(-2, -10, k), lerp(130, 190, k));
    p.freighters[1].rotation.set(0.1, -0.3, 0.12);
    ship.position.set(lerp(6, 3, k), lerp(-8, -5, k), lerp(-14, 16, k));
    ship.rotation.set(0.02, -0.1, lerp(0.14, -0.05, k));
    p.fleet[0].position.set(-16, 2, lerp(28, 62, k));
    p.fleet[0].rotation.set(0.02, -0.08, 0.08);
    p.fleet[1].position.set(-34, -18, lerp(60, 98, k));
    p.fleet[1].rotation.set(0.02, -0.05, 0.05);
    sun.set(-0.9, 0.13, -0.08).normalize();
    return { lens: 42, reach: 13 };
  }
  if (atMars) {
    // Three transporters cross above the refineries, from night into morning.
    const k = between(t, FILM.mars, FILM.belt);
    p.mars.position.set(-260, -2085, 420);
    p.mars.rotation.set(1.1 - (t - FILM.mars) * 0.012, 0.5, 0.25);
    ship.position.set(3, -3.75, -14 + k * 26);
    p.fleet[0].position.set(26, 3, 26 + k * 24);
    p.fleet[1].position.set(-10, -22, 50 + k * 27);
    ship.rotation.set(0.02, 0, glide(k, 0, 1, 0.1, -0.06));
    p.fleet[0].rotation.set(0.02, 0, 0.08);
    p.fleet[1].rotation.set(0.02, 0, -0.05);
    sun.set(0.95, -0.16, 0.12).normalize();
    eye.set(lerp(-34, -26, k), lerp(17, 12, k), lerp(-58, -50, k));
    aim.set(lerp(2, 8, k), -7, 14);
    return { lens: 44, reach: 13 };
  }
  if (atBelt) {
    // One ship threads its way between the rocks, with Jupiter behind them.
    const u = t - FILM.belt, k = between(t, FILM.belt, FILM.crossing), { ball, light } = p.jupiter;
    ball.position.set(-1500, 500, 11000);
    ship.position.set(lerp(-26, 16, k), lerp(-13, 4, k), lerp(36, 160, k));
    ship.rotation.set(-0.12, 0.32, -0.24 + sin(u * 0.7) * 0.06);
    p.fleet[0].position.set(lerp(88, 60, k), 26, lerp(190, 290, k));
    p.fleet[0].rotation.set(-0.04, -0.27, 0.1);
    p.fleet[1].visible = false;
    sun.set(-0.72, 0.45, -0.4).normalize();
    light.copy(sun).applyQuaternion(face.copy(ball.quaternion).invert());
    eye.set(lerp(-8, 6, k), lerp(4, 9, k), lerp(0, 14, k));
    aim.set(lerp(-6, 8, k), lerp(-8, -2, k), 120);
    return { lens: 42, reach: 13 };
  }
  if (crossing) {
    // Horizon One: the mothership burns towards a new galaxy.
    const k = between(t, FILM.crossing, FILM.patience);
    p.carrier.move(t - FILM.patience);
    eye.set(lerp(150, 236, k), lerp(-20, 62, k), lerp(-300, -350, k));
    aim.set(lerp(-14, -40, k), lerp(20, 66, k), lerp(-40, 20, k));
    p.galaxy.position.copy(eye).add(way.set(-0.62, 0.2, 0.76).normalize().multiplyScalar(15000));
    p.galaxy.scale.setScalar(12500);
    p.galaxy.rotation.set(-0.95, -0.35, 0.5 + k * 0.03);
    sun.set(0.72, 0.6, -0.16).normalize();
    ship.position.set(0, 0, 0);
    return { lens: 42, reach: 175, middle: middle.set(0, 0, -20) };
  }
  // The Long Patience over Veyra.
  const u = t - FILM.patience, power = s.power;
  p.carrier.move(u);
  planet.position.set(-1750, -1750, 500);
  planet.rotation.set(0.44 - u * 0.004, 2.1, 0.2);
  giant.position.set(-12500, 5200, -6500);
  sun.set(0.66, 0.6, 0.26).normalize();
  power.main = power.lift = 0;
  power.boosters = power.legs = 1;
  ship.position.set(out, deck + 0.1, bays[0]);
  ship.rotation.set(0, Math.PI / 2, 0);
  if (t < FILM.hangar) {
    // Along its side, from the engines forward.
    const k = between(t, FILM.patience, FILM.hangar);
    eye.set(lerp(66, 74, k), lerp(-16, 21, glide(k, 0, 1, 0, 1)), lerp(-222, -62, k));
    aim.set(lerp(-4, 6, k), lerp(2, -2, k), lerp(-150, 34, k));
    return { lens: 46, reach: 95, middle: middle.set(0, 0, eye.z + 75) };
  }
  if (t < FILM.depart) {
    // Both landers lift off and fly out nose first, through the force field: ours, then the other.
    const k = between(t, FILM.hangar, FILM.depart), v = t - FILM.hangar;
    const leave = (o: T.Object3D, w: number, z: number) => {
      const go = Math.max(0, w - 1.5);
      o.position.set(out + go ** 2 * 1.15, deck + 0.1 + glide(w, 0.4, 2, 0, 1.9), z);
      o.rotation.set(0.05 * smooth(1.3, 2.4, w), Math.PI / 2, 0.012 * sin(w * 2.1));
    };
    leave(ship, v, bays[0]);
    leave(hovering, v - 1.7, bays[1]);
    hovering.visible = v > 2;
    resting.visible = !hovering.visible;
    p.carrier.pass([ship.position, hovering.position]);
    power.lift = 0.55 * smooth(0.1, 0.8, v);
    power.legs = 1 - smooth(4.6, 6.6, v);
    sun.set(0.8, 0.52, -0.3).normalize();
    eye.set(lerp(52, 66, k), lerp(-4, 2.5, k), lerp(4, -5, k));
    aim.set(lerp(6, 23, k), lerp(-1.8, -3.2, k), lerp(38, 33, k));
    return { lens: 39, reach: 42, middle: middle.set(20, 0, 38) };
  }
  // The whole ship, as the lander turns its engines and drops towards the planet.
  const k = between(t, FILM.depart, FILM.leave), v = t - FILM.depart;
  power.boosters = 1 - smooth(0.2, 2, v);
  power.legs = 0;
  power.lift = 0.6;
  power.main = smooth(1.2, 2.4, v);
  ship.position.set(56 + v * 9 - v ** 2 * 0.3, -9 - v * 1.4 - v ** 2 * 0.24, 32 + v * 1.5 + v ** 2 * 1.3);
  ship.rotation.set(glide(v, 0.6, 5, 0, 0.16), glide(v, 0, 5, 1.4, 0.25), glide(v, 0.3, 4, 0, -0.3) * smooth(7.5, 4.5, v));
  // The other one climbs away to watch over the mothership.
  resting.visible = false;
  p.fleet[0].visible = true;
  p.fleet[0].position.set(40 + v * 5, -3 + v * 1.2 + v ** 2 * 0.5, 54 + v ** 2 * 0.9);
  p.fleet[0].rotation.set(-0.28 * smooth(0, 4, v), glide(v, 0, 5, 1.5, 0.5), glide(v, 0, 4, 0, -0.25));
  eye.set(lerp(226, 262, k), lerp(-14, 30, k), lerp(172, 206, k));
  aim.set(lerp(4, 14, k), lerp(-4, -14, k), lerp(18, 30, k));
  return { lens: 40, reach: 175, middle: middle.set(0, 0, -20) };
}
/** The lander has left: only it, the planet and the sky stay. */
export function endPrologue(p: Prologue, s: Pick<Stage, 'planet' | 'giant'>): void {
  p.lamp.intensity = 0;
  for (const o of [p.mars, p.earth, p.jupiter.ball, p.belt, p.galaxy, p.burn, p.carrier.group, p.station]) o.visible = false;
  for (const f of [...p.fleet, ...p.second, ...p.freighters]) f.visible = false;
  s.planet.visible = s.giant.visible = true;
}
/** Before the space scene is thrown away: the landers share their shapes with the real one, so they go first. */
export function discardPrologue(p: Prologue): void {
  p.carrier.discard();
  for (const f of [...p.fleet, ...p.second]) f.removeFromParent();
  putEarthAway();
}
