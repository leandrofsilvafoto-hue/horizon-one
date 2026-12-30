// The menus of the base. Base tab: the stores and every kind of building you have. Walk up to a building and tap Open for its own menu, where you make things.
// The base keeps working while these are open, so they are drawn again a few times a second.
import { BLD, BUILDINGS, DAY, GAIN, ITEMS, RECIPES, RES, TUNE, UPG, type BuildingKind, type ItemKind, type UpgradeId } from './data.ts';
import { canBreathe, countOnline, sunHeight, type Game } from './game.ts';
import { clock } from './hud.ts';
import { cancelJob, isUpgrade, making, makesAt, recipeFor, repeatJob, startJob, whyNot, workOf } from './jobs.ts';
import { upgradeOf } from './levels.ts';
import { clamp, distance } from './maths.ts';
import { bankSize, buildingById, cablesOf, gridOf, makes, powerList, whyOff, type Grid } from './power.ts';
import { act, closeSheet, costList, deck, facts, gem, item, openSheet, photo, portrait, wire } from './sheets.ts';
import { FLIGHT, callShip, portShip } from './port.ts';
import { startCable } from './simulation.ts';
import { setStage, showGear } from './stage.ts';
import { SHIP, levelOf, type Building, type MakeId } from './state.ts';
import { thumbs } from './thumbs.ts';

const { round, abs, ceil } = Math;
const signed = (n: number) => (n < 0 ? '−' : '+') + abs(n).toFixed(1);
const sunShare = (time: number) => clamp(sunHeight({ time } as Game['s']) * 2.2, 0, 1);
const meter = (name: string, value: string, share: number) => `<div class="meter" style="--share:${clamp(share, 0, 1).toFixed(3)}"><span>${name}</span><b>${value}</b><i></i></div>`;
const pair = (...two: [string, string][]) => `<div class="sum">${two.map(([n, v]) => `<div><small>${n}</small><b>${v}</b></div>`).join('')}</div>`;
/** Seconds until the batteries on a line are full or empty at the present rate. */
const batteryTime = (l: Grid) => { const room = l.net > 0 ? l.size - l.stored : l.stored; return abs(l.net) < 0.01 || room < 0.5 ? null : room / (abs(l.net) * TUNE.powerRate); };
const fitted = (g: Game, at: 'workshop' | 'depot') => facts(...(Object.keys(UPG) as UpgradeId[]).filter(k => UPG[k].at === at).map((k): [string, string] => [UPG[k].name, g.s.upgrades[k] ? 'Made' : 'Not made yet']));
const stored = (g: Game, ...items: ItemKind[]) => facts(...items.map((k): [string, string] => [RES[k].name + ' in the stores', String(g.s.stores[k])]));

/** How much sun there is through one day, with a line at this moment. */
function sunCurve(g: Game): string {
  const at = (i: number) => `${i * 2} ${(90 - sunShare(i / 100 * DAY) * 78).toFixed(1)}`, line = Array.from({ length: 101 }, (_, i) => at(i)).join('L'), now = (g.s.time / DAY % 1 * 200).toFixed(2);
  return `<svg class="curve" viewBox="0 0 200 92" preserveAspectRatio="none" role="img" aria-label="Sunlight through one day"><path class="under" d="M${line}L200 92H0Z"/><path d="M${line}"/><path class="now" d="M${now} 0V92"/></svg><div class="times"><span>Sunrise</span><span>Sunset</span><span>Sunrise</span></div>`;
}

/** What the buildings of one kind make on a line. */
const made = (g: Game, kind: BuildingKind, n: number, l: Grid, sun: number) => g.s.buildings.filter(b => b.kind === kind && b.built >= 1 && l.ids.includes(b.id)).slice(0, n).reduce((sum, b) => sum + makes(b, sun), 0);
/** Where the power on a line comes from and where it goes. */
const users = (g: Game, l: Grid) => '<h4>On this line now</h4>' + facts(...powerList(g, l.ids[0] ?? SHIP, sunShare(g.s.time)).map((u): [string, string] => [u.count > 1 ? `${u.name}, ${u.count} of them` : u.name, signed(u.amount)]));

