// The overlay in play: stores, commander, goal, map, vitals, place readouts, buttons, radio and short messages.
import { binName, binShare, binSize, inBin, isMachine, leftIn, nearestSeam, rigLevelFor, seamOf } from './underground.ts';
import * as T from 'three';
import { NESTS, lootNear, nests, statsOf } from './aliens.ts';
import { cannonMark, hasCannon, shotsLeft } from './cannon.ts';
import { BLD, DAY, ITEMS, PRACTICE, RES, TUNE, WEAPONS, isPost, type ItemKind } from './data.ts';
import { offShip, shipStation } from './aboard.ts';
import { sleepProblem } from './sleep.ts';
import { BODY, inTreatment, sickAfter, sickbed } from './body.ts';
import { LANDER, isAboard, bag, buildLeft, bagFull, bagSize, canMine, digProblem, inside, me, sheltered, suitAir, sunShare, total, unitTime, unitsToGo, type Deposit, type Game } from './game.ts';
import { chestOf, isChest } from './chests.ts';
import { COUNTED, atBase, isRare } from './hands.ts';
import { offersAir } from './simulation.ts';
import { isSite, levelOf, type RoverState } from './state.ts';
import { drawFrame, moveHands } from './frame.ts';
import { clearOf, measure, small } from './layout.ts';
import { helixEmblem } from './helix.ts';
import { LOOK } from './look.ts';
import { clamp, distance, near, type Point } from './maths.ts';
import { el, show } from './page.ts';
import { workOf } from './jobs.ts';
import { buildingById, canWork, gridOf, placeOf } from './power.ts';
import { groundAt, holeAt } from './planet.ts';
import { fallAt } from './round.ts';
import { fromPlan, planOf } from './plans.ts';
import { crewOf, doingOf, nameOf, shortOf, tradeOf, trouble } from './people.ts';
import { aimedAt, dronesLeft, loadedIn, primaryOf, sidearmOf } from './weapons.ts';
import { bearing, drawRadar, reach, wayName } from './radar.ts';
import { roadNote } from './roading.ts';
import { wallNote } from './walling.ts';
import { postText } from './defenses.ts';
import { onWall, wallById, wallHigh, wallLeft, wallName, wallShare, wallWants } from './walls.ts';
import { pointsLeft, rankOf } from './skills.ts';
import { play } from './sound.ts';
import { symbol } from './symbols.ts';
import { KINDS, alarmOn, eventNow } from './calendar.ts';
import { clock, span } from './time.ts';
import { aimNow, goalOf } from './missions.ts';
import { DROP, cacheNear, cacheOf, isOpened, suppliesIn, supplyWords } from './salvage.ts';
import { LABS, PLACES, isStudied, means, placeOf as placeAt, studyProblem } from './places.ts';
import { mineAt } from './mines.ts';
import { camera } from './view.ts';
import type { Dig } from './digging.ts';
import { pillarLeft, pillarUnits } from './pillars.ts';
import { airOf, kindOf, vehicleOf } from './vehicles.ts';
import { WEAR, about, broken, condition, cover, dustOf, harmOf, isBuilding, mendPace, percent, type Thing } from './wear.ts';

const { round, floor, abs, min } = Math;
const pad = (n: number, digits = 2) => String(n).padStart(digits, '0');
export const sol = (s: { time: number }) => floor(s.time / DAY + 0.25) + 1;
export { clock, span };

el('stores').innerHTML = COUNTED.map(k => `<div style="--mineral:${LOOK.mineral[k]}">${symbol(k)}<b>0</b><span>${RES[k].name}</span></div>`).join('') + '<button id="tuck"></button>';
/** Fold the bar of minerals away, or bring it back. */
export function tuckStores(open: boolean): void {
  el('stores').classList.toggle('tucked', !open);
  const b = el('tuck');
  b.dataset.is = open ? 'Tuck' : 'Untuck';
  b.textContent = open ? '' : 'Minerals';
  b.setAttribute('aria-label', open ? 'Hide the minerals' : 'Show the minerals');
  drawFrame();
}
el('face').innerHTML = helixEmblem('badge');
// Health and radiation are two arcs around the oxygen, each with its number above its own side.
const ARC = 'pathLength="100" d="M';
el('vitals').innerHTML = `<div id="suit"><div id="body">${['Health', 'Radiation'].map(n => `<div><small data-is="${n}">${n}</small><b></b></div>`).join('')}</div><svg id="arcs" viewBox="0 0 160 160" aria-hidden="true"><path class="track" ${ARC}69 153.2A74 74 0 0 1 69 6.8"/><path class="fill" ${ARC}69 153.2A74 74 0 0 1 69 6.8"/><path class="track" ${ARC}91 153.2A74 74 0 0 0 91 6.8"/><path class="limit" d="${limitMark()}"/><path class="fill dose" ${ARC}91 153.2A74 74 0 0 0 91 6.8"/></svg><div id="air"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="ticks" cx="60" cy="60" r="55" pathLength="120"/><circle class="track" cx="60" cy="60" r="46" pathLength="100"/><circle class="fill" cx="60" cy="60" r="46" pathLength="100"/></svg><b></b><small>Oxygen</small><span></span></div></div>`
  + `<div id="bars">${[['air', 'Oxygen', 'O2'], ['Health', 'Health', 'HP'], ['Radiation', 'Radiation', 'RAD']].map(([is, n, short]) => `<div><em aria-hidden="true">${short}</em><span data-is="${is}">${n}</span><i></i><b></b></div>`).join('')}</div>`
  + `<div id="lines">${['Power', 'Cargo', 'Rover', 'Crew'].map(n => `<div class="line"><span data-is="${n}">${n}</span><b></b><i></i></div>`).join('')}</div>`;
