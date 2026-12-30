// What things are made of: rock, painted hull, glass, light. The patterns are drawn in code once at the start; there are no image files.
import * as T from 'three';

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

/** Hull plating, 4 m across: seams in red, plate shade in green, wear in blue. */
function platePattern(): T.Texture {
  const N = 512, c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d')!;
  const plate = (l: number, t: number, w: number, h: number, depth: number): void => {
    if (depth > 0 && (w > 260 || h > 260 || random() < 0.62) && Math.max(w, h) > 90) {
      const cut = Math.round((0.3 + random() * 0.4) * 8) / 8;
      if (w > h) { plate(l, t, w * cut, h, depth - 1); plate(l + w * cut, t, w * (1 - cut), h, depth - 1); }
      else { plate(l, t, w, h * cut, depth - 1); plate(l, t + h * cut, w, h * (1 - cut), depth - 1); }
      return;
    }
    x.fillStyle = `rgb(0,${95 + random() * 80},128)`;
    x.fillRect(l, t, w, h);
    x.strokeStyle = 'rgb(255,90,190)';
    x.lineWidth = 2;
    x.strokeRect(l, t, w, h);
    x.fillStyle = 'rgb(170,90,170)';
    if (w > 50 && h > 50) for (const [a, b] of [[9, 9], [w - 9, 9], [9, h - 9], [w - 9, h - 9]]) x.fillRect(l + a - 1.5, t + b - 1.5, 3, 3);
    if (w > 70 && h > 60 && random() < 0.3) for (let i = 0; i < 4; i++) x.fillRect(l + w * 0.3, t + h * 0.35 + i * 7, w * 0.4, 3);
  };
  plate(0, 0, N, N, 6);
  const picture = x.getImageData(0, 0, N, N), d = picture.data;
  for (let i = 0; i < d.length; i += 4) d[i + 2] = Math.min(255, d[i + 2] * (0.75 + random() * 0.5));
  x.putImageData(picture, 0, 0);
  return finish(new T.CanvasTexture(c));
}

/* ---------- Materials ---------- */
const rock = { value: rockPattern() }, plates = { value: platePattern() };

/** Ground and boulders: vertex colour, broken up by the rock pattern close by and far off. */
export const rockMaterial = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 });
rockMaterial.onBeforeCompile = s => {
  s.uniforms.rockMap = rock;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace; varying vec3 vUp;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 place = vec4(position, 1.); vec3 up = normal;
      #ifdef USE_INSTANCING
        place = instanceMatrix * place; up = mat3(instanceMatrix) * up;
      #endif
      vPlace = (modelMatrix * place).xyz; vUp = normalize(up);`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D rockMap; varying vec3 vPlace; varying vec3 vUp;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 facing = abs(vUp);
      vec2 flatOn = facing.y > .62 ? vPlace.xz : facing.x > facing.z ? vPlace.zy : vPlace.xy;
      vec4 close = texture2D(rockMap, flatOn * .13), wide = texture2D(rockMap, flatOn.yx * .021 + .37);
      vec4 grit = texture2D(rockMap, flatOn * .55);
      float nearby = 1. - smoothstep(12., 45., vFogDepth);
      float cracks = mix(smoothstep(.2, .75, close.b), .52, smoothstep(35., 150., vFogDepth)), swell = smoothstep(.25, .8, wide.b);
      diffuseColor.rgb *= (.42 + .8 * cracks) * (.62 + .75 * swell) * mix(1., .55 + .8 * smoothstep(.25, .75, grit.b), nearby);`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(.98 - .42 * swell * (1. - cracks), .3, 1.);')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec2 slope = (close.rg - .5) * 1.5 * (1. - smoothstep(30., 140., vFogDepth)) + (wide.rg - .5) * 1.1 + (grit.rg - .5) * 1.1 * nearby;
      vec3 tilt = facing.y > .62 ? vec3(slope.x, 0., slope.y) : facing.x > facing.z ? vec3(0., slope.y, slope.x) : vec3(slope, 0.);
      normal = normalize(normal - mat3(viewMatrix) * tilt);`);
};

/** Everything built. The finish attribute holds metal, roughness, how much plating shows (below zero means crystal), and how strongly it shines by itself. */
export const kitMaterial = new T.MeshStandardMaterial({ vertexColors: true });
kitMaterial.onBeforeCompile = s => {
  s.uniforms.plateMap = plates;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 finish; varying vec4 vFinish; varying vec3 vSpot; varying vec3 vSide;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish; vSpot = position; vSide = normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D plateMap; varying vec4 vFinish; varying vec3 vSpot; varying vec3 vSide;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 side = abs(vSide);
      vec3 plate = texture2D(plateMap, (side.x > side.y && side.x > side.z ? vSpot.zy : side.y > side.z ? vSpot.xz : vSpot.xy) * .27 + .11).rgb;
      diffuseColor.rgb *= mix(1., (1. - .6 * plate.r) * (.72 + .56 * plate.g), max(vFinish.z, 0.));`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vFinish.y + (plate.b - .5) * .4 * max(vFinish.z, 0.), .06, 1.);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.x;')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rim = 1. - abs(dot(normal, normalize(vViewPosition)));
      totalEmissiveRadiance += vColor.rgb * vFinish.w * (vFinish.z < 0. ? (.2 + 2.6 * rim * rim) * mix(1.7, .55, clamp(vSpot.y * .4, 0., 1.)) : 1.);`);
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
