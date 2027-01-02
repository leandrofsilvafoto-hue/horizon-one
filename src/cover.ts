// The moving picture behind the main menu: four shots that follow one another without end.
// Ships come in over the commander's head, one of them lands, the base is attacked, and a rover outruns a shower of meteorites.
// Everything happens on the real planet with the real models. Only the director is here; nothing of it is a game or is ever saved.
import * as T from 'three';
import type { Alien, AlienKind, Tier } from './aliens.ts';
import { HILL, landerShip, leadMan, showDetail } from './actors.ts';
import { air } from './air.ts';
import { inPicture, showBuildings } from './buildings.ts';
import { DAY, type BuildingKind } from './data.ts';
import { landingDust } from './dust.ts';
import { showLevel, type Level } from './far.ts';
import { showWalls } from './fencing.ts';
import { descent } from './flight.ts';
import { makeGame, type Game } from './game.ts';
import type { GearId } from './gear.ts';
import { showPosts, turretShot } from './guard.ts';
import { LOOK } from './look.ts';
import { makeMan, type Man } from './man.ts';
import { clamp, lerp, smooth, type Point } from './maths.ts';
import { showImpact } from './meteors.ts';
import { discard } from './models.ts';
import { el } from './page.ts';
import { showRoads } from './paths.ts';
import { groundAt } from './planet.ts';
import { roadPoint, siteAt, type Road } from './roads.ts';
import { aimCannon, fit, makeVehicle, type VehicleMesh } from './rover.ts';
import { showRubble } from './rubble.ts';
import { showCannon, showShot, showStruck } from './shots.ts';
import { newBuilding, newState } from './state.ts';
import { leaveTracks } from './tracks.ts';
import { camera, renderer } from './view.ts';
import { showWild, wildEvent } from './wild.ts';
import { aimTorch, filmLamp, kickDust, light, scene, showCrags, showLamplight } from './world.ts';

const { sin, cos, PI, hypot, atan2, max, min, random, exp, floor } = Math;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- When ---------- */

/** Seconds from the start, one mark for the start of each shot. */
const CUT = { hill: 0, landing: 17, fight: 27, chase: 40.5, end: 50 };
const DIP = 0.5; // seconds of fading to black on each side of a cut
let t = 0, was = -1;
/** True once, in the frame that passes this moment. After a jump nothing catches up. */
const now = (at: number): boolean => was >= 0 && was < at && t >= at && t - was < 0.3;
/** How often something happens, whatever the frame rate. */
const often = (every: number): number => was < 0 || t - was > 0.3 ? 0 : floor(t / every) - floor(was / every);

/* ---------- Where ---------- */

/** A place on the ground and a way to look from there. Places in a shot are counted from it: metres ahead, and to the right. */
type Set = { x: number; z: number; ax: number; az: number; yaw: number };
const place = (x: number, z: number, ax: number, az: number): Set => { const l = hypot(ax, az); return { x, z, ax: ax / l, az: az / l, yaw: atan2(-ax, -az) }; };
const onHill = place(HILL.x, HILL.z, -HILL.x, -HILL.z), atPad = place(0, 0, HILL.x + 9, HILL.z - 30), atWall = place(262, 118, 0, -1), onTrack = place(255, 128, 0, 1);
const spot = (o: Set, ahead: number, right: number): Point => ({ x: o.x + o.ax * ahead - o.az * right, z: o.z + o.az * ahead + o.ax * right });
const put = (v: T.Vector3, o: Set, ahead: number, right: number, up: number): T.Vector3 => { const p = spot(o, ahead, right); return v.set(p.x, groundAt(p.x, p.z) + up, p.z); };
/** The same with heights from sea level, for things that fly. */
const hang = (v: T.Vector3, o: Set, ahead: number, right: number, high: number): T.Vector3 => { const p = spot(o, ahead, right); return v.set(p.x, high, p.z); };

type Key = readonly [at: number, ...number[]];
/** A smooth way through places at given times. */
function along(keys: readonly Key[], at: number): number[] {
  let i = 0;
  while (i < keys.length - 2 && at > keys[i + 1][0]) i++;
  const b = keys[i], c = keys[i + 1], a = keys[i - 1] ?? b, d = keys[i + 2] ?? c, long = c[0] - b[0], u = clamp((at - b[0]) / long, 0, 1), u2 = u * u, u3 = u2 * u;
  return b.slice(1).map((_, n) => {
    const k = n + 1, m1 = (c[k] - a[k]) / (c[0] - a[0]) * long, m2 = (d[k] - b[k]) / (d[0] - b[0]) * long;
    return (2 * u3 - 3 * u2 + 1) * b[k] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * c[k] + (u3 - u2) * m2;
  });
}