const PLACE = ['Local time', 'Sunset in', 'Sunlight', 'Position', 'Ship', 'Speed'];
el('place').innerHTML = PLACE.map(n => `<div><small>${n}</small><b></b></div>`).join('');

/** A small line across the radiation arc where the harm begins. */
function limitMark(): string {
  const a = (163 * BODY.high - 81.5) * Math.PI / 180, at = (r: number) => `${(80 + r * Math.cos(a)).toFixed(1)} ${(80 - r * Math.sin(a)).toFixed(1)}`;
  return `M${at(69)}L${at(79)}`;
}

let radioLeft = 0, toastLeft = 0, wait = 0;
/** What Mission Control says is one line that slides past. HOLD: seconds before it starts to move. PACE: pixels a second. */
const HOLD = 1.6, PACE = 80;
let spoken = 0, slide = 0;
export function radio(text: string): void {
  const words = el('radio').querySelector('span')!;
  words.textContent = text;
  show(el('radio'), true);
  spoken = 0;
  slide = Math.max(0, words.offsetWidth - words.parentElement!.clientWidth);
  radioLeft = HOLD + slide / PACE + (slide ? 2 : 6);
  words.style.transform = '';
  play('radio');
}
export function toast(text: string, time = 2.6): void {
  el('toast').textContent = text;
  show(el('toast'), true);
  toastLeft = time;
}
export function resetHud(): void { radioLeft = toastLeft = wait = 0; before = null; goalKey = ''; show(el('radio'), false); show(el('toast'), false); el('fade').style.opacity = '0'; drawFrame(); }

const write = (e: Element, text: string) => { if (e.textContent !== text) e.textContent = text; };
/** One line of the vitals. parts are [share of the line, colour]. */
function line(i: number, parts: [number, string][], text: string, low: boolean): void {
  const l = el('lines').children[i];
  let at = 0;
  const stops = parts.map(([n, colour]) => { const from = at; at = clamp(at + n * 100, 0, 100); return `${colour} ${from.toFixed(1)}% ${at.toFixed(1)}%`; });
  (l.children[2] as HTMLElement).style.backgroundImage = `linear-gradient(90deg, ${[...stops, `transparent ${at.toFixed(1)}%`].join(', ')})`;
  write(l.children[1], text);
  l.classList.toggle('low', low);
}
function label(id: string, text: string): void { show(el(id), !!text); if (text) { write(el(id), text); el(id).dataset.is = text; } }

const spot = new T.Vector3();
/** Where something is on the screen. ahead is false when it is behind the camera. */
export function onScreen(at: Point, up: number): { x: number; y: number; ahead: boolean } {
  const eye = camera.position, { x, z } = near(eye, at);
  spot.set(x, groundAt(x, z) + up - fallAt(x - eye.x, z - eye.z), z).project(camera);
  return { x: spot.x, y: spot.y, ahead: spot.z <= 1 };
}

let dig = { at: -1, from: 0 }; // the deposit being mined, and how many units there were to dig when it began
/** What to say about a deposit: how long it will take, or a bar with the time left while digging. */
function digging(g: Game, t: Deposit): { text: string; progress?: number } {
  if (!canMine(g)) { dig.at = -1; return { text: bagFull(g) ? 'You can’t carry more' : digProblem(g, t.kind) }; }
  const units = unitsToGo(g), left = units * unitTime(g) - g.mineTimer, end = floor(t.amount) <= units ? 'empty' : 'you can’t carry more', time = clock(Math.ceil(left));
  if (!g.mining) { dig.at = -1; return { text: `${units} units, takes ${time}` }; }
  if (dig.at !== t.id || units > dig.from) dig = { at: t.id, from: units };
  return { text: `${time} until ${end}`, progress: 1 - left / (dig.from * unitTime(g)) };
}

