// The HELIX ship: a long white hull, a black glass nose, and four teardrop engine pods on curved wings that swivel to land.
// The nose points along +z. y = 0 is the ground when it stands on its legs.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawEmblem } from './helix.ts';
import { LOOK } from './look.ts';
import { clamp, lerp } from './maths.ts';
import { around, as, ball, box, hoop, lit, meshes, model, part, pipe, tube, turned, type Finish, type Part, type Spot } from './models.ts';
import { ARMOUR, lifted, roundBody, sheet, shell, through, wing, type Edge, type Rib } from './surface.ts';

const { sin, cos, abs, sign, max, PI } = Math;
const C = LOOK.model, WHITE = C.hull, GREY = LOOK.ship.grey, BLACK = LOOK.ship.black;
const GLOSS: Finish = [0.85, 0.07, 0, 0], GEAR: Finish = [0.8, 0.45, 0.5, 0], SATIN: Finish = [0.35, 0.42, 0, 0], STRIPE: Finish = [0.2, 0.4, 0, 0];

/* ---------- The shape of the hull ---------- */

const MIDDLE = 3.75; // height of the hull's centre line when landed
// From nose to tail: [along, half width, height above the centre line, depth below it, centre line shift]
const STATIONS = [
  [9.8, 0.03, 0.03, 0.03, -0.74], [9.6, 0.34, 0.17, 0.2, -0.71], [9.1, 0.68, 0.38, 0.4, -0.63], [8, 1.12, 0.84, 0.68, -0.43], [6.4, 1.56, 1.34, 0.98, -0.18], [4.4, 1.92, 1.68, 1.24, -0.03],
  [1.6, 2.14, 1.8, 1.42, 0], [-1.6, 2.12, 1.76, 1.42, 0.02], [-4.6, 1.86, 1.56, 1.22, 0.1], [-7.2, 1.44, 1.24, 0.94, 0.22], [-9.2, 1.04, 0.92, 0.7, 0.32]];
/** A point on the hull. a goes from 0 on top, to PI underneath; negative is the other side. */
const skin = lifted((z, a) => {
  const [w, up, down, shift] = [1, 2, 3, 4].map(k => through(STATIONS, z, k)), s = sin(a), c = cos(a), round = 2 / 2.2;
  return [w * sign(s) * abs(s) ** round, MIDDLE + shift + (c > 0 ? up : down) * sign(c) * abs(c) ** round, z];
});
/** Long seams that sweep from nose to tail. The shells lie between them. */
const seam = (...rows: number[][]) => (z: number) => through(rows, z, 1);
const SHOULDER = seam([9.4, 1.3], [6, 1.06], [2, 0.98], [-3, 0.94], [-9, 0.8]), FLANK = seam([9.4, 1.72], [6, 1.84], [1, 1.93], [-9, 1.98]), KEEL = seam([9.4, 2.15], [6, 2.45], [0, 2.62], [-9, 2.5]);
const canopy = (z: number) => z > 4.9 ? 0.96 * Math.min(1, (z - 4.9) / 3.1) ** 0.6 : 0;
const past = (e: (z: number) => number, gap: number): Edge => z => e(z) + gap / through(STATIONS, z, 1);
const TOP: Edge = z => max(z > 4.9 ? canopy(z) + 0.05 / through(STATIONS, z, 1) : 0, 0.17);

const SLANT = 0.42;
const plate = (s: 1 | -1, z0: number, z1: number, a0: Edge, a1: Edge, colour: string, lift = 0.12) => shell(skin, z0, z1, a0, a1, colour, { side: s, lift, slant: SLANT });
const both = (make: (side: 1 | -1) => Part[]): Part[] => [...make(1), ...make(-1)];

