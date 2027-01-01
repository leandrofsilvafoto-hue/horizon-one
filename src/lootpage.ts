// The page when a crash, a depot or a care package stands open: what it is, the special thing in it, and the supplies to carry away.
import { ITEMS, RES } from './data.ts';
import { openPiece } from './commander.ts';
import type { Game, GameEvent } from './game.ts';
import { ARMOUR_NAMES, GEAR, SETS, gearName, gearText, seatOf, shareWords, wornOn, type GearId } from './gear.ts';
import { carriers, moveThings, spotOf } from './hands.ts';
import { cacheOf, isEmpty } from './salvage.ts';
import { act, closeSheet, gem, openSheet, story } from './sheets.ts';
import { setStage } from './stage.ts';
import { openStorage } from './storage.ts';

/** What a piece is, in a few words: 'Arms, Meridian set' or 'Suit component'. */
export const gearKind = (id: GearId): string => { const o = GEAR[id]; return o.slot ? `${ARMOUR_NAMES[o.slot]}, ${SETS[o.set!].name} set` : 'Suit component'; };

export function openLoot(g: Game, e: Extract<GameEvent, { type: 'loot' }>): void {
  const c = cacheOf(g, e.cache);
  if (!c) return closeSheet();
  const place = { at: 'cache', id: e.cache } as const, inside = spotOf(g, place), own = carriers(g), show = () => openLoot(g, e), things = inside?.things();
  const left = ITEMS.filter(k => things && things[k] > 0), can = left.some(k => own.some(o => o.room(k) > 0));
  setStage(`cache-${e.cache}`);
  const worn = e.gear && (e.worn ? GEAR[e.gear].slot ? 'You put it on.' : `It went into a free socket of your ${gearName(wornOn(g.s, seatOf(g.s, e.gear) ?? 'chest') ?? e.gear)}.` : GEAR[e.gear].slot ? 'You keep what you are wearing. Change it in the commander menu.' : 'It needs a free socket in your armor. You find it in the commander menu.');
  const list = '<h4>Supplies inside</h4>' + (left.length
    ? `<div class="goods one">${left.map(k => `<div>${gem(k)}<span><b>${RES[k].name}</b></span><em>${things![k]}</em></div>`).join('')}</div>${act('take', can, can ? 'Take what you can carry' : 'You can carry no more')}<button class="big again" data-id="choose">Choose what to take</button>`
    : '<p class="hint">Empty. You have everything.</p>');
  const detail = (e.gear ? `<div class="prize"><small>${gearKind(e.gear)}</small><h3>${gearName(e.gear)}</h3><p>${gearText(e.gear)}</p><p><b>${shareWords(GEAR[e.gear].gives)}.</b></p><p class="hint">${worn}</p><button class="big again" data-id="gear">See it on your suit</button></div>` : '')
    + story(...c.log);
  openSheet(c.name, `<div class="deck loot"><div class="side">${list}</div><div class="window"></div><div class="side detail">${detail}</div></div>`, id => {
    if (id === 'take') { for (const o of own) moveThings(g, inside!, o, inside!.things()); return isEmpty(g, e.cache) && !e.gear ? closeSheet() : show(); }
    if (id === 'choose') return openStorage(g, place);
    if (id === 'gear' && e.gear) return openPiece(g, e.gear);
  });
}
