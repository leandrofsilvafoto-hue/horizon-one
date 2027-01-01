// The panel in the command center: put resources in, and it improves itself and the buildings around it, one at a time.
import { familiesOf } from './branches.ts';
import { BLD, ITEMS, LEVELS, RES, type ItemKind } from './data.ts';
import { pace, type Game } from './game.ts';
import { atBase, atHand } from './hands.ts';
import { sourceOf } from './storage.ts';
import { clock, span } from './hud.ts';
import { feed, feedAll, gainsOf, inReach, reachOf, topLevel, upgradeOf, type Level, type Upgrade } from './levels.ts';
import { LOOK } from './look.ts';
import { distance } from './maths.ts';
import { buildingById, flip, uses } from './power.ts';
import { act, closeSheet, costList, deck, facts, item, meter, openSheet, photo, sections, toggle, wire } from './sheets.ts';
import { startCable } from './simulation.ts';
import { setStage } from './stage.ts';
import { levelOf, type Building } from './state.ts';
import { upkeep, upkeepTap, urgent } from './upkeep.ts';
import { symbol } from './symbols.ts';
import { thumbs } from './thumbs.ts';
import { tree, type TreeNode } from './tree.ts';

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

/** Levels have names like level-2 where a menu has to tell them from other things. */
export type LevelId = `level-${Level}`;
export const isLevel = (id: string | undefined): id is LevelId => !!id?.startsWith('level-');
const numberOf = (id: LevelId) => +id.slice(6) as Level;
/** The next level of a building, or its highest. */
export const nextLevel = (b: Building): LevelId => `level-${Math.min(topLevel(b.kind), levelOf(b) + 1) as Level}`;
/** The levels of a building, one growing out of the other. */
export function levelTree(g: Game, b: Building, seen: LevelId): string {
  const now = levelOf(b), u = upgradeOf(g, b);
  return tree(Array.from({ length: topLevel(b.kind) }, (_, i): TreeNode => {
    const n = i + 1, text = n === now + 1 ? note(g, b) : '';
    return { id: `level-${n}`, name: `Level ${n}`, icon: 'Level', needs: i ? `level-${i}` : undefined, ...(n <= now ? { state: 'have', note: n === now ? 'Now' : 'Reached' } : n > now + 1 ? { state: 'shut', note: `After level ${n - 1}` }
      : u!.left !== null ? { state: 'now', note: text, share: 1 - u!.left / u!.time } : { state: text === 'Ready to improve' ? 'ready' : u!.problem ? 'shut' : 'open', note: text }) };
  }), seen);
}
/** Answers the buttons of a level's page. Returns true when it was one of them. */
export function levelTap(g: Game, b: Building, id: string): boolean {
  const [what, which] = id.split(':');
  if (what === 'feed') feed(g, b, which as ItemKind); else if (what === 'all') feedAll(g, b); else return false;
  return true;
}

export function openCenter(g: Game, c: Building, seen = c.id, part?: string, level?: LevelId): void {
  const all = g.s.buildings.filter(b => b === c || topLevel(b.kind) > 1 && b.built >= 1).sort((a, b) => distance(a, c) - distance(b, c)), b = buildingById(g.s, seen) ?? c, at = level ?? nextLevel(b);
  const show = (id: number, part?: string, level?: LevelId) => openCenter(g, c, id, part, level);
  setStage(b.kind, { level: numberOf(at) }); // how it will look
  // Number the buildings of one kind, in the order they were built, so two of them can be told apart.
  const name = (o: Building) => { const same = g.s.buildings.filter(p => p.kind === o.kind); return BLD[o.kind].name + (same.length > 1 ? ` ${same.indexOf(o) + 1}` : ''); };
  const ready = (o: Building) => note(g, o) === 'Ready to improve';
  const line = (o: Building) => item(String(o.id), photo(thumbs[o.kind]), name(o) + marks(o), note(g, o), o === b, ready(o));
  // Itself first, then the others by what they are for, and last what it cannot reach.
  const others = all.filter(o => o !== c), near = others.filter(o => inReach(c, o)), far = others.filter(o => !near.includes(o));
  const groups = [{ id: 'self', icon: 'Base', name: 'This building', list: [c] }, ...familiesOf(near.map(o => o.kind)).map(f => ({ ...f, list: near.filter(o => f.kinds.includes(o.kind)) })), ...(far.length ? [{ id: 'far', icon: 'Scan', name: 'Too far away', list: far }] : [])];
  const open = part ?? groups.find(p => p.list.includes(b))!.id;
  const left = sections(groups.map(p => {
    const can = p.list.filter(ready).length, busy = p.list.some(o => o.improving !== undefined);
    return { id: p.id, icon: p.icon, name: p.name, note: p.id === 'self' ? `Level ${levelOf(c)}, reaches ${reachOf(c)} m` : busy ? 'Improving one now' : can ? `${can} ready to improve` : p.list.length > 1 ? `${p.list.length} buildings` : '1 building', inside: p.id === 'self' ? line(c) + toggle('flip', 'Power', c.off ? 'Switched off' : `${uses(c, false)} kW all the time`, !c.off) + wire('To power the command center') : p.list.map(line).join('') };
  }), open);
  openSheet('Command center', deck(left, (b === c && urgent(c) ? upkeep(g, c) : '') + levelPage(g, b, name(b), at) + (b === c && !urgent(c) ? upkeep(g, c) : ''), levelTree(g, b, at)), tap => {
    if (upkeepTap(g, c, tap, () => show(c.id))) return;
    const [what, which] = tap.split(':');
    if (what === 'cable') { closeSheet(); return startCable(g, c.id); }
    if (what === 'flip') { flip(g, c); return show(b.id, open, at); }
    if (what === 'part') return show((groups.find(p => p.id === which)?.list[0] ?? c).id);
    if (what === 'see') return isLevel(which) ? show(b.id, open, which) : show(+which);
    levelTap(g, b, tap);
    show(b.id, open, at);
  }, undefined, undefined, () => show(b.id, open, buildingById(g.s, b.id) === b && level ? at : undefined));
}