/** Engine pods, by their hinge: a wide low pair in front, a high pair behind. */
const PODS: Spot[] = [[4.5, 3.75, -1.2], [-4.5, 3.75, -1.2], [3.75, 5.45, -6.3], [-3.75, 5.45, -6.3]];
const ROOT = 4.1; // where the wings leave the hull
/** The wing that carries a pod. It leaves the hull level and curves up to the hinge. */
const ribs = ([px, py, pz]: Spot) => (t: number): Rib => {
  const s = sign(px), melt = max(0, 1 - t * 1.5), tip = max(0, t - 0.6) / 0.4;
  return { x: s * lerp(1.35, abs(px) - 0.9, t), y: ROOT + (py - ROOT) * t * t * (3 - 2 * t), z: pz + 0.45 * (1 - t) ** 2, chord: 1.5 + 0.7 * (1 - t) + 2.1 * melt ** 3 + 0.25 * tip ** 3, thick: 0.4 + 1 * melt ** 3 + 0.35 * tip ** 3 };
};

/* ---------- The hull ---------- */

let seed = 5;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** A plain block, for small machinery where a bevel would never be seen. */
const block = (w: number, h: number, d: number, colour: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): Part => as(GEAR, part(new T.BoxGeometry(w, h, d), [colour, x, y, z, rx, ry, rz]));
const ringOf = (radius: number, thick: number, colour: string, x: number, y: number, z: number): Part => part(new T.TorusGeometry(radius, thick, 6, 30), [colour, x, y, z]);

/** Machinery in the gaps between the plates. */
function gear(z0: number, z1: number, a0: number, a1: number, count: number): Part[] {
  return Array.from({ length: count }, () => {
    const z = lerp(z0, z1, random()), a = lerp(a0, a1, random()), [x, y] = skin(z, a, 0.01), long = 0.12 + random() * 0.4, pick = random();
    const shape = pick < 0.6 ? block(0.1 + random() * 0.14, 0.08 + random() * 0.18, long, pick < 0.3 ? C.frame : C.metal, x, y, z, 0, 0, -a) : tube(0.04 + random() * 0.04, 0.05, long, 6, C.metal, x, y, z, PI / 2);
    return as(GEAR, shape);
  });
}