/* ---------- Who ---------- */

const MERIDIAN: GearId[] = ['meridianHead', 'meridianChest', 'meridianArms', 'meridianLegs'], GUARD: GearId[] = ['guardHead', 'guardChest', 'guardArms', 'guardLegs'];
type Cast = { g: Game; wings: T.Object3D[]; crew: Man[]; rover: VehicleMesh; rolled: number; fired: number };
let cast: Cast | null = null;

/** A base beside one long road across the view from the hill. side 1 stands beyond the road, and looks at us. */
const TOWN: [kind: BuildingKind, along: number, side: 1 | -1, level: 1 | 2 | 3][] = [
  ['command', -14, 1, 3], ['habitat', 2, 1, 2], ['medical', 15, 1, 2], ['comms', 29, 1, 2], ['depot', 46, 1, 2], ['foundry', -31, 1, 2], ['solar', -44, 1, 2],
  ['hydro', 10, -1, 2], ['oxygen', 24, -1, 2], ['battery', 33, -1, 2], ['workshop', -6, -1, 2], ['armory', -20, -1, 2], ['solar', 43, -1, 2], ['solar', 52, -1, 2], ['battery', -30, -1, 2],
];
function gather(): Cast {
  const g = makeGame(newState('helix')), s = g.s, mid = 99;
  const road = (id: number, from: [number, number], to: [number, number]): Road => { const a = spot(onHill, ...from), b = spot(onHill, ...to); return { id, a, b, c: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } }; };
  s.roads = [road(1, [mid, -56], [mid, -19]), road(2, [mid, -19], [mid, 20]), road(3, [mid, 20], [mid, 58])];
  const whole = road(0, [mid, -60], [mid, 60]);
  let id = 1;
  for (const [kind, far, side, level] of TOWN) { const at = siteAt(kind, roadPoint(whole, (far + 60) / 120), side * (roadSide(whole))); s.buildings.push({ ...newBuilding(id++, kind, at.x, at.z, at.angle, 1), ...(level > 1 && { level: level as 2 | 3 }) }); }
  for (const far of [-50, -36, -25, 8, 19, 37, 54]) { const p = spot(onHill, mid - 5, far); s.buildings.push(newBuilding(id, 'lamp', p.x, p.z, 0, 1)); g.lit.add(id++); }
  // The wall out on the plain, broken open in the middle, with a gun on each side.
  for (const [ahead, right] of [[13, -10], [12, 15]] as const) { const p = spot(atWall, ahead, right); s.buildings.push({ ...newBuilding(id, 'turret', p.x, p.z, atWall.yaw + PI, 1), level: 3 }); g.guns.set(id++, { yaw: atWall.yaw + PI, pitch: 0, mark: null, look: 0, cool: 0, shots: 0, since: 9 }); }
  s.walls = [[-52, -40], [-40, -28], [-28, -16], [-16, -4], [11, 23], [23, 35], [35, 47], [47, 59]].map(([from, to], i) => ({ id: i + 1, a: spot(atWall, 17, from), b: spot(atWall, 17, to), built: 1, level: 3 as const }));
  s.x = atWall.x; s.z = atWall.z;
  const lander = landerShip();
  lander.pose({ boosters: 0, legs: 0, ramp: 0, main: 1, lift: 0.5, time: 0 });
  const wings = [lander.group.clone(), lander.group.clone()]; // they share the lander's shapes and flames
  const crew = [1, 2].map(i => { const m = makeMan(LOOK.accent, i * 0.37); m.dress(GUARD); m.wear('rifle', null, 'rifle'); m.close(true); return m; });
  const rover = makeVehicle('heavy');
  fit(rover, false, false, 2);
  scene.add(...wings, ...crew.map(m => m.group), rover.group);
  leadMan().dress(MERIDIAN);
  return { g, wings, crew, rover, rolled: 0, fired: -9 };
}
/** Which side of the long road lies beyond it, seen from the hill. */
function roadSide(r: Road): 1 | -1 { const p = roadPoint(r, 0.5), far = siteAt('lamp', p, 1); return (far.x - p.x) * onHill.ax + (far.z - p.z) * onHill.az > 0 ? 1 : -1; }

