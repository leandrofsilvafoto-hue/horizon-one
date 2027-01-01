// The rules. Called with a fixed time step, never touches the screen, so tests can play the whole story.
import { BLD, CORPS, GAIN, HOUR, ITEMS, RES, TUNE, WEAPON_IDS, ZERO, isPost, type BuildingKind } from './data.ts';
import { atHand, carriers, fullText, useUp } from './hands.ts';
import { activeJob, isUpgrade, makesAt, making, readyJobs, runJobs } from './jobs.ts';
import { lookOut } from './finding.ts';
import { center, runUpgrades } from './levels.ts';
import { cragsLeft } from './crags.ts';
import { blocksRamp, keepAboard, offShip, shipStation, toDoor, toRamp } from './aboard.ts';
import { clockAt, isRested, lieDown, sleepLength, sleepProblem } from './sleep.ts';
import { angleBetween, clamp, distance, lerp, near as seenFrom, strideAt, turn, wrap, type Point } from './maths.ts';
import { atMouth, goingIn, isBelow, keepInTunnels, keepOutOfMouth, mineAt, nearMouth } from './mines.ts';
import { groundAt, roughness } from './planet.ts';
import { FOOT, bayOf, blocksDoor, fromPlan, keepOut, planOf, roomAt, stationAt, toPlan } from './plans.ts';
import { ROAD, bareGround, footsMeet, layRoad, nearestRoad, pieceTo, roadAt, roadPoint, roadProblem, roadSpots, siteNear, snapRoad, takeRoad, toFoot } from './roads.ts';
import { crewOf, meetCrew, personNear, restCrew, runPeople, shortOf } from './people.ts';
import { endPractice, putAway, runArms, takeWeapon } from './weapons.ts';
import { berth, movePort, portShip } from './port.ts';
import { fieldAt, fields, lava, toLava } from './vents.ts';
import { inBin, isFree, isMachine, spotsFor, type Machine, nearestSeam, rigBusy, runRigs, seams } from './underground.ts';
import { buildingById, cableBetween, cableLength, cablePieces, cablesOf, gridOf, hasSwitch, isPowered, placeOf, runPower } from './power.ts';
import { SHIP, isSite, levelOf, newBuilding, siteNeeds, stock, type Building, type MakeId, type RoverState, type State, type Wall } from './state.ts';
import {
  LANDER, airHere, inside, isAboard, atShip, bag, bagFull, bagSize, canMine, chargerFor, digProblem, findBuilding, hasOre, landingSite,
  airRover, drillReach, drills, handTool, me, others, buildPace, radiusOf, roverRange, rovers, sheltered, suitAir, sunShare, total, unitTime, type Game, type SoundName,
} from './game.ts';
import { lootNear, runWild, takeLoot } from './aliens.ts';
import { runCannon } from './cannon.ts';
import { runResupply } from './resupply.ts';
import { postWorks, runPosts } from './defenses.ts';
import { keepOffWalls, layWall, makeGate, moveGates, nearestWall, planWall, runWalls, snapWall, takeWall, underWay, wallsOf } from './walls.ts';
import { BODY, bodyOf, inTreatment, leaveBed, isSick, vigour, recover, runBody, runTreatment, sickbed } from './body.ts';
import { CREW_FILM, FILM, SHIP_REACH } from './flight.ts';
import { afterAway, alarmOn, eventNow, runCalendar } from './calendar.ts';
import { falling, runFalling } from './falling.ts';
import { covered, flareAt, runStorms, windPace } from './storms.ts';
import { less, more } from './bonus.ts';
import { runSkills, startSkills } from './deeds.ts';
import { has } from './skills.ts';
import { dig, digAhead, inPit } from './digging.ts';
import { TO_PIT } from './pillars.ts';
import { airOf, kindOf, vehicleOf } from './vehicles.ts';
import { about, broken, crash, fitness, runSweep, runWear, things, wearDown } from './wear.ts';
import { handIn, labHere, labsBusy, placeNear, runLabs, runStudy, solidAt, startStudy, studyHere, PLACES } from './places.ts';
import { cacheHere, cacheNear, cacheOf, openCache, runPrying, solidNear } from './salvage.ts';
import { gearName, gotGear, isGear } from './gear.ts';
import { aimNow, isAt, runMissions } from './missions.ts';
import { RADIO, STEPS, currentStep, stepNumber } from './story.ts';

export const TICK = 1 / 60; // seconds
const { sin, cos, min, max, hypot, atan2, random } = Math;

const toast = (g: Game, text: string, time?: number) => g.events.push({ type: 'toast', text, time });
const radio = (g: Game, text: string) => g.events.push({ type: 'radio', text });
const sound = (g: Game, name: SoundName) => g.events.push({ type: 'sound', name });
const save = (g: Game) => g.events.push({ type: 'save' });

/** Call once after makeGame: plays the landing, or picks up where the save left off. */
export function begin(g: Game): void {
  startSkills(g);
  if (!g.s.savedAt) g.cutscene = { kind: 'landing', t: 0, length: FILM.end };
  else if (g.s.step === 'crew' && !g.s.crew) crewDown(g);
  else radio(g, RADIO.back(aimNow(g).title));
  runPower(g, 0, sunShare(g.s), working(g));
}

export function tick(g: Game): void {
  g.s.played += TICK;
  if (g.cutscene) return stepCutscene(g, TICK);
  if (g.sleep) return sleepOn(g);
  g.s.time += TICK;
  if (inTreatment(g)) { g.input = { x: 0, z: 0, mine: false }; liesIn(g); }
  moveRamp(g, TICK);
  if (g.s.inRover) drive(g, TICK); else walk(g, TICK);
  live(g, TICK);
  if (g.cutscene) return; // blacked out
  goRound(g);
  park(g, TICK);
  movePort(g, TICK);
  moveGates(g, TICK);
  runPosts(g, TICK);
  lookOut(g, TICK);
  if (g.pulse) g.pulse.t += TICK;
  lookAround(g);
  runArms(g, TICK, g.input.mine);
  runCannon(g, TICK, g.input.mine);
  runWild(g, TICK);
  mine(g, TICK);
  runSweep(g, TICK);
  runStudy(g, TICK);
  runPrying(g, TICK);
  runBase(g, TICK);
  if (g.placing) movePlacing(g);
  if (g.cabling) moveCable(g);
  story(g);
  runMissions(g);
  runSkills(g, TICK);
  if ((g.saveTimer += TICK) > TUNE.autosaveEvery) { g.saveTimer = 0; save(g); }
}

/** Only the base: for keeping work going while the player reads a building's menu. Air and movement stand still. */
export function tickBase(g: Game): void {
  if (g.cutscene || g.sleep) return;
  g.s.played += TICK;
  g.s.time += TICK;
  runBase(g, TICK);
  if ((flareAt(g.s) || falling(g)) && !covered(g)) live(g, TICK); // a plan does not keep a storm off
}

