// Turns the drawn scene into the finished picture: lights bleed into the dark, then film-like contrast, darker corners and fine grain.
import * as T from 'three';
import { LOOK } from './look.ts';

const P = LOOK.picture;
const shape = new T.BufferGeometry();
shape.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const camera = new T.Camera(), stage = new T.Scene(), sheet = new T.Mesh(shape);
sheet.frustumCulled = false;
stage.add(sheet);

const pass = (body: string, uniforms: Record<string, T.IUniform>, more: Partial<T.ShaderMaterialParameters> = {}) => new T.ShaderMaterial({
  uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...more,
  vertexShader: 'varying vec2 at; void main() { at = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: 'varying vec2 at; uniform sampler2D map; uniform vec2 px;\n' + body,
});
const target = (samples = 0) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples, depthBuffer: samples > 0 });

const full = target(4), steps = [target(), target(), target(), target()]; // 1/4, 1/8, 1/16, 1/32 of the screen
const four = (k: string) => `vec3 c = (texture2D(map, at + px * vec2(-${k}, -${k})).rgb + texture2D(map, at + px * vec2(${k}, -${k})).rgb + texture2D(map, at + px * vec2(-${k}, ${k})).rgb + texture2D(map, at + px * vec2(${k}, ${k})).rgb) * .25;`;
const map = { value: null as T.Texture | null }, px = { value: new T.Vector2() };
const bright = pass(`uniform float from; void main() { ${four('1.')} c = min(c, vec3(12.)); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(from, from * 2.2, l), 1.); }`, { map, px, from: { value: P.glowFrom } });
const down = pass(`void main() { ${four('1.')} gl_FragColor = vec4(c, 1.); }`, { map, px });
const up = pass(`void main() { ${four('.9')} gl_FragColor = vec4(c, 1.); }`, { map, px }, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor });
const last = pass(`uniform sampler2D glowMap; uniform float exposure, glow, vignette, grain, time;
  vec3 film(vec3 v) { v *= .6; return clamp(v * (2.51 * v + .03) / (v * (2.43 * v + .59) + .14), 0., 1.); }
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  void main() {
    vec3 c = texture2D(map, at).rgb + texture2D(glowMap, at).rgb * glow;
    vec2 d = at - .5;
    c = film(c * exposure * (1. - vignette * smoothstep(.1, .62, dot(d, d) * 1.5)));
    c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
    gl_FragColor = vec4(c + (hash(gl_FragCoord.xy + time) - .5) * grain, 1.);
  }`, { map, px, glowMap: { value: null }, exposure: { value: P.exposure }, glow: { value: P.glow }, vignette: { value: P.vignette }, grain: { value: P.grain }, time: { value: 0 } });

const size = new T.Vector2();
export function drawPicture(renderer: T.WebGLRenderer, scene: T.Scene, view: T.Camera, glowing: boolean): void {
  renderer.getDrawingBufferSize(size);
  if (full.width !== size.x || full.height !== size.y) {
    full.setSize(size.x, size.y);
    steps.forEach((s, i) => s.setSize(Math.max(1, size.x >> (i + 2)), Math.max(1, size.y >> (i + 2))));
  }
  renderer.setRenderTarget(full);
  renderer.render(scene, view);
  const run = (material: T.ShaderMaterial, from: T.WebGLRenderTarget, to: T.WebGLRenderTarget | null) => {
    map.value = from.texture;
    px.value.set(1 / from.width, 1 / from.height);
    sheet.material = material;
    renderer.setRenderTarget(to);
    renderer.render(stage, camera);
  };
  if (glowing) {
    run(bright, full, steps[0]);
    for (let i = 1; i < steps.length; i++) run(down, steps[i - 1], steps[i]);
    renderer.autoClear = false;
    for (let i = steps.length - 1; i > 0; i--) run(up, steps[i], steps[i - 1]);
    renderer.autoClear = true;
  }
  last.uniforms.glowMap.value = steps[0].texture;
  last.uniforms.glow.value = glowing ? P.glow : 0;
  last.uniforms.time.value = performance.now() % 1000;
  run(last, full, null);
}