/** Is the cover on show? */
export const onCover = (): boolean => !!cast;
export const coverGame = (): Game | null => cast && cast.g;
/** Clear it all away, before a game begins. */
export function strikeCover(): void {
  if (!cast) return;
  for (const o of cast.wings) o.removeFromParent(); // the lander still owns their shapes
  for (const m of cast.crew) m.discard();
  discard(cast.rover.group);
  cast = null;
  el('dip').style.opacity = '0';
  landingDust(0, 0, Infinity, 0);
  showWild(null, 0); showPosts(null, { x: 0, z: 0 }, 0); showWalls(null, 0);
  showLamplight('cover', []);
  aimTorch(camera.position, 0, null, false);
  was = -1;
  t = 0;
}

/* ---------- Ships ---------- */

const at = new T.Vector3(), ahead = new T.Vector3(), eye = new T.Vector3(), aim = new T.Vector3(), low = new T.Vector3();
/** Fly along keys of [time, ahead, right, height]: nose the way it goes, leaning into every bend. slow: how much it has turned to hovering. */
function fly(o: T.Object3D, set: Set, keys: readonly Key[], u: number, slow = 0): void {
  const p = along(keys, u), q = along(keys, u + 0.12), r = along(keys, u + 0.5), v = along(keys, u + 0.38);
  hang(at, set, p[0], p[1], p[2]);
  hang(ahead, set, q[0], q[1], q[2]).sub(at);
  const one = atan2(ahead.x, ahead.z), climb = atan2(ahead.y, hypot(ahead.x, ahead.z));
  hang(low, set, r[0], r[1], r[2]).sub(hang(ahead, set, v[0], v[1], v[2]));
  let bend = atan2(low.x, low.z) - one;
  bend -= Math.round(bend / (2 * PI)) * 2 * PI;
  o.rotation.order = 'YXZ';
  o.position.copy(at);
  o.rotation.set(-climb * (1 - slow) * 0.8 - slow * 0.1, one, clamp(-bend * 1.5, -0.75, 0.75) * (1 - slow));
}
const LEAD: Key[] = [[0, -150, 20, 52], [1.6, -46, 9, 28], [2.5, 14, 3, 24], [3.6, 70, 12, 26], [5.4, 128, 44, 34], [7.6, 165, 34, 38], [10, 152, 8, 34], [12.5, 137, 1, 27], [16, 136, 0, 14], [19, 136, 0, 6]];
const WINGS: Key[][] = [
  [[0, -260, 70, 66], [2.4, -60, 40, 40], [3.5, 30, 30, 38], [5, 150, 44, 58], [7.5, 420, 110, 150], [11, 900, 250, 380]],
  [[0, -330, -26, 74], [3.2, -50, -16, 44], [4.3, 46, -6, 42], [5.8, 180, 22, 66], [8.3, 460, 90, 170], [12, 950, 210, 410]],
];

/* ---------- Shot by shot ---------- */

/** What a shot tells the camera: its lens, how far shadows reach around `low`, which copies of the models will do, and how hard it shakes. */
type Take = { lens: number; across: number; level: Level; shake: number; set: Set; lamp?: [strength: number, colour: string] };
const tall = () => innerWidth < innerHeight;
/** On a wide screen the menu is on the left, so what matters stays right of the middle. */
const wide = (metres: number): number => tall() ? metres * 0.15 : metres;
const BLUE = LOOK.ship.flame[1];

