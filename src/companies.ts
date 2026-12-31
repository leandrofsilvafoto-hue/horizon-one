// The other companies that fly in the opening film: a ring station above Earth, and long freighters. Their noses point along +z.
import type * as T from 'three';
import { BARE, FOIL, PAINTED, PLATE, armoured, bar, beacon, beam, brick, clutter, dish, drum, engine, goldTank, longTank, pane, pick, random, restart, slab, sweep, truss } from './carrier-kit.ts';
import { clean } from './carrier.ts';
import { LOOK } from './look.ts';
import { around, decal, type Decal, type Part } from './models.ts';

const { sin, cos, PI } = Math;
const C = LOOK.model, S = LOOK.ship;
export type Paint = { name: string; main: string; second: string };
const both = <X>(make: (s: 1 | -1) => X[]): X[] => [...make(1), ...make(-1)];

/** A turning ring around a long core, with solar wings and docking arms. About 120 metres across. */
export function makeStation({ name, main, second }: Paint): T.Group {
  restart(61);
  const N = 20, step = 2 * PI / N, R = 46, p: Part[] = [], words: Decal[] = [], tones = [main, main, C.band, S.grey];
  const section: [number, number][] = [[R + 3.6, -4.4], [R + 3.6, 4.4], [R + 1.8, 6], [R - 2.4, 6], [R - 3.6, 4], [R - 3.6, -4], [R - 2.4, -6], [R + 1.8, -6]];
  for (let i = 0; i < N; i++) {
    const a = i * step, mid = a + step / 2;
    p.push(sweep(section, a + 0.012, a + step - 0.012, 3, i % 5 === 1 ? second : pick(tones)), sweep(section.map(([r, z]) => [R + (r - R) * 1.08, z * 1.06]), a - 0.012, a + 0.012, 1, C.frame, BARE));
    for (const s of [1, -1]) for (let k = 0; k < 7; k++) for (const r of [R + 0.7, R - 1.1]) { const b = mid + (k - 3) * 0.036; p.push(pane(0.9, 0.7, 0.16, sin(b) * r, cos(b) * r, s * 6.02, b, random() < 0.25 ? 0.2 : 3)); }
    for (let k = 0; k < 3; k++) p.push(slab(3.6 + random() * 2, 0.5, 2.4, pick(tones), sin(mid + (k - 1) * 0.09) * (R + 3.5), cos(mid + (k - 1) * 0.09) * (R + 3.5), (k - 1) * 2.6, mid + (k - 1) * 0.09));
  }
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * PI / 2, x = sin(a), y = cos(a);
    p.push(bar([x * 8, y * 8, 0], [x * (R - 3), y * (R - 3), 0], 1.7, S.pale, PLATE, 12), bar([x * 30, y * 30, 0], [x * 34, y * 34, 0], 2.3, second, PAINTED, 12));
    for (const z of [-4.5, 4.5]) p.push(bar([x * 8, y * 8, z], [x * (R - 3), y * (R - 3), z * 0.7], 0.35, C.metal));
  }
  // The core, with stores and tanks behind the ring and docks in front of it.
  p.push(...armoured(8, [-22, -16, -10, -4, 4, 10, 16, 22], 14, 0.18, tones), drum(6, 22, 34, C.frame), ...clutter(6, 22, 34, 0, 2 * PI, 40, 1.6), ...armoured(7, [34, 40, 46], 12, 0.1, tones), ...truss(-58, -22, 4, 4.5, C.metal, 0.3));
  p.push(...around(4, (a, x, y) => goldTank(6, x * 11, y * 11, -34, a)), ...around(4, (_a, x, y, i) => longTank(3.6, -57, -43, x * 9, y * 9, i % 2 ? main : S.pale), PI / 4));
  for (const z of [36, 43]) p.push(...around(24, (a, x, y, i) => i % 5 ? [pane(0.8, 0.16, 0.7, x * 7.35, y * 7.35, z + 1.2, a, 3)] : []));
  p.push(...both(s => [
    bar([s * 7, 0, -48], [s * 74, 0, -48], 0.6, C.metal, BARE, 8), beacon(s * 75, 0, -48, s > 0 ? S.starboard : S.port, 0.7),
    ...[0, 1, 2, 3].flatMap(i => [1, -1].flatMap(k => { const x = s * (24 + i * 13.5), z = -48 + k * 10; return [brick(12.4, 0.2, 17, C.solarCell, x, 0, z, 0, FOIL), brick(12.8, 0.3, 0.3, S.pale, x, 0, z + 8.6), brick(12.8, 0.3, 0.3, S.pale, x, 0, z - 8.6), brick(0.2, 0.3, 17, S.pale, x, 0, z)]; })),
    bar([s * 6, 0, 40], [s * 26, 0, 44], 1.4, S.grey, PLATE, 10), bar([s * 26, 0, 41], [s * 26, 0, 51], 2, second, PAINTED, 12), pane(0.5, 0.5, 5, s * 28.1, 0, 46, 0, 5, C.lamp),
  ]), ...dish(5, 0, 14, 28, [0.6, 0, 0.3]), bar([0, 5, 28], [0, 13, 28], 0.5), ...dish(3, 0, -12, 26, [2.6, 0, 0.3]), bar([0, -5, 26], [0, -11, 26], 0.4));
  // The name, on boards that stand out from the core.
  for (const s of [1, -1]) { p.push(brick(1, 8, 32, main, s * 9.4, 0, 0, 0, PLATE)); words.push(decal(name, 28, 5.6, [s * 9.95, 0, 0], 0, s * PI / 2, S.pale)); }
  return clean([p, words]);
}

