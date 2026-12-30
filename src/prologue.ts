// The start of the opening film: who HELIX is and why we are here. Mars, the mined-out belt, then the Long Patience above Veyra.
import * as T from 'three';
import { HANGAR, makeCarrier, type Carrier } from './carrier.ts';
import { FILM, between, glide } from './flight.ts';
import { LOOK } from './look.ts';
import { lerp, smooth } from './maths.ts';
import { LANDED, type Ship } from './ship.ts';
import { boulderShapes } from './stones.ts';
import { cragMaterial, softSpot } from './surfaces.ts';

const { sin } = Math;
const F = LOOK.film;
/** The big rocks of each shape: place and half their length, in metres. */
const GIANTS = [[[-74, -30, 160, 40], [250, 20, 520, 70]], [[120, 46, 260, 46]], [[-150, 70, 330, 60], [70, -74, 300, 38]], [[230, -60, 420, 66], [-20, 34, 420, 34]]];
let seed = 11;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export type Prologue = { mars: T.Mesh; belt: T.Group; carrier: Carrier; fleet: T.Object3D[]; lamp: T.PointLight };
/** Everything a shot needs from the space scene. */
export type Stage = { planet: T.Mesh; giant: T.Object3D; ship: T.Object3D; sun: T.Vector3; eye: T.Vector3; aim: T.Vector3; power: Parameters<Ship['pose']>[0] };
/** The lens, how many metres around `middle` cast shadows, and where that is. */
export type Take = { lens: number; reach: number; middle?: T.Vector3 };
const middle = new T.Vector3();

const place = new T.Object3D(), tint = new T.Color();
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

export function makePrologue(room: T.Scene, mars: T.Mesh, lander: Ship): Prologue {
  // Copies of the lander: standing on its legs, tied up with its engines off, and in full flight.
  const still = (pose: Stage['power']) => { lander.pose(pose); return lander.group.clone(); };
  const belt = makeBelt(), carrier = makeCarrier(still(LANDED), still({ boosters: 0, legs: 0, ramp: 0, main: 0, lift: 0, time: 0 }));
  const first = still({ boosters: 0, legs: 0, ramp: 0, main: 1, lift: 0.8, time: 0 }), fleet = [first, first.clone()];
  for (const f of fleet) f.position.set(0, 0, 0);
  // One warm lamp for the hangar. It stays in the room all the time, because adding a lamp makes every surface be prepared again.
  const lamp = new T.PointLight(LOOK.model.lamp, 0, 75, 1.5);
  lamp.position.set(HANGAR.out + 1, HANGAR.roof - 2.5, 46);
  room.add(mars, belt, carrier.group, lamp, ...fleet);
  return { mars, belt, carrier, fleet, lamp };
}

