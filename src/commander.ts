// The commander menu: who you are, what you carry, and the gear on the suit, with a line from each piece to where it sits.
import { CORPS, ITEMS, MINERALS, RES, SKILL, SLOTS, TUNE, UPG, WEAPONS, WEAPON_IDS, type SlotId, type WeaponId } from './data.ts';
import { bodyOf, isSick, vigour } from './body.ts';
import { more } from './bonus.ts';
import { bag, bagSize, packSize, digProblem, skillOf, suitAir, total, type Game } from './game.ts';
import { piecesOn } from './gear.ts';
import { atBase } from './hands.ts';
import { clock, sol } from './hud.ts';
import { LOOK } from './look.ts';
import { el } from './page.ts';
import { costList, facts, item, openSheet, photo } from './sheets.ts';
import { gearOnScreen, setStage, showGear } from './stage.ts';
import { symbol } from './symbols.ts';
import { thumbs } from './thumbs.ts';
import { carry, loadedIn, primaryOf, sidearmOf } from './weapons.ts';

const IDS = Object.keys(SLOTS) as SlotId[];
// Outlines of the weapons that will go here, drawn as thin plans.
const PLANS: Partial<Record<SlotId, string>> = {
  primary: '<svg class="plan" viewBox="0 0 150 44" aria-hidden="true"><path d="M3 15h20l5-5h52l4 4h38v3h22v5h-22v3H93l-5 5H76l-4 12h-9l2-12h-9l-3 5H38l-3-5H22L8 34H3zM42 10V5h26v5M84 17h36M31 15h40M56 30l2-6h12M126 14v11"/></svg>',
  sidearm: '<svg class="plan" viewBox="0 0 150 44" aria-hidden="true"><path d="M50 9h48l3 3v9H76l-3 5h-8l-4 14H48l5-19-4-3zM56 14h38M66 26l2-5M100 14h5v4h-5M58 21l-4 15"/></svg>',
};

