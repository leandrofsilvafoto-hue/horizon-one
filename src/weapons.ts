// Weapons: drawing, aiming, firing, reloading, what stops a shot, and target practice at the armory. Rules only, no drawing.
import { has } from './skills.ts';
import { less, more } from './bonus.ts';
import { BLD, PRACTICE, RES, WEAPONS, WEAPON_IDS, type WeaponId } from './data.ts';
import { inTreatment } from './body.ts';
import { cragsLeft } from './crags.ts';
import { inside, isAboard, me, rovers, type Game } from './game.ts';
import { atHand, useUp } from './hands.ts';
import { angleBetween, distance, near, type Point } from './maths.ts';
import { isBelow, mineAt, rockAt } from './mines.ts';
import { groundAt } from './planet.ts';
import { FOOT, WALL, planOf, toPlan } from './plans.ts';
import { isPowered } from './power.ts';
import { finished, levelOf, type Arms, type Building } from './state.ts';
import { WALLS, crossing, onWall, stopsShots, wallHigh, wallsOf } from './walls.ts';
import { vehicleOf } from './vehicles.ts';

const { sin, cos, min, max, hypot, atan2, abs, PI, random } = Math;

/** Something that can be shot at. up: metres from the ground below it to its middle. r: how large it is. kind: drone is a practice target for the commander, target one for turrets. alien and nest: see aliens.ts. armour: plate only lets the cannon of a rover through, brood lets nothing through. */
export type Mark = Point & { id: number; kind: 'drone' | 'target' | 'alien' | 'nest'; up: number; r: number; health: number; whole: number; armour?: 'plate' | 'brood' };
/** A ball of plasma on its way. up: height as the ground counts it, not above the ground. dx, dz, du: which way. left: metres it still has. */
export type Bolt = Point & { up: number; dx: number; dz: number; du: number; left: number };
/** What the commander's weapons are doing now. None of it is saved. */
export type ArmsNow = {
  out: WeaponId | null; // in hand
  rest: number; // seconds until it can fire again
  reload: number; // seconds until it is loaded, 0: not reloading
  aim: number | null; // id of the mark it points at
  look: number; // seconds until the next look around for a mark
  facing: number | null; // the way the commander turns while firing
  hot: number; // seconds since the last shot
  dry: boolean; // the empty click was heard for this pull of the trigger
  bolts: Bolt[];
  bout: { at: number; x: number; z: number; t: number } | null; // target practice. at: building id
  marked: number; // the last mark's id
  due: boolean; // asked to fire, but the weapon is still coming up
};
export const newArms = (): ArmsNow => ({ out: null, rest: 0, reload: 0, aim: null, look: 0, facing: null, hot: 99, dry: false, bolts: [], bout: null, marked: 0, due: false });

/** Metres from the ground to where the commander shoots from. */
export const SHOULDER = 1.35;
/** Seconds it takes to bring a lowered weapon up. */
const RAISE = 0.16;

/* ---------- What the commander carries ---------- */

const armsOf = (g: Game): Arms => g.s.arms ??= { loaded: {} };
export const primaryOf = (g: Game): WeaponId | null => g.s.arms?.primary ?? null;
export const sidearmOf = (g: Game): WeaponId | null => WEAPON_IDS.find(id => WEAPONS[id].slot === 'sidearm' && g.s.upgrades[id]) ?? null;
export const loadedIn = (g: Game, id: WeaponId): number => g.s.arms?.loaded[id] ?? WEAPONS[id].holds;
/** A new weapon off the bench. The first large one goes straight on the back. */
export function takeWeapon(g: Game, id: WeaponId): void {
  const a = armsOf(g);
  if (WEAPONS[id].slot === 'primary') a.primary ??= id;
}
/** Carry this one on the back instead. Only at an armory, where the others are kept. Returns why not, or ''. */
export function carry(g: Game, id: WeaponId): string {
  if (!g.s.upgrades[id] || WEAPONS[id].slot !== 'primary') return 'You do not have one';
  if (g.s.inRover || !g.s.buildings.some(b => b.kind === 'armory' && b.built >= 1 && distance(b, g.s) < BLD.armory.radius + 4)) return 'Weapons are kept at the armory';
  if (g.arms.out && g.arms.out === primaryOf(g)) putAway(g);
  armsOf(g).primary = id;
  g.events.push({ type: 'sound', name: 'draw' }, { type: 'save' });
  return '';
}

