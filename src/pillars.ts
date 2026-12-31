// How much stone the rock pillars hold, and where a quarry can stand beside one. No drawing here.
import { crags, type Crag } from './crags.ts';
import { ZERO } from './data.ts';
import { BUILD_REACH, distance, type Point } from './maths.ts';
import { mines, nearMouth } from './mines.ts';
import { depositSpots, roughness } from './planet.ts';
import { fields } from './vents.ts';

/** Pillars are numbered from here in State.seams: 0 is for surface deposits, 1000 veins, 2000 deep ones, 3000 vents, 4000 far fields. */
export const PILLARS = 5000;
/** Units of stone in a whole pillar formation. */
export const pillarUnits = (c: Crag): number => Math.round(60 + 90 * c.size ** 2);
export const pillarLeft = (s: { seams?: Record<string, number> }, c: Crag): number => Math.max(0, pillarUnits(c) - (s.seams?.[PILLARS + c.id] ?? 0));

/** Metres from the middle of a quarry to the middle of its pit. Its boom is made for this. */
export const TO_PIT = 14;
export type QuarrySpot = Point & { id: number; angle: number; pit: Crag };
/** Beside every pillar that has level ground for a quarry on one side, the side nearest to the ship first. angle: the way the quarry faces, towards its pit. */
export const quarrySpots: QuarrySpot[] = crags.filter(c => c.kind === 'columns' && c.size <= 1.6 && Math.hypot(c.x, c.z) < BUILD_REACH - 30 && Math.hypot(c.x, c.z) > 45).flatMap(c => {
  const home = Math.atan2(-c.x, -c.z);
  for (const off of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
    const a = home + off * Math.PI / 6, at = { x: c.x + Math.sin(a) * TO_PIT, z: c.z + Math.cos(a) * TO_PIT };
    if (roughness(at.x, at.z, 5) > 1.5 || crags.some(o => o !== c && distance(o, at) < o.reach + 7) || depositSpots.some(d => !d.bare && distance(d, at) < 7.5) || mines.some(m => distance(m, at) < 24) || nearMouth(at, 8) || fields.some(f => distance(f, at) < f.radius + 8) || distance(at, ZERO) < 30) continue;
    return [{ ...at, id: PILLARS + c.id, angle: a + Math.PI, pit: c }];
  }
  return [];
});