/** A bridge in front, containers around a long spine, engines behind. About 100 metres long. */
export function makeFreighter({ name, main, second }: Paint, start: number): T.Group {
  restart(start);
  const p: Part[] = [], words: Decal[] = [], hex = (w: number, h: number): [number, number][] => [[-w, -h * 0.4], [-w * 0.6, -h], [w * 0.6, -h], [w, -h * 0.4], [w, h * 0.45], [w * 0.55, h], [-w * 0.55, h], [-w, h * 0.45]];
  p.push(beam(hex(6.4, 5), 34, 46, main, PLATE), beam(hex(5.2, 3.9), 46, 49, C.dark), beam(hex(4.2, 3), 49, 51.5, main, PLATE), beam(hex(6.9, 5.4), 39, 40.2, second, PAINTED), beam(hex(5, 4.2), 30, 34, C.frame));
  p.push(brick(7, 2.6, 6, S.pale, 0, 6, 38, 0, PLATE), ...[-2.6, -1.3, 0, 1.3, 2.6].map(x => pane(1, 0.8, 0.2, x, 6.4, 41.05, 0, 4)), ...both(s => [0, 1, 2, 3, 4].map(i => pane(0.2, 0.7, 0.9, s * 6.45, 0.6, 35.6 + i * 2, 0, random() < 0.3 ? 0.2 : 3))));
  p.push(bar([0, 7, 36], [0, 14, 35], 0.15, S.pale), beacon(0, 14.2, 35, S.port, 0.5), ...dish(2.2, 3.4, 8.8, 35, [0.7, 0, -0.4]));
  p.push(...truss(-30, 32, 2.6, 4, C.metal, 0.3));
  // Containers, in four rows, a few missing.
  for (let i = 0; i < 6; i++) { const z = 25.4 - i * 9.6; p.push(...around(4, (a, x, y) => [-1, 1].flatMap(u => random() < 0.12 ? [] : [slab(5, 5, 8.8, pick([main, main, second, S.grey, S.pale, C.band]), x * 3.4 + cos(a) * u * 2.7, y * 3.4 - sin(a) * u * 2.7, z, a)])), ...around(4, (a, x, y) => [brick(11.6, 0.5, 0.5, C.frame, x * 8.6, y * 8.6, z + 4.75, a)])); }
  // Tanks and engines.
  p.push(...armoured(5.4, [-46, -40, -34, -30], 10, 0.2, [main, main, S.grey]), ...around(4, (_a, x, y, i) => longTank(2.7, -46, -32, x * 8.4, y * 8.4, i % 2 ? S.pale : second), PI / 4), drum(8.6, -49, -46.4, C.frame), ...clutter(8.6, -49, -46.4, 0, 2 * PI, 24, 1), ...around(3, (_a, x, y) => engine(3.4, x * 4.8, y * 4.8, -49)));
  for (const s of [1, -1]) { p.push(brick(0.6, 4.6, 26, main, s * 9.2, 0, 6.2, 0, PLATE), beacon(s * 9.6, -3, -44, s > 0 ? S.starboard : S.port, 0.5)); words.push(decal(name, 22, 3.6, [s * 9.55, 0, 6.2], 0, s * PI / 2, S.pale)); }
  return clean([p, words]);
}
