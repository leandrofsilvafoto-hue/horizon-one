// Draws the lander, commander, rover, crew ship and wreck. Reads the game, never changes it.
import * as T from 'three';
import { TUNE, ZERO } from './data.ts';
import { findBuilding, hasOre, type Game } from './game.ts';
import { LOOK } from './look.ts';
import { clamp, distance, lerp, turn } from './maths.ts';
import { discard, makeMan, makeRover, meshes, shipModel, wreckModel, type ManMesh, type RoverMesh } from './models.ts';
import { groundAt } from './planet.ts';
import type { CorpId } from './data.ts';
import { aimTorch, kickDust, puff, scene } from './world.ts';

const { sin, cos, abs, atan2 } = Math;
let ship: T.Group, man: ManMesh, rover: RoverMesh | null = null, crewShip: T.Group | null = null, accent = '';
const wreck = meshes(wreckModel());
wreck.position.set(ZERO.x, groundAt(ZERO.x, ZERO.z), ZERO.z);
wreck.rotation.y = 0.8;
scene.add(wreck);

/** Where things were one tick ago, so drawing can glide between ticks at any screen speed. */
type Pose = { x: number; z: number; heading: number };
export type Before = { man: Pose; rover: Pose | null };
const pose = (o: Pose): Pose => ({ x: o.x, z: o.z, heading: o.heading });
export const remember = (g: Game): Before => ({ man: pose(g.s), rover: g.s.rover && pose(g.s.rover) });
const between = (a: Pose | null, b: Pose, t: number): Pose => !a || distance(a, b) > 3 ? pose(b) : { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), heading: turn(a.heading, b.heading, t) };

export function resetActors(corp: CorpId): void {
  accent = LOOK.accent[corp];
  if (ship) { discard(ship); discard(man.group); }
  if (rover) discard(rover.group);
  if (crewShip) discard(crewShip);
  rover = crewShip = null;
  ship = meshes(shipModel(accent));
  ship.position.y = groundAt(0, 0);
  man = makeMan(accent);
  scene.add(ship, man.group);
}

/** The hill the commander stands on behind the main menu. It looks over the lander to the giant. */
export const HILL = { x: 62, z: 120 };
export function poseForTitle(cover: boolean): void {
  const x = cover ? HILL.x : 4.5, z = cover ? HILL.z : 8;
  man.group.position.set(x, groundAt(x, z), z);
  man.group.rotation.y = cover ? atan2(-HILL.x, -HILL.z) - 0.25 : 0.5;
  man.arms[0].rotation.x = cover ? 0.1 : 0;
  man.arms[1].rotation.x = cover ? -0.12 : 0;
  man.legs[0].rotation.x = cover ? -0.1 : 0;
  man.legs[1].rotation.x = cover ? 0.1 : 0;
}

/** What the camera should follow. */
export const focus = new T.Vector3();

export function showActors(g: Game, before: Before, t: number, d: number): void {
  const s = g.s, scenePlaying = g.cutscene;
  const m = between(before.man, s, t);
  showMan(g, m);
  if (s.rover) showRover(g, between(before.rover, s.rover, t));
  if (s.inRover) focus.copy(rover!.group.position).y += 2.5; else focus.copy(man.group.position).y += 2;
  const lead = s.inRover ? rover!.group : man.group;
  aimTorch(lead.position, lead.rotation.y, s.inRover, !scenePlaying);

  ship.position.y = groundAt(0, 0);
  const pad = findBuilding(g, 'pad');
  if ((s.crew || scenePlaying?.kind === 'crew') && pad) {
    if (!crewShip) scene.add(crewShip = meshes(shipModel(LOOK.crewShip)));
    crewShip.position.set(pad.x, groundAt(pad.x, pad.z) + 0.55, pad.z);
  }
  man.group.visible = !s.inRover && scenePlaying?.kind !== 'landing';
  if (scenePlaying && scenePlaying.kind !== 'blackout') comeDown(scenePlaying.kind === 'crew' && crewShip ? crewShip : ship, clamp((scenePlaying.t + t / 60) / scenePlaying.length, 0, 1), d);
}

function comeDown(o: T.Group, u: number, d: number): void {
  const ground = o.position.y, height = (1 - u) ** 3 * 150, { x, z } = o.position, near = () => Math.random() - 0.5;
  o.position.y += height;
  focus.copy(o.position).y = Math.min(o.position.y, ground + 40) + 2;
  if (!d) return;
  for (let i = 0; i < 2; i++) puff(x + near(), o.position.y + 1, z + near(), LOOK.flame[Math.random() < 0.5 ? 0 : 1], 1, 2, 3);
  if (height < 16) kickDust(x, ground + 0.5, z, 2, 16, 3.4);
}

function showMan(g: Game, m: Pose): void {
  const s = g.s, swing = g.stride ? sin(g.walked) * 0.75 : 0, [legL, legR] = man.legs, [armL, armR] = man.arms;
  legL.rotation.x = swing;
  legR.rotation.x = -swing;
  armL.rotation.x = -swing * 0.7;
  armR.rotation.x = g.mining ? -1.25 + sin(s.time * 30) * 0.08 : swing * 0.7;
  const floor = s.buildings.find(b => (b.kind === 'pad' && distance(b, m) < 7.7) || (b.kind === 'depot' && distance(b, m) < 4.8));
  man.group.position.set(m.x, groundAt(m.x, m.z) + (floor ? (floor.kind === 'pad' ? 0.5 : 0.3) : 0) + abs(cos(g.walked)) * 0.06 * g.stride, m.z);
  man.group.rotation.y = m.heading;
}

function showRover(g: Game, r: Pose): void {
  if (!rover) scene.add((rover = makeRover(accent)).group);
  const { group, wheels, arm, rack } = rover, sx = sin(r.heading), cz = cos(r.heading);
  arm.visible = !!g.s.upgrades.arm;
  rack.visible = !!g.s.upgrades.rack;
  // Sit on the ground under the four corners.
  const h = (ahead: number, side: number) => groundAt(r.x + sx * ahead + cz * side, r.z + cz * ahead - sx * side);
  const front = h(2.2, 0), back = h(-2.2, 0), left = h(0, 1.4), right = h(0, -1.4);
  group.position.set(r.x, (front + back + left + right) / 4 + 0.05, r.z);
  group.rotation.set(-atan2(front - back, 4.4), r.heading, atan2(left - right, 2.8));
  for (const w of wheels) w.rotation.x = g.wheel;
  arm.rotation.y = g.s.inRover && g.mining ? sin(g.s.time * 40) * 0.03 : 0;
}

/** Sparks and dust that go on while something is happening. */
export function actorDust(g: Game): void {
  const r = g.s.rover, t = g.target;
  if (g.mining && t && hasOre(t) && Math.random() < 0.35) puff(t.x, groundAt(t.x, t.z) + 1, t.z, LOOK.mineral[t.kind], 1, 4, 0.8);
  if (g.s.inRover && r && g.speed > TUNE.roverSpeed * 0.37 && Math.random() < 0.5) kickDust(r.x - sin(r.heading) * 2.6, groundAt(r.x, r.z) + 0.35, r.z - cos(r.heading) * 2.6, 1, 2.4, 2);
}
