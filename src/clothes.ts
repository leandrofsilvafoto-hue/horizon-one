// The suit and the armour people wear. The shapes start from a real human body: the fabric is worked out as cloth hanging on it, and everything hard is fitted over that.
// They are made by the scripts in tools/people and arrive as files: two meshes, near and far, and two pictures for each set.
import * as T from 'three';
import type { ArmourSlot, SetId } from './gear.ts';
import { LOOK } from './look.ts';
import bulwarkFile from './scans/people/bulwark.bin?url';
import bulwarkPaint from './scans/people/bulwark-paint.jpg?url';
import bulwarkRelief from './scans/people/bulwark-relief.jpg?url';
import guardFile from './scans/people/guard.bin?url';
import guardPaint from './scans/people/guard-paint.jpg?url';
import guardRelief from './scans/people/guard-relief.jpg?url';
import meridianFile from './scans/people/meridian.bin?url';
import meridianPaint from './scans/people/meridian-paint.jpg?url';
import meridianRelief from './scans/people/meridian-relief.jpg?url';
import suitFile from './scans/people/suit.bin?url';
import suitPaint from './scans/people/suit-paint.jpg?url';
import suitRelief from './scans/people/suit-relief.jpg?url';
import { also, image } from './surfaces.ts';

export type Cloth = 'suit' | SetId;
/** What the parts of a mesh belong to. Armour for a place takes off what the plain suit has there. */
const SLOTS: (ArmourSlot | null)[] = [null, 'head', 'chest', 'arms', 'legs'];
/** In the order of MAT in tools/people/kit.py: metal, roughness, and how strongly it shines by itself. */
const FINISH: [metal: number, rough: number, glow: number][] = [[0.05, 0.42, 0], [0, 0.72, 0], [0.9, 0.34, 0], [0.35, 0.5, 0], [1, 0.05, 0], [0, 0.5, 3.4], [0, 0.3, 0.9], [0, 0.9, 0], [0.8, 0.26, 0], [1, 0.07, 0], [0.25, 0.42, 0], [0.6, 0.4, 0]];
const FILES: Record<Cloth, [file: string, relief: string, paint: string]> = {
  suit: [suitFile, suitRelief, suitPaint], guard: [guardFile, guardRelief, guardPaint], bulwark: [bulwarkFile, bulwarkRelief, bulwarkPaint], meridian: [meridianFile, meridianRelief, meridianPaint],
};

type Mesh = { attributes: [name: string, a: T.BufferAttribute][]; index: Uint16Array; starts: number[] };
type Wardrobe = { meshes: Mesh[] | null; waiting: (() => void)[]; material: T.Material };

/** Each list is kept as steps from one number to the next, low halves first, which packs far smaller. */
function unpack(file: ArrayBuffer): Mesh[] {
  const bytes = new Uint8Array(file), numbers = new DataView(file);
  let from = 0;
  return [0, 1].map(() => {
    const n = numbers.getUint32(from, true), corners = numbers.getUint32(from + 4, true), starts = [0];
    for (let k = 0; k < 5; k++) starts.push(starts[k] + numbers.getUint32(from + 8 + k * 4, true));
    const low = [0, 1, 2].map(k => numbers.getFloat32(from + 28 + k * 4, true)), size = numbers.getFloat32(from + 40, true) / 16383;
    from += 44;
    const pairs = (many: number) => { const at = from; from += many * 2; return (i: number) => bytes[at + i] | bytes[at + many + i] << 8; };
    const steps = (to: Float32Array, wide: number, k: number, scale: number, add: number) => { const read = pairs(n); for (let i = 0, sum = 0; i < n; i++) { const s = read(i); sum += s >> 1 ^ -(s & 1); to[i * wide + k] = sum * scale + add; } };
    const turned = <A extends Int8Array | Uint8Array>(list: A, wide: number, to: A): A => { for (let k = 0; k < wide; k++) for (let i = 0; i < n; i++) to[i * wide + k] = list[k * n + i]; return to; };
    const take = (many: number) => bytes.subarray(from, from += many);
    const place = new Float32Array(n * 3), uv = new Float32Array(n * 2), finish = new Float32Array(n * 3), index = new Uint16Array(corners);
    for (let k = 0; k < 3; k++) steps(place, 3, k, size, low[k]);
    for (let k = 0; k < 2; k++) steps(uv, 2, k, 1 / 16383, 0);
    const normal = turned(new Int8Array(take(n * 3).slice().buffer), 3, new Int8Array(n * 3)), what = take(n), bones = turned(take(n * 4), 4, new Uint8Array(n * 4)), weights = turned(take(n * 4), 4, new Uint8Array(n * 4));
    for (let i = 0; i < n; i++) finish.set(FINISH[what[i]], i * 3);
    const back = pairs(corners);
    for (let i = 0, next = 0; i < corners; i++) { const b = back(i); index[i] = next - b; if (!b) next++; }
    return { index, starts, attributes: [['position', new T.BufferAttribute(place, 3)], ['normal', new T.BufferAttribute(normal, 3, true)], ['uv', new T.BufferAttribute(uv, 2)], ['finish', new T.BufferAttribute(finish, 3)], ['skinIndex', new T.BufferAttribute(bones, 4)], ['skinWeight', new T.BufferAttribute(weights, 4, true)]] };
  });
}

