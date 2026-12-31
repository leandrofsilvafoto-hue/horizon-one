// What makes the planet feel round: the ground falls away with distance, and a straight way out leads home again.
import { ROUND, angleBetween, distance, near, type Point } from './maths.ts';

/** How large the planet looks, in metres from its middle. Its real size for one lap would be 380, which makes a comic little ball. */
const LOOKS = 1300;
export const FALL = 1 / (2 * LOOKS);
/** How far below its flat place something appears, by how far away from the camera it is. */
export const fallAt = (dx: number, dz: number): number => (dx * dx + dz * dz) * FALL;
/** For hand-written shaders of things that stand on the planet: give them this uniform and put `bent` before gl_Position. It is 0 while a scene in space is drawn. */
export const bending = { value: FALL };
export const BENT = 'uniform float bending; vec4 bent(vec4 v) { vec3 skyward = viewMatrix[1].xyz, level = v.xyz - skyward * dot(v.xyz, skyward); v.xyz -= skyward * dot(level, level) * bending; return v; }\n';

/**
 * On a ball every straight way out leads back to where you began. On this map only some directions do, the others would pass the base
 * at a distance. So whoever keeps going straight for a long time is turned a tiny bit at a time, a degree every hundred metres or so, until they meet it.
 */
export type Course = { x: number; z: number; heading: number; gone: number };
const LONG = 400, WIDE = 0.42; // metres of going straight before it begins; the furthest it ever turns you, in radians
/** How far to turn for the last bit of the way. p: where somebody is now. heading: the way they are going, or null when they stand still. */
export function homeward(c: Course, p: Point, heading: number | null): number {
  const from = near(p, c), moved = distance(c, p);
  c.x = p.x; c.z = p.z;
  if (moved > 30) { c.gone = 0; return 0; } // put somewhere else
  if (heading === null || !moved) return 0;
  const off = angleBetween(c.heading, heading);
  if (Math.abs(off) > 0.12) { c.gone = 0; c.heading = heading; return 0; }
  c.heading += off * Math.min(1, moved / 30);
  if ((c.gone += moved) < LONG) return 0;
  const way = Math.atan2(p.x - from.x, p.z - from.z);
  let best = 0, far = Infinity;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const dx = i * ROUND - p.x, dz = j * ROUND - p.z, d = Math.hypot(dx, dz), turn = angleBetween(way, Math.atan2(dx, dz));
    if (d > 40 && d < far && Math.abs(turn) < WIDE) { far = d; best = turn; }
  }
  if (far === Infinity) return 0;
  const turn = Math.max(-0.0012, Math.min(0.0012, best * 1.6 / far)) * moved;
  c.heading += turn;
  return turn;
}
export const newCourse = (): Course => ({ x: 0, z: 0, heading: 0, gone: 0 });
