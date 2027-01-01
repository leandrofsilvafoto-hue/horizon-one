// Moving things by hand: what you carry on one side, the ship, a building, a chest or a machine on the other. Tap what you want, set how many, and move it all at once.
// A building site has the same page, but only takes what it still needs.
import { BLD, DIG, ITEMS, RECIPES, RES, UPG, type ItemKind } from './data.ts';
import { carriers, hasTray, moveThings, putIn, spotOf, usedAt, whereIs, type PlaceId, type Spot } from './hands.ts';
import { airHere, isAboard, total, type Game } from './game.ts';
import { recipeFor } from './jobs.ts';
import { LOOK } from './look.ts';
import { el } from './page.ts';
import { buildingById } from './power.ts';
import { act, closeSheet, deck, gem, meter, openSheet, tool } from './sheets.ts';
import { clearSite, goAboard, refill, startCable } from './simulation.ts';
import { setStage } from './stage.ts';
import { span } from './story.ts';
import { SHIP, isSite, levelOf, siteNeeds, type Building } from './state.ts';
import { symbol } from './symbols.ts';
import { rigProblem } from './underground.ts';
import { upkeep, upkeepTap } from './upkeep.ts';
import { airOf, kindOf, vehicleOf } from './vehicles.ts';

type Side = 'mine' | 'theirs';
/** What is picked, and how many of it. Kept until it is moved or the page is left. */
let picks: { side: Side; count: Map<ItemKind, number> } = { side: 'mine', count: new Map() };
let holder = 0; // which of the things you can carry with: the backpack or the rover
const words = { mine: ['Put in', 'Tap what you want to put in.'], theirs: ['Take', 'Tap what you want to take.'] } as const;

/** One side of the page: a name, how full it is, a line for each thing in it, and the button that moves what is picked. */
function side(which: Side, from: Spot, to: Spot, empty: string): string {
  const things = from.things(), n = total(things), list = ITEMS.filter(k => things[k] > 0), on = picks.side === which ? picks.count : new Map<ItemKind, number>(), sum = [...on.values()].reduce((a, b) => a + b, 0);
  const line = (k: ItemKind) => {
    const picked = on.get(k), can = to.room(k) > 0;
    return `<div class="${picked ? 'on' : ''}"><button data-id="pick:${which}:${k}" aria-pressed="${!!picked}" ${can ? '' : 'disabled'}>${gem(k)}<span><b>${RES[k].name}</b><small>${can ? things[k] : `${things[k]}, ${to.size !== null && total(to.things()) >= to.size ? 'no room' : 'not used here'}`}</small></span><em>${picked ?? ''}</em></button>`
      + (picked ? `<input type="range" min="1" max="${things[k]}" value="${picked}" data-item="${k}" aria-label="How many ${RES[k].name}">` : '') + '</div>';
  };
  const every = list.filter(k => to.room(k) > 0);
  return `<div class="hold"><header><b>${from.name}</b><span>${from.size !== null ? `${n}/${from.size}` : `${n} units`}</span></header></div>` + (from.size !== null ? `<div class="meter" style="--share:${Math.min(1, n / from.size)}"><i></i></div>` : '')
    + (list.length ? `<div class="shelf">${list.map(line).join('')}</div>` + `<div class="moves">${act('go:' + which, sum > 0, sum ? `${words[which][0]} ${sum}` : words[which][1])}<button data-id="all:${which}" ${every.length ? '' : 'disabled'}>Select all</button></div>` : `<p class="hint">${empty}</p>`);
}

