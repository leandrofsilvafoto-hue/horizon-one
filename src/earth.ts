// Two far-off things only the opening film shows: Earth, and the galaxy the Long Patience flies to.
import * as T from 'three';
import { LOOK } from './look.ts';
import dayFile from './scans/earth-day.jpg';
import lightsFile from './scans/earth-lights.jpg';
import { image } from './surfaces.ts';
import { renderer } from './view.ts';
import { NOISE } from './world.ts';

const F = LOOK.film, colour = (c: string) => ({ value: new T.Color(c) });
/** Pictures from space of Europe and Africa, by day and at night: 65 west to 75 east, 30 south to 80 north. Nothing else is ever in view. */
const day = { value: image(dayFile, 20) }, lights = { value: image(lightsFile, 0) };
const RADIUS = 2000;

/** Clouds and star clouds are too slow to work out for every frame, so each is painted once onto a sheet. `p` runs from 0 to 1. */
const painted: T.WebGLRenderTarget[] = [];
function paint(wide: number, high: number, body: string, type: T.TextureDataType, uniforms: Record<string, T.IUniform> = {}): { value: T.Texture } {
  const sheet = new T.WebGLRenderTarget(wide, high, { type, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, anisotropy: 4 }), room = new T.Scene();
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 p; void main() { p = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 p;\n${NOISE}\n${body}` }));
  quad.frustumCulled = false;
  room.add(quad);
  renderer.setRenderTarget(sheet);
  renderer.render(room, new T.Camera());
  renderer.setRenderTarget(null);
  quad.geometry.dispose();
  quad.material.dispose();
  painted.push(sheet);
  return { value: sheet.texture };
}
/** Weather in red, small puffs in green, for 90 west to 110 east and 50 south to 90 north. Long streaks, pulled about by slower swirls. */
const paintClouds = () => paint(2048, 1434, `void main() {
  float east = (p.x * 200. - 90.) / 57.29578, north = (p.y * 140. - 50.) / 57.29578; vec3 n = vec3(sin(east) * cos(north), sin(north), cos(east) * cos(north));
  vec3 q = n * vec3(3.2, 5.2, 3.2), pull = vec3(cloud(q + 3.), cloud(q + 17.), cloud(q + 31.)) - .5;
  gl_FragColor = vec4(cloud(n * vec3(6., 11., 6.) + pull * 3.4), cloud(n * 38. + pull * 9.), 0., 1.);
}`, T.UnsignedByteType);

export function makeEarth(sunWay: { value: T.Vector3 }): T.Mesh {
  const view = 'varying vec3 d, w; varying mat3 spin; void main() { d = normalize(position); spin = mat3(modelMatrix); vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }';
  const earth = new T.Mesh(new T.SphereGeometry(RADIUS, 160, 100), new T.ShaderMaterial({
    uniforms: { day, lights, clouds: paintClouds(), sunWay, air: colour(F.earthAir), lamp: colour(F.city) }, vertexShader: view,
    fragmentShader: `uniform sampler2D day, lights, clouds; uniform vec3 sunWay, air, lamp; varying vec3 d, w; varying mat3 spin;
      void main() {
        vec3 n = normalize(d), up = normalize(spin * n), see = normalize(cameraPosition - w);
        vec2 place = vec2(atan(n.x, n.z), asin(clamp(n.y, -1., 1.))) * 57.29578, at = (place + vec2(65., 30.)) / vec2(140., 110.);
        vec2 inside = smoothstep(vec2(0.), vec2(.04), at) * smoothstep(vec2(1.), vec2(.96), at); float known = inside.x * inside.y;
        vec3 ground = mix(vec3(.004, .012, .035), pow(texture2D(day, at).rgb, vec3(2.2)), known);
        float sea = smoothstep(.0, .05, ground.b - ground.r * 1.15) * (1. - smoothstep(.12, .3, ground.r));
        vec2 weather = texture2D(clouds, (place + vec2(90., 50.)) / vec2(200., 140.)).rg; float puffs = weather.y, cover = smoothstep(.5, .74, weather.x + (puffs - .5) * .42);
        float high = dot(up, sunWay), sun = smoothstep(-.09, .3, high) * (.25 + .75 * max(high, 0.));
        vec3 light = mix(vec3(1., .5, .28), vec3(1.), smoothstep(.0, .3, high)) * sun * 2.5;
        float glint = pow(max(dot(reflect(-sunWay, up), see), 0.), 26.) * sea * smoothstep(0., .2, high);
        vec3 c = ground * .95 * light + vec3(1., .82, .6) * glint * .5;
        c = mix(c, vec3(.78, .82, .86) * light * (.7 + .5 * puffs), cover * .93);
        // Cities after dark.
        float dark = 1. - smoothstep(-.12, .1, high), town = texture2D(lights, at).r * known;
        c += lamp * (pow(town, 1.25) * 3.4 + pow(town, 3.) * 5.) * dark * (1. - cover * .75) + vec3(.004, .007, .014) * dark;
        float edge = pow(1. - clamp(dot(up, see), 0., 1.), 2.6);
        gl_FragColor = vec4(mix(c, air * (smoothstep(-.25, .45, high) * 1.15 + .012), edge * .75), 1.);
      }`,
  }));
  earth.add(new T.Mesh(new T.SphereGeometry(RADIUS * 1.02, 120, 80), new T.ShaderMaterial({
    side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { sunWay, air: colour(F.earthAir) }, vertexShader: view,
    fragmentShader: `uniform vec3 sunWay, air; varying vec3 d, w; varying mat3 spin;
      void main() { vec3 o = normalize(spin * d); float thin = max(-dot(o, normalize(cameraPosition - w)), 0.); gl_FragColor = vec4(air * pow(thin * 4.8, 2.2) * smoothstep(-.3, .4, dot(o, sunWay)) * 1.2, 1.); }`,
  })));
  return earth;
}
const face = new T.Quaternion(), X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0);
/** Turn Earth so that this place, in degrees north and east, is the nearest to the eye. */
export function turnEarth(earth: T.Object3D, eye: T.Vector3, north: number, east: number, lean = 0): void {
  earth.lookAt(eye);
  earth.rotateZ(lean);
  earth.quaternion.multiply(face.setFromAxisAngle(X, north * Math.PI / 180)).multiply(face.setFromAxisAngle(Y, -east * Math.PI / 180));
}

/** A spiral of stars on a flat sheet, 2 wide. It only adds light, so its edges never show. */
export function makeGalaxy(): T.Mesh {
  const map = paint(1536, 1536, `uniform vec3 core, arms, nursery;
    void main() {
      vec2 q = p * 2. - 1.; float r = length(q);
      float mist = cloud(vec3(q * 5., 2.)) - .5, fine = cloud(vec3(q * 19., 7.)) - .5, turn = atan(q.y, q.x) - 3.1 * log(r + .05) + mist * 1.5;
      float arm = pow(max(.5 + .5 * cos(turn * 2.), 0.), 2.2), spur = pow(max(.5 + .5 * cos(turn * 5. + 1.), 0.), 3.) * .3, lane = pow(max(.5 + .5 * cos(turn * 2. + 1.05), 0.), 7.);
      float fall = exp(-r * 3.3) * smoothstep(1., .55, r), body = (.1 + arm + spur) * fall * (1. + fine * 2.2) * (1. - .75 * lane * smoothstep(.06, .2, r));
      float heart = (exp(-r * r * 190.) * 1.5 + exp(-r * 13.) * .8) * smoothstep(1., .8, r), pink = smoothstep(.62, .76, cloud(vec3(q * 24., 40.))) * arm * fall * 2.2;
      gl_FragColor = vec4(mix(arms, core, exp(-r * 5.5)) * max(body, 0.) * 1.7 + core * heart + nursery * pink, smoothstep(.02, .2, fall * (.2 + arm)));
    }`, T.HalfFloatType, { core: colour(F.galaxy[0]), arms: colour(F.galaxy[1]), nursery: colour(F.galaxy[2]) });
  const galaxy = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { map, arms: colour(F.galaxy[1]) },
    vertexShader: 'varying vec2 p; void main() { p = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // The single stars are added here, so that they stay sharp.
    fragmentShader: `uniform sampler2D map; uniform vec3 arms; varying vec2 p;\n${NOISE}
      void main() { vec4 c = texture2D(map, p); gl_FragColor = vec4(c.rgb + arms * pow(hash(floor(vec3(p * 840., 3.))), 26.) * c.a * 1.3, 0.); }`,
  }));
  galaxy.frustumCulled = false;
  galaxy.renderOrder = -1;
  return galaxy;
}

/** The burn behind the mothership's seven engines. Rows of [radius, x, y, z where it starts]. */
export function makeBurn(engines: [number, number, number, number][], long: number): T.Group {
  const burn = new T.Group(), material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { hot: colour(LOOK.ship.flame[0]), cool: colour(LOOK.ship.flame[1]) },
    vertexShader: 'varying vec3 n, see; varying float back; void main() { back = uv.y; vec4 v = modelViewMatrix * vec4(position, 1.); see = -v.xyz; n = normalMatrix * normal; gl_Position = projectionMatrix * v; }',
    fragmentShader: 'uniform vec3 hot, cool; varying vec3 n, see; varying float back; void main() { float f = abs(dot(normalize(n), normalize(see))), k = pow(max(1. - back, 0.), 2.4) * smoothstep(0., .16, back) * pow(f, 2.6); gl_FragColor = vec4(mix(cool, hot, k * k) * k * 1.7, 1.); }',
  });
  for (const [r, x, y, z] of engines) {
    const flame = new T.Mesh(new T.CylinderGeometry(r * 0.25, r * 0.92, long * r, 28, 12, true).rotateX(-Math.PI / 2), material);
    flame.position.set(x, y, z - long * r / 2);
    const core = new T.Mesh(flame.geometry, material); // a second, thinner flame inside
    core.scale.set(0.45, 0.45, 0.6);
    core.position.set(x, y, z - long * r * 0.3);
    burn.add(flame, core);
  }
  return burn;
}
/** Give the pictures' graphics memory back. They stay loaded, so the film can be seen again. */
export function putEarthAway(): void { day.value.dispose(); lights.value.dispose(); painted.splice(0).forEach(p => p.dispose()); }
