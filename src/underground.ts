// Machines that stand on something and gather it by themselves: mining rigs on deposits deep under the ground, found with a
// ground scanner, and organic collectors on the vents of thermal fields and frozen springs. No drawing here.
// Saves store their ids, so never change the order or the random sequence below. Add new ones at the end.
import { DIG, GAIN, RES, TUNE, ZERO, type BuildingKind, type DepositKind } from './data.ts';
import type { Game } from './game.ts';
import { distance, type Point } from './maths.ts';
import { mines } from './mines.ts';
import { depositSpots, roughness } from './planet.ts';
import { gridOf } from './power.ts';
import { fields } from './vents.ts';
import { levelOf, type Building, type State } from './state.ts';

export type Machine = 'rig' | 'collector';
/** What a machine stands on. vent: a hole in a field, for a collector. It never runs out. */
export type Seam = Point & { id: number; kind: DepositKind | 'organics'; full: number; vent?: true };
/** Clear of the surface deposits (0 to 999) and the veins in the mines (from 1000), which share the list of what has been found. */
const FIRST = 2000;
/** Mineral, metres from the ship, units. */
const WANTED: [DepositKind, number, number][] = [
  ['iron', 58, 500], ['copper', 78, 400], ['silica', 84, 450], ['ice', 100, 400], ['lithium', 122, 300], ['iron', 140, 700], ['titan', 150, 350], ['copper', 175, 550], ['silica', 185, 600],
  ['titan', 205, 450], ['uranium', 215, 180], ['lithium', 225, 400], ['iridium', 235, 160], ['iron', 245, 900], ['ice', 255, 600], ['titan', 270, 600], ['uranium', 285, 260], ['iridium', 300, 240],
  // Since the map grew: larger ones, further out.
  ['iron', 390, 1600], ['copper', 430, 1300], ['silica', 470, 1500], ['ice', 500, 1300], ['lithium', 540, 1000], ['titan', 580, 1200], ['iron', 620, 2200], ['uranium', 650, 600], ['copper', 680, 1800], ['iridium', 700, 550], ['lithium', 730, 1400], ['titan', 750, 1700], ['uranium', 770, 800], ['iridium', 780, 750],
];
export const seams: Seam[] = [];
let seed = 90210;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
for (const [kind, far, full] of WANTED) for (let tries = 0; tries < 400; tries++) {
  const a = random() * 6.28, d = far + (random() - 0.5) * 12, x = Math.sin(a) * d, z = Math.cos(a) * d, at = { x, z };
  if (roughness(x, z, 5) > 1.4 || distance(at, ZERO) < 35 || mines.some(m => distance(m, at) < 32) || depositSpots.some(o => (!o.bare || o.late) && distance(o, at) < 9) || seams.some(o => distance(o, at) < 45) || fields.some(f => distance(f, at) < f.radius + 12)) continue;
  seams.push({ id: FIRST + seams.length, kind, x, z, full });
  break;
}

const ventSeams: Seam[] = fields.flatMap(f => f.vents.map(v => ({ ...v, kind: f.kind === 'ice' ? 'ice' as const : 'organics' as const, full: Infinity, vent: true as const })));
/** Everything a machine can stand on. */
export const spotsFor = (kind: Machine): Seam[] => kind === 'rig' ? seams : ventSeams;
export const isMachine = (kind: BuildingKind): kind is Machine => kind === 'rig' || kind === 'collector';
export const seamOf = (b: Building): Seam | null => (b.kind === 'collector' ? ventSeams : seams).find(o => o.id === b.seam) ?? null;
/** Units still down there. */
export const leftIn = (s: State, seam: Seam): number => Math.max(0, seam.full - (s.seams?.[seam.id] ?? 0));
export const seamsKnown = (g: Game): Seam[] => seams.filter(o => g.found.has(o.id));
/** Found, not empty, and no rig on it yet. */
export const isFree = (g: Game, seam: Seam): boolean => g.found.has(seam.id) && leftIn(g.s, seam) > 0 && !g.s.buildings.some(b => b.seam === seam.id);
/** The nearest one waiting for a rig. */
export const nearestSeam = (g: Game, p: Point, reach = Infinity, kind: Machine = 'rig'): Seam | null => spotsFor(kind).filter(o => isFree(g, o) && distance(o, p) < reach).sort((a, b) => distance(a, p) - distance(b, p))[0] ?? null;

/** The rig level that reaches a mineral. */
export const rigLevelFor = (kind: Seam['kind']): 1 | 2 | 3 => kind === 'organics' ? 1 : Math.max(1, DIG[kind].tier - 1) as 1 | 2 | 3;
export const binSize = (b: Building): number => (b.kind === 'rig' ? GAIN.bin : GAIN.jar)[levelOf(b) - 1];
/** How full the ore bin of a rig is, 0 to 1. */
export const binShare = (b: Building): number => Math.min(1, (b.ore ?? 0) / binSize(b));
/** Seconds a machine takes for one unit. Harder minerals take longer, and ice comes up faster than anything grows. */
export const rigTime = (b: Building): number => { const seam = seamOf(b); if (b.kind === 'collector') return GAIN.skim[levelOf(b) - 1] * (seam?.kind === 'ice' ? 0.6 : 1); return GAIN.dig[levelOf(b) - 1] * (seam && seam.kind !== 'organics' ? 1 + 0.25 * (DIG[seam.kind].tier - 1) : 1); };

/** Why a finished machine stands still, power aside, in words for the player, or ''. */
export function rigProblem(g: Game, b: Building): string {
  const seam = isMachine(b.kind) && b.built >= 1 ? seamOf(b) : null;
  if (!seam) return '';
  if (levelOf(b) < rigLevelFor(seam.kind)) return `${RES[seam.kind].name} needs a level ${rigLevelFor(seam.kind)} rig`;
  if (!leftIn(g.s, seam)) return 'This deposit is empty';
  return (b.ore ?? 0) >= binSize(b) ? `The ${b.kind === 'rig' ? 'ore bin' : 'tank'} is full` : '';
}
/** It has something to do, whether or not there is power for it. */
export const rigBusy = (g: Game, b: Building): boolean => isMachine(b.kind) && b.built >= 1 && !rigProblem(g, b);
/** Is it digging right now? */
export const rigWorking = (g: Game, b: Building): boolean => rigBusy(g, b) && gridOf(g, b.id).level === 0;

export const collectorWorking = rigWorking;

/** Every machine works for one step. */
export function runRigs(g: Game, d: number): void {
  for (const b of g.s.buildings) {
    if (!rigWorking(g, b)) continue;
    const timer = (g.rigTimers.get(b.id) ?? 0) + d, time = rigTime(b);
    g.rigTimers.set(b.id, timer < time ? timer : timer - time);
    if (timer < time) continue;
    b.ore = (b.ore ?? 0) + 1;
    if (b.kind === 'collector') continue;
    const dug = g.s.seams ??= {};
    dug[b.seam!] = (dug[b.seam!] ?? 0) + 1;
  }
}
/** Take ore out of a rig's bin. Returns how many units and of what. */
export function emptyBin(b: Building, room: number): { kind: Seam['kind']; count: number } | null {
  const seam = seamOf(b), count = Math.min(b.ore ?? 0, room);
  if (!seam || count <= 0) return null;
  b.ore! -= count;
  return { kind: seam.kind, count };
}
/** Near enough to a rig to load up. */
export const atRig = (g: Game, p: Point): Building | null => g.s.buildings.find(b => isMachine(b.kind) && b.built >= 1 && distance(b, p) < TUNE.rigReach) ?? null;