/** What each building has to say, for n of them on one power line. A new kind of building needs an entry here. */
const PAGES: Record<BuildingKind, (g: Game, n: number, line: Grid) => string> = {
  solar: (g, n, l) => { const full = made(g, 'solar', n, l, 1); return meter('Making now', `${(full * sunShare(g.s.time)).toFixed(1)} of ${full}`, sunShare(g.s.time)) + sunCurve(g) + users(g, l); },
  battery: (g, n, l) => {
    const time = batteryTime(l);
    return meter('Stored on this line', `${round(l.stored)}/${l.size}`, l.stored / (l.size || 1))
      + facts([l.net < 0 ? 'Empty in' : 'Full in', time ? clock(time) : l.stored > 1 ? 'Full' : 'Empty'], [n > 1 ? 'These hold' : 'This one holds', String(n > 1 ? l.ids.reduce((sum, id) => { const b = buildingById(g.s, id); return sum + (b?.kind === 'battery' && b.built >= 1 ? bankSize(b) : 0); }, 0) : TUNE.batteryPower)]) + users(g, l);
  },
  oxygen: g => facts(['Refills your suit within', `${GAIN.air[Math.max(1, ...g.s.buildings.filter(b => b.kind === 'oxygen').map(b => levelOf(b))) - 1]} m`], ['Your suit', `${round(g.s.oxygen * 100)}%${canBreathe(g) ? ', refilling here' : ''}`]),
  foundry: g => stored(g, 'ironBar', 'glass', 'cable', 'titanBar'),
  habitat: (g, n) => facts(['Beds', String(4 * n)], ['Crew living here', String(g.s.crew)], ['Meals in the stores', String(g.s.stores.meals)], ...(g.s.crew ? [['Next meal in', clock(g.s.mealTimer)], ['Crew', g.s.hungry ? 'Too hungry to work' : 'Out gathering minerals']] as [string, string][] : [])),
  workshop: g => fitted(g, 'workshop'),
  hydro: g => stored(g, 'water', 'organics', 'meals'),
  depot: g => (g.s.rover ? meter('Rover charge', round(g.s.rover.charge * 100) + '%', g.s.rover.charge) : '') + fitted(g, 'depot'),
  pad: g => facts(['Crew landed', String(g.s.crew)]),
  spaceport: g => facts(['Ship two', g.portFlight ? g.portFlight.up ? 'Climbing' : 'Coming down' : portShip(g) ? 'On the deck' : g.s.crew ? 'In orbit' : 'Waiting for a call'], ['Crew landed', String(g.s.crew)]) + (g.portFlight ? meter(g.portFlight.up ? 'To orbit' : 'To the deck', clock(ceil(FLIGHT - g.portFlight.t)), g.portFlight.t / FLIGHT) : ''),
  reactor: (g, n, l) => { const full = made(g, 'reactor', n, l, 1); return meter('Making now', `${full}, day and night`, 1) + users(g, l); },
  command: g => facts(['Buildings it can improve', String(g.s.buildings.filter(b => upgradeOf(g, b) && !upgradeOf(g, b)!.problem).length)]),
  comms: g => facts(['Call to the crew', g.s.called ? 'Answered' : 'Not made yet']),
};

/** What one building is busy with, in one line. */
function workLine(g: Game, b: Building, name: string): string {
  if (b.built < 1) return meter(name, `Building, ${clock(ceil((1 - b.built) * BLD[b.kind].time))}`, b.built);
  const w = workOf(g, b);
  return meter(name, w.problem || (w.making ? `${w.making.name}, ${clock(ceil(w.left))}` : makesAt(b.kind).length ? 'Nothing to do' : 'Online'), w.share);
}

