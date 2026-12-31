// Wheel tracks and footprints. The newest few hundred metres stay on the ground and are kept with the save.
import * as T from 'three';
import { LOOK } from './look.ts';
import { near, type Point } from './maths.ts';
import { groundAt } from './planet.ts';
import { groundTurn, scene } from './world.ts';

const { sin, cos, abs, hypot, floor, max, min } = Math;

/** Turn a height map into colours and slopes. high: 0 is the untouched ground. cover: how much of the mark shows. */
function dent(w: number, h: number, high: (u: number, v: number) => number, cover: (u: number, v: number) => number): { map: T.DataTexture; normalMap: T.DataTexture } {
  const paint = new Uint8Array(w * h * 4), slope = new Uint8Array(w * h * 4), at = (i: number, j: number) => high(((i + w) % w + 0.5) / w, ((j + h) % h + 0.5) / h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const q = (j * w + i) * 4, y = at(i, j), grit = (sin(i * 12.99 + j * 78.23) * 43758.5) % 1, shade = min(255, max(0, 150 + y * 62 + grit * 14));
    paint.set([shade, shade, shade, 255 * min(1, max(0, cover((i + 0.5) / w, (j + 0.5) / h)))], q);
    slope.set([128 - (at(i + 1, j) - at(i - 1, j)) * 110 + grit * 8, 128 - (at(i, j + 1) - at(i, j - 1)) * 110, 235, 255], q);
  }
  const make = (data: Uint8Array<ArrayBuffer>, colours: boolean) => {
    const t = new T.DataTexture(data, w, h);
    if (colours) t.colorSpace = T.SRGBColorSpace;
    t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
    return t;
  };
  return { map: make(paint, true), normalMap: make(slope, false) };
}
const step = (a: number, b: number, v: number) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A tyre: a pressed bed with slanted lugs, and dust squeezed up along both edges. */
const TREAD = 0.62, LONG = 0.78; // how far apart tyre marks lie, and how long each is: they fade into one another
const tyre = dent(128, 160, (u, v) => {
  const x = abs(u - 0.5) * 2, bed = 1 - step(0.66, 0.78, x), lug = step(0.35, 0.6, abs(((v * LONG / TREAD * 3 + x * 0.55 + (u > 0.5 ? 0.5 : 0)) % 1) - 0.5) * 2);
  return -bed * (0.45 + 0.55 * lug * step(0.06, 0.16, x)) + 0.75 * step(0.68, 0.8, x) * (1 - step(0.82, 0.98, x));
}, (u, v) => (1 - step(0.74, 0.99, abs(u - 0.5) * 2)) * Math.sqrt(min(1, min(v, 1 - v) * LONG / (LONG - TREAD))));
/** A boot: sole and heel with cross bars. */
const boot = dent(64, 128, (u, v) => {
  const x = (u - 0.5) * 2, sole = 1 - step(0.8, 1.05, hypot(x / 0.62, (v - 0.64) / 0.29)), heel = 1 - step(0.8, 1.05, hypot(x / 0.5, (v - 0.21) / 0.15)), in2 = max(sole, heel);
  const edge = max(1 - step(0.95, 1.3, hypot(x / 0.62, (v - 0.64) / 0.29)), 1 - step(0.95, 1.3, hypot(x / 0.5, (v - 0.21) / 0.15)));
  return -in2 * (0.5 + 0.5 * step(0.3, 0.6, abs(((v * 11) % 1) - 0.5) * 2)) + (edge - in2) * 0.6;
}, (u, v) => max(1 - step(0.95, 1.3, hypot((u - 0.5) / 0.31, (v - 0.64) / 0.29)), 1 - step(0.95, 1.3, hypot((u - 0.5) / 0.25, (v - 0.21) / 0.15))));

