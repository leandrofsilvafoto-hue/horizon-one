// The menus over the game: build, system and the Horizon Zero log. The commander menu is in commander.ts, the base and its buildings in base.ts.
import { BLD, BUILDINGS, ITEMS, RECIPES, RES, TUNE, isPost, type BuildingKind, type Cost, type ItemKind } from './data.ts';
import { canAfford, countOnline, findBuilding, type Game } from './game.ts';
import { atBase, atHand, whereIs } from './hands.ts';
import { span } from './hud.ts';
import { recipeFor } from './jobs.ts';
import { familiesOf } from './branches.ts';
import { LOOK } from './look.ts';
import { el, show } from './page.ts';
import type { Settings } from './save.ts';
import { isMachine } from './underground.ts';
import { buildProblem, canBuild, startCable, startRoad, startWalls } from './simulation.ts';
import { setStage } from './stage.ts';
import { ZERO_LOG } from './story.ts';
import { symbol } from './symbols.ts';
import { thumbs } from './thumbs.ts';

export type Tab = 'commander' | 'missions' | 'crew' | 'base' | 'build' | 'menu';
let onClose: (() => void) | undefined, redraw: (() => void) | undefined;
export const sheetOpen = () => !el('sheet').classList.contains('hide');
/** This menu shows work going on, so the base must not stand still behind it. */
export const sheetRuns = () => sheetOpen() && !!redraw;
export const refreshSheet = () => redraw?.();

/** Change a page into another one, touching only what differs, so a button stays put under a finger and lists keep their place. */
function patch(page: Element, to: Element): void {
  const was = [...page.childNodes], now = [...to.childNodes];
  for (let i = 0; i < Math.max(was.length, now.length); i++) {
    const a = was[i], b = now[i];
    if (!b) a.remove();
    else if (!a) page.append(b);
    else if (a.nodeName !== b.nodeName) a.replaceWith(b);
    else if (a instanceof Element && b instanceof Element) {
      for (const n of a.getAttributeNames()) if (!b.hasAttribute(n)) a.removeAttribute(n);
      for (const n of b.getAttributeNames()) if (a.getAttribute(n) !== b.getAttribute(n)) a.setAttribute(n, b.getAttribute(n)!);
      patch(a, b);
    } else if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
  }
}

/**
 * Open a menu. tap receives the data-id of any button pressed inside it. tab: which of the game menus this is, if any.
 * live: draws the menu again, a few times a second, and keeps the base working while it is open.
 */
export function openSheet(title: string, html: string, tap: (id: string) => void, closed?: () => void, tab?: Tab, live?: () => void): void {
  const body = el('sheetBody'), again = sheetOpen() && el('sheetTitle').textContent === title;
  el('sheetTitle').textContent = title;
  if (again) { const to = document.createElement('div'); to.innerHTML = html; patch(body, to); } else body.innerHTML = html;
  body.onclick = e => {
    const pressed = (e.target as HTMLElement).closest<HTMLButtonElement>('button'), id = pressed?.dataset.id, node = pressed?.classList.contains('node');
    if (!id) return;
    tap(id);
    if (node && innerWidth <= 600) body.querySelector('.detail')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // on a phone the words stand below the tree
  };
  if (!body.querySelector('.gear')) el('leads').innerHTML = '';
  show(el('tabs'), !!tab);
  for (const b of el('tabs').children) b.setAttribute('aria-current', String((b as HTMLElement).dataset.tab === tab));
  if (!body.querySelector('.window')) setStage(null);
  el('sheet').classList.toggle('staged', !!body.querySelector('.window'));
  el('sheet').classList.toggle('fresh', !again);
  onClose = closed;
  body.oninput = null;
  redraw = live;
  show(el('sheet'), true);
  document.body.classList.add('paused');
}
export function closeSheet(): void {
  if (!sheetOpen()) return;
  show(el('sheet'), false);
  document.body.classList.remove('paused');
  setStage(null);
  (document.activeElement as HTMLElement | null)?.blur();
  const done = onClose;
  onClose = redraw = undefined;
  done?.();
}
el('shut').onclick = closeSheet;
/** What the tabs at the top do. */
export function setTabs(go: (tab: Tab) => void): void { el('tabs').onclick = e => { const t = (e.target as HTMLElement).closest('button')?.dataset.tab; if (t) go(t as Tab); }; }

