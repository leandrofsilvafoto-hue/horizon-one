// The Crew tab: who they are, how they are doing, what there is for them to live on, and their orders.
import { CREW, ITEMS, isPost, MINERALS, RES, type ItemKind } from './data.ts';
import { me, type Game } from './game.ts';
import { distance } from './maths.ts';
import { clock } from './hud.ts';
import { airFor, beds, canFetch, canHelp, crewCanDig, crewOf, digFrom, doingOf, giveOrder, kept, lasts, loadOf, nameOf, orderText, outputs, placeName, takes, tradeOf, trouble } from './people.ts';
import { askForCrew, missing, noResupply, resupplyTime } from './resupply.ts';
import { span } from './time.ts';
import { buildingById } from './power.ts';
import { act, deck, facts, item, meter, openSheet } from './sheets.ts';
import { setStage } from './stage.ts';
import { OUTER, SHIP, isSite, type Order } from './state.ts';
import { underWay, wallsOf } from './walls.ts';

const { round, min } = Math;
/** The order being put together, before it is given. */
type Draft = { job: 'none' | Order['job']; item?: ItemKind; from?: number; to?: number; at?: number };
let draft: Draft = { job: 'none' }, seen = 0;
const JOBS = { none: 'No orders', mine: 'Dig', carry: 'Carry', work: 'Work', guard: 'Guard', mend: 'Repair' } as const;

/** Rows to choose from. */
const pick = (id: string, all: { value: string | number; name: string; note?: string }[], now: string | number | undefined, none: string) =>
  all.length ? `<div class="choose">${all.map(o => `<button data-id="${id}:${o.value}" aria-pressed="${o.value === now}"><b>${o.name}</b>${o.note ? `<small>${o.note}</small>` : ''}</button>`).join('')}</div>` : `<p class="hint">${none}</p>`;

/** Turn the draft into an order, or say what is still missing. */
function finished(g: Game): Order | null | string {
  const { job, item, from, to, at } = draft;
  if (job === 'none') return null;
  if (job === 'mend') return { job };
  if (job === 'work' || job === 'guard') return at === undefined ? 'Choose where' : { job, at };
  if (job === 'mine') return !item ? 'Choose a mineral' : to === undefined ? 'Choose where it goes' : { job, item: item as (typeof MINERALS)[number], to };
  return from === undefined ? 'Choose where from' : to === undefined ? 'Choose where to' : { job, from, to, ...(item ? { item } : {}) };
}