function hull(accent: string): Part[] {
  seed = 5;
  const rings = [9.8, 9.7, 9.5, 9.2, ...Array.from({ length: 40 }, (_, i) => lerp(8.8, -9.2, i / 39))], turnsAround = Array.from({ length: 41 }, (_, i) => -PI + i / 40 * 2 * PI);
  const p: Part[] = [
    as([0.6, 0.5, 0.5, 0], part(sheet([...rings.map(z => turnsAround.map(a => skin(z, a))), turnsAround.map((): Spot => [0, MIDDLE + 0.42, -8.9])], true), [C.dark])),
    // Nose: a black heat-proof tip, and one sheet of black glass that narrows to a point over the cockpit.
    ...both(s => [shell(skin, 9.72, 8.95, 0, PI, BLACK, { side: s, lift: 0.07, round: 0.05, finish: SATIN })]),
    as(SATIN, ball(0.21, BLACK, 0, MIDDLE - 0.72, 9.62)),
    shell(skin, 8.9, 4.95, z => -canopy(z), canopy, C.solarCell, { lift: 0.09, round: 0.3, finish: GLOSS }),
  ];
  p.push(...both(s => [
    // Four long shells down each shoulder, side and lower side. Their ends all lean the same way.
    plate(s, 8.75, 3.1, TOP, SHOULDER, WHITE), plate(s, 3, -2.7, TOP, SHOULDER, WHITE), plate(s, -2.8, -8.7, TOP, SHOULDER, WHITE),
    plate(s, 8.75, 3.35, past(SHOULDER, 0.09), FLANK, WHITE), plate(s, s > 0 ? 0.7 : 3.25, -3.6, past(SHOULDER, 0.09), FLANK, WHITE), plate(s, -3.7, -8.6, past(SHOULDER, 0.09), FLANK, WHITE),
    plate(s, 8.6, 3.35, past(FLANK, 0.06), KEEL, GREY), plate(s, 3.25, -3.6, past(FLANK, 0.06), KEEL, GREY), plate(s, -3.7, -8.2, past(FLANK, 0.06), KEEL, GREY),
    // The house colour runs along the shoulder seam from nose to tail.
    shell(skin, 8.4, -8.5, past(SHOULDER, 0.03), past(SHOULDER, 0.06), accent, { side: s, lift: 0.07, finish: STRIPE }),
    // One long window, running lights, and a little bare machinery at the tail.
    shell(skin, 8, 6.35, 1.3, 1.4, C.window, { side: s, lift: 0.135, slant: SLANT, finish: [0, 0.5, 0, 2.6] }),
    lit(ball(0.07, s > 0 ? LOOK.ship.starboard : LOOK.ship.port, ...skin(7.4, s * 1.62, 0.13)), 7),
    ...gear(-8.8, -9.15, s * 0.3, s * 2.8, 22),
  ]));
  // The spine: a dark groove, a long blister over the tanks, a round hatch, and a swept fin.
  const top = (z: number, lift = 0) => skin(z, 0, lift)[1];
  p.push(
    shell(skin, 4.7, -8.6, -0.15, 0.15, BLACK, { lift: 0.04, finish: SATIN }),
    turned([[0, -3.1], [0.12, -3], [0.27, -2.4], [0.4, -1.2], [0.46, 0.2], [0.42, 1.1], [0.27, 1.75], [0.12, 2], [0, 2.05]], 28, WHITE, 0, top(-1.8) + 0.02, -1.8, PI / 2), hoop(0.455, 0.022, accent, 0, top(-1.8) + 0.02, -1.55, 0),
    tube(0.56, 0.66, 0.2, 36, WHITE, 0, top(2, 0.1), 2), hoop(0.42, 0.03, accent, 0, top(2, 0.21), 2), as(SATIN, tube(0.36, 0.36, 0.04, 28, C.dark, 0, top(2, 0.21), 2)),
    fin(), lit(ball(0.06, C.signal, 0, 7.02, -8.12), 7),
  );
  // Belly: a dark heat shield, and two strips of light.
  p.push(...both(s => [
    shell(skin, 8.4, 0.1, past(KEEL, 0.06), PI, BLACK, { side: s, lift: 0.07, slant: SLANT, finish: [0.35, 0.6, 0.5, 0] }), shell(skin, 0, -8, past(KEEL, 0.06), PI, BLACK, { side: s, lift: 0.07, slant: SLANT, finish: [0.35, 0.6, 0.5, 0] }),
    ...[2.4, -0.4].map(z => { const [x, y] = skin(z, s * 2.8, 0.08); return lit(box(0.1, 0.05, 1, C.lamp, x, y, z), 3.5); })]));
  // Wings out to the engine pods, with a band of the house colour near the tip.
  p.push(...PODS.flatMap(at => {
    const rib = ribs(at), s = sign(at[0]);
    return [wing(rib, 0, 1, 12, WHITE), wing(rib, 0.76, 0.81, 2, accent, STRIPE, 0.012), as(GEAR, tube(0.42, 0.42, 0.4, 24, C.frame, s * (abs(at[0]) - 0.95), at[1], at[2], 0, 0, PI / 2))];
  }));
  // Two fixed engines at the tail.
  p.push(...both(s => bell(s * 0.5, MIDDLE + 0.42, -9, 0.46)));
  // The door on the left side, with a lit frame.
  const [x, y] = skin(2, 1.38);
  p.push(as([0, 0.8, 0, 0], box(0.1, 1.5, 1.6, C.dark, x + 0.03, y - 0.25, 2)), ...[2.98, 1.02].flatMap(z => [pipe(0.045, C.metal, skin(z, 1.1, 0.05), skin(z, 1.45, 0.07), skin(z, 1.85, 0.05))]), lit(box(0.06, 1.1, 1.1, C.window, x + 0.07, y - 0.12, 2), 0.7), lit(box(0.08, 0.06, 1.5, C.window, x + 0.14, y + 0.52, 2), 4.5));
  return p;
}
/** A tail fin, swept back: a wing stood on its end. */
function fin(): Part {
  const blade = wing(t => ({ x: t * 1.7, y: 0, z: -t * 1.35, chord: 0.85 + 1.7 * (1 - t) ** 2.2, thick: 0.13 + 0.3 * (1 - t) ** 4 }), 0, 1, 14, WHITE);
  blade.shape.rotateZ(PI / 2);
  return { ...blade, at: [0, 5.25, -6.7] };
}