/** Why no weapon can be out right now, or ''. */
export function holstered(g: Game): string {
  if (g.s.inRover) return 'Leave the rover first';
  if (isAboard(g) || inside(g)) return 'Not in here';
  return g.cutscene || g.sleep || g.sweep || g.study || g.prying || g.placing || g.cabling || g.paving || g.walling || inTreatment(g) ? 'Not now' : '';
}
/** The weapon button: take one out, or change to the other. With only one, the same button puts it away. */
export function drawWeapon(g: Game): void {
  const a = g.arms, own = [primaryOf(g), sidearmOf(g)].filter(id => id !== null), no = own.length ? holstered(g) : 'An armory can make you a weapon';
  if (no) { g.events.push({ type: 'toast', text: no + '.' }, { type: 'sound', name: 'refuse' }); return; }
  const next = a.out === null ? own[0] : own.find(id => id !== a.out);
  if (!next) return putAway(g);
  Object.assign(a, { out: next, rest: 0.45, reload: 0, look: 0, hot: 99, facing: null });
  g.refilling = false;
  g.events.push({ type: 'sound', name: 'draw' });
}
export function putAway(g: Game): void {
  if (g.arms.out) g.events.push({ type: 'sound', name: 'stow' });
  Object.assign(g.arms, { out: null, aim: null, facing: null, reload: 0, due: false });
}
/** Returns why not, or ''. The magazine is only used up once it is in. */
export function reload(g: Game): string {
  const a = g.arms, id = a.out;
  if (!id || a.reload) return '';
  const w = WEAPONS[id];
  if (loadedIn(g, id) >= w.holds) return 'Fully loaded';
  if (!atHand(g, w.takes)) return `No ${RES[w.takes].name.toLowerCase()} left. ${w.takes === 'ammo' ? 'An armory makes more' : 'A workshop makes more'}`;
  a.reload = w.reload;
  g.events.push({ type: 'sound', name: id === 'shotgun' ? 'shells' : id === 'plasma' ? 'cell' : 'reload' });
  return '';
}

/* ---------- What a shot meets ---------- */

/** Is this place inside something solid? up: height as the ground counts it. */
function solidAt(all: ((p: Point, over: number) => boolean)[], x: number, z: number, up: number): boolean {
  const over = up - groundAt(x, z), p = { x, z };
  return over < 0 || all.some(hit => hit(p, over));
}
function inBuilding(b: Building, p: Point, over: number): boolean {
  if (over > BLD[b.kind].height * b.built) return false;
  const plan = planOf(b);
  if (!plan) return distance(b, p) < BLD[b.kind].radius - 0.4;
  const q = toPlan(b, p), w = WALL;
  if (plan.round) return hypot(q.x, q.z) < plan.round.wall + w;
  if (plan.room) { const [x0, x1, z0, z1] = plan.room; return q.x > x0 - w && q.x < x1 + w && q.z > z0 - w && q.z < z1 + w; }
  return plan.solid.some(([x0, x1, z0, z1]) => q.x > x0 && q.x < x1 && q.z > z0 && q.z < z1);
}
/** How many metres a shot gets before the ground, a rock, a building or a vehicle stops it. way: a direction of length 1. */
export function clearWay(g: Game, from: Point & { up: number }, way: { dx: number; dz: number; du: number }, far: number): number {
  const all: ((p: Point, over: number) => boolean)[] = [], mine = mineAt(from);
  if (mine) all.push(p => rockAt(mine, p.x, p.z) > 0);
  else {
    const along = (c: Point, r: number) => { const at = near(from, c), x = at.x - from.x, z = at.z - from.z, t = max(0, min(far, x * way.dx + z * way.dz)); return hypot(x - way.dx * t, z - way.dz * t) < r; };
    for (const b of g.s.buildings) { const f = FOOT[b.kind]; if (b.kind !== 'pad' && b.built > 0 && along(b, hypot(max(f.front, f.back), f.side))) all.push((p, over) => inBuilding(b, p, over)); }
    for (const c of g.ship.circles) if (along(c, c.r)) all.push((p, over) => over < 5.6 && distance(c, p) < c.r);
    for (const r of rovers(g.s)) for (const k of vehicleOf(r).body) { const c = { x: r.x + sin(r.heading) * k, z: r.z + cos(r.heading) * k }, wide = vehicleOf(r).wide; if (along(c, wide)) all.push((p, over) => over < 2.2 && distance(c, p) < wide); }
    for (const w of wallsOf(g.s)) if (stopsShots(g, w) && (crossing(from, { x: from.x + way.dx * far, z: from.z + way.dz * far }, w.a, w.b) || onWall(w, from).far < 1)) all.push((p, over) => over < wallHigh(w) && onWall(w, p).far < WALLS.thick[levelOf(w) - 1] / 2);
    for (const c of cragsLeft(g.s.buildings, g.s.roads)) if (along(c, c.reach)) for (const w of c.walls) if (along(w, w.r)) all.push(p => distance(w, p) < w.r);
  }
  // Half a metre at a time, then back to where the surface is.
  for (let t = 0.6; t < far; t += 0.5) if (solidAt(all, from.x + way.dx * t, from.z + way.dz * t, from.up + way.du * t)) {
    let clear = t - 0.5, stops = t;
    for (let i = 0; i < 4; i++) { const m = (clear + stops) / 2; if (solidAt(all, from.x + way.dx * m, from.z + way.dz * m, from.up + way.du * m)) stops = m; else clear = m; }
    return stops;
  }
  return far;
}

