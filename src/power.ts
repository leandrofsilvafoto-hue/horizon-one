// Power: which buildings share cables, how many kilowatts each group makes and uses, and how many kilowatt hours it stores. No drawing here.
import { BLD, DAY, GAIN, HOUR, POWER_ORDER, TUNE, type BuildingKind } from './data.ts';
import { clamp, distance, type Point } from './maths.ts';
import { SHIP, levelOf, type Building, type Cable, type State } from './state.ts';
import { chargerFor, rovers, sunShare, type Game } from './game.ts';
import { isMachine, rigBusy } from './underground.ts';
import { cellOf } from './vehicles.ts';
import { inField, postWorks } from './defenses.ts';
import { broken, fitness, throughDust } from './wear.ts';

/**
 * Everything joined by cables, directly or through each other. made and used in kW, stored and size in kWh.
 * net: made minus used, so what goes into the batteries or comes out. served: what each building gets: 0 nothing, 1 enough to stay on, 2 enough to work.
 * saving: the batteries are down to the reserve, so machines wait. empty: they ran dry.
 * level sums it up: 0 all on, 1 some machines wait for power, 2 some buildings are dark.
 */
export type Grid = { ids: number[]; stored: number; size: number; made: number; used: number; net: number; served: Map<number, 0 | 1 | 2>; charging: number; saving: boolean; empty: boolean; level: 0 | 1 | 2 };

export const buildingById = (s: State, id: number): Building | null => s.buildings.find(b => b.id === id) ?? null;
/** Where a cable end is. The ship is in the middle of the base. */
export const placeOf = (s: State, id: number): (Point & { radius: number }) | null => {
  if (id === SHIP) return { x: 0, z: 0, radius: 6 };
  const b = buildingById(s, id);
  return b && { x: b.x, z: b.z, radius: BLD[b.kind].radius };
};
export const cablesOf = (s: State, id: number) => s.cables.filter(c => c.a === id || c.b === id);
export const cableBetween = (s: State, a: number, b: number) => s.cables.find(c => (c.a === a && c.b === b) || (c.a === b && c.b === a)) ?? null;
/** Metres of cable between two places, edge to edge. */
export const cableLength = (s: State, a: number, b: number) => {
  const p = placeOf(s, a)!, q = placeOf(s, b)!;
  return Math.max(1, distance(p, q) - p.radius - q.radius);
};
export const cablePieces = (metres: number) => Math.ceil(metres / TUNE.cablePiece);

/** Sort every building into groups. */
export function findGroups(buildings: Building[], cables: Cable[]): number[][] {
  const near = new Map<number, number[]>([[SHIP, []], ...buildings.map(b => [b.id, []] as [number, number[]])]);
  for (const c of cables) { near.get(c.a)?.push(c.b); near.get(c.b)?.push(c.a); }
  const seen = new Set<number>(), groups: number[][] = [];
  for (const first of near.keys()) {
    if (seen.has(first)) continue;
    const group = [first];
    seen.add(first);
    for (const id of group) for (const next of near.get(id)!) if (!seen.has(next)) { seen.add(next); group.push(next); }
    groups.push(group);
  }
  return groups;
}

/** Kilowatts a finished building makes. sun: 0 to 1. */
export const makes = (b: Building, sun: number) => Math.max(0, BLD[b.kind].power) * fitness(b) * (b.kind === 'solar' ? throughDust(b) * sun * GAIN.solar[levelOf(b) - 1] : b.kind === 'reactor' ? GAIN.reactor[levelOf(b) - 1] : 1);
/** Kilowatts it uses, or would use if there were enough. */
export const uses = (b: Building, busy: boolean) => b.built < 1 || b.off || broken(b) ? 0 : (Math.max(0, -BLD[b.kind].power) + (busy ? BLD[b.kind].work ?? 0 : 0)) * GAIN.upkeep[levelOf(b) - 1];
/** Kilowatt hours one battery bank holds. A broken one loses what was in it. */
export const bankSize = (b: Building) => broken(b) ? 0 : TUNE.batteryPower * GAIN.battery[levelOf(b) - 1];
/** Only buildings that use power have a switch. */
export const hasSwitch = (kind: BuildingKind) => BLD[kind].power < 0 || !!BLD[kind].work;
const rank = new Map(POWER_ORDER.map((k, i) => [k, i]));

