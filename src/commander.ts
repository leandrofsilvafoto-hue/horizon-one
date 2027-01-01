// The commander menu: who you are, what you carry, and the gear on the suit, with a line from each piece to where it sits.
import { CORPS, ITEMS, MINERALS, RES, SLOTS, TUNE, UPG, WEAPONS, WEAPON_IDS, type SlotId, type WeaponId } from './data.ts';
import { bodyOf, isSick, vigour } from './body.ts';
import { more } from './bonus.ts';
import { has } from './skills.ts';
import { handTool, bag, bagSize, packSize, digProblem, suitAir, total, type Game } from './game.ts';
import { ARMOUR, ARMOUR_NAMES, GEAR, GEAR_IDS, SETS, fitIn, fitOn, gearName, gearShares, gearText, isFound, owns, piecesOn, seatOf, shareWords, socketsOn, takeOff, wear, wholeSet, wornOn, type ArmourSlot, type GearId } from './gear.ts';
import { atBase } from './hands.ts';
import { clock, sol } from './hud.ts';
import { LOOK } from './look.ts';
import { el } from './page.ts';
import { costList, facts, item, openSheet, photo, sections } from './sheets.ts';
import { gearOnScreen, setStage, showGear } from './stage.ts';
import { openSkills, rankPanel } from './skillpage.ts';
import { symbol } from './symbols.ts';
import { thumbs } from './thumbs.ts';
import { carry, loadedIn, primaryOf, sidearmOf } from './weapons.ts';

const IDS = Object.keys(SLOTS) as SlotId[];
type Seen = SlotId | ArmourSlot;
const isArmour = (id: string): id is ArmourSlot => (ARMOUR as readonly string[]).includes(id);
type Group = 'armour' | 'equipment' | 'weapons' | 'digging';
const groupOf = (id: Seen): Group => isArmour(id) ? 'armour' : SLOTS[id].weapon ? 'weapons' : 'equipment';
let open: Group | null = 'armour'; // the group that stands open, kept while the game runs
// Outlines of the weapons that will go here, drawn as thin plans.
const PLANS: Partial<Record<SlotId, string>> = {
  primary: '<svg class="plan" viewBox="0 0 150 44" aria-hidden="true"><path d="M3 15h20l5-5h52l4 4h38v3h22v5h-22v3H93l-5 5H76l-4 12h-9l2-12h-9l-3 5H38l-3-5H22L8 34H3zM42 10V5h26v5M84 17h36M31 15h40M56 30l2-6h12M126 14v11"/></svg>',
  sidearm: '<svg class="plan" viewBox="0 0 150 44" aria-hidden="true"><path d="M50 9h48l3 3v9H76l-3 5h-8l-4 14H48l5-19-4-3zM56 14h38M66 26l2-5M100 14h5v4h-5M58 21l-4 15"/></svg>',
};