export const button = (id: string, text: string, red = false) => `<button data-id="${id}" class="${red ? 'red' : ''}">${text}</button>`;
export const story = (...lines: string[]) => `<div class="story">${lines.map(l => l.startsWith('*') ? `<p><b>${l.slice(1)}</b></p>` : `<p>${l}</p>`).join('')}</div>`;
export const row = (...buttons: string[]) => `<div class="row">${buttons.join('')}</div>`;

/** Facts, one thin line each. */
export const facts = (...all: [name: string, value: string][]) => `<dl>${all.map(([n, v]) => `<div><dt>${n}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
/** What something costs, in words. */
export const costText = (cost: Cost) => ITEMS.filter(k => cost[k]).map(k => `${cost[k]} ${RES[k].name.toLowerCase()}`).join(', ');
/** What something costs, against what is there. have: what counts. not: the building it is for, so nobody is sent there to fetch things. */
export const costList = (g: Game, cost: Cost, have: Readonly<Cost>, not = -1) => '<div class="costs">' + ITEMS.filter(k => cost[k]).map(k => {
  const got = have[k] ?? 0, need = cost[k]!;
  return `<div class="${got < need ? 'short' : ''}" style="--mineral:${LOOK.mineral[k]};--share:${Math.min(1, got / need)}"><span>${symbol(k)}${RES[k].name}</span><b>${got}<small>/${need}</small></b><i></i></div>`;
}).join('') + '</div>' + whereFrom(g, cost, have, not);
/** Where to get what is missing. */
const whereFrom = (g: Game, cost: Cost, have: Readonly<Cost>, not: number) => {
  const from = ITEMS.filter(k => (have[k] ?? 0) < (cost[k] ?? 0)).map(k => { const o = not >= 0 && whereIs(g, k).filter(o => o.id !== not)[0]; return o ? `${RES[k].name}: ${o.count} in the ${o.name.toLowerCase()}.` : RES[k].raw ? '' : `${RES[k].name}: made in the ${BLD[RECIPES[recipeFor(k)!].at].name.toLowerCase()}.`; }).filter(Boolean);
  return from.length ? `<p class="hint">${from.join(' ')}</p>` : '';
};
/** A name, a value and a bar. share: 0 to 1. */
export const meter = (name: string, value: string, share: number) => `<div class="meter" style="--share:${Math.max(0, Math.min(1, share)).toFixed(3)}"><span>${name}</span><b>${value}</b><i></i></div>`;
export const photo = (picture: string) => `<img alt="" src="${picture}">`;
/** An item's symbol in a frame. */
export const gem = (k: ItemKind) => `<i class="gem">${symbol(k)}</i>`;
/** One line of a list. art: a photo or gem, or nothing. */
export const item = (id: string, art: string, name: string, note: string, on: boolean, ready: boolean) =>
  `<button class="item${ready ? ' ready' : ''}" data-id="see:${id}" aria-pressed="${on}">${art}<span><b>${name}</b><small>${note}</small></span></button>`;
/** One part of a menu. inside: what it shows while it is open. */
export type Section = { id: string; icon: string; name: string; note: string; inside: string };
/** The parts of a menu, one under the other. Only the open one shows what is in it. A tap arrives as part:<id>. */
export const sections = (all: Section[], open: string) => `<div class="sections">${all.map(s => `<button class="head" data-id="part:${s.id}" aria-expanded="${s.id === open}"><i data-is="${s.icon}"></i><span><b>${s.name}</b>${s.note ? `<small>${s.note}</small>` : ''}</span><i class="fold"></i></button>${s.id === open && s.inside ? `<div class="within">${s.inside}</div>` : ''}`).join('')}</div>`;
/** branches: a tree from tree.ts, to stand under the window. */
export const deck = (list: string, detail: string, branches = '') => `<div class="deck${branches ? ' grown' : ''}"><div class="side list">${list}</div>${branches ? `<div class="mid"><div class="window"></div>${branches}</div>` : '<div class="window"></div>'}<div class="side detail">${detail}</div></div>`;
/** Headings that open one at a time. A tap on one arrives as part:<id>. */
export const sections = (all: { id: string; icon: string; name: string; note: string; inside: string }[], open: string | null) => `<div class="parts">${all.map(o => `<section class="part${o.id === open ? ' open' : ''}"><button data-id="part:${o.id}" aria-expanded="${o.id === open}"><i data-is="${o.icon}"></i><span><b>${o.name}</b><small>${o.note}</small></span><i data-is="${o.id === open ? 'Tuck' : 'Untuck'}"></i></button>${o.id === open ? `<div>${o.inside}</div>` : ''}</section>`).join('')}</div>`;
export const tool = (id: string, icon: string, name: string, note: string) => `<button class="item wire" data-id="${id}"><i data-is="${icon}"></i><span><b>${name}</b><small>${note}</small></span></button>`;
/** The button that starts a cable. */
export const wire = (note: string) => tool('cable', 'Connect', 'Connect a cable', note);
export const act = (id: string, ok: boolean, label: string) => `<button class="big ${ok ? 'red' : ''}" data-id="${id}" ${ok ? '' : 'disabled'}>${label}</button>`;

