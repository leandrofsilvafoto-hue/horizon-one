// The rover. Its shapes are modelled in Blender by tools/blender/rover.py and arrive as a file; colours, finishes and lettering are given here.
import * as T from 'three';
import { LOOK } from './look.ts';
import { decal, decalMaterial, type Finish } from './models.ts';
import shapesFile from './scans/rover.bin?url';
import { also, kitMaterial } from './surfaces.ts';

const C = LOOK.model, { PI, abs } = Math;
/** Paints in the order of PAINTS in rover.py. The last number of a finish is how strongly it shines. Seams are modelled, so painted panelling is faint. */
const PAINTS: [colour: string, finish: Finish][] = [
  [C.hull, [0.1, 0.36, 2.3, 0]], [LOOK.ship.pale, [0.15, 0.42, 2.45, 0]], [C.dark, [0.5, 0.5, 2.2, 0]], [C.band, [0.45, 0.42, 2.25, 0]], [C.frame, [0.75, 0.4, 0, 0]], [C.metal, [0.95, 0.28, 0, 0]],
  [LOOK.accent, [0.1, 0.4, 0, 0]], [C.solarCell, [0.9, 0.06, 0, 0]], [C.lamp, [0, 0.5, 0, 5]], [C.lamp, [0, 0.5, 0, 3]], [C.signal, [0, 0.5, 0, 4]], [C.tyre, [0, 0.88, 0, 0]],
  [C.drill, [1, 0.3, 0, 0]], [LOOK.ship.gold, [1, 0.26, 0, 0]], [C.cloth, [0, 0.85, 0, 0]], [C.screen, [0, 0.3, 0, 1]],
];

type Name = 'body' | 'wheel' | 'arm' | 'rack';
const NAMES: Name[] = ['body', 'wheel', 'arm', 'rack'];
/** Every rover shares these. They are empty until the file is here. */
const shapes = Object.fromEntries(NAMES.map(n => [n, new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([], 3))])) as Record<Name, T.BufferGeometry>;

function unpack(file: ArrayBuffer): void {
  const bytes = new Uint8Array(file), numbers = new DataView(file), colour = new T.Color();
  let at = 0;
  const pairs = (n: number) => { const from = at; at += n * 2; return (i: number) => bytes[from + i] | bytes[from + n + i] << 8; };
  for (const name of NAMES) {
    const n = numbers.getUint32(at, true), corners = numbers.getUint32(at + 4, true);
    at += 8;
    const steps = pairs(n * 3), back = pairs(corners), ways = new Int8Array(file, at, n * 3), paints = bytes.subarray(at += n * 3, at + n), shade = bytes.subarray(at += n, at += n);
    const place = new Float32Array(n * 3), normal = new Float32Array(n * 3), paint = new Float32Array(n * 3), finish = new Float32Array(n * 4), panel = new Float32Array(n * 2), index = new Uint16Array(corners);
    for (let k = 0; k < 3; k++) for (let i = 0, sum = 0; i < n; i++) { const s = steps(k * n + i); place[i * 3 + k] = (sum += s >> 1 ^ -(s & 1)) / 1000; normal[i * 3 + k] = ways[k * n + i] / 40; }
    for (let i = 0, next = 0; i < corners; i++) { const b = back(i); index[i] = next - b; if (!b) next++; }
    for (let i = 0; i < n; i++) {
      const [c, f] = PAINTS[paints[i]], open = f[3] ? 1 : 0.22 + 0.84 * (shade[i] / 60) ** 0.8, x = i * 3, nx = abs(normal[x]), ny = abs(normal[x + 1]), nz = abs(normal[x + 2]);
      colour.set(c).multiplyScalar(open).toArray(paint, x);
      finish.set(f, i * 4);
      panel.set(nx > ny && nx > nz ? [place[x + 2], place[x + 1]] : ny > nz ? [place[x], place[x + 2]] : [place[x], place[x + 1]], i * 2);
    }
    const g = shapes[name];
    for (const [key, list, size] of [['position', place, 3], ['normal', normal, 3], ['color', paint, 3], ['finish', finish, 4], ['panel', panel, 2]] as const) g.setAttribute(key, new T.BufferAttribute(list, size));
    g.setIndex(new T.BufferAttribute(index, 1));
    g.computeBoundingSphere();
  }
}
also(fetch(shapesFile).then(r => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).then(unpack));

const solid = (name: Name): T.Mesh => {
  const m = new T.Mesh(shapes[name], kitMaterial);
  m.castShadow = m.receiveShadow = true;
  return m;
};
export type RoverMesh = { group: T.Group; body: T.Group; wheels: T.Mesh[]; arm: T.Mesh; rack: T.Mesh };
export function makeRover(): RoverMesh {
  const group = new T.Group(), body = new T.Group(), arm = solid('arm'), rack = solid('rack');
  const words = [
    ...[-1, 1].flatMap(s => [
      decal('@HELIX', 0.62, 0.16, [s * 1.256, 2.03, -1.48], 0, s * PI / 2, C.dark), decal('07', 0.34, 0.24, [s * 1.236, 2.02, -2.72], 0, s * PI / 2, C.dark),
      decal('PRESSURISED\nCABIN', 0.34, 0.1, [s * 1.274, 1.72, 1.55], 0, s * PI / 2, C.dark),
    ]),
    decal('@', 0.3, 0.3, [-0.33, 3.262, 1.52], -PI / 2, 0, C.hull), decal('07', 0.42, 0.3, [0.42, 3.262, 1.62], -PI / 2, 0, C.hull),
  ];
  body.add(solid('body'), ...words.map(d => new T.Mesh(d.shape, decalMaterial(d))), arm, rack); // stage.ts counts on the arm and rack being last
  group.add(body);
  const wheels: T.Mesh[] = [];
  for (const x of [-1.45, 1.45]) for (const z of [-2, 0, 2]) {
    const w = solid('wheel');
    w.position.set(x, 0.74, z);
    w.rotation.order = 'YXZ'; // steer, then roll
    group.add(w);
    wheels.push(w);
  }
  group.rotation.order = 'YXZ';
  return { group, body, wheels, arm, rack };
}
