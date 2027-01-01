// Damage, dust and repairs: how buildings and vehicles get hurt, what that does to them, and what it takes to put them right. No drawing here.
// Whatever does harm calls strike(), and a dust storm calls settle(). Nothing ever disappears: at the worst it stands broken until somebody repairs it.
// Every number is a guess, made to be changed after playing. Times are in seconds.
import { has } from './skills.ts';
import { BLD, GAIN, ITEMS, UPG, type Cost, type ItemKind, type Stock } from './data.ts';
import { me, rovers, type Game } from './game.ts';
import { atHand, useUp } from './hands.ts';
import { clamp, distance, type Point } from './maths.ts';
import { roomAt } from './plans.ts';
import { levelOf, type Building, type RoverState, type Wall, type Worn } from './state.ts';
import { RADIO } from './story.ts';
import { kindOf, vehicleOf } from './vehicles.ts';
import { WALLS, stepTime, wallCost, wallLength, wallMiddle, wallName, wallsOf } from './walls.ts';

export const WEAR = {
  ages: 0.35 / (48 * 3600), // damage a second that time alone does to a building, also while the game is closed
  ageTop: 0.35, // and no more than this. It only shows; it never slows anything down
  wallTop: 0.25, // walls stop ageing sooner, before anybody would repair them for it
  drives: 0.35 / 60000, // damage a metre does to a vehicle, up to the same top
  slow: 0.4, // damage from which work and driving slow down
  worst: 0.5, // how fast it still goes just before it breaks
  settles: 0.25 / (24 * 3600), dustTop: 0.25, // dust a second that the thin wind brings, and where that ends. Storms go on to 1
  gathers: 0.4 / 6000, wheelTop: 0.5, // the same for a vehicle, by the metre off the road
  sun: 0.7, // share of its power a solar array loses under a full cover of sand
  crash: 4.5, // metres a second at which driving into something begins to do harm
  crashes: 0.034, // damage for every metre a second above that
  parts: 0.35, partsMost: 18, // share of its materials that a complete repair takes, and never more units than this, so that one backpack is enough
  mends: 0.12, mendLeast: 60, mendMost: 30 * 60, // share of its building time that a complete repair takes, and the limits
  depot: 2, // times as fast for a vehicle in a garage with power
  sweep: 9, sweepReach: 3.5, // seconds to brush off a full cover of sand by hand, and metres you have to stay within
  least: 0.05, // less than this is not worth a repair, or a brush
};

/** What can be damaged. Something new needs a line in about(). */
export type Thing = Building | RoverState | Wall;
export const isWall = (t: Thing): t is Wall => 'a' in t;
export const isBuilding = (t: Thing): t is Building => 'jobs' in t;
export const isVehicle = (t: Thing): t is RoverState => !isBuilding(t) && !isWall(t);
export const harmOf = (t: Worn): number => t.harm ?? 0;
export const dustOf = (t: Worn): number => t.dust ?? 0;
/** It has stopped working, and waits for a repair. */
export const broken = (t: Worn): boolean => harmOf(t) >= 1;
/** How well it works: 1 as new, less when badly damaged, 0 when broken. */
export const fitness = (t: Worn): number => broken(t) ? 0 : 1 - (1 - WEAR.worst) * clamp((harmOf(t) - WEAR.slow) / (1 - WEAR.slow), 0, 1);
/** Share of the sun that comes through the dust on a solar array. A thin film does nothing. */
export const throughDust = (t: Worn): number => 1 - WEAR.sun * clamp((dustOf(t) - WEAR.dustTop) / (1 - WEAR.dustTop), 0, 1);