const NEXT: BuildingKind[] = ['solar', 'oxygen', 'foundry', 'habitat', 'workshop', 'battery', 'rig', 'hydro', 'command', 'medical', 'depot', 'spaceport', 'comms', 'armory', 'quarry'];
export function openBuild(g: Game, choose: (kind: BuildingKind) => void, seen: BuildingKind = NEXT.find(k => !findBuilding(g, k)) ?? 'solar'): void {
  const all = BUILDINGS.filter(k => !BLD[k].old && !(BLD[k].one && findBuilding(g, k))), b = BLD[seen], ok = canBuild(g, seen), cable = atHand(g, 'cable');
  const ready = (k: BuildingKind) => canBuild(g, k) && canAfford(atBase(g), BLD[k].cost);
  const line = (k: BuildingKind) => { const n = countOnline(g, k); return item(k, photo(thumbs[k]), BLD[k].name, (buildProblem(g, k) || (canAfford(atBase(g), BLD[k].cost) ? 'Materials at the base' : 'Needs materials')) + (n ? `, ${n} online` : ''), k === seen, ready(k)); };
  const families = familiesOf(all), list = sections(families.map(f => {
    const can = f.kinds.filter(ready).length;
    return { id: f.id, icon: f.icon, name: f.name, note: can ? `${can} of ${f.kinds.length} you can build` : `${f.kinds.length} to build`, inside: f.kinds.map(line).join('') + (f.id === 'defense' ? tool('wall', 'Fence', 'Fence and walls', 'Close off the base, with gates where roads run through') : '') };
  }), families.find(f => f.kinds.includes(seen))!.id);
  setStage(seen);
  openSheet('Build', deck(tool('road', 'Road', 'Road', 'Buildings stand beside one') + wire(cable ? `You carry ${cable}, enough for ${cable * TUNE.cablePiece} m` : 'You carry none. The ship keeps it') + list, `<h3>${b.name}</h3><p>${b.text}</p>`
    + facts(['Time to build', span(b.time)], [b.power > 0 ? 'Makes' : 'Uses', b.power ? `${Math.abs(b.power)} kW` : 'No power'], ...(b.work ? [['Extra while working', `${b.work} kW`] as [string, string]] : []), ['Width', `${Math.round(b.radius * 2)} m`], ['Online now', String(countOnline(g, seen))])
    + '<h4>At the base now</h4>' + costList(g, b.cost, atBase(g)) + '<p class="hint">Mark out the place first, then carry the materials to it.</p>' + (g.s.roads.length || isMachine(seen) || isPost(seen) ? act(seen, ok, ok ? 'Mark out the place' : buildProblem(g, seen)) : act('road', true, 'Lay a road first'))), id => {
    if (id.startsWith('see:')) return openBuild(g, choose, id.slice(4) as BuildingKind);
    if (id.startsWith('part:')) { const { kinds } = families.find(f => f.id === id.slice(5))!; return openBuild(g, choose, kinds.find(ready) ?? kinds[0]); }
    closeSheet();
    if (id === 'cable') startCable(g); else if (id === 'road') startRoad(g); else if (id === 'wall') startWalls(g); else choose(id as BuildingKind);
  }, undefined, 'build');
}