/** What the bucket of the excavator is about to do, and how far down the hole goes. */
function digNote(g: Game, d: Dig): Note {
  const deep = holeAt(d), room = bagSize(g) - total(bag(g)), units = d.crag ? Math.min(room, pillarLeft(g.s, d.crag)) : room;
  return { at: d, up: d.crag ? 5 : 1.6, name: d.crag ? 'Rock pillar' : deep > 0.4 ? `Hole, ${deep.toFixed(1)} m deep` : 'Open ground', item: d.kind, bad: !canMine(g),
    text: bagFull(g) ? 'The excavator is full' : d.problem || `${d.crag ? `${pillarLeft(g.s, d.crag)} units of stone` : deep > 1 ? 'Sand and stone' : 'Sand'}, full in ${clock(Math.ceil(units * unitTime(g)))}`, share: d.crag ? pillarLeft(g.s, d.crag) / pillarUnits(d.crag) : 1 - deep / TUNE.dig.deepest };
}
/** What is wrong with it, in a few words, or ''. */
const wrong = (t: Thing): string => harmOf(t) >= WEAR.slow ? `${condition(t)}, ${percent(1 - harmOf(t))}` : dustOf(t) > WEAR.dustTop + 0.02 && isBuilding(t) ? cover(t) : '';
const aboard = (r: RoverState): string => `${wrong(r) ? wrong(r) + '. ' : ''}${total(r.cargo)} units aboard${vehicleOf(r).air ? `, tank ${round(airOf(r) * 100)}%` : ''}`;