/** The middle of a mark, as seen from a place, in heights the ground counts. */
export const middleOf = (from: Point, m: Mark): Point & { up: number } => { const at = near(from, m); return { ...at, up: groundAt(m.x, m.z) + m.up }; };
export function wayTo(from: Point & { up: number }, to: Point & { up: number }): { dx: number; dz: number; du: number; far: number } {
  const x = to.x - from.x, z = to.z - from.z, u = to.up - from.up, far = hypot(x, z, u) || 1;
  return { dx: x / far, dz: z / far, du: u / far, far };
}
/** Can a shot from here reach it? For the commander, and for anything else that shoots. */
export function canHit(g: Game, from: Point & { up: number }, m: Mark, range: number): boolean {
  if (isBelow(from) !== isBelow(m) || distance(from, m) > range) return false;
  const w = wayTo(from, middleOf(from, m));
  return w.far <= range && clearWay(g, from, w, w.far) >= w.far - m.r;
}
/** The first mark on a line, and how far along it is. */
export function firstOn(g: Game, from: Point & { up: number }, way: { dx: number; dz: number; du: number }, far: number, wide = 0): { mark: Mark; at: number } | null {
  let best: { mark: Mark; at: number } | null = null;
  for (const m of g.marks) {
    if (isBelow(m) !== isBelow(from)) continue;
    const p = middleOf(from, m), x = p.x - from.x, z = p.z - from.z, u = p.up - from.up, t = max(0, min(far, x * way.dx + z * way.dz + u * way.du));
    const off = hypot(x - way.dx * t, z - way.dz * t, u - way.du * t);
    if (off < m.r + wide && (!best || t < best.at)) best = { mark: m, at: t };
  }
  return best;
}

/** Hit a mark. Takes it away and returns true when that was the end of it. The one way anything loses health to a weapon, a turret included. */
export function strike(g: Game, m: Mark, amount: number, by?: 'cannon'): boolean {
  if (!g.marks.includes(m)) return false;
  if (m.armour && !(m.armour === 'plate' && by === 'cannon')) { g.events.push({ type: 'struck', x: m.x, z: m.z, up: groundAt(m.x, m.z) + m.up, kind: 'drone', down: false }); return false; } // it glances off
  m.health -= amount * (m.kind === 'alien' && finished(g.s, 'contact') ? 1.25 : 1); // you know where they are soft
  const down = m.health <= 0;
  g.events.push({ type: 'struck', x: m.x, z: m.z, up: groundAt(m.x, m.z) + m.up, kind: m.kind, down });
  if (down) g.marks = g.marks.filter(o => o !== m);
  return down;
}

/* ---------- Firing ---------- */

export const muzzle = (g: Game): Point & { up: number } => ({ x: g.s.x, z: g.s.z, up: groundAt(g.s.x, g.s.z) + SHOULDER });
export const aimedAt = (g: Game): Mark | null => g.arms.aim === null ? null : g.marks.find(m => m.id === g.arms.aim) ?? null;