type Load = { id: number; idle: number; work: number };
/** What a group asks for: first in line first. */
const loadsOf = (parts: Building[], working: (b: Building) => boolean): Load[] => parts.filter(b => hasSwitch(b.kind) && !b.off && !broken(b))
  .sort((a, b) => (rank.get(a.kind) ?? 99) - (rank.get(b.kind) ?? 99) || a.id - b.id)
  .map(b => { const idle = uses(b, false); return { id: b.id, idle, work: working(b) ? uses(b, true) - idle : 0 }; });

type Tank = Pick<Grid, 'stored' | 'size' | 'saving' | 'empty'>;
/** Hand out the power for one moment. Sets tank.saving and tank.empty, and returns the kilowatts used and who gets what. rovers: kW asked for by charging ones, which come last. */
function share(tank: Tank, made: number, loads: Load[], rovers: number, reserve: number): { used: number; charging: number; served: Map<number, 0 | 1 | 2> } {
  const idle = loads.reduce((n, l) => n + l.idle, 0), floor = tank.size * reserve, served = new Map<number, 0 | 1 | 2>();
  if (made >= idle || tank.stored >= Math.max(TUNE.powerRestart, tank.size * 0.1)) tank.empty = false; else if (tank.stored <= 0) tank.empty = true;
  // A gap between stopping and starting, so machines do not flicker on and off.
  if (tank.stored <= floor) tank.saving = true; else if (tank.stored >= floor + Math.min(tank.size - floor, Math.max(2, tank.size * 0.05))) tank.saving = false;
  let used = 0;
  // From the batteries everyone stays on. Without them, the sun and the ship carry as many as they can.
  const dead = made <= 0 && tank.stored <= 0;
  for (const l of loads) { const on = !dead && (!tank.empty || used + l.idle <= made + 1e-9); if (on) used += l.idle; served.set(l.id, on ? 1 : 0); }
  // While saving, spare power fills the reserve first. Without a reserve, machines may use what is spare.
  const spare = (kw: number) => !tank.saving || (floor <= 0 && used + kw <= made + 1e-9);
  for (const l of loads) if (served.get(l.id) && spare(l.work)) { used += l.work; served.set(l.id, 2); }
  const charging = rovers && !tank.empty ? tank.saving ? Math.max(0, floor <= 0 ? Math.min(rovers, made - used) : 0) : rovers : 0;
  return { used: used + charging, charging, served };
}

/** Make, use and store power for one step of any length up to a quarter of an hour on Veyra. sun: 0 to 1. working: this building has a job that wants power. */
export function runPower(g: Game, d: number, sun: number, working: (b: Building) => boolean): void {
  const s = g.s, key = s.cables.map(c => c.a + '-' + c.b).join() + ':' + s.buildings.map(b => b.id).join();
  if (key !== g.wiring) {
    g.wiring = key;
    const old = g.grids;
    g.grids = new Map();
    for (const ids of findGroups(s.buildings, s.cables)) {
      const was = old.get(ids[0]), grid: Grid = { ids, stored: 0, size: 0, made: 0, used: 0, net: 0, served: new Map(), charging: 0, saving: was?.saving ?? false, empty: was?.empty ?? false, level: was?.level ?? 0 };
      for (const id of ids) g.grids.set(id, grid);
    }
  }
  const byId = new Map(s.buildings.map(b => [b.id, b]));
  const flat = rovers(s).filter(r => r.charge < 1).map(r => ({ r, at: chargerFor(g, r) }));
  for (const grid of new Set(g.grids.values())) {
    const parts = grid.ids.map(id => byId.get(id)).filter(b => !!b && b.built >= 1) as Building[], ship = grid.ids.includes(SHIP), banks = parts.filter(b => b.kind === 'battery');
    const waiting = flat.filter(o => o.at !== null && g.grids.get(o.at) === grid);
    grid.made = (ship ? TUNE.shipMakes : 0) + parts.reduce((n, b) => n + makes(b, sun), 0);
    grid.size = (ship ? TUNE.basePower : 0) + banks.reduce((n, b) => n + bankSize(b), 0);
    grid.stored = (ship ? s.power : 0) + banks.reduce((n, b) => n + b.charge, 0);
    const loads = loadsOf(parts, working), out = share(grid, grid.made, loads, waiting.length * TUNE.charger, s.reserve);
    Object.assign(grid, out);
    grid.net = grid.made - grid.used;
    grid.level = loads.some(l => !out.served.get(l.id)) ? 2 : loads.some(l => l.work && out.served.get(l.id) !== 2) ? 1 : 0;
    const full = grid.size ? clamp(grid.stored + grid.net * d / HOUR, 0, grid.size) / grid.size : 0;
    grid.stored = full * grid.size;
    if (ship) s.power = full * TUNE.basePower;
    for (const b of banks) b.charge = full * bankSize(b);
    for (const { r } of waiting) r.charge = Math.min(1, r.charge + out.charging / waiting.length * d / HOUR / cellOf(s.upgrades, r));
  }
}