/** Fabric, plate and glass in one. The relief picture holds the lean of the surface in red and green, and how much daylight reaches it in blue. */
function material(relief: { value: T.Texture }, paint: { value: T.Texture }): T.Material {
  const m = new T.MeshStandardMaterial();
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { relief, paint, settled: { value: new T.Color(LOOK.ground.mid) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 finish; varying vec3 vFinish; varying vec2 vSheet; varying float vTall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish; vSheet = uv; vTall = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D relief, paint; uniform vec3 settled; varying vec3 vFinish; varying vec2 vSheet; varying float vTall;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 bent = texture2D(relief, vSheet).rgb, dyed = texture2D(paint, vSheet).rgb; float open = bent.b;
        dyed = mix(dyed / 12.92, pow((dyed + .055) / 1.055, vec3(2.4)), step(.04045, dyed));
        // Dust from walking, and grime where the folds are deep.
        float dusty = smoothstep(.5, 0., vTall) * (.5 - .32 * open) * (1. - step(.01, vFinish.z));
        diffuseColor.rgb = mix(dyed * mix(1., open, .55), settled, dusty);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vFinish.y + dusty * .4, .05, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.x * (1. - dusty);')
      .replace('#include <normal_fragment_maps>', `
        vec3 stepX = cross(dFdy(-vViewPosition), normal), stepY = cross(normal, dFdx(-vViewPosition)); vec2 across = dFdx(vSheet), down = dFdy(vSheet);
        vec3 alongU = stepX * across.x + stepY * down.x, alongV = stepX * across.y + stepY * down.y;
        float most = max(dot(alongU, alongU), dot(alongV, alongV)); vec2 lean = bent.rg * 2. - 1.;
        if (most > 0.) normal = normalize((alongU * lean.x + alongV * lean.y) * inversesqrt(most) * faceDirection + normal * sqrt(max(.05, 1. - dot(lean, lean))));`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= open;
        reflectedLight.indirectSpecular *= mix(open, 1., vFinish.x * .4);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += dyed * vFinish.z;');
  };
  return m;
}

const wardrobes = new Map<Cloth, Wardrobe>();
/** The plain suit arrives with the pictures at the start. Armour is fetched when somebody first wears it, or looks at it. */
function wardrobe(cloth: Cloth): Wardrobe {
  let w = wardrobes.get(cloth);
  if (w) return w;
  const [file, relief, paint] = FILES[cloth];
  wardrobes.set(cloth, w = { meshes: null, waiting: [], material: material({ value: image(relief) }, { value: image(paint, 170) }) });
  const mine = w;
  also(fetch(file).then(r => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).then(f => { mine.meshes = unpack(f); mine.waiting.forEach(go => go()); mine.waiting.length = 0; }));
  return w;
}
wardrobe('suit');

const shapes = new Map<string, T.BufferGeometry>();
/** Part of a set as one shape, near (0) or far (1). Empty until its file is here. Shared by everybody who wears it. */
function shape(cloth: Cloth, level: 0 | 1, wants: (slot: ArmourSlot | null) => boolean): T.BufferGeometry {
  const key = [cloth, level, ...SLOTS.map(wants)].join();
  let g = shapes.get(key);
  if (g) return g;
  shapes.set(key, g = new T.BufferGeometry());
  for (const [name, size] of [['position', 3], ['skinIndex', 4], ['skinWeight', 4]] as const) g.setAttribute(name, new T.BufferAttribute(name === 'skinIndex' ? new Uint8Array() : new Float32Array(), size));
  const w = wardrobe(cloth), mine = g, fill = () => {
    const { attributes, index, starts } = w.meshes![level], parts = SLOTS.flatMap((slot, i) => wants(slot) ? [index.subarray(starts[i], starts[i + 1])] : []), all = new Uint16Array(parts.reduce((n, p) => n + p.length, 0));
    let to = 0;
    for (const p of parts) { all.set(p, to); to += p.length; }
    for (const [name, a] of attributes) mine.setAttribute(name, a);
    mine.setIndex(new T.BufferAttribute(all, 1));
  };
  if (w.meshes) fill(); else w.waiting.push(fill);
  return g;
}
/** The plain suit, without what is taken off for armour. */
export const suitShape = (level: 0 | 1, off: ReadonlySet<ArmourSlot>) => shape('suit', level, slot => !slot || !off.has(slot));
/** One piece of a set. */
export const pieceShape = (set: SetId, slot: ArmourSlot, level: 0 | 1) => shape(set, level, s => s === slot);
export const clothMaterial = (cloth: Cloth): T.Material => wardrobe(cloth).material;
