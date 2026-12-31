// The Long Patience: HELIX's mothership. 320 metres long, it carries the crew asleep, and hangars with landers for every planet to come.
// The nose points along +z. The turning ring's middle is at 0, 0, RING_AT. Each stretch of the ship is its own mesh, so a close shot draws only what it sees.
import * as T from 'three';
import { simpler } from './far.ts';
import { LOOK } from './look.ts';
import { lerp } from './maths.ts';
import { around, as, box, decal, meshes, model, type Decal, type Part, type Spot } from './models.ts';
import shadeFile from './scans/carrier-shade.bin?url';
import { kitMaterial } from './surfaces.ts';
import {
  BARE, CLOTH, FOIL, PAINTED, PLATE, WHITES, armoured, bar, beacon, beam, brick, clutter, dish, drum, engine, goldTank, hose, longTank, padded, pane, pick, random, restart, shell, wallClutter, slab, solid, spun, sweep, truss,
} from './carrier-kit.ts';

const { sin, cos, PI, hypot, atan2 } = Math;
const C = LOOK.model, WHITE = C.hull, PALE = LOOK.ship.pale, GREY = LOOK.ship.grey, DARK = C.dark, ORANGE = C.signal, GOLD = LOOK.ship.gold;
export const RING_AT = 92, RING = 38;
/** The hangar is open from one side of the ship to the other, with a force field across each opening. Two landers stand on its deck, `out` metres from the middle, at the two bays. They face the starboard opening. */
export const HANGAR = { from: 14, to: 66, deck: -8, roof: 6.5, out: 5, bays: [27, 53] };
const both = <X>(make: (s: 1 | -1) => X[]): X[] => [...make(1), ...make(-1)];

/** Letters on the side of the ship, bent around it. */
function name(text: string, long: number, high: number, r: number, z: number, side: 1 | -1, lift = 0, colour: string = DARK): Decal {
  const d = decal(text, long, high, [0, 0, 0], 0, 0, colour);
  d.shape.dispose();
  const g = new T.PlaneGeometry(long, high, 1, 8), p = g.attributes.position as T.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const a = p.getY(i) / r + lift; p.setXYZ(i, side * cos(a) * r, sin(a) * r, z - side * p.getX(i)); }
  g.computeVertexNormals();
  d.shape = g;
  return d;
}

/* ---------- Command deck ---------- */

function head(): [Part[], Decal[]] {
  restart(3);
  const p: Part[] = [
    // The docking port at the very front.
    spun([[0, 150], [2.6, 150], [3, 149.6], [3, 148], [4.4, 147.4], [4.6, 146], [4, 145], [0, 145]], 32, C.metal), spun([[2, 150.4], [2.3, 150.4], [2.5, 149.8], [2, 149.8]], 32, ORANGE, PAINTED), ...around(6, (a, x, y) => [brick(0.8, 0.8, 1.6, DARK, x * 3.3, y * 3.3, 149, a)]),
    // The command deck: a blunt cone, white over black, with two rows of windows all the way around.
    spun([[0, 146], [4.2, 145.6], [8.6, 141], [9.8, 137], [9.8, 133], [8, 130.5], [0, 130.5]], 40, DARK),
    ...around(16, (a, _x, _y, i) => [shell(9.65, 0.4, 133.1, 135.2, a + 0.012, a + 0.38, pick(WHITES)), ...(i % 5 === 3 ? [] : [shell(9.65, 0.45, 137.05, 137.6, a + 0.012, a + 0.38, WHITE)])]),
    ...around(48, (a, x, y, i) => i % 6 === 5 ? [] : [pane(0.95, 0.12, 0.8, x * 9.86, y * 9.86, 136.2, a, i % 7 === 2 ? 0.25 : 3.4)]),
    ...around(12, (a, x, y, i) => [cone(a, i % 3 === 1 ? PALE : WHITE), ...(i % 2 ? [] : [as(PAINTED, box(0.5, 0.5, 4.6, i % 4 ? DARK : ORANGE, x * 7.4, y * 7.4, 143.1, 0, 0, -a))])]),
    ...armoured(6.4, [120.5, 123.4, 126.4, 130.6], 12, 0.2),
    ...around(18, (a, x, y, i) => i % 4 === 1 ? [] : [pane(0.7, 0.14, 0.45, x * 6.75, y * 6.75, 125, a, 2.8)]),
    ...around(4, (a, x, y) => [spun([[0, 128.6], [1.1, 128.8], [1.5, 130.2], [1.1, 132], [0, 132.2]], 14, GOLD, FOIL, x * 7.9, y * 7.9), brick(0.9, 1.4, 2.4, C.frame, x * 7, y * 7, 130.2, a)], PI / 4),
    // Sensors: a round deck of machinery, two big dishes on booms, and masts.
    drum(4.4, 108, 121, C.frame), ...clutter(4.3, 108, 120.5, 0, 2 * PI, 90, 1.4), spun([[4.2, 113], [8, 113.2], [8.2, 113.6], [8, 114], [4.2, 114.2]], 36, GREY, PLATE),
    ...both(s => [
      bar([s * 4, 0, 113.6], [s * 19, 2, 113.6], 0.4, C.metal, BARE, 8), bar([s * 4, 3, 115], [s * 18, 2.4, 113.6], 0.16), bar([s * 4, -3, 112], [s * 18, 1.6, 113.6], 0.16), bar([s * 4, 0, 118], [s * 15, 1.6, 113.6], 0.16),
      ...dish(5.6, s * 20, 3.4, 113.6, [0.75, 0, -s * 0.75]), ...dish(2.6, s * 13, -3, 115, [2.3, 0, -s * 0.5]), bar([s * 13, 1.6, 113.6], [s * 13, -2.4, 115], 0.2),
      beacon(s * 21.2, 1.4, 112.6, s > 0 ? LOOK.ship.starboard : LOOK.ship.port),
      ...[0, 1, 2, 3].map(i => bar([s * (2 + i * 1.2), 7.6, 113.6], [s * (3 + i * 2), 16 + i * (i % 2 ? 3 : 5), 114 - i], 0.09, PALE)),
    ]),
    bar([0, -7, 113.6], [0, -24, 111], 0.14, PALE), beacon(0, -24.2, 111, LOOK.ship.port, 0.3),
  ];
  return [p, both(s => [name('@HELIX', 5.6, 1.7, 6.95, 128.4, s, 0.5)])];
}
/** One plate of the cone behind the docking port. */
function cone(a: number, colour: string): Part {
  const gap = 0.015, wide = 2 * PI / 12, rows = [[8.9, 141.1, 0], [9, 141.2, 0.4], [4.7, 145.7, 0.4], [4.5, 145.6, 0]].map(([r, z, h]) => Array.from({ length: 5 }, (_, i): Spot => { const b = a + gap + (wide - 2 * gap) * i / 4; return [sin(b) * (r + h * 0.7), cos(b) * (r + h * 0.7), z + h * 0.7]; }));
  return solid([...rows, rows[0]], colour, PLATE, 0.3);
}

