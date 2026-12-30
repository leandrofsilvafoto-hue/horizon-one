// Large deposits deep under the ground. A ground scanner finds them and a mining rig on top digs them out. No drawing here.
// Saves store their ids, so never change the order or the random sequence below. Add new ones at the end.
import { DIG, GAIN, RES, TUNE, ZERO, type DepositKind } from './data.ts';
import type { Game } from './game.ts';
import { distance, type Point } from './maths.ts';
import { mines } from './mines.ts';
import { depositSpots, roughness } from './planet.ts';
import { gridOf } from './power.ts';
import { levelOf, type Building, type State } from './state.ts';

export type Seam = Point & { id: number; kind: DepositKind; full: number };
/** Clear of the surface deposits (0 to 999) and the veins in the mines (from 1000), which share the list of what has been found. */
const FIRST = 2000;
/** Mineral, metres from the ship, units. */
const WANTED: [DepositKind, number, number][] = [
  ['iron', 58, 500], ['copper', 78, 400], ['silica', 84, 450], ['ice', 100, 400], ['lithium', 122, 300], ['iron', 140, 700], ['titan', 150, 350], ['copper', 175, 550], ['silica', 185, 600],
  ['titan', 205, 450], ['uranium', 215, 180], ['lithium', 225, 400], ['iridium', 235, 160], ['iron', 245, 900], ['ice', 255, 600], ['titan', 270, 600], ['uranium', 285, 260], ['iridium', 300, 240],
];
export const seams: Seam[] = [];
let seed = 90210;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
for (const [kind, far, full] of WANTED) for (let tries = 0; tries < 400; tries++) {
  const a = random() * 6.28, d = far + (random() - 0.5) * 12, x = Math.sin(a) * d, z = Math.cos(a) * d, at = { x, z };
  if (roughness(x, z, 5) > 1.4 || distance(at, ZERO) < 35 || mines.some(m => distance(m, at) < 32) || depositSpots.some(o => !o.bare && distance(o, at) < 9) || seams.some(o => distance(o, at) < 45)) continue;
  seams.push({ id: FIRST + seams.length, kind, x, z, full });
  break;
}

export const seamOf = (b: Building): Seam | null => seams.find(o => o.id === b.seam) ?? null;
/** Units still down there. */
export const leftIn = (s: State, seam: Seam): number => Math.max(0, seam.full - (s.seams?.[seam.id] ?? 0));
export const seamsKnown = (g: Game): Seam[] => seams.filter(o => g.found.has(o.id));
/** Found, not empty, and no rig on it yet. */
export const isFree = (g: Game, seam: Seam): boolean => g.found.has(seam.id) && leftIn(g.s, seam) > 0 && !g.s.buildings.some(b => b.seam === seam.id);
/** The nearest one waiting for a rig. */
export const nearestSeam = (g: Game, p: Point, reach = Infinity): Seam | null => seams.filter(o => isFree(g, o) && distance(o, p) < reach).sort((a, b) => distance(a, p) - distance(b, p))[0] ?? null;

/** The rig level that reaches a mineral. */
export const rigLevelFor = (kind: DepositKind): 1 | 2 | 3 => Math.max(1, DIG[kind].tier - 1) as 1 | 2 | 3;
export const binSize = (b: Building): number => GAIN.bin[levelOf(b) - 1];
/** How full the ore bin of a rig is, 0 to 1. */
export const binShare = (b: Building): number => Math.min(1, (b.ore ?? 0) / binSize(b));
/** Seconds a rig takes for one unit. Harder minerals take longer. */
export const rigTime = (b: Building): number => { const seam = seamOf(b); return GAIN.dig[levelOf(b) - 1] * (seam ? 1 + 0.25 * (DIG[seam.kind].tier - 1) : 1); };

/** Why a finished rig stands still, power aside, in words for the player, or ''. */
export function rigProblem(g: Game, b: Building): string {
  const seam = b.kind === 'rig' && b.built >= 1 ? seamOf(b) : null;
  if (!seam) return '';
  if (levelOf(b) < rigLevelFor(seam.kind)) return `${RES[seam.kind].name} needs a level ${rigLevelFor(seam.kind)} rig`;
  if (!leftIn(g.s, seam)) return 'This deposit is empty';
  return (b.ore ?? 0) >= binSize(b) ? 'The ore bin is full' : '';
}
/** It has something to do, whether or not there is power for it. */
export const rigBusy = (g: Game, b: Building): boolean => b.kind === 'rig' && b.built >= 1 && !rigProblem(g, b);
/** Is it digging right now? */
export const rigWorking = (g: Game, b: Building): boolean => rigBusy(g, b) && gridOf(g, b.id).level === 0;

/** Every rig digs for one step. */
export function runRigs(g: Game, d: number): void {
  for (const b of g.s.buildings) {
    if (!rigWorking(g, b)) continue;
    const timer = (g.rigTimers.get(b.id) ?? 0) + d, time = rigTime(b);
    g.rigTimers.set(b.id, timer < time ? timer : timer - time);
    if (timer < time) continue;
    b.ore = (b.ore ?? 0) + 1;
    const dug = g.s.seams ??= {};
    dug[b.seam!] = (dug[b.seam!] ?? 0) + 1;
  }
}
/** Take ore out of a rig's bin. Returns how many units and of what. */
export function emptyBin(b: Building, room: number): { kind: DepositKind; count: number } | null {
  const seam = seamOf(b), count = Math.min(b.ore ?? 0, room);
  if (!seam || count <= 0) return null;
  b.ore! -= count;
  return { kind: seam.kind, count };
}
/** Near enough to a rig to load up. */
export const atRig = (g: Game, p: Point): Building | null => g.s.buildings.find(b => b.kind === 'rig' && b.built >= 1 && distance(b, p) < TUNE.rigReach) ?? null;