/** Is there work that time alone moves forward? */
const busy = (g: Game) => g.s.buildings.some(b => (b.built < 1 && !isSite(b)) || activeJob(b) || b.improving !== undefined || rigBusy(g, b)) || wallsOf(g.s).some(underWay) || inTreatment(g) || !!g.s.resupply || things(g).some(t => t.mending !== undefined) || crewOf(g).some(p => p.order) || labsBusy(g);
/** Let the base work on for the time the game was closed: building, making, digging and power, and the crew with their orders for as long as they have food and water. The commander uses no air. Returns what got done, in words for the player, or ''. */
export function catchUp(g: Game, seconds: number): string {
  const s = g.s, time = min(seconds, TUNE.awayMost);
  if (!(time > 5) || g.cutscene) return '';
  const events = g.events, was = new Map(s.buildings.map(b => [b.id, { built: b.built, level: levelOf(b) }])), made = { ...s.made }, gear = Object.keys(s.upgrades).length + rovers(s).length, bins = s.buildings.reduce((n, b) => n + inBin(b), 0), worked = busy(g), called = s.called, resupplied = !!s.resupply, brought = g.brought, lay = inTreatment(g), lab = labsBusy(g);
  g.events = [];
  if (alarmOn(g) && !eventNow(g)) delete s.big!.alarm; // somebody forgot to turn it off
  g.away = true;
  g.sleep = null; // the night went by without a dream
  // Long enough steps to be quick, short enough to follow the sun.
  if (!inTreatment(g)) recover(g, time);
  for (let left = time, step = clamp(time / 20000, 5, 15); left > 0; left -= step) {
    const d = min(step, left);
    s.time += d;
    runBase(g, d, true);
  }
  g.events = events;
  g.away = false;
  afterAway(g);
  if (!worked) return '';
  const grown = s.buildings.filter(b => b.built >= 1 && was.get(b.id)!.built < 1).map(b => `the ${BLD[b.kind].name.toLowerCase()} was finished`), better = s.buildings.filter(b => levelOf(b) > was.get(b.id)!.level).map(b => `the ${BLD[b.kind].name.toLowerCase()} reached level ${levelOf(b)}`);
  const goods = ITEMS.filter(k => s.made[k] > made[k]).map(k => `${s.made[k] - made[k]} ${RES[k].name.toLowerCase()}`), dug = s.buildings.reduce((n, b) => n + inBin(b), 0) - bins;
  const all = [...grown, ...better, ...(Object.keys(s.upgrades).length + rovers(s).length > gear ? ['new equipment is ready'] : []), ...(s.called && !called ? ['your crew answered'] : []), ...(resupplied && !s.resupply ? ['new crew landed'] : []), ...(lay && !inTreatment(g) ? ['your treatment was finished'] : []), ...(lab && !labsBusy(g) ? ['the samples were examined'] : []), ...(goods.length ? [`${goods.join(', ')} ready to collect`] : []), ...(dug > 0 ? [`${dug} units wait in the bins`] : []), ...(g.brought > brought ? [`your crew moved ${g.brought - brought} units`] : [])], short = shortOf(g);
  return `Welcome back, Commander. You were away for ${longTime(time)}. ${all.length ? `Meanwhile ${all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0]}.` : 'The work goes on, and nothing is finished yet.'}${short ? ` Your crew need you: ${short}.` : ''}`;
}
const longTime = (seconds: number) => { const m = Math.round(seconds / 60), h = Math.floor(m / 60); return h >= 48 ? `${Math.floor(h / 24)} days` : h ? `${h} h ${m % 60} min` : m > 1 ? `${m} minutes` : 'a minute'; };

/** Move on once a step is done, past any later ones that already are. */
function story(g: Game): void {
  if (!currentStep(g.s).done(g)) return;
  let i = stepNumber(g.s);
  while (i < STEPS.length - 1 && STEPS[i].done(g)) i++;
  g.s.step = STEPS[i].id;
  if (STEPS[i].radio) radio(g, STEPS[i].radio!);
  save(g);
  if (g.s.step === 'crew') crewDown(g);
}

/* ---------- Moving ---------- */

/** Over the line where the map joins up: the same place, with its number from the other side. */
function goRound(g: Game): void {
  if (isBelow(g.s)) return;
  const p = me(g), dx = wrap(p.x) - p.x, dz = wrap(p.z) - p.z;
  if (!dx && !dz) return;
  p.x += dx; p.z += dz;
  g.s.x = p.x; g.s.z = p.z;
  g.events.push({ type: 'round', dx, dz });
}

function drive(g: Game, d: number): void {
  breathe(g, d, false);
  const r = g.s.rover!, { x, z } = g.input, push = min(1, hypot(x, z)), heading = atan2(x, z);
  const v = vehicleOf(r), top = (r.charge > 0 && !broken(r) ? v.speed * fitness(r) : TUNE.roverFlatBattery) * CORPS[g.s.corp].speed;
  if (push > 0.08) {
    const off = angleBetween(r.heading, heading);
    // The wheel takes a moment to come round, and the last bit of speed takes longest to gain.
    g.steering = lerp(g.steering, clamp(off * 1.6, -1, 1) * v.turn * min(1, 0.4 + g.speed / 5), min(1, d * 6));
    const wanted = top * push * max(0.25, cos(off));
    g.speed += clamp(wanted - g.speed, -v.brake * d, v.pull * clamp(1.25 - g.speed / top, 0.15, 1) * d);
  } else { g.steering = lerp(g.steering, 0, min(1, d * 8)); g.speed = max(0, g.speed - v.brake * d); }
  r.heading += g.steering * d;
  g.pace.x = g.pace.z = 0;
  const before = { x: r.x, z: r.z }, sx = sin(r.heading), cz = cos(r.heading);
  const slope = (groundAt(r.x + sx * 2, r.z + cz * 2) - groundAt(r.x, r.z)) / 2, grip = clamp(1 - slope * 0.7, 0.25, 1.2);
  r.x += sx * g.speed * grip * d;
  r.z += cz * g.speed * grip * d;
  const along = (r.x - before.x) * sx + (r.z - before.z) * cz; // before anything stands in the way
  keepClear(g, r, v.wide);
  for (const o of others(g.s)) keepOffRover(o, r);
  // Something solid took the speed out of it.
  const lost = (along - (r.x - before.x) * sx - (r.z - before.z) * cz) / d;
  if (lost > g.speed * 0.5 && g.speed > 0) { crash(g, r, lost); g.speed = max(g.speed - lost, g.speed * 0.3, min(g.speed, 1.2)); } // enough is left to slide along it and get away
  const went = distance(r, before);
  wearDown(r, went, bareGround(g.s.buildings, g.s.roads, r));
  r.charge = max(0, r.charge - went / roverRange(g));
  g.wheel += went / 0.72;
  g.s.x = r.x; g.s.z = r.z;
  g.stride = 0;
  g.sweep = null;
  if (!sheltered(g) && (g.s.oxygen -= d / suitAir(g)) <= 0) blackout(g); // an open seat
}

/** Vehicles are long and narrow, so they are a few circles in a row. */
function keepOffRover(r: RoverState, p: Point): void {
  for (const k of vehicleOf(r).body) pushOut(p, { x: r.x + sin(r.heading) * k, z: r.z + cos(r.heading) * k }, vehicleOf(r).r);
}

/** Hook the suit up to the ship or an oxygen plant. It fills while the commander stays there. Returns why not, or ''. */
export function refill(g: Game): string {
  if (!airHere(g)) return 'Stand beside the ship, the heavy rover or an oxygen plant with power';
  if (g.s.oxygen > 0.995) return 'Your suit is full';
  g.refilling = true;
  sound(g, 'enter');
  return '';
}

/** Is there something solid here? For finding a way round things. The ramp counts, so nobody ends up in the ship by accident. */
export function blocked(g: Game, p: Point, radius: number, onFoot: boolean): boolean {
  const q = { x: p.x, z: p.z };
  keepClear(g, q, radius, true);
  for (const r of onFoot ? rovers(g.s) : others(g.s)) keepOffRover(r, q);
  return distance(p, q) > 1e-6 || (onFoot && blocksRamp(g.ship.heading, p, radius));
}