/** Everything about a thing that matters here. strength: how many points of damage it takes to break it. */
type About = { name: string; at: Point; reach: number; cost: Cost; time: number; strength: number };
export function about(t: Thing): About {
  if (isBuilding(t)) {
    const b = BLD[t.kind];
    return { name: b.name, at: t, reach: b.radius, cost: b.cost, time: b.time, strength: (40 + 1.5 * units(b.cost)) * GAIN.output[levelOf(t) - 1] };
  }
  // One piece breaks by itself. How long it is makes no difference, since blows land in one place.
  if (isWall(t)) return { name: wallName(t), at: wallMiddle(t), reach: wallLength(t) / 2, cost: wallCost(t), time: stepTime(t, levelOf(t)), strength: WALLS.strong[levelOf(t) - 1] * (t.gate ? 0.8 : 1) };
  const v = vehicleOf(t), u = UPG[v.made];
  return { name: v.name, at: t, reach: v.r, cost: u.cost, time: u.time, strength: { light: 60, heavy: 160, digger: 200 }[kindOf(t)] };
}
const units = (c: Cost): number => ITEMS.reduce((n, k) => n + (c[k] ?? 0), 0);
/** Everything that can be damaged now. What is still being built is not. */
export const things = (g: Game): Thing[] => [...g.s.buildings.filter(b => b.built >= 1), ...rovers(g.s), ...wallsOf(g.s).filter(w => w.built >= 1)];

/* ---------- Getting hurt ---------- */

/** Do damage, in points. Returns true when this broke it. Shots, claws, meteorites: everything comes through here. */
export function strike(g: Game, t: Thing, points: number): boolean {
  if (points <= 0 || (!isVehicle(t) && t.built < 1)) return false;
  const was = harmOf(t);
  t.harm = Math.min(1, was + points / about(t).strength);
  if (was >= 1 || t.harm < 1) return false;
  delete t.mending;
  g.events.push({ type: 'radio', text: isWall(t) ? RADIO.breach(about(t).name.toLowerCase()) : RADIO.broken(about(t).name.toLowerCase(), !isBuilding(t)) }, { type: 'sound', name: 'alarm' }, { type: 'save' });
  return true;
}
/** Sand comes down on everything that stands outside. A dust storm calls this all the time, with how much falls in one step. A complete cover is 1. */
export function settle(g: Game, amount: number, top = 1): void {
  for (const t of things(g)) if (dustOf(t) < top && (!isVehicle(t) || !roomAt(g.s.buildings, t))) t.dust = Math.min(top, dustOf(t) + amount);
}
/** Driven into something. speed: metres a second that were lost. */
export function crash(g: Game, r: RoverState, speed: number): void {
  if (speed <= WEAR.crash) return;
  const hurts = (speed - WEAR.crash) * WEAR.crashes, broke = strike(g, r, hurts * about(r).strength);
  g.events.push({ type: 'sound', name: 'crash' });
  if (!broke) g.events.push({ type: 'toast', text: `${about(r).name} damaged, ${percent(harmOf(r))}` });
}
/** What the road does to a vehicle. metres: how far it went. */
export function wearDown(r: RoverState, metres: number, offRoad: boolean): void {
  if (harmOf(r) < WEAR.ageTop) r.harm = Math.min(WEAR.ageTop, harmOf(r) + metres * WEAR.drives);
  if (offRoad && dustOf(r) < WEAR.wheelTop) r.dust = Math.min(WEAR.wheelTop, dustOf(r) + metres * WEAR.gathers);
}
export const percent = (share: number): string => Math.round(share * 100) + '%';

/* ---------- Putting it right ---------- */

/** Materials for the damage there is now: some of what it was built from, but nothing that only fills its tanks. */
const FILLS: ItemKind[] = ['ice', 'water', 'uranium'];
export function repairCost(t: Thing): Cost {
  const all = about(t).cost, kinds = ITEMS.filter(k => all[k] && !FILLS.includes(k)).sort((a, b) => all[b]! - all[a]!), whole = kinds.reduce((n, k) => n + all[k]!, 0);
  const share = Math.min(WEAR.parts, WEAR.partsMost / whole) * harmOf(t);
  return Object.fromEntries(kinds.map((k, i): [ItemKind, number] => [k, Math.max(i ? 0 : 1, Math.floor(all[k]! * share + 0.4))]).filter(([, n]) => n > 0));
}
/** Seconds a repair takes from here. */
export const repairTime = (t: Thing): number => clamp(about(t).time * WEAR.mends, WEAR.mendLeast, WEAR.mendMost) * Math.max(0.25, harmOf(t));
/** Materials that count: what the commander has at hand, which includes the cargo of the vehicle beside them, and what lies beside the machines of the building. */
const tray = (t: Thing): Stock | undefined => isBuilding(t) ? t.tray : undefined;
export const partsAt = (g: Game, t: Thing): Cost => Object.fromEntries(ITEMS.map(k => [k, atHand(g, k) + (tray(t)?.[k] ?? 0)]));