/** An engine bell facing backwards. */
const bell = (x: number, y: number, z: number, r: number): Part[] => [
  turned([[r * 0.5, 0.2], [r * 0.62, 0.05], [r * 0.95, -0.7], [r * 1.02, -0.72], [r * 0.72, 0.1], [r * 0.7, 0.3]], 32, C.metal, x, y, z, PI / 2),
  ringOf(r * 0.86, 0.035, C.dark, x, y, z - 0.4), ringOf(r * 0.76, 0.03, C.dark, x, y, z - 0.18)];

/* ---------- Boosters, legs, ramp ---------- */

const POD = [[2.3, 1.02], [1.9, 1.16], [1.1, 1.25], [0.2, 1.24], [-0.8, 1.12], [-1.6, 0.93], [-2.1, 0.8]]; // [along, radius]
const podSkin = roundBody(POD);
/** A side booster, centred on its hinge, blowing backwards along -z. One teardrop from the intake to the nozzle. */
function booster(side: 1 | -1, accent: string): Part[] {
  const lie = (points: [number, number][], colour: string, finish?: Finish) => { const p = turned([...points].reverse(), 44, colour, 0, 0, 0, PI / 2); return finish ? as(finish, p) : p; };
  const p: Part[] = [
    lie([[0, 1.5], [0.4, 1.5], [0.76, 1.3], [1.16, 1.2], [1.16, 0.4], [1.04, -0.8], [0.84, -1.7], [0.7, -2.05], [0, -2.05]], C.dark, GEAR),
    // A thick rounded intake lip, with a fan and a white hub inside.
    lie([[0.72, 1.25], [0.78, 1.8], [0.88, 2.2], [0.98, 2.36], [1.08, 2.36], [1.17, 2.2], [1.23, 1.85], [1.26, 1.45], [1.24, 1.38], [1.14, 1.36]], WHITE, ARMOUR), lie([[0, 2.02], [0.1, 1.99], [0.22, 1.84], [0.3, 1.6], [0.32, 1.3]], WHITE, ARMOUR),
    ...around(18, (a, x, z) => [as(GEAR, part(new T.BoxGeometry(0.03, 0.5, 0.26), [C.metal, x * 0.54, z * 0.54, 1.5, 0, 0.7, -a]))]),
    ringOf(1.19, 0.035, accent, 0, 0, 1.3),
    ...bell(0, 0, -1.95, 0.76),
  ];
  // Three long shells wrap the body. Behind them, dark petals close in on the nozzle.
  for (let i = 0; i < 3; i++) p.push(shell(podSkin, 1.22, -1.25, i * 2 * PI / 3 - 0.98 + side * 0.3, i * 2 * PI / 3 + 0.98 + side * 0.3, WHITE, { lift: 0.05, round: 0.36 }));
  for (let i = 0; i < 9; i++) p.push(shell(podSkin, -1.33, -2.02, (i - 0.45) * 2 * PI / 9, (i + 0.45) * 2 * PI / 9, i % 3 ? C.dark : GREY, { lift: 0.04, round: 0.16, finish: SATIN }));
  p.push(tube(0.34, 0.46, 0.14, 32, WHITE, side * 1.3, 0, 0, 0, 0, -side * PI / 2), as(STRIPE, tube(0.2, 0.2, 0.04, 24, accent, side * 1.38, 0, 0, 0, 0, PI / 2)), as(GEAR, tube(0.46, 0.46, 0.5, 28, C.frame, -side * 1.02, 0, 0, 0, 0, PI / 2)),
    lit(ball(0.06, side > 0 ? LOOK.ship.starboard : LOOK.ship.port, side * 0.86, 0.9, 1.7), 7));
  return p;
}