/** The commander on the hill. Three ships thunder over, and the base comes into view as the camera rises. */
function hill(c: Cast, d: number): Take {
  const ship = landerShip(), set = onHill, u = t - 1.2, rise = smooth(1.5, 11, t), man = leadMan(), top = groundAt(HILL.x, HILL.z);
  man.group.visible = true;
  man.wear('rifle', null, null);
  man.move({ x: HILL.x, z: HILL.z, heading: atan2(set.ax, set.az) - 0.22 + 0.34 * smooth(3, 6, t) - 0.3 * smooth(8, 12, t), working: false }, d);
  man.group.position.y = top;
  const slow = smooth(7.5, 11.5, u);
  ship.group.visible = true;
  fly(ship.group, set, LEAD, max(0, u), slow);
  ship.pose({ boosters: slow, legs: smooth(11, 14, u), ramp: 0, main: 1 - smooth(6, 9.5, u), lift: 0.55 + 0.35 * slow, time: t });
  c.wings.forEach((w, i) => { w.visible = u > 0.5 && u < 11; fly(w, set, WINGS[i], max(0, u)); });
  // What their engines blow over the hill.
  const near = [2.5, 3.5, 4.1].reduce((n, pass, i) => max(n, (i ? 0.5 : 1) * smooth(pass - 0.5, pass, u) * smooth(pass + 1.5, pass + 0.1, u)), 0);
  if (d && random() < near * 0.9) { const p = spot(set, lerp(-3, 12, random()), lerp(-9, 9, random())); kickDust(p.x, groundAt(p.x, p.z) + 0.2, p.z, 2, 6, 2.4, 0.3); }
  put(eye, set, lerp(-4.2, -10.5, rise), lerp(-0.7, -wide(2.3), rise) + sin(t * 0.13) * 0.2, 0);
  eye.y = top + lerp(0.95, 3.5, rise);
  put(aim, set, 20, lerp(wide(-0.4), wide(-3.4), rise) + (tall() ? 1.6 : 0), 0);
  aim.y = eye.y + lerp(tall() ? 6.4 : 5.6, tall() ? 1.6 : 1.9, rise);
  put(low, set, 0, 0, 1);
  return { lens: tall() ? 62 : 50, across: 30, level: 2, shake: near * 0.12, set, lamp: near > 0.02 ? [near * 260, BLUE] : undefined };
}

const DOWN = 5.4; // seconds into the shot when the ship touches the ground
/** Down between the crew and the base, on four blue fires, in a wall of dust. */
function landing(c: Cast, d: number): Take {
  const ship = landerShip(), set = atPad, u = t - CUT.landing, v = u - DOWN, now2 = descent(v), heading = set.yaw + 0.5, ground = groundAt(0, 0);
  ship.group.visible = true;
  ship.group.rotation.order = 'YXZ';
  ship.group.position.set(-sin(heading) * now2.back, ground + now2.height, -cos(heading) * now2.back);
  ship.group.rotation.set(-now2.pitch, heading, sin(t * 0.9) * 0.03 * smooth(0, 1, now2.height / 20));
  ship.pose({ ...now2, time: t, ground });
  landingDust(0, 0, v, now2.lift * (v < 0 ? 1 : max(0, 1 - v * 1.4)));
  c.crew.forEach((m, i) => {
    const p = spot(set, [-17.5, -19.5][i], [2.4, 9.6][i]);
    m.group.visible = true;
    m.move({ ...p, heading: atan2(set.ax, set.az) + [-0.1, -0.35][i], working: false }, d);
    m.group.position.y = groundAt(p.x, p.z);
  });
  const k = smooth(0, CUT.fight - CUT.landing, u), power = smooth(40, 4, now2.height) * now2.lift;
  put(eye, set, lerp(-25, -22.6, k), lerp(wide(1.5), wide(3.2), k) - (tall() ? 0 : 0.5), lerp(1.25, 1.9, k));
  put(aim, set, 0, wide(-5), 0);
  aim.y = ground + lerp(lerp(8.5, 4.9, smooth(0, 5, u)), 4.3, k) + (tall() ? 1.5 : 0);
  low.set(0, ground + 1, 0);
  return { lens: tall() ? 66 : 48, across: 40, level: 1, shake: 0.05 * power + 0.16 * exp(-max(0, v) * 4) * (v > 0 ? 1 : 0), set, lamp: power > 0.02 ? [power * 190, BLUE] : undefined };
}

