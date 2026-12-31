// Lockers and chests inside buildings. Each holds its own things; hands.ts moves them.
import type { Stock } from './data.ts';
import { stock, type Building } from './state.ts';

export const isChest = (station: string | undefined): station is string => station === 'locker' || station === 'chest';
/** What is in a chest now. An empty one is not saved. */
export const chestOf = (b: Building, station: string): Readonly<Stock> => b.chests?.[station] ?? stock();