function walk(g: Game, d: number): void {
  const s = g.s, { x, z } = g.input, push = min(1, hypot(x, z)), heading = atan2(x, z), aims = g.arms.facing !== null;
  if (aims) s.heading = turn(s.heading, g.arms.facing!, min(1, d * 14));
  const goes = push > 0.08;
  breathe(g, d, push > 0.9 && !aims);
  g.speed = g.steering = 0;
  // Legs take a moment to get going and to stop, and to change direction.
  let wish = 0;
  if (goes) {
    const cabin = isAboard(g), run = g.running ? TUNE.run.pace * (has(s, 'sprint') ? 1.15 : 1) : 1, v = run * TUNE.walkSpeed * push * CORPS[s.corp].speed * (cabin || inside(g) ? TUNE.indoors : 1) * vigour(g) * windPace(g) * more(s, 'pace') * (aims ? 0.55 : 1);
    const slope = cabin ? 0 : groundAt(s.x + sin(heading), s.z + cos(heading)) - groundAt(s.x, s.z), k = clamp(1 - slope * 0.5, 0.3, 1.1);
    wish = v * k;
    if (!aims) s.heading = turn(s.heading, heading, min(1, d * 9));
  }
  const p = g.pace, dx = sin(heading) * wish - p.x, dz = cos(heading) * wish - p.z, off = hypot(dx, dz), change = min(1, (wish ? TUNE.legs.starts : TUNE.legs.stops) * d / (off || 1));
  p.x += dx * change; p.z += dz * change;
  const speed = hypot(p.x, p.z);
  s.x += p.x * d; s.z += p.z * d;
  g.stride = speed > 0.15 ? min(1, speed / TUNE.walkSpeed) : 0;
  if (g.stride) g.walked += speed * d / strideAt(speed) * 2 * Math.PI;
  if (!keepAboard(g.ship.heading, s, g.ramp >= 1)) {
    keepClear(g, s, 0.5);
    for (const r of rovers(s)) keepOffRover(r, s);
  }
  passage(g);
  const air = g.refilling ? airHere(g) : 0;
  if (air) {
    // From the rover's own tank only when nothing better is near.
    const from = air === TUNE.roverAir ? airRover(g) : null, got = min(d / air, 1 - s.oxygen);
    if (from) from.air = max(0, airOf(from) - got * suitAir(g) / vehicleOf(from).air);
    s.oxygen = min(1, s.oxygen + got + 1e-9);
    if (s.oxygen === 1) { g.refilling = false; toast(g, 'Suit full'); sound(g, 'online'); }
  } else {
    if (g.refilling) { g.refilling = false; toast(g, 'The air hose came off'); }
    if (!sheltered(g)) s.oxygen = max(0, s.oxygen - d / suitAir(g));
  }
}

/** Running uses up breath, and everything else gives it back. able: going somewhere at full pace. */
function breathe(g: Game, d: number, able: boolean): void {
  const { lasts, back, winded } = TUNE.run;
  g.running = able && !!g.input.run && !g.winded && !g.refilling && !isSick(g) && !isAboard(g);
  if (g.running) g.breath -= d / lasts * less(g.s, 'stamina');
  else g.breath = min(1, g.breath + d / back * (has(g.s, 'wind') ? 2 : 1));
  if (g.breath <= 0) { g.breath = 0; g.winded = true; g.running = false; } else if (g.breath >= winded) g.winded = false;
}

/** Health and radiation, and what they do to the commander. */
function live(g: Game, d: number): void {
  runBody(g, d, what => {
    if (what === 'high') { radio(g, g.s.buildings.some(b => b.kind === 'medical') ? RADIO.radiation : RADIO.radiationFirst); if (total(g.s.pack) && g.s.pack.uranium) toast(g, 'The uranium you carry gives off radiation. Put it away', 6); sound(g, 'alarm'); }
    else if (what === 'sick') { radio(g, RADIO.sick); sound(g, 'alarm'); save(g); }
    else { toast(g, what === 'air' ? 'Out of air. Get to the ship, a room with power or the rover' : 'Too hot. Step away from the lava', 4); sound(g, 'refuse'); }
  });
  if (bodyOf(g).health <= 0) blackout(g);
}
/** Without power the bed does nothing, and once the air runs low the commander gets up. */
function liesIn(g: Game): void {
  const b = sickbed(g);
  if (b && !isPowered(g, b) && g.s.oxygen < 0.35) { leaveBed(g); radio(g, RADIO.bedDark); }
}

/** Walking into the mouth of a mine, or back out of one. */
function passage(g: Game): void {
  const s = g.s, below = mineAt(s), m = below ?? goingIn(s);
  if (!m || (below && s.z < 0.6)) return;
  const was = s.heading;
  Object.assign(s, below ? { ...atMouth(m, 0, 0.9), heading: m.angle } : { x: m.middle, z: -1.6, heading: Math.PI });
  const turned = s.heading - (below ? 0 : m.angle + Math.PI);
  g.events.push({ type: 'passage', turn: turned });
  s.heading = was + turned;
  if (!below) toast(g, `${m.name}. No air down here`, 3.4);
  sound(g, below ? 'exit' : 'enter');
}

/** The garage the rover stands in, or null. */
const garage = (g: Game): Building | null => { const b = g.s.rover && roomAt(g.s.buildings, g.s.rover); return b && planOf(b)?.bays ? b : null; };
/** The bay nearest to the rover that no other vehicle stands in. */
function freeBay(g: Game, b: Building): Point | null {
  const bays = (planOf(b)?.bays ?? []).map((_, i) => bayOf(b, i)!), open = bays.filter(p => !others(g.s).some(o => distance(o, p) < 2.5));
  return open.length === 0 ? null : open.reduce((a, p) => distance(p, g.s.rover!) < distance(a, g.s.rover!) ? p : a);
}
/** A garage that got wider has its bays in new places, so what stands inside moves along. */
function lineUp(g: Game, b: Building): void {
  rovers(g.s).filter(r => roomAt([b], r)).sort((p, q) => toPlan(b, p).x - toPlan(b, q).x).forEach((r, i) => Object.assign(r, bayOf(b, i) ?? {}));
}
/** Left in a garage, the rover rolls the last bit into its bay by itself. */
function park(g: Game, d: number): void {
  const r = g.s.rover, b = garage(g);
  g.canPark = !!b && g.s.inRover;
  if (!r || !b || g.s.inRover) return;
  const bay = freeBay(g, b), k = min(1, d * 2.5), out = angleBetween(r.heading, b.angle);
  if (!bay || distance(r, bay) < 0.01) return;
  g.wheel += distance(r, bay) * k / 0.72 * (cos(out) > 0 ? 1 : -1);
  r.x = lerp(r.x, bay.x, k); r.z = lerp(r.z, bay.z, k);
  r.heading = turn(r.heading, cos(out) > 0 ? b.angle : b.angle + Math.PI, k);
}

/* ---------- In the ship ---------- */