type Note = { at: Point; up: number; name: string; text: string; bad?: boolean; item?: ItemKind; share?: number; progress?: number };
/** What the thin line in the world points at: whatever the large button would act on. */
function noteworthy(g: Game): Note | null {
  const s = g.s, p = me(g), t = g.target;
  if (g.cutscene) return null;
  const bed = sickbed(g), o = s.body!;
  if (bed) return { at: p, up: 3, name: o.sick ? 'Curing radiation sickness' : 'Treatment', text: canWork(g, bed) ? `${clock(Math.ceil(o.treat!))} left. Goes on while the game is closed` : 'Waiting for power', bad: !canWork(g, bed), progress: 1 - o.treat! / o.whole! };
  if (g.sweep) { const o = about(g.sweep); return { at: o.at, up: 3, name: o.name, text: 'Brushing off the sand. Stay close', progress: 1 - dustOf(g.sweep) }; }
  if (g.study) { const o = placeAt(g.study.id); return { at: o, up: 3, name: o.name, text: o.verb === 'Listen' ? 'Listening. Stay close' : o.verb === 'Wake' ? 'Something is happening. Stay close' : 'Looking closely. Stay close', progress: 1 - g.study.left / o.seconds }; }
  if (g.prying) { const o = cacheOf(g, g.prying.id)!; return { at: o, up: 3, name: o.name, text: 'Opening it. Stay close', progress: 1 - g.prying.left / DROP.pry }; }
  const mark = cannonMark(g) ?? aimedAt(g), bout = g.arms.bout, left = bout ? `${dronesLeft(g)} of ${PRACTICE.drones} left, ${clock(Math.ceil(PRACTICE.seconds - bout.t))}` : '';
  const beast = mark?.kind === 'alien' ? g.wild.all.find(a => a.id === mark.id) : undefined;
  if (mark && (beast || mark.kind === 'nest')) {
    const home = beast ? undefined : nests.find(n => g.wild.nests.get(n.id) === mark), no = mark.armour === 'brood' ? 'Destroy the three nests around it first' : mark.armour && !g.cannon.out ? 'Only a rover’s cannon gets through' : '';
    return { at: mark, up: mark.up + (beast ? mark.r : mark.r + 0.2) + 0.5, name: beast ? statsOf(beast).name : home ? NESTS[home.kind].name : 'Nest', text: no || `${round(distance(p, mark))} m away`, bad: !!no, progress: mark.health / mark.whole };
  }
  if (mark) return { at: mark, up: mark.up + 0.9, name: mark.kind === 'target' ? 'Target' : 'Practice drone', text: `${round(distance(p, mark))} m away. ${left}`, progress: mark.health / mark.whole };
  if (bout && !g.use) return { at: p, up: 3, name: 'Target practice', text: g.arms.out ? left : `${left}. Take out your weapon` };
  if (g.placing) return { at: g.placing, up: BLD[g.placing.kind].height + 1, name: BLD[g.placing.kind].name, text: g.placing.problem || 'Clear to build', bad: !!g.placing.problem };
  if (g.paving) return roadNote(g);
  if (g.walling) return wallNote(g);
  if (g.cabling) {
    const c = g.cabling, at = c.to === null ? null : placeOf(s, c.to);
    return { at: at ?? p, up: at ? 4 : 3, name: c.to === null ? 'Cable' : c.to === 0 ? 'Ship' : BLD[s.buildings.find(b => b.id === c.to)!.kind].name, text: c.problem || (c.from === null ? 'Start here' : c.joined ? 'Already connected' : `Takes ${c.pieces} cable`), bad: !!c.problem };
  }
  if (g.use?.kind === 'place') { const o = placeAt(g.use.place), no = studyProblem(g, o); return { at: o, up: 3, name: o.name, text: no || o.note, bad: !!no }; }
  if (g.use?.kind === 'cache') { const o = cacheOf(g, g.use.cache); return o && { at: o, up: 3, name: o.name, text: isOpened(g, o.id) ? `Still inside: ${supplyWords(suppliesIn(g, o.id))}` : o.note }; }
  if (g.use?.kind === 'loot') { const o = lootNear(g, p, 9); if (o) return { at: o, up: 1.6, name: 'Remains', text: bagFull(g) ? s.inRover ? 'The rover is full' : 'Your backpack is full' : [o.organics && `${o.organics} organics`, o.iridium && `${o.iridium} iridium`].filter(Boolean).join(', '), item: 'organics', bad: bagFull(g) }; }
  if (g.use?.kind === 'lab') return { at: p, up: 3, name: LABS[g.use.lab].name, text: `Ready for the ${BLD[LABS[g.use.lab].at].name.toLowerCase()}. Takes ${span(LABS[g.use.lab].seconds)}` };
  if (g.use?.kind === 'zero') return { at: p, up: 4, name: 'Horizon Zero', text: 'A log is still playing' };
  if (g.use?.kind === 'ship') return { at: p, up: 4, name: 'The ship', text: `${total(s.stores)} units in the hold. Walk up the ramp to go inside` };
  if (g.use?.kind === 'aboard') {
    const o = shipStation(g.ship.heading, s), text = { helm: alarmOn(g) ? 'The alarm is sounding' : 'Base alarm, power and time', suit: `Your suit has ${round(s.oxygen * 100)}% air`, hold: `${total(s.stores)} units`, bunk: sleepProblem(g) || 'Sleep until sunrise' };
    return o && { at: offShip(g.ship.heading, o), up: 4.4, name: o.name, text: text[o.id] };
  }
  if (g.use?.kind === 'crew') { const who = g.use.who, one = crewOf(g).find(o => o.who === who); return one ? { at: one, up: 2.3, name: `${nameOf(one)}, ${tradeOf(one).trade.toLowerCase()}`, text: doingOf(g, one)?.task.text ?? '', bad: !!trouble(g, one) } : null; }
  if (g.use?.kind === 'rover') return { at: s.rover!, up: 3, name: vehicleOf(s.rover!).name, text: aboard(s.rover!) };
  if (g.use?.kind === 'wall') {
    const w = wallById(s, g.use.wall), wants = w && wallWants(w);
    if (!w) return null;
    const spot = { at: onWall(w, p), up: w.built < 1 ? 2 : wallHigh(w) + 0.3, name: wallName(w) }, left = clock(Math.ceil(wallLeft(g, w)));
    return wants ? { ...spot, text: w.built < 1 ? 'Marked out. Bring the materials here' : `Bring the materials for a ${wallName(w, levelOf(w) + 1).toLowerCase()}`, progress: total(w.fed!) / Object.values(wants).reduce((n, c) => n + c, 0) }
      : w.built < 1 ? { ...spot, text: `Building, ${left} left`, progress: w.built } : w.improving !== undefined ? { ...spot, text: `Raising it, ${left} left`, progress: wallShare(w) } : w.mending !== undefined ? { ...spot, text: `Being repaired, ${clock(Math.ceil(w.mending / mendPace(g, w)))} left`, progress: 1 - harmOf(w) } : { ...spot, text: wrong(w) || `Level ${levelOf(w)}`, bad: broken(w) };
  }
  if (g.use?.building !== undefined) {
    const b = buildingById(s, g.use.building)!, work = workOf(g, b), station = planOf(b)?.stations.find(o => o.id === g.use!.station);
    const spot = station ? { at: fromPlan(b, station), up: 2.4, name: station.name } : { at: b, up: BLD[b.kind].height, name: BLD[b.kind].name };
    if (isSite(b)) return { ...spot, up: 3, text: 'Marked out. Bring the materials here', progress: total(b.fed!) / Object.values(BLD[b.kind].cost).reduce((n, c) => n + c, 0) };
    if (station && isChest(station.id)) return { ...spot, text: `${total(chestOf(b, station.id))} of ${TUNE.chestSize} units` };
    return { ...spot, text: work.problem || (work.making ? `${work.making.name}, ${clock(Math.ceil(work.left))} left` : isMachine(b.kind) ? `${b.kind === 'rig' ? 'Digging' : b.kind === 'quarry' ? 'Cutting' : 'Gathering'} ${RES[seamOf(b)!.kind].name.toLowerCase()}, ${inBin(b)} of ${binSize(b)} in the ${binName(b.kind)}` : wrong(b) || (isPost(b.kind) && b.built >= 1 ? postText(g, b) : 'Online')), bad: !!work.problem || broken(b), progress: work.job ? work.share : isMachine(b.kind) ? binShare(b) : undefined };
  }
  if (g.dig && (g.dig.crag || g.mining || g.speed < 1)) return digNote(g, g.dig);
  if (t) return { at: t, up: 1.6, name: RES[t.kind].name + (t.mine !== undefined ? ' vein' : ' deposit'), item: t.kind, ...digging(g, t), bad: !canMine(g), share: t.amount / t.full };
  const seam = nearestSeam(g, p, 9);
  if (seam) return { at: seam, up: 3.4, name: `${RES[seam.kind].name}, deep down`, text: `${leftIn(s, seam)} units. ${rigLevelFor(seam.kind) > 1 ? `Needs a level ${rigLevelFor(seam.kind)} mining rig` : 'Build a mining rig here'}`, item: seam.kind };
  const vent = nearestSeam(g, p, 5, 'collector') ?? nearestSeam(g, p, 5, 'well');
  if (vent) return { at: vent, up: 1.5, name: vent.kind === 'water' ? 'Frozen spring' : 'Warm vent', text: vent.kind === 'water' ? 'Ice keeps forming here. A water collector can melt it' : 'Something lives here. A collector can gather it', item: vent.kind };
  const site = s.buildings.filter(b => b.built < 1 && distance(b, p) < 14).sort((a, b) => distance(a, p) - distance(b, p))[0];
  if (site) return { at: site, up: BLD[site.kind].height, name: BLD[site.kind].name, text: `Building, ${clock(Math.ceil(buildLeft(g, site)))} left`, progress: site.built };
  const strange = PLACES.find(o => distance(o, p) < o.r + 3);
  if (strange) return { at: strange, up: 3, name: means(g, strange) ? strange.name : 'Something strange', text: isStudied(g, strange.id) ? 'You can read about it again under Missions' : means(g, strange) ? s.inRover ? 'Get out to take a closer look' : 'Come closer' : 'You do not know what you are looking at. Not yet' };
  const lost = cacheNear(g, p, 4);
  if (lost) return { at: lost, up: 3, name: lost.name, text: isOpened(g, lost.id) ? 'Empty' : s.inRover ? 'Get out to open it' : lost.note };
  if (g.canBoard && s.rover) return { at: s.rover, up: 3.4, name: vehicleOf(s.rover).name, text: `${round(s.rover.charge * 100)}% charge, ${aboard(s.rover)}` };
  return null;
}

