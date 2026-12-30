export type Point = { x: number; z: number };
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
export const angleBetween = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** Turn from angle a towards angle b, the short way round. */
export const turn = (a: number, b: number, k: number) => a + angleBetween(a, b) * k;
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