/** The ramp comes down for somebody on foot, and folds away behind them. */
function moveRamp(g: Game, d: number): void {
  const way = g.ship.heading, want = !g.s.inRover && !isBelow(g.s) && (isAboard(g) ? toDoor(way, g.s) < 2.2 : toRamp(way, g.s) < 7) && !rovers(g.s).some(r => vehicleOf(r).body.some(k => blocksRamp(way, { x: r.x + sin(r.heading) * k, z: r.z + cos(r.heading) * k }, vehicleOf(r).r + 0.2))) ? 1 : 0;
  if (want === g.ramp) return;
  if (g.ramp === 0 || g.ramp === 1) sound(g, want ? 'rampDown' : 'rampUp');
  g.ramp = want ? min(1, g.ramp + d / 1.4) : max(0, g.ramp - d / 1.4);
}
/** Straight to the door, for when a rover or a building stands where the ramp comes down. */
export function goAboard(g: Game): void {
  if (g.cutscene || g.s.inRover || !atShip(g, 3.2)) return;
  g.refilling = false;
  Object.assign(g.s, offShip(g.ship.heading, { x: 0.6, z: 1.9 }), { heading: g.ship.heading - Math.PI / 2 });
  g.events.push({ type: 'passage', turn: 0 });
  sound(g, 'enter');
}
/** And back out: at the foot of the ramp, or beside whatever stands there. */
export function goOutside(g: Game): void {
  if (!isAboard(g)) return;
  Object.assign(g.s, offShip(g.ship.heading, { x: 6.6, z: 2 }), { heading: g.ship.heading + Math.PI / 2 });
  g.events.push({ type: 'passage', turn: 0 });
  sound(g, 'exit');
}

function goToBed(g: Game): void {
  const no = sleepProblem(g);
  if (no) { toast(g, no); sound(g, 'refuse'); return; }
  g.refilling = false;
  g.input = { x: 0, z: 0, mine: false };
  g.stride = 0;
  g.use = null;
  g.sleep = { ...lieDown(g), dark: gridOf(g, SHIP).level === 2 };
  sound(g, 'enter');
}
/** One step of the night. The clock runs, and lights and air go on drawing power by it. The work of the base only moves on by the time that really passes. */
function sleepOn(g: Game): void {
  const z = g.sleep!, was = g.s.time;
  z.t += TICK;
  g.s.time = clockAt(z);
  runPower(g, g.s.time - was, sunShare(g.s), () => false);
  const dark = gridOf(g, SHIP).level === 2;
  restCrew(g, g.s.time - was);
  runBase(g, TICK);
  if (dark && !z.dark) { wakeUp(g); radio(g, RADIO.dark); return; }
  if (z.t >= sleepLength(z)) wakeUp(g);
}
/** Out of bed. Every hour slept helps, and a storm or an alarm can call this too. */
export function wakeUp(g: Game): void {
  const z = g.sleep, s = g.s;
  if (!z) return;
  g.sleep = null;
  const share = clamp((s.time - z.from) / (6 * HOUR), 0, 1);
  recover(g, max(0, s.time - z.from));
  if (share > 0.3) s.rested = max(s.rested ?? 0, s.time + TUNE.sleep.rested * share * HOUR);
  toast(g, isRested(s) ? 'You slept well. You dig faster today.' : 'You barely closed your eyes.', 5);
  sound(g, 'online');
  save(g);
}

function pushOut(p: Point, from: Point, radius: number): void {
  const m = distance(p, from) || 0.01;
  if (m < radius) {
    from = seenFrom(p, from); p.x = from.x + (p.x - from.x) / m * radius; p.z = from.z + (p.z - from.z) / m * radius; }
}

/** through: as if every gate stood open. */
function keepClear(g: Game, p: Point, radius: number, through = false): void {
  if (isBelow(p)) {
    for (const d of g.deposits) if (d.mine !== undefined && hasOre(d)) pushOut(p, d, 1.2 + radius);
    return keepInTunnels(p, radius);
  }
  keepOutOfMouth(p, radius, pushOut);
  for (const c of g.ship.circles) pushOut(p, c, c.r + radius);
  for (const b of g.s.buildings) {
    if (b.kind === 'pad') continue;
    // Nobody walks through a room that is still being built.
    if (!planOf(b) || (b.built < 1 && planOf(b)!.room)) pushOut(p, b, radiusOf(b) - 0.4 + radius);
    else if (distance(b, p) < radiusOf(b) + radius + 2) keepOut(b, p, radius);
  }
  if (portShip(g)) { const pad = landingSite(g); if (pad) pushOut(p, berth(pad), 3.4 + radius); }
  for (const d of g.deposits) if (hasOre(d)) pushOut(p, d, 1.2 + radius);
  for (const c of cragsLeft(g.s.buildings, g.s.roads)) if (distance(c, p) < c.reach + 6) for (const w of c.walls) pushOut(p, w, w.r + radius);
  if (fieldAt(p)) for (const l of lava) pushOut(p, l, l.r + radius);
  for (const o of PLACES) if (distance(o, p) < o.r + radius + 3) for (const w of solidAt(o)) pushOut(p, w, w.r + radius);
  for (const w of solidNear(g, p, radius + 3)) pushOut(p, w, w.r + radius);
  if (g.s.walls) keepOffWalls(g, p, radius, pushOut, through);
}

/* ---------- Mining and hauling ---------- */

function lookAround(g: Game): void {
  const p = me(g), s = g.s;
  g.target = g.use = g.dig = null;
  g.canBoard = false;
  if (isAboard(g)) { const at = shipStation(g.ship.heading, s); if (at) g.use = { kind: 'aboard', station: at.id }; return; }
  let reach = s.inRover ? 7 : 4;
  for (const d of g.deposits) if (hasOre(d)) { const m = distance(d, p); if (m < reach) { reach = m; g.target = d; } }
  if (s.inRover) {
    if (g.cannon.out) { g.target = null; return; }
    if (!drills(g)) g.target = null;
    if (g.target) return;
    if (lootNear(g, p, 7)) { g.use = { kind: 'loot' }; return; }
    // From the seat you reach the ship's hold, the bins of machines and building sites.
    const b = s.buildings.find(b => (isSite(b) || (b.built >= 1 && isMachine(b.kind))) && distance(b, p) - radiusOf(b) < 5);
    const w = b ? null : nearestWall(s, p, 5, w => !!w.fed);
    g.use = b ? { kind: b.kind, building: b.id } : w ? { kind: 'wall', wall: w.id } : atShip(g, 5) ? { kind: 'ship' } : null;
    if (!g.use && kindOf(s.rover!) === 'digger' && !garage(g)) g.dig = digAhead(g);
    return;
  }
  // With a weapon in hand the large button fires.
  if (g.arms.out) { g.target = null; g.canBoard = rovers(s).some(r => distance(r, p) < 6 && r === s.rover); return; }
  // Every finished building can be opened. Where you make things comes first; the others give way to a deposit that is closer.
  let closest = Infinity;
  for (const b of s.buildings) {
    const m = distance(b, p) - radiusOf(b);
    if ((b.built < 1 && !isSite(b)) || m > 3.2) continue;
    // Some buildings have places to stand at, most of them inside. The others you just walk up to.
    const site = isSite(b), station = site ? null : stationAt(b, p), makes = !site && makesAt(b.kind).length > 0, order = station ? -1000 : makes ? m - 100 : m;
    if (order > closest || (!station && ((!site && planOf(b)?.stations.length) || (!makes && g.target && m > reach - 1.2)))) continue;
    closest = order;
    g.use = station ? { kind: b.kind, building: b.id, station: station.id } : { kind: b.kind, building: b.id };
  }
  if (!g.use && lootNear(g, p, 3.4)) { g.target = null; g.use = { kind: 'loot' }; }
  const strange = studyHere(g);
  if (strange) g.use = { kind: 'place', place: strange.id };
  const cache = cacheHere(g);
  if (cache) g.use = { kind: 'cache', cache: cache.id };
  if (isAt(g, 'life', 'lab-mats') && labHere(g, 'mats')) g.use = { kind: 'lab', lab: 'mats' };
  if (!s.foundZero && stepNumber(s) >= STEPS.findIndex(o => o.id === 'signal') && distance(p, ZERO) < 11) g.use = { kind: 'zero' };
  if (!g.use && !g.target && atShip(g, 3.2)) g.use = { kind: 'ship' };
  // Somebody to give orders to.
  const who = g.use || g.target ? null : personNear(g, p, 2.6);
  if (who) g.use = { kind: 'crew', who: who.who };
  // The rover you are closest to is the one you can drive.
  const near = rovers(s).filter(r => distance(r, p) < 6).sort((a, b) => distance(a, p) - distance(b, p))[0];
  g.canBoard = !!near;
  if (near && near !== s.rover) { const rest = others(s); rest[rest.indexOf(near)] = s.rover!; s.rover = near; }
  if (!g.use && !g.target && near && distance(near, p) < 4.5) g.use = { kind: 'rover' };
  // A wall that waits for materials comes before one that is done.
  const w = g.use || g.target ? null : nearestWall(s, p, 3.4, w => !!w.fed) ?? nearestWall(s, p, 2.2);
  if (w) g.use = { kind: 'wall', wall: w.id };
}