/** One of them: when it comes over the plain, from where, how it runs, and when it falls. */
type Beast = { what: AlienKind; tier: Tier; from: number; a: number; r: number; toA: number; toR: number; pace: number; falls: number };
const BEASTS: Beast[] = [
  ...([[0, 30, 2, 5, 2.5, 2.7], [0, 38, 6, 6, 5.5, 3.6], [0, 46, 3, 3, 1, 5], [0.6, 48, 8, 7, 7, 4.5], [1.2, 52, 0, 4.5, -0.5, 6.3], [1.6, 54, 5, 5, 4, 7.3], [3.2, 56, 9, 6, 6.5, 8.6], [3.4, 56, 1, 4, 1.5, 9.4], [4.6, 58, 4, 5, 3.4, 10.4], [5, 60, 7, 6.5, 6.6, 11.3], [6.6, 62, 2, 5, 2, 12.6], [7, 62, 6, 5, 5, 99], [7.6, 64, 9, 7, 7, 99]] as const)
    .map(([from, a, r, toA, toR, falls], i): Beast => ({ what: 'skitter', tier: (i % 4 === 3 ? 3 : i % 3 === 1 ? 2 : 1), from, a, r, toA, toR, pace: 5.6 + i % 3 * 0.7, falls })),
  { what: 'breaker', tier: 2, from: 0, a: 44, r: 12, toA: 15, toR: 6, pace: 3.3, falls: 7.9 },
  { what: 'breaker', tier: 3, from: 3.5, a: 60, r: -1, toA: 14, toR: 2, pace: 3.5, falls: 99 },
  { what: 'colossus', tier: 1, from: 0, a: 74, r: 15, toA: 30, toR: 10, pace: 2.7, falls: 11.4 },
];
const SHELLS = [3.1, 6.1, 8.9, 11.3]; // when the cannon fires
/** The wall is open, and the three of them hold the gap. */
function fight(c: Cast, d: number): Take {
  const set = atWall, u = t - CUT.fight, { g } = c, front = atan2(set.ax, set.az), lead = leadMan();
  // Everything that lives, on its way in.
  g.wild.all = BEASTS.flatMap((b, i) => {
    const long = hypot(b.toA - b.a, b.toR - b.r), gone = clamp((u - b.from) * b.pace, 0, long);
    if (u < b.from) return [];
    const where = (m: number) => { const k = clamp(m / long, 0, 1), sway = b.what === 'colossus' ? 0 : sin(m * 0.32 + i * 2) * 1.1 * smooth(1, 0.6, k); return spot(set, lerp(b.a, b.toA, k), lerp(b.r, b.toR, k) + sway); };
    const p = where(gone), q = where(gone - 0.6), heading = gone > 0.6 ? atan2(p.x - q.x, p.z - q.z) : front + PI, id = 9000 + i;
    if (u >= b.falls) { if (now(CUT.fight + b.falls)) { wildEvent({ name: 'die', what: b.what, tier: b.tier, ...p, id }); if (b.what === 'colossus') showImpact(g, { ...p, size: 7 }); } return []; }
    return [{ kind: 'alien', id, ...p, up: b.what === 'colossus' ? 5 : 0.7, r: 1, health: 100, whole: 100, what: b.what, tier: b.tier, home: 1, heading, speed: gone < long ? b.pace : 0, gone: gone + i, goal: null, think: 9, cool: 9, hit: 9 } as unknown as Alien];
  });
  showWild(g, d);
  // Each shoots at whatever is nearest to the gap.
  const near = (from: number): Alien | undefined => { const o = g.wild.all.filter(a => a.what !== 'colossus').map(a => ({ a, far: hypot(a.x - set.x, a.z - set.z) })).sort((p, q) => p.far - q.far); return o[from % max(1, min(3, o.length))]?.a; };
  const up = (a: Alien) => groundAt(a.x, a.z) + (a.what === 'breaker' ? 1.6 : 0.7), stray = () => (random() - 0.5) * 0.9;
  const shoot = (m: Man, a: Alien | undefined) => {
    const from = a && m.muzzle();
    if (!from || !a) return;
    m.kick(0.35);
    showShot('rifle', from, [{ x: a.x + stray(), z: a.z + stray(), up: up(a) + stray() * 0.5, hit: true }]);
    showStruck({ x: a.x, z: a.z, up: up(a), down: false, kind: 'alien' });
  };
  ([[lead, 4.6, 3.9, 0, 0.13], [c.crew[0], 7.6, 8.6, 1, 0.17], [c.crew[1], 6.4, -1.7, 2, 0.19]] as const).forEach(([m, a, r, who, every], i) => {
    const mark = near(who), back = 1.5 * smooth(2, 11, u), p = spot(set, a - back, r), heading = mark ? atan2(mark.x - p.x, mark.z - p.z) : front;
    m.group.visible = true;
    m.wear('rifle', null, 'rifle');
    m.move({ ...p, heading: m.group.userData.face = d ? turnTo(m.group.userData.face ?? front, heading, 1 - exp(-d * 9)) : heading, working: false, aim: true, pitch: -0.05 }, d);
    m.group.position.y = groundAt(p.x, p.z);
    m.group.updateMatrixWorld(true);
    if (u > 0.5 && (t * 0.9 + i * 0.7) % 1.6 < 1.05 && often(every)) shoot(m, mark);
  });
  // The guns on the wall.
  let n = 0;
  for (const [id, o] of g.guns) {
    const b = g.s.buildings.find(x => x.id === id)!, a = n++ ? g.wild.all.find(x => x.what === 'colossus') ?? near(1) : near(2);
    o.since += d;
    if (!a) continue;
    const high = a.what === 'colossus' ? 5 : 0.8, far = hypot(a.x - b.x, a.z - b.z);
    o.yaw = turnTo(o.yaw, atan2(a.x - b.x, a.z - b.z), d ? 1 - exp(-d * 6) : 1);
    o.pitch = atan2(groundAt(b.x, b.z) + 4.35 - groundAt(a.x, a.z) - high, far);
    if (u > 0.3 && often(0.14 + n * 0.02)) { turretShot(g, { gun: id, barrel: o.shots, to: { x: a.x + stray(), z: a.z + stray(), up: high + stray() } }); o.shots++; o.since = 0; }
  }
  // The cannon is for the big one.
  const r = c.rover, p = spot(set, 3.2, 11.5), colossus = g.wild.all.find(x => x.what === 'colossus'), yaw = front - 0.25;
  r.group.visible = true;
  r.group.position.set(p.x, groundAt(p.x, p.z) + 0.05, p.z);
  r.group.rotation.set(0, yaw, 0);
  r.body.rotation.set(-0.05 * exp(-(t - c.fired) * 4), 0, 0);
  const mark = colossus ?? { x: spot(set, 30, 10).x, z: spot(set, 30, 10).z }, aimed = atan2(mark.x - p.x, mark.z - p.z), lift = atan2(groundAt(mark.x, mark.z) + 4.5 - r.group.position.y - 3.9, hypot(mark.x - p.x, mark.z - p.z));
  aimCannon(r, aimed - yaw, lift, max(0, t - c.fired));
  for (const at of SHELLS) if (now(CUT.fight + at)) {
    c.fired = t;
    const from = { x: p.x + sin(aimed) * 3, z: p.z + cos(aimed) * 3, up: r.group.position.y + 3.9 };
    showCannon({ from, end: { x: mark.x, z: mark.z, up: groundAt(mark.x, mark.z) + 4.5 }, hit: true, level: 2 });
  }
  const k = u / (CUT.chase - CUT.fight), blast = max(...SHELLS.map(s => u > s ? exp(-(u - s) * 4) : 0), u > 11.4 ? 1.5 * exp(-(u - 11.4) * 2.2) : 0);
  put(eye, set, lerp(-3.4, -1.2, k), lerp(wide(0.6), wide(2.6), k) + (tall() ? 3.2 : 0), lerp(1.35, 1.9, k));
  put(aim, set, 26, wide(-2.2) + (tall() ? 5 : 0), 0);
  aim.y = eye.y + (tall() ? 4.2 : 2.9);
  put(low, set, 10, 4, 1);
  const beat = (t * 31) % 2 < 1;
  return { lens: tall() ? 64 : 50, across: 40, level: 1, shake: 0.012 + blast * 0.14, set, lamp: blast > 0.05 ? [blast * 420, LOOK.shots.plasma[1]] : beat && u > 0.5 ? [38, LOOK.shots.flash] : undefined };
}
function turnTo(a: number, b: number, k: number): number { let o = b - a; o -= Math.round(o / (2 * PI)) * 2 * PI; return a + o * k; }

