// The commander menu: who you are, what you carry, and the gear on the suit, with a line from each piece to where it sits.
import { CORPS, ITEMS, MINERALS, RES, SKILL, SLOTS, TUNE, UPG, type SlotId } from './data.ts';
import { bodyOf, isSick, vigour } from './body.ts';
import { bag, bagSize, digProblem, skillOf, suitAir, total, type Game } from './game.ts';
import { atBase } from './hands.ts';
import { clock, sol } from './hud.ts';
import { LOOK } from './look.ts';
import { el } from './page.ts';
import { costList, facts, openSheet } from './sheets.ts';
import { gearOnScreen, setStage, showGear } from './stage.ts';
import { symbol } from './symbols.ts';

const IDS = Object.keys(SLOTS) as SlotId[];
// Outlines of the weapons that will go here, drawn as thin plans.
const PLANS: Partial<Record<SlotId, string>> = {
  primary: '<svg class="plan" viewBox="0 0 150 44" aria-hidden="true"><path d="M3 15h20l5-5h52l4 4h38v3h22v5h-22v3H93l-5 5H76l-4 12h-9l2-12h-9l-3 5H38l-3-5H22L8 34H3zM42 10V5h26v5M84 17h36M31 15h40M56 30l2-6h12M126 14v11"/></svg>',
  sidearm: '<svg class="plan" viewBox="0 0 150 44" aria-hidden="true"><path d="M50 9h48l3 3v9H76l-3 5h-8l-4 14H48l5-19-4-3zM56 14h38M66 26l2-5M100 14h5v4h-5M58 21l-4 15"/></svg>',
};

export function openCommander(g: Game, seen: SlotId | null = null): void {
  const s = g.s, corp = CORPS[s.corp], up = s.upgrades, load = bag(g), size = bagSize(g);
  const skill = skillOf(s), next = SKILL[skill];
  /** What sits in a slot right now. */
  const worn = (id: SlotId) => { const slot = SLOTS[id], u = slot.upgrade && up[slot.upgrade] ? UPG[slot.upgrade] : null; return u ?? slot; };
  const mark = (id: SlotId) => id === 'tool' ? `${Math.round(60 / (up.drill ? TUNE.mineTime.cutter : TUNE.mineTime.hand) * corp.mining)} / min` : id === 'pack' ? `${TUNE.packSize[up.pack ? 1 : 0]} units` : id === 'air' ? `${clock(suitAir(g))} of air` : id === 'suit' ? up.shield ? 'Shielded' : 'No shield' : 'Locked';
  const slot = (id: SlotId) => `<button class="slot${SLOTS[id].weapon ? ' locked' : ''}" data-id="${id}" aria-pressed="${id === seen}"><i data-is="${id}"></i><span><small>${SLOTS[id].label}</small><b>${worn(id).name}</b></span><em>${mark(id)}</em></button>`;

  const cells = ITEMS.flatMap(k => Array.from({ length: load[k] }, () => `<i style="--mineral:${LOOK.mineral[k]}"></i>`)), carried = ITEMS.filter(k => load[k]);
  const many = Math.min(size, 60), each = size / many; // the rover carries too much for one square each
  const hold = Array.from({ length: many }, (_, i) => cells[Math.floor(i * each)] ?? '<i></i>').join('');
  const identity = `<small class="cap">Veyra, sol ${sol(s)}</small><h3>${corp.name} expedition</h3>`
    + facts(['Health', `${Math.round(bodyOf(g).health * 100)}%${isSick(g) ? ', radiation sickness' : ''}`], ['Radiation', `${Math.round(bodyOf(g).dose * 100)}%`], ['Suit oxygen', Math.round(s.oxygen * 100) + '%'], ['Running speed', `${(TUNE.walkSpeed * corp.speed * vigour(g)).toFixed(1)} m/s`], ['Time played', `${Math.floor(s.played / 3600)} h ${Math.floor(s.played / 60) % 60} min`], ['Mining skill', `${skill}${next ? `, next in ${next - total(s.mined)} units` : ', the highest'}`], ['Crew on Veyra', String(s.crew)])
    + `<div class="hold"><header><b>${s.inRover ? 'Rover cargo' : 'Carrying'}</b><span>${total(load)}/${size}</span></header><div>${hold}</div><p>${carried.length ? carried.map(k => `<span>${symbol(k)}${RES[k].name} ${load[k]}</span>`).join('') : 'Empty. What you mine goes here until you put it away.'}</p></div>`;

  let detail = '<p class="hint">Tap a piece of gear to see it on the suit. Drag to turn around.</p>';
  if (seen) {
    const now = SLOTS[seen], better = now.upgrade && !up[now.upgrade] ? UPG[now.upgrade] : null;
    detail = `<div class="about"><p>${worn(seen).text}</p>` + (PLANS[seen] ?? '')
      + (better ? `<h4>${better.name}</h4><p>${better.text} Make it at the workshop.</p>${costList(g, better.cost, atBase(g))}` : now.weapon ? '<p>Weapons come with a later chapter, when something out there answers back.</p>' : '') + '</div>';
  }
  if (!seen || seen === 'tool') detail += `<h4>What you can dig</h4>` + facts(...MINERALS.map((k): [string, string] => [RES[k].name, digProblem(g, k) || 'Yes']));
  setStage('commander');
  showGear(seen);
  openSheet('Commander', `<div class="deck gear"><div class="side">${identity}</div><div class="window"></div><div class="side"><h4>Equipment</h4>${IDS.filter(i => !SLOTS[i].weapon).map(slot).join('')}<h4>Weapons</h4>${IDS.filter(i => SLOTS[i].weapon).map(slot).join('')}${detail}</div></div>`,
    id => openCommander(g, id === seen ? null : id as SlotId), undefined, 'commander');
}

/** Draw the lines from the slots to the suit. Call every frame while the menu is open. */
export function showLeads(): void {
  const window = el('sheetBody').querySelector('.gear .window')?.getBoundingClientRect(), svg = el('leads');
  if (!window || innerWidth < 1000) { if (svg.firstChild) svg.innerHTML = ''; return; }
  if (!svg.firstChild) svg.innerHTML = IDS.map(() => '<g><path/><circle r="3.5"/><circle class="halo" r="8"/></g>').join('');
  const picked = el('sheetBody').querySelector('[aria-pressed=true]');
  IDS.forEach((id, i) => {
    const slot = el('sheetBody').querySelector<HTMLElement>(`[data-id=${id}]`)!, b = slot.getBoundingClientRect(), to = gearOnScreen(id), y = b.top + b.height / 2, g = svg.children[i], on = slot === picked;
    const bend = Math.max(to.x + 14, window.right - 46 - i * 9);
    g.setAttribute('class', on ? 'on' : picked || SLOTS[id].weapon ? 'hide' : ''); // one line for the chosen piece, or one for each piece worn
    g.children[0].setAttribute('d', `M${b.left} ${y}H${bend.toFixed(1)}L${(to.x + 8).toFixed(1)} ${to.y.toFixed(1)}`);
    for (const c of [g.children[1], g.children[2]]) { c.setAttribute('cx', to.x.toFixed(1)); c.setAttribute('cy', to.y.toFixed(1)); }
  });
}
