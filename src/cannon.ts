// The cannon on the heavy rover: aiming and firing from the seat. Rules only; rover.ts and shots.ts draw it. The only weapon that gets through the armour of a boss.
// It runs on the battery of the rover, so every shot costs some of the way home. All numbers are guesses, made to be changed after playing.
import { me, type Game } from './game.ts';
import { angleBetween, clamp, distance, near, type Point } from './maths.ts';
import { groundAt } from './planet.ts';
import { cellOf, kindOf } from './vehicles.ts';
import { canHit, clearWay, firstOn, middleOf, strike, wayTo, type Mark } from './weapons.ts';
import { broken } from './wear.ts';
import { finished } from './state.ts';

const { sin, cos, atan2, hypot, abs, floor, max, min } = Math;
/** hit: damage at the middle of the blast. every: seconds between shots. blast: metres around it. takes: kWh for one shot. high: metres from the ground to its barrel. turns: radians a second. */
export const CANNON = { range: 130, high: 3.87, long: 2.9, turns: 2.4, takes: 0.3, levels: [{ hit: 170, every: 1.6, blast: 3 }, { hit: 300, every: 1.2, blast: 4.5 }] };
/** yaw: which way it points on the map. rest: until it can fire again. since: the last shot. */
export type CannonNow = { out: boolean; yaw: number; pitch: number; aim: number | null; rest: number; look: number; since: number; dry: boolean };
export const newCannon = (): CannonNow => ({ out: false, yaw: 0, pitch: 0, aim: null, rest: 0, look: 0, since: 99, dry: false });

/** Sitting in a rover that carries one. */
export const hasCannon = (g: Game): boolean => g.s.inRover && !!g.s.upgrades.cannon && kindOf(g.s.rover!) === 'heavy';
/** kWh for one shot. Control teaches the rails to waste less, once the Matriarch is dead. */
const takes = (g: Game): number => CANNON.takes * (finished(g.s, 'mother') ? 0.6 : 1);
export const shotsLeft = (g: Game): number => floor(g.s.rover!.charge * cellOf(g.s.upgrades, g.s.rover!) / takes(g) + 1e-6);
export const cannonMark = (g: Game): Mark | null => g.cannon.out && g.cannon.aim !== null ? g.marks.find(m => m.id === g.cannon.aim) ?? null : null;
/** The weapon button, at the wheel. */
export function pressCannon(g: Game): void {
  const c = g.cannon;
  if (!hasCannon(g) || g.cutscene) return;
  c.out = !c.out;
  c.yaw = c.out ? g.s.rover!.heading : c.yaw;
  Object.assign(c, { aim: null, look: 0, rest: 0.4 });
  g.events.push({ type: 'sound', name: c.out ? 'draw' : 'stow' });
}
/** What it would hit most easily: close, in front, and a boss before the small ones. */
function find(g: Game, from: Point & { up: number }): number | null {
  const c = g.cannon, h = g.s.rover!.heading;
  return g.marks.filter(m => m.armour !== 'brood' && distance(m, from) < CANNON.range).map(m => {
    const p = near(from, m);
    return { m, cost: distance(m, from) * (0.7 + 0.5 * abs(angleBetween(h, atan2(p.x - from.x, p.z - from.z)))) * (m.id === c.aim ? 0.7 : 1) * (m.armour ? 0.55 : m.kind === 'nest' ? 1.1 : 1) };
  }).sort((a, b) => a.cost - b.cost).find(o => canHit(g, from, o.m, CANNON.range))?.m.id ?? null;
}
/** One step. trigger: the large button is held down. */
export function runCannon(g: Game, d: number, trigger: boolean): void {
  const c = g.cannon;
  c.since += d;
  if (c.out && (!hasCannon(g) || broken(g.s.rover!))) c.out = false;
  if (!c.out) return;
  const r = g.s.rover!, k = CANNON.levels[g.s.upgrades.siege ? 1 : 0], from = { ...me(g), up: groundAt(r.x, r.z) + CANNON.high };
  if ((c.look -= d) <= 0 || !cannonMark(g)) { c.look = 0.2; c.aim = g.marks.length ? find(g, from) : null; }
  const m = cannonMark(g), at = m && middleOf(from, m), yaw = at ? atan2(at.x - from.x, at.z - from.z) : r.heading, off = angleBetween(c.yaw, yaw);
  c.yaw += clamp(off, -CANNON.turns * d, CANNON.turns * d);
  c.pitch += ((at ? atan2(at.up - from.up, hypot(at.x - from.x, at.z - from.z)) : 0) - c.pitch) * min(1, d * 8);
  c.rest = max(0, c.rest - d);
  if (!trigger) { c.dry = false; return; }
  if (c.rest > 0 || abs(angleBetween(c.yaw, yaw)) > 0.06) return;
  if (!shotsLeft(g)) { if (!c.dry) { c.dry = true; g.events.push({ type: 'toast', text: 'The battery is empty. Charge the rover at a depot or the ship.', time: 4 }, { type: 'sound', name: 'empty' }); } return; }
  r.charge = max(0, r.charge - takes(g) / cellOf(g.s.upgrades, r));
  c.rest = k.every; c.since = 0;
  g.arms.hot = 0; // it is heard by everything around
  const way = at ? wayTo(from, at) : { dx: sin(c.yaw), dz: cos(c.yaw), du: -0.03, far: CANNON.range }, stop = clearWay(g, from, way, CANNON.range), on = firstOn(g, from, way, stop, 0.2), far = on ? on.at : stop;
  const end = { x: from.x + way.dx * far, z: from.z + way.dz * far, up: from.up + way.du * far };
  g.events.push({ type: 'cannon', from: { x: from.x + sin(c.yaw) * CANNON.long, z: from.z + cos(c.yaw) * CANNON.long, up: from.up + c.pitch * CANNON.long }, end, hit: !!on || stop < CANNON.range, level: g.s.upgrades.siege ? 2 : 1 });
  for (const o of [...g.marks]) {
    const p = middleOf(end, o), gap = max(0, hypot(p.x - end.x, p.z - end.z, p.up - end.up) - o.r);
    if (o.id !== on?.mark.id && o.armour === 'brood') continue;
    if (o === on?.mark || gap < k.blast) strike(g, o, k.hit * (o === on?.mark ? 1 : 1 - gap / k.blast * 0.7), 'cannon');
  }
}
