// What things are made of: rock, painted hull, glass, light.
import * as T from 'three';
import { LOOK } from './look.ts';
import { ROUND } from './maths.ts';
import { FALL } from './round.ts';
import cragSheet from './scans/crag.jpg';
import closeSheet from './scans/ground-close.jpg';
import slabSheet from './scans/ground-slabs.jpg';
import wideSheet from './scans/ground-wide.jpg';
import hullSheet from './scans/hull.jpg';

/* ---------- Mist that lies in the hollows ---------- */
// Everything on the planet falls away with distance, so the horizon is round. Shadows are worked out on the flat map: their pass has no fog.
// A scene with FogExp2, such as space, has neither fog nor bend.
const ON_PLANET = '#if defined(USE_FOG) && !defined(FOG_EXP2)';
T.ShaderChunk.project_vertex = T.ShaderChunk.project_vertex.replace('gl_Position =', `float fallen = 0.;
${ON_PLANET}
  vec3 skyward = viewMatrix[1].xyz, level = mvPosition.xyz - skyward * dot(mvPosition.xyz, skyward);
  fallen = dot(level, level) * ${FALL.toFixed(9)}; mvPosition.xyz -= skyward * fallen;
#endif
gl_Position =`);
T.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying float vFogHigh;\n#endif';
T.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = -mvPosition.z; vFogHigh = dot(viewMatrix[1].xyz, mvPosition.xyz) + cameraPosition.y + fallen;\n#endif';
T.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; varying float vFogHigh; uniform float fogNear; uniform float fogFar;\n#endif';
T.ShaderChunk.fog_fragment = `${ON_PLANET}
  float far = 1. - exp(-pow(max(vFogDepth - fogNear, 0.) / (fogFar - fogNear), 1.15) * 1.5) * (.88 - .22 * smoothstep(8., 80., vFogHigh)); // hills fade back one behind the other
  float mist = exp(-max(vFogHigh + 7., 0.) * .13) * (1. - exp(-max(vFogDepth - 14., 0.) * .012)) * .6;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, max(far, mist));
#endif`;

/* ---------- Patterns ---------- */
let seed = 9;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function finish(texture: T.Texture): T.Texture {
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Broken rock: slope in red and green, height in blue, fine speckle in alpha. Repeats without a seam. */
function rockPattern(): T.Texture {
  const N = 512, h = new Float32Array(N * N);
  let strength = 1;
  for (let cells = 6; cells <= 192; cells *= 2, strength *= 0.52) {
    const grid = Float32Array.from({ length: cells * cells }, random);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N * cells, v = y / N * cells, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
      const s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), i1 = (i + 1) % cells, j1 = (j + 1) % cells;
      const n = (grid[j * cells + i] * (1 - s) + grid[j * cells + i1] * s) * (1 - t) + (grid[j1 * cells + i] * (1 - s) + grid[j1 * cells + i1] * s) * t;
      h[y * N + x] += strength * (cells < 40 ? 1 - Math.abs(n * 2 - 1) : n); // ridges when large, grit when small
    }
  }
  let low = Infinity, high = -Infinity;
  for (const v of h) { low = Math.min(low, v); high = Math.max(high, v); }
  const data = new Uint8Array(N * N * 4), at = (x: number, y: number) => (h[((y + N) % N) * N + (x + N) % N] - low) / (high - low);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const q = (y * N + x) * 4;
    data[q] = Math.max(0, Math.min(255, 128 + (at(x + 1, y) - at(x - 1, y)) * 900));
    data[q + 1] = Math.max(0, Math.min(255, 128 + (at(x, y + 1) - at(x, y - 1)) * 900));
    data[q + 2] = at(x, y) * 255;
    data[q + 3] = random() * 255;
  }
  return finish(new T.DataTexture(data, N, N));
}

/* Scanned moon ground and rocks, and hull panels. Where each came from is in CREDITS.md.
   ground and hull files: slope in red and green, shade in blue. */
