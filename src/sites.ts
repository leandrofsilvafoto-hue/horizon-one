// Where HELIX left things on Veyra: supply landers that crashed, and depots that were laid for Horizon Zero. What is in them, and how the last care package is kept in a save.
// What happens when one is found and opened is in salvage.ts, the shapes are in caches.ts. Saves name these sites, so never rename one.
// They were chosen on level ground, clear of ore, mines, fields, rock pillars, burrows and the places in places.ts.
import { ITEMS, type Cost } from './data.ts';
import { FOUND_IDS, type FoundId } from './gear.ts';
import { distance, type Point } from './maths.ts';
import type { State } from './state.ts';

export type SiteId = 'courier3' | 'courier7' | 'courier11' | 'depot1' | 'depot2' | 'depot3' | 'depot4';
/** r: metres from the middle that belong to it. solid: what you bump into: metres east, metres south, radius. log: what you read when it opens. */
export type Site = Point & { id: SiteId; kind: 'lander' | 'depot'; name: string; note: string; r: number; solid: [number, number, number][]; gear: FoundId; gives: Cost; log: string[] };
const WRECK: Site['solid'] = [[0, 0, 2.3], [-3.6, 2.6, 0.9]], VAULT: Site['solid'] = [[0, 0, 2.2], [3.4, 1.2, 0.8]];
export const SITES: Site[] = [
  { id: 'courier3', kind: 'lander', name: 'Courier 3', note: 'A supply lander, and it came down hard', x: 240, z: -42, r: 6, solid: WRECK, gear: 'cryoLoop', gives: { glass: 8, cable: 10, circuit: 3 },
    log: ['Courier 3 was sent ahead of you with supplies, and was listed as lost in orbit. It was not. It flew into the ground with its engines running.', 'The cargo net held. Most of it is still good.'] },
  { id: 'courier7', kind: 'lander', name: 'Courier 7', note: 'Half of it is under the dust', x: 142, z: 434, r: 6, solid: WRECK, gear: 'exoTendons', gives: { circuit: 5, powerCell: 2, meals: 6 },
    log: ['Courier 7 thought it was four hundred metres higher than it was. So did Courier 3.', 'Whatever confuses their radar, it comes out of the ground here.'] },
  { id: 'courier11', kind: 'lander', name: 'Courier 11', note: 'Its beacon is still blinking', x: 644, z: 647, r: 6, solid: WRECK, gear: 'ghostWeave', gives: { titanBar: 8, circuit: 8, powerCell: 4 },
    log: ['The last of the three, and the only one that recorded its own fall.', 'You take the memory out of it. With all three, the Long Patience can work out what pulls its landers off course.'] },
  { id: 'depot1', kind: 'depot', name: 'Depot one', note: 'Sealed for eleven years. The stamp says 00', x: -31, z: -286, r: 6, solid: VAULT, gear: 'meridianArms', gives: { ironBar: 16, glass: 6, meals: 4 },
    log: ['Four names are painted on the lid. None of them is Adeyemi. This was laid down for the crew that never came.', 'Inside lie arm plates in gold and white, still in their foil. The label says Meridian, one of four.'] },
  { id: 'depot2', kind: 'depot', name: 'Depot two', note: 'Somebody has tried to open it with a cutter', x: -539, z: 194, r: 6, solid: VAULT, gear: 'meridianLegs', gives: { titanBar: 6, circuit: 4, ammo: 3 },
    log: ['There are cuts all around the lock. Adeyemi found this one. She had no code for it, and nobody gave her one.', 'The inventory lists ammunition. Eleven years ago, somebody already thought a crew would need it here.'] },
  { id: 'depot3', kind: 'depot', name: 'Depot three', note: 'The ground around it is scratched', x: 408, z: -486, r: 6, solid: VAULT, gear: 'meridianHead', gives: { circuit: 6, powerCell: 4, ammo: 4 },
    log: ['The helmet lies on top. Its visor is coated against a dose of radiation that no survey of Veyra has ever mentioned.', 'You check the date on the crate. It was packed before the survey.'] },
  { id: 'depot4', kind: 'depot', name: 'Depot four', note: 'The largest of them, and the furthest out', x: -808, z: -698, r: 6, solid: VAULT, gear: 'meridianChest', gives: { iridium: 6, powerCell: 6, ammo: 6 },
    log: ['The last piece. On the inside of the plate there is a line that was not meant for you:', '*“Meridian, type 4. For work at depth, in the presence of.”', 'The rest has been scraped off.'] },
];
const byId = new Map(SITES.map(o => [o.id, o]));
export const siteOf = (id: SiteId): Site => byId.get(id)!;
/** The crash or depot somebody is at, or within some metres of. */
export const siteAt = (p: Point, metres = 0): Site | null => SITES.find(o => distance(o, p) < o.r + metres) ?? null;

/** The care package. x, z: where it comes down. near, wide: the circle on the map that it is somewhere in. gear: the special thing in it, null once there is nothing new left. left: the supplies still inside. was: the mission that was on the screen before. */
export type Drop = Point & { near: Point; wide: number; gear: FoundId | null; left: Cost; down?: true; seen?: true; open?: true; was?: string };
/** seen: sites on the map. left: what is still in the ones that are open, by site. count: packages opened so far. */
export type Loot = { seen: string[]; left: Record<string, Cost>; count: number; drop?: Drop };

/** Saves can come from outside. */
export function lootFits(s: State): boolean {
  const l = s.loot;
  if (l === undefined) return true;
  const real = (...v: unknown[]) => v.every(n => typeof n === 'number' && Number.isFinite(n)), pile = (c: Cost) => !!c && Object.entries(c).every(([k, n]) => (ITEMS as string[]).includes(k) && real(n) && n >= 0), site = (id: string) => byId.has(id as SiteId);
  if (!l || !Array.isArray(l.seen) || !l.seen.every(site) || !l.left || !Object.keys(l.left).every(site) || !Object.values(l.left).every(pile) || !real(l.count)) return false;
  const d = l.drop;
  return !d || (real(d.x, d.z, d.near?.x, d.near?.z, d.wide) && pile(d.left) && (d.gear === null || FOUND_IDS.includes(d.gear)) && (d.was === undefined || typeof d.was === 'string'));
}