/* ---------- The turning ring ---------- */

function wheel(): [Part[], Decal[]] {
  restart(21);
  const N = 24, step = 2 * PI / N, p: Part[] = [];
  // Its section, as [radius, along the ship]: a floor on the outside, sloping shoulders, a narrower ceiling inside.
  const section: [number, number][] = [[RING + 4, -5], [RING + 4, 5], [RING + 2.6, 6.6], [RING - 1.6, 6.6], [RING - 3.4, 4.4], [RING - 3.4, -4.4], [RING - 1.6, -6.6], [RING + 2.6, -6.6]];
  const thin = section.map(([r, z]): [number, number] => [RING + (r - RING) * 0.86, z * 0.88]);
  for (let i = 0; i < N; i++) {
    const a = i * step, mid = a + step / 2, hall = i % 6 === 2 || i % 6 === 3, colour = pick(WHITES), x = sin(mid), y = cos(mid);
    p.push(sweep(thin, a, a + step, 2, DARK, BARE));
    if (i % 6 === 5) p.push(...frameOf(a, step), ...clutterRing(a, step));
    else {
      p.push(sweep(section, a + 0.012, a + step - 0.012, 3, colour));
      // Plates on the outside, windows on both faces and on the shoulders.
      for (const z of [-2.6, 0, 2.6]) if (random() > 0.15) p.push(slab(7.6 + random(), 0.45, 2.4, pick(WHITES), x * (RING + 3.9), y * (RING + 3.9), z, mid));
      for (const s of [1, -1]) {
        for (let k = 0; k < 6; k++) { const b = mid + (k - 2.5) * 0.034, on = random(); for (const r of hall ? [RING + 1.4, RING - 0.4] : [RING + 0.7]) p.push(pane(0.86, hall ? 0.7 : 1.1, 0.16, sin(b) * r, cos(b) * r, s * 6.62, b, on < 0.2 ? 0.2 : hall ? 2.6 : 3.4, hall ? C.airGlow : C.window)); }
        p.push(slabFace(mid, RING + 2.05, s, colour), as(PAINTED, brick(7.4, 0.22, 0.14, i % 6 === 0 ? ORANGE : GREY, x * (RING - 1.35), y * (RING - 1.35), s * 6.66, mid)));
      }
      // Hatches, rails and small covers on the shoulders, and pipes that run around the rim.
      for (const s of [1, -1]) {
        const b = mid + (random() - 0.5) * 0.12, h = mid + (random() - 0.5) * 0.14;
        p.push(slab(1.6, 0.3, 1.6, GREY, sin(b) * (RING + 3.35), cos(b) * (RING + 3.35), s * 5.6, b), slab(0.9, 0.36, 1.2, C.frame, sin(h) * (RING + 3.4), cos(h) * (RING + 3.4), s * 4.6, h), brick(0.5, 0.5, 0.5, C.metal, sin(a + 0.03) * (RING + 0.6), cos(a + 0.03) * (RING + 0.6), s * 6.75, a));
        for (const rr of [RING - 2.3, RING - 2.75]) p.push(bar([sin(a + 0.02) * rr, cos(a + 0.02) * rr, s * (rr > RING - 2.5 ? 5.95 : 5.4)], [sin(a + step - 0.02) * rr, cos(a + step - 0.02) * rr, s * (rr > RING - 2.5 ? 5.95 : 5.4)], 0.17, rr > RING - 2.5 ? C.metal : GOLD, FOIL, 5));
      }
      for (let k = 0; k < 4; k++) { const b = mid + (random() - 0.5) * 0.2; p.push(brick(0.4 + random() * 1.1, 0.5, 0.5 + random() * 1.6, pick([C.frame, GREY, C.metal]), sin(b) * (RING + 4.4), cos(b) * (RING + 4.4), (random() - 0.5) * 7, b)); }
      if (i % 3 === 0) p.push(brick(3.2, 1.2, 5, GREY, x * (RING - 3.7), y * (RING - 3.7), 0, mid, PLATE), pane(2.2, 0.1, 0.5, x * (RING - 4.35), y * (RING - 4.35), 1.4, mid));
    }
    // A strong frame between neighbours.
    p.push(sweep(section.map(([r, z]): [number, number] => [RING + (r - RING) * 1.07, z * 1.05]), a - 0.011, a + 0.011, 1, i % 6 === 2 || i % 6 === 4 ? ORANGE : C.frame, BARE));
  }
  // Four spokes: a lift shaft inside an open frame, with padded stores halfway.
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.25) * PI / 2, u: Spot = [sin(a), cos(a), 0], v: Spot = [cos(a), -sin(a), 0], at = (r: number, side: number, z: number): Spot => [u[0] * r + v[0] * side, u[1] * r + v[1] * side, z];
    p.push(bar(at(8, 0, 0), at(RING - 3, 0, 0), 1.7, PALE, PLATE, 14), bar(at(15, 0, 0), at(16, 0, 0), 2, ORANGE, PAINTED, 14), bar(at(26, 0, 0), at(33, 0, 0), 2.3, WHITE, PLATE, 14), bar(at(33, 0, 0), at(35, 0, 0), 3, GREY, PLATE, 14));
    for (const s of [2.5, -2.5]) for (const z of [2.5, -2.5]) p.push(bar(at(8, s, z), at(RING - 3, s, z), 0.3, C.metal));
    for (let r = 9; r < RING - 5; r += 4.2) for (const z of [2.5, -2.5]) p.push(bar(at(r, 2.5, z), at(r + 4.2, -2.5, z), 0.17), bar(at(r, -2.5, z), at(r + 4.2, 2.5, z), 0.17), bar(at(r, 2.5, z), at(r, -2.5, z), 0.2));
    for (let r = 18; r < 26; r += 1.8) p.push(pane(0.5, 0.7, 3.5, ...at(r, 0, 0), a, 2.4));
    // Cables that brace the ring.
    for (const s of [1, -1]) for (const z of [6, -6]) p.push(bar(at(9, 0, z), [sin(a + s * 0.55) * (RING - 3), cos(a + s * 0.55) * (RING - 3), z * 0.4], 0.11, PALE));
  }
  p.push(...armoured(8.4, [-6, -2, 2, 6], 14, 0.25), spun([[8, 6], [9.6, 6.4], [9.6, 7.4], [7, 8.6], [6, 8.6]], 40, C.metal), spun([[6, -8.6], [7, -8.6], [9.6, -7.4], [9.6, -6.4], [8, -6]], 40, C.metal));
  const words = [0, 8, 12, 20].map(i => {
    // Letters on the front face of the ring.
    const a = (i + 0.5) * step, d = decal('HELIX', 7, 1.4, [0, 0, 0]);
    d.shape.dispose();
    d.shape = new T.PlaneGeometry(6, 1).translate(0, RING + 2.5, 6.98).rotateZ(-a);
    d.colour = DARK;
    return d;
  });
  return [p, words];
}
const slabFace = (a: number, r: number, s: number, colour: string): Part => as(PLATE, box(8.4, 1.3, 0.5, colour, sin(a) * (r + 0.4), cos(a) * (r + 0.4), s * 6.62, 0, 0, -a));
const frameOf = (a: number, step: number): Part[] => [-6, 6].flatMap(z => [RING + 3.6, RING - 3].map(r => bar([sin(a) * r, cos(a) * r, z], [sin(a + step) * r, cos(a + step) * r, z], 0.35, C.metal)).concat(bar([sin(a) * (RING + 3.6), cos(a) * (RING + 3.6), z], [sin(a + step) * (RING - 3), cos(a + step) * (RING - 3), z], 0.25, C.metal)));
const clutterRing = (a: number, step: number): Part[] => [...clutter(RING + 3, -4.4, 4.4, a, a + step, 14, 1), ...[-3, 0, 3].map(z => { const m = a + step / 2; return bar([sin(m) * (RING + 1) - cos(m) * 3.6, cos(m) * (RING + 1) + sin(m) * 3.6, z * 1.9], [sin(m) * (RING + 1) + cos(m) * 3.6, cos(m) * (RING + 1) - sin(m) * 3.6, z * 1.9], 1.1, z ? GOLD : WHITE, z ? FOIL : PAINTED, 12); })];

