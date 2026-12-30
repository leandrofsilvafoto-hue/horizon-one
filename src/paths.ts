// Trodden paths that wind from building to building, with small lamps along them. Only for show.
import * as T from 'three';
import { BLD } from './data.ts';
import { LOOK } from './look.ts';
import { lerp } from './maths.ts';
import { limbShape, lit, model, turned } from './models.ts';
import { groundAt } from './planet.ts';
import type { Building } from './state.ts';
import { kitMaterial } from './surfaces.ts';
import { scene } from './world.ts';

const { hypot, max, min, round } = Math;
type Stop = { x: number; z: number; r: number };
const floor = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
floor.receiveShadow = true;
floor.frustumCulled = false;
const post = model([turned([[0, 0], [0.13, 0], [0.09, 0.09], [0.05, 0.14], [0.05, 0.5], [0, 0.5]], 12, LOOK.model.dark), lit(limbShape(0.075, 0.09, LOOK.path.lamp, 0, 0.58, 0), 4)]).solid;
let lamps: T.InstancedMesh | null = null;
scene.add(floor);

/** Join every stop to the nearest one already joined, starting from the ship. */
function links(stops: Stop[]): [Stop, Stop][] {
  const joined = [stops[0]], rest = stops.slice(1), found: [Stop, Stop][] = [];
  while (rest.length) {
    let best = Infinity, a = joined[0], b = 0;
    for (const j of joined) rest.forEach((s, i) => { const d = hypot(s.x - j.x, s.z - j.z) - s.r - j.r; if (d < best) { best = d; a = j; b = i; } });
    const [next] = rest.splice(b, 1);
    joined.push(next);
    if (best < 45) found.push([a, next]);
  }
  return found;
}

export function showPaths(all: Building[]): void {
  const places: number[] = [], colours: number[] = [], index: number[] = [], posts: [number, number][] = [], pale = new T.Color(LOOK.path.floor), track = new T.Color(LOOK.path.track);
  const stops = [{ x: 0, z: 0, r: 5 }, ...all.filter(b => b.built >= 1).map(b => ({ x: b.x, z: b.z, r: BLD[b.kind].radius * 0.8 }))];
  // Across the path: where, how solid, and whether a wheel has passed there.
  const ACROSS: [number, number, number][] = [[-1.7, 0, 0], [-1.15, 0.5, 0], [-0.75, 0.62, 1], [-0.35, 0.6, 0], [0.35, 0.6, 0], [0.75, 0.62, 1], [1.15, 0.5, 0], [1.7, 0, 0]];
  links(stops).forEach(([a, b], n) => {
    const dx = b.x - a.x, dz = b.z - a.z, long = hypot(dx, dz), ux = dx / long, uz = dz / long, bend = (n % 2 ? 1 : -1) * min(5, long * 0.17), from = a.r / long, to = 1 - b.r / long;
    if (to - from < 0.04) return;
    const at = (t: number) => { const s = 4 * t * (1 - t) * bend; return [a.x + dx * t - uz * s, a.z + dz * t + ux * s]; };
    const steps = max(4, round(long / 1.3));
    for (let i = 0; i <= steps; i++) {
      const t = lerp(from, to, i / steps), [x, z] = at(t), [x2, z2] = at(t + 0.01), l = hypot(x2 - x, z2 - z), nx = -(z2 - z) / l, nz = (x2 - x) / l, first = places.length / 3, end = min(1, min(i, steps - i) / 1.5 + 0.25);
      ACROSS.forEach(([w, solid, worn], k) => {
        const px = x + nx * w, pz = z + nz * w, c = worn ? track : pale;
        places.push(px, groundAt(px, pz) + 0.03, pz);
        colours.push(c.r, c.g, c.b, solid * end);
        if (i < steps && k < ACROSS.length - 1) index.push(first + k, first + k + 1, first + k + ACROSS.length, first + k + 1, first + k + 1 + ACROSS.length, first + k + ACROSS.length);
      });
      if (i % 4 === 2 && i < steps - 1) { const s = i % 8 === 2 ? 1.75 : -1.75, px = x + nx * s, pz = z + nz * s; if (stops.every(o => hypot(o.x - px, o.z - pz) > o.r * 1.25 + 0.4)) posts.push([px, pz]); }
    }
  });
  floor.geometry.dispose();
  const g = floor.geometry = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  if (lamps) { scene.remove(lamps); lamps.dispose(); lamps = null; }
  if (!posts.length) return;
  lamps = new T.InstancedMesh(post, kitMaterial, posts.length);
  lamps.frustumCulled = false;
  const m = new T.Matrix4();
  posts.forEach(([x, z], i) => lamps!.setMatrixAt(i, m.makeTranslation(x, groundAt(x, z), z)));
  scene.add(lamps);
}