/** Who makes and uses the power on a line right now, the largest first. amount: kW made (+) or used (-) by all of that kind together. */
export function powerList(g: Game, id: number, sun: number): { name: string; count: number; amount: number }[] {
  const grid = gridOf(g, id), list = new Map<string, { name: string; count: number; amount: number }>();
  const add = (name: string, amount: number, count = 1) => { const e = list.get(name) ?? { name, count: 0, amount: 0 }; e.count += count; e.amount += amount; list.set(name, e); };
  if (grid.ids.includes(SHIP)) add('Ship', TUNE.shipMakes);
  for (const b of g.s.buildings) {
    if (b.built < 1 || b.kind === 'battery' || !grid.ids.includes(b.id)) continue;
    add(BLD[b.kind].name, BLD[b.kind].power > 0 ? makes(b, sun) : -usesNow(g, b));
  }
  if (grid.charging) add('Vehicles charging', -grid.charging, 0);
  return [...list.values()].sort((a, b) => Math.sign(b.amount) - Math.sign(a.amount) || Math.abs(b.amount) - Math.abs(a.amount));
}
const wantsWork = (g: Game) => (b: Building) => postWorks(g, b) || b.jobs.some(j => j.paid) || rigBusy(g, b) || g.s.body?.bed === b.id;
/** Kilowatts a building draws at this moment. */
export const usesNow = (g: Game, b: Building): number => { const got = gridOf(g, b.id).served.get(b.id) ?? 0; return got ? uses(b, got === 2 && wantsWork(g)(b)) : 0; };

/**
 * The next 24 hours on a line, if everything goes on as it is now. points: share of the batteries, one for every quarter of an hour.
 * dark, saving: hours until something goes dark, or until machines have to wait, or null.
 */
export function forecast(g: Game, grid: Grid): { points: number[]; dark: number | null; saving: number | null } {
  const parts = g.s.buildings.filter(b => b.built >= 1 && grid.ids.includes(b.id)), loads = loadsOf(parts, wantsWork(g)), steady = (grid.ids.includes(SHIP) ? TUNE.shipMakes : 0) + parts.reduce((n, b) => n + (b.kind === 'solar' ? 0 : makes(b, 1)), 0), solar = parts.reduce((n, b) => n + (b.kind === 'solar' ? makes(b, 1) : 0), 0);
  const tank: Tank = { stored: grid.stored, size: grid.size, saving: grid.saving, empty: grid.empty }, points: number[] = [], works = loads.some(l => l.work);
  let dark: number | null = null, saving: number | null = null;
  for (let i = 0; i <= 96; i++) {
    const made = steady + solar * sunShare({ time: g.s.time + i / 96 * DAY, big: g.s.big }), out = share(tank, made, loads, 0, g.s.reserve);
    points.push(tank.size ? tank.stored / tank.size : 0);
    if (dark === null && loads.some(l => l.idle && !out.served.get(l.id))) dark = i / 4;
    if (saving === null && works && loads.some(l => l.work && out.served.get(l.id) !== 2)) saving = i / 4;
    tank.stored = clamp(tank.stored + (made - out.used) / 4, 0, tank.size);
  }
  return { points, dark, saving };
}

