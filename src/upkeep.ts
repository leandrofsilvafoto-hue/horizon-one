// The condition of a building or vehicle in the menus: how damaged and how dusty it is, what a repair takes, and the buttons for it.
import { ITEMS, RES, type Cost } from './data.ts';
import { me, type Game } from './game.ts';
import { clock, span } from './hud.ts';
import { distance } from './maths.ts';
import { act, closeSheet, costList, facts, meter } from './sheets.ts';
import { WEAR, about, broken, condition, cover, dustOf, fitness, harmOf, isBuilding, isVehicle, isWall, mendPace, partsAt, percent, repairCost, repairProblem, repairTime, startRepair, startSweep, things, throughDust, type Thing } from './wear.ts';

/** Bad enough to be told before anything else on the page. */
export const urgent = (t: Thing): boolean => harmOf(t) >= WEAR.slow || t.mending !== undefined || dustOf(t) > WEAR.dustTop + 0.05;

/** The part of a page about one thing. Its buttons are for upkeepTap. */
export function upkeep(g: Game, t: Thing): string {
  if (!isVehicle(t) && t.built < 1) return '';
  const harm = harmOf(t), dust = dustOf(t), no = repairProblem(g, t), lost: [string, string][] = [];
  if (!isWall(t) && !broken(t) && fitness(t) < 1) lost.push([isBuilding(t) ? 'Works at' : 'Drives at', percent(fitness(t))]);
  if (isBuilding(t) && t.kind === 'solar' && throughDust(t) < 1) lost.push(['Sunlight through the sand', percent(throughDust(t))]);
  const state = `<h4>${isBuilding(t) ? 'Building condition' : 'Condition'}</h4>` + meter(condition(t), `${percent(1 - harm)}`, 1 - harm) + (dust >= WEAR.least ? meter(cover(t), percent(dust), dust) : '') + (lost.length ? facts(...lost) : '')
    + (broken(t) ? `<p class="stop">${isWall(t) ? 'It has come down. Anything can walk through until it is repaired.' : isBuilding(t) ? 'Broken. It does nothing until it is repaired.' : 'Wrecked. It only crawls until it is repaired.'}</p>` : '');
  const mend = t.mending !== undefined ? meter('Repair', `${clock(Math.ceil(t.mending / mendPace(g, t)))} left`, 1 - harm)
    : harm >= WEAR.least ? costList(g, repairCost(t), partsAt(g, t), isBuilding(t) ? t.id : -1) + act('mend', !no, no || `Repair, ${span(repairTime(t) / mendPace(g, t))}`) : '';
  return state + mend + (dust >= 0.1 && !g.s.inRover ? `<button class="big again" data-id="sweep">Brush off the sand</button>` : '');
}
/** Answers its buttons. Returns true when it was one of them. */
export function upkeepTap(g: Game, t: Thing, id: string, again: () => void): boolean {
  if (id === 'mend') { startRepair(g, t); again(); return true; }
  if (id === 'sweep') { startSweep(g, t); closeSheet(); return true; }
  return false;
}

/** The Upkeep page of the Base tab: everything there is, worst first. */
export function upkeepPage(g: Game): string {
  const walls = things(g).filter(isWall), whole = walls.filter(w => harmOf(w) < WEAR.slow && w.mending === undefined).length, all = things(g).filter(t => !isWall(t) || harmOf(t) >= WEAR.slow || t.mending !== undefined).sort((a, b) => harmOf(b) - harmOf(a) || dustOf(b) - dustOf(a)), p = me(g), needs: Cost = {};
  for (const t of all) if (harmOf(t) >= WEAR.slow && t.mending === undefined) for (const [k, n] of Object.entries(repairCost(t)) as [keyof Cost, number][]) needs[k] = (needs[k] ?? 0) + n;
  const list = ITEMS.filter(k => needs[k]).map(k => `${needs[k]} ${RES[k].name.toLowerCase()}`).join(', ');
  return '<h3>Upkeep</h3><p>Everything ages, and gets damaged. To repair something, walk up to it with the materials and tap Open. Sand on a solar array takes away light.</p>'
    + (list ? `<p class="stop">All that is damaged needs ${list}.</p>` : '')
    + all.map(t => meter(`${about(t).name}, ${Math.round(distance(about(t).at, p))} m away`, [t.mending !== undefined ? 'Being repaired' : condition(t), ...(dustOf(t) >= 0.1 ? [cover(t).toLowerCase()] : [])].join(', '), 1 - harmOf(t))).join('')
    + (whole ? `<p class="hint">${whole} of ${walls.length} pieces of fence and wall are in good order.</p>` : '')
    + `<p class="hint">${g.s.crew ? 'Give somebody from your crew the order Repair, and they do this by themselves with materials from the ship.' : 'Once your crew has landed, they can do this for you.'}</p>`;
}
/** For the list on the left. */
export function upkeepNote(g: Game): string {
  const all = things(g), out = all.filter(broken).length, bad = all.filter(t => harmOf(t) >= WEAR.slow).length - out, sandy = all.filter(t => !isWall(t) && dustOf(t) > WEAR.dustTop + 0.02).length;
  return [out ? `${out} broken` : '', bad ? `${bad} damaged` : '', sandy ? `${sandy} under sand` : ''].filter(Boolean).join(', ') || 'Everything is in order';
}
