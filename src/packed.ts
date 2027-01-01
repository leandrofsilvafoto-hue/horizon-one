// Reads the models that the scripts in tools/blender write, see kit.py there.
import * as T from 'three';
import type { Finish } from './models.ts';
import { also } from './surfaces.ts';

const { abs } = Math;
/** The last number of a finish is how strongly it shines. */
export type Paint = [colour: string, finish: Finish];

/** Fill shapes from a file, one for each name, in the order its script wrote them. paints: in the order of the script's own list. */
function unpack(file: ArrayBuffer, names: readonly string[], paintList: readonly Paint[], shapes: Record<string, T.BufferGeometry>, coats: Record<string, readonly Paint[]>): void {
  const bytes = new Uint8Array(file), numbers = new DataView(file), colour = new T.Color();
  let at = 0;
  const pairs = (n: number) => { const from = at; at += n * 2; return (i: number) => bytes[from + i] | bytes[from + n + i] << 8; };
  for (const name of names) {
    const n = numbers.getUint32(at, true), corners = numbers.getUint32(at + 4, true);
    at += 8;
    const steps = pairs(n * 3), back = pairs(corners), ways = new Int8Array(file, at, n * 3), paints = bytes.subarray(at += n * 3, at + n), shade = bytes.subarray(at += n, at += n);
    const place = new Float32Array(n * 3), normal = new Float32Array(n * 3), paint = new Float32Array(n * 3), finish = new Float32Array(n * 4), panel = new Float32Array(n * 2), index = new Uint16Array(corners);
    for (let k = 0; k < 3; k++) for (let i = 0, sum = 0; i < n; i++) { const s = steps(k * n + i); place[i * 3 + k] = (sum += s >> 1 ^ -(s & 1)) / 1000; normal[i * 3 + k] = ways[k * n + i] / 40; }
    for (let i = 0, next = 0; i < corners; i++) { const b = back(i); index[i] = next - b; if (!b) next++; }
    for (let i = 0; i < n; i++) {
      const [c, f] = paintList[paints[i]], open = f[3] ? 1 : 0.22 + 0.84 * (shade[i] / 60) ** 0.8, x = i * 3, nx = abs(normal[x]), ny = abs(normal[x + 1]), nz = abs(normal[x + 2]);
      colour.set(c).multiplyScalar(open).toArray(paint, x);
      finish.set(f, i * 4);
      panel.set(nx > ny && nx > nz ? [place[x + 2], place[x + 1]] : ny > nz ? [place[x], place[x + 2]] : [place[x], place[x + 1]], i * 2);
    }
    const g = shapes[name];
    for (const [key, list, size] of [['position', place, 3], ['normal', normal, 3], ['color', paint, 3], ['finish', finish, 4], ['panel', panel, 2]] as const) g.setAttribute(key, new T.BufferAttribute(list, size));
    g.setIndex(new T.BufferAttribute(index, 1));
    g.computeBoundingSphere();
    for (const [mark, list] of Object.entries(coats)) {
      const other = shapes[name + mark];
      if (!other) continue;
      const tint = new Float32Array(n * 3), shine = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { const [c, f] = list[paints[i]]; colour.set(c).multiplyScalar(f[3] ? 1 : 0.22 + 0.84 * (shade[i] / 60) ** 0.8).toArray(tint, i * 3); shine.set(f, i * 4); }
      for (const key of ['position', 'normal', 'panel']) other.setAttribute(key, g.getAttribute(key));
      other.setAttribute('color', new T.BufferAttribute(tint, 3)); other.setAttribute('finish', new T.BufferAttribute(shine, 4));
      other.setIndex(g.index); other.boundingSphere = g.boundingSphere;
    }
  }
}
/** Shapes that are empty until their file is here. coats: other colours for some of them, which are then there as well under their name with the mark behind it. */
export function packed(address: string, names: readonly string[], paints: readonly Paint[], coats: Record<string, readonly Paint[]> = {}, coated: (name: string) => boolean = () => true): Record<string, T.BufferGeometry> {
  const shapes = Object.fromEntries([...names, ...names.filter(coated).flatMap(n => Object.keys(coats).map(k => n + k))].map(n => [n, new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([], 3))]));
  also(fetch(address).then(r => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).then(f => unpack(f, names, paints, shapes, coats)));
  return shapes;
}
