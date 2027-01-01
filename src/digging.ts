// Digging stone and sand: rock pillars that get used up, and holes that stay in the ground. No drawing here.
// Saves store pillars by their number in crags.ts and holes by the corners of the ground, so neither may ever be counted differently.
import { placeNear } from './places.ts';
import { siteAt } from './sites.ts';
import { TUNE, ZERO, type DepositKind } from './data.ts';
import { crags, emptied, type Crag } from './crags.ts';
import type { Game } from './game.ts';
import { HALF, distance, wrap, type Point } from './maths.ts';
import { isBelow, nearMouth } from './mines.ts';
import { CELL, CELLS, holeAt, setHole } from './planet.ts';
import { roadSpots } from './roads.ts';
import { BLD } from './data.ts';
import type { State } from './state.ts';
import { leftIn, pitOf, seams } from './underground.ts';
import { PILLARS, pillarLeft, pillarUnits } from './pillars.ts';
import { fields } from './vents.ts';

/** What the bucket is about to bite into. crag: a rock pillar, or null for open ground. problem: why not, or ''. */
export type Dig = Point & { crag: Crag | null; kind: DepositKind; problem: string };

/** Load the holes and used-up pillars of a game. */
export function setDug(s: State): void {
  for (const c of crags) if (c.kind === 'columns') { if (pillarLeft(s, c) > 0) emptied.ids.delete(c.id); else emptied.ids.add(c.id); }
  emptied.times++;
  for (const q of [...openHoles]) setHole(q, 0);
  openHoles.clear();
  for (const [q, deep] of Object.entries(s.holes ?? {})) { setHole(+q, deep); openHoles.add(+q); }
}
const openHoles = new Set<number>();

/** Take ground away around a place: by is metres, shared out over the corners within radius, deepest in the middle. What is thrown out raises the ground around it a little. */
export function sink(s: State, p: Point, radius: number, by: number, deepest: number, rim = true): void {
  const ci = Math.round((wrap(p.x) + HALF) / CELL), cj = Math.round((wrap(p.z) + HALF) / CELL), n = Math.ceil((radius + CELL) / CELL), inside: [number, number][] = [], around: number[] = [];
  let sum = 0;
  for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
    const far = distance({ x: wrap(i * CELL - HALF), z: wrap(j * CELL - HALF) }, p), q = ((j % CELLS) + CELLS) % CELLS * CELLS + ((i % CELLS) + CELLS) % CELLS;
    if (far < radius) { const w = (1 - (far / radius) ** 2) ** 1.5; inside.push([q, w]); sum += w; } else if (far < radius + CELL) around.push(q);
  }
  const holes = s.holes ??= {}, put = (q: number, deep: number) => { deep = Math.round(deep * 1000) / 1000; holes[q] = deep; setHole(q, deep); openHoles.add(q); };
  // The sides stop higher up than the middle, or a deep pit would end in a wall.
  for (const [q, w] of inside) { const was = holes[q] ?? 0, most = deepest * Math.min(1, w * 1.5); if (was < most) put(q, Math.min(most, was + by * w / sum)); }
  if (rim) for (const q of around) { const was = holes[q] ?? 0; if (was <= 0 && was > -0.7) put(q, was - by * 0.3 / around.length); }
}

/** Why there can be no hole here, in words for the player, or ''. */
export function digProblemAt(g: Game, p: Point): string {
  const s = g.s, T = TUNE.dig;
  if (isBelow(p)) return 'No room to dig down here';
  if (distance(p, { x: 0, z: 0 }) < T.ship) return 'Too close to the ship';
  if (s.buildings.some(b => distance(b, p) < BLD[b.kind].radius + 13)) return 'Too close to a building';
  if (s.roads.some(r => distance(r.c, p) < 80 && roadSpots(r).some(o => distance(o, p) < 13))) return 'Too close to a road';
  if (nearMouth(p, 12)) return 'Too close to a mine';
  if (fields.some(f => distance(f, p) < f.radius + 12)) return 'The ground is not safe here';
  if (placeNear(p, 12) || siteAt(p, 12)) return 'Somebody should look at this first';
  if (distance(p, ZERO) < 40) return 'Leave the wreck in peace';
  if (g.deposits.some(d => d.amount >= 1 && distance(d, p) < 10)) return 'Too close to a mineral deposit';
  if (seams.some(o => distance(o, p) < 14 && leftIn(s, o) > 0)) return 'The rock is too hard here';
  if (crags.some(c => !emptied.ids.has(c.id) && distance(c, p) < c.reach + 4)) return 'Too close to the rocks';
  return holeAt(p) >= T.deepest - 0.05 ? 'This is as deep as it goes' : '';
}

let seen: Dig | null = null, seenAt = '';
/** What the bucket reaches from where the excavator stands: the nearest rock pillar, or else the ground ahead. */
export function digAhead(g: Game): Dig {
  const r = g.s.rover!, key = `${r.x.toFixed(1)},${r.z.toFixed(1)},${r.heading.toFixed(1)},${emptied.times},${g.s.buildings.length},${g.s.roads.length},${g.dugUnits >> 2}`;
  if (seen && key === seenAt) return seen;
  seenAt = key;
  let best: Crag | null = null, reach = 6.5;
  for (const c of crags) if (c.kind === 'columns' && !emptied.ids.has(c.id)) { const far = distance(c, r) - c.walls[0].r; if (far < reach) { reach = far; best = c; } }
  if (best) return seen = { x: best.x, z: best.z, crag: best, kind: 'stone', problem: g.s.buildings.some(b => b.seam === PILLARS + best.id) ? 'The quarry is working on this one' : '' };
  const p = { x: wrap(r.x + Math.sin(r.heading) * TUNE.dig.ahead), z: wrap(r.z + Math.cos(r.heading) * TUNE.dig.ahead) };
  return seen = { ...p, crag: null, kind: 'sand', problem: digProblemAt(g, p) };
}

/** One bucket full. Returns what came up. */
export function dig(g: Game, d: Dig): DepositKind {
  const s = g.s, T = TUNE.dig;
  g.dugUnits++;
  if (d.crag) { chip(s, d.crag); return 'stone'; }
  const deep = holeAt(d);
  sink(s, d, T.wide, T.perUnit, T.deepest);
  // Loose sand on top, more and more stone further down.
  return deep > 1 && g.dugUnits % (deep > 2.5 ? 2 : 3) === 0 ? 'stone' : 'sand';
}
/** One unit of a rock pillar. The ground under it goes down as well, so where it stood a hole is left. */
export function chip(s: State, c: Crag): void {
  const id = PILLARS + c.id, dug = s.seams ??= {}, all = pillarUnits(c);
  dug[id] = (dug[id] ?? 0) + 1;
  sink(s, c, Math.max(6, c.walls[0].r + 2), 7 / all, 2.4);
  if (dug[id] === all) { emptied.ids.add(c.id); emptied.times++; }
}
/** One unit from a quarry: first the pillar, then deeper and deeper into the ground. */
export function quarryDigs(s: State, seam: { id: number }): void {
  const c = crags[seam.id - PILLARS];
  if (pillarLeft(s, c) > 0) return chip(s, c);
  s.seams![seam.id]++;
  sink(s, c, 10, 0.07, 6, false);
}

/** Would something this large stand in the pit of a quarry? */
export const inPit = (g: Game, p: Point, gap: number): boolean => g.s.buildings.some(b => { const pit = b.kind === 'quarry' ? pitOf(b) : null; return !!pit && distance(pit, p) < 9 + gap; });