const loader = new T.TextureLoader(), loading: Promise<unknown>[] = [];
let arrived = 0;
/** Four pictures at a time: a browser may allow only six downloads from one place, and the lettering must not wait behind them. */
let busy = 0;
const queue: (() => void)[] = [];
async function inTurn<R>(fetchIt: () => Promise<R>): Promise<R> {
  if (busy >= 4) await new Promise<void>(go => queue.push(go)); else busy++;
  try { return await fetchIt(); } finally { const next = queue.shift(); if (next) next(); else busy--; }
}
export function image(address: string, grey = 128): T.Texture {
  const texture = finish(new T.Texture(plain(grey)));
  loading.push(inTurn(() => loader.loadAsync(address)).then(t => { texture.dispose(); texture.image = t.image; texture.needsUpdate = true; arrived++; }));
  return texture;
}
/** Something else that arrives with the pictures. */
export function also(what: Promise<unknown>): void { loading.push(what.then(() => { arrived++; })); }
/** One flat grey point, used until the real picture is here. */
function plain(grey: number): HTMLCanvasElement {
  const sheet = document.createElement('canvas'), c = sheet.getContext('2d')!;
  sheet.width = sheet.height = 1;
  c.fillStyle = `rgb(${grey} ${grey} ${grey})`;
  c.fillRect(0, 0, 1, 1);
  return sheet;
}
export const rock = { value: rockPattern() }, plates = { value: image(hullSheet) }, groundWide = { value: image(wideSheet) }, groundClose = { value: image(closeSheet) }, groundSlabs = { value: image(slabSheet) }, crag = { value: image(cragSheet) };
/** The wide ground scan, for other shaders. */
export const groundScan = groundWide;
/** Resolves when every image is in memory, or could not be fetched. They are megabytes, so nothing may wait long for this: until then the ground is plain. */
export const surfacesReady = Promise.resolve().then(() => Promise.allSettled(loading)); // a moment later, so that other files can add theirs first
export const surfacesLeft = () => loading.length - arrived;