function mine(g: Game, d: number): void {
  const s = g.s, t = g.target ?? g.dig;
  g.mining = g.input.mine && !g.placing && !g.cabling && !g.paving && !g.arms.out && !g.cannon.out && canMine(g);
  if (!g.mining || !t) { g.mineTimer = 0; return; }
  if (!s.inRover) { const at = seenFrom(s, t); s.heading = turn(s.heading, atan2(at.x - s.x, at.z - s.z), min(1, d * 9));
    // The drill has to touch the rock, so they step up to it.
    const long = hypot(at.x - s.x, at.z - s.z), gap = g.target && !g.stride && handTool(s) === 'drill' ? long - drillReach(g.target) : 0;
    if (gap > 0.03) { const k = min(gap, d * 2.2) / long, to = { x: lerp(s.x, at.x, k), z: lerp(s.z, at.z, k) }; if (!blocked(g, to, 0.5, true)) Object.assign(s, to); }
  }
  g.mineTimer += d;
  if (g.mineTimer < unitTime(g)) return;
  g.mineTimer = 0;
  const got = g.target ? g.target.kind : dig(g, g.dig!);
  if (g.target) g.target.amount--;
  const many = got !== 'stone' && got !== 'sand' && has(s, 'rich') && random() < 1 / 8 && total(bag(g)) + 2 <= bagSize(g) ? 2 : 1;
  bag(g)[got] += many;
  s.mined[got]++;
  g.events.push({ type: 'mined', deposit: { x: t.x, z: t.z, kind: got } });
  sound(g, s.inRover ? 'mineRover' : 'mineHand');
  if (bagFull(g)) toast(g, fullText);
}

function regrow(g: Game, d: number): void {
  if ((g.regrowTimer += d) < TUNE.regrowEvery) return;
  const waited = g.regrowTimer / TUNE.regrowEvery;
  g.regrowTimer = 0;
  const survey = max(1, ...g.s.buildings.filter(b => b.kind === 'comms' && isPowered(g, b)).map(b => GAIN.survey[levelOf(b) - 1]));
  for (const n of g.deposits) if (n.amount < n.full && n.mine === undefined && distance(n, me(g)) > 40) n.amount = min(n.full, n.amount + TUNE.regrowBy * survey * waited);
}

/* ---------- The base ---------- */

const working = (g: Game) => (b: Building) => !!activeJob(b) || rigBusy(g, b) || sickbed(g) === b || postWorks(g, b);

/** One step of everything that goes on without the player. away: the game is closed. The crew go on too, on what is kept for them. */
function runBase(g: Game, d: number, away = false): void {
  const s = g.s, was = gridOf(g, SHIP).level;
  if (s.crew && !away) meetCrew(g);
  runCalendar(g, d, () => wakeUp(g));
  runStorms(g, d);
  runFalling(g, d);
  runPeople(g, d);
  runResupply(g, d);
  for (const b of s.buildings) if (b.built < 1) {
    if (b.fed) {
      if (ITEMS.some(k => siteNeeds(b, k))) continue;
      delete b.fed;
      toast(g, `${BLD[b.kind].name}: everything is here, and the work begins`, 4);
      sound(g, 'place');
      save(g);
    }
    b.built = min(1, b.built + d * buildPace(g, b) / BLD[b.kind].time);
    if (b.built < 1) continue;
    sound(g, 'online');
    toast(g, `${BLD[b.kind].name} finished${(BLD[b.kind].power || hasSwitch(b.kind)) && !cablesOf(s, b.id).length ? '. It needs a cable' : ''}`, 4);
    save(g);
  }
  runWalls(g, d);
  s.buildings.forEach(readyJobs);
  runPower(g, d, sunShare(g.s), working(g));
  if (was < 2 && gridOf(g, SHIP).level === 2) radio(g, RADIO.dark);
  runJobs(g, d, (b, id) => finishJob(g, b, id));
  runRigs(g, d);
  runUpgrades(g, d, b => { if (b.kind === 'depot') lineUp(g, b); toast(g, `${BLD[b.kind].name} is now level ${levelOf(b)}`, 4); sound(g, 'online'); save(g); });
  runTreatment(g, d, wasSick => { radio(g, wasSick ? RADIO.cured : RADIO.mended); sound(g, 'online'); });
  for (const r of rovers(s)) if (vehicleOf(r).air && airOf(r) < 1 && chargerFor(g, r) !== null) r.air = min(1, airOf(r) + d / TUNE.roverAirFills);
  runLabs(g, d);
  runWear(g, d, t => { toast(g, `${about(t).name} repaired`, 4); sound(g, 'online'); save(g); });
  regrow(g, d);
}

/** A new rover, in a free bay with its nose to the door, or outside when all are taken. */
function newRover(g: Game, b: Building, kind?: 'light' | 'digger'): RoverState {
  const spots = [...(planOf(b)?.bays ?? []), ...[0, 1, 2, 3, 4, 5].flatMap(k => [{ x: -3 - k * 5, z: 10.5 }, { x: 3 + k * 5, z: 10.5 }])].map(p => fromPlan(b, p));
  const free = spots.find(p => !rovers(g.s).some(r => distance(r, p) < 4.6) && !g.s.buildings.some(o => o !== b && distance(o, p) < radiusOf(o) + 2) && !g.deposits.some(o => hasOre(o) && distance(o, p) < 3)) ?? spots[spots.length - 1];
  return { x: free.x, z: free.z, heading: b.angle, charge: 1, cargo: stock(), ...(kind && { kind }) };
}
/** It joins the others. The first one ever, or a new one while you are on foot, becomes the one the map and the counters show. */
function addRover(g: Game, r: RoverState): void {
  const s = g.s;
  if (s.rover) (s.others ??= []).push(s.inRover ? r : s.rover);
  if (!s.inRover) s.rover = r;
}

function finishJob(g: Game, b: Building, id: MakeId): void {
  const m = making(id, levelOf(b)), s = g.s, waiting = b.jobs.some(j => j.paid);
  if (isUpgrade(id)) s.upgrades[id] = true;
  const weapon = WEAPON_IDS.find(w => w === id);
  if (weapon) takeWeapon(g, weapon);
  const worn = isGear(id) && gotGear(s, id);
  if (id === 'signal') s.called = true;
  if (id === 'tank') s.oxygen = 1;
  if (id === 'rover' || id === 'spare') addRover(g, newRover(g, b));
  if (id === 'light' || id === 'digger') addRover(g, newRover(g, b, id));
  if (id === 'spare') toast(g, 'Another heavy rover is ready at the depot.', 4);
  else if (id === 'rover' || id === 'digger') toast(g, `The ${id === 'rover' ? 'heavy rover' : 'excavator'} is ready in the garage.`, 4);
  else if (id === 'light') toast(g, 'The light rover is ready outside the workshop.', 4);
  else if (isGear(id)) toast(g, `${gearName(id)} ready. ${worn ? 'You are wearing it' : 'Put it on in the commander menu'}`, 5);
  else if (isUpgrade(id)) toast(g, `${m.name} ready`, 4);
  else if (!waiting && id !== 'signal') toast(g, `${m.name}: ${Object.values(m.gives)[0]} ready to collect at the ${BLD[b.kind].name.toLowerCase()}`);
  sound(g, 'craft');
  save(g);
}

