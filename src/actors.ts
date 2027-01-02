// Draws the lander, commander, rover, crew ship and wreck. Reads the game, never changes it.
import * as T from 'three';
import { ZERO } from './data.ts';
import { BUNK, DECK, offShip, shipFloor } from './aboard.ts';
import { handTool, landingSite, hasOre, isAboard, others, rovers, total, type Game } from './game.ts';
import { LOOK } from './look.ts';
import { clamp, distance, lerp, near, smooth, turn } from './maths.ts';
import { discard, meshes, wreckModel } from './models.ts';
import { aimCannon, FOLDED, STAND, fit, loadSkip, makeVehicle, poseDigger, rollTracks, type Reach, type VehicleMesh } from './rover.ts';
import { cargoSize, kindOf, vehicleOf } from './vehicles.ts';
import type { RoverState } from './state.ts';
import { resetCrew, showCrew } from './crew.ts';
import { piecesOn } from './gear.ts';
import { makeMan, type Man } from './man.ts';
import { LANDED, makeShip, type Ship } from './ship.ts';
import { CREW_FILM, FILM, RAMP, RAMP_SLOPE, WALK_FROM, descent, fromShip, park } from './flight.ts';
import { groundAt } from './planet.ts';
import { SHOULDER, aimedAt, primaryOf, sidearmOf } from './weapons.ts';
import { berth, portShip } from './port.ts';
import { sickbed } from './body.ts';
import { BED, floorUnder, fromPlan, planOf, roomAt } from './plans.ts';
import { bareGround } from './roads.ts';
import { softSpot } from './surfaces.ts';
import { landingDust, settleDust } from './dust.ts';
import { leaveTracks } from './tracks.ts';
import { aimTorch, chip, drillDust, kickDust, puff, scene, showLamplight } from './world.ts';

const { sin, cos, atan2 } = Math;
let ship: Ship, man: Man, rover: VehicleMesh | null = null, crewShip: Ship | null = null, rampOut = 0;
const accent = LOOK.accent;
const wreck = meshes(wreckModel());
wreck.position.set(ZERO.x, groundAt(ZERO.x, ZERO.z), ZERO.z);
wreck.rotation.y = 0.8;
scene.add(wreck);

/** Where things were one tick ago, so drawing can glide between ticks at any screen speed. */
type Pose = { x: number; z: number; heading: number };
export type Before = { man: Pose; rover: Pose | null };
const pose = (o: Pose): Pose => ({ x: o.x, z: o.z, heading: o.heading });
export const remember = (g: Game): Before => ({ man: pose(g.s), rover: g.s.rover && pose(g.s.rover) });
const between = (a: Pose | null, b: Pose, t: number): Pose => {
  if (!a || distance(a, b) > 3) return pose(b);
  const from = near(b, a);
  return { x: lerp(from.x, b.x, t), z: lerp(from.z, b.z, t), heading: turn(a.heading, b.heading, t) };
};

export function resetActors(): void {
  if (ship) { ship.discard(); man.discard(); }
  for (const v of vehicles.values()) discard(v.group);
  vehicles.clear();
  crewShip?.discard();
  resetCrew();
  rover = crewShip = null;
  beams = '';
  showLamplight('rovers', []);
  rampOut = 0;
  ship = makeShip(accent);
  ship.group.rotation.order = 'YXZ';
  man = makeMan(accent);
  scene.add(ship.group, man.group);
  settleShip(park([]).heading);
}
/** The commander has fired: the weapon jumps, and shots leave from its muzzle. */
export function fired(kick: number): T.Vector3 { man.group.updateMatrixWorld(true); man.kick(kick); return man.muzzle() ?? man.group.position.clone().setY(man.group.position.y + SHOULDER); }
export const landerShip = (): Ship => ship;
/** Make what comes later: the ship with its roof off, and the second ship once it has somewhere to land. Returns what it made, or null. */
let cutOpen: Ship | null = null;
export function readyShips(g: Game): T.Object3D | null {
  if (cutOpen !== ship) { cutOpen = ship; ship.open(1); ship.open(0); return ship.group; }
  return !crewShip && landingSite(g) ? makeCrewShip().group : null;
}
function makeCrewShip(): Ship {
  crewShip = makeShip(accent, '02');
  crewShip.group.rotation.order = 'YXZ';
  crewShip.group.visible = false;
  scene.add(crewShip.group);
  return crewShip;
}
let parked = 0;
/** Stand the ship on its legs where it belongs. */
export function settleShip(heading = parked): void {
  parked = heading;
  ship.group.position.set(0, groundAt(0, 0), 0);
  ship.group.rotation.set(0, heading, 0);
}