const HOW_TO: [string, string][] = [
  ['Touch', 'Left thumb moves. Drag on the right to look, pinch to zoom. Tap the map to change its range, and your badge for your gear.'],
  ['Keyboard', 'WASD moves, E acts, F drives, B builds, Q scans, R rotates, C opens your gear, M your missions. X takes out your weapon, R reloads, Q puts it away.'],
  ['Controller', 'Left stick moves, right stick looks. A acts, B drives, Y builds, up on the pad scans, View opens your gear. The right bumper takes out your weapon.'],
  ['Carrying', 'Nothing moves by itself. Open the ship, a building or a machine, tap what you want, and move it. Work goes on while the game is closed.'],
  ['Missions', 'Your objectives belong to Foundation, the main mission. Others open as you go. Missions in the menu, or M, shows them all, and there you choose which one the screen follows. A circle on the map means: somewhere in here. Scan tells you which way.'],
  ['Crew', 'Tell each of them what to do under Crew, or walk up and tap Talk. They dig, carry and work, also while the game is closed. They need meals and water in the living quarters, an oxygen plant with power, and beds.'],
  ['Defenses', 'Fence and walls is in the Build menu. Raise a fence to stone and then to armour by walking up to it. Turrets and searchlights need a cable. Your crew can hold them or walk along the walls, under Crew. Base lights need no power, only a building with power close by.'],
  ['Weapons', 'An armory makes weapons and ammunition. Tap the weapon button to take one out, tap it again to change to the other. Hold Fire, and you turn to the nearest target by yourself. Reloading uses one box from your backpack.'],
  ['Air', 'Fill your suit at the ship or at an oxygen plant. Rooms with power and the rover cabin use none of it. Progress saves by itself.'],
  ['Body', 'Health comes back when you rest indoors. Uranium gives off radiation, also in your backpack, and needs the radiation suit. In the red for three minutes, you get radiation sickness, and only the medical center cures it.'],
  ['Upkeep', 'Buildings and vehicles age, and crashes damage them. Bring the materials, tap Open and repair. Above 40% damage they work slower, and broken ones stop. Brush the sand off your solar arrays.'],
  ['Power', '1 kW running for an hour on Veyra, which is a minute for you, uses 1 kWh. Batteries hold it for the night. The light at the end of a cable is green while there is power, and red when there is none.'],
];
const howTo = `<h3>How to play</h3><dl class="long">${HOW_TO.map(([n, t]) => `<div><dt>${n}</dt><dd>${t}</dd></div>`).join('')}</dl>`;
/** A switch for something that is on or off. */
export const toggle = (id: string, name: string, text: string, on: boolean) => `<button class="toggle" data-id="${id}" role="switch" aria-checked="${on}"><span><b>${name}</b>${text}</span><i></i></button>`;
const switches = (s: Settings) => toggle('sound', 'Sound effects', 'Engines, drills, machines and the planet', !s.muted) + toggle('music', 'Music', 'The score of the opening, and slow music while you play', s.music) + toggle('stores', 'Minerals bar', 'Show what the base has at the top of the screen', s.stores) + toggle('fps', 'Frame rate', 'Show how smoothly the game is running', s.showFps);

export function openMenu(settings: Settings, tap: (id: string) => void): void {
  openSheet('System', `<div class="pair"><div><h3>Paused</h3>${row(button('go', 'Keep playing', true), button('tour', 'Show me the screen'), button('quit', 'Save and quit to title'))}<h3>Settings</h3>${switches(settings)}</div><div>${howTo}</div></div>`, tap, undefined, 'menu');
}
export function openSettings(settings: Settings, tap: (id: string) => void): void {
  openSheet('Settings', `<div class="pair"><div>${switches(settings)}<h3>Thanks to</h3>` + story('Poly Haven for the scanned moon ground and rocks, Quaternius for hull details, Tabler for icons, Versilian Studios for the orchestra, the people of OpenGameArt for the sounds, and the makers of Michroma, Geist and Three.js.') + `</div><div>${howTo}</div></div>`, tap);
}

/** What has been found somewhere, read on the spot. */
export function openFinding(name: string, log: string[]): void { openSheet(name, story(...log) + row(button('go', 'Carry on', true)), closeSheet); }
export function openLog(finish: () => void): void {
  openSheet('Horizon Zero', story(...ZERO_LOG) + row(button('go', 'Take the log and go', true)), closeSheet, finish);
}