/** The mark that is easiest to turn to and can be reached. */
function findMark(g: Game, range: number): number | null {
  const from = muzzle(g), all = g.marks.filter(m => isBelow(m) === isBelow(from) && distance(m, from) < range).map(m => {
    const p = near(from, m);
    return { m, cost: distance(m, from) * (0.6 + abs(angleBetween(g.s.heading, atan2(p.x - from.x, p.z - from.z)))) * (m.id === g.arms.aim ? 0.7 : 1) };
  }).sort((a, b) => a.cost - b.cost);
  return all.find(o => canHit(g, from, o.m, range))?.m.id ?? null;
}

function fire(g: Game, id: WeaponId): void {
  const w = WEAPONS[id], a = g.arms, from = muzzle(g), m = aimedAt(g), h = g.s.heading;
  const way = m ? wayTo(from, middleOf(from, m)) : { dx: sin(h), dz: cos(h), du: 0 };
  armsOf(g).loaded[id] = loadedIn(g, id) - 1;
  a.rest += w.every;
  a.hot = 0;
  if (w.flies) {
    a.bolts.push({ ...from, dx: way.dx, dz: way.dz, du: way.du, left: w.range });
    g.events.push({ type: 'shot', weapon: id, ends: [] });
    return;
  }
  const ends: { x: number; z: number; up: number; hit: boolean }[] = [];
  for (let i = 0; i < w.pellets; i++) {
    const round = random() * 2 * PI, off = Math.sqrt(random()) * w.spread * less(g.s, 'aim'), side = cos(round) * off, high = sin(round) * off;
    const x = way.dx + way.dz * side, z = way.dz - way.dx * side, u = way.du + high, l = hypot(x, z, u), to = { dx: x / l, dz: z / l, du: u / l };
    const stop = clearWay(g, from, to, w.range), on = firstOn(g, from, to, stop), at = on ? on.at : stop;
    ends.push({ x: from.x + to.dx * at, z: from.z + to.dz * at, up: from.up + to.du * at, hit: !!on || stop < w.range });
    if (on) strike(g, on.mark, w.hit * more(g.s, 'harm'));
  }
  g.events.push({ type: 'shot', weapon: id, ends });
}

function burst(g: Game, b: Point & { up: number }): void {
  const w = WEAPONS.plasma, wide = w.blast!;
  g.events.push({ type: 'burst', x: b.x, z: b.z, up: b.up });
  for (const m of [...g.marks]) {
    if (isBelow(m) !== isBelow(b)) continue;
    const p = middleOf(b, m), d = max(0, hypot(p.x - b.x, p.z - b.z, p.up - b.up) - m.r);
    if (d < wide) strike(g, m, w.hit * more(g.s, 'harm') * (1 - d / wide * 0.7));
  }
}
function moveBolts(g: Game, d: number): void {
  const step = WEAPONS.plasma.flies! * d;
  g.arms.bolts = g.arms.bolts.filter(b => {
    const go = min(step, b.left), stop = clearWay(g, b, b, go + 0.6), on = firstOn(g, b, b, min(go, stop), 0.3), at = on ? on.at : min(go, stop);
    b.x += b.dx * at; b.z += b.dz * at; b.up += b.du * at; b.left -= at;
    if (!on && stop >= go && b.left > 0.01) return true;
    burst(g, b);
    return false;
  });
}