/** The hill the commander stands on behind the main menu, looking over the lander to the giant. */
export const HILL = { x: 62, z: 120 };
export const leadMan = (): Man => man;

/** Finer bodies when the camera is close. */
export function showDetail(near: boolean, ring: number): void {
  man.close(near);
  marker.visible = ring > 0 && man.group.visible;
  marker.position.copy(man.group.position).y += 0.12;
  marker.material.opacity = ring * 0.6;
}
/** A thin ring on the ground, so the commander is easy to find among the crew from high up. */
const marker = new T.Mesh(new T.RingGeometry(0.86, 0.95, 56).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: LOOK.commanderRing, transparent: true, depthWrite: false }));
marker.visible = false;
marker.renderOrder = 1;
scene.add(marker);

/** What the camera should follow. */
export const focus = new T.Vector3();

export function showActors(g: Game, before: Before, t: number, d: number): void {
  const s = g.s, scenePlaying = g.cutscene;
  const landing = scenePlaying?.kind === 'landing', filmTime = scenePlaying ? scenePlaying.t + t / 60 : 0, out = landing ? stepOut(g, filmTime - FILM.touchdown - WALK_FROM) : null;
  showMan(g, out ?? between(before.man, s, t), d, out?.lift);
  if (s.rover) rover = showRover(g, s.rover, s.inRover ? between(before.rover, s.rover, t) : { ...near(s, s.rover), heading: s.rover.heading }, true, d);
  for (const r of others(s)) showRover(g, r, { ...near(s, r), heading: r.heading }, false, d);
  if (vehicles.size > rovers(s).length) for (const [r, v] of vehicles) if (!rovers(s).includes(r)) { discard(v.group); vehicles.delete(r); }
  const open = s.inRover && rover?.kind === 'light';
  if (open) takeSeat(rover!, d);
  parkedBeams(g);
  if (s.inRover) focus.copy(rover!.group.position).y += rover!.kind === 'light' ? 1.5 : 2.5;
  else if (landing) focus.set(s.x, groundAt(s.x, s.z) + 2, s.z);
  else focus.copy(man.group.position).y += 1.4;
  const lead = s.inRover ? rover!.group : man.group;
  aimTorch(lead.position, lead.rotation.y, s.inRover ? kindOf(s.rover!) : null, !scenePlaying && !isAboard(g) && !roomAt(s.buildings, s));

  const pad = landingSite(g);
  const spot = pad && berth(pad), deck = spot ? groundAt(pad.x, pad.z) + spot.floor : 0, at = scenePlaying?.kind === 'crew' ? { t: filmTime - CREW_FILM.touchdown } : portShip(g);
  if (at && spot) {
    crewShip ??= makeCrewShip();
    crewShip.group.scale.setScalar(spot.size);
    crewShip.group.position.set(spot.x, deck, spot.z);
    crewShip.group.rotation.set(0, pad.angle, 0);
  }
  if (crewShip) crewShip.group.visible = !!at;
  showCrew(g, d, !scenePlaying || scenePlaying.kind === 'blackout');
  man.group.visible = (!s.inRover || open) && (!landing || !!out);
  if (landing) { if (filmTime >= FILM.sky) comeDown(ship, 0, groundAt(0, 0), 0, g.ship.heading, filmTime - FILM.touchdown, d); }
  else {
    settleShip(g.ship.heading);
    settleDust(d);
    glare.visible = false;
    rampOut = Math.max(g.ramp, rampOut - d * 0.5);
    ship.pose({ ...LANDED, ramp: rampOut });
    if (crewShip && at && spot && (at.t || scenePlaying?.kind === 'crew')) comeDown(crewShip, spot.x, deck, spot.z, pad.angle, at.t, d);
    else if (crewShip && at) crewShip.pose(LANDED);
    if (scenePlaying?.kind === 'crew' && crewShip) { focus.copy(crewShip.group.position); focus.y = Math.min(focus.y, deck + 60) + 2; }
  }
}

/** Engine light on the ground while a ship comes down. */
const glare = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: softSpot, color: new T.Color(LOOK.ship.flame[1]).multiplyScalar(2), transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
glare.renderOrder = 1;
glare.visible = false;
scene.add(glare);