/* ---------- Neck and hangars ---------- */

function neck(): [Part[], Decal[]] {
  restart(9);
  return [[
    ...armoured(5.2, [101, 104.5, 108], 10, 0.2), padded(6.2, 70, 83, 0, 0, C.cloth, 14), ...truss(66, 104, 4.4, 4.2, C.frame, 0.2),
    ...around(8, (a, x, y, i) => [hose(0.22, i % 3 ? C.metal : GOLD, [x * 6.8, y * 6.8, 67], [x * 7, y * 7, 72], [x * 7, y * 7, 80], [x * 5.6, y * 5.6, 84])], 0.2),
    // Docking ports above and below, where landers tie up.
    ...both(s => [bar([0, s * 4, 104.5], [0, s * 8.6, 104.5], 1.9, WHITE, PLATE, 18), bar([0, s * 8.4, 104.5], [0, s * 9.3, 104.5], 2.3, ORANGE, PAINTED, 18), bar([0, s * 9.2, 104.5], [0, s * 10.4, 104.5], 1.5, C.metal, BARE, 18), ...[2.6, -2.6].flatMap(x => [bar([x, s * 4, 101], [x, s * 10.8, 99.5], 0.3), bar([x, s * 4, 107], [x, s * 10.8, 109], 0.3), pane(0.5, 0.25, 1, x, s * 11, 99.5, 0, 5, C.lamp)])]),
  ], []];
}