/* ---------- Materials ---------- */
/** Ground: vertex colour, with scanned moon ground laid over it at three sizes so the repeats never line up. */
export const rockMaterial = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 });
/** The room you are in, cut out of the ground, so a slope never comes up through its floor. room: middle and which way it faces. edge: left, right, back, front, or the radius of a round one with -1 after it. */
export const cut = { room: { value: new T.Vector4() }, edge: { value: new T.Vector4() } };
rockMaterial.onBeforeCompile = s => {
  Object.assign(s.uniforms, { rockMap: rock, groundWide, groundClose, groundSlabs, cutRoom: cut.room, cutEdge: cut.edge });
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace, vUp;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = normal; vPlace = (modelMatrix * vec4(position, 1.)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n#define LAP(n) (n / ${ROUND}.)\nuniform sampler2D rockMap, groundWide, groundClose, groundSlabs; varying vec3 vPlace, vUp;
      #ifdef CUT
      uniform vec4 cutRoom, cutEdge;
      #endif
      // Old craters, one to a square. Gives how the ground leans in xy, and how bright it is in z. After that many squares they come out the same again.
      vec3 crater(vec2 p, float many, float size, float deep, float chance) {
        vec2 id = floor(p / size), spot = fract(p / size); id -= many * floor((id + many * .5) / many);
        vec3 r = fract(sin(vec3(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)), dot(id, vec2(419.2, 371.9)))) * 43758.5453);
        float wide = .13 + .23 * r.z * r.z; vec2 off = spot - (wide * 1.35 + (1. - wide * 2.7) * r.xy); float d = length(off) / wide;
        if (r.x + r.y > chance * 2. || d > 1.9) return vec3(0.);
        float rim = exp(-(d - 1.02) * (d - 1.02) * 30.25), slope = d < 1. ? smoothstep(.15, .85, d) * (1. - smoothstep(.82, 1.05, d)) : -exp(-(d - 1.) * 5.) * .55 * smoothstep(.98, 1.14, d);
        return vec3(-off / max(length(off), 1e-4) * slope * deep, rim * .5 - .3 * (1. - smoothstep(.5, .95, d)));
      }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      #ifdef CUT
      vec2 off = vPlace.xz - cutRoom.xy, cq = vec2(off.x * cutRoom.w - off.y * cutRoom.z, off.x * cutRoom.z + off.y * cutRoom.w);
      if (cutEdge.y < 0. ? length(cq) < cutEdge.x : cq.x > cutEdge.x && cq.x < cutEdge.y && cq.y > cutEdge.z && cq.y < cutEdge.w) discard;
      #endif
      // Every scale is a whole number of repeats in one lap of the planet (for turned, a multiple of 5), so that nothing jumps where the map joins up.
      vec2 ground2 = vPlace.xz, warp = (texture2D(rockMap, ground2 * LAP(31.)).rg - .5) * 5.; float open2 = smoothstep(44., 62., length(ground2)) * smoothstep(22., 48., distance(ground2, vec2(62., 120.)));
      vec3 pits = crater(ground2 + warp, 51., ${ROUND / 51}, .9, .6) * open2 + crater(ground2.yx * 1.03 + warp * .5 + 9., 130., ${ROUND * 1.03 / 130}, .95, .55) * smoothstep(30., 46., length(ground2)) * smoothstep(8., 26., distance(ground2, vec2(62., 120.))) + crater(ground2 + ground2.yx * vec2(.4, -.4) + warp * .25, 74., ${ROUND / 370}, .6, .3) * .7;
      vec2 flatOn = vPlace.xz, turned = vec2(flatOn.x * .8 - flatOn.y * .6, flatOn.x * .6 + flatOn.y * .8);
      vec3 far3 = texture2D(groundWide, turned * LAP(35.) + .3).rgb, mid3 = texture2D(groundWide, flatOn * LAP(125.)).rgb, cliff3 = texture2D(groundWide, (abs(vUp.x) > abs(vUp.z) ? vPlace.zy : vPlace.xy) * LAP(50.)).rgb, near3 = texture2D(groundClose, turned * LAP(455.)).rgb;
      float swell = smoothstep(.25, .8, texture2D(rockMap, flatOn.yx * LAP(50.) + .37).b);
      float sheer = smoothstep(.12, .45, 1. - vUp.y); mid3 = mix(mid3, cliff3, sheer);
      // Here and there the dust has blown off a bed of cracked slabs.
      vec3 slab3 = texture2D(groundSlabs, turned * LAP(285.)).rgb; float bare = smoothstep(.0, .16, texture2D(rockMap, ground2 * LAP(17.) + .61).b - .6 + (slab3.b - .5) * .3) * (1. - sheer);
      mid3 = mix(mid3, vec3((slab3.rg - .5) * 1.5 + .5, slab3.b * 1.15 - .04), bare); pits *= 1. - bare * .8;
      float nearby = 1. - smoothstep(14., 60., vFogDepth);
      diffuseColor.rgb *= (.5 + far3.b) * (.45 + 1.1 * mid3.b) * (.65 + .7 * swell) * mix(1., .4 + 1.2 * near3.b, nearby) * (1. + pits.z * (1. - sheer));`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(1. - .4 * swell * mid3.b, .5, 1.);')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec2 a3 = (far3.rg - .5) * 1.6, b3 = (near3.rg - .5) * 2.2 * nearby;
      vec2 lean = (mid3.rg - .5) * 2.4 * (1. - .6 * smoothstep(60., 220., vFogDepth)) + vec2(a3.x * .8 + a3.y * .6, a3.y * .8 - a3.x * .6) + vec2(b3.x * .8 + b3.y * .6, b3.y * .8 - b3.x * .6);
      normal = normalize(normal + mat3(viewMatrix) * vec3(lean.x + pits.x, 0., lean.y + pits.y) * (1. - sheer) + mat3(viewMatrix) * ((abs(vUp.x) > abs(vUp.z) ? vec3(0., cliff3.g - .5, cliff3.r - .5) : vec3(cliff3.rg - .5, 0.)) * 3.2 * sheer));`);
};
/** The same ground with the cut. Only used around the room you are in, since leaving parts out slows an iPad down. */
export const cutMaterial = rockMaterial.clone();
cutMaterial.onBeforeCompile = rockMaterial.onBeforeCompile;
cutMaterial.defines = { ...cutMaterial.defines, CUT: '' };

/** How strongly minerals shine by themselves. More of it down in the dark of a mine. */
export const oreShine = { value: 1 };
/** Bare rock: boulders, cliffs, pillars, pebbles. The scan is laid on from three sides in world size, so big and small stones have the same grain. Dust settles on top.
    With ORE it is a mineral outcrop: finish holds roughness, how much ore runs through the stone, and how much it is crystal; the vertex colour is the ore. */