/** Put a ship somewhere on its way down. t is seconds from touchdown. */
function comeDown(o: Ship, x: number, ground: number, z: number, heading: number, t: number, d: number): void {
  const at = descent(t);
  o.group.position.set(x - sin(heading) * at.back, ground + at.height, z - cos(heading) * at.back);
  o.group.rotation.set(-at.pitch, heading, 0);
  o.pose({ ...at, time: t + 50, ground });
  if (o === ship) rampOut = at.ramp;
  const shine = at.lift * at.boosters * smooth(38, 3, at.height);
  glare.visible = shine > 0.01;
  glare.material.opacity = o === ship ? shine : shine * 0.3; // a black deck shows it much more than dust does
  glare.scale.setScalar(22 + at.height * 0.9);
  glare.position.set(x - sin(heading) * 3, ground + 0.12, z - cos(heading) * 3);
  if (o === ship) return landingDust(x, z, t, at.lift);
  if (!d || at.height > 26 || at.lift < 0.05) return;
  // Dust rolls out from under the engines.
  for (let i = 0; i < 3; i++) {
    const a = Math.random() * 6.28, far = 4 + Math.random() * 9;
    kickDust(x + sin(a) * far, ground + 0.5, z + cos(a) * far, 1, 10 + 16 * at.lift, 4.6 * (1 - at.height / 34), 0.13);
  }
}

/** The commander walks from the door, down the ramp, to where play begins. Null before they appear. */
type Out = Pose & { lift: number };
function stepOut(g: Game, t: number): Out | null {
  if (t < 0) return null;
  // Straight down the ramp, then across to the starting place.
  const door = fromShip(g.ship.heading, 1.2, RAMP.z), foot = fromShip(g.ship.heading, 6.4, RAMP.z), long = distance(door, foot), rest = distance(foot, g.s);
  const u = clamp(t / (FILM.end - FILM.touchdown - WALK_FROM - 0.25), 0, 1), gone = u * (long + rest), k = Math.min(1, gone / long), far = clamp((gone - long) / rest, 0, 1);
  const x = lerp(lerp(door.x, foot.x, k), g.s.x, far), z = lerp(lerp(door.z, foot.z, k), g.s.z, far), out = 1.2 + k * long - RAMP.x;
  const heading = turn(turn(atan2(foot.x - door.x, foot.z - door.z), atan2(g.s.x - foot.x, g.s.z - foot.z), clamp((gone - long + 0.5) * 1.5, 0, 1)), g.s.heading, clamp(u * 5 - 4, 0, 1));
  return { x, z, heading, lift: Math.min(RAMP.y, Math.max(0, RAMP.y - out * RAMP_SLOPE)) };
}

/** The ground, or the floor of a building, wherever somebody stands. */
const floorAt = (g: Game, m: { x: number; z: number }): number => shipFloor(g.ship.heading, m) ?? groundAt(m.x, m.z) + (g.s.buildings.some(b => b.kind === 'pad' && distance(b, m) < 7.7) ? 0.5 : floorUnder(g.s.buildings, m));
function showMan(g: Game, m: Pose, d: number, lift = 0): void {
  const a = g.arms, mark = aimedAt(g), eye = mark && near(m, mark);
  man.wear(primaryOf(g), sidearmOf(g), a.out);
  man.dress(piecesOn(g.s));
  man.move({ ...m, working: g.mining && !g.s.inRover, tool: handTool(g.s), aim: a.facing !== null && !a.reload, pitch: mark && eye ? atan2(groundAt(mark.x, mark.z) + mark.up - groundAt(m.x, m.z) - SHOULDER, Math.hypot(eye.x - m.x, eye.z - m.z)) : 0 }, d);
  man.group.position.y = lift ? groundAt(m.x, m.z) + lift : floorAt(g, m);
  const b = sickbed(g);
  if (b) {
    const at = fromPlan(b, BED);
    man.lie(d);
    man.group.position.set(at.x, groundAt(b.x, b.z) + planOf(b)!.floor + BED.y, at.z);
    man.group.rotation.y = b.angle;
    return;
  }
  if (g.sleep) {
    // On their back on the bunk, head towards the tail.
    const at = offShip(g.ship.heading, { x: BUNK.x, z: BUNK.z + 0.92 });
    man.group.position.set(at.x, groundAt(0, 0) + DECK + BUNK.high + 0.16, at.z);
    man.group.rotation.set(-Math.PI / 2, g.ship.heading, 0, 'YXZ');
    return;
  }
  man.group.rotation.set(0, m.heading, 0);
  if (!g.s.inRover && !lift && shipFloor(g.ship.heading, m) === null) leaveTracks(man, 'foot', m.x, m.z, m.heading, bare(g));
}