/** The Base tab. seen: a kind of building, or the stores. */
export function openBase(g: Game, seen?: BuildingKind | 'stores', again = false): void {
  const all = BUILDINGS.filter(k => g.s.buildings.some(b => b.kind === k)), now = seen ?? all[0] ?? 'stores', ship = gridOf(g, SHIP);
  const list = pair(['Power stored', `${round(ship.stored)}/${ship.size}`], ['Power balance', signed(ship.net)])
    + item('stores', gem('ironBar'), 'Stores', `${ITEMS.reduce((n, k) => n + g.s.stores[k], 0)} units`, now === 'stores', false)
    + all.map(k => {
      const mine = g.s.buildings.filter(b => b.kind === k), on = countOnline(g, k), stopped = mine.filter(b => b.built >= 1 && whyOff(g, b)).length;
      return item(k, photo(thumbs[k]), BLD[k].name, [on ? `${on} online` : '', mine.length > on ? `${mine.length - on} being built` : '', stopped ? `${stopped} without power` : ''].filter(Boolean).join(', '), k === now, false);
    }).join('');
  if (!again && now !== 'stores') setStage(now);
  openSheet('Base', now === 'stores' ? `<div class="deck flat"><div class="side list">${list}</div><div class="side">${stores(g)}</div></div>` : deck(list, kindPage(g, now)),
    id => openBase(g, id.slice(4) as BuildingKind | 'stores'), undefined, 'base', () => openBase(g, now, true));
}

function kindPage(g: Game, kind: BuildingKind): string {
  const b = BLD[kind], n = countOnline(g, kind), mine = g.s.buildings.filter(o => o.kind === kind).sort((p, q) => distance(p, g.s) - distance(q, g.s)), makes = makesAt(kind).length > 0;
  const power: [string, string][] = b.power ? [[b.power > 0 ? 'Power made' : 'Power used', `${abs(b.power * n)}${b.power > 0 ? ' in full sun' : b.work ? `, and ${b.work} each while working` : ''}`]] : [];
  return `<h3>${b.name}</h3><p>${b.text}</p>` + facts(...power, ['Nearest', `${round(distance(mine[0], g.s))} m away`])
    + (n ? PAGES[kind](g, n, gridOf(g, mine[0].id)) : '')
    + mine.filter(o => makes || o.built < 1 || whyOff(g, o)).map((o, i) => workLine(g, o, mine.length > 1 ? `${b.name} ${i + 1}` : 'Now')).join('')
    + (makes ? '<p class="hint">Walk up to it and tap Open to make things.</p>' : '');
}

function stores(g: Game): string {
  const card = (k: ItemKind) => `<div>${gem(k)}<span><b>${RES[k].name}</b><small>${RES[k].raw ? 'Mined' : BLD[RECIPES[recipeFor(k)!].at].name}</small></span><em>${g.s.stores[k]}</em></div>`;
  return `<h3>Stores</h3><p>Everything at the base. Buildings take what they need from here.</p><h4>Out of the ground</h4><div class="goods">${ITEMS.filter(k => RES[k].raw).map(card).join('')}</div><h4>Made at the base</h4><div class="goods">${ITEMS.filter(k => !RES[k].raw).map(card).join('')}</div>`;
}

