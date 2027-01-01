// Carrying things: what the commander can reach, and moving it by hand between the backpack, the rover, the ship, buildings, chests and machines.
import { BLD, DIG, ITEMS, MINERALS, RECIPES, RES, TUNE, UPG, type BuildingKind, type Cost, type ItemKind, type Stock } from './data.ts';
import { isChest } from './chests.ts';
import { bag, bagSize, me, packSize, roverSize, total, type Game } from './game.ts';
import { distance } from './maths.ts';
import { planOf } from './plans.ts';
import { buildingById } from './power.ts';
import { cacheOf, pileIn, type CacheId } from './salvage.ts';
import { SHIP, isSite, siteNeeds, stock, trayOf, type Building } from './state.ts';
import { binSize, isMachine, seamOf } from './underground.ts';
import { vehicleOf } from './vehicles.ts';
import { WALLS, wallById, wallMiddle, wallName, wallNeeds, wallWants, wanting } from './walls.ts';

/** One place that holds things. size: how many units fit, or null for no limit. room: how many more of one item it takes. */
export type Spot = { name: string; size: number | null; things: () => Readonly<Stock>; room: (k: ItemKind) => number; add: (k: ItemKind, n: number) => void };
const pile = (name: string, things: Stock, size: number | null, takes: (k: ItemKind) => boolean = () => true): Spot => ({
  name, size, things: () => things, room: k => !takes(k) ? 0 : size === null ? Infinity : Math.max(0, size - total(things)), add: (k, n) => { things[k] += n; },
});

/** What the commander can put things in or take them out of right now: the backpack, and the rover when it stands close by. At the wheel, only the rover. */
export function carriers(g: Game): Spot[] {
  const r = g.s.rover, cargo = () => pile(vehicleOf(r!).name, r!.cargo, roverSize(g));
  if (g.s.inRover) return [cargo()];
  return [pile('Backpack', g.s.pack, packSize(g)), ...(r && distance(r, me(g)) < TUNE.roverNear ? [cargo()] : [])];
}
/** How much of one item is at hand. */
export const atHand = (g: Game, k: ItemKind): number => carriers(g).reduce((n, c) => n + c.things()[k], 0);
/** Use up some of what is at hand. Returns how much there was. */
export function useUp(g: Game, k: ItemKind, count: number): number {
  let left = count;
  for (const c of carriers(g)) { const n = Math.min(left, c.things()[k]); c.add(k, -n); left -= n; }
  return count - left;
}

const makes = [...Object.values(RECIPES).map(r => ({ at: r.at, takes: r.takes })), ...Object.values(UPG).map(u => ({ at: u.at as BuildingKind, takes: u.cost }))];
/** Can a building of this kind do anything with this item? The galley also keeps the meals. */
export const usedAt = (kind: BuildingKind, k: ItemKind): boolean => makes.some(m => m.at === kind && m.takes[k]) || (kind === 'habitat' && k === 'meals');
/** Does this kind of building have materials of its own? */
export const hasTray = (kind: BuildingKind): boolean => ITEMS.some(k => usedAt(kind, k));

/** Which place: the ship, the parked rover, or a building with maybe one of its chests. */
export type PlaceId = { at: 'cache'; id: CacheId } | { at: 'wall'; id: number } | { at: 'ship' } | { at: 'rover' } | { at: 'building'; id: number; station?: string };
export function spotOf(g: Game, p: PlaceId): Spot | null {
  if (p.at === 'ship') return pile('Ship’s hold', g.s.stores, null);
  if (p.at === 'cache') { const inside = pileIn(g, p.id); return inside && { name: cacheOf(g, p.id)!.name, size: null, things: () => pileIn(g, p.id)!.things, room: () => 0, add: (k, n) => inside.take(k, -n) }; }
  if (p.at === 'wall') return wallSpot(g, p.id);
  if (p.at === 'rover') return g.s.rover && pile(vehicleOf(g.s.rover).name, g.s.rover.cargo, roverSize(g));
  const b = buildingById(g.s, p.id);
  if (!b) return null;
  if (isSite(b)) return { name: BLD[b.kind].name, size: total(stock(BLD[b.kind].cost)), things: () => b.fed!, room: k => siteNeeds(b, k), add: (k, n) => { b.fed![k] += n; } };
  if (isChest(p.station)) {
    const station = p.station, plan = planOf(b)?.stations.find(s => s.id === station), kept = () => b.chests?.[station] ?? stock();
    // An empty chest is not saved.
    return plan ? { name: plan.name, size: TUNE.chestSize, things: kept, room: () => TUNE.chestSize - total(kept()), add: (k, n) => { ((b.chests ??= {})[station] ??= stock())[k] += n; if (!ITEMS.some(i => kept()[i])) delete b.chests[station]; } } : null;
  }
  if (b.kind === 'quarry') return pile('Stone yard', trayOf(b), binSize(b), k => k === 'stone' || k === 'sand');
  if (isMachine(b.kind)) { const kind = seamOf(b)!.kind; return { name: b.kind === 'rig' ? 'Ore bin' : 'Tank', size: binSize(b), things: () => stock({ [kind]: b.ore ?? 0 }), room: () => 0, add: (_, n) => { b.ore = (b.ore ?? 0) + n; } }; }
  return hasTray(b.kind) || b.tray ? pile(BLD[b.kind].name, trayOf(b), TUNE.traySize, k => usedAt(b.kind, k)) : null;
}