const bare = (g: Game) => (x: number, z: number) => bareGround(g.s.buildings, g.s.roads, { x, z });

/** How a vehicle sits on its springs: tilt and height, each with its own speed. */
type Springs = { speed: number; heading: number; x: number; z: number; steer: number; dive: number; diveV: number; roll: number; rollV: number; sink: number; sinkV: number; high: number };
const springs = new WeakMap<VehicleMesh, Springs>();
/** One mesh for each vehicle of the game, whoever drives it. */
const vehicles = new Map<RoverState, VehicleMesh>();
function meshOf(r: RoverState): VehicleMesh {
  let v = vehicles.get(r);
  if (!v) { vehicles.set(r, v = makeVehicle(kindOf(r))); scene.add(v.group); }
  return v;
}
/** now: the one being driven, or driven last. */
function showRover(g: Game, state: RoverState, r: Pose, now: boolean, d: number): VehicleMesh {
  const mesh = meshOf(state), { group, body, wheels, arm, kind } = mesh, { x: apart, z: rows, r: size, ahead: A, side: S } = STAND[kind], sx = sin(r.heading), cz = cos(r.heading);
  const up = g.s.upgrades, out = now && g.cannon.out;
  fit(mesh, !!up.arm, !!up.rack, up.siege ? 2 : up.cannon ? 1 : 0);
  aimCannon(mesh, out ? g.cannon.yaw - r.heading : 0, out ? g.cannon.pitch : 0, now ? g.cannon.since : 99);
  mesh.wear?.(state);
  // Sit on the ground under the four corners.
  const h = (ahead: number, side: number) => { const p = { x: r.x + sx * ahead + cz * side, z: r.z + cz * ahead - sx * side }; return groundAt(p.x, p.z) + floorUnder(g.s.buildings, p); };
  const front = h(A, 0), back = h(-A, 0), left = h(0, S), right = h(0, -S);
  group.position.set(r.x, (front + back + left + right) / 4 + 0.05, r.z);
  group.rotation.set(-atan2(front - back, A * 2), r.heading, atan2(left - right, S * 2));
  if (now) for (const w of wheels) w.rotation.x = g.wheel * 0.74 / size;
  if (mesh.digger) loadSkip(mesh.digger, total(state.cargo) / cargoSize(g.s.upgrades, state));
  if (d > 0) {
    let s = springs.get(mesh);
    if (!s || distance(s, r) > 4) springs.set(mesh, s = { speed: 0, heading: r.heading, x: r.x, z: r.z, steer: 0, dive: 0, diveV: 0, roll: 0, rollV: 0, sink: 0, sinkV: 0, high: group.position.y });
    // The body leans against what the wheels do: back when it pulls away, forwards when it brakes, outwards in a bend, and it bounces over bumps.
    const was = near(r, s), gone = (r.x - was.x) * sx + (r.z - was.z) * cz, turned = Math.atan2(sin(r.heading - s.heading), cos(r.heading - s.heading)), speed = gone / d, pull = clamp((speed - s.speed) / d, -30, 30), bend = clamp(turned / d, -2.5, 2.5), bump = clamp((group.position.y - s.high) / d, -4, 4), k = Math.min(d, 1 / 30);
    s.speed = lerp(s.speed, speed, 0.35);
    if (mesh.digger) { // heavy and without springs: only its tracks turn, and the arm works
      if (gone || turned) rollTracks(mesh.digger, gone - turned * apart, gone + turned * apart);
      moveArm(g, mesh.digger, r, now, d);
    } else {
      const soft = kind === 'light' ? 1.35 : 1; // the light one bounces about more
      s.diveV += (-s.dive * 60 - s.diveV * 7 - pull * 0.5 * soft) * k; s.dive = clamp(s.dive + s.diveV * k, -0.07, 0.07);
      s.rollV += (-s.roll * 60 - s.rollV * 7 + bend * speed * 0.5 * soft) * k; s.roll = clamp(s.roll + s.rollV * k, -0.08, 0.08);
      s.sinkV += (-s.sink * 80 - s.sinkV * 6 - bump * 1.6 + (Math.abs(speed) > 2 ? sin(g.wheel * 5.3) * sin(g.wheel * 2.1) * 3 : 0)) * k; s.sink = clamp(s.sink + s.sinkV * k, kind === 'light' ? -0.06 : -0.12, kind === 'light' ? 0.07 : 0.12);
    }
    s.steer = lerp(s.steer, clamp(bend * 0.3, -0.45, 0.45), Math.min(1, d * 8));
    s.heading = r.heading; s.x = r.x; s.z = r.z; s.high = group.position.y;
    body.rotation.set(s.dive, 0, s.roll);
    body.position.y = s.sink;
    // Each wheel finds its own ground; the front ones steer one way and the back ones the other.
    const n = rows.length, long = rows[n - 1];
    wheels.forEach((w, i) => { const side = i < n ? -apart : apart, along = rows[i % n], flat = (front - back) / (A * 2) * along + (right - left) / (S * 2) * -side; w.position.y = size + clamp(h(along, side) - (front + back + left + right) / 4 - flat, -0.2, 0.2); w.rotation.y = s.steer * (along / long) * (kind === 'light' && along < 0 ? 0.3 : 1); });
    leaveTracks(mesh, 'wheel', r.x, r.z, r.heading, bare(g));
  }
  if (arm) arm.rotation.y = now && g.s.inRover && g.mining ? sin(g.s.time * 40) * 0.03 : 0;
  return mesh;
}
const seat = new T.Vector3();
/** The commander in the seat of the light rover, on the left behind the wheel. */
function takeSeat(v: VehicleMesh, d: number): void {
  man.sit(1.03, clamp((springs.get(v)?.steer ?? 0) / 0.45, -1, 1), d);
  v.group.updateMatrixWorld(true);
  man.group.position.copy(v.body.localToWorld(seat.set(0.32, 0, -0.27)));
  v.body.getWorldQuaternion(man.group.quaternion);
}