/** Set the stage for a moment before the lander sets off. */
export function playPrologue(p: Prologue, s: Stage, t: number): Take {
  const { ship, sun, eye, aim, planet, giant } = s, atMars = t < FILM.belt, atBelt = !atMars && t < FILM.patience, above = !atMars && !atBelt;
  p.mars.visible = atMars;
  p.lamp.intensity = above ? F.workLight * 2.4 : 0;
  p.belt.visible = atBelt;
  p.carrier.group.visible = above;
  planet.visible = giant.visible = above;
  for (const f of p.fleet) f.visible = !above;
  if (atMars) {
    // Three transporters cross above the refineries, from night into morning.
    const k = between(t, 0, FILM.belt);
    p.mars.position.set(-260, -2085, 420);
    p.mars.rotation.set(1.1 - t * 0.012, 0.5, 0.25);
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
    // One ship threads its way between rocks that have already been mined.
    const u = t - FILM.belt, k = between(t, FILM.belt, FILM.patience);
    ship.position.set(lerp(-26, 16, k), lerp(-13, 4, k), lerp(36, 160, k));
    ship.rotation.set(-0.12, 0.32, -0.24 + sin(u * 0.7) * 0.06);
    p.fleet[0].position.set(lerp(88, 60, k), 26, lerp(190, 290, k));
    p.fleet[0].rotation.set(-0.04, -0.27, 0.1);
    p.fleet[1].visible = false;
    sun.set(-0.72, 0.45, -0.4).normalize();
    eye.set(lerp(-8, 6, k), lerp(4, 9, k), lerp(0, 14, k));
    aim.set(lerp(-6, 8, k), lerp(-8, -2, k), 120);
    return { lens: 42, reach: 13 };
  }
  // The Long Patience over Veyra.
  const { deck, out } = HANGAR, u = t - FILM.patience, power = s.power;
  p.carrier.move(u);
  planet.position.set(-1750, -1750, 500);
  planet.rotation.set(0.5 - t * 0.004, 2.1, 0.2);
  giant.position.set(-12500, 5200, -6500);
  sun.set(0.66, 0.6, 0.26).normalize();
  power.main = power.lift = 0;
  power.boosters = power.legs = 1;
  ship.position.set(out, deck + 0.1, 53);
  ship.rotation.set(0, 0, 0);
  if (t < FILM.hangar) {
    // Along its side, from the engines forward.
    const k = between(t, FILM.patience, FILM.hangar);
    eye.set(lerp(66, 74, k), lerp(-16, 21, glide(k, 0, 1, 0, 1)), lerp(-222, -62, k));
    aim.set(lerp(-4, 6, k), lerp(2, -2, k), lerp(-150, 34, k));
    return { lens: 46, reach: 95, middle: middle.set(0, 0, eye.z + 75) };
  }
  if (t < FILM.depart) {
    // The lander lifts off the deck, slides out of the hangar, and folds its legs.
    const k = between(t, FILM.hangar, FILM.depart), v = t - FILM.hangar, slide = glide(v, 1.3, 7.4, 0, 1);
    ship.position.set(out + slide * 34, deck + 0.1 + glide(v, 0.5, 2, 0, 1.6), 53 + slide * 5);
    ship.rotation.z = -0.07 * Math.sin(Math.PI * Math.min(1, slide * 1.4));
    power.lift = 0.55 * smooth(0.1, 0.8, v);
    power.legs = 1 - smooth(3.6, 5.6, v);
    eye.set(lerp(56, 68, k), lerp(-7, 1, k), lerp(86, 80, k));
    aim.set(lerp(9, 24, k), lerp(-2, -3, k), lerp(44, 50, k));
    return { lens: 42, reach: 42, middle: middle.set(20, 0, 44) };
  }
  // The whole ship, as the lander turns its engines and drops towards the planet.
  const k = between(t, FILM.depart, FILM.leave), v = t - FILM.depart;
  power.boosters = 1 - smooth(0.2, 2, v);
  power.legs = 0;
  power.lift = 0.6;
  power.main = smooth(1.2, 2.4, v);
  ship.position.set(62 + v * 6 + v ** 2 * 0.8, -9 - v * 1.4 - v ** 2 * 0.24, 62 + v * 2 + v ** 2 * 0.35);
  ship.rotation.set(glide(v, 0.6, 5, 0, 0.16), glide(v, 0.6, 6, 0, 0.12), glide(v, 0.6, 4, 0, -0.32));
  eye.set(lerp(226, 262, k), lerp(-14, 30, k), lerp(172, 206, k));
  aim.set(lerp(4, 14, k), lerp(-4, -14, k), lerp(18, 30, k));
  return { lens: 40, reach: 175, middle: middle.set(0, 0, -20) };
}
/** The lander has left: only it, the planet and the sky stay. */
export function endPrologue(p: Prologue, s: Pick<Stage, 'planet' | 'giant'>): void {
  p.lamp.intensity = 0;
  p.mars.visible = p.belt.visible = p.carrier.group.visible = false;
  for (const f of p.fleet) f.visible = false;
  s.planet.visible = s.giant.visible = true;
}