type Kind = 'wheel' | 'foot';
type Mark = [x: number, z: number, heading: number];
const helper = new T.Matrix4(), ahead = new T.Vector3(), side = new T.Vector3(), up = new T.Vector3();
/** Marks lie in their copy that is nearest to here. It only moves on when somebody goes over the line where the map joins up. */
let laidFrom: Point = { x: 0, z: 0 };
/** A ring of marks on the ground; the oldest makes room for the newest. */
function strip(look: { map: T.Texture; normalMap: T.Texture }, wide: number, long: number, room: number, opacity: number) {
  const material = new T.MeshStandardMaterial({ ...look, color: new T.Color(LOOK.ground.mid).multiplyScalar(1.25), normalScale: new T.Vector2(1.6, 1.6), roughness: 0.96, metalness: 0, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(wide, long).rotateX(-Math.PI / 2).rotateY(Math.PI), material, room), marks: Mark[] = [];
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.count = 0;
  scene.add(mesh);
  let next = 0;
  const lay = (i: number, [mx, mz, a]: Mark) => {
    const { x, z } = near(laidFrom, { x: mx, z: mz });
    const s = sin(a), c = cos(a), e = max(0.25, long / 2);
    ahead.set(s * 2 * e, groundAt(x + s * e, z + c * e) - groundAt(x - s * e, z - c * e), c * 2 * e).normalize();
    side.set(c * 2 * e, groundAt(x + c * e, z - s * e) - groundAt(x - c * e, z + s * e), -s * 2 * e).normalize();
    up.crossVectors(ahead, side).normalize();
    side.crossVectors(up, ahead);
    mesh.setMatrixAt(i, helper.makeBasis(side, up, ahead).setPosition(x, groundAt(x, z) + 0.03, z));
  };
  return {
    mesh,
    add(m: Mark): void {
      marks[next] = m;
      lay(next, m);
      mesh.instanceMatrix.addUpdateRange(next * 16, 16);
      mesh.instanceMatrix.needsUpdate = true;
      next = (next + 1) % room;
      mesh.count = marks.length;
    },
    again(): void { marks.forEach((m, i) => lay(i, m)); mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.needsUpdate = true; },
    all: (): Mark[] => [...marks.slice(next), ...marks.slice(0, next)],
    set(list: Mark[]): void {
      marks.length = 0;
      list.slice(-room).forEach((m, i) => { marks[i] = m; lay(i, m); });
      next = marks.length % room;
      mesh.count = marks.length;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
const strips = { wheel: strip(tyre, 0.92, LONG, 2200, 0.72), foot: strip(boot, 0.24, 0.44, 900, 1) };

type Walker = { x: number; z: number; owed: number; left: boolean };
const walkers = new Map<object, Walker>();
/** Something moved. Leaves a mark every so often. soft: is this place bare ground? Asked only when there is something to print. */
export function leaveTracks(who: object, kind: Kind, x: number, z: number, heading: number, soft: (x: number, z: number) => boolean): void {
  let w = walkers.get(who);
  if (!w) walkers.set(who, w = { x, z, owed: 0, left: false });
  const dx = x - w.x, dz = z - w.z, far = hypot(dx, dz), every = kind === 'wheel' ? TREAD : 0.78;
  if (far > 6) { Object.assign(w, { x, z, owed: 0 }); return; } // it was put somewhere else
  if (w.owed + far < every) { if (far > 0.02) { w.owed += far; w.x = x; w.z = z; } return; }
  const s = sin(heading), c = cos(heading);
  for (let gone = every - w.owed; gone <= far; gone += every) {
    const px = w.x + dx * gone / far, pz = w.z + dz * gone / far;
    w.left = !w.left;
    if (!soft(px, pz)) continue;
    // Both rows of wheels follow the same two lines. Feet take turns.
    if (kind === 'wheel') for (const k of [-1.45, 1.45]) strips.wheel.add([px + c * k, pz - s * k, heading]);
    else { const k = w.left ? 0.12 : -0.12; strips.foot.add([px + c * k, pz - s * k, heading + k * 0.6]); }
  }
  w.owed = (w.owed + far) % every;
  w.x = x; w.z = z;
}
/** Footprints are too small to see from high up. */
let turnThen = 0;
export function showTracks(distance: number, at: Point): void {
  strips.foot.mesh.visible = distance < 60;
  if (groundTurn !== turnThen) { turnThen = groundTurn; strips.wheel.again(); strips.foot.again(); } // somebody dug under them
  const moved = near(laidFrom, at);
  if (Math.abs(at.x) < 4000 && (Math.abs(at.x - laidFrom.x) > 600 || Math.abs(at.z - laidFrom.z) > 600 || moved.x !== at.x || moved.z !== at.z)) { laidFrom = { x: at.x, z: at.z }; strips.wheel.again(); strips.foot.again(); }
}

export type Tracks = Record<Kind, number[]>;
const pack = (m: Mark[]) => m.flatMap(([x, z, a]) => [floor(x * 100), floor(z * 100), floor(a * 100)]);
export const tracksToSave = (): Tracks => ({ wheel: pack(strips.wheel.all()), foot: pack(strips.foot.all()) });
/** Bring back the tracks of a saved game, or start with clean ground. */
export function setTracks(t: Tracks | null): void {
  walkers.clear();
  for (const k of ['wheel', 'foot'] as const) { const list = t?.[k] ?? [], marks: Mark[] = []; for (let i = 0; i + 2 < list.length; i += 3) marks.push([list[i] / 100, list[i + 1] / 100, list[i + 2] / 100]); strips[k].set(marks); }
}