export function openCommander(g: Game, seen: Seen | null = null): void {
  const s = g.s, corp = CORPS[s.corp], up = s.upgrades, load = bag(g), size = bagSize(g);
  const guns: Partial<Record<SlotId, WeaponId | null>> = { primary: primaryOf(g), sidearm: sidearmOf(g) };
  /** What sits in a slot right now. */
  const worn = (id: SlotId) => { const slot = SLOTS[id], u = slot.upgrade && up[slot.upgrade] ? UPG[slot.upgrade] : null; return u ?? (guns[id] ? UPG[guns[id]!] : slot); };
  const mark = (id: SlotId) => id === 'tool' ? `${Math.round(60 / (up.drill ? TUNE.mineTime.cutter : TUNE.mineTime.hand) * corp.mining)} / min` : id === 'pack' ? `${packSize(g)} units` : id === 'air' ? `${clock(suitAir(g))} of air` : id === 'suit' ? up.shield ? 'Shielded' : 'No shield' : guns[id] ? `${loadedIn(g, guns[id]!)} of ${WEAPONS[guns[id]!].holds} loaded` : 'Empty';
  const slot = (id: SlotId) => `<button class="slot${SLOTS[id].weapon && !guns[id] ? ' locked' : ''}" data-id="${id}" aria-pressed="${id === seen}"><i data-is="${guns[id] ?? id}"></i><span><small>${SLOTS[id].label}</small><b>${worn(id).name}</b></span><em>${mark(id)}</em></button>`;

  const cells = ITEMS.flatMap(k => Array.from({ length: load[k] }, () => `<i style="--mineral:${LOOK.mineral[k]}"></i>`)), carried = ITEMS.filter(k => load[k]);
  const many = Math.min(size, 60), each = size / many; // the rover carries too much for one square each
  const hold = Array.from({ length: many }, (_, i) => cells[Math.floor(i * each)] ?? '<i></i>').join('');
  const identity = rankPanel(s, 'gear') + `<small class="cap">Veyra, sol ${sol(s)}</small><h3>${corp.name} expedition</h3>`
    + facts(['Health', `${Math.round(bodyOf(g).health * 100)}%${isSick(g) ? ', radiation sickness' : ''}`], ['Radiation', `${Math.round(bodyOf(g).dose * 100)}%`], ['Suit oxygen', Math.round(s.oxygen * 100) + '%'], ['Running speed', `${(TUNE.walkSpeed * TUNE.run.pace * (has(s, 'sprint') ? 1.15 : 1) * corp.speed * vigour(g) * more(s, 'pace')).toFixed(1)} m/s`], ['Time played', `${Math.floor(s.played / 3600)} h ${Math.floor(s.played / 60) % 60} min`], ['Crew on Veyra', String(s.crew)])
    + `<div class="hold"><header><b>${s.inRover ? 'Rover cargo' : 'Carrying'}</b><span>${total(load)}/${size}</span></header><div>${hold}</div><p>${carried.length ? carried.map(k => `<span>${symbol(k)}${RES[k].name} ${load[k]}</span>`).join('') : 'Empty. What you mine goes here until you put it away.'}</p></div>`;

  if (seen) open = groupOf(seen);
  setStage('commander', { ...guns, tool: handTool(s), armour: piecesOn(s) });
  showGear(seen);
  let right: string;
  if (seen) right = `<button class="back" data-id="back"><i data-is="Back"></i>All gear</button>` + (isArmour(seen) ? armourSlot(g, seen, true) + armourPage(g, seen) : slot(seen) + gearPage(seen));
  else {
    const on = piecesOn(s), set = wholeSet(s), gives = shareWords(gearShares(s)), armed = IDS.filter(i => SLOTS[i].weapon && guns[i]).length;
    right = sections([
      { id: 'armour', icon: 'suit', name: 'Armor', note: set ? `Whole ${SETS[set].name} set` : on.length ? `${on.length} of 4 pieces on` : 'Nothing on', inside: ARMOUR.map(a => armourSlot(g, a, false)).join('') + `<p class="hint">${gives ? `Together: ${gives}.` : 'The armory makes armor. Better pieces lie out on Veyra.'}</p>` },
      { id: 'equipment', icon: 'pack', name: 'Equipment', note: 'Tool, backpack, air and suit', inside: IDS.filter(i => !SLOTS[i].weapon).map(slot).join('') },
      { id: 'weapons', icon: 'primary', name: 'Weapons', note: armed ? `${armed} of 2 carried` : 'None carried', inside: IDS.filter(i => SLOTS[i].weapon).map(slot).join('') },
      { id: 'digging', icon: 'tool', name: 'What you can dig', note: `${MINERALS.filter(k => !digProblem(g, k)).length} of ${MINERALS.length} minerals`, inside: facts(...MINERALS.map((k): [string, string] => [RES[k].name, digProblem(g, k) || 'Yes'])) },
    ], open ?? '') + '<p class="hint">Tap a piece of gear to see it on the suit. Drag to turn around.</p>';
  }
  openSheet('Commander', rankPanel(s, 'gear') + `<div class="deck gear"><div class="side">${identity}</div><div class="window"></div><div class="side">${right}</div></div>`, id => {
    if (id === 'page:skills') return openSkills(g);
    if (id === 'page:gear') return;
    const [what, which] = id.split(':');
    if (what === 'see') { carry(g, which as WeaponId); return openCommander(g, 'primary'); }
    if (what === 'part') { open = open === which ? null : which as Group; return openCommander(g); }
    if (what === 'wear' && seen && isArmour(seen)) { wear(s, seen, wornOn(s, seen) === which ? null : which as GearId); return openCommander(g, seen); }
    if (what === 'fit' && seen && isArmour(seen)) { if (seatOf(s, which as GearId) === seen) takeOff(s, which as GearId); else fitIn(s, seen, which as GearId); return openCommander(g, seen); }
    openCommander(g, id === 'back' || id === seen ? null : id as Seen);
  }, undefined, 'commander');

  /** The page of one piece of equipment or a weapon. */
  function gearPage(id: SlotId): string {
    const now = SLOTS[id], better = now.upgrade && !up[now.upgrade] ? UPG[now.upgrade] : null;
    return `<div class="about"><p>${worn(id).text}</p>` + (guns[id] ? weaponFacts(g, guns[id]!) : PLANS[id] ?? '')
      + (better ? `<h4>${better.name}</h4><p>${better.text} Make it at the workshop.</p>${costList(g, better.cost, atBase(g))}` : '') + (id === 'primary' ? rack(g) : '') + '</div>';
  }
}
/** Open the page where one piece of armour or a component can be seen on the suit. */
export const openPiece = (g: Game, id: GearId): void => openCommander(g, GEAR[id].slot ?? seatOf(g.s, id) ?? ARMOUR.find(a => socketsOn(g.s, a)) ?? 'chest');