const HALF = 20, SLOPE = atan2(5.2, 6.1); // half the hangar's width, and how far its shoulders lean over
function hangar(): [Part[], Decal[]] {
  restart(5);
  const { from, to, deck, roof } = HANGAR, long = to - from, mid = (from + to) / 2, p: Part[] = [];
  const top: [number, number][] = [[-HALF, roof], [HALF, roof], [HALF + 0.6, roof + 2], [HALF - 5.5, roof + 7.2], [5, roof + 9], [-5, roof + 9], [-HALF + 5.5, roof + 7.2], [-HALF - 0.6, roof + 2]];
  const under: [number, number][] = [[-HALF, deck], [-HALF - 0.6, deck - 1.8], [-HALF + 5.5, deck - 6.4], [HALF - 5.5, deck - 6.4], [HALF + 0.6, deck - 1.8], [HALF, deck]];
  const ring = [[HALF + 0.6, roof + 2], [HALF - 5.5, roof + 7.2], [5, roof + 9], [-5, roof + 9], [-HALF + 5.5, roof + 7.2], [-HALF - 0.6, roof + 2], [-HALF - 0.6, deck - 1.8], [-HALF + 5.5, deck - 6.4], [HALF - 5.5, deck - 6.4], [HALF + 0.6, deck - 1.8]] as [number, number][];
  const scaled = (k: number) => ring.map(([x, y]): [number, number] => [x * k, y * k]);
  p.push(beam(top, from, to, DARK), beam(under, from, to, DARK), brick(39.2, 0.14, long - 1, GREY, 0, deck + 0.02, mid, 0, PLATE));
  // The two end walls, with a heavy rim, and smaller steps down to the spine.
  for (const [z, s] of [[from, -1], [to, 1]] as const) p.push(beam(scaled(1.02), z - 0.1 * s, z + 2.6 * s, WHITE, PLATE), beam(scaled(0.93), z + 2.6 * s, z + 4 * s, C.frame), beam(scaled(0.7), z + 4 * s, z + 6 * s, GREY, PLATE), beam(scaled(0.48), z + 6 * s, z + 8 * s, DARK),
    ...wallClutter(z + 4 * s, s, 10.5, 14, 46, 1.1), ...wallClutter(z + 6 * s, s, 7.6, 9.6, 30, 1), ...around(10, (a, x, y) => [hose(0.24, a > 3 ? C.metal : GOLD, [x * 14.4, y * 12, z + 3.8 * s], [x * 13.4, y * 11, z + 5.6 * s], [x * 9, y * 8.4, z + 6.6 * s], [x * 7.4, y * 6.6, z + 8.2 * s])], 0.3),
    ...around(26, (a, x, y) => [brick(0.7, 0.7, 1.2, pick([C.metal, GREY, DARK]), x * 13.4, y * 9.6, z + 4.5 * s, a)]));
  // Armour over the roof and under the keel, following its slopes.
  const cover = (line: [number, number][], out: number) => {
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i], line[i + 1]], wide = hypot(b[0] - a[0], b[1] - a[1]), turn = atan2(b[1] - a[1], b[0] - a[0]), n = Math.max(1, Math.round(wide / 4.4)), lean = out > 0 ? -turn : PI - turn;
      for (let u = 0; u < n; u++) for (let z0 = from; z0 < to - 0.5;) {
        // Plates of every length, some of them split in two, and here and there an open hatch full of machinery.
        const d = Math.min(to - z0, [2.2, 3.4, 5.2, 7.4, 4.2][Math.floor(random() * 5)]), z = z0 + d / 2, k = (u + 0.5) / n, x = lerp(a[0], b[0], k), y = lerp(a[1], b[1], k), w = wide / n, split = random();
        const along = (f: number): [number, number] => [x + cos(turn) * f * w, y + sin(turn) * f * w];
        z0 += d;
        if (d < 4 && random() < 0.3) { for (let g = 0; g < 7; g++) { const [px, py] = along((random() - 0.5) * 0.8); p.push(brick(0.3 + random(), 0.4 + random() * 0.6, 0.4 + random() * 1.4, pick([C.metal, C.frame, GREY]), px, py + out * 0.15, z + (random() - 0.5) * (d - 1.2), lean)); } continue; }
        const h = 0.32 + random() * 0.26, colour = pick(WHITES);
        if (split < 0.35) for (const f of [-0.25, 0.25]) p.push(slab(w / 2 - 0.1, h + f * 0.2, d - 0.1, f > 0 ? colour : pick(WHITES), ...along(f), z, lean));
        else p.push(slab(w - 0.1, h, d - 0.1, colour, x, y, z, lean));
        // Handles, small covers and vents sit on top.
        if (split > 0.55) { const [px, py] = along((random() - 0.5) * 0.5), up = h + 0.02; p.push(slab(0.7 + random() * 0.8, 0.14, 0.8 + random() * 1.4, pick([GREY, PALE, C.frame]), px + sin(lean) * up, py + cos(lean) * up, z, lean)); }
      }
    }
  };
  cover([[-HALF + 5.5, roof + 7.2], [-5, roof + 9], [5, roof + 9], [HALF - 5.5, roof + 7.2]], 1);
  cover([[-HALF + 5.5, deck - 6.4], [HALF - 5.5, deck - 6.4]], -1);
  cover([[HALF - 5.5, roof + 7.2], [HALF + 0.6, roof + 2]], 1); cover([[-HALF - 0.6, roof + 2], [-HALF + 5.5, roof + 7.2]], 1);
  cover([[HALF - 5.5, deck - 6.4], [HALF + 0.6, deck - 1.8]], -1); cover([[-HALF - 0.6, deck - 1.8], [-HALF + 5.5, deck - 6.4]], -1);
  // A smooth white board on each shoulder carries the name.
  for (const s of [1, -1]) p.push(slab(6.4, 1.1, 27, WHITE, s * (HALF - 2.45), roof + 4.6, mid, s * SLOPE, PAINTED), ...[-13.9, 13.9].map(d => slab(6.4, 1.2, 0.5, ORANGE, s * (HALF - 2.45), roof + 4.6, mid + d, s * SLOPE, PAINTED)));
  // A landing ring and a lane out to the opening for each bay.
  for (const z of HANGAR.bays) p.push(as(PAINTED, { ...box(0.1, 0.1, 0.1, ORANGE, HANGAR.out, deck + 0.12, z, PI / 2), shape: new T.RingGeometry(5.4, 5.9, 40).rotateX(PI) }), ...[-6.6, 6.6].map(d => brick(36, 0.06, 0.35, C.lamp, 0, deck + 0.12, z + d, 0, PAINTED)));
  p.push(...both(s => {
    const q: Part[] = [], x = s * HALF;
    // The mouth: a bright lip, warning marks along the deck, rolled up doors, guide lights.
    q.push(brick(1, 1.5, long, WHITE, x + s * 0.5, roof + 1, mid, 0, PLATE), brick(1, 1.3, long, WHITE, x + s * 0.5, deck - 0.9, mid, 0, PLATE), as(BARE, bar([x - s * 1.4, roof - 0.9, from + 0.5], [x - s * 1.4, roof - 0.9, to - 0.5], 0.85, GREY, PLATE, 12)));
    q.push(bar([x + s * 1.2, roof + 2, from + 1], [x + s * 1.2, roof + 2, to - 1], 0.16, C.metal, BARE, 6), bar([x + s * 1.3, deck - 1.9, from + 1], [x + s * 1.3, deck - 1.9, to - 1], 0.22, GOLD, FOIL, 6), bar([s * 5.2, roof + 9.5, from + 2], [s * 5.2, roof + 9.5, to - 2], 0.24, C.metal, BARE, 6), bar([s * 5.8, roof + 9.4, from + 2], [s * 5.8, roof + 9.4, to - 2], 0.16, GOLD, FOIL, 6));
    for (let z = from + 2; z < to; z += 4) q.push(brick(1.4, 0.7, 0.4, DARK, s * 5.5, roof + 9.3, z), brick(0.5, 0.5, 0.5, DARK, x + s * 1.1, roof + 2, z));
    for (let i = 0; i < 26; i++) q.push(brick(0.12, 0.7, 1, i % 2 ? ORANGE : DARK, x + s * 1.05, deck - 0.9, from + 1 + i * 2, 0, PAINTED));
    for (let i = 0; i < 17; i++) q.push(pane(0.5, 0.12, 0.7, x - s * 0.8, deck + 0.06, from + 2 + i * 3, 0, 5, i % 4 ? C.lamp : C.airGlow));
    // Frames across the mouth split it into bays.
    for (const z of [from + 0.6, mid, to - 0.6]) q.push(brick(1.7, roof - deck, 1.3, WHITE, x - s * 0.7, (roof + deck) / 2, z, 0, PLATE), brick(1.9, 1.4, 2.2, GREY, x - s * 0.7, deck + 0.7, z, 0, PLATE), brick(1.9, 1.4, 2.2, GREY, x - s * 0.7, roof - 0.7, z, 0, PLATE));
    // Inside: markings on the deck, and long lamps in the ceiling.
    for (const z of HANGAR.bays) for (const dx of [2.5, 7.5, 12.5]) q.push(pane(0.7, 0.16, 17, s * dx, roof - 0.12, z, 0, 5, C.lamp), brick(1.3, 0.5, 18, C.frame, s * dx, roof - 0.2, z));
    // The two end walls are full of machinery, with a walkway along them.
    const wall = s > 0 ? to - 0.5 : from + 0.5, w = -s;
    q.push(brick(37, roof - deck, 0.7, PALE, 0, (roof + deck) / 2, wall, 0, PLATE));
    for (let i = 0; i < 18; i++) {
      const wx = -17.4 + i * 2.05, h = 1 + random() * 2.6;
      q.push(brick(1.6, h, 0.6 + random() * 1.2, pick([WHITE, GREY, C.frame, DARK, C.metal, ORANGE]), wx, deck + h / 2, wall + w * 0.9, 0, PLATE), brick(1.5, 0.8 + random(), 0.5, pick([C.metal, C.frame, PALE]), wx, deck + 9.4, wall + w * 0.6));
      if (i % 2) q.push(pane(1.2, 0.7, 0.12, wx, deck + 7.4, wall + w * 0.4, 0, random() < 0.25 ? 0.3 : 3)); else q.push(pane(0.5, 0.3, 0.1, wx, deck + 4.4, wall + w * 0.42, 0, 3, C.airGlow));
    }
    q.push(brick(37, 0.2, 1.8, C.metal, 0, deck + 5.6, wall + w * 1.2), bar([-18, deck + 6.7, wall + w * 2], [18, deck + 6.7, wall + w * 2], 0.06, ORANGE), bar([-18, deck + 6.2, wall + w * 2], [18, deck + 6.2, wall + w * 2], 0.05, ORANGE));
    for (let wx = -18; wx <= 18; wx += 3) q.push(bar([wx, deck + 5.6, wall + w * 2], [wx, deck + 6.7, wall + w * 2], 0.05, ORANGE));
    // The strips that hold the force field: all around the opening.
    for (const z of HANGAR.bays) q.push(pane(0.24, 0.22, 24, x - s * 0.3, deck + 0.2, z, 0, 2.6, C.airGlow), pane(0.24, 0.22, 24, x - s * 0.3, roof - 0.2, z, 0, 2.6, C.airGlow), ...[-12, 12].map(d => pane(0.24, roof - deck, 0.22, x - s * 0.3, (roof + deck) / 2, z + d, 0, 2.6, C.airGlow)));
    // A crane on rails, and crates by the middle frame.
    q.push(brick(15, 0.7, 1, ORANGE, s * 12, roof - 1.5, mid - 5, 0, PAINTED), brick(2, 1.2, 1.8, DARK, s * 9, roof - 2.1, mid - 5), bar([s * 9, roof - 2.6, mid - 5], [s * 9, roof - 6, mid - 5], 0.07, C.metal), brick(0.9, 0.5, 0.9, ORANGE, s * 9, roof - 6, mid - 5, 0, PAINTED));
    for (let i = 0; i < 9; i++) q.push(slab(1.5, 1.3, 1.9, pick([WHITE, GREY, PALE, C.frame]), s * (6.4 + (i % 3) * 1.8), deck + 0.1 + (i > 5 ? 1.35 : 0), mid - 2.6 + Math.floor(i / 3) % 2 * 2.2, 0));
    // The outer hull at the shoulders: vents, lamps and small thrusters.
    for (let i = 0; i < 12; i++) q.push(pane(0.14, 0.5, 1.5, x + s * 1.02, roof + 1, from + 4 + i * 4, 0, i % 5 === 2 ? 0.2 : 3));
    for (const z of [from + 4, to - 4]) for (const y of [roof + 8.4, deck - 6.6]) q.push(brick(2.4, 2, 2.4, GREY, s * 13.4, y, z, 0, PLATE), ...[0.7, -0.7].map(d => bar([s * 14.4, y, z + d], [s * 15.4, y, z + d], 0.5, DARK, BARE, 10)));
    return q;
  }));
  // On the roof: a small control tower, tanks, and solar wings on masts.
  const y = roof + 9;
  p.push(slab(8, 2.6, 14, WHITE, 0, y, mid + 6), slab(5.4, 2, 8, PALE, 0, y + 2.6, mid + 8), brick(5.5, 0.7, 6.4, C.solarCell, 0, y + 3.9, mid + 9, 0, FOIL), ...[-2, 0, 2].map(x => pane(1.4, 0.4, 0.2, x, y + 3.8, mid + 12.1, 0, 3.4)), ...both(s => [0, 1, 2, 3].map(i => pane(0.2, 0.5, 1.1, s * 4.02, y + 1.4, mid + 1.5 + i * 2.6, 0, 3.4))),
    bar([0, y + 4, mid + 5], [0, y + 14, mid + 4], 0.16, PALE), beacon(0, y + 14.2, mid + 4, LOOK.ship.port), ...dish(2.4, 0, y + 4.4, mid - 6, [0.5, 0.4, -0.5]), bar([0, y, mid - 6], [0, y + 4, mid - 6], 0.4), ...[-1, 1].map(s => bar([s * 5.6, y, mid - 16], [s * 5.6, y, mid - 8], 1.5, s > 0 ? GOLD : WHITE, s > 0 ? FOIL : PAINTED, 14)));
  return [p, both(s => {
    const d = decal('@HELIX', 22, 4.6, [0, 0, 0], 0, 0, DARK);
    d.shape.dispose();
    d.shape = new T.PlaneGeometry(22, 4.6).rotateX(-PI / 2).translate(0, 1.13, 0).rotateY(PI / 2).rotateZ(-SLOPE).translate(HALF - 2.45, roof + 4.6, mid);
    if (s < 0) d.shape.rotateY(PI).translate(0, 0, 2 * mid);
    return [d];
  })];
}