/** Where and when they come down around the rover: seconds into the shot, metres behind it, to the right, and how large. */
const FALLS: [at: number, back: number, right: number, size: number][] = [[0.9, 26, 9, 5], [1.7, 15, -9, 4.5], [2.7, 30, 4, 6.5], [3.5, 12, 11, 4.5], [4.5, 20, -12, 6], [5.3, 10, 8, 4.5], [6.1, 24, 2, 7], [6.9, 7, -8, 5], [7.9, 16, 6, 7], [8.6, 9, -3, 6]];
const PACE = 13.5;
/** Flat out over the plain, with the sky coming down behind. */
function chase(c: Cast, d: number): Take {
  const set = onTrack, u = t - CUT.chase, r = c.rover, way = (s: number) => spot(set, s * PACE, sin(s * 0.75) * 5), p = way(u), q = way(u + 0.1), heading = atan2(q.x - p.x, q.z - p.z);
  const h = (a: number, s: number) => groundAt(p.x + sin(heading) * a + cos(heading) * s, p.z + cos(heading) * a - sin(heading) * s), front = h(2.2, 0), back = h(-2.2, 0), left = h(0, 1.4), right = h(0, -1.4), bump = sin(u * 9.1) * sin(u * 5.3);
  r.group.visible = true;
  r.group.position.set(p.x, (front + back + left + right) / 4 + 0.06, p.z);
  r.group.rotation.set(-atan2(front - back, 4.4), heading, atan2(left - right, 2.8));
  r.body.position.y = bump * 0.07;
  r.body.rotation.set(sin(u * 7.3) * 0.022, 0, cos(u * 0.75) * 0.05 + bump * 0.02);
  c.rolled += d * PACE / 0.74;
  for (const w of r.wheels) w.rotation.x = c.rolled;
  aimCannon(r, 0.15 * sin(u), 0.1, 9);
  aimTorch(r.group.position, heading, 'heavy', true);
  if (d) {
    leaveTracks(r, 'wheel', p.x, p.z, heading, () => true);
    for (let i = often(0.022); i > 0; i--) { const s = random() < 0.5 ? 1.45 : -1.45, x = p.x - sin(heading) * 2.4 + cos(heading) * s, z = p.z - cos(heading) * 2.4 - sin(heading) * s; kickDust(x, groundAt(x, z) + 0.3, z, 1, 3.4, 2.1, 0.5); }
  }
  let blast = 0;
  const falls = FALLS.map(([when, behind, side, size]) => { const o = way(when), e = { x: o.x - set.ax * behind - set.az * side, z: o.z - set.az * behind + set.ax * side, size }; return { ...e, left: when - u, quiet: true as const }; });
  falls.forEach((f, i) => { const since = -f.left; if (now(CUT.chase + FALLS[i][0])) showImpact({ ...c.g, s: { ...c.g.s, x: p.x, z: p.z } }, f); if (since > 0) blast = max(blast, exp(-since * 3.2) * f.size / 7); });
  c.g.falls = falls.filter(f => f.left > 0 && f.left < 3);
  c.g.s.x = p.x; c.g.s.z = p.z;
  // Ahead of it and low, looking back. It draws level, and then it is past us.
  const k = smooth(0, CUT.end - CUT.chase, u), lead = lerp(13, 7.2, k), side = lerp(wide(2.6), wide(5.4), k) + (tall() ? 1.5 : 0), e = spot({ ...set, ...p }, lead, side), behind = way(u - 1.1);
  eye.set(e.x, max(groundAt(e.x, e.z) + 0.55, r.group.position.y + lerp(0.9, 1.7, k)), e.z);
  aim.set(lerp(p.x, behind.x, 0.35), r.group.position.y + (tall() ? 3.9 : 3), lerp(p.z, behind.z, 0.35));
  const over = wide(lerp(-2.6, -0.9, k)); // away from the menu
  aim.x += set.az * over; aim.z -= set.ax * over;
  low.copy(r.group.position);
  return { lens: tall() ? 64 : 52, across: 34, level: 1, shake: 0.022 + blast * 0.17, set: back0, lamp: blast > 0.05 ? [blast * 120, LOOK.meteor.fire[1]] : undefined };
}
const back0 = place(onTrack.x, onTrack.z, -onTrack.ax, -onTrack.az); // it looks back