/** Open a place to move things in and out. */
export function openStorage(g: Game, place: PlaceId, again = false): void {
  const theirs = spotOf(g, place), mine = carriers(g), b = place.at === 'building' ? buildingById(g.s, place.id) : null;
  if (!theirs || (place.at === 'building' && !b)) return closeSheet();
  if (b && isSite(b)) return openSite(g, b, again);
  if (!again) {
    picks = { side: 'mine', count: new Map() };
    holder = 0;
    if (place.at === 'cache') setStage(`cache-${place.id}`); else setStage(b ? b.kind : place.at === 'ship' ? 'ship' : kindOf(g.s.rover!), b ? { level: levelOf(b), worn: b } : { arm: !!g.s.upgrades.arm, rack: !!g.s.upgrades.rack, cannon: g.s.upgrades.siege ? 2 : g.s.upgrades.cannon ? 1 : 0, worn: place.at === 'rover' ? g.s.rover! : undefined });
  }
  // Beside the parked rover, its cargo is the other side of the page and not one of the things you carry with.
  const own = place.at === 'rover' ? mine.slice(0, 1) : mine, me = own[Math.min(holder, own.length - 1)], show = () => openStorage(g, place, true);
  // Things move on by themselves while the page is open, so never hold on to more than there is.
  for (const [k, n] of picks.count) { const most = (picks.side === 'mine' ? me : theirs).things()[k]; if (!most) picks.count.delete(k); else if (n > most) picks.count.set(k, most); }
  const tabs = own.length > 1 ? `<div class="pick">${own.map((o, i) => `<button data-id="with:${i}" aria-pressed="${o.name === me.name}">${o.name}</button>`).join('')}</div>` : '';
  const chest = place.at === 'building' && !!place.station, note = place.at === 'cache' ? 'What you leave here stays here. You can come back for it.' : place.at === 'ship' ? 'The hold has room for everything. Buildings can’t reach it, so carry them what they need.'
    : chest ? 'Things put away here are kept aside.' : b && hasTray(b.kind) ? `Uses ${ITEMS.filter(k => usedAt(b.kind, k)).map(k => RES[k].name.toLowerCase()).join(', ')}.` : b?.kind === 'quarry' ? [rigProblem(g, b), 'Takes the stone and sand your excavator brings.'].filter(Boolean).join('. ') : b ? rigProblem(g, b) : 'Load it here, or straight from any building it is parked beside.';
  const parked = place.at === 'rover' ? g.s.rover! : null, tank = !!parked && vehicleOf(parked).air > 0;
  const air = (tank ? meter('Its own air tank', `${Math.round(airOf(parked) * 100)}%`, airOf(parked)) : '') + ((place.at === 'ship' || tank) && !g.s.inRover ? act('air', g.s.oxygen < 0.995 && airHere(g) > 0, g.s.oxygen < 0.995 ? `Fill your suit, ${Math.round(g.s.oxygen * 100)}% now` : 'Your suit is full') : '') + (place.at === 'ship' && !g.s.inRover && !isAboard(g) ? '<button class="big again" data-id="board">Go inside</button>' : '');
  openSheet(place.at === 'cache' ? theirs.name : place.at === 'ship' ? 'The ship' : place.at === 'rover' ? vehicleOf(g.s.rover!).name : chest ? `${BLD[b!.kind].name}, ${theirs.name.toLowerCase()}` : BLD[b!.kind].name,
    deck(tabs + side('mine', me, theirs, 'You carry nothing.'), air + side('theirs', theirs, me, 'Empty.') + (note ? `<p class="hint">${note}</p>` : '') + (parked ? upkeep(g, parked) : '')), tap => {
      if (parked && upkeepTap(g, parked, tap, show)) return;
      const [what, which, item] = tap.split(':') as [string, Side, ItemKind];
      if (what === 'air') { refill(g); return closeSheet(); }
      if (what === 'board') { closeSheet(); return goAboard(g); }
      if (what === 'with') { holder = +which; picks.count.clear(); return show(); }
      const [from, to] = which === 'mine' ? [me, theirs] : [theirs, me];
      if (picks.side !== which) picks = { side: which, count: new Map() };
      if (what === 'pick') { if (picks.count.has(item)) picks.count.delete(item); else picks.count.set(item, Math.min(from.things()[item], Math.max(1, to.room(item)))); }
      if (what === 'all') { const every = ITEMS.filter(k => from.things()[k] > 0 && to.room(k) > 0), off = every.every(k => picks.count.get(k) === from.things()[k]); picks.count = new Map(off ? [] : every.map(k => [k, from.things()[k]])); }
      if (what === 'go') { moveThings(g, from, to, Object.fromEntries(picks.count)); picks.count.clear(); }
      show();
    }, undefined, undefined, show);
  el('sheetBody').oninput = e => { const t = e.target as HTMLInputElement; if (t.dataset.item) { picks.count.set(t.dataset.item as ItemKind, +t.value); show(); } };
}