/* ---------- Things the player does ---------- */

/** The large button, or E. Mining itself is held down and goes through input.mine. */
export function pressAction(g: Game): void {
  if (g.cutscene) return;
  if (g.sleep) return wakeUp(g);
  if (g.placing) return place(g);
  if (g.cabling) return connect(g);
  if (g.paving) return pave(g);
  if (g.walling) return buildWall(g);
  if (inTreatment(g) || g.arms.out || g.cannon.out) return;
  const u = g.use;
  if (u?.kind === 'aboard') {
    g.input.mine = false;
    if (u.station === 'bunk') return goToBed(g);
    if (u.station === 'suit') { const no = refill(g); if (no) toast(g, no); return; }
    g.events.push({ type: 'aboard', station: u.station });
    return;
  }
  if (u?.kind === 'place') { g.input.mine = false; const p = PLACES.find(p => p.id === u.place)!, no = startStudy(g, p); if (no) { toast(g, no, 4); sound(g, 'refuse'); } return; }
  if (u?.kind === 'cache') { g.input.mine = false; const c = cacheOf(g, u.cache); if (c) openCache(g, c); return; }
  if (u?.kind === 'lab') { g.input.mine = false; return handIn(g, u.lab); }
  if (u?.kind === 'loot') { g.input.mine = false; const o = lootNear(g, me(g), 7), no = o && takeLoot(g, o); if (no) { toast(g, no + '.'); sound(g, 'refuse'); } return; }
  if (u?.kind === 'wall') { g.input.mine = false; g.events.push({ type: 'openWall', wall: u.wall }); return; }
  if (u) { g.input.mine = false; g.events.push(u.building !== undefined ? { type: 'open', at: u.kind, building: u.building, station: u.station } : u.kind === 'crew' ? { type: 'openCrew', who: u.who } : { type: u.kind === 'zero' ? 'readLog' : u.kind === 'ship' ? 'openShip' : 'openRover' }); return; }
  if ((g.target || g.dig) && !canMine(g)) toast(g, bagFull(g) ? fullText : (g.dig ? g.dig.problem : digProblem(g, g.target!.kind)) + '.');
}

/** Offer air here? Not while there is a rover to get into, unless the suit is running low. */
export const offersAir = (g: Game): boolean => !g.refilling && !isAboard(g) && g.s.oxygen < 0.98 && airHere(g) > 0 && (!g.canBoard || g.s.oxygen < 0.5);
/** The second button, or F: drive, get out, fill the suit, or cancel a building. */
export function pressSecond(g: Game): void {
  if (g.cutscene || g.sleep) return;
  const s = g.s, r = s.rover;
  if (g.placing) { g.placing = null; return; }
  if (g.cabling) { g.cabling = null; return; }
  if (g.paving) { g.paving = null; return; }
  if (g.walling) { g.walling = null; return; }
  if (inTreatment(g)) { leaveBed(g); toast(g, 'You got up too early. Treatment starts over next time', 4); return; }
  if (s.inRover && r) {
    s.inRover = false;
    // Out on the side with the most room, so nobody ends up squeezed in between the rover and a wall.
    const beside = (side: number, far: number): Point => ({ x: r.x + cos(r.heading) * side * far, z: r.z - sin(r.heading) * side * far });
    const out = vehicleOf(r).wide + 0.35, side = [1.2, 0.6].flatMap(room => [1, -1].map(k => ({ k, room }))).find(o => !blocked(g, beside(o.k, out + o.room), o.room, true))?.k ?? 1;
    Object.assign(s, beside(side, out + 0.15));
    g.speed = 0;
    sound(g, 'exit');
    g.events.push({ type: 'zoom', inRover: false });
  } else if (offersAir(g)) refill(g);
  else if (g.canBoard && r) {
    g.refilling = false;
    s.inRover = true;
    sound(g, 'enter');
    g.events.push({ type: 'zoom', inRover: true });
  }
}

/** Why this kind cannot be marked out yet, or ''. Its materials are carried in afterwards. */
export function buildProblem(g: Game, kind: BuildingKind): string {
  const { one, needs } = BLD[kind], c = center(g);
  if (one && findBuilding(g, kind)) return 'You have one';
  if ((kind === 'collector' || kind === 'well') && !spotsFor(kind).some(o => isFree(g, o))) return kind === 'well' ? 'Find a frozen spring first' : 'Find a thermal field first';
  if (kind === 'quarry' && !spotsFor(kind).some(o => isFree(g, o))) return 'Every pillar is in use';
  if (kind === 'rig' && !seams.some(o => isFree(g, o))) return g.s.upgrades.scanner ? 'Find an underground deposit first' : 'Make the deep scan upgrade first';
  return needs && (!c || levelOf(c) < needs) ? `Needs a level ${needs} command center` : '';
}
export const canBuild = (g: Game, kind: BuildingKind) => !buildProblem(g, kind);

export function startPlacing(g: Game, kind: BuildingKind): void {
  if (g.s.inRover || g.cutscene || inTreatment(g) || isBelow(g.s) || isAboard(g) || !canBuild(g, kind)) return;
  g.cabling = g.paving = g.walling = null;
  g.placing = { kind, turn: 0, x: 0, z: 0, angle: 0, problem: '' };
  movePlacing(g);
  toast(g, kind === 'lamp' ? 'Walk to where you want it, then tap Place. You can place several.' : isPost(kind) ? 'Walk to where you want it, then tap Place.' : kind === 'quarry' ? 'Walk to a stand of rock pillars, then tap Place.' : kind === 'collector' ? 'Walk to a warm vent, then tap Place.' : kind === 'well' ? 'Walk to a frozen spring, then tap Place.' : kind === 'rig' ? 'Walk to an underground deposit, then tap Place.' : g.s.roads.length ? 'Walk along a road to choose the place, then tap Place.' : 'Lay a road first. Buildings stand beside one.');
}

export function rotatePlacing(g: Game): void {
  if (!g.placing || isMachine(g.placing.kind) || isPost(g.placing.kind)) return;
  g.placing.turn = g.placing.turn ? 0 : 1; // the other side of the road
  sound(g, 'rotate');
}

function movePlacing(g: Game): void {
  if (isMachine(g.placing!.kind)) return moveMachine(g, g.placing!.kind);
  if (isPost(g.placing!.kind)) return movePost(g);
  // It stands beside the nearest road and faces it. You choose where along the road, and which side.
  const p = g.placing!, { x, z, heading } = g.s, ahead = { x: x + sin(heading) * 5, z: z + cos(heading) * 5 }, site = siteNear(g.s.roads, p.kind, ahead, !!p.turn);
  if (!site) {
    const out = FOOT[p.kind].front + 3.5;
    Object.assign(p, { x: x + sin(heading) * out, z: z + cos(heading) * out, angle: heading + Math.PI, problem: g.s.roads.length ? 'Needs a road beside it' : 'Lay a road first' });
    return;
  }
  Object.assign(p, site);
  p.problem = placingProblem(g, p.kind, p, p.angle);
}