const NONE: Grid = { ids: [], stored: 0, size: 0, made: 0, used: 0, net: 0, served: new Map(), charging: 0, saving: false, empty: false, level: 0 };
/** The group a building is in. SHIP for the main base. */
export const gridOf = (g: Game, id: number): Grid => g.grids.get(id) ?? NONE;
/** Its lights are on. */
export const isPowered = (g: Game, b: Building) => b.built >= 1 && !b.off && !broken(b) && (!hasSwitch(b.kind) || (gridOf(g, b.id).served.get(b.id) ?? 0) > 0);
/** It has enough power to make things. */
export const canWork = (g: Game, b: Building) => b.built >= 1 && !b.off && gridOf(g, b.id).served.get(b.id) === 2;
/** Turn a building off to save power, or back on. */
export function flip(g: Game, b: Building): void {
  if (!hasSwitch(b.kind)) return;
  if (b.off) delete b.off; else b.off = true;
  g.events.push({ type: 'sound', name: 'rotate' }, { type: 'save' });
}
/** Why a building is not running, in words for the player, or '' when all is well. */
export function whyOff(g: Game, b: Building): string {
  if (b.built < 1) return 'Still being built';
  if (broken(b)) return b.mending === undefined ? 'Broken. It needs a repair' : 'Broken, being repaired';
  if (b.off) return 'Switched off';
  if (b.kind === 'lamp') return inField(g, b) ? '' : `No building with power within ${TUNE.lampReach} m`;
  const grid = gridOf(g, b.id), linked = cablesOf(g.s, b.id).length > 0;
  if (!hasSwitch(b.kind)) return linked || b.kind === 'reactor' ? '' : 'No cable connected';
  const got = grid.served.get(b.id) ?? 0;
  if (!linked && got < 2) return 'No cable connected';
  if (!got) return 'Not enough power left for it';
  if (got === 1 && (b.jobs.length || isMachine(b.kind))) return grid.saving && grid.size ? 'Waiting, the batteries are down to the reserve' : 'Too little power to work';
  return '';
}

/** What the lights at both ends of a cable show. Null while a building there is still going up. */
export type Lights = { a: boolean; b: boolean } | null;
/**
 * Green where power is on, red where it is not. The end at a solar array is red as soon as it stops making power, and so is the far end,
 * unless power still runs through that array to something else.
 */
export function cableLights(g: Game, sun: number): Lights[] {
  const s = g.s, byId = new Map(s.buildings.map(b => [b.id, b]));
  const asleep = new Set(s.buildings.filter(b => b.kind === 'solar' && b.built >= 1 && sun <= 0).map(b => b.id)), near = new Map<number, number[]>();
  for (const c of s.cables) { near.set(c.a, [...near.get(c.a) ?? [], c.b]); near.set(c.b, [...near.get(c.b) ?? [], c.a]); }
  const idle = new Set<number>(), seen = new Set<number>();
  for (const first of asleep) {
    if (seen.has(first)) continue;
    const field = [first], beyond = new Set<number>();
    seen.add(first);
    for (const id of field) for (const n of near.get(id) ?? []) if (!asleep.has(n)) beyond.add(n); else if (!seen.has(n)) { seen.add(n); field.push(n); }
    if (beyond.size < 2) { field.forEach(id => idle.add(id)); continue; }
    // Power may pass through this field. Only its loose ends sleep.
    for (let again = true; again;) { again = false; for (const id of field) if (!idle.has(id) && (near.get(id) ?? []).filter(n => !idle.has(n)).length < 2) { idle.add(id); again = true; } }
  }
  const on = (id: number) => {
    if (asleep.has(id)) return false;
    const grid = gridOf(g, id), b = byId.get(id);
    if (grid.made <= 0 && grid.stored <= 0) return false;
    return !b || !hasSwitch(b.kind) || isPowered(g, b);
  };
  return s.cables.map(c => {
    if ([c.a, c.b].some(id => id !== SHIP && (byId.get(id)?.built ?? 0) < 1)) return null;
    return idle.has(c.a) || idle.has(c.b) ? { a: false, b: false } : { a: on(c.a), b: on(c.b) };
  });
}
