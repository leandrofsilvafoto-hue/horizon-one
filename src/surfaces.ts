// What things are made of: rock, painted hull, glass, light.
import * as T from 'three';
import { LOOK } from './look.ts';
import closeSheet from './scans/ground-close.jpg';
import wideSheet from './scans/ground-wide.jpg';
import hullSheet from './scans/hull.jpg';
import stoneBumpSheet from './scans/rocks-bumps.jpg';
import stoneSheet from './scans/rocks.jpg';

/* ---------- Mist that lies in the hollows ---------- */
T.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying float vFogHigh;\n#endif';
T.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = -mvPosition.z; vFogHigh = dot(viewMatrix[1].xyz, mvPosition.xyz) + cameraPosition.y;\n#endif';
T.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; varying float vFogHigh; uniform float fogNear; uniform float fogFar;\n#endif';
T.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float far = smoothstep(fogNear, fogFar, vFogDepth);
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
function image(address: string, colours = false): T.Texture {
  const texture = finish(new T.Texture());
  if (colours) texture.colorSpace = T.SRGBColorSpace;
  texture.needsUpdate = false;
  loading.push(loader.loadAsync(address).then(t => { texture.image = t.image; texture.needsUpdate = true; }));
  return texture;
}
const rock = { value: rockPattern() }, plates = { value: image(hullSheet) }, groundWide = { value: image(wideSheet) }, groundClose = { value: image(closeSheet) };
/** The wide ground scan, for other shaders. */
export const groundScan = groundWide;
const stoneColour = image(stoneSheet, true), stoneBumps = image(stoneBumpSheet);
/** Resolves when every image is in memory. A missing image only costs detail, so the game starts anyway. */
export const surfacesReady = Promise.allSettled(loading);

/* ---------- Materials ---------- */
/** Ground: vertex colour, with scanned moon ground laid over it at three sizes so the repeats never line up. */
export const rockMaterial = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 });
/** The room you are in, cut out of the ground, so a slope never comes up through its floor. room: middle and which way it faces. edge: left, right, back, front, or the radius of a round one with -1 after it. */
export const cut = { room: { value: new T.Vector4() }, edge: { value: new T.Vector4() } };
rockMaterial.onBeforeCompile = s => {
  Object.assign(s.uniforms, { rockMap: rock, groundWide, groundClose, cutRoom: cut.room, cutEdge: cut.edge });
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace, vUp;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = normal; vPlace = (modelMatrix * vec4(position, 1.)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D rockMap, groundWide, groundClose; varying vec3 vPlace, vUp;
      #ifdef CUT
      uniform vec4 cutRoom, cutEdge;
      #endif
      // Old craters, one to a square. Gives how the ground leans in xy, and how bright it is in z.
      vec3 crater(vec2 p, float size, float deep, float chance) {
        vec2 id = floor(p / size), spot = fract(p / size);
        vec3 r = fract(sin(vec3(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)), dot(id, vec2(419.2, 371.9)))) * 43758.5453);
        float wide = .13 + .23 * r.z * r.z; vec2 off = spot - (wide * 1.35 + (1. - wide * 2.7) * r.xy); float d = length(off) / wide;
        if (r.x + r.y > chance * 2. || d > 1.9) return vec3(0.);
        float rim = exp(-pow((d - 1.02) * 5.5, 2.)), slope = d < 1. ? smoothstep(.15, .85, d) * (1. - smoothstep(.93, 1.02, d)) : -exp(-(d - 1.) * 5.) * .55;
        return vec3(-off / max(length(off), 1e-4) * slope * deep, rim * .5 - .3 * (1. - smoothstep(.5, .95, d)));
      }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      #ifdef CUT
      vec2 off = vPlace.xz - cutRoom.xy, cq = vec2(off.x * cutRoom.w - off.y * cutRoom.z, off.x * cutRoom.z + off.y * cutRoom.w);
      if (cutEdge.y < 0. ? length(cq) < cutEdge.x : cq.x > cutEdge.x && cq.x < cutEdge.y && cq.y > cutEdge.z && cq.y < cutEdge.w) discard;
      #endif
      vec2 ground2 = vPlace.xz, warp = (texture2D(rockMap, ground2 * .013).rg - .5) * 5.; float open2 = smoothstep(44., 62., length(ground2)) * smoothstep(22., 48., distance(ground2, vec2(62., 120.)));
      vec3 pits = crater(ground2 + warp, 47., .9, .6) * open2 + crater(ground2.yx * 1.03 + warp * .5 + 9., 19., .95, .55) * smoothstep(30., 46., length(ground2)) * smoothstep(8., 26., distance(ground2, vec2(62., 120.))) + crater(ground2 + ground2.yx * vec2(.4, -.4) + warp * .25, 6.5, .75, .5) * .8;
      vec2 flatOn = vPlace.xz, turned = vec2(flatOn.x * .8 - flatOn.y * .6, flatOn.x * .6 + flatOn.y * .8);
      vec3 far3 = texture2D(groundWide, turned * .0137 + .3).rgb, mid3 = texture2D(groundWide, flatOn * .052).rgb, cliff3 = texture2D(groundWide, (abs(vUp.x) > abs(vUp.z) ? vPlace.zy : vPlace.xy) * .021).rgb, near3 = texture2D(groundClose, turned * .19).rgb;
      float swell = smoothstep(.25, .8, texture2D(rockMap, flatOn.yx * .021 + .37).b);
      float sheer = smoothstep(.12, .45, 1. - vUp.y); mid3 = mix(mid3, cliff3, sheer);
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

