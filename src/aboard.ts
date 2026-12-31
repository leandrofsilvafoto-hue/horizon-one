// Inside the lander: its floor plan, the ramp up to the door, and the places to use. Measured from the middle of the ship: x to its left, where the door is, and z to its nose.
import { RAMP, RAMP_SLOPE } from './flight.ts';
import { clamp, lerp, type Point } from './maths.ts';
import { groundAt } from './planet.ts';
import { fromPlan, toPlan, type Rect, type Station } from './plans.ts';

const { abs, hypot, min, max } = Math;
export const DECK = RAMP.y; // metres from the ground up to the floor
/** Half the width of the cabin, from tail to nose. The walls follow the hull. */
export const SIDES: [z: number, half: number][] = [[-6.8, 1.42], [-4.6, 1.72], [-1.6, 1.94], [1.6, 1.96], [3.4, 1.86], [5, 1.66], [6.4, 1.34], [7.5, 0.98]];
export const TAIL = SIDES[0][0], NOSE = SIDES[SIDES.length - 1][0];
export function halfWidth(z: number): number {
  const i = clamp(SIDES.findIndex(s => s[0] >= z), 1, SIDES.length - 1), [a, wa] = SIDES[i - 1], [b, wb] = SIDES[i];
  return lerp(wa, wb, clamp((z - a) / (b - a), 0, 1));
}
export const DOORWAY = { z: RAMP.z, half: 0.72 };
const FOOT = RAMP.x + RAMP.y / RAMP_SLOPE; // where the ramp meets the ground
/** The low walls between the rooms, with a way through in the middle. */
export const BULKHEADS = [{ z: 3.75, gap: 0.62 }, { z: -1.95, gap: 0.66 }];
const SOLID: Rect[] = [
  ...BULKHEADS.flatMap(({ z, gap }): Rect[] => [[-2.4, -gap, z - 0.08, z + 0.08], [gap, 2.4, z - 0.08, z + 0.08]]),
  [-2.4, 2.4, 6.05, 8], [-1.05, -0.42, 5.1, 5.75], [0.42, 1.05, 5.1, 5.75], // the console and two seats
  [-2.4, -1.35, 1, 3], // suit rack
  [-2.4, -1.12, -1.75, 0.6], [1.12, 2.4, -1.75, 0.6], // the hold, on both sides
  [-2.4, -0.62, -5.75, -3.45], // bunk
  [0.95, 2.4, -4.5, -2.15], // galley and table
  [-2.4, 2.4, -7.2, -6.2], // lockers across the tail
];
export type ShipStation = 'helm' | 'suit' | 'hold' | 'bunk';
export const STATIONS: (Station & { id: ShipStation })[] = [
  { id: 'helm', name: 'Flight deck', x: 0, z: 4.75, reach: 1.1 },
  { id: 'suit', name: 'Suit rack', x: -0.85, z: 2, reach: 0.95 },
  { id: 'hold', name: 'Ship’s hold', x: 0, z: -0.6, reach: 1.05 },
  { id: 'bunk', name: 'Your bunk', x: -0.15, z: -4.6, reach: 1.25 },
];
/** Where the commander lies: the middle of the mattress, with the head towards the tail. */
export const BUNK = { x: -1.12, z: -4.6, high: 0.86 };

const at = (heading: number) => ({ x: 0, z: 0, angle: heading });
/** A place on the planet, seen from the ship, and back again. */
export const toShip = (heading: number, p: Point): Point => toPlan(at(heading), p);
export const offShip = (heading: number, p: Point): Point => fromPlan(at(heading), p);