/** A place that is only marked out: what it needs, what is there, and where to find the rest. */
function openSite(g: Game, b: Building, again: boolean): void {
  if (!again) setStage(b.kind);
  const info = BLD[b.kind], spot = spotOf(g, { at: 'building', id: b.id })!, show = () => openStorage(g, { at: 'building', id: b.id }, true), cost = info.cost, own = carriers(g);
  const hand = (k: ItemKind) => own.reduce((n, c) => n + c.things()[k], 0), can = ITEMS.some(k => siteNeeds(b, k) && hand(k)), inside = total(b.fed!);
  const rows = ITEMS.filter(k => cost[k]).map(k => {
    const fed = b.fed![k], left = siteNeeds(b, k);
    return `<div class="feed" style="--mineral:${LOOK.mineral[k]};--share:${fed / cost[k]!}">${symbol(k)}<span><b>${RES[k].name}</b><small>${left ? sourceOf(g, k, b.id) : 'All here'}</small></span><em>${fed}<small>/${cost[k]}</small></em><button data-id="put:${k}" aria-label="Put in ${RES[k].name.toLowerCase()}" ${left && hand(k) ? '' : 'disabled'}><i data-is="${left ? 'Add' : 'Confirm'}"></i></button><i></i></div>`;
  }).join('');
  const left = own.map(o => { const all = ITEMS.filter(k => o.things()[k] > 0); return `<div class="hold"><header><b>${o.name}</b><span>${total(o.things())}/${o.size}</span></header></div>` + (all.length ? `<div class="shelf still">${all.map(k => `<div><button disabled>${gem(k)}<span><b>${RES[k].name}</b><small>${o.things()[k]}${cost[k] ? '' : ', not needed here'}</small></span></button></div>`).join('')}</div>` : '<p class="hint">Empty.</p>'); }).join('');
  openSheet(`${info.name}, marked out`, deck(left + tool('cable', 'Connect', 'Connect a cable', 'You can wire it up already'), `<h3>Bring the materials</h3><p>Work starts by itself once everything is here, and takes ${span(info.time)}. It goes on while the game is closed.</p>${rows}`
    + act('all', can, can ? 'Put in all it needs' : 'You carry nothing it needs') + (inside ? `<button class="big again" data-id="back">Take everything out again</button>` : `<button class="big again" data-id="clear">Remove this site</button>`)), tap => {
    const [what, item] = tap.split(':');
    if (what === 'cable') { closeSheet(); return startCable(g, b.id); }
    if (what === 'clear') { clearSite(g, b.id); return closeSheet(); }
    if (what === 'back') for (const c of own) moveThings(g, spot, c, b.fed!);
    if (what === 'put') putIn(g, spot, { [item]: Infinity });
    if (what === 'all') { putIn(g, spot); if (!ITEMS.some(k => siteNeeds(b, k))) return closeSheet(); }
    show();
  }, undefined, undefined, () => isSite(b) ? show() : closeSheet());
}

/** Where to get one item, in a few words. */
export function sourceOf(g: Game, k: ItemKind, not = -1): string {
  const lies = whereIs(g, k).filter(o => o.id !== not), id = recipeFor(k);
  if (lies.length) return lies.slice(0, 2).map(o => `${o.count} in the ${o.id === SHIP ? 'ship' : o.name.toLowerCase()}`).join(', ');
  if (id) return `Made in the ${BLD[RECIPES[id].at].name.toLowerCase()}`;
  const tool = DIG[k as keyof typeof DIG].hand;
  return tool && !g.s.upgrades[tool] ? `Mined with the ${UPG[tool].name.toLowerCase()}` : 'Mined from rocks';
}
