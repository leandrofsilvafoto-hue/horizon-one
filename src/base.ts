// The menus of the base. Base tab: the stores and every kind of building you have. Walk up to a building and tap Open for its own menu, where you make things.
// The base keeps working while these are open, so they are drawn again a few times a second.
import { gunRange, gunRate, inField, isDark, postText, startTrial } from './defenses.ts';
import { crewAsleep } from './sleep.ts';
import { BLD, BUILDINGS, DAY, GAIN, HOUR, ITEMS, RECIPES, RES, TUNE, UPG, WEAPONS, type BuildingKind, type Cost, type ItemKind, type UpgradeId, type WeaponId } from './data.ts';
import { airHere, buildLeft, countOnline, pace, rovers, sunShare, type Game } from './game.ts';
import { atBase, atHand, carriers, hasTray, moveThings, putIn, spotOf, usedAt, whereIs } from './hands.ts';
import { openStorage } from './storage.ts';
import { clock, span } from './hud.ts';
import { BODY, bodyOf, startTreatment, treatProblem, treatmentTime } from './body.ts';
import { bays, cancelJob, housed, isUpgrade, making, makesAt, recipeFor, repeatJob, startJob, whyNot, workOf } from './jobs.ts';
import { openCenter } from './center.ts';
import { topLevel } from './levels.ts';
import { distance } from './maths.ts';
import { crags } from './crags.ts';
import { PILLARS, pillarLeft } from './pillars.ts';
import { bankSize, buildingById, cablesOf, flip, forecast, gridOf, hasSwitch, isPowered, makes, powerList, uses, usesNow, whyOff, type Grid } from './power.ts';
import { act, closeSheet, costList, deck, facts, gem, item, meter, openSheet, photo, portrait, toggle, tool, wire } from './sheets.ts';
import { airFor, beds, canHelp, crewOf, kept, nameOf } from './people.ts';
import { openCrew, relief } from './crewpage.ts';
import { askForCrew } from './resupply.ts';
import { FLIGHT, callShip, hasLanded, portShip } from './port.ts';
import { refill, startCable } from './simulation.ts';
import { weaponFacts } from './commander.ts';
import { carry, primaryOf, startPractice } from './weapons.ts';
import { setStage, showGear } from './stage.ts';
import { binShare, binSize, inBin, isMachine, leftIn, rigProblem, rigTime, seamOf } from './underground.ts';
import { SHIP, isSite, levelOf, type Building, type MakeId } from './state.ts';
import { thumbs } from './thumbs.ts';
import { upkeep, upkeepNote, upkeepPage, upkeepTap, urgent } from './upkeep.ts';
import { airOf, rangeOf, vehicleOf } from './vehicles.ts';

