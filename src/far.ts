// Simpler copies of every shape, for when the camera is far away. Detail smaller than a dot or two on the screen costs as much to draw as detail you can see.
import * as T from 'three';

/** How far apart corners must be to stay apart, in metres. Seen from far enough, that is about two dots on an iPad. */
const APART = [0, 0.06, 0.13];
export type Level = 0 | 1 | 2;
export const levelFor = (distance: number): Level => distance < 34 ? 0 : distance < 76 ? 1 : 2;

const STEP = 1500; // corners between two looks at the clock
const copies = new WeakMap<T.BufferGeometry, T.BufferGeometry[]>();

/** Pull corners that are close together into one place, and leave out the triangles that vanish. */
export function simpler(fine: T.BufferGeometry, apart: number): T.BufferGeometry {
  const work = simplify(fine, apart);
  for (;;) { const step = work.next(); if (step.done) return step.value; }
}
/** The same in small steps, so that a large shape can be worked on over many frames. */
function* simplify(fine: T.BufferGeometry, apart: number): Generator<void, T.BufferGeometry> {
  const place = fine.attributes.position, n = place.count, shine = fine.attributes.finish, index = fine.index, own = new Int32Array(n);
  const spots = new Map<number, number>(), sum: number[] = [], many: number[] = [];
  for (let i = 0; i < n; i++) {
    if (i % STEP === STEP - 1) yield;
    const cell = shine && shine.getW(i) > 0 ? apart / 3 : apart; // lamps stay whole, however small
    const key = (((Math.round(place.getX(i) / cell) + 8192) * 16384 + Math.round(place.getY(i) / cell) + 8192) * 16384 + Math.round(place.getZ(i) / cell) + 8192) * 2 + (cell === apart ? 0 : 1);
    let s = spots.get(key);
    if (s === undefined) { spots.set(key, s = many.length); many.push(0); sum.push(0, 0, 0); }
    own[i] = s;
    many[s]++;
    sum[s * 3] += place.getX(i); sum[s * 3 + 1] += place.getY(i); sum[s * 3 + 2] += place.getZ(i);
  }
  const keep: number[] = [], seen = new Set<number>(), corners = index ? index.count : n;
  for (let t = 0; t < corners; t += 3) {
    if (t % (STEP * 3) === 0) yield;
    const v = [0, 1, 2].map(k => index ? index.getX(t + k) : t + k), [a, b, c] = v.map(i => own[i]);
    if (a === b || b === c || a === c) continue;
    const first = Math.min(a, b, c), [p, q, r] = first === a ? [a, b, c] : first === b ? [b, c, a] : [c, a, b], key = (p * 131072 + q) * 131072 + r;
    if (seen.has(key)) continue; // two that now lie on top of one another
    seen.add(key);
    keep.push(...v);
  }
  // Corners that look the same are stored once, which is far less for the graphics chip to work through.
  const normal = fine.attributes.normal, colour = fine.attributes.color, finish = fine.attributes.finish, same = new Map<number, number>(), from: number[] = [];
  const order: number[] = [];
  for (const i of keep) {
    if (order.length % STEP === 0) yield;
    const way = ((Math.round(normal.getX(i) * 5) + 5) * 11 + Math.round(normal.getY(i) * 5) + 5) * 11 + Math.round(normal.getZ(i) * 5) + 5;
    const paint = (colour ? Math.round((colour.getX(i) * 7 + colour.getY(i) * 3 + colour.getZ(i)) * 40) : 0) % 512, feel = (finish ? Math.round(finish.getZ(i) * 20 + finish.getW(i) * 400 + finish.getY(i) * 8) + 64 : 0) % 4096;
    const key = ((own[i] * 1331 + way) * 512 + paint) * 4096 + feel;
    let k = same.get(key);
    if (k === undefined) { same.set(key, k = from.length); from.push(i); }
    order.push(k);
  }
  const g = new T.BufferGeometry();
  for (const [name, a] of Object.entries(fine.attributes)) {
    if (a instanceof T.InstancedBufferAttribute) { g.setAttribute(name, a); continue; } // one for each that stands there, not for each corner
    const size = a.itemSize, list = new (a.array.constructor as Float32ArrayConstructor)(from.length * size);
    yield;
    from.forEach((i, k) => { for (let m = 0; m < size; m++) list[k * size + m] = name === 'position' ? sum[own[i] * 3 + m] / many[own[i]] : a.array[i * size + m]; });
    g.setAttribute(name, new T.BufferAttribute(list, size, a.normalized));
  }
  g.setIndex(order);
  return g;
}

function copiesOf(fine: T.BufferGeometry, scale: number): T.BufferGeometry[] {
  return copies.get(fine) ?? keep([fine, simpler(fine, APART[1] * scale), simpler(fine, APART[2] * scale)]);
}
function keep(all: T.BufferGeometry[]): T.BufferGeometry[] {
  copies.set(all[0], all);
  // They are thrown away together, whichever of them is on show at the time.
  let gone = false;
  const drop = () => { if (gone) return; gone = true; for (const g of all) g.dispose(); gone = false; };
  for (const g of all) g.addEventListener('dispose', drop);
  return all;
}
/** Shapes that wait for their copies, which are made a little in every frame. */
const waiting = new Map<T.BufferGeometry, Generator<void, T.BufferGeometry[]>>();
function* copying(fine: T.BufferGeometry, scale: number): Generator<void, T.BufferGeometry[]> { return [fine, yield* simplify(fine, APART[1] * scale), yield* simplify(fine, APART[2] * scale)]; }
function later(fine: T.BufferGeometry, scale: number): void {
  if (copies.has(fine) || waiting.has(fine)) return;
  waiting.set(fine, copying(fine, scale));
  fine.addEventListener('dispose', () => waiting.delete(fine));
}
/** Go on with them for this many milliseconds. */
function workOn(most: number): void {
  const from = performance.now();
  for (const [fine, work] of waiting) for (;;) {
    const step = work.next();
    if (step.done) { waiting.delete(fine); keep(step.value); }
    if (performance.now() - from > most) return;
    if (step.done) break;
  }
}

type Detailed = T.Mesh & { userData: { fine?: T.BufferGeometry; coarse?: number } };
/** Make the simpler copies of something before they are needed: now, or a little in every frame. */
export function readyLevels(group: T.Object3D, now: boolean): void {
  group.traverse(o => { const m = o as Detailed; if (m.isMesh && (m.material as T.Material).userData?.kit && m.geometry.attributes.position?.count) (now ? copiesOf : later)(m.userData.fine ?? m.geometry, m.userData.coarse ?? 1); });
}
/** Show everything built at one level of detail. most: milliseconds to spend on new copies; what is not ready yet stays fine until a later frame. */
export function showLevel(scene: T.Object3D, level: Level, most = Infinity): void {
  scene.traverseVisible(o => {
    const m = o as Detailed;
    if (!m.isMesh || !(m.material as T.Material).userData?.kit || !(m.userData.fine ?? m.geometry).attributes.position?.count) return; // or its shape is still on the way
    if (level && most < Infinity && !copies.has(m.userData.fine ?? m.geometry)) return later(m.userData.fine ?? m.geometry, m.userData.coarse ?? 1);
    if (!m.userData.fine) { if (!level) return; Object.defineProperty(m.userData, 'fine', { value: m.geometry }); } // hidden from clone(), which would write the whole shape out as text and read it back
    const fine = m.userData.fine!, wanted = level ? copiesOf(fine, m.userData.coarse ?? 1)[level] : fine;
    if (m.geometry !== wanted) m.geometry = wanted;
  });
  if (most < Infinity) workOn(most);
}