/* ---------- Every frame ---------- */

/** For tests and pictures: be at this moment next. */
export function coverAt(seconds: number): void { const gap = seconds - t; t = seconds - 1 / 60; if (gap < 0 || gap > 0.3) was = -1; }

export function showCover(d: number): void {
  const fresh = !cast, c = cast ??= gather(), ship = landerShip(), lead = leadMan();
  if (fresh) d = 0; // putting it all up takes a moment, which is not part of the film
  const old = was;
  was = fresh || old < 0 ? -1 : t;
  t += d;
  if (calm.matches) t = 13; // no flying about for those who get dizzy: one calm picture
  if (t >= CUT.end) { t -= CUT.end; was = -1; }
  if (was < 0 && d) was = t - 1e-4;
  const cut = t < CUT.landing ? CUT.hill : t < CUT.fight ? CUT.landing : t < CUT.chase ? CUT.fight : CUT.chase;

  for (const o of [ship.group, lead.group, c.rover.group, ...c.wings, ...c.crew.map(m => m.group)]) o.visible = false;
  c.g.falls = [];
  if (cut !== CUT.landing) landingDust(0, 0, Infinity, 0);
  if (cut !== CUT.fight) { c.g.wild.all = []; c.g.s.x = atWall.x; c.g.s.z = atWall.z; showWild(null, 0); c.fired = -9; }
  if (cut !== CUT.chase) { aimTorch(camera.position, 0, null, false); c.rover.body.position.y = 0; }
  if (cut === CUT.hill) c.g.falls = STARS.map(([when, a, r, size]) => ({ ...spot(onHill, a, r), size, left: when - t, quiet: true as const })).filter(f => f.left > 0 && f.left < 5);
  const take = cut === CUT.hill ? hill(c, d) : cut === CUT.landing ? landing(c, d) : cut === CUT.fight ? fight(c, d) : chase(c, d);
  if (cut === CUT.hill) STARS.forEach(([when, a, r, size]) => { if (now(when)) { const p = spot(onHill, a, r); showImpact(c.g, { ...p, size }); } });

  showBuildings(c.g.s.buildings);
  inPicture(kind => (kind === 'turret') === (cut >= CUT.fight), cut === CUT.landing || cut === CUT.fight);
  showRoads(c.g.s.roads, c.g.s.buildings);
  showCrags(c.g.s.buildings, c.g.s.roads);
  showWalls(c.g, d);
  showPosts(c.g, c.g.s, d);
  frame(take, c);

  // Dark at the start and at every cut.
  const edge = min(t - cut, (cut === CUT.hill ? CUT.landing : cut === CUT.landing ? CUT.fight : cut === CUT.fight ? CUT.chase : CUT.end) - t);
  el('dip').style.opacity = calm.matches ? '0' : String(1 - smooth(0, cut === CUT.hill && t < 3 ? 1.1 : DIP, edge));
}
/** Falling stars over the hill, and where beyond the base they come down. */
const STARS: [at: number, ahead: number, right: number, size: number][] = [[3.2, 520, -60, 7], [7.4, 420, 120, 9], [8.6, 560, 20, 7], [11.2, 330, 70, 11], [12.3, 480, -50, 8], [14.6, 300, 30, 12], [16.4, 420, 90, 9]];