function cragLike(ore: boolean): T.MeshStandardMaterial {
  const m = new T.MeshStandardMaterial({ color: LOOK.crag, roughness: 0.92, metalness: 0, vertexColors: ore, side: ore ? T.FrontSide : T.DoubleSide }); // scanned cliffs are open at the back
  if (ore) m.defines = { ...m.defines, ORE: '' };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { crag, oreShine, settled: { value: new T.Color(LOOK.ground.mid) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vPlace, vUp, vOwn;
        #ifdef ORE
        attribute vec4 finish; varying vec4 vFinish;
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        mat4 standing = modelMatrix * instanceMatrix;
        #else
        mat4 standing = modelMatrix;
        #endif
        vPlace = (standing * vec4(position, 1.)).xyz; vUp = normalize(mat3(standing) * normal); vOwn = position;
        #ifdef ORE
        vFinish = finish;
        #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D crag; uniform vec3 settled; uniform float oreShine; varying vec3 vPlace, vUp, vOwn;
        #ifdef ORE
        varying vec4 vFinish;
        #endif`)
      .replace('#include <color_fragment>', `
        vec3 way = normalize(vUp), side = pow(abs(way), vec3(5.)); side /= side.x + side.y + side.z;
        vec3 fromX = texture2D(crag, vPlace.zy * .21).rgb, fromY = texture2D(crag, vPlace.xz * .21).rgb, fromZ = texture2D(crag, vPlace.xy * .21).rgb;
        float grain = dot(side, vec3(fromX.b, fromY.b, fromZ.b)), big = texture2D(crag, (vPlace.xz + vPlace.y * vec2(.7, .4)) * ${74 / ROUND}).b;
        vec3 lean = side.x * vec3(0., fromX.g - .5, fromX.r - .5) + side.y * vec3(fromY.r - .5, 0., fromY.g - .5) + side.z * vec3(fromZ.rg - .5, 0.);
        float dusty = smoothstep(.5, .92, way.y + (grain - .5) * .9) * .75;
        diffuseColor.rgb *= (.25 + 1.5 * grain) * (.55 + .9 * big);
        #ifdef ORE
        vec3 stoneOnly = diffuse * (.25 + 1.5 * grain) * (.55 + .9 * big);
        // Ore lies in bands, broken up by the grain, and gathers in the cracks.
        float band = abs(fract(dot(vOwn, vec3(.55, 1.15, .4)) + big * 1.6 + grain * .5) - .5) * 2.;
        float vein = clamp(max(smoothstep(.66, .95, band + (grain - .5) * .6), smoothstep(.34, .16, grain)) * vFinish.y, 0., 1.);
        diffuseColor.rgb = mix(mix(stoneOnly, stoneOnly * (.6 + 1.1 * vColor.rgb), min(vFinish.y, 1.) * .8), vColor.rgb * (.35 + 1.1 * grain), vein);
        diffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb * (.3 + .55 * big + .45 * grain) * (.45 + .55 * smoothstep(-.1, 1.1, vOwn.y)), vFinish.z);
        dusty *= (1. - vein * .7) * (1. - vFinish.z * .75);
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, settled * (.4 + 1. * grain), dusty);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness - .25 * (1. - dusty) * grain;
        #ifdef ORE
        roughnessFactor = mix(mix(roughnessFactor, .62, vein), vFinish.x + (grain - .5) * .35, max(vFinish.z, step(1.2, vFinish.y)));
        #endif`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = 0.;
        #ifdef ORE
        metalnessFactor = vein * .3 * (1. - vFinish.z);
        #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef ORE
        lean *= 1. - .82 * vFinish.z;
        #endif
        normal = normalize(normal + mat3(viewMatrix) * lean * 2.3 * (1. - .5 * smoothstep(50., 160., vFogDepth)));`);
    if (ore) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // Light caught inside: a little at the rim of crystals, less in the veins, so a deposit can still be found at night.
        float edgeOn = 1. - abs(dot(normal, normalize(vViewPosition)));
        totalEmissiveRadiance += oreShine * vColor.rgb * (vFinish.z * (.02 + .28 * edgeOn * edgeOn) * (.4 + 1.2 * big) + vein * .02 * (1. - vFinish.z) + (oreShine - 1.) * .022 * (.3 + grain));`);
  };
  return m;
}
export const cragMaterial = cragLike(false), oreMaterial = cragLike(true);
/** Rock down in the mines. The lamps there never move, so their light is worked out once and kept with the rock:
    glow is its colour and, last, how dark the rock itself is; from is the way it comes from; seam is the mineral that shows in the wall. */
export const tunnelMaterial = new T.MeshStandardMaterial({ color: LOOK.crag, roughness: 0.85, metalness: 0 });
/** Rock between the camera and the commander is left out. x: metres to the commander. y: how high they stand. */
export const seeThrough = { value: new T.Vector2() };
tunnelMaterial.onBeforeCompile = s => {
  Object.assign(s.uniforms, { crag, rockMap: rock, groundSlabs, seeThrough });
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 glow, seam; attribute vec3 from; attribute vec2 open; varying float vTurned; varying vec4 vGlow, vSeam; varying vec3 vPlace, vUp, vFrom;`)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = (modelMatrix * vec4(position, 1.)).xyz; vUp = normal; vGlow = glow; vSeam = seam; vFrom = from; vTurned = abs(open.x) + abs(open.y) > .1 ? dot(open, normalize(cameraPosition.xz - vPlace.xz)) : 1.;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D crag, rockMap, groundSlabs; uniform vec2 seeThrough; varying float vTurned; varying vec4 vGlow, vSeam; varying vec3 vPlace, vUp, vFrom;`)
    .replace('#include <color_fragment>', `
      if (vTurned < .17) discard; // the wall between you and the tunnel, seen from behind
      if (vPlace.y > seeThrough.y + .5 && vFogDepth < seeThrough.x - 2.2) {
        float middle = length(vViewPosition.xy * vec2(1., .8)) / (2.6 + vFogDepth * .3);
        if (middle < .9 + .2 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))))) discard;
      }
      vec3 way = normalize(vUp), side = pow(abs(way), vec3(5.)); side /= side.x + side.y + side.z;
      vec3 fromX = texture2D(crag, vPlace.zy * .19).rgb, fromY = mix(texture2D(crag, vPlace.xz * .21).rgb, texture2D(groundSlabs, vPlace.xz * .16).rgb, .55), fromZ = texture2D(crag, vPlace.xy * .19).rgb;
      float grain = dot(side, vec3(fromX.b, fromY.b, fromZ.b)), big = texture2D(crag, (vPlace.xz + vPlace.y * vec2(.7, .4)) * .043).b;
      vec3 lean = side.x * vec3(0., fromX.g - .5, fromX.r - .5) + side.y * vec3(fromY.r - .5, 0., fromY.g - .5) + side.z * vec3(fromZ.rg - .5, 0.);
      diffuseColor.rgb *= (.2 + 1.6 * grain) * (.5 + 1. * big) * vGlow.a;
      // The seam runs down the wall in streaks.
      float across = side.x > side.z ? vPlace.z : vPlace.x;
      float streak = texture2D(rockMap, vec2(across * .23, vPlace.y * .012 + .3)).b * .6 + texture2D(rockMap, vec2(across * .9, vPlace.y * .03)).b * .4;
      streak = smoothstep(.42, .72, streak + (grain - .5) * .35) * (1. - side.y) + side.y * .25 * smoothstep(.45, .7, grain);
      float ore = clamp(vSeam.a * 1.3, 0., 1.) * streak;`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness - .3 * grain * big - .35 * ore, .3, 1.);')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * lean * 2.6);')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float facing = max(dot(normal, mat3(viewMatrix) * normalize(vFrom + vec3(0., 1e-4, 0.))), 0.);
      totalEmissiveRadiance += diffuseColor.rgb * vGlow.rgb * (facing * .92 + .08) + vSeam.rgb * vSeam.a * vSeam.a * (.06 + 1.5 * streak * (.35 + grain)) * vGlow.a;`);
};

/** Everything built. The finish attribute holds metal, roughness, plating, and how strongly it shines by itself.
    Plating: 0 to 1 is how much panelling shows, 2 to 3 is the same with small panels, 4 is bare stone, below 0 is crystal. */
export const kitMaterial = new T.MeshStandardMaterial({ vertexColors: true });
kitMaterial.userData.kit = true;
/** The same with wear of its own, for one vehicle: damage, dust, and any number to tell its stains from the next one's. */
export function kitCopy(): { material: T.Material; wear: T.Vector3 } {
  const material = kitMaterial.clone(), wear = new T.Vector3();
  material.onBeforeCompile = kitShader(wear);
  return { material, wear };
}
// Buildings give their wear with each instance instead. Whatever has neither is as new. In the shader, x is damage and y is dust.
const kitShader = (wear: T.Vector3): T.Material['onBeforeCompile'] => s => {
  s.uniforms.wearHere = { value: wear };
  for (const k of ['rust', 'bare', 'soot', 'sand'] as const) s.uniforms[k] = { value: new T.Color(LOOK.wear[k]) };
  s.uniforms.plateMap = plates; s.uniforms.stoneMap = groundClose; s.uniforms.cragMap = crag; s.uniforms.settled = { value: new T.Color(LOOK.ground.mid) };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 finish; attribute vec2 panel; attribute vec3 wear; uniform vec3 wearHere; varying vec3 vWear; varying vec4 vFinish; varying vec3 vSpot; varying vec2 vPanel;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = wear + wearHere; vFinish = finish; vSpot = position; vPanel = panel;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    uniform sampler2D plateMap, stoneMap, cragMap; uniform vec3 settled, rust, bare, soot, sand; varying vec3 vWear; varying vec4 vFinish; varying vec3 vSpot; varying vec2 vPanel;`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      bool stone = vFinish.z > 3.5 || vFinish.z < 0.;
      float plating = stone ? 1. : vFinish.z > 1.5 ? vFinish.z - 2. : max(vFinish.z, 0.), size = stone ? .4 : vFinish.z > 1.5 ? .5 : .25;
      vec2 spot = vPanel * size, across = dFdx(spot), down = dFdy(spot);
      vec3 plate = stone ? textureGrad(stoneMap, spot, across, down).rgb : textureGrad(plateMap, spot, across, down).rgb;
      float smoky = vFinish.z < 0. ? smoothstep(.2, .8, plate.b) : 1.; if (vFinish.z < 0.) plating = .22;
      diffuseColor.rgb *= mix(1., stone ? .3 + 1.4 * plate.b : plate.b * plate.b * 1.5, plating);
      // Wear: faint streaks running down, and dust that creeps up from the ground.
      float worn = texture2D(cragMap, (vPanel + vWear.z * 7.) * vec2(.21, .045), 1.).b, patchy = texture2D(cragMap, vPanel * .13 + .4 + vWear.z, 3.).b, painted = stone || vFinish.w > .01 ? 0. : 1.;
      float dirt = painted * clamp(smoothstep(1.25, -.3, vSpot.y + (patchy - .5) * 2.2) * .55 + smoothstep(.55, .75, patchy) * .07, 0., .7);
      diffuseColor.rgb *= 1. - painted * .17 * smoothstep(.5, .25, worn);
      diffuseColor.rgb = mix(diffuseColor.rgb, settled * (.6 + .9 * patchy), dirt);
      // Age and damage: stains run down, paint chips off, and at the worst there is soot. Then sand on all that faces up, blown against the foot.
      float buried = 0., shabby = 0.;
      if (vWear.x + vWear.y > .003) {
        float fine = textureGrad(cragMap, vPanel * .55 + vWear.z * 3., across * .55 / size, down * .55 / size).b, hurt = smoothstep(.3, 1., vWear.x), solid = vFinish.w > .01 ? .25 : 1.;
        float streaks = smoothstep(.2 + .4 * vWear.x, .02 + .34 * vWear.x, worn - (fine - .5) * .12) * min(1., vWear.x * 3.), chips = smoothstep(.36, .24, fine - .16 * vWear.x) * smoothstep(.1, .6, vWear.x);
        float black = smoothstep(.9 - .55 * hurt, 1.1 - .55 * hurt, patchy + (fine - .5) * .5 + .25) * hurt;
        diffuseColor.rgb = mix(diffuseColor.rgb, rust * (.5 + fine), solid * streaks * .62);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(bare, rust, .5) * (.3 + fine), solid * chips * .8);
        diffuseColor.rgb = mix(diffuseColor.rgb, soot, solid * black * .9);
        if (vFinish.w > .01) diffuseColor.rgb *= 1. - .9 * step(.999, vWear.x); // its lights are out
        shabby = solid * max(max(streaks * .7, chips), black);
        float up = dot(normalize(vNormal), viewMatrix[1].xyz), foot = smoothstep(.3 + 1.5 * vWear.y, -.2, vSpot.y + (patchy - .5) * 1.6);
        buried = clamp(smoothstep(1. - .74 * vWear.y, 1.3 - .74 * vWear.y, up * .75 + patchy * .35 + fine * .3) * min(1., vWear.y * 2.6) + foot * min(1., vWear.y * 1.6) + vWear.y * .22 * patchy, 0., 1.) * .92;
        diffuseColor.rgb = mix(diffuseColor.rgb, sand * (.55 + .7 * fine), buried);
      }`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vFinish.y + (stone ? 0. : (.8 - plate.b) * .5 * plating) + dirt * .5 + max(shabby * .4, buried * .8), .06, 1.);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.x * (1. - dirt) * (1. - max(shabby * .7, buried));')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 stepX = cross(dFdy(-vViewPosition), normal), stepY = cross(normal, dFdx(-vViewPosition));
      vec3 alongU = stepX * across.x + stepY * down.x, alongV = stepX * across.y + stepY * down.y;
      float most = max(dot(alongU, alongU), dot(alongV, alongV));
      if (most > 0.) normal = normalize(normal + (alongU * (plate.r - .5) + alongV * (plate.g - .5)) * 2. * plating * inversesqrt(most));`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rim = 1. - abs(dot(normal, normalize(vViewPosition)));
      totalEmissiveRadiance += vColor.rgb * vFinish.w * (vFinish.z < 0. ? 1. : (1. - .75 * buried) * (1. - .97 * step(.999, vWear.x))) * (.35 + .65 * smoky) * (vFinish.z < 0. ? (.2 + 2.6 * rim * rim) * mix(1.7, .55, clamp(vSpot.y * .4, 0., 1.)) : 1.);`);
};
kitMaterial.onBeforeCompile = kitShader(new T.Vector3());
/** For small things in the hand: panel lines seven times finer, no dust from the ground, and a little light of their own, because flat sides turned from the sun would be black. */
export function gunMaterial(): T.Material {
  const material = kitMaterial.clone(), shade = kitShader(new T.Vector3());
  material.onBeforeCompile = (s, r) => { shade(s, r); s.vertexShader = s.vertexShader.replace('vPanel = panel;', 'vPanel = panel * 7.;'); s.fragmentShader = s.fragmentShader.replace('float dirt = painted *', 'float dirt = 0. *').replace('float rim =', 'totalEmissiveRadiance += diffuseColor.rgb * .19;\nfloat rim ='); };
  material.customProgramCacheKey = () => 'gun';
  return material;
}

/** For what is alive: finer grain, hardly any dust, and a little light of its own against the black of its shadows. */
export function creatureMaterial(): T.Material {
  const material = kitMaterial.clone(), shade = kitShader(new T.Vector3());
  material.onBeforeCompile = (s, r) => { shade(s, r); s.vertexShader = s.vertexShader.replace('vPanel = panel;', 'vPanel = panel * 2.2;'); s.fragmentShader = s.fragmentShader.replace('float dirt = painted *', 'float dirt = .12 * painted *').replace('float rim =', 'totalEmissiveRadiance += diffuseColor.rgb * .1;\nfloat rim ='); };
  material.customProgramCacheKey = () => 'creature';
  return material;
}

/** A soft round spot, for dust, sparks and pools of light. */
export const softSpot = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgba(255,255,255,${(1 - i / 8) ** 2})`);
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
})();

/** What shiny things reflect: a dark sky with one hard light and two long strips. */
export function reflections(renderer: T.WebGLRenderer): T.Texture {
  const room = new T.Scene(), maker = new T.PMREMGenerator(renderer);
  room.background = new T.Color('#0a0f15');
  const panel = (colour: string, power: number, w: number, h: number, x: number, y: number, z: number) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(colour).multiplyScalar(power), side: T.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  panel('#dfeaf5', 9, 9, 4, 6, 9, 5);
  panel('#7fb2df', 4, 16, 1.6, -9, 5, -7);
  panel('#ff9a66', 2.4, 14, 1, 8, 1.2, -9);
  panel('#1a1c1f', 1, 60, 60, 0, -8, 0);
  const map = maker.fromScene(room, 0.03).texture;
  maker.dispose();
  return map;
}
