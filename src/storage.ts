// The menu of a chest or locker: what you carry or what the base has on one side, what is put away on the other.
import { BLD, ITEMS, RES, TUNE, type ItemKind, type Stock } from './data.ts';
import { chestOf, moveItem, type Other } from './chests.ts';
import { bag, bagSize, canUnload, total, type Game } from './game.ts';
import { PLANS } from './plans.ts';
import { buildingById } from './power.ts';
import { closeSheet, deck, gem, openSheet } from './sheets.ts';
import { setStage } from './stage.ts';

/** One side: a name, how full it is, and a line for each thing in it. way: what the buttons do. */
function side(name: string, things: Readonly<Stock>, size: number | null, way: 'in' | 'out', empty: string): string {
  const all = ITEMS.filter(k => things[k] > 0), n = total(things as Stock), word = way === 'in' ? 'Store' : 'Take';
  const line = (k: ItemKind) => `<div>${gem(k)}<span><b>${RES[k].name}</b><small>${things[k]}</small></span><button data-id="${way}:${k}:1" aria-label="${word} one ${RES[k].name}">1</button><button data-id="${way}:${k}:all" aria-label="${word} all ${RES[k].name}">All</button></div>`;
  return `<div class="hold"><header><b>${name}</b><span>${size ? `${n}/${size}` : n}</span></header></div>` + (size ? `<div class="meter" style="--share:${Math.min(1, n / size)}"><i></i></div>` : '')
    + (all.length ? `<div class="shelf">${all.map(line).join('')}</div>` : `<p class="hint">${empty}</p>`);
}

export function openStorage(g: Game, id: number, station: string, from?: Other, again = false): void {
  const b = buildingById(g.s, id);
  if (!b) return closeSheet();
  const name = PLANS[b.kind]!.stations.find(s => s.id === station)!.name, chest = chestOf(b, station), mine: Other = from ?? (total(bag(g)) ? 'bag' : 'stores'), carried = bag(g);
  if (!again) setStage(b.kind);
  const pick = (to: Other, text: string) => `<button data-id="${to}" aria-pressed="${mine === to}">${text}</button>`;
  const left = `<div class="pick">${pick('bag', 'Carrying')}${pick('stores', 'Base stores')}</div>`
    + (mine === 'bag' ? side('Carrying', carried, bagSize(g), 'in', 'You carry nothing.') + (canUnload(g) ? '<p class="hint">What you carry goes to the base stores by itself here.</p>' : '') : side('Base stores', g.s.stores, null, 'in', 'The base has nothing yet.'));
  const right = side(name, chest, TUNE.chestSize, 'out', 'Empty.') + '<p class="hint">Things put away here are kept aside. Buildings and the crew leave them alone.</p>';
  openSheet(`${BLD[b.kind].name}, ${name.toLowerCase()}`, deck(left, right), tap => {
    if (tap === 'bag' || tap === 'stores') return openStorage(g, id, station, tap, true);
    const [way, item, count] = tap.split(':');
    moveItem(g, b, station, item as ItemKind, count === 'all' ? Infinity : 1, way === 'in' ? 'chest' : 'bag', mine);
    openStorage(g, id, station, mine, true);
  }, undefined, undefined, () => openStorage(g, id, station, mine, true));
}
