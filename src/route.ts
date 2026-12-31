// Finding a way on foot around walls and through gates. Everything else in the way is round and small enough to walk around, see people.ts.
import { distance, type Point } from './maths.ts';
import type { State, Wall } from './state.ts';
import { crossing, isSolid, onWall, wallMiddle, wallsOf } from './walls.ts';

const { sin, cos, atan2, PI } = Math, OUT = 2.2; // metres to stay clear of a corner
type Net = { key: string; solid: Wall[]; spots: Point[]; ways: [number, number][][] };
let net: Net = { key: '', solid: [], spots: [], ways: [] };

const free = (solid: Wall[], a: Point, b: Point) => !solid.some(w => crossing(a, b, w.a, w.b));
/** The places worth going to: both sides of every gate, and around every corner and loose end. */
function build(s: State, key: string): Net {
  const all = wallsOf(s).filter(isSolid), solid = all.filter(w => !w.gate), spots: Point[] = [], ends: { at: Point; ways: number[] }[] = [];
  for (const w of all) {
    const way = atan2(w.b.x - w.a.x, w.b.z - w.a.z);
    if (w.gate) { const m = wallMiddle(w); for (const k of [-OUT, OUT]) spots.push({ x: m.x + cos(way) * k, z: m.z - sin(way) * k }); }
    for (const [at, out] of [[w.a, way], [w.b, way + PI]] as const) {
      let e = ends.find(o => distance(o.at, at) < 0.4);
      if (!e) ends.push(e = { at, ways: [] });
      e.ways.push(out);
    }
  }
  for (const { at, ways } of ends) {
    if (solid.some(w => distance(w.a, at) > 0.4 && distance(w.b, at) > 0.4 && onWall(w, at).far < 0.4)) continue; // it ends against the side of another
    const sorted = ways.map(a => ((a % (2 * PI)) + 2 * PI) % (2 * PI)).sort((a, b) => a - b);
    sorted.forEach((a, i) => { const next = sorted[(i + 1) % sorted.length] + (i === sorted.length - 1 ? 2 * PI : 0), gap = next - a, mid = a + gap / 2; if (gap > 0.6 && Math.abs(gap - PI) > 0.05) spots.push({ x: at.x + sin(mid) * OUT, z: at.z + cos(mid) * OUT }); });
  }
  const ways: Net['ways'] = spots.map(() => []);
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) if (free(solid, spots[i], spots[j])) { const m = distance(spots[i], spots[j]); ways[i].push([j, m]); ways[j].push([i, m]); }
  return { key, solid, spots, ways };
}
/** The way from here to there: every place to turn at, the last one being there. Null when walls leave no way at all. */
export function routeTo(s: State, from: Point, to: Point): Point[] | null {
  if (!s.walls?.length) return [to];
  const key = s.walls.map(w => isSolid(w) ? `${w.id}${w.gate ? 'g' : ''}` : '').join();
  if (key !== net.key) net = build(s, key);
  const { solid, spots, ways } = net;
  if (free(solid, from, to)) return [to];
  const n = spots.length, cost = Array<number>(n).fill(Infinity), via = Array<number>(n).fill(-1), done = Array<boolean>(n).fill(false);
  spots.forEach((p, i) => { if (free(solid, from, p)) cost[i] = distance(from, p); });
  let best = Infinity, last = -1;
  for (;;) {
    let i = -1;
    for (let k = 0; k < n; k++) if (!done[k] && cost[k] < Infinity && (i < 0 || cost[k] < cost[i])) i = k;
    if (i < 0 || cost[i] >= best) break;
    done[i] = true;
    if (free(solid, spots[i], to)) { const all = cost[i] + distance(spots[i], to); if (all < best) { best = all; last = i; } }
    for (const [j, m] of ways[i]) if (cost[i] + m < cost[j]) { cost[j] = cost[i] + m; via[j] = i; }
  }
  if (last < 0) return null;
  const way = [to];
  for (let i = last; i >= 0; i = via[i]) way.unshift(spots[i]);
  return way;
}
