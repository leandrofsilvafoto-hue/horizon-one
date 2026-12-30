// Putting things away: each locker and chest in a building holds its own things.
import { ITEMS, TUNE, type ItemKind, type Stock } from './data.ts';
import { bag, bagSize, total, type Game } from './game.ts';
import { PLANS } from './plans.ts';
import { stock, type Building } from './state.ts';

export const isChest = (station: string | undefined): station is string => station === 'locker' || station === 'chest';
/** What is in a chest now. An empty one is not saved. */
export const chestOf = (b: Building, station: string): Readonly<Stock> => b.chests?.[station] ?? stock();

/** What a chest trades with: what the commander carries, or the stores of the base. */
export type Other = 'bag' | 'stores';
/** Move up to `count` of one item into a chest, or out of it ('bag'), from or to `other`. Returns how many moved. */
export function moveItem(g: Game, b: Building, station: string, item: ItemKind, count: number, into: 'chest' | 'bag', other: Other = 'bag'): number {
  if (!isChest(station) || !PLANS[b.kind]?.stations.some(s => s.id === station)) return 0;
  const chest = (b.chests ??= {})[station] ??= stock(), mine = other === 'bag' ? bag(g) : g.s.stores;
  const [from, to, size] = into === 'chest' ? [mine, chest, TUNE.chestSize] : [chest, mine, other === 'bag' ? bagSize(g) : Infinity];
  const n = Math.max(0, Math.min(count, from[item], size - total(to)));
  from[item] -= n;
  to[item] += n;
  if (!ITEMS.some(k => chest[k])) delete b.chests[station];
  if (n) g.events.push({ type: 'sound', name: 'unload' }, { type: 'save' });
  return n;
}
