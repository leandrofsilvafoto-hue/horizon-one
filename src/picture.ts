// Turns the drawn scene into the finished picture: lights bleed into the dark, then film-like contrast, darker corners and fine grain.
import * as T from 'three';
import { LOOK } from './look.ts';
import { ROUND } from './maths.ts';
import { FALL } from './round.ts';
import { rock } from './surfaces.ts';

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

const full = target(4), near = [target(), target()], steps = [2, 3, 4, 5, 6, 7].map(() => target()); // 1/4, 1/8, 1/16 of the screen and so on, down to 1/128
full.depthTexture = new T.DepthTexture(4, 4);
const map = { value: null as T.Texture | null }, px = { value: new T.Vector2() };
// A broken number in the scene must never reach the glow, which would spread it into a large white spot. max(0, x) makes it black.
const bright = pass(`uniform float from; vec3 sound(vec2 p) { return min(max(vec3(0.), texture2D(map, p).rgb), vec3(12.)); }
  void main() { vec3 c = (sound(at - px) + sound(at + px) + sound(at + px * vec2(1., -1.)) + sound(at + px * vec2(-1., 1.))) * .25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(from, from * 2.2, l), 1.); }`, { map, px, from: { value: P.glowFrom } });
// Glow spreads through smaller and smaller copies, and back up again. Both ways take a soft round brush: a plain square one leaves square halos around flames.
const at = (x: number, y: number) => `texture2D(map, at + px * vec2(${x.toFixed(1)}, ${y.toFixed(1)})).rgb`;
const down = pass(`void main() { gl_FragColor = vec4((${at(-1, -1)} + ${at(1, -1)} + ${at(-1, 1)} + ${at(1, 1)} + ${at(0, 0)}) * .125
  + (${at(0, -2)} + ${at(-2, 0)} + ${at(2, 0)} + ${at(0, 2)}) * .0625 + (${at(-2, -2)} + ${at(2, -2)} + ${at(-2, 2)} + ${at(2, 2)}) * .03125, 1.); }`, { map, px });
const up = pass(`void main() { gl_FragColor = vec4((${at(0, 0)} * 4. + (${at(-1, 0)} + ${at(1, 0)} + ${at(0, -1)} + ${at(0, 1)}) * 2. + ${at(-1, -1)} + ${at(1, -1)} + ${at(-1, 1)} + ${at(1, 1)}) / 16. * .82, 1.); }`, { map, px }, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor });
// Contact shadows: every dot looks around itself for things that close it in, so corners and feet go softly dark.
const depthMap = { value: full.depthTexture }, lens = { value: new T.Vector4() };
const contact = pass(`uniform sampler2D depthMap, noiseMap; uniform vec4 lens; uniform mat4 stand; uniform float thick, wind, shade, near; uniform bool corners; uniform vec3 centre;
  float far(vec2 p) { return lens.w / (texture2D(depthMap, p).r * 2. - 1. + lens.z); }
  vec3 spot(vec2 p) { float z = far(p); return vec3((p * 2. - 1.) * lens.xy * z, -z); }
  // Mist that hugs the ground: four looks along the way to what you see, thicker near its height, in drifting wisps.
  float mist(vec3 hit) {
    if (thick <= 0.) return 0.;
    vec3 eye = stand[3].xyz, way = hit - eye; float span = length(way), low = clamp(11. / max(abs(way.y), 1.), 0., 1.), sum = 0.;
    // Around what you look at it stays thin and lies on the ground, so roofs stand clear of it.
    float away = smoothstep(14., 62., length(hit.xz - centre.xz)), base = min(hit.y, centre.y + away * 5.); // and hills rise out of it further off
    for (int i = 0; i < 4; i++) {
      vec3 p = hit - way * low * (float(i) + .5) * .25;
      float wisp = texture2D(noiseMap, p.xz * ${10 / ROUND} + vec2(wind, wind * .4), 1.5).b * .65 + texture2D(noiseMap, p.zx * ${31 / ROUND} - vec2(wind * 1.7, 0.), 2.).b * .35;
      sum += exp(-max(p.y - base, 0.) * .24) * (.16 + smoothstep(.42, .74, wisp));
    }
    return (1. - exp(-sum * low * span * .016 * (1. + 1.8 * abs(way.y) / span) * thick * mix(near, 1., away))) * smoothstep(4., 26., span) * smoothstep(400., 200., span) * .8;
  }
  void main() {
    vec3 here = spot(at); float z = -here.z;
    if (z > 400.) { gl_FragColor = vec4(1., z, 0., 1.); return; }
    vec2 e = px * 2.; vec3 r = spot(at + vec2(e.x, 0.)) - here, l = here - spot(at - vec2(e.x, 0.)), u = spot(at + vec2(0., e.y)) - here, d = here - spot(at - vec2(0., e.y));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
    float turn = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))), sum = 0., wide = clamp(1.7 / z / lens.y * .5, .004, .16);
    if (corners) for (int i = 0; i < 11; i++) {
      float k = (float(i) + .5) / 11., a = turn + float(i) * 2.39996; vec3 v = spot(at + vec2(cos(a) * lens.y / lens.x, sin(a)) * wide * k) - here;
      sum += max(dot(v, n) - .012 - z * .0009, 0.) / (dot(v, v) + .06) * smoothstep(3.4, 1.2, length(v));
    }
    vec3 hit = (stand * vec4(here, 1.)).xyz; { vec2 off = hit.xz - stand[3].xz; hit.y += dot(off, off) * ${FALL.toFixed(9)}; } // back up to its place on the flat map
    float dark = shade * smoothstep(260., 110., z) * smoothstep(.44, .66, texture2D(noiseMap, hit.xz * ${4 / ROUND} - vec2(wind * .8, wind * .3), 3.).b);
    gl_FragColor = vec4(clamp(1. - sum * .2, 0., 1.) * (1. - dark), z, mist(hit), 1.);
  }`, { map, px, depthMap, lens, noiseMap: rock, stand: { value: new T.Matrix4() }, thick: { value: 0 }, wind: { value: 0 }, shade: { value: 0 }, corners: { value: true }, near: { value: LOOK.mist.near }, centre: { value: new T.Vector3() } });