/** What a level gives, and for the next one what has to be put in. */
export function levelPage(g: Game, b: Building, name: string, at: LevelId): string {
  const u = upgradeOf(g, b), level = levelOf(b), n = numberOf(at), from = Math.max(1, n - 1) as Level, title = `<h3>${name}, level ${n}</h3>`;
  if (n === 1) return title + `<p>${level > 1 ? 'Where it started.' : 'Where it is now.'}</p>` + facts(...gainsOf(b.kind, 1).filter(([, now]) => now).map(([what, now]): [string, string] => [what, now]));
  const gains = `<table class="gains"><thead><tr><td></td><th scope="col">Level ${from}</th><th scope="col">Level ${n}</th></tr></thead><tbody>${gainsOf(b.kind, from).map(([what, now, next]) => `<tr><th scope="row">${what}</th>${now ? `<td>${now}</td><td>${next}</td>` : `<td colspan="2">${next}</td>`}</tr>`).join('')}</tbody></table>`;
  if (!u || n <= level) return title + `<p>${n < level ? 'Reached.' : n === topLevel(b.kind) ? 'Reached. This is the highest there is.' : 'Reached. This is where it is now.'}</p>` + gains;
  if (n > u.level) { const step = LEVELS[b.kind]![n - 2]; return title + gains + '<h4>What it will take, and what is at the base</h4>' + costList(g, step.cost, atBase(g), b.id) + `<p class="hint">Reach level ${n - 1} first. This one then takes ${span(step.time)}.</p>`; }
  if (u.left !== null) return title + meter(`Becoming level ${u.level}`, clock(Math.ceil(u.left / pace(g, b))), 1 - u.left / u.time) + (u.problem ? `<p class="stop">${u.problem}</p>` : '') + gains;
  const need = missing(u), can = need.some(k => atHand(g, k) > 0), shut = u.problem && need.length > 0;
  const rows = ITEMS.filter(k => u.cost[k]).map(k => {
    const fed = u.fed[k] ?? 0, cost = u.cost[k]!, have = atHand(g, k);
    return `<div class="feed" style="--mineral:${LOOK.mineral[k]};--share:${fed / cost}">${symbol(k)}<span><b>${RES[k].name}</b><small>${fed >= cost ? 'All in' : have ? `You carry ${have}` : sourceOf(g, k)}</small></span><em>${fed}<small>/${cost}</small></em><button data-id="feed:${k}" aria-label="Put in ${RES[k].name.toLowerCase()}" ${fed >= cost || !have || shut ? 'disabled' : ''}><i data-is="${fed >= cost ? 'Confirm' : 'Add'}"></i></button><i></i></div>`;
  }).join('');
  return title + gains + `<h4>Put in to reach level ${u.level}</h4>${rows}` + (u.problem ? `<p class="stop">${u.problem}</p>` : '')
    + act('all', can && !shut, !need.length ? 'Waiting to start' : can ? 'Put in all you carry' : 'You carry nothing it needs') + `<p class="hint">Work takes ${span(u.time)} and starts by itself once everything is in.</p>`;
}
