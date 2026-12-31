// Machines that stand on something and gather it by themselves: mining rigs on deposits deep under the ground, found with a
// ground scanner, and collectors on the vents of thermal fields and frozen springs, for organics and water. No drawing here.
// Saves store their ids, so never change the order or the random sequence below. Add new ones at the end.
import { DIG, GAIN, RES, ZERO, type BuildingKind, type DepositKind } from './data.ts';
import { pace, type Game } from './game.ts';
import { distance, type Point } from './maths.ts';
import { mines } from './mines.ts';
import { depositSpots, roughness } from './planet.ts';
import { canWork } from './power.ts';
import { fields } from './vents.ts';
import { levelOf, trayOf, type Building, type State } from './state.ts';
import { crags } from './crags.ts';
import { quarryDigs } from './digging.ts';
import { PILLARS, pillarLeft, quarrySpots } from './pillars.ts';

export type Machine = 'rig' | 'collector' | 'well' | 'quarry';
/** What a machine stands on. vent: a hole in a field, for a collector. It never runs out. angle: the way the machine has to face, for a quarry. */
export type Seam = Point & { id: number; kind: DepositKind | 'organics' | 'water'; full: number; vent?: true; angle?: number };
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

const ventSeams: Seam[] = fields.flatMap(f => f.vents.map(v => ({ ...v, kind: f.kind === 'ice' ? 'water' as const : 'organics' as const, full: Infinity, vent: true as const })));
const yards: Seam[] = quarrySpots.map(({ id, x, z, angle }) => ({ id, kind: 'stone', x, z, angle, full: Infinity }));
/** The rock pillar a quarry works on. */
export const pitOf = (b: Building): Point | null => quarrySpots.find(o => o.id === b.seam)?.pit ?? null;
/** Everything a machine can stand on. */
export const spotsFor = (kind: Machine): Seam[] => kind === 'rig' ? seams : kind === 'quarry' ? yards : ventSeams.filter(o => (o.kind === 'water') === (kind === 'well'));
export const isMachine = (kind: BuildingKind): kind is Machine => kind === 'rig' || kind === 'collector' || kind === 'well' || kind === 'quarry';
export const seamOf = (b: Building): Seam | null => (b.kind === 'rig' ? seams : b.kind === 'quarry' ? yards : ventSeams).find(o => o.id === b.seam) ?? null;
/** Units still down there. */
export const leftIn = (s: State, seam: Seam): number => Math.max(0, seam.full - (s.seams?.[seam.id] ?? 0));
export const seamsKnown = (g: Game): Seam[] => seams.filter(o => g.found.has(o.id));
/** Found, not empty, and no rig on it yet. */
export const isFree = (g: Game, seam: Seam): boolean => (seam.id >= PILLARS ? pillarLeft(g.s, crags[seam.id - PILLARS]) > 0 : g.found.has(seam.id) && leftIn(g.s, seam) > 0) && !g.s.buildings.some(b => b.seam === seam.id);
/** The nearest one waiting for a rig. */
export const nearestSeam = (g: Game, p: Point, reach = Infinity, kind: Machine = 'rig'): Seam | null => spotsFor(kind).filter(o => isFree(g, o) && distance(o, p) < reach).sort((a, b) => distance(a, p) - distance(b, p))[0] ?? null;

/** The rig level that reaches a mineral. */
export const rigLevelFor = (kind: Seam['kind']): 1 | 2 | 3 => kind === 'organics' || kind === 'water' ? 1 : Math.max(1, DIG[kind].tier - 1) as 1 | 2 | 3;
export const binSize = (b: Building): number => (b.kind === 'rig' ? GAIN.bin : b.kind === 'quarry' ? GAIN.yard : GAIN.jar)[levelOf(b) - 1];
/** How full the ore bin of a rig is, 0 to 1. */
export const inBin = (b: Building): number => b.kind === 'quarry' ? (b.tray?.stone ?? 0) + (b.tray?.sand ?? 0) : b.ore ?? 0;
export const binShare = (b: Building): number => Math.min(1, inBin(b) / binSize(b));
/** Seconds a machine takes for one unit. Harder minerals take longer, and water comes up faster than anything grows. */
export const rigTime = (b: Building): number => { const seam = seamOf(b); if (b.kind === 'quarry') return GAIN.cut[levelOf(b) - 1]; if (b.kind !== 'rig') return GAIN.skim[levelOf(b) - 1] * (b.kind === 'well' ? 0.6 : 1); return GAIN.dig[levelOf(b) - 1] * (seam && seam.kind !== 'organics' && seam.kind !== 'water' ? 1 + 0.25 * (DIG[seam.kind].tier - 1) : 1); };

/** What a machine keeps things in, in words. */
export const binName = (kind: BuildingKind): string => kind === 'rig' ? 'ore bin' : kind === 'quarry' ? 'stone yard' : 'tank';
/** Why a finished machine stands still, power aside, in words for the player, or ''. */
export function rigProblem(g: Game, b: Building): string {
  const seam = isMachine(b.kind) && b.built >= 1 ? seamOf(b) : null;
  if (!seam) return '';
  if (levelOf(b) < rigLevelFor(seam.kind)) return `${RES[seam.kind].name} needs a level ${rigLevelFor(seam.kind)} rig`;
  if (!leftIn(g.s, seam)) return 'This deposit is empty';
  return inBin(b) >= binSize(b) ? `The ${binName(b.kind)} is full` : '';
}
/** It has something to do, whether or not there is power for it. */
export const rigBusy = (g: Game, b: Building): boolean => isMachine(b.kind) && b.built >= 1 && !rigProblem(g, b);
/** Is it digging right now? */
export const rigWorking = (g: Game, b: Building): boolean => rigBusy(g, b) && canWork(g, b);

export const collectorWorking = rigWorking;

/** One unit from a quarry. Every fourth is sand. */
function digUp(g: Game, b: Building): void {
  quarryDigs(g.s, { id: b.seam! });
  trayOf(b)[g.s.seams![b.seam!] % 4 ? 'stone' : 'sand']++;
}

/** Every machine works for one step. */
export function runRigs(g: Game, d: number): void {
  for (const b of g.s.buildings) {
    if (!rigWorking(g, b)) continue;
    let timer = (g.rigTimers.get(b.id) ?? 0) + d * pace(g, b);
    const time = rigTime(b);
    for (; timer >= time && rigBusy(g, b); timer -= time) {
      if (b.kind === 'quarry') { digUp(g, b); continue; }
      b.ore = (b.ore ?? 0) + 1;
      if (b.kind !== 'rig') continue;
      const dug = g.s.seams ??= {};
      dug[b.seam!] = (dug[b.seam!] ?? 0) + 1;
    }
    g.rigTimers.set(b.id, timer % time);
  }
}
/** Take ore out of a rig's bin. Returns how many units and of what. */
export function emptyBin(b: Building, room: number): { kind: Seam['kind']; count: number } | null {
  if (b.kind === 'quarry') {
    const tray = trayOf(b), kind = tray.stone >= tray.sand ? 'stone' : 'sand', count = Math.min(tray[kind], room);
    tray[kind] -= count;
    return count > 0 ? { kind, count } : null;
  }
  const seam = seamOf(b), count = Math.min(b.ore ?? 0, room);
  if (!seam || count <= 0) return null;
  b.ore! -= count;
  return { kind: seam.kind, count };
}