const soften = pass(`void main() { vec3 c = texture2D(map, at).rgb; float sum = 0., all = 0.;
  for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) { vec2 s = texture2D(map, at + px * vec2(x, y)).rg; float w = max(1. - abs(s.g - c.g) / (.02 * c.g + .15), .001); sum += s.r * w; all += w; }
  gl_FragColor = vec4(sum / all, c.g, c.b, 1.); }`, { map, px });
const last = pass(`uniform sampler2D glowMap, nearMap; uniform float closeIn, lit; uniform vec4 lens; uniform mat4 stand; uniform vec3 mistColour, sunAt, sunColour; uniform float exposure, contrast, glow, vignette, grain, time, rays;
  vec3 film(vec3 v) { v *= .6; return clamp(v * (2.51 * v + .03) / (v * (2.43 * v + .59) + .14), 0., 1.); }
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  void main() {
    vec3 c = max(vec3(0.), texture2D(map, at).rgb); float thick = 0.;
    if (closeIn > 0.) { vec3 n = texture2D(nearMap, at).rgb; c *= mix(mix(1., n.r, closeIn), 1., smoothstep(.9, 2.6, max(c.r, max(c.g, c.b)))); 
      // Mist looks brighter towards the sun, and lamps light it up around them.
      float sunny = pow(max(dot(normalize(mat3(stand) * vec3((at * 2. - 1.) * lens.xy, -1.)), sunAt), 0.), 5.);
      thick = n.b; c = mix(c, mistColour + sunColour * sunny * .3, thick); }
    c += texture2D(glowMap, at).rgb * glow * (1. + thick * lit);
    vec2 d = at - .5;
    c = film(c * exposure * (1. - vignette * smoothstep(.1, .62, dot(d, d) * 1.5)));
    c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
    // Contrast around a dark grey, so shadows deepen while white hulls and lamps keep their light.
    c = mix(c, c * c * (3. - 2. * c) * 1.06, contrast);
    // Radiation strikes the camera itself: short white scratches, a new set many times a second.
    if (rays > 0.) {
      vec2 cell = floor(gl_FragCoord.xy / 46.), in1 = fract(gl_FragCoord.xy / 46.) - .5; float beat = floor(time / 62.), h = hash(cell + beat * 7.3), a = h * 950.;
      vec2 way = vec2(cos(a), sin(a)); float along = dot(in1, way), off = abs(dot(in1, vec2(-way.y, way.x)));
      c += step(1. - .05 * rays, hash(cell * 1.7 + beat * 3.1)) * smoothstep(.035, .0, off) * smoothstep(.36 * h + .04, 0., abs(along)) * .8;
      c += vec3(.16, .015, .0) * rays * smoothstep(.12, .5, dot(d, d) * 1.5);
    }
    gl_FragColor = vec4(c + (hash(gl_FragCoord.xy + time) - .5) * grain, 1.);
  }`, { map, px, glowMap: { value: null }, nearMap: { value: near[1].texture }, closeIn: { value: 0 }, mistColour: { value: new T.Color() }, sunAt: { value: new T.Vector3() }, sunColour: { value: new T.Color() }, lit: { value: LOOK.mist.lit }, lens, stand: { value: new T.Matrix4() }, exposure: { value: P.exposure }, contrast: { value: P.contrast }, glow: { value: P.glow }, vignette: { value: P.vignette }, grain: { value: P.grain }, time: { value: 0 }, rays: { value: 0 } });