/* ---------- The arm of the excavator ---------- */
/** One bucket: where the pin of the bucket goes, and when. far and high are measured from the place it digs, or from the machine while it carries. */
const BITE = 5.2; // seconds from one bucket to the next
let bite = 0;
type Digger = NonNullable<VehicleMesh['digger']>;
function moveArm(g: Game, m: Digger, r: Pose, now: boolean, d: number): void {
  const at = now && g.s.inRover && g.mining ? g.dig : null, want: Reach = { ...FOLDED };
  if (at) {
    bite = (bite + d / BITE) % 1;
    const to = near(r, at), dx = to.x - r.x, dz = to.z - r.z, aim = Math.atan2(sin(Math.atan2(dx, dz) - r.heading), cos(Math.atan2(dx, dz) - r.heading)), rock = !!at.crag, far = Math.min(5.15, Math.hypot(dx, dz) - (at.crag ? at.crag.walls[0].r * 0.92 : 0)), level = groundAt(r.x + sin(r.heading + aim) * (far - 0.8), r.z + cos(r.heading + aim) * (far - 0.8)) - groundAt(r.x, r.z);
    const low = rock ? 1.5 : Math.max(-1.6, level) + 0.86, back = aim + (Math.cos(aim) < 0 ? 0 : aim > 0 ? Math.PI - aim : -Math.PI - aim), home = Math.abs(back) < 0.01 ? Math.PI : back;
    // Reach out, bite and draw in, lift, turn round, tip it into the skip, turn back.
    const steps: [number, number, number, number, number][] = [[0, aim, far, low + 1.1, -0.35], [0.1, aim, far, low + 0.1, -0.2], [0.32, aim, far - (rock ? 0.9 : 1.7), low + (rock ? 0.9 : -0.1), 1.1], [0.42, aim, 3.6, Math.max(2.6, low + 1), 1.5], [0.6, home, 3.1, 3.25, 1.45], [0.67, home, 3.2, 3.2, -0.7], [0.74, home, 3.1, 3.3, -0.6], [0.92, aim, 3.9, Math.max(2.5, low + 1.1), -0.2], [1, aim, far, low + 1.1, -0.35]];
    let i = 0;
    while (steps[i + 1][0] < bite) i++;
    const [a, b] = [steps[i], steps[i + 1]], k = smooth(0, 1, (bite - a[0]) / (b[0] - a[0])), mix = (n: 1 | 2 | 3 | 4) => lerp(a[n], b[n], k);
    Object.assign(want, { swing: mix(1), far: mix(2), high: mix(3), curl: mix(4) });
    const away = (dist: number, turn: number) => ({ x: r.x + sin(r.heading + turn) * dist, z: r.z + cos(r.heading + turn) * dist });
    if (bite > 0.1 && bite < 0.34 && Math.random() < d * 40) { const p = away(want.far, want.swing), y = rock ? groundAt(r.x, r.z) + want.high - 0.4 : groundAt(p.x, p.z) + 0.3; kickDust(p.x, y, p.z, 1, 2.6, 1.7, 0.5); }
    if (bite > 0.63 && bite < 0.72 && Math.random() < d * 50) { const p = away(3.1, want.swing); kickDust(p.x, groundAt(r.x, r.z) + 1.9, p.z, 1, 1.4, 1.2, 0.2); }
  } else bite = 0;
  const ease = Math.min(1, d * (at ? 9 : 1.6)), o = m.now, next: Reach = { swing: lerp(o.swing, want.swing, ease), far: lerp(o.far, want.far, ease), high: lerp(o.high, want.high, ease), curl: lerp(o.curl, want.curl, ease) };
  if (Math.abs(next.swing - o.swing) + Math.abs(next.far - o.far) + Math.abs(next.high - o.high) + Math.abs(next.curl - o.curl) > 1e-4) poseDigger(m, next);
}