const inCabin = (q: Point) => q.z > TAIL && q.z < NOSE && abs(q.x) < halfWidth(q.z);
const onRamp = (q: Point) => q.x > 0 && q.x < FOOT && abs(q.z - DOORWAY.z) < DOORWAY.half;
export const isInside = (heading: number, p: Point): boolean => abs(p.x) + abs(p.z) < 14 && inCabin(toShip(heading, p));
/** Metres to the bottom of the ramp. */
export const toRamp = (heading: number, p: Point): number => { const q = toShip(heading, p); return hypot(q.x - FOOT, q.z - DOORWAY.z); };
/** Metres to the door. */
export const toDoor = (heading: number, p: Point): number => { const q = toShip(heading, p); return hypot(q.x - halfWidth(DOORWAY.z), q.z - DOORWAY.z); };
/** Does something this size stand where the ramp comes down? */
export const blocksRamp = (heading: number, p: Point, radius: number): boolean => { const q = toShip(heading, p); return hypot(q.x - clamp(q.x, RAMP.x, FOOT + 0.6), q.z - clamp(q.z, DOORWAY.z - 0.85, DOORWAY.z + 0.85)) < radius; };

/** Metres above sea level that you stand at in the ship or on its ramp, or null on the ground. */
export function shipFloor(heading: number, p: Point): number | null {
  if (abs(p.x) + abs(p.z) > 14) return null;
  const q = toShip(heading, p), base = groundAt(0, 0);
  if (inCabin(q)) return base + DECK;
  return onRamp(q) ? max(groundAt(p.x, p.z), base + min(DECK, DECK - (q.x - RAMP.x) * RAMP_SLOPE)) : null;
}

/** Push something round out of a block. */
function pushOff(q: Point, [x0, x1, z0, z1]: Rect, radius: number): void {
  const dx = q.x - clamp(q.x, x0, x1), dz = q.z - clamp(q.z, z0, z1), d = hypot(dx, dz);
  if (d >= radius) return;
  if (d > 1e-6) { q.x += dx / d * (radius - d); q.z += dz / d * (radius - d); return; }
  const ways = [q.x - x0, x1 - q.x, q.z - z0, z1 - q.z], k = ways.indexOf(min(...ways));
  if (k === 0) q.x = x0 - radius; else if (k === 1) q.x = x1 + radius; else if (k === 2) q.z = z0 - radius; else q.z = z1 + radius;
}

/** Keep somebody on foot on the floor of the ship, or on its ramp. Returns false when they are on neither, and the ground outside decides. rampDown: the way in is open. */
export function keepAboard(heading: number, p: Point, rampDown: boolean): boolean {
  if (abs(p.x) + abs(p.z) > 14) return false;
  const q = toShip(heading, p), body = 0.32;
  if (rampDown && q.x > halfWidth(q.z) - body && onRamp(q)) {
    // In the doorway or on the ramp: only along it.
    const side = DOORWAY.half - body;
    q.z = clamp(q.z, DOORWAY.z - side, DOORWAY.z + side);
  } else if (q.z > TAIL - 0.5 && q.z < NOSE + 0.5 && abs(q.x) < halfWidth(q.z) + 0.25) {
    for (const r of SOLID) pushOff(q, r, body);
    q.z = clamp(q.z, TAIL + body, NOSE - body);
    const w = halfWidth(q.z) - body;
    q.x = clamp(q.x, -w, w);
  } else {
    // Nobody steps onto the ramp from the side, or stands under it.
    const { x, z } = q;
    if (rampDown) pushOff(q, [RAMP.x, FOOT - 0.7, DOORWAY.z - 0.85, DOORWAY.z + 0.85], 0.4);
    if (q.x !== x || q.z !== z) Object.assign(p, offShip(heading, q));
    return false;
  }
  Object.assign(p, offShip(heading, q));
  return true;
}

export function shipStation(heading: number, p: Point): (typeof STATIONS)[number] | null {
  const q = toShip(heading, p);
  let best: (typeof STATIONS)[number] | null = null, least = Infinity;
  for (const s of STATIONS) { const d = hypot(s.x - q.x, s.z - q.z); if (d < s.reach! && d < least) { best = s; least = d; } }
  return best;
}