/* ---------- Stores, tanks, reactor ---------- */

function stores(): [Part[], Decal[]] {
  restart(17);
  const p: Part[] = [...truss(-66, 10, 4.6, 5, C.metal, 0.3), ...around(6, (_, x, y, i) => [hose(0.4, [C.metal, GOLD, PALE][i % 3], [x * 3.4, y * 3.4, 8], [x * 3.4, y * 3.4, -20], [x * 3.4, y * 3.4, -64])])];
  for (const [z0, z1, turn] of [[-15, 4, 0], [-38, -18, PI / 6]] as const) p.push(...around(6, (a, x, y, i) => {
    const q: Part[] = [bar([x * 4, y * 4, z0 + 4], [x * 7, y * 7, z0 + 4], 0.8), bar([x * 4, y * 4, z1 - 4], [x * 7, y * 7, z1 - 4], 0.8)], kind = (i + (turn ? 2 : 0)) % 3, far = 11.6;
    if (kind === 0) q.push(padded(4.9, z0 + 1, z1 - 1, x * far, y * far, i % 2 ? C.cloth : PALE, 11), ...[z0 + 1.2, z1 - 1.2].map(z => drum(3.9, z - 1, z + 1, C.metal, BARE, 24, x * far, y * far)), sweepBand(x * far, y * far, (z0 + z1) / 2));
    else if (kind === 1) {
      // Racks of containers.
      q.push(brick(9.4, 0.6, z1 - z0, C.frame, x * 7.6, y * 7.6, (z0 + z1) / 2, a));
      for (let u = -1; u <= 1; u++) for (let w = 0; w < 5; w++) for (let h = 0; h < 2; h++) if (random() > 0.1) { const r = 9.4 + h * 3, side = u * 3; q.push(slab(2.8, 2.7, (z1 - z0) / 5 - 0.3, random() < 0.07 ? ORANGE : random() < 0.2 ? GREY : pick(WHITES), x * (r - 1.35) + cos(a) * side, y * (r - 1.35) - sin(a) * side, z0 + (w + 0.5) * (z1 - z0) / 5, a)); }
    } else {
      // Open pallets of machinery: tanks, boxes and small dishes.
      q.push(brick(9, 0.7, z1 - z0 - 1, GREY, x * 8, y * 8, (z0 + z1) / 2, a, PLATE), ...clutter(8.4, z0 + 1, z1 - 1, a - 0.36, a + 0.36, 40, 3.2));
      for (const s of [-1, 1]) q.push(spun([[0, z0 + 2], [1.2, z0 + 2.3], [1.6, z0 + 3.6], [1.6, z0 + 8], [1.2, z0 + 9.4], [0, z0 + 9.7]], 14, s > 0 ? GOLD : WHITE, s > 0 ? FOIL : PAINTED, x * 10.6 + cos(a) * s * 3, y * 10.6 - sin(a) * s * 3));
      q.push(...dish(2.6, x * 15, y * 15, z1 - 5, [0.6, 0, -a]), bar([x * 8, y * 8, z1 - 5], [x * 14.6, y * 14.6, z1 - 5], 0.3));
    }
    return q;
  }, turn));
  for (const z of [6.5, -16.5, -40]) p.push(spun([[4, z - 0.8], [15.4, z - 0.6], [15.8, z], [15.4, z + 0.6], [4, z + 0.8]], 6, C.frame), ...around(12, (a, x, y) => [brick(1, 1, 2.2, pick([WHITE, GREY, ORANGE]), x * 14.6, y * 14.6, z, a, PLATE)]));
  // Solar wings.
  p.push(...both(s => [bar([s * 14, 0, -16.5], [s * 60, 0, -16.5], 0.45, C.metal, BARE, 8), ...[0, 1, 2, 3].flatMap(i => [1, -1].flatMap(k => { const x = s * (24 + i * 9.6), z = -16.5 + k * 6.6; return [brick(9, 0.16, 11, C.solarCell, x, 0, z, 0, [0.75, 0.2, 0, 0]), ...[-1.5, 0, 1.5].map(d => brick(0.1, 0.24, 11, PALE, x + d * 2, 0, z)), brick(9.2, 0.26, 0.25, PALE, x, 0, z + 5.5), brick(9.2, 0.26, 0.25, PALE, x, 0, z - 5.5)]; })), beacon(s * 60.4, 0, -16.5, s > 0 ? LOOK.ship.starboard : LOOK.ship.port, 0.5)]));
  // Gold tanks of water in an open cage.
  p.push(...around(6, (a, x, y) => [...goldTank(8.1, x * 15.8, y * 15.8, -53, a), bar([x * 5, y * 5, -42], [x * 15, y * 15, -45], 0.34), bar([x * 5, y * 5, -64], [x * 15, y * 15, -61], 0.34), hose(0.4, C.metal, [x * 5, y * 5, -48], [x * 7.6, y * 7.6, -52])], PI / 6),
    spun([[15, -44.6], [15.8, -44.4], [15.8, -43.6], [15, -43.4]], 48, WHITE, PLATE), spun([[15, -62.6], [15.8, -62.4], [15.8, -61.6], [15, -61.4]], 48, WHITE, PLATE), ...around(6, (_, x, y) => [bar([x * 16, y * 16, -44], [x * 23.4, y * 23.4, -53], 0.26, PALE), bar([x * 16, y * 16, -62], [x * 23.4, y * 23.4, -53], 0.26, PALE)]));
  return [p, []];
}
const sweepBand = (x: number, y: number, z: number): Part => spun([[4.6, -0.5], [5, -0.4], [5, 0.4], [4.6, 0.5]], 28, ORANGE, PAINTED, x, y, z);

