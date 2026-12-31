// When things happen in the arrival, and where the ship is while it comes down. Numbers only, no drawing.
import { clamp, lerp, smooth } from './maths.ts';
import type { Building } from './state.ts';
import { BLD } from './data.ts';

/** Seconds from the start of the arrival, one mark for the start of each shot. It opens above Earth, then goes to the Moon, Mars and the outer worlds.
    At crossing the mothership flies to a new galaxy. From patience to leave we are at Veyra: along its side, into its hangar, and whole. */
export const FILM = { moon: 9, mars: 16.5, belt: 24, crossing: 31.5, patience: 40.5, hangar: 48, depart: 55, leave: 62.5, alongside: 70, entry: 78, sky: 86, touchdown: 97, end: 103 };
/** The crew ship skips space: it starts this long before touchdown, and the scene ends a little after. */
export const CREW_FILM = { touchdown: 9, end: 12 };
export const WALK_FROM = 2.7; // seconds after touchdown when the commander steps out

export type Descent = { back: number; height: number; pitch: number; boosters: number; legs: number; ramp: number; main: number; lift: number };
/** t: seconds from touchdown, negative before it. back: metres still to fly, height: metres above the ground. */
export function descent(t: number): Descent {
  const left = Math.max(0, -t);
  return {
    back: 620 * (Math.max(0, left - 2) / 9) ** 2,
    height: 260 * (left / 11) ** 2.2,
    pitch: 0.24 * smooth(9.5, 7, left) * smooth(2.2, 4.2, left),
    boosters: smooth(7.6, 4.4, left),
    legs: between(left, 6.5, 3.5),
    ramp: smooth(0.8, 2.4, t),
    main: smooth(5, 7.5, left),
    lift: t < 0 ? 0.72 + 0.28 * smooth(3, 7, left) : 1 - smooth(0, 0.7, t),
  };
}

/** What you bump into around the ship. The circles overlap the gaps between hull and engine pods, so nobody gets caught in a nook. x: to its left, z: to its nose. */
const CIRCLES = [{ x: 0, z: 7, r: 1.6 }, { x: 0, z: 4.2, r: 2 }, { x: 0, z: 1.8, r: 2.4 }, { x: 2.3, z: -1.2, r: 3.4 }, { x: -2.3, z: -1.2, r: 3.4 }, { x: 2, z: -5.8, r: 2.9 }, { x: -2, z: -5.8, r: 2.9 }, { x: 0, z: -7.6, r: 2 }];
/** Where the ramp hinges, from the ship's middle, and how long it is. */
export const RAMP = { x: 2.16, y: 2.8, z: 2, length: 4.5 };
export const RAMP_DOWN = Math.asin((RAMP.y - 0.06) / RAMP.length);
export const RAMP_SLOPE = Math.tan(RAMP_DOWN);
export const SHIP_REACH = 10; // metres from its middle to its nose
const FACING = -1.063; // the ramp comes down towards where the commander first stands
export type Circle = { x: number; z: number; r: number };
/** Turn a place on the ship into a place on the ground. */
export const fromShip = (heading: number, x: number, z: number) => ({ x: x * Math.cos(heading) + z * Math.sin(heading), z: z * Math.cos(heading) - x * Math.sin(heading) });
const circlesAt = (heading: number): Circle[] => CIRCLES.map(c => ({ ...fromShip(heading, c.x, c.z), r: c.r }));

/** Bases from before this ship may have buildings close in, so it parks in the direction with the most room. */
export function park(buildings: Building[]): { heading: number; circles: Circle[] } {
  let best = FACING, room = -Infinity;
  for (let i = 0; i < 16; i++) {
    const heading = FACING + i * Math.PI / 8, circles = circlesAt(heading);
    const space = Math.min(1, ...buildings.flatMap(b => circles.map(c => Math.hypot(b.x - c.x, b.z - c.z) - c.r - (b.kind === 'pad' ? 0 : BLD[b.kind].radius))));
    if (space > room + 0.01) { room = space; best = heading; }
  }
  return { heading: best, circles: circlesAt(best) };
}

export const between = (t: number, from: number, to: number) => clamp((t - from) / (to - from), 0, 1);
/** Start gently, end gently. */
export const glide = (t: number, from: number, to: number, a: number, b: number) => lerp(a, b, smooth(from, to, t));
