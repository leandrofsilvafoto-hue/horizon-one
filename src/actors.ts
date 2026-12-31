// Draws the lander, commander, rover, crew ship and wreck. Reads the game, never changes it.
import * as T from 'three';
import { TUNE, ZERO } from './data.ts';
import { BUNK, DECK, offShip, shipFloor } from './aboard.ts';
import { landingSite, hasOre, isAboard, others, type Game } from './game.ts';
import { LOOK } from './look.ts';
import { clamp, distance, lerp, near, smooth, turn } from './maths.ts';
import { discard, meshes, wreckModel } from './models.ts';
import { makeRover, type RoverMesh } from './rover.ts';
import { resetCrew, showCrew } from './crew.ts';
import { makeMan, type Man } from './man.ts';
import { LANDED, makeShip, type Ship } from './ship.ts';
import { CREW_FILM, FILM, RAMP, RAMP_SLOPE, WALK_FROM, descent, fromShip, park } from './flight.ts';
import { groundAt } from './planet.ts';
import { berth, portShip } from './port.ts';
import { floorUnder, roomAt } from './plans.ts';
import { bareGround } from './roads.ts';
import { softSpot } from './surfaces.ts';
import { landingDust, settleDust } from './dust.ts';
import { leaveTracks } from './tracks.ts';
import { aimTorch, kickDust, puff, scene, showLamplight } from './world.ts';

const { sin, cos, atan2 } = Math;
let ship: Ship, man: Man, rover: RoverMesh | null = null, spares: RoverMesh[] = [], crewShip: Ship | null = null, rampOut = 0;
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
  for (const r of [rover, ...spares]) if (r) discard(r.group);
  spares = [];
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
export const landerShip = (): Ship => ship;
let parked = 0;
/** Stand the ship on its legs where it belongs. */
export function settleShip(heading = parked): void {
  parked = heading;
  ship.group.position.set(0, groundAt(0, 0), 0);
  ship.group.rotation.set(0, heading, 0);
}

/** The hill the commander stands on behind the main menu, looking over the lander to the giant. */
export const HILL = { x: 62, z: 120 };
export function poseForTitle(): void {
  man.group.position.set(HILL.x, groundAt(HILL.x, HILL.z), HILL.z);
  man.group.rotation.y = atan2(-HILL.x, -HILL.z) - 0.25;
  man.rest(performance.now() / 1000);
}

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
  if (s.rover) showRover(g, rover ??= newRover(), s.inRover ? between(before.rover, s.rover, t) : { ...near(s, s.rover), heading: s.rover.heading }, true, d);
  others(s).forEach((r, i) => showRover(g, spares[i] ??= newRover(), { ...near(s, r), heading: r.heading }, false, d));
  parkedBeams(g);
  if (s.inRover) focus.copy(rover!.group.position).y += 2.5;
  else if (landing) focus.set(s.x, groundAt(s.x, s.z) + 2, s.z);
  else focus.copy(man.group.position).y += 1.4;
  const lead = s.inRover ? rover!.group : man.group;
  aimTorch(lead.position, lead.rotation.y, s.inRover, !scenePlaying && !isAboard(g) && !roomAt(s.buildings, s));

  const pad = landingSite(g);
  const spot = pad && berth(pad), deck = spot ? groundAt(pad.x, pad.z) + spot.floor : 0, at = scenePlaying?.kind === 'crew' ? { t: filmTime - CREW_FILM.touchdown } : portShip(g);
  if (at && spot) {
    if (!crewShip) { scene.add((crewShip = makeShip(accent, '02')).group); crewShip.group.rotation.order = 'YXZ'; }
    crewShip.group.scale.setScalar(spot.size);
    crewShip.group.position.set(spot.x, deck, spot.z);
    crewShip.group.rotation.set(0, pad.angle, 0);
  }
  if (crewShip) crewShip.group.visible = !!at;
  showCrew(g, d, !scenePlaying || scenePlaying.kind === 'blackout');
  man.group.visible = !s.inRover && (!landing || !!out);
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
  o.pose({ ...at, time: t + 50 });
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
  man.move({ ...m, working: g.mining && !g.s.inRover }, d, TUNE.walkSpeed);
  man.group.position.y = lift ? groundAt(m.x, m.z) + lift : floorAt(g, m);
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