function tanks(): [Part[], Decal[]] {
  restart(29);
  const p: Part[] = [drum(6, -118, -66, C.frame), ...clutter(6, -117, -67, 0, 2 * PI, 60, 1.6), ...around(8, (a, x, y, i) => longTank(5.7, -116, -69, x * 15.6, y * 15.6, i % 2 ? C.band : WHITE), PI / 8)];
  for (const z of [-68, -92.5, -117]) p.push(spun([[6, z - 0.5], [12.4, z - 0.4], [12.4, z + 0.4], [6, z + 0.5]], 32, C.frame), ...around(8, (_, x, y) => [bar([x * 6, y * 6, z], [x * 17.4, y * 17.4, z], 0.5, C.metal)]));
  // The shield keeps the reactor's rays off everything in front of it.
  p.push(spun([[6, -119.4], [27, -121.4], [29, -122.4], [29.2, -123], [28.4, -123.2], [6, -123.6]], 64, PALE, PLATE), spun([[26.4, -121.2], [29.1, -122.2], [29.3, -122.7], [26.4, -121.8]], 64, ORANGE, PAINTED), ...around(32, (_, x, y) => [bar([x * 7, y * 7, -119.4], [x * 28.6, y * 28.6, -122.2], 0.22, C.metal)]), ...around(16, (a, x, y) => [brick(1.6, 0.7, 1.6, GREY, x * 24, y * 24, -121.1, a, PLATE)]), ...around(24, (_, x, y) => [bar([x * 8, y * 8, -123.8], [x * 28, y * 28, -123.4], 0.28, GREY)]), ...[13, 20, 26].map(q => spun([[q, -124], [q + 0.5, -124.1], [q + 0.5, -123.4], [q, -123.3]], 48, GREY, PLATE)), ...wallClutter(-120.2, 1, 9, 19, 70), ...wallClutter(-123.6, -1, 13, 25, 60, 0.6));
  return [p, []];
}

function reactor(): [Part[], Decal[]] {
  restart(31);
  const p: Part[] = [spun([[0, -124], [6, -124], [11, -128], [11.6, -129.4], [0, -129.4]], 40, GREY, PLATE), ...armoured(11.4, [-150, -144.6, -139.4, -134.4, -129.4], 16, 0.16), ...around(16, (a, x, y) => [brick(0.7, 1.4, 20, C.frame, x * 12, y * 12, -139.7, a), bar([x * 7, y * 7, -124.6], [x * 11.6, y * 11.6, -128.4], 0.3, DARK)])];
  // Four great radiators, glowing with the reactor's heat.
  p.push(...around(4, (a, x, y) => {
    const u = (r: number, side = 0): [number, number] => [x * r + cos(a) * side, y * r - sin(a) * side], q: Part[] = [];
    for (const z of [-131.5, -148]) { const [x0, y0] = u(11), [x1, y1] = u(47); q.push(bar([x0, y0, z], [x1, y1, z], 0.42, C.metal, BARE, 8)); }
    for (let i = 0; i < 11; i++) { const [cx, cy] = u(16.6 + i * 2.9); q.push(brick(0.3, 2.5, 15.6, DARK, cx, cy, -139.75, a, [0.4, 0.5, 0.5, 0]), pane(0.38, 0.16, 15.4, ...u(18.05 + i * 2.9), -139.75, a, 1.7 - i * 0.12, C.hot), ...(i % 5 ? [] : [brick(0.5, 0.3, 16.4, PALE, ...u(18.05 + i * 2.9), -139.75, a)])); }
    const [ex, ey] = u(48); q.push(beacon(ex, ey, -131.5, LOOK.ship.port));
    return q;
  }, PI / 4));
  return [p, both(s => [name('REACTOR 1', 11, 1.8, 11.95, -142, s, 0.12, WHITE)])];
}

/* ---------- Engines ---------- */