/** A post stands right in front of the commander, facing the same way. */
function movePost(g: Game): void {
  const p = g.placing!, { x, z, heading } = g.s, out = FOOT[p.kind].front + 2.6;
  Object.assign(p, { x: x + sin(heading) * out, z: z + cos(heading) * out, angle: heading });
  p.problem = placingProblem(g, p.kind, p, p.angle);
}

/** A machine needs no road. It goes right on top of a deposit you have found, and faces the ship. */
function moveMachine(g: Game, kind: Machine): void {
  const p = g.placing!, { x, z, heading } = g.s, seam = nearestSeam(g, g.s, kind === 'rig' ? 16 : kind === 'quarry' ? 24 : 9, kind);
  if (!seam) { Object.assign(p, { x: x + sin(heading) * 8, z: z + cos(heading) * 8, angle: heading + Math.PI, problem: kind === 'rig' ? 'Needs an underground deposit' : kind === 'quarry' ? 'Needs a stand of rock pillars' : kind === 'well' ? 'Needs a frozen spring' : 'Needs a warm vent' }); return; }
  Object.assign(p, { x: seam.x, z: seam.z, angle: seam.angle ?? atan2(-seam.x, -seam.z) });
  p.problem = placingProblem(g, kind, p, p.angle);
}

export function placingProblem(g: Game, kind: BuildingKind, at: Point, angle: number): string {
  const radius = BLD[kind].radius, others = g.s.buildings;
  if (roughness(at.x, at.z, radius) > radius * 0.34) return 'Too steep here';
  if (toFoot({ ...at, kind, angle }, LANDER) < SHIP_REACH) return 'Too close to the ship';
  if (others.some(b => footsMeet({ ...at, kind, angle }, b))) return 'Too close to another building';
  if (others.some(b => blocksDoor(b, at, FOOT[kind].front))) return 'That would block a door';
  if (others.some(b => blocksDoor({ ...at, kind, angle }, b, FOOT[b.kind].front))) return 'Its door would be blocked';
  if (g.deposits.some(d => hasOre(d) && (toFoot({ ...at, kind, angle }, d) < 1.4 || blocksDoor({ ...at, kind, angle }, d, 1.2)))) return 'A mineral deposit is in the way';
  if (nearMouth(at, radius)) return 'Too close to a mine';
  if (rovers(g.s).some(r => toFoot({ ...at, kind, angle }, r) < 3)) return 'The rover is in the way';
  if (placeNear(at, radius + 2) || cacheNear(g, at, radius + 2)) return 'There is something here. Leave it room';
  if (toLava(at) < radius + 0.5) return 'Lava is in the way';
  if (kind !== 'collector' && kind !== 'well' && fields.some(f => f.vents.some(v => toFoot({ ...at, kind, angle }, v) < 1))) return 'A vent is in the way';
  if (roadUnder(g, kind, at, angle)) return 'A road is in the way';
  if (wallsOf(g.s).some(w => wallUnder(w, { ...at, kind, angle }))) return 'A wall is in the way';
  if (inPit(g, at, FOOT[kind].side)) return 'Too close to a quarry';
  if (kind === 'quarry') {
    const pit = { x: at.x + sin(angle) * TO_PIT, z: at.z + cos(angle) * TO_PIT };
    if (others.some(b => toFoot(b, pit) < 9) || g.s.roads.some(r => distance(r.c, pit) < 80 && roadSpots(r).some(p => distance(p, pit) < 11))) return 'No room for its pit';
  }
  return '';
}

/** Does a road run through this outline? */
const roadUnder = (g: Game, kind: BuildingKind, at: Point, angle: number) => g.s.roads.some(r => distance(r.c, at) < 70 && roadSpots(r).some(p => toFoot({ ...at, kind, angle }, p) < ROAD.half + 0.1));

/** Does a wall run through this outline, or before its door? */
const wallUnder = (w: Wall, b: Point & { angle: number; kind: BuildingKind }) => { const n = Math.ceil(distance(w.a, w.b)); return distance(w.a, b) < n + 25 && Array.from({ length: n + 1 }, (_, i) => ({ x: lerp(w.a.x, w.b.x, i / n), z: lerp(w.a.z, w.b.z, i / n) })).some(p => toFoot(b, p) < 0.5 || blocksDoor(b, p, 0.8)); };

function place(g: Game): void {
  const p = g.placing!;
  if (p.problem) { toast(g, p.problem); sound(g, 'refuse'); return; }
  const b: Building = { ...newBuilding(g.s.nextId++, p.kind, p.x, p.z, p.angle), fed: stock() };
  if (isMachine(p.kind)) { b.seam = nearestSeam(g, p, 1, p.kind)!.id; b.ore = 0; }
  g.s.buildings.push(b);
  if (p.kind !== 'lamp') g.placing = null; // lights often come in rows
  toast(g, p.kind === 'lamp' ? 'Marked out. Place another, or tap Cancel to stop.' : 'Marked out. Now carry the materials here.', 5);
  g.input.mine = false;
  sound(g, 'place');
  save(g);
}

/** Take away a site nobody has put anything into. Returns why not, or ''. */
export function clearSite(g: Game, id: number): string {
  const s = g.s, b = buildingById(s, id);
  if (!b || !isSite(b)) return 'The work has begun';
  if (total(b.fed!)) return 'Take the materials out first';
  for (const c of cablesOf(s, id)) s.stores.cable += cablePieces(cableLength(s, c.a, c.b));
  s.cables = s.cables.filter(c => c.a !== id && c.b !== id);
  s.buildings.splice(s.buildings.indexOf(b), 1);
  g.use = null;
  save(g);
  return '';
}

/* ---------- Roads ---------- */

/** Start laying roads. aimRoad says where, pressAction starts and lays, pressSecond finishes. */
export function startRoad(g: Game): void {
  if (g.cutscene || inTreatment(g)) return;
  g.placing = g.cabling = g.walling = null;
  g.paving = { from: null, near: null, piece: null, problem: '', laid: [] };
}

/** Point at a place: where to start, or where the piece should go. Ends join other roads close by. */
export function aimRoad(g: Game, p: Point, straight = false): void {
  const v = g.paving;
  if (!v) return;
  if (!v.from) {
    v.near = snapRoad(g, p, 8);
    v.piece = null;
    v.problem = v.near ? '' : 'Start at the ship or at a road';
    return;
  }
  const end = distance(p, v.from.at) > 9 ? nearestRoad(g.s.roads, p, 3) : null;
  v.piece = pieceTo(v.from, end ?? p, straight);
  v.problem = roadProblem(g, v.piece);
}

function pave(g: Game): void {
  const v = g.paving!;
  if (!v.from) {
    if (!v.near) { toast(g, v.problem || 'Start at the ship or at a road'); sound(g, 'refuse'); return; }
    v.from = v.near;
    sound(g, 'rotate');
    return;
  }
  if (!v.piece) return;
  const problem = layRoad(g, v.piece);
  if (problem) { v.problem = problem; toast(g, problem); sound(g, 'refuse'); return; }
  const r = g.s.roads.at(-1)!;
  v.laid.push(r.id);
  v.from = v.near = { at: r.b, dir: roadPoint(r, 1).dir, end: true };
  v.piece = null;
}

/** Take back the last piece laid since startRoad. */
export function undoRoad(g: Game): string {
  const v = g.paving, id = v?.laid.pop(), r = g.s.roads.find(o => o.id === id);
  if (!v || !r) return 'Nothing to take back';
  const problem = takeRoad(g, r.id);
  if (problem) { v.laid.push(r.id); return problem; }
  v.from = v.near = { at: r.a, dir: roadPoint(r, 0).dir, end: true };
  v.piece = null;
  return '';
}