export function openCommander(g: Game, seen: SlotId | null = null): void {
  const s = g.s, corp = CORPS[s.corp], up = s.upgrades, load = bag(g), size = bagSize(g);
  const skill = skillOf(s), next = SKILL[skill];
  const guns: Partial<Record<SlotId, WeaponId | null>> = { primary: primaryOf(g), sidearm: sidearmOf(g) };
  /** What sits in a slot right now. */
  const worn = (id: SlotId) => { const slot = SLOTS[id], u = slot.upgrade && up[slot.upgrade] ? UPG[slot.upgrade] : null; return u ?? (guns[id] ? UPG[guns[id]!] : slot); };
  const mark = (id: SlotId) => id === 'tool' ? `${Math.round(60 / (up.drill ? TUNE.mineTime.cutter : TUNE.mineTime.hand) * corp.mining)} / min` : id === 'pack' ? `${packSize(g)} units` : id === 'air' ? `${clock(suitAir(g))} of air` : id === 'suit' ? up.shield ? 'Shielded' : 'No shield' : guns[id] ? `${loadedIn(g, guns[id]!)} of ${WEAPONS[guns[id]!].holds} loaded` : 'Empty';
  const slot = (id: SlotId) => `<button class="slot${SLOTS[id].weapon && !guns[id] ? ' locked' : ''}" data-id="${id}" aria-pressed="${id === seen}"><i data-is="${guns[id] ?? id}"></i><span><small>${SLOTS[id].label}</small><b>${worn(id).name}</b></span><em>${mark(id)}</em></button>`;

  const cells = ITEMS.flatMap(k => Array.from({ length: load[k] }, () => `<i style="--mineral:${LOOK.mineral[k]}"></i>`)), carried = ITEMS.filter(k => load[k]);
  const many = Math.min(size, 60), each = size / many; // the rover carries too much for one square each
  const hold = Array.from({ length: many }, (_, i) => cells[Math.floor(i * each)] ?? '<i></i>').join('');
  const identity = `<small class="cap">Veyra, sol ${sol(s)}</small><h3>${corp.name} expedition</h3>`
    + facts(['Health', `${Math.round(bodyOf(g).health * 100)}%${isSick(g) ? ', radiation sickness' : ''}`], ['Radiation', `${Math.round(bodyOf(g).dose * 100)}%`], ['Suit oxygen', Math.round(s.oxygen * 100) + '%'], ['Running speed', `${(TUNE.walkSpeed * corp.speed * vigour(g) * more(s, 'pace')).toFixed(1)} m/s`], ['Time played', `${Math.floor(s.played / 3600)} h ${Math.floor(s.played / 60) % 60} min`], ['Mining skill', `${skill}${next ? `, next in ${next - total(s.mined)} units` : ', the highest'}`], ['Crew on Veyra', String(s.crew)])
    + `<div class="hold"><header><b>${s.inRover ? 'Rover cargo' : 'Carrying'}</b><span>${total(load)}/${size}</span></header><div>${hold}</div><p>${carried.length ? carried.map(k => `<span>${symbol(k)}${RES[k].name} ${load[k]}</span>`).join('') : 'Empty. What you mine goes here until you put it away.'}</p></div>`;

  let detail = '<p class="hint">Tap a piece of gear to see it on the suit. Drag to turn around.</p>';
  if (seen) {
    const now = SLOTS[seen], better = now.upgrade && !up[now.upgrade] ? UPG[now.upgrade] : null;
    detail = `<div class="about"><p>${worn(seen).text}</p>` + (guns[seen] ? weaponFacts(g, guns[seen]!) : PLANS[seen] ?? '')
      + (better ? `<h4>${better.name}</h4><p>${better.text} Make it at the workshop.</p>${costList(g, better.cost, atBase(g))}` : '') + (seen === 'primary' ? rack(g) : '') + '</div>';
  }
  if (!seen || seen === 'tool') detail += `<h4>What you can dig</h4>` + facts(...MINERALS.map((k): [string, string] => [RES[k].name, digProblem(g, k) || 'Yes']));
  setStage('commander', { ...guns, armour: piecesOn(s) });
  showGear(seen);
  openSheet('Commander', `<div class="deck gear"><div class="side">${identity}</div><div class="window"></div><div class="side"><h4>Equipment</h4>${IDS.filter(i => !SLOTS[i].weapon).map(slot).join('')}<h4>Weapons</h4>${IDS.filter(i => SLOTS[i].weapon).map(slot).join('')}${detail}</div></div>`,
    id => { if (id.startsWith('see:')) { carry(g, id.slice(4) as WeaponId); return openCommander(g, 'primary'); } openCommander(g, id === seen ? null : id as SlotId); }, undefined, 'commander');
}

/** How a weapon shoots, in numbers. */
export function weaponFacts(g: Game, id: WeaponId): string {
  const w = WEAPONS[id];
  return facts(['Damage', w.pellets > 1 ? `${w.pellets} pellets of ${w.hit}` : String(w.hit)], ['Shots a minute', String(Math.round(60 / w.every))], ['Loaded', `${g.s.upgrades[id] ? loadedIn(g, id) : w.holds} of ${w.holds}`], ['Reach', `${w.range} m`], ['One reload uses', `1 ${RES[w.takes].name.toLowerCase()}`], ['You carry', String(g.s.pack[w.takes])]);
}
/** The large weapons there are, to pick the one to carry. Changing takes an armory. */
function rack(g: Game): string {
  const all = WEAPON_IDS.filter(id => WEAPONS[id].slot === 'primary' && g.s.upgrades[id]);
  return all.length < 2 ? '' : '<h4>Your weapons</h4>' + all.map(id => item(id, photo(thumbs[id]), UPG[id].name, id === primaryOf(g) ? 'On your back' : 'In the rack', id === primaryOf(g), true)).join('') + '<p class="hint">Change them at an armory.</p>';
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
    g.setAttribute('class', on ? 'on' : picked || slot.classList.contains('locked') ? 'hide' : ''); // one line for the chosen piece, or one for each piece worn
    g.children[0].setAttribute('d', `M${b.left} ${y}H${bend.toFixed(1)}L${(to.x + 8).toFixed(1)} ${to.y.toFixed(1)}`);
    for (const c of [g.children[1], g.children[2]]) { c.setAttribute('cx', to.x.toFixed(1)); c.setAttribute('cy', to.y.toFixed(1)); }
  });
}
