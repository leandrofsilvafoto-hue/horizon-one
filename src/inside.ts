// Doors that open when somebody comes near, and the room you see when you walk in: the roof goes away and the walls nearest the camera with it.
import * as T from 'three';
import { distance, lerp, type Point } from './maths.ts';
import { groundAt } from './planet.ts';
import { fromPlan, planOf, toPlan } from './plans.ts';
import { hasRoom, makeRoom, type Room } from './rooms.ts';
import { levelOf, type Building } from './state.ts';
import { cutGround, filmLamp, scene } from './world.ts';

/** Rooms are kept once they are made. Crew open doors all day, and making a room anew each time stopped the game for a moment. */
const made = new Map<string, Room>();
function roomOf(b: Building): Room {
  const key = b.kind + levelOf(b);
  let room = made.get(key);
  if (!room) made.set(key, room = makeRoom(b.kind, levelOf(b)));
  return room;
}
/** All rooms there are so far, for drawing each of them once. */
export const roomsMade = (): T.Object3D[] => [...made.values()].map(r => r.group);
/** Make one room that will be needed, before its door opens. Returns it, or null when all are there. */
export function readyRoom(all: Building[]): T.Object3D | null {
  const b = all.find(b => hasRoom(b.kind) && !made.has(b.kind + levelOf(b)));
  return b ? roomOf(b).group : null;
}
let shown: { b: Building; room: Room } | null = null;
const opened = new WeakMap<Building, number>();
/** How far open a building's door is, 0 to 1. */
export const doorOpen = (b: Building): number => opened.get(b) ?? 0;

/** Move the doors. Returns true when any of them moved. */
export function moveDoors(all: Building[], people: (Point & { reach: number })[], d: number): boolean {
  let moved = false;
  for (const b of all) {
    const door = planOf(b)?.door;
    if (!door || b.built < 1) continue;
    const at = fromPlan(b, door), want = people.some(p => distance(p, at) < p.reach + door.wide / 2) ? 1 : 0, now = doorOpen(b);
    if (now === want) continue;
    opened.set(b, want > now ? Math.min(1, now + d * 1.7) : Math.max(0, now - d * 1.1));
    moved = true;
  }
  return moved;
}

/** Draw the room behind an open door, or the one the commander is in. */
export function showRoom(all: Building[], here: Building | null, near: Point): void {
  const open = here ?? all.filter(b => hasRoom(b.kind) && doorOpen(b) > 0).sort((a, b) => distance(a, near) - distance(b, near))[0] ?? null;
  if (open === (shown?.b ?? null)) return;
  if (shown) { shown.room.group.removeFromParent(); shown = null; cutGround(null); }
  if (!open || !hasRoom(open.kind)) return;
  const room = roomOf(open);
  room.group.position.set(open.x, groundAt(open.x, open.z) + planOf(open)!.floor, open.z);
  room.group.rotation.y = open.angle;
  scene.add(room.group);
  shown = { b: open, room };
  const { room: r, round } = planOf(open)!;
  cutGround(open, round ? [round.wall + 0.1, -1, 0, 0] : [r![0] - 0.1, r![1] + 0.1, r![2] - 0.1, r![3] + 0.1]);
}
export function resetInside(): void { shown?.room.group.removeFromParent(); shown = null; cutGround(null); }

const ROOM_LIGHT: Partial<Record<Building['kind'], string>> = { foundry: '#ffc79a', hydro: '#fff0f4' };
const lampAt = new T.Vector3();
/** Leave out the walls between the camera and the room, and light it. */
export function viewRoom(here: Building | null, camera: T.Vector3): void {
  if (!shown) return;
  const eye = toPlan(shown.b, camera), [x0, x1, z0, z1] = planOf(shown.b)!.room!, round = planOf(shown.b)!.round;
  for (const w of shown.room.walls) {
    // A wall faces the room. Seen from behind it would hide the room.
    const x = round ? -w.x * round.wall : w.x > 0.5 ? x0 : w.x < -0.5 ? x1 : 0, z = round ? -w.z * round.wall : w.z > 0.5 ? z0 : w.z < -0.5 ? z1 : 0;
    w.mesh.visible = !here || (eye.x - x) * w.x + (eye.z - z) * w.z > 0;
  }
  if (!here) return;
  const plan = planOf(here)!, mid = fromPlan(here, { x: lerp(x0, x1, 0.5), z: lerp(z0, z1, 0.5) });
  // Hung well above the missing roof, so nothing tall right under it burns out.
  filmLamp(lampAt.set(mid.x, groundAt(here.x, here.z) + plan.floor + (here.kind === 'hydro' ? 11 : 7), mid.z), here.kind === 'depot' ? 55 : here.kind === 'hydro' ? 170 : 105, ROOM_LIGHT[here.kind] ?? '#ffe6c8');
}