/** Take up the piece at a place. Returns why not, or ''. */
export function takeUpRoad(g: Game, p: Point): string {
  const r = roadAt(g, p);
  return r ? takeRoad(g, r.id) : 'There is no road here';
}

/* ---------- Fences and walls ---------- */

/** Start drawing walls. aimWall says where, pressAction starts and marks out, pressSecond finishes. */
export function startWalls(g: Game): void {
  if (g.cutscene || inTreatment(g)) return;
  g.placing = g.cabling = g.paving = null;
  g.walling = { from: null, pieces: [], problem: '', laid: [] };
}
/** Point at a place: where to start, or how far the stretch should go. Ends join other walls close by. */
export function aimWall(g: Game, p: Point): void {
  const v = g.walling;
  if (!v) return;
  if (!v.from) { v.pieces = []; v.problem = ''; return; }
  const end = snapWall(g.s, p), to = end && distance(end, v.from) > 1 ? end : p;
  Object.assign(v, planWall(g, v.from, to));
}
/** The first press chooses where to start, the next ones mark out what is drawn and go on from its end. */
function buildWall(g: Game): void {
  const v = g.walling!, from = v.from, end = v.pieces.at(-1)?.b;
  if (!from || !end) return;
  const got = v.problem || layWall(g, from, end);
  if (typeof got === 'string') { v.problem = got; toast(g, got); sound(g, 'refuse'); return; }
  v.laid.push({ from, ids: got });
  v.from = { ...end };
  v.pieces = [];
}
export function wallFrom(g: Game, p: Point): void { const v = g.walling; if (v) { v.from = snapWall(g.s, p) ?? { x: p.x, z: p.z }; v.pieces = []; v.problem = ''; sound(g, 'rotate'); } }
/** Take back the last stretch since startWalls. */
export function undoWall(g: Game): string {
  const v = g.walling, last = v?.laid.pop();
  if (!v || !last) return 'Nothing to take back';
  for (const id of last.ids) takeWall(g, id);
  v.from = last.from;
  v.pieces = [];
  return '';
}
/** Take away the piece at a place. Returns why not, or ''. */
export const takeDownWall = (g: Game, p: Point): string => { const w = nearestWall(g.s, p, 3.5); return w ? takeWall(g, w.id) : 'There is no wall here'; };
export { makeGate };

/* ---------- Cables ---------- */

/** Start running a cable, from a building or from wherever the player goes first. */
export function startCable(g: Game, from: number | null = null): void {
  if (g.s.inRover || g.cutscene || inTreatment(g)) return;
  g.placing = g.paving = g.walling = null;
  g.cabling = { from, to: null, pieces: 0, joined: false, problem: '' };
  moveCable(g);
  toast(g, from === null ? 'Walk to a building and tap Connect.' : 'Walk to the ship or another building and tap Connect.', 5);
}

const longest = (s: State, ...ends: (number | null)[]) => ends.some(id => { const b = id === null ? null : buildingById(s, id); return !!b && isMachine(b.kind); }) ? TUNE.rigCable : TUNE.cableLongest;

function moveCable(g: Game): void {
  const c = g.cabling!, s = g.s;
  if (c.from !== null && !placeOf(s, c.from)) { g.cabling = null; return; }
  let reach = 6;
  c.to = null;
  for (const id of [SHIP, ...s.buildings.map(b => b.id)]) {
    if (id === c.from || buildingById(s, id)?.kind === 'lamp') continue; // lights need no cable
    const p = placeOf(s, id)!, m = distance(p, s) - p.radius;
    if (m < reach) { reach = m; c.to = id; }
  }
  c.joined = c.from !== null && c.to !== null && !!cableBetween(s, c.from, c.to);
  const from = c.from === null ? null : placeOf(s, c.from)!;
  const metres = !from ? 0 : c.to !== null ? cableLength(s, c.from!, c.to) : max(1, distance(from, s) - from.radius);
  c.pieces = from ? cablePieces(metres) : 0;
  c.problem = c.joined ? '' : metres > longest(s, c.from, c.to) ? 'Too far for one cable' : c.pieces > atHand(g, 'cable') ? `Needs ${c.pieces} cable, you carry ${atHand(g, 'cable')}` : c.to === null ? 'Walk to the ship or a building' : '';
}

function connect(g: Game): void {
  moveCable(g);
  const c = g.cabling, s = g.s;
  if (!c) return;
  if (c.problem || c.to === null) { toast(g, c.problem); sound(g, 'refuse'); return; }
  if (c.from === null) { c.from = c.to; sound(g, 'rotate'); return; }
  if (c.joined) {
    s.cables = s.cables.filter(o => o !== cableBetween(s, c.from!, c.to!));
    carriers(g)[0].add('cable', c.pieces);
    toast(g, `Cable taken up. You carry ${atHand(g, 'cable')}`);
  } else {
    s.cables.push({ a: c.from, b: c.to });
    useUp(g, 'cable', c.pieces);
    toast(g, 'Connected');
  }
  g.cabling = null;
  sound(g, 'place');
  save(g);
}

export function finishLog(g: Game): void {
  g.s.foundZero = true;
  save(g);
}

/* ---------- Cutscenes ---------- */

function crewDown(g: Game): void {
  g.placing = g.cabling = g.paving = g.walling = null;
  if (!landingSite(g)) { g.s.crew = 4; return; }
  g.cutscene = { kind: 'crew', t: 0, length: CREW_FILM.end };
}

function blackout(g: Game): void {
  const body = bodyOf(g), why = g.harm ?? 'air';
  g.s.inRover = false; // from the open seat of the light rover, which stays where it is
  delete g.s.aboard;
  g.sleep = null;
  g.speed = 0;
  g.s.oxygen = 1;
  body.health = body.sick ? BODY.wakesSick : BODY.wakes;
  body.dose = min(body.dose, BODY.high * 0.7);
  if (inTreatment(g)) leaveBed(g);
  g.choking = false;
  const keeps = has(g.s, 'grip'), lost = !keeps && total(g.s.pack) > 0;
  if (!keeps) g.s.pack = stock();
  g.placing = g.cabling = g.paving = g.walling = null;
  putAway(g);
  if (g.arms.bout) endPractice(g, '');
  g.mining = g.refilling = false;
  g.sweep = g.study = g.prying = null;
  g.cutscene = { kind: 'blackout', t: 0, length: 1.3, lost, why };
}

/** Go straight to the first step on the ground. */
export function skipArrival(g: Game): void {
  if (g.cutscene?.kind === 'landing') g.cutscene.t = g.cutscene.length;
}

function stepCutscene(g: Game, d: number): void {
  const c = g.cutscene!, down = c.kind === 'landing' ? FILM.touchdown : CREW_FILM.touchdown;
  if (c.kind !== 'blackout' && c.t < down && c.t + d >= down) sound(g, 'touchdown');
  if ((c.t += d) < c.length) return;
  g.cutscene = null;
  if (c.kind === 'blackout') {
    // Out of reach of whatever did it: inside the ship, or else at the foot of it.
    Object.assign(g.s, c.why === 'wound' ? { ...offShip(g.ship.heading, { x: 0.4, z: 1.9 }), heading: g.ship.heading } : { x: 5, z: 9, heading: 0 });
    radio(g, RADIO.blackout(!!c.lost, c.why ?? 'air'));
    return;
  }
  if (c.kind === 'landing') {
    g.ramp = 1;
    radio(g, STEPS[0].radio!);
    toast(g, 'Left thumb moves. Drag on the right to look.', 9);
  } else {
    g.s.crew = 4;
    toast(g, 'Four crew have joined the base');
  }
  save(g);
}