/** Start on the programs of everything in a scene at the same time, which takes much less time than one after the other when each is first drawn. */
export function prepare(renderer: T.WebGLRenderer, scene: T.Scene, view: T.Camera): void {
  renderer.setRenderTarget(full);
  renderer.compile(scene, view);
  renderer.setRenderTarget(null);
}
const size = new T.Vector2();
let blown = 0, drawnAt = 0;
export function drawPicture(renderer: T.WebGLRenderer, scene: T.Scene, view: T.PerspectiveCamera, glowing: boolean, touching: boolean, mist: { colour: T.Color; thick: number; shade: number; centre: T.Vector3; sunAt: T.Vector3; sun: T.Color; near: number; wind: number; rays: number } | null = null): void {
  renderer.getDrawingBufferSize(size);
  if (full.width !== size.x || full.height !== size.y) {
    full.setSize(size.x, size.y);
    near.forEach(n => n.setSize(Math.max(1, size.x >> 1), Math.max(1, size.y >> 1)));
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
  if (touching || mist?.thick) {
    contact.uniforms.corners.value = touching;
    const e = view.projectionMatrix.elements;
    lens.value.set(1 / e[0], 1 / e[5], e[10], e[14]);
    // Depth on screen is (e10 * z + e14) / -z with z counting backwards, so the distance is e14 / (depth + e10).
    contact.uniforms.stand.value.copy(view.matrixWorld);
    contact.uniforms.thick.value = mist?.thick ?? 0;
    const now = performance.now() / 1000;
    blown += Math.min(0.2, now - drawnAt) * (mist?.wind ?? 1);
    drawnAt = now;
    contact.uniforms.wind.value = blown * 0.0034 % 100;
    contact.uniforms.near.value = mist?.near ?? 0;
    contact.uniforms.shade.value = mist?.shade ?? 0;
    last.uniforms.stand.value.copy(view.matrixWorld);
    if (mist) { contact.uniforms.centre.value.copy(mist.centre); last.uniforms.mistColour.value.copy(mist.colour); last.uniforms.sunAt.value.copy(mist.sunAt); last.uniforms.sunColour.value.copy(mist.sun); }
    // Without contact shadows there is nothing to soften, so mist alone costs little and can always stay.
    run(contact, full, near[touching ? 0 : 1]);
    if (touching) run(soften, near[0], near[1]);
  }
  if (glowing) {
    run(bright, full, steps[0]);
    for (let i = 1; i < steps.length; i++) run(down, steps[i - 1], steps[i]);
    renderer.autoClear = false;
    for (let i = steps.length - 1; i > 0; i--) run(up, steps[i], steps[i - 1]);
    renderer.autoClear = true;
  }
  last.uniforms.glowMap.value = steps[0].texture;
  last.uniforms.glow.value = glowing ? P.glow : 0;
  last.uniforms.closeIn.value = touching ? P.contact : mist?.thick ? 1 : 0;
  last.uniforms.rays.value = mist?.rays ?? 0;
  last.uniforms.time.value = performance.now() % 1000;
  run(last, full, null);
}
