// Draws the power cables: thin lines overhead, from a mast on one roof to a mast on the next, with poles under the long ones.
// They never touch the ground between buildings, so nobody has to walk round them. A small light at each end is green while there is power, and red when there is none.
import * as T from 'three';
import { sunShare, type Game } from './game.ts';
import { LOOK } from './look.ts';
import { buildingById, cableLights, placeOf } from './power.ts';
import { BLD, type BuildingKind } from './data.ts';
import { roofAt } from './buildings.ts';
import { fromShip } from './flight.ts';
import { hasOre } from './game.ts';
import { around, box, hoop, lit, model, turned } from './models.ts';
import { groundAt } from './planet.ts';
import { blocksDoor, fromPlan } from './plans.ts';
import { onRoad } from './roads.ts';
import { SHIP, levelOf, type Building, type Cable } from './state.ts';
import { kitMaterial } from './surfaces.ts';
import { scene } from './world.ts';

const { hypot, sin, cos, max, min, round, ceil, PI } = Math;
const SIDES = 5, THICK = 0.042;
const SPAN = 27; // the longest a line hangs free, in metres
const POLE = 6.6, LOWEST = 5.4; // height of a pole, and of the lowest mast. Trucks fit under both

const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 });

type Top = { x: number; y: number; z: number };
type Run = { points: Top[]; colour?: string };
/** One shape for all of them, so any number of lines is a single thing to draw. */
function shape(runs: Run[]): T.BufferGeometry {
  const places: number[] = [], normals: number[] = [], colours: number[] = [], index: number[] = [];
  const plain = new T.Color(LOOK.cable.skin);
  for (const { points, colour } of runs) {
    const skin = colour ? new T.Color(colour) : plain, thick = colour ? THICK * 1.6 : THICK;
    for (let n = 1; n < points.length; n++) {
      const a = points[n - 1], b = points[n], dx = b.x - a.x, dz = b.z - a.z, long = max(0.1, hypot(dx, dz)), steps = max(3, min(18, round(long / 1.6))), nx = -dz / long, nz = dx / long;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, first = places.length / 3, y = a.y + (b.y - a.y) * t - sag(long) * 4 * t * (1 - t);
        for (let k = 0; k < SIDES; k++) {
          const turn = k / SIDES * 2 * PI, side = cos(turn), up = sin(turn);
          places.push(a.x + dx * t + nx * side * thick, y + up * thick, a.z + dz * t + nz * side * thick);
          normals.push(nx * side, up, nz * side);
          colours.push(skin.r, skin.g, skin.b);
          if (i < steps) { const l = (k + 1) % SIDES; index.push(first + k, first + k + SIDES, first + l, first + l, first + k + SIDES, first + l + SIDES); }
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  g.setIndex(index);
  return g;
}
/** How far a line hangs down in the middle. */
const sag = (long: number) => min(0.9, long * long * 0.0014);

const laid = new T.Mesh(new T.BufferGeometry(), material), held = new T.Mesh(new T.BufferGeometry(), material);
laid.visible = held.visible = laid.frustumCulled = held.frustumCulled = false;
scene.add(laid, held);

/* ---------- Masts and poles ---------- */

const M = LOOK.model;
// The shaft is one metre tall and gets stretched. Head and foot keep their size.
const PARTS = {
  shaft: model([turned([[0.13, 0], [0.085, 1]], 8, M.frame)]).solid,
  head: model([
    turned([[0, -0.62], [0.13, -0.62], [0.13, -0.5], [0.1, -0.46], [0.1, -0.4], [0.24, -0.36], [0.24, -0.31], [0.1, -0.27], [0.1, -0.22], [0.2, -0.18], [0.2, -0.13], [0.07, -0.09], [0.07, 0.06], [0, 0.06]], 12, M.hull),
    hoop(0.135, 0.025, LOOK.accent, 0, -0.56, 0),
  ]).solid,
  foot: model([turned([[0, 0], [0.42, 0], [0.42, 0.1], [0.3, 0.2], [0.17, 0.26], [0.17, 0.5], [0, 0.5]], 10, M.dark), ...around(3, (_, x, z) => [box(0.12, 0.07, 0.12, M.metal, x * 0.33, 0.16, z * 0.33)]), lit(box(0.05, 0.12, 0.02, M.lamp, 0, 0.38, 0.17), 2)]).solid,
};
let stands: T.InstancedMesh[] = [];
type Stand = Top & { foot: number };
function showStands(list: Stand[]): void {
  for (const m of stands) { scene.remove(m); m.dispose(); }
  stands = [];
  if (!list.length) return;
  const place = new T.Matrix4(), size = new T.Matrix4();
  for (const part of ['shaft', 'head', 'foot'] as const) {
    const m = new T.InstancedMesh(PARTS[part], kitMaterial, list.length);
    m.castShadow = part !== 'head';
    m.frustumCulled = false;
    list.forEach((s, i) => m.setMatrixAt(i, place.makeTranslation(s.x, part === 'head' ? s.y : s.foot, s.z).multiply(size.makeScale(1, part === 'shaft' ? s.y - 0.55 - s.foot : 1, 1))));
    scene.add(m);
    stands.push(m);
  }
}

/** Where the mast stands on each building, in its own plan. In the middle unless something else is there. */
const MAST: Partial<Record<BuildingKind, { x: number; z: number }>> = { spaceport: { x: 10.9, z: 1.4 }, comms: { x: -1.3, z: -1.9 }, pad: { x: 7.2, z: 0 }, turret: { x: 0, z: -1.42 }, searchlight: { x: 0, z: -1.02 } };
/** The top of the mast on a building or the ship, and the roof it stands on. clear: height it must reach at least. */
function mast(g: Game, id: number, clear = 0): Stand | null {
  if (id === SHIP) { const at = fromShip(g.ship.heading, 0, -3.4), foot = groundAt(0, 0) + 5.4; return { ...at, foot, y: max(foot + 1.3, clear) }; }
  const b = buildingById(g.s, id);
  if (!b) return null;
  const spot = MAST[b.kind] ?? { x: 0, z: 0 }, ground = groundAt(b.x, b.z), roof = ground + roofAt(b.kind, spot.x, spot.z, levelOf(b)) - 0.04;
  // It goes up first, and the building rises around it.
  return { ...fromPlan(b, spot), foot: b.built < 1 ? ground : roof, y: max(roof + 1.1, ground + (b.kind === 'turret' ? 3.3 : LOWEST), clear) };
}
const topOf = (b: Building) => groundAt(b.x, b.z) + (b.kind === 'comms' ? 6 : BLD[b.kind].height + (levelOf(b) - 1) * 1.6);
/** How near the straight line between two places comes to a third, and how far along that is. */
function pass(a: Top, b: Top, p: { x: number; z: number }): { off: number; t: number } {
  const dx = b.x - a.x, dz = b.z - a.z, t = max(0, min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return { off: hypot(a.x + dx * t - p.x, a.z + dz * t - p.z), t };
}
/** How high both ends of a line must be to hang clear of the buildings it goes over. */
function clearance(g: Game, a: Top, b: Top, ids: number[]): number {
  return max(0, ...g.s.buildings.filter(o => !ids.includes(o.id) && pass(a, b, o).off < BLD[o.kind].radius).map(o => topOf(o) + 1.6));
}
/** Is there room for a pole here? */
function free(g: Game, p: { x: number; z: number }): boolean {
  return !onRoad(g.s, p, 0.6) && !g.s.buildings.some(b => hypot(b.x - p.x, b.z - p.z) < BLD[b.kind].radius + 0.9 || blocksDoor(b, p, 1.2)) && !g.ship.circles.some(c => hypot(c.x - p.x, c.z - p.z) < c.r + 1) && !g.deposits.some(d => hasOre(d) && hypot(d.x - p.x, d.z - p.z) < 1.8);
}
/** A line from one mast to the other, over as many poles as it needs. A pole moves aside when something is in its place. */
function line(g: Game, a: Stand, b: Stand, high: number, poles: Stand[]): Top[] {
  const dx = b.x - a.x, dz = b.z - a.z, long = hypot(dx, dz) || 1, n = ceil(long / SPAN), points: Top[] = [a];
  for (let i = 1; i < n; i++) {
    let spot: { x: number; z: number } | null = null;
    for (let k = 0; k < 24 && !spot; k++) {
      const along = i / n * long + (k % 2 ? 1 : -1) * ceil(k / 2) * 0.9, side = k < 12 ? 0 : (k % 4 < 2 ? 1 : -1) * 2.5, p = { x: a.x + (dx * along - dz * side) / long, z: a.z + (dz * along + dx * side) / long };
      if (free(g, p)) spot = p;
    }
    if (!spot) continue; // no room at all, so this one hangs a little longer
    const foot = groundAt(spot.x, spot.z) - 0.05, pole = { ...spot, foot, y: max(foot + POLE, high) };
    poles.push(pole);
    points.push(pole);
  }
  points.push(b);
  return points;
}

/* ---------- Lights ---------- */

const lampShape = new T.SphereGeometry(0.17, 8, 5), lampMaterial = new T.MeshBasicMaterial();
const ON = new T.Color(LOOK.cable.on).multiplyScalar(LOOK.cable.shine), OFF = new T.Color(LOOK.cable.off).multiplyScalar(LOOK.cable.shine), DARK = new T.Color(LOOK.cable.skin);
const OUT = 1.1; // metres from the mast, so the lights of several lines on one mast stay apart
let lamps: T.InstancedMesh | null = null;
/** Two for each line, the first at its a end. They hang on the line itself. */
function hangLamps(runs: Run[]): void {
  if (lamps) { scene.remove(lamps); lamps.dispose(); lamps = null; }
  if (!runs.length) return;
  lamps = new T.InstancedMesh(lampShape, lampMaterial, runs.length * 2);
  lamps.frustumCulled = false;
  const place = new T.Matrix4();
  runs.forEach(({ points }, i) => [[points[0], points[1]], [points[points.length - 1], points[points.length - 2]]].forEach(([p, to], end) => {
    const long = max(0.1, hypot(to.x - p.x, to.z - p.z)), t = min(0.3, OUT / long);
    lamps!.setMatrixAt(i * 2 + end, place.makeTranslation(p.x + (to.x - p.x) * t, p.y + (to.y - p.y) * t - sag(long) * 4 * t * (1 - t), p.z + (to.z - p.z) * t));
    lamps!.setColorAt(i * 2 + end, DARK);
  }));
  scene.add(lamps);
}

let shown = '', carried = '', lighted = '', drawn: Cable[] = [];
export function resetCables(): void { shown = carried = lighted = ''; drawn = []; laid.visible = held.visible = false; showStands([]); hangLamps([]); }

/** Match the drawn cables to the game. Rebuilds only when something about them changes. here: the building you are inside of, whose own lines are left out with its roof. */
export function showCables(g: Game, here: Building | null = null): void {
  const s = g.s, ready = (id: number) => !id || (buildingById(s, id)?.built ?? 0) >= 1;
  const key = `${here?.id ?? ''}:${s.buildings.length}:${s.buildings.reduce((n, b) => n + levelOf(b), 0)}:${s.roads.length}:` + s.cables.map(c => `${c.a}-${c.b}${ready(c.a) && ready(c.b) ? '' : '.'}`).join();
  if (key !== shown) {
    shown = key;
    // A mast is as tall as its highest line needs.
    const cables = s.cables.filter(c => here?.id !== c.a && here?.id !== c.b), high = new Map<number, number>(), over = new Map<object, number>();
    for (const c of cables) {
      const a = mast(g, c.a), b = mast(g, c.b), h = a && b ? clearance(g, a, b, [c.a, c.b]) : 0;
      over.set(c, h);
      for (const id of [c.a, c.b]) high.set(id, max(high.get(id) ?? 0, h));
    }
    const poles: Stand[] = [], masts = new Map([...high].map(([id, h]) => [id, mast(g, id, h)] as const));
    drawn = cables.filter(c => masts.get(c.a) && masts.get(c.b));
    const runs = drawn.map(c => ({ points: line(g, masts.get(c.a)!, masts.get(c.b)!, over.get(c)!, poles) }));
    showStands([...poles, ...[...masts.values()].filter(m => !!m)]);
    laid.geometry.dispose();
    laid.geometry = shape(runs);
    laid.visible = runs.length > 0;
    hangLamps(runs);
    lighted = '';
  }
  const lights = new Map(cableLights(g, sunShare(s)).map((l, i) => [s.cables[i], l])), now = drawn.map(c => { const l = lights.get(c); return l ? (l.a ? '+' : '-') + (l.b ? '+' : '-') : '..'; }).join('');
  if (lamps && now !== lighted) {
    lighted = now;
    for (let i = 0; i < now.length; i++) lamps.setColorAt(i, now[i] === '+' ? ON : now[i] === '-' ? OFF : DARK);
    lamps.instanceColor!.needsUpdate = true;
  }
  const c = g.cabling, from = c && c.from !== null ? placeOf(s, c.from) : null;
  held.visible = !!from;
  if (!c || !from) { carried = ''; return; }
  const bad = !!c.problem && c.to !== null || c.pieces > s.stores.cable, holding = `${c.from}:${c.to ?? `${s.x.toFixed(2)},${s.z.toFixed(2)}`}${bad}`;
  if (holding === carried) return;
  carried = holding;
  // From the mast down to the commander's hand, or on to the next mast once it is in reach.
  const start = mast(g, c.from!)!, end = c.to === null ? null : mast(g, c.to), hand = { x: s.x, y: groundAt(s.x, s.z) + 1.3, z: s.z, foot: 0 };
  held.geometry.dispose();
  held.geometry = shape([{ points: end ? line(g, start, end, 0, []) : [start, hand], colour: bad ? LOOK.placing.bad : LOOK.placing.ok }]);
}
