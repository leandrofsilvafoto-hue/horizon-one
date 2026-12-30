// The menus over the game: build, workshop, depot, system and the Horizon Zero log. The commander menu is in commander.ts.
import { BLD, BUILDINGS, MINERALS, RES, UPG, type BuildingKind, type Cost, type UpgradeId } from './data.ts';
import { canAfford, countOnline, findBuilding, type Game } from './game.ts';
import { LOOK } from './look.ts';
import { el, show } from './page.ts';
import type { Settings } from './save.ts';
import { setStage, showGear } from './stage.ts';
import { ZERO_LOG } from './story.ts';
import { thumbs } from './thumbs.ts';

export type Tab = 'commander' | 'base' | 'build' | 'menu';
let onClose: (() => void) | undefined;
export const sheetOpen = () => !el('sheet').classList.contains('hide');

/** Open a menu. tap receives the data-id of any button pressed inside it. tab: which of the game menus this is, if any. */
export function openSheet(title: string, html: string, tap: (id: string) => void, closed?: () => void, tab?: Tab): void {
  const body = el('sheetBody'), again = sheetOpen() && el('sheetTitle').textContent === title;
  const scrolled = again ? [body, ...body.querySelectorAll('.side')].map(e => e.scrollTop) : [], focused = again ? (document.activeElement as HTMLElement | null)?.dataset.id : undefined;
  el('sheetTitle').textContent = title;
  body.innerHTML = html;
  body.onclick = e => { const id = (e.target as HTMLElement).closest<HTMLButtonElement>('button')?.dataset.id; if (id) tap(id); };
  el('leads').innerHTML = '';
  show(el('tabs'), !!tab);
  for (const b of el('tabs').children) b.setAttribute('aria-current', String((b as HTMLElement).dataset.tab === tab));
  if (!body.querySelector('.window')) setStage(null);
  el('sheet').classList.toggle('staged', !!body.querySelector('.window'));
  el('sheet').classList.toggle('fresh', !again);
  onClose = closed;
  show(el('sheet'), true);
  document.body.classList.add('paused');
  [body, ...body.querySelectorAll('.side')].forEach((e, i) => { e.scrollTop = scrolled[i] ?? 0; });
  if (focused) body.querySelector<HTMLElement>(`[data-id="${focused}"]`)?.focus();
}
export function closeSheet(): void {
  if (!sheetOpen()) return;
  show(el('sheet'), false);
  document.body.classList.remove('paused');
  setStage(null);
  (document.activeElement as HTMLElement | null)?.blur();
  const done = onClose;
  onClose = undefined;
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
/** What something costs, against what the base has. */
export const costList = (g: Game, cost: Cost) => '<div class="costs">' + MINERALS.filter(k => cost[k]).map(k => {
  const have = g.s.stores[k], need = cost[k]!;
  return `<div class="${have < need ? 'short' : ''}" style="--mineral:${LOOK.mineral[k]};--share:${Math.min(1, have / need)}"><span>${RES[k].name}</span><b>${have}<small>/${need}</small></b><i></i></div>`;
}).join('') + '</div>';
export const item = (id: string, picture: string, name: string, note: string, on: boolean, ready: boolean) =>
  `<button class="item${ready ? ' ready' : ''}" data-id="see:${id}" aria-pressed="${on}">${picture ? `<img alt="" src="${picture}">` : ''}<span><b>${name}</b><small>${note}</small></span></button>`;
/** A picture of the building with a line under it. */
export const portrait = (picture: string, note: string) => `<figure><img alt="" src="${picture}"><figcaption>${note}</figcaption></figure>`;
export const deck = (list: string, detail: string) => `<div class="deck"><div class="side list">${list}</div><div class="window"></div><div class="side detail">${detail}</div></div>`;
const act = (id: string, ok: boolean, label: string) => `<button class="big ${ok ? 'red' : ''}" data-id="${id}" ${ok ? '' : 'disabled'}>${label}</button>`;

const NEXT: BuildingKind[] = ['solar', 'oxygen', 'habitat', 'workshop', 'depot', 'pad'];
export function openBuild(g: Game, choose: (kind: BuildingKind) => void, seen: BuildingKind = NEXT.find(k => !findBuilding(g, k)) ?? 'solar'): void {
  const all = BUILDINGS.filter(k => !(k === 'pad' && findBuilding(g, 'pad'))), b = BLD[seen], ok = canAfford(g, b.cost);
  const list = all.map(k => { const n = countOnline(g, k), can = canAfford(g, BLD[k].cost); return item(k, thumbs[k], BLD[k].name, (can ? 'Ready to build' : 'Needs minerals') + (n ? `, ${n} online` : ''), k === seen, can); });
  setStage(seen);
  openSheet('Build', deck(list.join(''), `<h3>${b.name}</h3><p>${b.text}</p>`
    + facts([b.power < 0 ? 'Uses' : 'Makes', b.power ? `${Math.abs(b.power)} power` : 'No power needed'], ['Width', `${Math.round(b.radius * 2)} m`], ['Online now', String(countOnline(g, seen))])
    + costList(g, b.cost) + act(seen, ok, ok ? 'Place' : 'Not enough minerals')), id => {
    if (id.startsWith('see:')) return openBuild(g, choose, id.slice(4) as BuildingKind);
    closeSheet();
    choose(id as BuildingKind);
  }, undefined, 'build');
}

export function openUpgrades(g: Game, at: 'workshop' | 'depot', make: (id: UpgradeId) => void, seen?: UpgradeId): void {
  const has = g.s.upgrades, all = (Object.keys(UPG) as UpgradeId[]).filter(k => UPG[k].at === at), locked = (k: UpgradeId) => !!UPG[k].needs && !has[UPG[k].needs!];
  const now = seen ?? all.find(k => !has[k] && !locked(k)) ?? all[0], u = UPG[now], ok = !has[now] && !locked(now) && canAfford(g, u.cost);
  const note = (k: UpgradeId) => has[k] ? 'Fitted' : locked(k) ? 'Needs the rover' : canAfford(g, UPG[k].cost) ? 'Ready to make' : 'Needs minerals';
  if (at === 'depot') setStage('rover', { arm: !!has.arm || now === 'arm', rack: !!has.rack || now === 'rack' });
  else { setStage('commander'); showGear(({ drill: 'tool', pack: 'pack', tank: 'air' } as const)[now as 'drill' | 'pack' | 'tank']); }
  openSheet(BLD[at].name, deck(portrait(thumbs[at], `${countOnline(g, at)} online, uses ${Math.abs(BLD[at].power)} power`) + all.map(k => item(k, '', UPG[k].name, note(k), k === now, !has[k] && !locked(k) && canAfford(g, UPG[k].cost))).join(''),
    `<h3>${u.name}</h3><p>${u.text}</p>` + (has[now] ? '' : costList(g, u.cost)) + act(now, ok, has[now] ? 'Fitted' : locked(now) ? 'Needs the rover' : ok ? 'Make it' : 'Not enough minerals')), id => {
    if (id.startsWith('see:')) openUpgrades(g, at, make, id.slice(4) as UpgradeId); else make(id as UpgradeId);
  });
}

const HOW_TO: [string, string][] = [
  ['Touch', 'Left thumb moves. Drag on the right to look, pinch to zoom. Tap the map to change its range, and your badge for your gear.'],
  ['Keyboard', 'WASD moves, E acts, F drives, B builds, R rotates, C opens your gear.'],
  ['Controller', 'Left stick moves, right stick looks. A acts, B drives, Y builds, View opens your gear.'],
  ['Air', 'The ship, an oxygen plant and the rover cabin all keep you breathing. Progress saves by itself.'],
];
const howTo = `<h3>How to play</h3><dl class="long">${HOW_TO.map(([n, t]) => `<div><dt>${n}</dt><dd>${t}</dd></div>`).join('')}</dl>`;
const toggle = (id: string, name: string, text: string, on: boolean) => `<button class="toggle" data-id="${id}" role="switch" aria-checked="${on}"><span><b>${name}</b>${text}</span><i></i></button>`;
const switches = (s: Settings) => toggle('sound', 'Sound', 'Tools, engines and alerts', !s.muted) + toggle('fps', 'Frame rate', 'Show how smoothly the game is running', s.showFps);

export function openMenu(settings: Settings, tap: (id: string) => void): void {
  openSheet('System', `<div class="pair"><div><h3>Paused</h3>${row(button('go', 'Keep playing', true), button('quit', 'Save and quit to title'))}<h3>Settings</h3>${switches(settings)}</div><div>${howTo}</div></div>`, tap, undefined, 'menu');
}
export function openSettings(settings: Settings, tap: (id: string) => void): void {
  openSheet('Settings', `<div class="pair"><div>${switches(settings)}<h3>Thanks to</h3>` + story('Poly Haven for the scanned moon ground and rocks, Quaternius for hull details, Tabler for icons, and the makers of Michroma, Geist and Three.js.') + `</div><div>${howTo}</div></div>`, tap);
}

export function openLog(finish: () => void): void {
  openSheet('Horizon Zero', story(...ZERO_LOG) + row(button('go', 'Take the log and go', true)), closeSheet, finish);
}
