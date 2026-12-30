// What thermal fields and frozen springs look like: scorched or icy ground, holes, lava and the stones around them. Their places are in vents.ts, their vapour in air.ts.
import * as T from 'three';
import { LOOK } from './look.ts';
import type { Point } from './maths.ts';
import { groundAt } from './planet.ts';
import { pebbleShapes } from './stones.ts';
import { cragMaterial, groundSlabs, rock } from './surfaces.ts';
import { fields, type Field } from './vents.ts';

const { sin, cos, hypot, ceil, PI } = Math, C = LOOK.field;
const colour = (c: string) => ({ value: new T.Color(c) });
const chance = (i: number, k: number) => { const v = sin(i * 91.7 + k * 217.3) * 24634.6345; return v - Math.floor(v); };
export const fieldTime = { value: 0 };
export const fieldGround = new T.Group();

/** A sheet that lies on the ground, half a step finer than the ground itself. */
function sheetOver(f: Field): T.BufferGeometry {
  const reach = f.radius * 1.25, STEP = 1.25, n = ceil(reach / STEP), at = new Map<string, number>(), places: number[] = [], index: number[] = [];
  const corner = (i: number, j: number) => {
    const key = i + ',' + j;
    if (!at.has(key)) { const x = Math.round(f.x / STEP) * STEP + i * STEP, z = Math.round(f.z / STEP) * STEP + j * STEP; at.set(key, places.length / 3); places.push(x, groundAt(x, z) + 0.03, z); }
    return at.get(key)!;
  };
  for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) if (hypot(i + 0.5, j + 0.5) * STEP < reach) { const a = corner(i, j), b = corner(i, j + 1), c = corner(i + 1, j + 1), d = corner(i + 1, j); index.push(a, b, d, b, c, d); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function groundOf(f: Field): T.MeshStandardMaterial {
  const hot = f.kind === 'thermal', m = new T.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, roughness: hot ? 0.95 : 0.3 });
  m.defines = { ...m.defines, VENTS: f.vents.length, ...(hot && { HOT: '' }), ...(f.lava.length && { LAVA: f.lava.length }) };
  const own = {
    slabs: groundSlabs, rockMap: rock, time: fieldTime, field: { value: new T.Vector3(f.x, f.z, f.radius) }, holes: { value: f.vents.map(v => new T.Vector2(v.x, v.z)) }, pools: { value: f.lava.map(l => new T.Vector3(l.x, l.z, l.r)) },
    burnt: colour(C.burnt), rust: colour(C.rust), crust: colour(C.crust), ice: colour(C.ice), frost: colour(C.frost), deep: colour(C.deep), melt: colour(C.lava), white: colour(C.hottest),
  };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOn = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D slabs, rockMap; uniform float time; uniform vec3 field, burnt, rust, crust, ice, frost, deep, melt, white; uniform vec2 holes[VENTS]; varying vec2 vOn;
        #ifdef LAVA
        uniform vec3 pools[LAVA];
        #endif`)
      .replace('#include <color_fragment>', `
        float wide = texture2D(rockMap, vOn * .031).b, fine = texture2D(rockMap, vOn * .17).b, grit = texture2D(rockMap, vOn * .7).b;
        vec3 slab = texture2D(slabs, vOn * .13).rgb;
        float split = smoothstep(.42, .16, slab.b), out1 = length(vOn - field.xy) / field.z + (wide - .55) * .8 + (fine - .55) * .35;
        float hole = 1e3; for (int i = 0; i < VENTS; i++) hole = min(hole, length(vOn - holes[i]));
        float ragged = hole + (fine - .5) * .7 + (grit - .5) * .25, open = smoothstep(.95, .6, ragged);
        diffuseColor.a = smoothstep(1.08, .62, out1);
        vec3 shine = vec3(0.);
        #ifdef HOT
          vec3 c = mix(burnt, rust, smoothstep(.45, .75, wide * .6 + fine * .4)) * (.45 + 1.1 * slab.b);
          // Salts settle in rings around every hole, and along the cracks.
          float salt = smoothstep(3., 1.3, ragged) * smoothstep(.4, .62, fine + (grit - .5) * .5) + split * smoothstep(.58, .7, wide) * .5;
          c = mix(c, crust * (.6 + .6 * grit), clamp(salt, 0., 1.) * .85);
          diffuseColor.a = max(diffuseColor.a, smoothstep(4.2, 2.2, ragged));
          c *= 1. - .75 * smoothstep(1.7, .9, ragged); // baked black towards the hole
        #else
          vec3 c = mix(ice, frost, smoothstep(.4, .7, fine * .6 + grit * .4)) * (.75 + .4 * slab.b);
          c = mix(c, deep, split * .75);
          diffuseColor.a = max(diffuseColor.a * smoothstep(.36, .5, wide * .5 + fine * .5 + (1. - out1) * .25), smoothstep(3.8, 2., ragged));
        #endif
        #ifdef LAVA
          float shore = 1e3; for (int i = 0; i < LAVA; i++) shore = min(shore, length(vOn - pools[i].xy) - pools[i].z);
          shore += (fine - .55) * 1.5 + (grit - .55) * .4;
          // Dark skin floats on it, torn open and carried along slowly.
          vec2 drift = vec2(time * .011, time * -.007); float bend = texture2D(rockMap, vOn * .06 + drift).b;
          float skin = texture2D(rockMap, vOn * .11 + drift * 2. + bend * .22).b, torn = texture2D(rockMap, vOn * .29 - drift + bend * .3).b;
          float heat = smoothstep(.6, .36, skin * .65 + torn * .35), inside = smoothstep(.25, -.25, shore);
          c = mix(c, burnt * .35, max(inside, smoothstep(1.6, .2, shore) * .85));
          shine += inside * (melt * (.07 + 1.5 * heat) + white * pow(heat, 5.) * 1.1) * (.9 + .1 * sin(time * 1.3 + skin * 20.));
          shine += melt * (split * 1.1 * smoothstep(5., .4, shore) + .22 * exp(-max(shore, 0.) * .55) * (.4 + slab.b)) * (1. - inside);
          diffuseColor.a = max(diffuseColor.a, smoothstep(3., 1., shore));
        #endif
        c = mix(c, vec3(.004), open);
        diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (grit - .5) * .5 + split * .3 + open, .12, 1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec2 lean = (slab.rg - .5) * 1.5 + (texture2D(rockMap, vOn * .35).rg - .5) * .7; normal = normalize(normal + mat3(viewMatrix) * vec3(lean.x, 0., lean.y)); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += shine;');
  };
  m.customProgramCacheKey = () => `field ${hot} ${f.vents.length} ${f.lava.length}`;
  return m;
}
for (const f of fields) {
  const m = new T.Mesh(sheetOver(f), groundOf(f));
  m.receiveShadow = true;
  m.renderOrder = -4; // under roads and tracks
  fieldGround.add(m);
}

/* ---------- Stones and frozen spires ---------- */
type Stone = Point & { size: number; tall: number; sink: number; tint: string; lean: number };
function strew(material: T.Material, shape: T.BufferGeometry, stones: Stone[]): void {
  const mesh = new T.InstancedMesh(shape, material, stones.length), helper = new T.Object3D(), tint = new T.Color();
  stones.forEach((s, i) => {
    helper.position.set(s.x, groundAt(s.x, s.z) - s.sink, s.z);
    helper.rotation.set((chance(i, 1) - 0.5) * s.lean, chance(i, 2) * 2 * PI, (chance(i, 3) - 0.5) * s.lean);
    helper.scale.set(s.size, s.size * s.tall, s.size);
    helper.updateMatrix();
    mesh.setMatrixAt(i, helper.matrix);
    mesh.setColorAt(i, tint.set(s.tint));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  fieldGround.add(mesh);
}
const shapes = pebbleShapes(), iceMaterial = new T.MeshStandardMaterial({ color: '#b5cad5', roughness: 0.14, metalness: 0, emissive: C.frost, emissiveIntensity: 0.1, flatShading: true });
for (const f of fields) {
  const stones: Stone[] = [], spires: Stone[] = [];
  // Low flat stones just around each hole. A collector stands over them.
  for (const v of f.vents) for (let k = 0; k < 11; k++) { const a = k / 11 * 2 * PI + chance(k, v.id) * 0.5, r = 0.95 + chance(k, v.id + 1) * 0.5; stones.push({ x: v.x + sin(a) * r, z: v.z + cos(a) * r, size: 0.16 + chance(k, v.id + 2) * 0.24, tall: 0.75, sink: 0, lean: 1, tint: f.kind === 'thermal' ? C.rimHot : C.rimCold }); }
  // A bank of black, broken rock holds the lava.
  for (const l of f.lava) for (let k = 0; k < 34; k++) {
    const a = k / 34 * 2 * PI + chance(k, l.r) * 0.2, r = l.r + 0.25 + chance(k, l.x) * 0.9, x = l.x + sin(a) * r, z = l.z + cos(a) * r;
    if (!f.lava.some(o => o !== l && hypot(o.x - x, o.z - z) < o.r)) stones.push({ x, z, size: 0.34 + chance(k, l.z) ** 2 * 0.95, tall: 0.8, sink: 0.08, lean: 1.4, tint: C.bank });
  }
  if (f.kind === 'ice') for (let k = 0, made = 0; k < 90 && made < 9; k++) {
    const a = chance(k, f.id + 5) * 2 * PI, r = f.radius * (0.15 + chance(k, f.id + 6) * 0.8), x = f.x + sin(a) * r, z = f.z + cos(a) * r;
    if (f.vents.some(v => hypot(v.x - x, v.z - z) < 5)) continue;
    made++;
    for (let i = 0; i < 6; i++) { const q = i ? 0.4 + chance(i, k) * 0.6 : 0, b = i * 1.1 + k; spires.push({ x: x + sin(b) * q, z: z + cos(b) * q, size: (i ? 0.24 : 0.42) + chance(i, k + 1) * 0.12, tall: 2.6 + chance(i, k + 2) * 2.4, sink: 0.05, lean: 0.35, tint: '#ffffff' }); }
  }
  strew(cragMaterial, shapes[1], stones);
  if (spires.length) strew(iceMaterial, shapes[0], spires);
}