const { round, abs, ceil, max } = Math;
/** A number with one digit after the point, only when it needs one. */
const short = (n: number) => String(+n.toFixed(1));
const signed = (n: number) => (n < 0 ? '−' : '+') + short(abs(n)) + ' kW';
/** The hour it will be some hours from now, on Veyra. */
const hourIn = (g: Game, hours: number) => { const h = (6 + g.s.time / HOUR + hours) % 24; return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`; };
const pair = (...two: [string, string][]) => `<div class="sum">${two.map(([n, v]) => `<div><small>${n}</small><b>${v}</b></div>`).join('')}</div>`;
/** Seconds until the batteries on a line are full or empty at the present rate. */
const batteryTime = (l: Grid) => { const room = l.net > 0 ? l.size - l.stored : l.stored; return abs(l.net) < 0.01 || room < 0.5 ? null : room / abs(l.net) * HOUR; };
const fitted = (g: Game, at: 'workshop' | 'depot' | 'armory') => facts(...(Object.keys(UPG) as UpgradeId[]).filter(k => UPG[k].at === at).map((k): [string, string] => [UPG[k].name, g.s.upgrades[k] ? 'Made' : 'Not made yet']));
const stored = (g: Game, ...items: ItemKind[]) => { const all = atBase(g); return facts(...items.map((k): [string, string] => [RES[k].name + ' at the base', String(all[k])])); };

/** How much sun there is through one day, with a line at this moment. */
function sunCurve(g: Game): string {
  const at = (i: number) => `${i * 2} ${(90 - sunShare({ time: i / 100 * DAY }) * 78).toFixed(1)}`, line = Array.from({ length: 101 }, (_, i) => at(i)).join('L'), now = (g.s.time / DAY % 1 * 200).toFixed(2);
  return `<svg class="curve" viewBox="0 0 200 92" preserveAspectRatio="none" role="img" aria-label="Sunlight through one day"><path class="under" d="M${line}L200 92H0Z"/><path d="M${line}"/><path class="now" d="M${now} 0V92"/></svg><div class="times"><span>Sunrise</span><span>Sunset</span><span>Sunrise</span></div>`;
}

/** How full the batteries will be through the next 24 hours, with the reserve as a line. */
function outlook(g: Game, l: Grid): string {
  if (!l.size) return '';
  const f = forecast(g, l), y = (share: number) => (90 - share * 78).toFixed(1), line = f.points.map((p, i) => `${(i / 96 * 200).toFixed(1)} ${y(p)}`).join('L');
  const text = f.dark !== null ? f.dark ? `At this rate something goes dark at ${hourIn(g, f.dark)}.` : 'Something is dark right now.' : f.saving !== null ? f.saving ? `Machines will have to wait from ${hourIn(g, f.saving)}. Air and lights last.` : 'Machines are waiting. Air and lights last.' : 'Enough for the next 24 hours at this rate.';
  return `<h4>Batteries, next 24 hours</h4><svg class="curve" viewBox="0 0 200 92" preserveAspectRatio="none" role="img" aria-label="Batteries through the next 24 hours"><path class="under" d="M${line}L200 92H0Z"/>${g.s.reserve ? `<path class="kept" d="M0 ${y(g.s.reserve)}H200"/>` : ''}<path d="M${line}"/></svg><div class="times"><span>Now</span><span>${hourIn(g, 12)}</span><span>${hourIn(g, 24)}</span></div><p class="${f.dark !== null ? 'stop' : 'hint'}">${text}</p>`;
}

const sum = (list: Building[], of: (b: Building) => number) => list.reduce((n, b) => n + of(b), 0);
const best = (list: Building[], values: readonly number[]) => max(...list.map(b => values[levelOf(b) - 1]));
/** Where the power on a line comes from and where it goes: one bar each, measured against the largest. */
function flow(g: Game, l: Grid): string {
  const all = powerList(g, l.ids[0] ?? SHIP, sunShare(g.s)), most = max(1, ...all.map(u => abs(u.amount)));
  const part = (title: string, list: typeof all, none: string) => `<div><h4>${title}</h4>` + (list.map(u => meter(u.count > 1 ? `${u.name}, ${u.count} of them` : u.name, short(abs(u.amount)) + ' kW', abs(u.amount) / most)).join('') || `<p class="hint">${none}</p>`) + '</div>';
  return `<div class="flow">${part('Makes power', all.filter(u => u.amount > 0), 'Nothing on this line makes power now.')}${part('Uses power', all.filter(u => u.amount < 0), 'Nothing on this line uses power now.')}</div>`;
}

/** What each building has to say, for some finished ones of a kind that share a power line. A new kind of building needs an entry here. */
const PAGES: Record<BuildingKind, (g: Game, mine: Building[], line: Grid) => string> = {
  solar: (g, mine, l) => { const full = sum(mine, b => makes(b, 1)), sun = sunShare(g.s); return meter('Making now', `${short(full * sun)} of ${short(full)} kW`, sun) + sunCurve(g) + flow(g, l); },
  battery: (g, mine, l) => meter('Stored on this line', `${round(l.stored)}/${l.size} kWh`, l.stored / (l.size || 1)) + facts(timeLeft(l), [mine.length > 1 ? 'These hold' : 'This one holds', `${sum(mine, bankSize)} kWh`]) + outlook(g, l) + flow(g, l),
  oxygen: (g, mine) => facts(['Fills your suit in', `${Math.min(...mine.map(b => GAIN.air[levelOf(b) - 1]))} s`], ['Your suit', `${round(g.s.oxygen * 100)}%`], ['Air for the crew', `${airFor(g)} people`]),
  foundry: g => stored(g, 'ironBar', 'glass', 'cable', 'titanBar'),
  habitat: (g, mine) => facts(['Beds', String(sum(mine, b => 4 * levelOf(b)))], ['Crew on Veyra', String(g.s.crew)], ['Beds with power', String(beds(g).length)], ...(crewAsleep(g) && g.s.crew ? [['Crew', 'Asleep until 06:00']] as [string, string][] : []), ['Meals for the crew', String(kept(g, 'meals'))], ['Water for the crew', String(kept(g, 'water'))]),
  workshop: g => fitted(g, 'workshop'),
  armory: g => stored(g, 'ammo', 'powerCell') + fitted(g, 'armory') + facts(['Best target practice', g.s.arms?.best ? `${g.s.arms.best} seconds` : 'None yet']),
  hydro: g => stored(g, 'water', 'organics', 'meals'),
  depot: g => { const all = rovers(g.s); return facts(['Bays in use', `${housed(g)} of ${bays(g)}`]) + all.map(r => { const v = vehicleOf(r); return meter(v.name, `${round(r.charge * 100)}%, ${round(r.charge * rangeOf(g.s.upgrades, r))} m`, r.charge) + (v.air ? meter('Its air tank', round(airOf(r) * 100) + '%', airOf(r)) : ''); }).join('') + fitted(g, 'depot'); },
  pad: g => facts(['Crew landed', String(g.s.crew)]),
  spaceport: g => facts(['Ship two', g.portFlight ? g.portFlight.up ? 'Climbing' : 'Coming down' : portShip(g) ? 'On the deck' : g.s.resupply ? 'Fetching your new crew' : hasLanded(g) ? 'In orbit' : 'Waiting for a call'], ['Crew landed', String(g.s.crew)]) + (g.portFlight ? meter(g.portFlight.up ? 'To orbit' : 'To the deck', clock(ceil(FLIGHT - g.portFlight.t)), g.portFlight.t / FLIGHT) : ''),
  reactor: (g, mine, l) => meter('Making now', `${sum(mine, b => makes(b, 1))} kW, day and night`, 1) + flow(g, l),
  collector: (g, mine) => mine.map((b, i) => { const kind = RES[seamOf(b)!.kind].name; return meter(mine.length > 1 ? `Collector ${i + 1}, ${kind.toLowerCase()}` : `${kind} in the tank`, `${b.ore ?? 0}/${binSize(b)}`, binShare(b)) + facts(['Gathers', rigProblem(g, b) || `${(3600 / rigTime(b)).toFixed(0)} units an hour`]); }).join('') + `<p class="hint">Walk or drive up and take out what you need. ${g.s.crew ? 'Or send somebody from your crew to fetch it.' : 'Once your crew has landed, they can fetch it for you.'}</p>`,
  well: (g, mine, l) => PAGES.collector(g, mine, l),
  rig: (g, mine) => mine.map((b, i) => {
    const seam = seamOf(b)!, name = mine.length > 1 ? `Rig ${i + 1}, ${RES[seam.kind].name.toLowerCase()}` : `${RES[seam.kind].name} in the bin`;
    return meter(name, `${b.ore ?? 0}/${binSize(b)}`, binShare(b)) + facts(['Left in the ground', `${leftIn(g.s, seam)} of ${seam.full}`], ['Digs', rigProblem(g, b) || `${(3600 / rigTime(b)).toFixed(0)} units an hour`]);
  }).join('') + `<p class="hint">Walk or drive up and take out the ore. ${g.s.crew ? 'Or send somebody from your crew to fetch it.' : 'Once your crew has landed, they can fetch it for you.'}</p>`,
  quarry: (g, mine) => mine.map((b, i) => {
    const left = pillarLeft(g.s, crags[b.seam! - PILLARS]);
    return meter(mine.length > 1 ? `Quarry ${i + 1}, stone yard` : 'Stone yard', `${inBin(b)}/${binSize(b)}`, binShare(b)) + facts(['Stone and sand', `${b.tray?.stone ?? 0} and ${b.tray?.sand ?? 0}`], ['Cuts', rigProblem(g, b) || `${(3600 / rigTime(b)).toFixed(0)} units an hour`], ['Working on', left ? `The pillar, ${left} units left` : 'The pit below it']);
  }).join('') + '<p class="hint">Take out what you need, send somebody from your crew to fetch it, or bring stone and sand here. Park the excavator beside it to unload straight from its cargo.</p>',
  command: (_, mine) => facts(['Improves buildings within', `${best(mine, TUNE.commandReach)} m`]),
  turret: (g, mine) => mine.map((b, i) => facts([mine.length > 1 ? `Turret ${i + 1}` : 'Now', postText(g, b)], ['Reaches', `${round(gunRange(g, b))} m`], ['Shots', `${short(gunRate(g, b))} a second`])).join('') + '<p class="hint">Under Crew, tell somebody to hold it. It then sees further and fires faster.</p>',
  searchlight: (g, mine) => mine.map((b, i) => facts([mine.length > 1 ? `Searchlight ${i + 1}` : 'Now', postText(g, b)], ['Reaches', `${round(gunRange(g, b))} m`])).join(''),
  lamp: (g, mine) => { const no = mine.filter(b => !inField(g, b)).length; return facts(['Working', `${mine.length - no} of ${mine.length}`], ['Now', isDark(g.s) ? 'On' : 'They come on after dark']) + (no ? `<p class="stop">${no === 1 ? 'One stands' : `${no} stand`} too far from a building with power. They must be within ${TUNE.lampReach} m.</p>` : ''); },
  medical: (g, mine) => {
    const o = bodyOf(g), quickest = Math.min(...mine.map(b => GAIN.cure[levelOf(b) - 1]));
    return meter('Your health', `${round(o.health * 100)}%`, o.health) + meter('Your radiation', `${round(o.dose * 100)}%`, o.dose) + facts(['Condition', o.sick ? 'Radiation sickness' : o.dose >= BODY.high ? 'Too much radiation' : o.health < 0.98 ? 'Hurt' : 'In good health'], ['Radiation sickness takes', span(quickest)])
      + (o.treat !== undefined ? meter('Treatment', `${clock(ceil(o.treat))} left`, 1 - o.treat / o.whole!) : '');
  },
  comms: g => facts(['Call to the crew', g.s.called ? 'Answered' : 'Not made yet']) + relief(g),
};
const timeLeft = (l: Grid): [string, string] => { const time = batteryTime(l); return [l.net < 0 ? 'Empty in' : 'Full in', time ? clock(time) : l.stored > 1 ? 'Full' : 'Empty']; };

/** Every power line of the base: what is stored, who makes it and who uses it. */
function power(g: Game): string {
  const lines = [...new Map([SHIP, ...g.s.buildings.filter(b => b.built >= 1).map(b => b.id)].map(id => gridOf(g, id)).filter(l => l.ids.length).map(l => [l.ids.join(), l])).values()];
  return '<h3>Power</h3>' + lines.map((l, i) => {
    const running = l.net < 0 ? l.size ? 'Uses more than it makes. The batteries are running down.' : 'Uses more than it makes, with no battery.' : '';
    return `<section><h4>${l.ids.includes(SHIP) ? 'Ship line' : `Separate line ${i}`}</h4><div class="lines"><div>`
      + (l.size ? meter('Stored', `${round(l.stored)}/${l.size} kWh`, l.stored / l.size) : '') + facts(['Made now', `${short(l.made)} kW`], ['Used now', `${short(l.used)} kW`], ['Balance', signed(l.net)], ...(l.size ? [timeLeft(l)] : []))
      + (l.level ? `<p class="stop">${l.level === 2 ? 'Not enough power. Air comes first, and other buildings have gone dark.' : l.saving && l.size && g.s.reserve ? 'The batteries are down to the reserve. Machines wait until it is full again.' : 'Too little power for every machine at once. Some are waiting.'}</p>` : running ? `<p class="stop">${running}</p>` : '')
      + `</div><div>${flow(g, l)}${outlook(g, l)}</div></div></section>`;
  }).join('') + `<section><h4>Keep back for air and lights</h4><div class="pick three">${TUNE.reserves.map((r, i) => `<button data-id="keep:${i}" aria-pressed="${r === g.s.reserve}">${r ? `${r * 100}%` : 'Nothing'}</button>`).join('')}</div><p class="hint">Machines stop when the batteries are down to this much, so the rest lasts longer.</p></section>` + `<section><h4>Sunlight</h4>${sunCurve(g)}</section>`;
}

/** What one building is busy with, in one line. */
function workLine(g: Game, b: Building, name: string): string {
  if (isSite(b)) return meter(name, 'Needs materials', 0);
  if (b.built < 1) return meter(name, `Building, ${clock(ceil(buildLeft(g, b)))}`, b.built);
  const w = workOf(g, b);
  return meter(name, w.problem || (w.making ? `${w.making.name}, ${clock(ceil(w.left))}` : makesAt(b.kind).length ? 'Nothing to do' : 'Online'), w.share);
}

type Page = BuildingKind | 'stores' | 'power' | 'upkeep';
/** The Base tab. seen: a kind of building, the stores, or the power lines. */
export function openBase(g: Game, seen?: Page, again = false): void {
  const all = BUILDINGS.filter(k => g.s.buildings.some(b => b.kind === k)), now = seen ?? all[0] ?? 'stores', ship = gridOf(g, SHIP);
  const list = pair(['Stored', `${round(ship.stored)}/${ship.size} kWh`], ['Balance', signed(ship.net)])
    + item('stores', gem('ironBar'), 'Stores', `${ITEMS.reduce((n, k) => n + atBase(g)[k], 0)} units`, now === 'stores', false)
    + item('power', '<i class="gem" data-is="Power"></i>', 'Power', ship.level ? 'Too little power' : ship.net < 0 ? 'Running on batteries' : 'Enough for everything', now === 'power', false)
    + item('upkeep', '<i class="gem" data-is="Upkeep"></i>', 'Upkeep', upkeepNote(g), now === 'upkeep', false)
    + all.map(k => {
      const mine = g.s.buildings.filter(b => b.kind === k), on = countOnline(g, k), off = mine.filter(b => b.off).length, stopped = mine.filter(b => b.built >= 1 && !b.off && whyOff(g, b)).length;
      return item(k, photo(thumbs[k]), BLD[k].name, [on ? `${on} online` : '', mine.length > on ? `${mine.length - on} being built` : '', off ? `${off} switched off` : '', stopped ? `${stopped} without power` : ''].filter(Boolean).join(', '), k === now, false);
    }).join('');
  const flat = now === 'stores' ? stores(g) : now === 'power' ? power(g) : now === 'upkeep' ? upkeepPage(g) : '';
  if (!again && !flat) setStage(now as BuildingKind);
  openSheet('Base', now === 'stores' || now === 'power' || now === 'upkeep' ? `<div class="deck flat"><div class="side list">${list}</div><div class="side">${flat}</div></div>` : deck(list, kindPage(g, now)),
    id => {
      const [what, which] = id.split(':');
      if (what === 'keep') { g.s.reserve = TUNE.reserves[+which]; g.events.push({ type: 'save' }); return openBase(g, now, true); }
      openBase(g, which as Page);
    }, undefined, 'base', () => openBase(g, now, true));
}

function kindPage(g: Game, kind: BuildingKind): string {
  const b = BLD[kind], mine = g.s.buildings.filter(o => o.kind === kind).sort((p, q) => distance(p, g.s) - distance(q, g.s)), crafts = makesAt(kind).length > 0, done = mine.filter(o => o.built >= 1);
  const now: [string, string][] = (b.power < 0 || b.work) && done.length ? [['Uses now', short(sum(done, o => usesNow(g, o))) + ' kW']] : [];
  return `<h3>${b.name}</h3><p>${b.text}</p>` + facts(...now, ['Nearest', `${round(distance(mine[0], g.s))} m away`])
    + (done.length ? PAGES[kind](g, done, gridOf(g, done[0].id)) : '')
    + mine.filter(o => crafts || o.built < 1 || whyOff(g, o)).map((o, i) => workLine(g, o, (mine.length > 1 ? `${b.name} ${i + 1}` : 'Now') + (levelOf(o) > 1 ? `, level ${levelOf(o)}` : ''))).join('')
    + (crafts ? '<p class="hint">Walk up to it and tap Open to make things.</p>' : '');
}

function stores(g: Game): string {
  const all = atBase(g), places = (k: ItemKind) => whereIs(g, k).slice(0, 3).map(o => `${o.name} ${o.count}`).join(', ');
  const card = (k: ItemKind) => `<div>${gem(k)}<span><b>${RES[k].name}</b><small>${places(k) || (RES[k].raw ? 'Mined' : `Made: ${BLD[RECIPES[recipeFor(k)!].at].name.toLowerCase()}`)}</small></span><em>${all[k]}</em></div>`;
  return `<h3>Stores</h3><p>Everything at the base and where it lies. Buildings only use what you carry to them.</p><h4>Out of the ground</h4><div class="goods">${ITEMS.filter(k => RES[k].raw).map(card).join('')}</div><h4>Made at the base</h4><div class="goods">${ITEMS.filter(k => !RES[k].raw).map(card).join('')}</div>`;
}

const isWeapon = (id: string | undefined): id is WeaponId => !!id && Object.hasOwn(WEAPONS, id);
const GEAR = { drill: 'tool', pack: 'pack', tank: 'air', shield: 'suit' } as const;
/** The menu of one building: what it can make, what it is making, and what it is connected to. */
export function openBuilding(g: Game, id: number, seen?: MakeId, again = false): void {
  const b = buildingById(g.s, id);
  if (!b) return closeSheet();
  if (b.kind === 'command' && b.built >= 1) return openCenter(g, b);
  if (isSite(b)) return openStorage(g, { at: 'building', id });
  const info = BLD[b.kind], makes = makesAt(b.kind), work = workOf(g, b), line = gridOf(g, id), up = g.s.upgrades;
  const now = seen ?? work.job?.make ?? makes.find(m => !whyNot(g, b, m)) ?? makes[0] as MakeId | undefined, gear = !!now && isUpgrade(now);
  const show = (next?: MakeId, live = false) => openBuilding(g, id, next, live);
  if (!again) {
    if (now === 'light' || now === 'digger') setStage(now);
    else if (isWeapon(now)) setStage(now);
    else if (b.kind === 'depot') setStage('heavy', { arm: !!up.arm || now === 'arm', rack: !!up.rack || now === 'rack' });
    else if (b.kind === 'workshop' && gear) { setStage('commander'); showGear(GEAR[now as keyof typeof GEAR]); }
    else setStage(b.kind, { level: levelOf(b), worn: b });
  }
  const note = (m: MakeId) => {
    const at = b.jobs.findIndex(j => j.make === m);
    if (work.job?.make === m && !work.problem) return `Working, ${clock(ceil(work.left))} left`;
    return at >= 0 ? 'On the list' : whyNot(g, b, m) || 'Ready to make';
  };
  const atWork = crewOf(g).filter(p => p.order?.job === 'work' && p.order.at === id);
  const ends = cablesOf(g.s, id).map(c => c.a === id ? c.b : c.a).map(e => e === SHIP ? 'Ship' : BLD[buildingById(g.s, e)!.kind].name);
  const left = pair(['Status', work.problem ? 'Stopped' : work.job ? 'Working' : 'Online'], hasSwitch(b.kind) ? ['Uses now', `${short(usesNow(g, b))} kW`] : ['On this line', `${round(line.stored)}/${line.size} kWh`], ...(topLevel(b.kind) > 1 ? [['Level', `${levelOf(b)} of 3`]] as [string, string][] : []))
    + (b.kind === 'turret' && b.built >= 1 ? act('trial', isPowered(g, b), 'Try it on a target') : '')
    + (b.built >= 1 && hasSwitch(b.kind) ? toggle('flip', 'Power', b.off ? 'Switched off' : `${short(uses(b, false))} kW, ${info.work ? `${short(uses(b, true))} kW while working` : 'all the time'}`, !b.off) : '')
    + (work.problem && !b.off ? `<p class="stop">${work.problem}</p>` : '') + (b.kind === 'workshop' || b.kind === 'depot' ? portrait(thumbs[b.kind], info.text) : '')
    + makes.map(m => item(m, isWeapon(m) ? photo(thumbs[m]) : isUpgrade(m) || m === 'signal' || m === 'spare' ? '' : gem(Object.keys(making(m, levelOf(b)).gives)[0] as ItemKind), making(m).name, isWeapon(m) && up[m] ? m === primaryOf(g) ? 'On your back' : WEAPONS[m].slot === 'sidearm' ? 'On your thigh' : 'In the rack' : note(m), m === now, !whyNot(g, b, m))).join('')
    + (b.built >= 1 && (hasTray(b.kind) || isMachine(b.kind)) ? tool('open', 'Load', isMachine(b.kind) ? 'Take things out' : 'Move things in and out', holds(g, b)) : '')
    + (b.kind === 'armory' && b.built >= 1 ? tool('drones', 'Practice', 'Target practice', g.s.arms?.best ? `Your best is ${g.s.arms.best} seconds` : 'Six drones to shoot at') : '')
    + (g.s.crew && canHelp(b) ? tool('crew', 'Crew', atWork.length ? `${atWork.map(nameOf).join(' and ')} ${atWork.length > 1 ? 'work' : 'works'} here` : 'Send somebody to help', pace(g, b) > 1 ? `Work goes ${round((pace(g, b) - 1) * 100)}% faster now` : atWork.length ? 'Not at work right now' : 'Work goes faster with crew at it') : '')
    + wire(ends.length ? 'Joined to: ' + [...new Set(ends)].join(', ').toLowerCase() : 'Not connected to anything');
  openSheet(info.name, deck(left, (urgent(b) ? upkeep(g, b) : '') + (now ? makePage(g, b, now) + jobs(g, b) + (b.kind === 'oxygen' && !g.s.inRover ? act('air', g.s.oxygen < 0.995 && airHere(g) > 0, g.s.oxygen >= 0.995 ? 'Your suit is full' : airHere(g) ? `Fill your suit, ${round(g.s.oxygen * 100)}% now` : 'No air without power') : '') : `<h3>${info.name}</h3><p>${info.text}</p>` + PAGES[b.kind](g, [b], line) + (b.kind === 'spaceport' ? shipButton(g) : b.kind === 'medical' ? treatButton(g, b) : '')) + (urgent(b) ? '' : upkeep(g, b))), tap => {
    if (upkeepTap(g, b, tap, () => show(now, true))) return;
    const [what, which] = tap.split(':');
    if (what === 'cable') { closeSheet(); return startCable(g, id); }
    if (what === 'crew') return openCrew(g, atWork[0]?.who, { job: 'work', at: id });
    if (what === 'open') return openStorage(g, { at: 'building', id });
    if (what === 'drones') { const no = startPractice(g, b); closeSheet(); if (no) g.events.push({ type: 'toast', text: no + '.' }); return; }
    if (what === 'carry') { carry(g, now as WeaponId); return show(now, true); }
    if (what === 'air') { refill(g); return closeSheet(); }
    if (what === 'fill' || what === 'take') { const spot = spotOf(g, { at: 'building', id })!, m = making(now!, levelOf(b)); if (what === 'fill') putIn(g, spot, lacks(b, m.takes, m.once ? 1 : TUNE.queue)); else for (const c of carriers(g)) moveThings(g, spot, c, readyIn(b)); return show(now, true); }
    if (what === 'flip') { flip(g, b); return show(now, true); }
    if (what === 'trial') { const no = startTrial(g, b); if (no) g.events.push({ type: 'toast', text: no + '.' }); return closeSheet(); }
    if (what === 'treat') { startTreatment(g, b); return closeSheet(); }
    if (what === 'relief') { askForCrew(g); return show(now, true); }
    if (what === 'ship') { closeSheet(); callShip(g); return; }
    if (what === 'see') return show(which as MakeId);
    if (what === 'drop') cancelJob(g, id, +which);
    else if (what === 'loop') repeatJob(g, id, +which, !b.jobs[+which]?.again);
    else startJob(g, id, now!, what === 'again');
    show(now, true);
  }, undefined, undefined, () => show(now, true));
}

/** Sends the crew ship up or calls it back. */
const shipButton = (g: Game) => act('ship', hasLanded(g) && !g.portFlight && !g.s.resupply, g.s.resupply ? 'Ship two is fetching your new crew' : g.portFlight ? 'The ship is moving' : !hasLanded(g) ? 'Call your crew first' : portShip(g) ? 'Send the ship up' : 'Call the ship down');

function makePage(g: Game, b: Building, id: MakeId): string {
  const m = making(id, levelOf(b)), no = whyNot(g, b, id), gives = Object.entries(m.gives) as [ItemKind, number][], done = no === 'You have this' || no === 'Already done';
  if (isWeapon(id) && done) return `<h3>${m.name}</h3><p>${m.text}</p>` + weaponFacts(g, id) + (WEAPONS[id].slot === 'sidearm' ? '' : act('carry', id !== primaryOf(g), id === primaryOf(g) ? 'You carry this one' : 'Carry this one'));
  const bring = lacks(b, m.takes, m.once ? 1 : TUNE.queue), can = ITEMS.some(k => bring[k] && atHand(g, k)), out = readyIn(b), ready = ITEMS.reduce((n, k) => n + (out[k] ?? 0), 0);
  return `<h3>${m.name}</h3><p>${m.text}</p>` + (done ? '' : costList(g, m.takes, b.tray ?? {}, b.id) + (can ? `<button class="big again" data-id="fill">Put in what you carry for this</button>` : ''))
    + (isWeapon(id) ? weaponFacts(g, id) : '') + facts(['Takes', span(m.time)], ...gives.flatMap(([k, n]): [string, string][] => [['One batch gives', String(n)], ['Ready here', String(b.tray?.[k] ?? 0)]]))
    + act('make', !no, no || (id === 'signal' ? 'Start the call' : m.once ? 'Make it' : 'Make one batch')) + (m.once ? '' : `<button class="big again" data-id="again" ${no ? 'disabled' : ''}><i data-is="Repeat"></i>Keep making it</button>`)
    + (ready ? `<button class="big again" data-id="take">Take what is ready, ${ready}</button>` : '');
}
function treatButton(g: Game, b: Building): string {
  const time = treatmentTime(g, b), problem = treatProblem(g, b);
  return `<p class="hint">You lie still until it is over. The base works on, and so does the treatment while the game is closed. Getting up early means starting over.</p>` + act('treat', !problem, problem || `${bodyOf(g).sick ? 'Start the cure' : 'Lie down'}, ${span(time)}`);
}
/** What a building still lacks for so many batches. */
const lacks = (b: Building, takes: Cost, batches: number): Cost => Object.fromEntries((Object.entries(takes) as [ItemKind, number][]).map(([k, n]) => [k, max(0, n * batches - (b.tray?.[k] ?? 0))]));
/** What lies there finished: everything its own machines have no use for. */
const readyIn = (b: Building): Cost => Object.fromEntries(ITEMS.filter(k => b.tray?.[k] && !usedAt(b.kind, k)).map(k => [k, b.tray![k]]));
/** What is inside, in one line. */
const holds = (g: Game, b: Building): string => { const spot = spotOf(g, { at: 'building', id: b.id })!, things = spot.things(), n = ITEMS.reduce((sum, k) => sum + things[k], 0); return `${n} of ${spot.size} units inside`; };

/** The list a building is working through. */
function jobs(g: Game, b: Building): string {
  const { job, problem } = workOf(g, b);
  if (!b.jobs.length) return '';
  return `<h4>Work list, ${b.jobs.length} of ${TUNE.queue}</h4>` + b.jobs.map((j, i) => {
    const m = making(j.make, levelOf(b)), on = j === job;
    return `<div class="job">${meter(m.name, on ? problem ? 'Stopped' : clock(ceil(j.left / pace(g, b))) : j.paid ? 'Next' : 'Waiting', on ? 1 - j.left / m.time : 0)}`
      + (m.once ? '' : `<button data-id="loop:${i}" aria-pressed="${j.again}" aria-label="Keep making it"><i data-is="Repeat"></i></button>`) + `<button data-id="drop:${i}" aria-label="Take off the list"><i data-is="Cancel"></i></button></div>`;
  }).join('');
}