/** How a rover sits on its springs: tilt and height, each with its own speed. */
type Springs = { speed: number; heading: number; x: number; z: number; steer: number; dive: number; diveV: number; roll: number; rollV: number; sink: number; sinkV: number; high: number };
const springs = new WeakMap<RoverMesh, Springs>();
function newRover(): RoverMesh { const r = makeRover(); scene.add(r.group); return r; }
/** now: the one being driven, or driven last. */
function showRover(g: Game, mesh: RoverMesh, r: Pose, now: boolean, d: number): void {
  const { group, body, wheels, arm, rack } = mesh, sx = sin(r.heading), cz = cos(r.heading);
  arm.visible = !!g.s.upgrades.arm;
  rack.visible = !!g.s.upgrades.rack;
  // Sit on the ground under the four corners.
  const h = (ahead: number, side: number) => { const p = { x: r.x + sx * ahead + cz * side, z: r.z + cz * ahead - sx * side }; return groundAt(p.x, p.z) + floorUnder(g.s.buildings, p); };
  const front = h(2.2, 0), back = h(-2.2, 0), left = h(0, 1.4), right = h(0, -1.4);
  group.position.set(r.x, (front + back + left + right) / 4 + 0.05, r.z);
  group.rotation.set(-atan2(front - back, 4.4), r.heading, atan2(left - right, 2.8));
  if (now) for (const w of wheels) w.rotation.x = g.wheel;
  if (d > 0) {
    let s = springs.get(mesh);
    if (!s || distance(s, r) > 4) springs.set(mesh, s = { speed: 0, heading: r.heading, x: r.x, z: r.z, steer: 0, dive: 0, diveV: 0, roll: 0, rollV: 0, sink: 0, sinkV: 0, high: group.position.y });
    // The body leans against what the wheels do: back when it pulls away, forwards when it brakes, outwards in a bend, and it bounces over bumps.
    const was = near(r, s), speed = ((r.x - was.x) * sx + (r.z - was.z) * cz) / d, pull = clamp((speed - s.speed) / d, -30, 30), bend = clamp(Math.atan2(sin(r.heading - s.heading), cos(r.heading - s.heading)) / d, -2.5, 2.5), bump = clamp((group.position.y - s.high) / d, -4, 4), k = Math.min(d, 1 / 30);
    s.speed = lerp(s.speed, speed, 0.35);
    s.diveV += (-s.dive * 60 - s.diveV * 7 - pull * 0.12) * k; s.dive = clamp(s.dive + s.diveV * k, -0.07, 0.07);
    s.rollV += (-s.roll * 60 - s.rollV * 7 + bend * speed * 0.24) * k; s.roll = clamp(s.roll + s.rollV * k, -0.08, 0.08);
    s.sinkV += (-s.sink * 80 - s.sinkV * 6 - bump * 1.6 + (Math.abs(speed) > 2 ? sin(g.wheel * 5.3) * sin(g.wheel * 2.1) * 3 : 0)) * k; s.sink = clamp(s.sink + s.sinkV * k, -0.12, 0.12);
    s.steer = lerp(s.steer, clamp(bend * 0.3, -0.45, 0.45), Math.min(1, d * 8));
    s.heading = r.heading; s.x = r.x; s.z = r.z; s.high = group.position.y;
    body.rotation.set(s.dive, 0, s.roll);
    body.position.y = s.sink;
    // Each wheel finds its own ground; the front pair steers one way and the back pair the other.
    wheels.forEach((w, i) => { const side = i < 3 ? -1.45 : 1.45, along = (i % 3) * 2 - 2, flat = (front - back) / 4.4 * along + (right - left) / 2.8 * -side; w.position.y = 0.74 + clamp(h(along, side) - (front + back + left + right) / 4 - flat, -0.2, 0.2); w.rotation.y = s.steer * (along / 2); });
    leaveTracks(mesh, 'wheel', r.x, r.z, r.heading, bare(g));
  }
  arm.rotation.y = now && g.s.inRover && g.mining ? sin(g.s.time * 40) * 0.03 : 0;
}

/** Headlights of the rovers nobody is driving. The one being driven has the real lamp. */
let beams = '';
function parkedBeams(g: Game): void {
  const s = g.s, out = [...s.rover && !s.inRover ? [s.rover] : [], ...others(s)].filter(r => !roomAt(s.buildings, r)).map(r => ({ ...near(s, r), heading: r.heading })), key = out.map(r => [r.x, r.z, r.heading].map(n => n.toFixed(1))).join();
  if (key === beams) return;
  beams = key;
  showLamplight('rovers', out.map(r => ({ x: r.x + sin(r.heading) * 6.6, z: r.z + cos(r.heading) * 6.6, radius: 3.4, long: 1.55, angle: r.heading, colour: LOOK.light.beam })));
}

/** Sparks and dust that go on while something is happening. */
export function actorDust(g: Game): void {
  const r = g.s.rover, t = g.target;
  if (g.mining && t && hasOre(t) && Math.random() < 0.35) puff(t.x, groundAt(t.x, t.z) + 1, t.z, LOOK.mineral[t.kind], 1, 4, 0.8);
  // Every wheel throws up its own dust, more of it the faster it goes. Roads are clean.
  if (g.s.inRover && r && g.speed > 2) {
    const s = sin(r.heading), c = cos(r.heading), much = g.speed / TUNE.roverSpeed * (bareGround(g.s.buildings, g.s.roads, r) ? 1 : 0.12);
    for (const side of [-1.5, 1.5]) for (const back of [-2.4, 0]) if (Math.random() < much * (back ? 0.75 : 0.3)) { const x = r.x + s * back + c * side, z = r.z + c * back - s * side; kickDust(x, groundAt(x, z) + 0.25, z, 1, 1.6 + much * 1.2, 1.3 + much * 1.1, 1.1); }
  }
}