/** On the small screens the words of the objective are folded away. A tap opens and closes them. */
el('goal').classList.add('brief');
el('goal').onclick = () => el('goal').classList.toggle('brief');

/** Time to run to the ship and sound the alarm: the marker shows the way there. */
const warned = (g: Game): boolean => { const e = eventNow(g); return !!e && !!KINDS[e.kind]?.shelter && crewOf(g).length > 0 && !alarmOn(g) && !mineAt(me(g)) && !isAboard(g); };
let warnKey = '', pipped = 0;
/** The panel for whatever comes over the base, with the time that is left. */
function showWarning(g: Game): void {
  const e = g.cutscene ? null : eventNow(g), box = el('warning'), words = e && KINDS[e.kind]?.words(g, e), left = e?.left == null ? null : Math.ceil(e.left);
  show(box, !!words);
  el('hud').classList.toggle('storm', !!words?.grave);
  if (!e || !words) { warnKey = ''; return; }
  const key = e.kind + e.stage;
  if (key !== warnKey) { warnKey = key; pipped = 0; box.classList.remove('fresh'); void box.offsetWidth; box.classList.add('fresh'); }
  box.classList.toggle('grave', words.grave);
  const [title, text] = box.children[1].children;
  write(title, words.title);
  write(text, words.text);
  write(box.children[2], left === null ? '' : clock(left));
  box.style.setProperty('--share', (1 - e.share).toFixed(3));
  // The last ten seconds are counted out loud, and every full minute before that.
  if (e.stage === 'warn' && left !== null && left !== pipped && left > 0 && (left <= 10 || left % 60 === 0)) { pipped = left; play('pip'); }
}

