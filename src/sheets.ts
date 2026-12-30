// The panels that slide over the game: build, workshop, depot, menu and the Horizon Zero log.
import { BLD, BUILDINGS, MINERALS, RES, UPG, type BuildingKind, type Cost, type UpgradeId } from './data.ts';
import { canAfford, countOnline, isOnline, type Game } from './game.ts';
import { LOOK } from './look.ts';
import { el, show } from './page.ts';
import type { Settings } from './save.ts';
import { ZERO_LOG } from './story.ts';
import { thumbs } from './thumbs.ts';

let onClose: (() => void) | undefined;
export const sheetOpen = () => !el('sheet').classList.contains('hide');

/** Open a panel. tap receives the data-id of any button pressed inside it. */
export function openSheet(title: string, html: string, tap: (id: string) => void, closed?: () => void): void {
  el('sheetTitle').textContent = title;
  el('sheetBody').innerHTML = html;
  el('sheetBody').onclick = e => { const id = (e.target as HTMLElement).closest<HTMLButtonElement>('button')?.dataset.id; if (id) tap(id); };
  onClose = closed;
  show(el('sheet'), true);
  el('sheet').firstElementChild!.scrollTop = 0;
}
export function closeSheet(): void {
  if (!sheetOpen()) return;
  show(el('sheet'), false);
  (document.activeElement as HTMLElement | null)?.blur();
  const done = onClose;
  onClose = undefined;
  done?.();
}
el('shut').onclick = closeSheet;
el('sheet').onclick = e => { if (e.target === el('sheet')) closeSheet(); };

export const button = (id: string, text: string, red = false) => `<button data-id="${id}" class="${red ? 'red' : ''}">${text}</button>`;
export const story = (...lines: string[]) => `<div class="story">${lines.map(l => l.startsWith('*') ? `<p><b>${l.slice(1)}</b></p>` : `<p>${l}</p>`).join('')}</div>`;
export const row = (...buttons: string[]) => `<div class="row">${buttons.join('')}</div>`;

const costList = (g: Game, cost: Cost) => '<span class="cost">' + MINERALS.filter(k => cost[k]).map(k =>
  `<span style="--mineral:${LOOK.mineral[k]}" class="${g.s.stores[k] < cost[k]! ? 'short' : ''}">${RES[k].name} ${g.s.stores[k]}/${cost[k]}</span>`).join('') + '</span>';
const card = (picture: string, name: string, text: string, cost: string, id: string, ok: boolean, label: string) =>
  `<div class="card">${picture ? `<img alt="" src="${picture}">` : ''}<div><b>${name}</b><p>${text}</p>${cost}<button class="${ok ? 'red' : ''}" data-id="${id}" ${ok ? '' : 'disabled'}>${label}</button></div></div>`;
const SHORT = 'Not enough minerals';

export function openBuild(g: Game, choose: (kind: BuildingKind) => void): void {
  const cards = BUILDINGS.filter(k => !(k === 'pad' && isOnline(g, 'pad'))).map(k => {
    const b = BLD[k], n = countOnline(g, k), ok = canAfford(g, b.cost), power = b.power ? ` ${b.power > 0 ? 'Makes' : 'Uses'} ${Math.abs(b.power)} power.` : '';
    return card(thumbs[k], b.name + (n ? ' ×' + n : ''), b.text + power, costList(g, b.cost), k, ok, ok ? 'Place' : SHORT);
  });
  openSheet('Build', `<div class="cards">${cards.join('')}</div>`, id => { closeSheet(); choose(id as BuildingKind); });
}

export function openUpgrades(g: Game, at: 'workshop' | 'depot', make: (id: UpgradeId) => void): void {
  const cards = (Object.keys(UPG) as UpgradeId[]).filter(k => UPG[k].at === at).map(k => {
    const u = UPG[k], own = !!g.s.upgrades[k], locked = !!u.needs && !g.s.upgrades[u.needs], ok = !own && !locked && canAfford(g, u.cost);
    return card(k === 'rover' ? thumbs.rover : '', u.name, u.text, own ? '' : costList(g, u.cost), k, ok, own ? 'Fitted' : locked ? 'Needs the rover' : ok ? 'Make it' : SHORT);
  });
  openSheet(BLD[at].name, `<div class="cards">${cards.join('')}</div>`, id => make(id as UpgradeId));
}

const HOW_TO = [
    '<b>Move</b> with your left thumb. <b>Look</b> by dragging on the right, and pinch to zoom.',
    'Keyboard: WASD to move, E to act, F to drive, B to build, R to rotate. Controller: left stick moves, right stick looks, A acts, B drives, Y builds.',
    'Watch your oxygen. The ship, an oxygen plant and the rover cabin all keep you breathing. Progress saves by itself.',
];
export function openMenu(settings: Settings, tap: (id: string) => void): void {
  openSheet('Paused', story(...HOW_TO) + row(button('go', 'Keep playing', true), button('sound', settings.muted ? 'Turn sound on' : 'Turn sound off'), button('fps', settings.showFps ? 'Hide frame rate' : 'Show frame rate'), button('quit', 'Save and quit to title')), tap);
}

const toggle = (id: string, name: string, text: string, on: boolean) => `<button class="toggle" data-id="${id}" role="switch" aria-checked="${on}"><span><b>${name}</b>${text}</span><i></i></button>`;
export function openSettings(settings: Settings, tap: (id: string) => void): void {
  openSheet('Settings', toggle('sound', 'Sound', 'Tools, engines and alerts', !settings.muted) + toggle('fps', 'Frame rate', 'Show how smoothly the game is running', settings.showFps)
    + '<h3>How to play</h3>' + story(...HOW_TO) + '<h3>Thanks to</h3>' + story('Poly Haven for the scanned moon ground and rocks, Quaternius for hull details, Tabler for icons, and the makers of Michroma, Geist and Three.js.'), tap);
}

export function openLog(finish: () => void): void {
  openSheet('Horizon Zero', story(...ZERO_LOG) + row(button('go', 'Take the log and go', true)), closeSheet, finish);
}