/** Why a repair cannot start, in words for the player, or ''. */
export function repairProblem(g: Game, t: Thing): string {
  if (!isVehicle(t) && t.built < 1) return 'Still being built';
  if (t.mending !== undefined) return 'Being repaired';
  if (harmOf(t) < WEAR.least) return 'Nothing to repair';
  const cost = repairCost(t), have = partsAt(g, t);
  return ITEMS.every(k => (have[k] ?? 0) >= (cost[k] ?? 0)) ? '' : 'Bring the materials first';
}
export function startRepair(g: Game, t: Thing): string {
  const no = repairProblem(g, t);
  if (no) return no;
  const cost = repairCost(t);
  for (const k of ITEMS) {
    let left = cost[k] ?? 0;
    if (!left) continue;
    left -= useUp(g, k, left);
    const own = tray(t);
    if (left && own) own[k] -= left;
  }
  beginRepair(g, t);
  return '';
}
/** The materials are paid for, by the commander or by one of the crew. */
export function beginRepair(g: Game, t: Thing): void {
  t.mending = repairTime(t);
  g.events.push({ type: 'sound', name: 'craft' }, { type: 'save' });
}
/** How fast a repair goes: with crew at it, or in a garage. */
export const mendPace = (g: Game, t: Thing): number => {
  const handy = has(g.s, 'handy') ? 2 : 1;
  if (!isVehicle(t)) return (1 + (g.help.get(t.id) ?? 0)) * handy;
  const b = roomAt(g.s.buildings, t);
  return b?.kind === 'depot' && !broken(b) ? WEAR.depot * handy : handy;
};

/** Brush the sand off by hand. It takes a few seconds, and you have to stay beside it. */
export function startSweep(g: Game, t: Thing): string {
  if (g.s.inRover) return 'Step out first';
  if (dustOf(t) < WEAR.least) return 'It is clean';
  g.sweep = t;
  g.events.push({ type: 'sound', name: 'unload' });
  return '';
}

/** Time goes by: age, dust in the air, and repairs under way. done is called for each one finished. */
export function runWear(g: Game, d: number, done: (t: Thing) => void): void {
  for (const b of g.s.buildings) if (b.built >= 1 && b.mending === undefined && harmOf(b) < WEAR.ageTop) b.harm = Math.min(WEAR.ageTop, harmOf(b) + WEAR.ages * d);
  for (const w of wallsOf(g.s)) if (w.built >= 1 && w.mending === undefined && harmOf(w) < WEAR.wallTop) w.harm = Math.min(WEAR.wallTop, harmOf(w) + WEAR.ages * d);
  settle(g, WEAR.settles * d, WEAR.dustTop);
  for (const t of things(g)) {
    if (t.mending === undefined) continue;
    const step = d * mendPace(g, t);
    if (step < t.mending) { t.harm = harmOf(t) * (1 - step / t.mending); t.mending -= step; continue; }
    delete t.mending; delete t.harm;
    done(t);
  }
}
/** The commander at work with the brush. Only in play. */
export function runSweep(g: Game, d: number): void {
  const t = g.sweep;
  if (!t) return;
  const { at, reach, name } = about(t);
  if (g.s.inRover || distance(at, me(g)) > reach + WEAR.sweepReach) { g.sweep = null; g.events.push({ type: 'toast', text: 'You stopped brushing. Stay close to it' }); return; }
  t.dust = dustOf(t) - d / WEAR.sweep;
  if (t.dust > 0) return;
  delete t.dust;
  g.sweep = null;
  g.events.push({ type: 'toast', text: `${name}: clean again` }, { type: 'sound', name: 'online' }, { type: 'save' });
}

/** In a word or two, for a menu. */
export const condition = (t: Worn): string => { const h = harmOf(t); return h >= 1 ? 'Broken' : h >= 0.7 ? 'Badly damaged' : h >= WEAR.slow ? 'Damaged' : h >= 0.15 ? 'Worn' : 'Good'; };
export const cover = (t: Worn): string => { const d = dustOf(t); return d >= 0.6 ? 'Buried in sand' : d > WEAR.dustTop + 0.02 ? 'Sandy' : d >= 0.1 ? 'Dusty' : 'Clean'; };
