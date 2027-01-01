export type Point = { x: number; z: number };
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
export const angleBetween = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** Turn from angle a towards angle b, the short way round. */
export const turn = (a: number, b: number, k: number) => a + angleBetween(a, b) * k;

/** Metres one stride (two steps) covers at a speed on foot. Walking up to GAIT[0] metres a second, running from GAIT[1]. Both the legs and the sound of the steps go by this. */
export const strideAt = (speed: number): number => speed < 2.1 ? 1.05 + 0.35 * speed : 1.785 + 0.5 * (speed - 2.1);
export const GAIT = [1.9, 2.9] as const;

/* The planet is round: go this far in a straight line and you are back. x and z run from -HALF to HALF, and each side joins up with the opposite one.
   Mines lie far outside that, see mines.ts, so anything further apart than this in x is not on the same surface. */
export const ROUND = 2400, HALF = ROUND / 2;
/** Everything that is built, and every mine and field, lies within this many metres of the ship. So none of it is ever seen across the line where the map joins up. */
export const BUILD_REACH = 800;
const APART = 3000;
/** The short way from a to b along x or z, going round the back of the planet if that is shorter. */
const short = (d: number): number => d > HALF && d < APART ? d - ROUND : d < -HALF && d > -APART ? d + ROUND : d;
/** Bring a place on the surface back between -HALF and HALF. */
export const wrap = (v: number): number => v >= HALF || v < -HALF ? v - ROUND * Math.floor((v + HALF) / ROUND) : v;
/** Where b is as seen from a: b itself, or its copy on this side when the short way leads over the line where the map joins up. For directions, and for drawing. */
export const near = (a: Point, b: Point): Point => ({ x: a.x + short(b.x - a.x), z: a.z + short(b.z - a.z) });
/** Metres between two places, the short way round the planet. */
export const distance = (a: Point, b: Point): number => Math.hypot(short(a.x - b.x), short(a.z - b.z));