/** One piece of wall that waits for materials. What it has no use for any more goes on to the next ones close by. */
function wallSpot(g: Game, id: number): Spot | null {
  const w = wallById(g.s, id), wants = w && wallWants(w);
  if (!w || !wants) return null;
  const row = [w, ...wanting(g.s, wallMiddle(w), WALLS.spill).filter(o => o !== w)];
  return { name: wallName(w), size: total(stock(wants)), things: () => w.fed!, room: k => row.reduce((n, o) => n + wallNeeds(o, k), 0), add: (k, n) => { if (n < 0) { w.fed![k] += n; return; } for (const o of row) { const some = Math.min(n, wallNeeds(o, k)); if (o.fed) o.fed[k] += some; n -= some; } } };
}
/** Move up to so many of each item. Returns how many units went across. */
export function moveThings(g: Game, from: Spot, to: Spot, picks: Cost): number {
  let moved = 0;
  for (const k of ITEMS) {
    const n = Math.floor(Math.max(0, Math.min(picks[k] ?? 0, from.things()[k], to.room(k))));
    if (!n) continue;
    from.add(k, -n);
    to.add(k, n);
    moved += n;
  }
  if (moved) g.events.push({ type: 'sound', name: 'unload' }, { type: 'save' });
  return moved;
}
export const ALL: Cost = Object.fromEntries(ITEMS.map(k => [k, Infinity]));
/** Put in whatever is at hand that this place takes, up to these amounts. */
export const putIn = (g: Game, to: Spot, picks: Cost = ALL): number => carriers(g).reduce((n, c) => n + moveThings(g, c, to, picks), 0);
/** Take things out, into the backpack first and then the rover. */
export const takeOut = (g: Game, from: Spot, picks: Cost = ALL): number => carriers(g).reduce((n, c) => n + moveThings(g, from, c, picks), 0);

/** Everything put away at the base, wherever it lies: the ship, buildings and chests. Not what is carried, still in a rig, or built into something. */
export function atBase(g: Game): Stock {
  const all = stock(g.s.stores), add = (m: Readonly<Stock>) => { for (const k of ITEMS) all[k] += m[k]; };
  for (const b of g.s.buildings) { if (b.tray) add(b.tray); if (b.chests) Object.values(b.chests).forEach(add); }
  return all;
}
/** Where one item lies, the largest pile first. */
export function whereIs(g: Game, k: ItemKind): { name: string; id: number; count: number }[] {
  return [{ name: 'Ship', id: SHIP, count: g.s.stores[k] }, ...g.s.buildings.map(b => ({ name: BLD[b.kind].name, id: b.id, count: (b.tray?.[k] ?? 0) + Object.values(b.chests ?? {}).reduce((n, c) => n + c[k], 0) }))]
    .filter(o => o.count > 0).sort((a, b) => b.count - a.count);
}
/** Cargo full, in words for the player. */
export const fullText = 'You can’t carry more. Put it away at the ship or where it is needed.';
/** The counter at the top of the screen: what comes out of the ground, and water. */
export const COUNTED: ItemKind[] = [...MINERALS, 'water'];
export const isRare = (k: ItemKind): boolean => k === 'stone' || k === 'sand' || (!!RES[k].raw && DIG[k as keyof typeof DIG].tier === 4);
export const roomLeft = (g: Game): number => Math.max(0, bagSize(g) - total(bag(g)));
export type { Building };