const LEGS: [number, number][] = [[1.2, 4.5], [-1.2, 4.5], [1.1, -4.7], [-1.1, -4.7]];
const TUCK = 1.95; // how far a leg slides up into the hull
function leg(x: number, z: number): Part[] {
  const s = sign(x), k = sign(z);
  return [
    // A white sleeve that narrows to the ankle, the bright strut inside it, and a curved brace behind.
    as([0.9, 0.25, 0, 0], tube(0.09, 0.09, 1.7, 18, C.metal, s * 0.25, 1.1, 0, 0, 0, s * 0.2)), as(ARMOUR, turned([[0.11, -0.85], [0.15, -0.83], [0.2, -0.45], [0.27, 0.2], [0.3, 0.8], [0.3, 1.15], [0, 1.15]], 28, WHITE, s * 0.1, 1.75, 0, 0, 0, s * 0.2)),
    pipe(0.05, C.metal, [s * 0.38, 0.4, k * -0.05], [s * 0.3, 0.8, k * -0.36], [s * 0.1, 1.5, k * -0.5], [s * -0.1, 2.2, k * -0.42]),
    as(GEAR, ball(0.14, C.frame, s * 0.42, 0.3, 0)), turned([[0, 0], [0.56, 0], [0.63, 0.04], [0.62, 0.08], [0.5, 0.17], [0.32, 0.23], [0.16, 0.3], [0, 0.3]], 32, WHITE, s * 0.42, 0, 0), as(GEAR, hoop(0.62, 0.035, C.dark, s * 0.42, 0.04, 0))];
}

export const RAMP = { x: 2.16, y: 2.8, z: 2, length: 4.5 }; // where the ramp hinges, from the ship's middle
const RAMP_DOWN = Math.asin((RAMP.y - 0.06) / RAMP.length);
const HATCH = 3.3; // where the hatch's front edge is
export const RAMP_SLOPE = Math.tan(RAMP_DOWN);
/** Lies along +x from its hinge when level. */
const ramp = (accent: string): Part[] => [
  as(ARMOUR, box(RAMP.length, 0.1, 1.7, WHITE, RAMP.length / 2, -0.05, 0)), as(GEAR, box(RAMP.length - 0.2, 0.03, 1.2, C.dark, RAMP.length / 2, 0.01, 0)),
  ...Array.from({ length: 10 }, (_, i) => block(0.05, 0.03, 1.15, C.frame, 0.35 + i * 0.42, 0.04, 0)), ...[-0.68, 0.68].map(z => lit(box(RAMP.length - 0.3, 0.05, 0.05, C.lamp, RAMP.length / 2, 0.03, z), 3)), as([0.2, 0.4, 0, 0], box(0.12, 0.11, 1.5, accent, RAMP.length - 0.05, -0.05, 0))];

/* ---------- Lettering ---------- */