function drive(): [Part[], Decal[]] {
  restart(43);
  const p: Part[] = [...armoured(13.5, [-158, -154, -150], 14, 0.2), drum(9, -164, -157, DARK), ...clutter(9, -164, -158, 0, 2 * PI, 40, 1.6), spun([[9, -158.6], [22, -159], [22.6, -159.6], [22.6, -160.6], [22, -161.2], [9, -161.4]], 12, GREY, PLATE)], words: Decal[] = [];
  p.push(...wallClutter(-161.3, -1, 9.4, 20.5, 110, 1.6), ...wallClutter(-159, 1, 14, 21, 60, 1.2), ...around(12, (_, x, y) => [bar([x * 14, y * 14, -156], [x * 21.6, y * 21.6, -159.2], 0.4, C.metal), bar([x * 10, y * 10, -161.7], [x * 21.6, y * 21.6, -161.5], 0.35, PALE)]), ...engine(10.4, 0, 0, -168), spun([[0, -168], [4, -168], [6.4, -166], [7, -164], [0, -164]], 32, C.metal));
  p.push(...around(6, (a, x, y, i) => {
    const X = x * 17.4, Y = y * 17.4, q: Part[] = [...engine(4.9, X, Y, -170.4)];
    // The pump house in front of each engine: a white drum, pipes that wrap it, brackets.
    q.push(drum(2.9, -169, -161, WHITE, PLATE, 24, X, Y), spun([[2.95, -0.5], [3.15, -0.4], [3.15, 0.4], [2.95, 0.5]], 24, i % 2 ? GREY : ORANGE, PAINTED, X, Y, -162.4), spun([[1.4, -1.6], [2.2, -1.2], [2.6, 0]], 20, C.metal, BARE, X, Y, -169));
    for (let k = 0; k < 7; k++) { const b = k / 7 * 2 * PI + a, bx = sin(b), by = cos(b); q.push(hose(k % 3 ? 0.16 : 0.34, [DARK, C.metal, GOLD][k % 3], [X + bx * 2.4, Y + by * 2.4, -160.8], [X + bx * 3.6, Y + by * 3.6, -162.4], [X + bx * 3.6, Y + by * 3.6, -167], [X + sin(b + 0.5) * 2, Y + cos(b + 0.5) * 2, -170.4])); }
    // Fuel comes down in big bent pipes, and a strut takes the push.
    q.push(hose(0.7, C.metal, [x * 12, y * 12, -152], [x * 16.4, y * 16.4, -153.6], [x * 17.4, y * 17.4, -159]), bar([x * 9, y * 9, -163], [x * 15, y * 15, -168], 0.5, PALE), brick(1.8, 1.2, 5, PALE, x * 14.4, y * 14.4, -154.6, a, PLATE));
    return q;
  }, PI / 6));
  // Between them: the white cryogenic tanks that feed the main engine.
  p.push(...around(6, (a, x, y, i) => [drum(2.3, -167, -158.4, i % 3 ? PALE : WHITE, PLATE, 22, x * 11, y * 11), hose(0.55, C.metal, [x * 11, y * 11, -167], [x * 10.4, y * 10.4, -169.4], [x * 6.6, y * 6.6, -169.6], [x * 5, y * 5, -168]), hose(0.2, GOLD, [x * 13.4, y * 13.4, -159], [x * 13.5, y * 13.5, -165], [x * 9, y * 9, -169.6])]));
  words.push(...both(s => [name('@HELIX', 5.4, 1.9, 14.05, -152, s, -0.2), name('AE-7  MAIN DRIVE', 6, 0.8, 14.05, -156, s, -0.2)]));
  return [p, words];
}

/* ---------- Small craft and people around it ---------- */

/** A work pod: a round cabin, a frame behind it, two arms. The nose points along +z. */
const pod = (): Part[] => [
  spun([[0, -1.4], [1.5, -1.3], [1.8, -0.8], [1.8, 0.7], [1.3, 1.5], [0, 1.6]], 20, WHITE, PLATE), spun([[0, 1.72], [0.95, 1.66], [1.2, 1.5], [0, 1.2]], 20, C.solarCell, FOIL), spun([[1.8, -0.2], [1.92, -0.15], [1.92, 0.15], [1.8, 0.2]], 20, ORANGE, PAINTED),
  ...truss(-4.6, -1.3, 1, 1.6, C.metal, 0.08), brick(2.6, 2.6, 0.9, GREY, 0, 0, -4.8, 0, PLATE), ...both(s => [drum(0.6, -4.4, -1.8, GOLD, FOIL, 12, s * 1.6, 0), ...engine(0.6, s * 0.8, 0, -5.2).slice(0, 10), bar([s * 1.2, -1, 0.8], [s * 1.7, -1.4, 2.6], 0.12, C.metal), bar([s * 1.7, -1.4, 2.6], [s * 0.9, -1.2, 4], 0.1, ORANGE), pane(0.4, 0.3, 0.1, s * 1.1, 1.1, 1.5, 0, 7, C.lamp)]),
];
/** Someone out in a suit, seen from far enough that a few shapes are plenty. */
const walker = (): Part[] => {
  const limb = (a: Spot, b: Spot, r: number, colour = WHITE) => bar(a, b, r, colour, CLOTH, 8);
  return [limb([0, -0.35, 0], [0, 0.35, 0], 0.27), as(CLOTH, { ...box(1, 1, 1, WHITE, 0, 0.66, 0), shape: new T.IcosahedronGeometry(0.24, 2) }), as(FOIL, { ...box(1, 1, 1, C.visor, 0, 0.67, 0.08), shape: new T.IcosahedronGeometry(0.2, 2) }), slab(0.62, 0.3, 0.8, PALE, 0, -0.1, -0.42), brick(0.56, 0.86, 0.34, PALE, 0, 0.12, -0.34, 0, PLATE),
    ...both(s => [limb([s * 0.3, 0.3, 0], [s * 0.62, 0.05, 0.14], 0.11), limb([s * 0.62, 0.05, 0.14], [s * 0.6, 0.02, 0.5], 0.1), limb([s * 0.14, -0.35, 0], [s * 0.2, -0.78, 0.1], 0.14), limb([s * 0.2, -0.78, 0.1], [s * 0.2, -1.16, -0.16], 0.12), brick(0.2, 0.14, 0.34, C.suit, s * 0.2, -1.24, -0.1)]), brick(0.5, 0.08, 0.06, ORANGE, 0, 0.36, 0.27, 0, PAINTED)];
};