/** One step. trigger: the large button is held down. */
export function runArms(g: Game, d: number, trigger: boolean): void {
  const a = g.arms;
  if (a.bolts.length) moveBolts(g, d);
  if (a.bout) runPractice(g, d);
  if (a.out && holstered(g)) putAway(g);
  a.hot += d;
  const id = a.out;
  if (!id) return;
  const w = WEAPONS[id];
  if ((a.look -= d) <= 0 || !aimedAt(g)) { a.look = 0.15; a.aim = g.marks.length ? findMark(g, w.range) : null; }
  const m = aimedAt(g), p = m && near(g.s, m);
  // A short tap still counts: the weapon comes up first, then fires.
  if (trigger && a.facing === null) { a.rest = max(a.rest, RAISE); a.due = true; }
  const wants = trigger || a.due;
  a.facing = wants || a.hot < 0.6 ? p ? atan2(p.x - g.s.x, p.z - g.s.z) : g.s.heading : null;
  a.rest = max(0, a.rest - d);
  if (!trigger) a.dry = false;
  if (a.reload) {
    a.due = false;
    if ((a.reload -= d / less(g.s, 'reload')) > 0) return;
    a.reload = 0;
    a.dry = false;
    if ((has(g.s, 'spare') && random() < 1 / 3) || useUp(g, w.takes, 1)) armsOf(g).loaded[id] = w.holds;
    return;
  }
  if (!wants || a.rest > 0) return;
  if (loadedIn(g, id) < 1) {
    a.due = false;
    if (a.dry) return;
    a.dry = true;
    const no = reload(g);
    if (no) g.events.push({ type: 'toast', text: no + '.', time: 4 }, { type: 'sound', name: 'empty' });
    return;
  }
  // Only once the commander has turned to it.
  if (a.facing !== null && abs(angleBetween(g.s.heading, a.facing)) > 0.35) return;
  a.due = false;
  fire(g, id);
}

/* ---------- Target practice ---------- */

const flying = new WeakMap<Mark, { angle: number; speed: number; far: number; sway: number }>();
/** Let practice drones fly from an armory. Returns why not, or ''. */
export function startPractice(g: Game, b: Building): string {
  if (g.arms.bout) return 'The drones are already out';
  if (!primaryOf(g) && !sidearmOf(g)) return 'Make a weapon first';
  if (!isPowered(g, b)) return 'The armory needs power';
  g.arms.bout = { at: b.id, x: b.x, z: b.z, t: 0 };
  for (let i = 0; i < PRACTICE.drones; i++) {
    const m: Mark = { id: ++g.arms.marked, kind: 'drone', x: b.x, z: b.z, up: 6, r: 0.8, health: PRACTICE.health, whole: PRACTICE.health };
    flying.set(m, { angle: (i + random() * 0.6) / PRACTICE.drones * 2 * PI, speed: (0.1 + random() * 0.12) * (i % 2 ? 1 : -1), far: PRACTICE.near + random() * (PRACTICE.far - PRACTICE.near), sway: random() * 6 });
    g.marks.push(m);
  }
  g.events.push({ type: 'toast', text: `${PRACTICE.drones} drones in the air. You have ${PRACTICE.seconds} seconds.`, time: 5 }, { type: 'sound', name: 'online' });
  return '';
}
export const dronesLeft = (g: Game): number => g.marks.filter(m => m.kind === 'drone').length;
export function endPractice(g: Game, text: string): void {
  g.arms.bout = null;
  g.marks = g.marks.filter(m => m.kind !== 'drone');
  if (text) g.events.push({ type: 'toast', text, time: 6 });
}
function runPractice(g: Game, d: number): void {
  const o = g.arms.bout!, left = dronesLeft(g);
  o.t += d;
  if (!left) {
    const a = armsOf(g), best = !a.best || o.t < a.best;
    if (best) a.best = +o.t.toFixed(1);
    endPractice(g, `All drones down in ${o.t.toFixed(1)} seconds. ${best ? 'Your best yet.' : `Your best is ${a.best} seconds.`}`);
    g.events.push({ type: 'sound', name: 'online' }, { type: 'save' });
    return;
  }
  if (o.t > PRACTICE.seconds) return endPractice(g, `Time is up. ${left} of ${PRACTICE.drones} drones left.`);
  if (distance(me(g), o) > PRACTICE.leave) return endPractice(g, 'You left the range, and the drones flew home.');
  for (const m of g.marks) {
    const f = flying.get(m);
    if (!f) continue;
    f.angle += f.speed * d;
    const out = min(1, o.t / 2.5), far = (f.far + sin(o.t * 0.7 + f.sway) * 3) * (0.2 + 0.8 * out);
    m.x = o.x + sin(f.angle) * far;
    m.z = o.z + cos(f.angle) * far;
    // Over whatever stands in the way.
    const roof = max(0, ...g.s.buildings.filter(b => distance(b, m) < BLD[b.kind].radius + 2).map(b => BLD[b.kind].height + 1.2), ...g.ship.circles.filter(c => distance(c, m) < c.r + 2).map(() => 8));
    m.up += (max(roof, 2.6 + sin(o.t * 1.3 + f.sway) * 0.9) - m.up) * min(1, d * 2.2);
  }
}