function frame(take: Take, c: Cast): void {
  if (!calm.matches && take.shake) {
    const k = take.shake;
    eye.x += (sin(t * 61) + sin(t * 97 + 1)) * k * 0.5; eye.y += (sin(t * 71 + 2) + sin(t * 113)) * k * 0.5; eye.z += (sin(t * 83 + 4)) * k * 0.5;
    aim.y += sin(t * 89) * k * 2; aim.x += sin(t * 67) * k * 2;
  }
  eye.y = max(eye.y, groundAt(eye.x, eye.z) + 0.45);
  camera.position.copy(eye);
  camera.up.set(0, 1, 0);
  camera.lookAt(aim);
  if (camera.fov !== take.lens) { camera.fov = take.lens; camera.updateProjectionMatrix(); }
  showDetail(true, 0);
  showRubble(camera.position, 20, c.g.s.buildings, c.g.s.roads);
  air.visible = false; // the cover stays clear
  // What is far off is drawn simpler, and whoever stands close by as fine as it gets.
  showLevel(scene, take.level);
  for (const o of [leadMan().group, ...c.crew.map(m => m.group), c.rover.group]) if (o.visible) showLevel(o, 0);
  for (const o of [landerShip().group, ...c.wings]) if (o.visible) { const far = o.position.distanceTo(eye); showLevel(o, far < 45 ? 0 : far < 90 ? 1 : 2); }
  light(DAY * 0.78, low, camera.position, renderer.getPixelRatio(), take.set.yaw, take.across, 340, camera);
  // The one lamp there is follows whatever burns.
  if (take.lamp) { const [strength, colour] = take.lamp; filmLamp(take.set === atWall ? put(at, atWall, strength > 50 ? 9 : 6.5, strength > 50 ? 9 : 4, strength > 50 ? 4 : 1.7) : take.set === back0 ? at.copy(c.rover.group.position).add(low.set(-take.set.ax * -5, 4, -take.set.az * -5)) : at.copy(landerShip().group.position).setY(max(landerShip().group.position.y - 1, groundAt(0, 0) + 2)), strength, colour); }
}