/** Headlights of the rovers nobody is driving. The one being driven has the real lamp. */
const AHEAD = { light: 4.3, heavy: 6.6, digger: 5.6 }; // where the light of each falls
let beams = '';
function parkedBeams(g: Game): void {
  const s = g.s, out = [...s.rover && !s.inRover ? [s.rover] : [], ...others(s)].filter(r => !roomAt(s.buildings, r)).map(r => ({ ...near(s, r), heading: r.heading, kind: r.kind })), key = out.map(r => [r.x, r.z, r.heading].map(n => n.toFixed(1))).join();
  if (key === beams) return;
  beams = key;
  showLamplight('rovers', out.map(r => ({ x: r.x + sin(r.heading) * AHEAD[kindOf(r)], z: r.z + cos(r.heading) * AHEAD[kindOf(r)], radius: kindOf(r) === 'light' ? 2.4 : 3.4, long: 1.55, angle: r.heading, colour: LOOK.light.beam })));
}

/** How hard the commander pushes the drill right now, 0 to 1, for its sound. */
export const drillPush = (): number => man.bite()?.push ?? 0;
/** One unit has come loose under the drill. */
export function breakLoose(colour: string): void {
  const at = man.bite()?.at;
  if (!at) return;
  chip(at.x, at.y, at.z, colour, 9, 4.2, 1.35);
  kickDust(at.x, at.y, at.z, 4, 1.8, 0.8, 0.8);
}
/** Sparks and dust that go on while something is happening. */
export function actorDust(g: Game, d: number): void {
  const r = g.s.rover, t = g.target;
  const drilled = g.mining && !g.s.inRover && handTool(g.s) === 'drill';
  if (drilled && t) drillDust(man.bite(), LOOK.mineral[t.kind], d);
  else if (g.mining && t && hasOre(t) && Math.random() < 0.35) puff(t.x, groundAt(t.x, t.z) + 1, t.z, LOOK.mineral[t.kind], 1, 4, 0.8);
  // Every wheel throws up its own dust, more of it the faster it goes. Roads are clean.
  if (g.s.inRover && r && g.speed > 1) {
    const s = sin(r.heading), c = cos(r.heading), v = vehicleOf(r), kind = kindOf(r), W = STAND[kind].x + 0.05, L = kind === 'light' ? 1.3 : 2.4, much = g.speed / (kind === 'digger' ? 5.5 : 9) * (v.wide / 1.9) * (bareGround(g.s.buildings, g.s.roads, r) ? 1 : 0.12);
    for (const side of [-W, W]) for (const back of [-L, 0]) if (Math.random() < much * (back ? 0.75 : 0.3)) { const x = r.x + s * back + c * side, z = r.z + c * back - s * side; kickDust(x, groundAt(x, z) + 0.25, z, 1, 1.6 + much * 1.2, 1.3 + much * 1.1, 1.1); }
  }
}
