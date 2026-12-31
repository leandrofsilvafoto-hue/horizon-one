// The panel in the command center: put resources in, and it improves itself and the buildings around it, one at a time.
import { BLD, ITEMS, RES, type ItemKind } from './data.ts';
import { pace, type Game } from './game.ts';
import { atHand } from './hands.ts';
import { sourceOf } from './storage.ts';
import { clock, span } from './hud.ts';
import { feed, feedAll, gainsOf, inReach, reachOf, topLevel, upgradeOf, type Upgrade } from './levels.ts';
import { LOOK } from './look.ts';
import { distance } from './maths.ts';
import { buildingById, flip, uses } from './power.ts';
import { act, closeSheet, deck, facts, item, meter, openSheet, photo, toggle, wire } from './sheets.ts';
import { startCable } from './simulation.ts';
import { setStage } from './stage.ts';
import { levelOf, type Building } from './state.ts';
import { upkeep, upkeepTap, urgent } from './upkeep.ts';
import { symbol } from './symbols.ts';
import { thumbs } from './thumbs.ts';

const missing = (u: Upgrade) => ITEMS.filter(k => (u.fed[k] ?? 0) < (u.cost[k] ?? 0));
/** Three marks, one for each level. Filled: reached. Half: being worked on. */
const marks = (b: Building) => `<span class="marks" role="img" aria-label="Level ${levelOf(b)} of 3">${[1, 2, 3].map(n => `<i class="${n <= levelOf(b) ? 'on' : n === levelOf(b) + 1 && b.improving !== undefined ? 'soon' : ''}"></i>`).join('')}</span>`;

function note(g: Game, b: Building): string {
  const u = upgradeOf(g, b);
  if (!u) return 'Highest level';
  if (u.left !== null) return `Improving, ${clock(Math.ceil(u.left / pace(g, b)))} left`;
  if (u.problem) return u.problem;
  return missing(u).every(k => atHand(g, k) >= u.cost[k]! - (u.fed[k] ?? 0)) ? 'Ready to improve' : 'Needs materials';
}

export function openCenter(g: Game, c: Building, seen = c.id): void {
  const all = g.s.buildings.filter(b => b === c || topLevel(b.kind) > 1 && b.built >= 1).sort((a, b) => distance(a, c) - distance(b, c)), b = buildingById(g.s, seen) ?? c;
  const near = all.filter(o => inReach(c, o)), far = all.filter(o => !near.includes(o));
  const show = (id: number) => openCenter(g, c, id);
  setStage(b.kind, { level: upgradeOf(g, b)?.level ?? levelOf(b) }); // how it will look
  // Number the buildings of one kind, in the order they were built, so two of them can be told apart.
  const name = (o: Building) => { const same = g.s.buildings.filter(p => p.kind === o.kind); return BLD[o.kind].name + (same.length > 1 ? ` ${same.indexOf(o) + 1}` : ''); };
  const line = (o: Building) => { const text = note(g, o); return item(String(o.id), photo(thumbs[o.kind]), name(o) + marks(o), text, o === b, text === 'Ready to improve'); };
  const left = `<h4>Within ${reachOf(c)} m</h4>` + near.map(line).join('') + (far.length ? '<h4>Too far away</h4>' + far.map(line).join('') : '') + toggle('flip', 'Power', c.off ? 'Switched off' : `${uses(c, false)} kW all the time`, !c.off) + wire('To power the command center');
  openSheet('Command center', deck(left, (b === c && urgent(c) ? upkeep(g, c) : '') + page(g, b, name(b)) + (b === c && !urgent(c) ? upkeep(g, c) : '')), tap => {
    if (upkeepTap(g, c, tap, () => show(c.id))) return;
    const [what, which] = tap.split(':');
    if (what === 'cable') { closeSheet(); return startCable(g, c.id); }
    if (what === 'flip') { flip(g, c); return show(b.id); }
    if (what === 'see') return show(+which);
    if (what === 'feed') feed(g, b, which as ItemKind); else feedAll(g, b);
    show(b.id);
  }, undefined, undefined, () => show(b.id));
}

function page(g: Game, b: Building, name: string): string {
  const u = upgradeOf(g, b), level = levelOf(b), title = `<h3>${name}</h3>`;
  if (!u) return title + `<p>Level ${level}, the highest there is.</p>` + facts(...gainsOf(b.kind, level - 1 as 1 | 2).map(([what, , now]): [string, string] => [what, now]));
  const gains = `<table class="gains"><thead><tr><td></td><th scope="col">Level ${level}</th><th scope="col">Level ${u.level}</th></tr></thead><tbody>${gainsOf(b.kind, level).map(([what, now, next]) => `<tr><th scope="row">${what}</th>${now ? `<td>${now}</td><td>${next}</td>` : `<td colspan="2">${next}</td>`}</tr>`).join('')}</tbody></table>`;
  if (u.left !== null) return title + meter(`Becoming level ${u.level}`, clock(Math.ceil(u.left / pace(g, b))), 1 - u.left / u.time) + (u.problem ? `<p class="stop">${u.problem}</p>` : '') + gains;
  const need = missing(u), can = need.some(k => atHand(g, k) > 0), shut = u.problem && need.length > 0;
  const rows = ITEMS.filter(k => u.cost[k]).map(k => {
    const fed = u.fed[k] ?? 0, cost = u.cost[k]!, have = atHand(g, k);
    return `<div class="feed" style="--mineral:${LOOK.mineral[k]};--share:${fed / cost}">${symbol(k)}<span><b>${RES[k].name}</b><small>${fed >= cost ? 'All in' : have ? `You carry ${have}` : sourceOf(g, k)}</small></span><em>${fed}<small>/${cost}</small></em><button data-id="feed:${k}" aria-label="Put in ${RES[k].name.toLowerCase()}" ${fed >= cost || !have || shut ? 'disabled' : ''}><i data-is="${fed >= cost ? 'Confirm' : 'Add'}"></i></button><i></i></div>`;
  }).join('');
  return title + gains + `<h4>Put in to reach level ${u.level}</h4>${rows}` + (u.problem ? `<p class="stop">${u.problem}</p>` : '')
    + act('all', can && !shut, !need.length ? 'Waiting to start' : can ? 'Put in all you carry' : 'You carry nothing it needs') + `<p class="hint">Work takes ${span(u.time)} and starts by itself once everything is in.</p>`;
}
