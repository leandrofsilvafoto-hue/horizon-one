// Places where the ground is alive: thermal fields with warm vents and lava, and frozen springs. No drawing here.
// Saves store the ids of the vents, so never change the order. Add new fields at the end.
import { distance, type Point } from './maths.ts';

export type Vent = Point & { id: number };
export type Lava = Point & { r: number };
export type Field = Point & { id: number; kind: 'thermal' | 'ice'; radius: number; vents: Vent[]; lava: Lava[] };

const { sin, cos, PI } = Math;
/** kind, x, z, radius, vents, whether there is lava. Chosen on level ground, clear of deposits, mines, the wreck and what lies underground. */
const PLACES: [Field['kind'], number, number, number, number, boolean][] = [
  ['thermal', -64, 72, 15, 3, false], ['thermal', 160, -136, 20, 4, true], ['thermal', 100, -268, 22, 5, true], ['ice', 72, -8, 12, 2, false], ['ice', 0, -192, 14, 3, false],
  // Since the map grew.
  ['thermal', 524, 240, 26, 6, true], ['ice', 559, -204, 16, 4, false], ['thermal', -146, -776, 30, 7, true], ['ice', -112, 616, 18, 4, false], ['thermal', -371, 224, 24, 5, true],
];
const FIRST = 3000;
export const fields: Field[] = PLACES.map(([kind, x, z, radius, count, hot], id) => {
  const at = (turn: number, far: number): Point => ({ x: x + sin(turn) * far, z: z + cos(turn) * far });
  // The vents stand in a ring with room for a collector on each, and the lava lies in the middle.
  return { id, kind, x, z, radius, vents: Array.from({ length: count }, (_, i) => ({ id: FIRST + id * 10 + i, ...at(id + i / count * 2 * PI, radius - 4.5) })), lava: hot ? [{ x, z, r: 4.2 }, { ...at(id + 0.9, 5.5), r: 2.6 }, { ...at(id + 3.4, 5), r: 2.2 }] : [] };
});
export const lava: Lava[] = fields.flatMap(f => f.lava);
/** How far a place is from the edge of the nearest lava. Negative: in it. */
export const toLava = (p: Point): number => Math.min(...lava.map(l => distance(l, p) - l.r));
export const fieldAt = (p: Point): Field | null => fields.find(f => distance(f, p) < f.radius + 3) ?? null;