/** who: whose page. start: an order to begin from. */
export function openCrew(g: Game, who?: number, start?: Order, again = false): void {
  const all = crewOf(g);
  if (!all.length) {
    if (!g.s.fallen) return;
    if (!again) setStage('commander');
    return openSheet('Crew', deck('<h3>Nobody is left</h3><p>The base is quiet. Orbit still has people who would come.</p>' + lost(g), relief(g)), tap => { if (tap === 'relief') askForCrew(g); openCrew(g, undefined, undefined, true); }, undefined, 'crew', () => openCrew(g, undefined, undefined, true));
  }
  const p = all.find(o => o.who === (who ?? seen)) ?? all[0], fresh = !again || p.who !== seen;
  seen = p.who;
  if (fresh) draft = start ? { ...start } : p.order ? { ...p.order } : { job: 'none' };
  if (!again) setStage('commander');
  const show = () => openCrew(g, p.who, undefined, true), air = airFor(g), sleep = beds(g).length, n = all.length, m = doingOf(g, p), no = trouble(g, p);
  const place = (id: number) => id === OUTER ? { value: id, name: 'The walls', note: `${wallsOf(g.s).length} pieces` } : ({ value: id, name: placeName(g, id), note: `${round(distance(buildingById(g.s, id) ?? { x: 0, z: 0 }, me(g)))} m from you` }), built = g.s.buildings;
  const left = all.map(o => item(String(o.who), '', `${nameOf(o)}, ${tradeOf(o).trade.toLowerCase()}`, trouble(g, o) || doingOf(g, o)?.task.text || '', o === p, false)).join('')
    + '<h4>What they live on</h4>'
    + supply('Meals', kept(g, 'meals'), lasts(g, 'meals')) + supply('Water', kept(g, 'water'), lasts(g, 'water'))
    + facts(['Air', air ? `enough for ${air}` : 'none'], ['Beds with power', `${min(sleep, n)} of ${n}`])
    + (air < n ? '<p class="stop">An oxygen plant with power makes air for four.</p>' : '') + (sleep < n ? '<p class="stop">Without a bed they get tired and work at half speed.</p>' : '')
    + (kept(g, 'meals') < n || kept(g, 'water') < n ? '<p class="stop">Carry meals and water to the living quarters, or tell somebody to.</p>' : '')
    + lost(g) + relief(g);

  const minerals = MINERALS.filter(k => crewCanDig(g, k)), takers = (test: (id: number) => boolean) => [SHIP, ...(g.s.walls ? [OUTER] : []), ...built.map(b => b.id)].filter(test).map(place);
  const things = draft.from === undefined || draft.to === undefined ? [] : ITEMS.filter(k => takes(g, draft.to!, k) && offers(g, draft.from!, k));
  const form = draft.job === 'mine'
    ? '<h4>What</h4>' + pick('item', minerals.map(k => { const far = digFrom(g, k, draft.to ?? SHIP); return { value: k, name: RES[k].name, note: far === null ? 'None in reach' : `${round(far)} m away` }; }), draft.item, '')
      + (draft.item ? '<h4>Where it goes</h4>' + pick('to', takers(id => takes(g, id, draft.item!)), draft.to, '') : '')
    : draft.job === 'carry'
      ? '<h4>From</h4>' + pick('from', takers(id => id === SHIP || id !== OUTER && canFetch(buildingById(g.s, id)!)), draft.from, '')
        + (draft.from !== undefined ? '<h4>To</h4>' + pick('to', takers(id => id !== draft.from && ITEMS.some(k => takes(g, id, k) && offers(g, draft.from!, k))), draft.to, 'Nowhere has a use for what is there.') : '')
        + (things.length > 1 ? '<h4>What</h4>' + pick('item', [{ value: '', name: 'Whatever it can use' }, ...things.map(k => ({ value: k, name: RES[k].name }))], draft.item ?? '', '') : '')
      : draft.job === 'work' ? '<h4>Where</h4>' + pick('at', [...(wallsOf(g.s).some(w => underWay(w) || w.fed) ? [place(OUTER)] : []), ...built.filter(canHelp).map(b => ({ ...place(b.id), ...(b.built < 1 ? { note: 'Being built' } : b.mending !== undefined ? { note: 'Being repaired' } : b.improving !== undefined ? { note: 'Being improved' } : {}) }))], draft.at, 'There is nothing to help with yet.')
        + '<p class="hint">Building, making and digging go half again as fast with somebody at it, and more with the right trade.</p>'
        : draft.job === 'guard' ? '<h4>Where</h4>' + pick('at', [...built.filter(b => isPost(b.kind) && b.kind !== 'lamp' && !isSite(b)).map(b => place(b.id)), ...(g.s.walls ? [place(OUTER)] : [])], draft.at, 'Build a turret, a searchlight or a fence first.')
        + `<p class="hint">A turret with somebody at it sees further and fires faster. Guards stand watch at night and sleep from ${CREW.offDuty[0]}:00 to ${CREW.offDuty[1]}:00.</p>`
          : draft.job === 'mend' ? '<p class="hint">Goes round the base, repairs what is worn or damaged, worst first, and brushes off sand. Takes the materials from the ship, so keep some there.</p>'
        : '<p class="hint">They look around the base and wait.</p>';
  const next = finished(g), same = typeof next !== 'string' && orderText(g, next) === orderText(g, p.order);
  const right = `<h3>${nameOf(p)}</h3><p>${tradeOf(p).trade}. ${tradeOf(p).text}</p>` + (no ? `<p class="stop">${no}</p>` : m?.task.bad ? `<p class="stop">${m.task.text}</p>` : '')
    + `<div class="needs3">${meter('Food', pct(p.food), p.food)}${meter('Water', pct(p.water), p.water)}${meter('Rest', pct(p.rest), p.rest)}</div>` + (p.health === undefined ? '' : meter('Health', pct(p.health), p.health))
    + facts(['Orders', orderText(g, p.order)], ['Carrying', `${loadOf(p)}/${CREW.pack}`])
    + `<h4>New orders</h4><div class="pick jobs">${Object.entries(JOBS).map(([k, name]) => `<button data-id="job:${k}" aria-pressed="${draft.job === k}">${name}</button>`).join('')}</div>` + form
    + `<div class="moves">${act('give', typeof next !== 'string' && !same, typeof next === 'string' ? next : same ? next ? 'These are the orders now' : 'No orders now' : next ? 'Give the order' : 'Take the orders back')}</div>`;

  openSheet('Crew', deck(left, right), tap => {
    const [what, value] = [tap.slice(0, tap.indexOf(':') < 0 ? undefined : tap.indexOf(':')), tap.slice(tap.indexOf(':') + 1)];
    if (what === 'relief') { askForCrew(g); return show(); }
    if (what === 'see') return openCrew(g, +value, undefined, true);
    if (what === 'give') { if (next !== null && typeof next === 'string') return; giveOrder(g, p, next as Order | null); return show(); }
    if (what === 'job') draft = { job: value as Draft['job'] };
    if (what === 'item') { draft.item = (value || undefined) as ItemKind | undefined; if (draft.job === 'mine' && (draft.to === undefined || !takes(g, draft.to, draft.item!))) draft.to = SHIP; }
    if (what === 'from') { draft = { job: 'carry', from: +value }; }
    if (what === 'to') { draft.to = +value; if (draft.job === 'carry') delete draft.item; }
    if (what === 'at') draft.at = +value;
    show();
  }, undefined, 'crew', show);
}
/** Those who died, by name. */
const lost = (g: Game): string => g.s.fallen?.length ? '<h4>In memory</h4>' + facts(...g.s.fallen.map((f): [string, string] => [`${nameOf(f)}, ${tradeOf(f).trade.toLowerCase()}`, `sol ${f.sol}`])) : '';
/** Asking for others to take their place, or how long until they land. */
export function relief(g: Game): string {
  const r = g.s.resupply, no = noResupply(g), n = missing(g);
  if (r) return '<h4>New crew</h4>' + meter(r.many > 1 ? `${r.many} on their way` : 'One on their way', clock(Math.ceil(r.left)), 1 - r.left / resupplyTime(g)) + '<p class="hint">Ship two goes on flying while the game is closed.</p>';
  return n ? '<h4>New crew</h4>' + `<p>${n > 1 ? `${n} places are` : 'One place is'} empty. The Long Patience can send ${n > 1 ? 'others' : 'somebody else'} down. It takes ${span(resupplyTime(g))}.</p>` + act('relief', !no, no || (n > 1 ? `Ask for ${n} new crew` : 'Ask for somebody new')) : '';
}
const pct = (v: number) => round(v * 100) + '%';
/** Something kept for them, and how long it lasts. A bar for one day away from the game would say less than the time itself. */
const supply = (name: string, count: number, time: number) => meter(name, count ? `${count}, for ${clock(time)}` : 'None', min(1, time / (12 * 3600)));
/** Could this ever be fetched there? The ship has whatever is in it. */
function offers(g: Game, id: number, k: ItemKind): boolean {
  return id === SHIP ? g.s.stores[k] > 0 || !RES[k].raw : outputs(buildingById(g.s, id)!).includes(k);
}