/** Ground dust settles on the lowest metre of everything built. There is none in space, so the shapes sit high in their own space. */
const HIGH = 120;
const STRETCHES = { head, neck, hangar, stores, tanks, reactor, drive, wheel };
/** The bare shapes, with the ring in its place, for tools/bake-carrier.mjs. */
export function sections(): Record<string, T.BufferGeometry> {
  return Object.fromEntries(Object.entries(STRETCHES).map(([name, make]) => { const shape = model(...make()).solid; return [name, name === 'wheel' ? shape.translate(0, 0, RING_AT) : shape]; }));
}
/** How much light reaches each corner, 0 to 15, worked out beforehand by Blender. Without it the ship still draws, only flatter. */
let shades: Record<string, Uint8Array> = {};
export const carrierReady = fetch(shadeFile).then(r => r.arrayBuffer()).then(file => {
  let at = 0;
  for (const name of Object.keys(STRETCHES)) { const n = new DataView(file).getUint32(at, true); shades[name] = new Uint8Array(file, at + 4, n); at += 4 + n; }
}).catch(() => { shades = {}; });
function shadeIn(shape: T.BufferGeometry, name: string): void {
  const colour = shape.attributes.color as T.BufferAttribute, finish = shape.attributes.finish, shade = shades[name];
  if (shade?.length !== colour.count) return;
  for (let i = 0; i < colour.count; i++) if (!finish.getW(i)) { const k = lerp(0.4, 1.08, (shade[i] / 15) ** 1.25); colour.setXYZ(i, colour.getX(i) * k, colour.getY(i) * k, colour.getZ(i) * k); }
}
/** Turn parts into meshes that never look dusty underneath: out here nothing touches the ground. */
export function clean([parts, words]: [Part[], Decal[]], name?: string): T.Group {
  const whole = new T.Group(), shape = model(parts, words), group = meshes(shape);
  if (name) shadeIn(shape.solid, name);
  for (const o of group.children as T.Mesh[]) o.geometry.translate(0, HIGH, 0);
  group.position.y = -HIGH;
  return whole.add(group);
}
/** A lander at rest, with less detail than the one we follow. */
function parked(lander: T.Object3D, x: number, y: number, z: number, roll = 0): T.Object3D {
  const copy = lander.clone();
  copy.traverse(o => { if (o instanceof T.Mesh && o.material === kitMaterial) { let light = lighter.get(o.geometry); if (!light) lighter.set(o.geometry, light = simpler(o.geometry, 0.13)); o.geometry = light; } });
  copy.position.set(x, y, z);
  copy.rotation.set(0, 0, roll);
  return copy;
}
const lighter = new Map<T.BufferGeometry, T.BufferGeometry>();

/** The force field that keeps the air in: a thin curtain of cells across each opening. It lights up around a hull that goes through. */
function makeFields() {
  const { from, to, deck, roof } = HANGAR, group = new T.Group(), time = { value: 0 }, ships = { value: [new T.Vector3(0, 0, 1e4), new T.Vector3(0, 0, 1e4)] };
  const curtain = new T.PlaneGeometry(to - from - 1, roof - deck).rotateY(PI / 2).translate(0, (roof + deck) / 2, (from + to) / 2);
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { time, ships, tint: { value: new T.Color(C.airGlow) } },
    vertexShader: 'varying vec3 p, away; void main() { vec4 w = modelMatrix * vec4(position, 1.); p = w.xyz; away = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float time; uniform vec3 tint, ships[2]; varying vec3 p, away;
      float cells(vec2 q) { const vec2 s = vec2(1., 1.7320508); vec2 a = mod(q, s) - s * .5, b = mod(q + s * .5, s) - s * .5, g = dot(a, a) < dot(b, b) ? a : b; g = abs(g); return .5 - max(dot(g, vec2(.5, .8660254)), g.x); }
      void main() {
        float bay = p.z < ${((from + to) / 2).toFixed(1)} ? ${HANGAR.bays[0].toFixed(1)} : ${HANGAR.bays[1].toFixed(1)};
        vec2 rim = vec2(12., ${((roof - deck) / 2).toFixed(2)}) - abs(p.zy - vec2(bay, ${((roof + deck) / 2).toFixed(2)})); float border = min(rim.x, rim.y); if (border < 0.) discard;
        vec2 q = p.zy * .95; float wide = max(fwidth(q.x), fwidth(q.y)), line = (1. - smoothstep(.0, .05 + wide, cells(q))) * smoothstep(.7, .15, wide);
        float wave = .5 + .5 * sin(p.y * .9 + sin(p.z * .35 + time * .5) * 2. - time * 1.6), glance = 1. - abs(normalize(away).x);
        float power = .012 + .03 * glance + line * (.045 + .1 * wave) + exp(-border * 2.2) * .28;
        for (int i = 0; i < 2; i++) {
          // How far this spot is outside the hull, which is about 6 wide and 3 high to each side.
          vec2 off = p.zy - ships[i].zy; float along = abs(p.x - ships[i].x), size = sqrt(max(1. - along * along / 110., 0.)), out1 = length(off / vec2(6.4, 3.4)) - size, near = smoothstep(10.5, 8.5, along);
          power += near * (exp(-abs(out1) * 9.) * .75 + smoothstep(-.1, .1, out1) * exp(-max(out1, 0.) * 2.2) * (.1 + line * .9) * (.6 + .4 * sin(out1 * 16. - time * 9.)));
        }
        gl_FragColor = vec4(tint * power, 1.);
      }`,
  });
  for (const s of [1, -1]) { const field = new T.Mesh(curtain, material); field.position.x = s * (HALF - 0.3); field.renderOrder = 3; group.add(field); }
  return { group, time, pass(at: T.Vector3[]) { ships.value.forEach((v, i) => { if (at[i]) v.copy(at[i]).y += 3.75; else v.set(0, 0, 1e4); }); } };
}

export type Carrier = { group: T.Group; /** Everything that moves by itself. */ move(time: number): void; /** Where landers are, so the force field can ripple around the ones going through it. */ pass(ships: T.Vector3[]): void; /** The landers on board share their shapes with the real one, so they go first. */ discard(): void };
/** flying: how a lander looks with its legs folded away. */
export function makeCarrier(flying: T.Object3D): Carrier {
  const group = new T.Group(), ring = clean(wheel(), 'wheel'), fields = makeFields();
  ring.position.z = RING_AT;
  group.add(ring, ...Object.entries(STRETCHES).filter(([name]) => name !== 'wheel').map(([name, make]) => clean(make(), name)));
  const guests = [parked(flying, 0, 8.2, 104.5), parked(flying, 0, -8.2, 104.5, PI)], light = [...lighter.values()];
  group.add(...guests, fields.group);
  lighter.clear();
  const first = clean([pod(), []]), person = clean([walker(), []]);
  const pods = [first, first.clone(), first.clone()], people = [person, person.clone(), person.clone(), person.clone(), person.clone()];
  group.add(...pods, ...people);
  return {
    group,
    pass: fields.pass,
    discard() { for (const o of guests) o.removeFromParent(); for (const g of light) g.dispose(); },
    move(time) {
      fields.time.value = time;
      ring.rotation.z = time * 0.1;
      pods[0].position.set(33 - time * 0.5, 13, -8 + time * 2.4); pods[0].rotation.set(-0.05, -0.2, 0.1);
      pods[1].position.set(27, -21 + time * 0.3, -62 - time * 1.1); pods[1].rotation.set(0.1, 2.9, -0.2);
      pods[2].position.set(26, 23, 58 - time * 1.3); pods[2].rotation.set(0.1, 3.3, 0.1);
      const spots: Spot[] = [[24.5, 13, 20], [25.5, -13.5, 44], [24, 18.5, 44], [22, 13, -30], [25.5, 9, -44]];
      people.forEach((q, i) => { const [x, y, z] = spots[i]; q.position.set(x + sin(time * 0.2 + i) * 0.6, y + sin(time * 0.25 + i * 2) * 0.5, z + cos(time * 0.17 + i) * 0.8); q.rotation.set(0.5 * sin(i * 3 + time * 0.13), i * 1.9 + time * 0.08, 0.6 * cos(i * 2 + time * 0.1)); });
    },
  };
}