const words = new Map<string, T.Material>();
/** Letters painted on the hull. */
function painted(text: string): T.Material {
  if (!words.has(text)) {
    const c = document.createElement('canvas'), x = c.getContext('2d')!;
    c.width = 640; c.height = 256;
    x.fillStyle = LOOK.ship.letters;
    x.font = `${text === 'HELIX' ? 104 : 190}px Michroma, sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (text === 'HELIX') { drawEmblem(x, 20, 40, 180, LOOK.ship.letters); x.fillText(text, 388, 140, 470); }
    else x.fillText(text, 320, 146, 600);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    words.set(text, new T.MeshStandardMaterial({ map, roughness: 0.5, transparent: true, alphaTest: 0.08, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  }
  return words.get(text)!;
}
/** A patch of hull that carries letters, following its curve. */
function lettering(text: string, side: 1 | -1, z: number, wide: number, a0: number, a1: number): T.Mesh {
  const N = 12, M = 6, points: Spot[][] = [], uv: number[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    points.push(Array.from({ length: M + 1 }, (_, j) => skin(z + side * (0.5 - u) * wide, side * lerp(a0, a1, j / M), 0.145)));
    for (let j = 0; j <= M; j++) uv.push(u, 1 - j / M);
  }
  const g = new T.BufferGeometry(), index: number[] = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
  g.setAttribute('position', new T.Float32BufferAttribute(points.flat(2), 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return new T.Mesh(g, painted(text));
}

/* ---------- Engine flame ---------- */

const flameShape = new T.CylinderGeometry(1, 0.32, 1, 28, 12, true).translate(0, -0.5, 0).rotateX(PI / 2); // from the nozzle back along -z
/** Soft blue-white exhaust. Brightest at the nozzle, with standing ripples like a real engine. */
function flameMaterial(): T.ShaderMaterial {
  return new T.ShaderMaterial({
    uniforms: { thrust: { value: 0 }, time: { value: 0 }, hot: { value: new T.Color(LOOK.ship.flame[0]) }, cool: { value: new T.Color(LOOK.ship.flame[1]) } },
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    vertexShader: 'varying float back; varying vec3 n, see; void main() { back = -position.z; vec4 v = modelViewMatrix * vec4(position, 1.); see = -v.xyz; n = normalMatrix * vec3(position.xy, 0.); gl_Position = projectionMatrix * v; }',
    fragmentShader: `uniform float thrust, time; uniform vec3 hot, cool; varying float back; varying vec3 n, see;
      void main() {
        float facing = abs(dot(normalize(n), normalize(see))), core = pow(facing, 2.5), fade = pow(1. - back, 1.7);
        float ripple = .8 + .2 * sin(back * 34. - time * 60.) * (1. - back);
        gl_FragColor = vec4((mix(cool, hot, core * fade) * (core * 5. + .35) * fade * ripple) * thrust, 1.);
      }`,
  });
}

/* ---------- Shadow ---------- */

/** Plain shapes that cast the ship's shadow in place of the detailed ones, which would cost the iPad ten times as much for the same outline. They sit just under the armour and are never seen themselves. */
const unseen = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
function shadowOf(detailed: T.Group, shape: T.BufferGeometry): void {
  for (const o of detailed.children) o.castShadow = false;
  const mesh = new T.Mesh(shape, unseen);
  mesh.castShadow = true;
  detailed.add(mesh);
}
function hullOutline(): T.BufferGeometry {
  const rings = Array.from({ length: 15 }, (_, i) => lerp(9.75, -9.2, i / 14)), turnsAround = Array.from({ length: 17 }, (_, i) => -PI + i / 16 * 2 * PI);
  const parts = [sheet(rings.map(z => turnsAround.map(a => skin(z, a))), true), ...PODS.map(at => wing(ribs(at), 0.1, 1, 4, WHITE).shape), fin().shape.translate(...fin().at)];
  for (const g of parts) g.deleteAttribute('uv');
  return mergeGeometries(parts);
}
const podOutline = () => new T.LatheGeometry([[0, -2.65], [0.76, -2.65], ...[...POD].reverse().map(([z, r]) => [r - 0.03, z]), [0.8, 2.3], [0, 1.5]].map(([r, y]) => new T.Vector2(r, y)), 20).rotateX(PI / 2);

/* ---------- The whole ship ---------- */

export type Ship = {
  group: T.Group;
  /** boosters: 0 blows backwards, 1 blows down. legs and ramp: 0 stowed, 1 out. main and lift: engine power, 0 to 1. */
  pose(p: { boosters: number; legs: number; ramp: number; main: number; lift: number; time: number }): void;
  discard(): void;
};
export const LANDED = { boosters: 1, legs: 1, ramp: 0, main: 0, lift: 0, time: 0 };

export function makeShip(accent: string, number = '01'): Ship {
  const group = new T.Group(), body = meshes(model(hull(accent)));
  const flames: { mesh: T.Mesh; material: T.ShaderMaterial; radius: number; long: number; lift: boolean }[] = [];
  const flame = (to: T.Object3D, x: number, y: number, z: number, radius: number, long: number, lift: boolean) => {
    const material = flameMaterial(), mesh = new T.Mesh(flameShape, material);
    mesh.position.set(x, y, z);
    mesh.renderOrder = 3;
    to.add(mesh);
    flames.push({ mesh, material, radius, long, lift });
  };
  shadowOf(body, hullOutline());
  group.add(body);
  for (const s of [1, -1] as const) {
    group.add(lettering('HELIX', s, 5, 2.1, 1.16, 1.58), lettering(number, s, -5, 1.6, 1.16, 1.68));
    flame(group, s * 0.5, MIDDLE + 0.42, -9.6, 0.4, 8, false);
  }
  const shapes = { 1: model(booster(1, accent)), '-1': model(booster(-1, accent)) };
  const pods = PODS.map(([x, y, z], i) => {
    const pod = meshes(shapes[x > 0 ? 1 : -1]);
    shadowOf(pod, podOutline());
    pod.position.set(x, y, z);
    pod.scale.setScalar(i < 2 ? 1 : 0.86);
    flame(pod, 0, 0, -2.6, 0.7, 9, true);
    group.add(pod);
    return pod;
  });
  const legs = LEGS.map(([x, z]) => { const l = meshes(model(leg(x, z))); l.position.set(x, 0, z); group.add(l); return l; });
  const door = meshes(model(ramp(accent)));
  door.position.set(RAMP.x, RAMP.y, RAMP.z);
  door.rotation.z = -RAMP_DOWN;
  // The hatch is a piece of the hull's own skin. Its front edge stays put while the rest slides into the hull.
  const hatch = meshes(model([{ ...shell(skin, 3.25, 0.8, past(SHOULDER, 0.09), FLANK, WHITE, { slant: SLANT, lift: 0.15 }), at: [0, 0, -HATCH] }]));
  group.add(door, hatch);
  const ship: Ship = {
    group,
    pose({ boosters, legs: out, ramp: down, main, lift, time }) {
      for (const pod of pods) pod.rotation.x = -PI / 2 * boosters;
      for (const l of legs) { l.position.y = (1 - out) * TUCK; l.visible = out > 0.02; }
      const open = clamp(down / 0.45, 0, 1), slid = clamp((down - 0.3) / 0.7, 0, 1);
      hatch.visible = open < 1;
      hatch.position.set(-0.12 * Math.min(1, open * 4), 0, HATCH);
      hatch.scale.z = Math.max(0.01, 1 - open);
      door.visible = slid > 0;
      door.scale.x = Math.max(0.01, slid); // it glides out from under the doorway
      for (const f of flames) {
        const power = f.lift ? lift : main;
        f.mesh.visible = power > 0.01;
        f.mesh.scale.set(f.radius, f.radius, f.long * power * (0.94 + 0.06 * sin(time * 71 + f.radius * 9)));
        f.material.uniforms.thrust.value = Math.min(1, power * 1.4);
        f.material.uniforms.time.value = time;
      }
    },
    discard() {
      group.removeFromParent();
      group.traverse(o => { if (o instanceof T.Mesh && o.geometry !== flameShape) o.geometry.dispose(); });
      for (const f of flames) f.material.dispose();
    },
  };
  ship.pose(LANDED);
  return ship;
}