const GEAR = { drill: 'tool', pack: 'pack', tank: 'air' } as const;
/** The menu of one building: what it can make, what it is making, and what it is connected to. */
export function openBuilding(g: Game, id: number, seen?: MakeId, again = false): void {
  const b = buildingById(g.s, id);
  if (!b) return closeSheet();
  const info = BLD[b.kind], makes = makesAt(b.kind), work = workOf(g, b), line = gridOf(g, id), up = g.s.upgrades;
  const now = seen ?? work.job?.make ?? makes.find(m => !whyNot(g, b, m)) ?? makes[0] as MakeId | undefined, gear = !!now && isUpgrade(now);
  const show = (next?: MakeId, live = false) => openBuilding(g, id, next, live);
  if (!again) {
    if (b.kind === 'depot') setStage('rover', { arm: !!up.arm || now === 'arm', rack: !!up.rack || now === 'rack' });
    else if (b.kind === 'workshop' && gear) { setStage('commander'); showGear(GEAR[now as keyof typeof GEAR]); }
    else setStage(b.kind);
  }
  const note = (m: MakeId) => {
    const at = b.jobs.findIndex(j => j.make === m);
    if (work.job?.make === m && !work.problem) return `Working, ${clock(ceil(work.left))} left`;
    return at >= 0 ? 'On the list' : whyNot(g, b, m) || 'Ready to make';
  };
  const ends = cablesOf(g.s, id).map(c => c.a === id ? c.b : c.a).map(e => e === SHIP ? 'Ship' : BLD[buildingById(g.s, e)!.kind].name);
  const left = pair(['Status', work.problem ? 'Stopped' : work.job ? 'Working' : 'Online'], ['Power on this line', `${round(line.stored)}/${line.size}`])
    + (work.problem ? `<p class="stop">${work.problem}</p>` : '') + (b.kind === 'workshop' || b.kind === 'depot' ? portrait(thumbs[b.kind], info.text) : '')
    + makes.map(m => item(m, isUpgrade(m) || m === 'signal' ? '' : gem(Object.keys(making(m, levelOf(b)).gives)[0] as ItemKind), making(m).name, note(m), m === now, !whyNot(g, b, m))).join('')
    + wire(ends.length ? 'Joined to: ' + [...new Set(ends)].join(', ').toLowerCase() : 'Not connected to anything');
  openSheet(info.name, deck(left, now ? makePage(g, b, now) + jobs(g, b) : `<h3>${info.name}</h3><p>${info.text}</p>` + PAGES[b.kind](g, 1, line) + (b.kind === 'spaceport' ? shipButton(g) : '')), tap => {
    const [what, which] = tap.split(':');
    if (what === 'cable') { closeSheet(); return startCable(g, id); }
    if (what === 'ship') { closeSheet(); callShip(g); return; }
    if (what === 'see') return show(which as MakeId);
    if (what === 'drop') cancelJob(g, id, +which);
    else if (what === 'loop') repeatJob(g, id, +which, !b.jobs[+which]?.again);
    else startJob(g, id, now!, what === 'again');
    show(now, true);
  }, undefined, undefined, () => show(now, true));
}

/** Sends the crew ship up or calls it back. */
const shipButton = (g: Game) => act('ship', !!g.s.crew && !g.portFlight, g.portFlight ? 'The ship is moving' : !g.s.crew ? 'Call your crew first' : portShip(g) ? 'Send the ship up' : 'Call the ship down');

function makePage(g: Game, b: Building, id: MakeId): string {
  const m = making(id, levelOf(b)), no = whyNot(g, b, id), gives = Object.entries(m.gives) as [ItemKind, number][], done = no === 'You have this' || no === 'Already done';
  return `<h3>${m.name}</h3><p>${m.text}</p>` + (done ? '' : costList(g, m.takes))
    + facts(['Takes', clock(m.time)], ...gives.flatMap(([k, n]): [string, string][] => [['One batch gives', String(n)], ['In the stores', String(g.s.stores[k])]]))
    + act('make', !no, no || (id === 'signal' ? 'Start the call' : m.once ? 'Make it' : 'Make one batch')) + (m.once ? '' : `<button class="big again" data-id="again" ${no ? 'disabled' : ''}><i data-is="Repeat"></i>Keep making it</button>`);
}

/** The list a building is working through. */
function jobs(g: Game, b: Building): string {
  const { job, problem } = workOf(g, b);
  if (!b.jobs.length) return '';
  return `<h4>Work list, ${b.jobs.length} of ${TUNE.queue}</h4>` + b.jobs.map((j, i) => {
    const m = making(j.make, levelOf(b)), on = j === job;
    return `<div class="job">${meter(m.name, on ? problem ? 'Stopped' : clock(ceil(j.left)) : j.paid ? 'Next' : 'Waiting', on ? 1 - j.left / m.time : 0)}`
      + (m.once ? '' : `<button data-id="loop:${i}" aria-pressed="${j.again}" aria-label="Keep making it"><i data-is="Repeat"></i></button>`) + `<button data-id="drop:${i}" aria-label="Take off the list"><i data-is="Cancel"></i></button></div>`;
  }).join('');
}