/** Small marks for the sockets of what is worn there. */
const seats = (g: Game, a: ArmourSlot) => Array.from({ length: socketsOn(g.s, a) }, (_, i) => `<i class="${i < fitOn(g.s, a).length ? 'on' : ''}"></i>`).join('');
function armourSlot(g: Game, a: ArmourSlot, on: boolean): string {
  const id = wornOn(g.s, a), n = socketsOn(g.s, a);
  return `<button class="slot${id ? '' : ' locked'}" data-id="${a}" aria-pressed="${on}"><i data-is="${a}"></i><span><small>${ARMOUR_NAMES[a]}</small><b>${id ? gearName(id) : 'Nothing'}</b></span><em>${n ? `${fitOn(g.s, a).length} of ${n} fitted` : 'Empty'}</em></button>`;
}
/** One part of the body: what is on it, what could be, and what sits in its sockets. */
function armourPage(g: Game, a: ArmourSlot): string {
  const s = g.s, on = wornOn(s, a), pieces = GEAR_IDS.filter(id => GEAR[id].slot === a), mine = pieces.filter(id => owns(s, id)), parts = GEAR_IDS.filter(id => !GEAR[id].slot && owns(s, id)), n = socketsOn(s, a);
  const gives = (id: GearId) => shareWords(GEAR[id].gives), next = pieces.find(id => !isFound(id) && !owns(s, id));
  const line = (id: string, icon: string, name: string, note: string, lit: boolean) => `<button class="item wire kit" data-id="${id}" aria-pressed="${lit}"><i data-is="${icon}"></i><span><b>${name}</b><small>${note}</small></span></button>`;
  return `<div class="about">${on ? `<p>${gearText(on)}</p><p class="gives">${gives(on)}.</p>` : ''}`
    + (mine.length ? '<h4>What you can wear here</h4>' + mine.map(id => line('wear:' + id, a, gearName(id), id === on ? 'On. Tap to take it off' : gives(id), id === on)).join('') : '')
    + (on ? `<h4>Suit components</h4><div class="seats">${seats(g, a)}<span>${n === 1 ? 'One socket' : `${n} sockets`}</span></div>` + (parts.length ? parts.map(id => { const at = seatOf(s, id); return line('fit:' + id, 'component', gearName(id), at === a ? `${gives(id)}. Tap to take it out` : at ? `${gives(id)}. Now in ${ARMOUR_NAMES[at].toLowerCase()}` : gives(id), at === a); }).join('') : '<p class="hint">You have none yet. The workshop makes simple ones. Crashed landers and care packages hold better ones.</p>') : '')
    + (next ? `<h4>${gearName(next)}</h4><p>${gearText(next)} Make it at the armory${UPG[next as keyof typeof UPG].level ? `, level ${UPG[next as keyof typeof UPG].level}` : ''}.</p><p class="gives">${gives(next)}.</p>${costList(g, UPG[next as keyof typeof UPG].cost, atBase(g))}` : '') + '</div>';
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

const POINTS: Seen[] = [...ARMOUR, ...IDS];
/** Draw the lines from the slots to the suit. Call every frame while the menu is open. */
export function showLeads(): void {
  const window = el('sheetBody').querySelector('.gear .window')?.getBoundingClientRect(), svg = el('leads');
  if (!window || innerWidth < 1000) { if (svg.firstChild) svg.innerHTML = ''; return; }
  if (!svg.firstChild) svg.innerHTML = POINTS.map(() => '<g><path/><circle r="3.5"/><circle class="halo" r="8"/></g>').join('');
  const picked = el('sheetBody').querySelector('.slot[aria-pressed=true]');
  POINTS.forEach((id, i) => {
    const slot = el('sheetBody').querySelector<HTMLElement>(`.slot[data-id=${id}]`), g = svg.children[i];
    if (!slot) return g.setAttribute('class', 'hide'); // its group is shut
    const b = slot.getBoundingClientRect(), to = gearOnScreen(id), y = b.top + b.height / 2, on = slot === picked;
    const bend = Math.max(to.x + 14, window.right - 46 - i * 9);
    g.setAttribute('class', on ? 'on' : picked || slot.classList.contains('locked') ? 'hide' : ''); // one line for the chosen piece, or one for each piece worn
    g.children[0].setAttribute('d', `M${b.left} ${y}H${bend.toFixed(1)}L${(to.x + 8).toFixed(1)} ${to.y.toFixed(1)}`);
    for (const c of [g.children[1], g.children[2]]) { c.setAttribute('cx', to.x.toFixed(1)); c.setAttribute('cy', to.y.toFixed(1)); }
  });
}
