// Power: which buildings share cables, how much each group makes, uses and stores. No drawing here.
import { BLD, GAIN, TUNE } from './data.ts';
import { clamp, distance, type Point } from './maths.ts';
import { SHIP, levelOf, type Building, type Cable, type State } from './state.ts';
import type { Game } from './game.ts';
import { isMachine, rigBusy } from './underground.ts';

/**
 * Everything joined by cables, directly or through each other.
 * net: made minus used right now. level: 0 all on, 1 machines stopped to save power, 2 everything off.
 */
export type Grid = { ids: number[]; stored: number; size: number; net: number; level: 0 | 1 | 2 };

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

/** Power a finished building makes. sun: 0 to 1. */
export const makes = (b: Building, sun: number) => Math.max(0, BLD[b.kind].power) * (b.kind === 'solar' ? sun * GAIN.solar[levelOf(b) - 1] : b.kind === 'reactor' ? GAIN.reactor[levelOf(b) - 1] : 1);
/** Power it uses right now, or would use if there were enough. */
export const uses = (b: Building, busy: boolean) => b.built < 1 ? 0 : (Math.max(0, -BLD[b.kind].power) + (busy ? BLD[b.kind].work ?? 0 : 0)) * GAIN.upkeep[levelOf(b) - 1];
/** What one battery bank holds. */
export const bankSize = (b: Building) => TUNE.batteryPower * GAIN.battery[levelOf(b) - 1];
/** Make, use and store power for one step. sun: 0 to 1. working: this building has a job that wants power. */
export function runPower(g: Game, d: number, sun: number, working: (b: Building) => boolean): void {
  const s = g.s, key = s.cables.map(c => c.a + '-' + c.b).join() + ':' + s.buildings.length;
  if (key !== g.wiring) {
    g.wiring = key;
    const old = g.grids;
    g.grids = new Map();
    for (const ids of findGroups(s.buildings, s.cables)) {
      const grid: Grid = { ids, stored: 0, size: 0, net: 0, level: old.get(ids[0])?.level ?? 0 };
      for (const id of ids) g.grids.set(id, grid);
    }
  }
  const byId = new Map(s.buildings.map(b => [b.id, b]));
  for (const grid of new Set(g.grids.values())) {
    const parts = grid.ids.map(id => byId.get(id)).filter(b => !!b && b.built >= 1) as Building[], ship = grid.ids.includes(SHIP), banks = parts.filter(b => b.kind === 'battery');
    let made = ship ? TUNE.shipMakes : 0, idle = 0, work = 0;
    for (const b of parts) {
      const quiet = uses(b, false);
      made += makes(b, sun);
      idle += quiet;
      if (working(b)) work += uses(b, true) - quiet;
    }
    grid.size = (ship ? TUNE.basePower : 0) + banks.reduce((n, b) => n + bankSize(b), 0);
    grid.stored = (ship ? s.power : 0) + banks.reduce((n, b) => n + b.charge, 0);
    // Machines stop first, so the air lasts longer. A dead group needs a little charge before it starts again.
    if (made >= idle + work || grid.stored >= TUNE.powerRestart) grid.level = 0;
    else if (grid.stored <= 0) grid.level = made >= idle ? 1 : 2;
    grid.net = made - (grid.level < 2 ? idle : 0) - (grid.level < 1 ? work : 0);
    const share = grid.size ? clamp(grid.stored + grid.net * d * TUNE.powerRate, 0, grid.size) / grid.size : 0;
    grid.stored = share * grid.size;
    if (ship) s.power = share * TUNE.basePower;
    for (const b of banks) b.charge = share * bankSize(b);
  }
}

/** Who makes and uses the power on a line right now, the largest first. amount: made (+) or used (-) by all of that kind together. */
export function powerList(g: Game, id: number, sun: number): { name: string; count: number; amount: number }[] {
  const grid = gridOf(g, id), list = new Map<string, { name: string; count: number; amount: number }>();
  const add = (name: string, amount: number) => { const e = list.get(name) ?? { name, count: 0, amount: 0 }; e.count++; e.amount += amount; list.set(name, e); };
  if (grid.ids.includes(SHIP)) add('Ship', TUNE.shipMakes);
  for (const b of g.s.buildings) {
    if (b.built < 1 || b.kind === 'battery' || !grid.ids.includes(b.id)) continue;
    add(BLD[b.kind].name, BLD[b.kind].power > 0 ? makes(b, sun) : grid.level === 2 ? 0 : -uses(b, grid.level === 0 && (b.jobs.some(j => j.paid) || rigBusy(g, b))));
  }
  return [...list.values()].sort((a, b) => Math.sign(b.amount) - Math.sign(a.amount) || Math.abs(b.amount) - Math.abs(a.amount));
}

const NONE: Grid = { ids: [], stored: 0, size: 0, net: 0, level: 0 };
/** The group a building is in. SHIP for the main base. */
export const gridOf = (g: Game, id: number): Grid => g.grids.get(id) ?? NONE;
/** Its lights are on. */
export const isPowered = (g: Game, b: Building) => b.built >= 1 && gridOf(g, b.id).level < 2;
/** Why a building is not running, in words for the player, or '' when all is well. */
export function whyOff(g: Game, b: Building): string {
  if (b.built < 1) return 'Still being built';
  const grid = gridOf(g, b.id), linked = cablesOf(g.s, b.id).length > 0;
  if (!linked && (grid.level > 0 || b.kind === 'solar' || b.kind === 'battery')) return 'No cable connected';
  if (grid.level === 2) return 'No power left on this line';
  if (grid.level === 1 && (b.jobs.length || isMachine(b.kind))) return 'Too little power to work';
  return '';
}
