// The menu of a fence, wall or gate: put in what it needs, and raise it to the next level, alone or with everything joined to it.
import { ITEMS, RES, type ItemKind } from './data.ts';
import type { Game } from './game.ts';
import { total } from './game.ts';
import { carriers, moveThings, putIn, spotOf } from './hands.ts';
import { LOOK } from './look.ts';
import { act, closeSheet, costText, facts, meter, openSheet, story } from './sheets.ts';
import { sourceOf } from './storage.ts';
import { clock, span } from './story.ts';
import { levelOf } from './state.ts';
import { upkeep, upkeepTap, urgent } from './upkeep.ts';
import { symbol } from './symbols.ts';
import { WALLS, joined, keepLevel, raise, raiseProblem, stepCost, stepTime, takeWall, wallById, wallHigh, wallLeft, wallLength, wallMiddle, wallName, wallNeeds, wallShare, wallWants, wanting } from './walls.ts';

const { round, ceil, min } = Math;
const TEXT = ['Keeps wanderers out. You can see and shoot through it.', 'Cut stone, thick enough to stop shots. Guns stand higher than it and fire over it.', 'Titanium plates on a stone core. The strongest there is.'];

export function openWall(g: Game, id: number): void {
  const w = wallById(g.s, id);
  if (!w) return closeSheet();
  const show = () => openWall(g, id), wants = wallWants(w), level = levelOf(w), row = joined(g.s, w), next = level < 3 ? level + 1 : 0, own = carriers(g), hand = (k: ItemKind) => own.reduce((n, c) => n + c.things()[k], 0);
  const left = `<h3>${wallName(w)}</h3><p>${TEXT[level - 1]}${w.gate ? ' It opens by itself for you, your crew and your vehicles.' : ''}</p>` + facts(['Level', `${level} of 3`], ['Length', `${round(wallLength(w))} m`], ['Height', `${wallHigh(w)} m`], ['Joined pieces', String(row.length)])
    + (!w.fed && w.built < 1 ? meter('Being built', `${clock(ceil(wallLeft(g, w)))} left`, w.built) : w.improving !== undefined ? meter(`Becoming a ${wallName(w, level + 1).toLowerCase()}`, `${clock(ceil(wallLeft(g, w)))} left`, wallShare(w)) : '')
    + (w.built >= 1 && !urgent(w) ? upkeep(g, w) : '')
    + '<div class="moves"><button data-id="take">Take this piece down</button></div><p class="hint">What went into it goes back to the ship, less what is ruined.</p>';
  let right = '';
  if (wants) {
    const near = wanting(g.s, wallMiddle(w), WALLS.spill), more = near.length - (near.includes(w) ? 1 : 0), can = ITEMS.some(k => hand(k) && near.concat(w).some(o => wallNeeds(o, k)));
    right = `<h3>${w.built < 1 ? 'Bring the materials' : `Raise it to a ${wallName(w, level + 1).toLowerCase()}`}</h3><p>Work starts by itself once everything is here.${more ? ` What is left over goes to the ${more === 1 ? 'other piece' : `${more} other pieces`} close by.` : ''}</p>` + ITEMS.filter(k => wants[k]).map(k => {
      const fed = w.fed![k], need = wallNeeds(w, k), some = near.concat(w).some(o => wallNeeds(o, k));
      return `<div class="feed" style="--mineral:${LOOK.mineral[k]};--share:${min(1, fed / wants[k]!)}">${symbol(k)}<span><b>${RES[k].name}</b><small>${need ? hand(k) ? `You carry ${hand(k)}` : sourceOf(g, k) : 'All here'}</small></span><em>${fed}<small>/${wants[k]}</small></em><button data-id="put:${k}" aria-label="Put in ${RES[k].name.toLowerCase()}" ${some && hand(k) ? '' : 'disabled'}><i data-is="${need || some ? 'Add' : 'Confirm'}"></i></button><i></i></div>`;
    }).join('') + act('all', can, can ? 'Put in all it needs' : 'You carry nothing it needs')
      + (w.built >= 1 ? `<button class="big again" data-id="keep">Leave it as it is</button>` : total(w.fed!) ? '<button class="big again" data-id="back">Take everything out again</button>' : '');
  } else if (next && w.built >= 1 && w.improving === undefined) {
    const no = raiseProblem(w), others = row.filter(o => o.built >= 1 && levelOf(o) === level && !raiseProblem(o)), all: Record<string, number> = {};
    for (const o of others) for (const [k, n] of Object.entries(stepCost(o, next))) all[k] = (all[k] ?? 0) + n;
    right = `<h3>${wallName(w, next)}</h3><p>${TEXT[next - 1]}</p>` + facts(['Height', `${WALLS.high[next - 1]} m`], ['Time for this piece', span(stepTime(w, next))], ['This piece takes', costText(stepCost(w, next))], ...(others.length > 1 ? [[`All ${others.length} joined pieces take`, costText(all)] as [string, string]] : []))
      + act('raise', !no, no || 'Raise this piece') + (others.length > 1 ? `<button class="big again" data-id="raiseAll">Raise all ${others.length} joined pieces</button>` : '') + '<p class="hint">It keeps standing while you bring the materials. Your crew can carry them and help to build.</p>';
  } else right = story(w.improving !== undefined || w.built < 1 ? 'The work goes on by itself, also while the game is closed. Somebody from your crew at the walls makes it faster.' : 'This is as strong as it gets.');
  if (w.built >= 1 && urgent(w)) right = upkeep(g, w) + (raiseProblem(w) === 'Repair it first' ? '' : right);
  openSheet(wallName(w) + (w.built < 1 && w.fed ? ', marked out' : ''), `<div class="pair"><div>${left}</div><div>${right}</div></div>`, tap => {
    const [what, k] = tap.split(':'), spot = spotOf(g, { at: 'wall', id });
    if (upkeepTap(g, w, tap, show)) return;
    if (what === 'take') { takeWall(g, id); return closeSheet(); }
    if (what === 'raise' || what === 'raiseAll') raise(g, w, what === 'raiseAll');
    if (what === 'keep') keepLevel(g, w);
    if (spot && what === 'put') putIn(g, spot, { [k]: Infinity });
    if (spot && what === 'back') for (const c of own) moveThings(g, spot, c, w.fed!);
    if (spot && what === 'all') { putIn(g, spot); if (w.built < 1 && !ITEMS.some(o => wallNeeds(w, o))) return closeSheet(); }
    show();
  }, undefined, undefined, show);
}
