// Simpler copies of every shape, for when the camera is far away. Detail smaller than a dot or two on the screen costs as much to draw as detail you can see.
import * as T from 'three';

/** How far apart corners must be to stay apart, in metres. Seen from far enough, that is about two dots on an iPad. */
const APART = [0, 0.06, 0.13];
export type Level = 0 | 1 | 2;
export const levelFor = (distance: number): Level => distance < 34 ? 0 : distance < 76 ? 1 : 2;

const copies = new WeakMap<T.BufferGeometry, T.BufferGeometry[]>();

/** Pull corners that are close together into one place, and leave out the triangles that vanish. */
export function simpler(fine: T.BufferGeometry, apart: number): T.BufferGeometry {
  const place = fine.attributes.position, n = place.count, shine = fine.attributes.finish, index = fine.index, own = new Int32Array(n);
  const spots = new Map<number, number>(), sum: number[] = [], many: number[] = [];
  for (let i = 0; i < n; i++) {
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
    const v = [0, 1, 2].map(k => index ? index.getX(t + k) : t + k), [a, b, c] = v.map(i => own[i]);
    if (a === b || b === c || a === c) continue;
    const first = Math.min(a, b, c), [p, q, r] = first === a ? [a, b, c] : first === b ? [b, c, a] : [c, a, b], key = (p * 131072 + q) * 131072 + r;
    if (seen.has(key)) continue; // two that now lie on top of one another
    seen.add(key);
    keep.push(...v);
  }
  // Corners that look the same are stored once, which is far less for the graphics chip to work through.
  const normal = fine.attributes.normal, colour = fine.attributes.color, finish = fine.attributes.finish, same = new Map<number, number>(), from: number[] = [];
  const order = keep.map(i => {
    const way = ((Math.round(normal.getX(i) * 5) + 5) * 11 + Math.round(normal.getY(i) * 5) + 5) * 11 + Math.round(normal.getZ(i) * 5) + 5;
    const paint = (colour ? Math.round((colour.getX(i) * 7 + colour.getY(i) * 3 + colour.getZ(i)) * 40) : 0) % 512, feel = (finish ? Math.round(finish.getZ(i) * 20 + finish.getW(i) * 400 + finish.getY(i) * 8) + 64 : 0) % 4096;
    const key = ((own[i] * 1331 + way) * 512 + paint) * 4096 + feel;
    let k = same.get(key);
    if (k === undefined) { same.set(key, k = from.length); from.push(i); }
    return k;
  });
  const g = new T.BufferGeometry();
  for (const [name, a] of Object.entries(fine.attributes)) {
    if (a instanceof T.InstancedBufferAttribute) { g.setAttribute(name, a); continue; } // one for each that stands there, not for each corner
    const size = a.itemSize, list = new (a.array.constructor as Float32ArrayConstructor)(from.length * size);
    from.forEach((i, k) => { for (let m = 0; m < size; m++) list[k * size + m] = name === 'position' ? sum[own[i] * 3 + m] / many[own[i]] : a.array[i * size + m]; });
    g.setAttribute(name, new T.BufferAttribute(list, size, a.normalized));
  }
  g.setIndex(order);
  return g;
}

function copiesOf(fine: T.BufferGeometry, scale: number): T.BufferGeometry[] {
  let all = copies.get(fine);
  if (!all) {
    copies.set(fine, all = [fine, simpler(fine, APART[1] * scale), simpler(fine, APART[2] * scale)]);
    // They are thrown away together, whichever of them is on show at the time.
    let gone = false;
    const drop = () => { if (gone) return; gone = true; for (const g of all!) g.dispose(); gone = false; };
    for (const g of all) g.addEventListener('dispose', drop);
  }
  return all;
}

type Detailed = T.Mesh & { userData: { fine?: T.BufferGeometry; coarse?: number } };
/** Show everything built at one level of detail. */
export function showLevel(scene: T.Object3D, level: Level): void {
  scene.traverseVisible(o => {
    const m = o as Detailed;
    if (!m.isMesh || !(m.material as T.Material).userData?.kit || !(m.userData.fine ?? m.geometry).attributes.position?.count) return; // or its shape is still on the way
    if (!m.userData.fine) { if (!level) return; m.userData.fine = m.geometry; }
    const wanted = level ? copiesOf(m.userData.fine, m.userData.coarse ?? 1)[level] : m.userData.fine;
    if (m.geometry !== wanted) m.geometry = wanted;
  });
}
