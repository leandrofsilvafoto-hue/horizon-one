// The start of the opening film: who HELIX is and why we are here. Mars, the empty belt, then the Long Patience above Veyra.
import * as T from 'three';
import { makeCarrier, type Carrier } from './carrier.ts';
import { FILM, between, glide } from './flight.ts';
import { LOOK } from './look.ts';
import { lerp } from './maths.ts';
import { boulderShapes } from './stones.ts';
import { cragMaterial, softSpot } from './surfaces.ts';

const { sin, cos } = Math;
const F = LOOK.film;
/** The big rocks of each shape: place and half their length, in metres. */
const GIANTS = [[[-74, -30, 160, 40], [250, 20, 520, 70]], [[120, 46, 260, 46]], [[-150, 70, 330, 60], [70, -74, 300, 38]], [[230, -60, 420, 66], [-20, 34, 420, 34]]];
let seed = 11;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export type Prologue = { mars: T.Mesh; belt: T.Group; carrier: Carrier; fleet: T.Object3D[] };
/** Everything a shot needs from the space scene. */
export type Stage = { planet: T.Mesh; giant: T.Object3D; ship: T.Object3D; sun: T.Vector3; eye: T.Vector3; aim: T.Vector3 };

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

export function makePrologue(room: T.Scene, mars: T.Mesh, ship: T.Object3D): Prologue {
  const belt = makeBelt(), carrier = makeCarrier(), fleet = [ship.clone(), ship.clone()];
  for (const f of fleet) f.position.set(0, 0, 0);
  room.add(mars, belt, carrier.group, ...fleet);
  return { mars, belt, carrier, fleet };
}

/** Set the stage for a moment before the lander sets off. Returns the lens. */
export function playPrologue(p: Prologue, s: Stage, t: number): number {
  const { ship, sun, eye, aim, planet, giant } = s, atMars = t < FILM.belt, atBelt = !atMars && t < FILM.patience, above = !atMars && !atBelt;
  p.mars.visible = atMars;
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
    return 44;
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
    return 42;
  }
  // The Long Patience over Veyra. The lander lets go from under the bridge and falls away towards us.
  const u = t - FILM.patience, k = between(t, FILM.patience, FILM.leave), fall = Math.max(0, u - 2.6);
  p.carrier.group.position.set(0, 0, 0);
  p.carrier.group.rotation.set(0, 0, 0.05);
  p.carrier.ring.rotation.z = u * 0.16;
  ship.position.set(fall ** 2 * 0.16, -20.4 - fall ** 2 * 0.36, 48 + fall ** 2.1 * 0.45);
  ship.rotation.set(glide(fall, 0.5, 5, 0, 0.12), glide(fall, 0.8, 6, 0, 0.16), glide(fall, 0.5, 4, 0, -0.3));
  planet.position.set(-1900, -1350, 900);
  planet.rotation.set(0.5 - t * 0.004, 2.1, 0.2);
  giant.position.set(-12500, 5200, -6500);
  sun.set(0.62, 0.5, 0.52).normalize();
  const a = glide(k, 0, 1, 0.62, 0.98), far = glide(k, 0, 1, 168, 118);
  eye.set(sin(a) * far, lerp(20, -6, k), 18 + cos(a) * far);
  aim.set(0, glide(k, 0.2, 1, -8, -26), glide(k, 0.1, 1, -4, 36));
  return 40;
}
/** The lander has left: only it, the planet and the sky stay. */
export function endPrologue(p: Prologue, s: Pick<Stage, 'planet' | 'giant'>): void {
  p.mars.visible = p.belt.visible = p.carrier.group.visible = false;
  for (const f of p.fleet) f.visible = false;
  s.planet.visible = s.giant.visible = true;
}