/** Boulders: scanned moon rocks, with dust settled on top. */
export const stoneMaterial = new T.MeshStandardMaterial({ map: stoneColour, normalMap: stoneBumps, normalScale: new T.Vector2(1.3, 1.3), color: LOOK.rock, roughness: 0.95, metalness: 0 });
stoneMaterial.onBeforeCompile = s => {
  s.uniforms.settled = { value: new T.Color(LOOK.ground.mid) };
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 settled;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\ndiffuseColor.rgb = mix(diffuseColor.rgb, settled * .7, smoothstep(.55, .95, dot(normal, viewMatrix[1].xyz)) * .6);');
};

/** Everything built. The finish attribute holds metal, roughness, plating, and how strongly it shines by itself.
    Plating: 0 to 1 is how much panelling shows, 2 to 3 is the same with small panels, 4 is bare stone, below 0 is crystal. */
export const kitMaterial = new T.MeshStandardMaterial({ vertexColors: true });
kitMaterial.onBeforeCompile = s => {
  s.uniforms.plateMap = plates; s.uniforms.stoneMap = groundClose;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 finish; attribute vec2 panel; varying vec4 vFinish; varying vec3 vSpot; varying vec2 vPanel;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish; vSpot = position; vPanel = panel;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    uniform sampler2D plateMap, stoneMap; varying vec4 vFinish; varying vec3 vSpot; varying vec2 vPanel;`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      bool stone = vFinish.z > 3.5 || vFinish.z < 0.;
      float plating = stone ? 1. : vFinish.z > 1.5 ? vFinish.z - 2. : max(vFinish.z, 0.), size = stone ? .4 : vFinish.z > 1.5 ? .5 : .25;
      vec2 spot = vPanel * size, across = dFdx(spot), down = dFdy(spot);
      vec3 plate = stone ? textureGrad(stoneMap, spot, across, down).rgb : textureGrad(plateMap, spot, across, down).rgb;
      float smoky = vFinish.z < 0. ? smoothstep(.2, .8, plate.b) : 1.; if (vFinish.z < 0.) plating = .22;
      diffuseColor.rgb *= mix(1., stone ? .3 + 1.4 * plate.b : plate.b * plate.b * 1.5, plating);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vFinish.y + (stone ? 0. : (.8 - plate.b) * .5 * plating), .06, 1.);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.x;')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 stepX = cross(dFdy(-vViewPosition), normal), stepY = cross(normal, dFdx(-vViewPosition));
      vec3 alongU = stepX * across.x + stepY * down.x, alongV = stepX * across.y + stepY * down.y;
      float most = max(dot(alongU, alongU), dot(alongV, alongV));
      if (most > 0.) normal = normalize(normal + (alongU * (plate.r - .5) + alongV * (plate.g - .5)) * 2. * plating * inversesqrt(most));`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rim = 1. - abs(dot(normal, normalize(vViewPosition)));
      totalEmissiveRadiance += vColor.rgb * vFinish.w * (.35 + .65 * smoky) * (vFinish.z < 0. ? (.2 + 2.6 * rim * rim) * mix(1.7, .55, clamp(vSpot.y * .4, 0., 1.)) : 1.);`);
};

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