let marked: ItemKind | undefined; // whose symbol the callout shows
let before: { x: number; z: number; played: number } | null = null, speed = 0, goalKey = '', wasInside = false;
export function showHud(g: Game, d: number): void {
  if (radioLeft > 0 && slide) el('radio').querySelector('span')!.style.transform = `translateX(${-clamp(((spoken += d) - HOLD) * PACE, 0, slide).toFixed(1)}px)`;
  if (radioLeft > 0 && (radioLeft -= d) <= 0) show(el('radio'), false);
  if (toastLeft > 0 && (toastLeft -= d) <= 0) show(el('toast'), false);
  el('fade').style.opacity = g.cutscene?.kind === 'blackout' ? '1' : '0';
  moveHands();

  const goal = g.cutscene || g.paving || g.walling ? null : warned(g) ? LANDER : goalOf(g), marker = el('marker'), note = noteworthy(g), callout = el('callout');
  marker.style.visibility = goal && !(note && distance(note.at, goal) < 2) ? '' : 'hidden';
  if (goal) {
    const at = onScreen(goal, 4), x = clamp(at.ahead ? at.x : -at.x, -0.86, 0.86), y = clamp(at.ahead ? at.y : -1, -0.45, 0.55);
    const put = clearOf('marker', (x + 1) / 2 * innerWidth, (1 - y) / 2 * innerHeight); // never over the words in the corners
    if (!put) marker.style.visibility = 'hidden';
    else marker.style.transform = `translate(${put.x.toFixed(1)}px, ${put.y.toFixed(1)}px) translate(-50%, -100%)`;
  }
  show(callout, !!note);
  if (note) {
    const at = onScreen(note.at, note.up), put = clearOf('callout', (at.x + 1) / 2 * innerWidth, (1 - at.y) / 2 * innerHeight);
    callout.style.visibility = put ? '' : 'hidden';
    if (put) callout.style.transform = `translate(${put.x.toFixed(1)}px, ${put.y.toFixed(1)}px)`;
  }

  if (note?.progress !== undefined) (callout.children[1].children[2] as HTMLElement).style.backgroundSize = `${(clamp(note.progress, 0, 1) * 100).toFixed(1)}% 100%`;

  // Stamina is a line at the commander's feet, and only there while it is not full.
  const breath = el('breath'), runs = g.breath < 1 && !g.cutscene && !g.s.inRover;
  show(breath, runs);
  if (runs) {
    const at = onScreen(g.s, -0.25);
    breath.style.transform = `translate(${((at.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - at.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, 8px)`;
    breath.style.setProperty('--share', g.breath.toFixed(3));
    breath.classList.toggle('low', g.winded);
  }

  if ((wait -= d) > 0) return; // the rest only needs a few updates a second
  wait = 0.12;
  const aboard = isAboard(g), room = inside(g) ?? (aboard ? 'ship' : null), below = mineAt(me(g));
  if (el('hud').classList.toggle('indoors', !!room) !== wasInside) wasInside = !!room;
  const s = g.s, p = me(g), load = total(bag(g)), size = bagSize(g), text = el('goal').children;
  const all = atBase(g);
  COUNTED.forEach((k, i) => {
    const e = el('stores').children[i];
    write(e.children[1], String(all[k]));
    if (isRare(k)) show(e, s.mined[k] + all[k] > 0); // the rare ones take up room only once you have some
  });

  // The goal, with one thin bar for each thing it still needs.
  const aim = aimNow(g), { progress, missing: unknown } = aim, key = aim.key + progress + unknown;
  if (key !== goalKey) {
    goalKey = key;
    const needs = progress.split(', ').map(n => /^(.+) (\d+)\/(\d+)$/.exec(n));
    write(text[0], aim.label);
    write(text[1], aim.title);
    text[2].innerHTML = '<span class="words"></span><span></span>';
    write(text[2].children[0], aim.text + ' ');
    write(text[2].children[1], (progress && !needs[0] ? ` ${progress}.` : '') + (unknown ? ` No ${RES[unknown].name.toLowerCase()} found nearby. Use Scan to look for it.` : ''));
    text[3].innerHTML = needs.map(n => {
      const k = n && ITEMS.find(k => RES[k].name === n[1]);
      return n && `<div style="--mineral:${k ? LOOK.mineral[k] : 'var(--text)'};--share:${+n[2] / +n[3]}">${k ? symbol(k) : ''}<span>${n[1]}</span><b>${n[2]}<small>/${n[3]}</small></b><i></i></div>`;
    }).join('');
  }
  if (goal) write(marker.children[1], round(distance(goal, p)) + ' m');
  if (note) {
    write(callout.children[1].children[0], note.name);
    write(callout.children[1].children[1], note.text);
    if (note.item !== marked) { marked = note.item; callout.children[1].children[3].innerHTML = marked ? symbol(marked) : ''; callout.classList.toggle('ore', !!marked); }
    callout.classList.toggle('bad', !!note.bad);
    callout.classList.toggle('busy', note.progress !== undefined);
  }

  showWarning(g);

  // Vitals.
  const breathing = g.refilling || sheltered(g), low = s.oxygen < 0.3, air = el('air').children;
  (air[0].children[2] as SVGElement).style.strokeDashoffset = String(100 - s.oxygen * 100);
  write(air[1], String(round(s.oxygen * 100)));
  write(air[3], g.refilling ? 'Filling' : breathing ? 'Suit resting' : `${clock(s.oxygen * suitAir(g))} left`);
  el('air').classList.toggle('low', low);
  const o = s.body!, body = el('body').children, arcs = el('arcs').children, weak = o.health < 0.3, hot = o.dose >= BODY.high, more = g.exposed > 0.0008 && g.exposed > o.dose / BODY.fades;
  write(body[0].children[1], String(Math.ceil(o.health * 100)));
  write(body[1].children[1], (more ? '↑' : '') + round(o.dose * 100));
  (arcs[1] as SVGElement).style.strokeDashoffset = String(100 - round(o.health * 100));
  (arcs[4] as SVGElement).style.strokeDashoffset = String(100 - round(o.dose * 100));
  for (const e of [body[0], arcs[1]]) e.classList.toggle('low', weak);
  for (const e of [body[1], arcs[4]]) e.classList.toggle('low', hot);
  const word = g.cutscene || inTreatment(g) ? '' : g.harm === 'air' ? 'No air. Your health is falling' : g.harm === 'heat' ? 'Burning. Step away from the lava' : hot && !o.sick ? `Radiation sickness in ${clock(Math.ceil((sickAfter(s) - o.over) / (o.dose >= 0.999 ? 2 : 1)))}` : o.sick ? inside(g)?.kind === 'medical' ? 'Radiation sickness. Lie down in the bed' : s.buildings.some(b => b.kind === 'medical' && b.built >= 1) ? 'Radiation sickness. Go to the medical center' : 'Radiation sickness. Build a medical center' : '';
  show(el('bodyNote'), !!word);
  write(el('bodyNote'), word);
  el('hud').classList.toggle('danger', (low && !breathing) || weak || hot || !!g.harm);
  const bars = el('bars').children;
  [[s.oxygen, low && !breathing], [o.health, weak], [o.dose, hot]].forEach(([share, bad], i) => {
    const bar = bars[i] as HTMLElement, text = (i === 2 && more ? '↑' : '') + round(+share * 100) + '%';
    const figure = bar.lastElementChild!;
    if (figure.textContent !== text) { write(figure, text); bar.style.setProperty('--share', (+share).toFixed(2)); }
    bar.classList.toggle('low', !!bad);
  });
  const grid = gridOf(g, 0);
  line(0, [[grid.stored / grid.size, 'var(--text)']], small() ? `${round(grid.stored)} kWh${grid.net < 0 ? '↓' : ''}` : `${round(grid.stored)} kWh  ${grid.net >= 0 ? '+' : '−'}${round(abs(grid.net))} kW`, grid.level === 2 || grid.stored < grid.size * 0.1);
  line(1, ITEMS.map(k => [bag(g)[k] / size, LOOK.mineral[k]]), `${load}/${size}`, load >= size);
  show(el('lines').children[2], !!s.rover);
  if (s.rover) write(el('lines').children[2].children[0], { light: 'Light', heavy: 'Rover', digger: 'Digger' }[kindOf(s.rover)]);
  if (s.rover) line(2, [[s.rover.charge, 'var(--text)']], round(s.rover.charge * 100) + '%', s.rover.charge < 0.2);

  const people = crewOf(g), short = shortOf(g), idle = people.filter(o => !o.order).length;
  show(el('lines').children[3], people.length > 0);
  if (people.length) line(3, [[Math.min(...people.flatMap(o => [o.food, o.water])), 'var(--text)']], short || (small() ? `${people.length}` : idle ? `${idle} without orders` : `${people.length} with orders`), !!short);

  // Time and place.
  const part = s.time / DAY % 1, hours = (6 + part * 24) % 24, day = part < 0.5;
  if (before && s.played > before.played) speed = distance(p, before) / (s.played - before.played);
  if (speed > 60) speed = 0; // carried home, not running
  before = { x: p.x, z: p.z, played: s.played };
  const values = [`${pad(floor(hours))}:${pad(floor(hours % 1 * 60))}`, clock((day ? 0.5 - part : 1 - part) * DAY), round(sunShare(s) * 100) + '%',
    `${pad(round(abs(p.z)), 3)} ${p.z > 0 ? 'S' : 'N'} ${pad(round(abs(p.x)), 3)} ${p.x < 0 ? 'W' : 'E'}`, round(distance(p, LANDER)) + ' m', speed.toFixed(1) + ' m/s'];
  if (below) { values[3] = below.name; values[4] = round(-groundAt(p.x, p.z)) + ' m down'; }
  values.forEach((v, i) => write(el('place').children[i].children[1], v));
  write(el('place').children[1].children[0], day ? 'Sunset in' : 'Sunrise in');
  write(el('rank'), `Level ${rankOf(s).level}, sol ${sol(s)}`);
  el('commander').classList.toggle('points', pointsLeft(s) > 0);
  const facing = bearing();
  el('hud').classList.toggle('named', !!room || !!below); // the small screens only say where you are when it has a name
  write(el('bearing').children[0], room === 'ship' ? 'The ship' : room ? BLD[room.kind].name : below ? below.name : `${pad(facing, 3)}° ${wayName(facing)}`);
  write(el('bearing').children[1], room ? 'Inside' : `${reach()} m`);

  const lying = inTreatment(g), free = !g.cutscene && !lying && !g.placing && !g.cabling && !g.paving && !g.walling && !room;
  const big = hasCannon(g), blasts = big && g.cannon.out, gun = g.arms.out, spare = primaryOf(g) ?? sidearmOf(g), shown = gun ?? spare;
  show(el('scan'), free);
  if (free) label('scan', gun || blasts ? 'Put away' : 'Scan');
  show(el('arms'), free && (s.inRover ? big : !!shown));
  if (big) {
    const n = shotsLeft(g), arms = el('arms');
    arms.dataset.is = 'cannon';
    write(arms, String(n));
    arms.classList.toggle('out', blasts);
    arms.classList.toggle('low', n <= 5);
  } else if (shown) {
    const n = loadedIn(g, shown), arms = el('arms');
    arms.dataset.is = shown;
    write(arms, g.arms.reload ? 'Loading' : `${n}/${WEAPONS[shown].holds}`);
    arms.classList.toggle('out', !!gun);
    arms.classList.toggle('low', n <= WEAPONS[shown].holds * 0.2 && !g.arms.reload);
  }
  (el('scan') as HTMLButtonElement).disabled = !gun && !blasts && !!g.pulse && g.pulse.t < TUNE.scan.rest;

  // Buttons. The large one shows how much of the deposit is left.
  if (g.cutscene) for (const id of ['action', 'second', 'third']) label(id, '');
  else if (g.placing) { label('action', 'Place'); label('second', 'Cancel'); label('third', g.s.roads.length && !isMachine(g.placing.kind) && !isPost(g.placing.kind) ? 'Turn' : ''); }
  else if (g.cabling) { label('action', g.cabling.from !== null && g.cabling.joined ? 'Take up' : 'Connect'); label('second', 'Cancel'); label('third', ''); }
  else if (blasts) { label('action', 'Fire'); label('second', 'Exit'); label('third', ''); }
  else if (gun) { label('action', 'Fire'); label('second', offersAir(g) ? 'Fill air' : g.canBoard ? 'Drive' : ''); label('third', 'Reload'); }
  else if (lying) { label('action', ''); label('second', 'Get up'); label('third', ''); }
  else {
    label('action', g.sleep ? 'Wake up' : g.study || g.prying ? '' : g.use ? (g.use.kind === 'zero' ? 'Listen' : g.use.kind === 'place' ? placeAt(g.use.place).verb : g.use.kind === 'loot' ? 'Collect' : g.use.kind === 'lab' ? 'Hand in' : g.use.kind === 'crew' ? 'Talk' : g.use.station === 'bunk' ? 'Sleep' : g.use.station === 'suit' ? 'Fill air' : 'Open') : g.dig ? 'Dig' : g.target ? 'Mine' : '');
    label('second', g.sleep ? '' : s.inRover ? g.canPark ? 'Park' : 'Exit' : offersAir(g) ? 'Fill air' : g.canBoard ? 'Drive' : '');
    label('third', s.inRover || below || aboard ? '' : 'Build');
  }
  el('action').style.setProperty('--share', String(blasts ? 1 - min(1, g.cannon.rest / 1.6) : gun ? g.arms.reload ? 1 - g.arms.reload / WEAPONS[gun].reload : loadedIn(g, gun) / WEAPONS[gun].holds : note?.share ?? 1));
  el('action').classList.toggle('off', blasts ? !shotsLeft(g) : gun ? !!g.arms.reload || !loadedIn(g, gun) : !!note?.bad);
  if (!room) drawRadar(g);
  measure();
}
/** Refresh everything on the next frame. */
export const refreshHud = () => { wait = 0; };
