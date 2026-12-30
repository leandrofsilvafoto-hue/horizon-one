// The floor plan of every building you can walk into or around: walls, doors, furniture and the places where you work.
// Measured in metres from the middle of the building. x is to its left when you stand at the door looking out, z points out of the front door.
import type { BuildingKind } from './data.ts';
import type { Point } from './maths.ts';
import type { Building } from './state.ts';

const { sin, cos, min, max, abs, hypot } = Math;
/** x from, x to, z from, z to. */
export type Rect = [number, number, number, number];
export type Door = { x: number; z: number; wide: number; high: number };
/** Somewhere to work. x and z: where you stand. */
export type Station = { id: string; name: string; x: number; z: number; reach?: number };
export type Plan = {
  floor: number; // height you stand at
  room?: Rect; // the walls' inner faces. No room: the building is only walked around
  high: number; // of the room's walls
  door?: Door; // always in the front wall
  solid: Rect[]; // furniture, and the outside parts of buildings without a room
  stations: Station[];
  deck?: { x: number; z: number; r: number }; // a raised floor in the open
  bay?: { z: number }; // where the rover parks
};
export const WALL = 0.28;

export const PLANS: Partial<Record<BuildingKind, Plan>> = {
  workshop: {
    floor: 0.3, room: [-3.35, 3.35, -2.5, 2.5], high: 3, door: { x: 1.7, z: 2.64, wide: 2, high: 2.5 },
    solid: [[-3.35, -0.6, -2.5, -1.55], [-3.35, -2.45, -1.55, 0.9], [0.5, 3.35, -2.5, -1.8], [-2.9, -1.3, 1.65, 2.5]],
    stations: [{ id: 'bench', name: 'Workbench', x: -1.6, z: -0.95 }, { id: 'locker', name: 'Lockers', x: 1.9, z: -1.2 }, { id: 'chest', name: 'Storage chest', x: -2.05, z: 1.1 }],
  },
  depot: {
    floor: 0.3, room: [-4.5, 4.5, -4, 4], high: 4.4, door: { x: 0, z: 4.14, wide: 6, high: 4.3 },
    solid: [[-4.5, -3.75, -3.6, -0.6], [3.7, 4.5, -3.8, -1.7], [3.85, 4.5, 0.4, 2.4]],
    stations: [{ id: 'console', name: 'Vehicle console', x: 3.3, z: 1.4 }, { id: 'locker', name: 'Lockers', x: -3.2, z: -2.1 }],
    bay: { z: 0.1 },
  },
};

/** Where a place on the ground lies in the building's own plan, and back again. */
export const toPlan = (b: Point & { angle: number }, p: Point): Point => {
  const x = p.x - b.x, z = p.z - b.z, s = sin(b.angle), c = cos(b.angle);
  return { x: x * c - z * s, z: x * s + z * c };
};
export const fromPlan = (b: Point & { angle: number }, p: Point): Point => {
  const s = sin(b.angle), c = cos(b.angle);
  return { x: b.x + p.x * c + p.z * s, z: b.z - p.x * s + p.z * c };
};

const inRect = (p: Point, [x0, x1, z0, z1]: Rect, edge = 0) => p.x > x0 - edge && p.x < x1 + edge && p.z > z0 - edge && p.z < z1 + edge;
/** The building this place is inside of, or null out in the open. */
export function roomAt(all: Building[], p: Point): Building | null {
  for (const b of all) {
    const room = b.built >= 1 && PLANS[b.kind]?.room;
    if (room && hypot(b.x - p.x, b.z - p.z) < 16 && inRect(toPlan(b, p), room, 0.1)) return b;
  }
  return null;
}
/** How far above the ground you stand here, because of a floor. */
export function floorUnder(all: Building[], p: Point): number {
  for (const b of all) {
    const plan = PLANS[b.kind];
    if (!plan || b.built < 1 || hypot(b.x - p.x, b.z - p.z) > 24) continue;
    const q = toPlan(b, p);
    if (plan.deck) { const k = plan.deck.r - hypot(q.x - plan.deck.x, q.z - plan.deck.z); if (k > 0) return plan.floor * min(1, k / 0.8); }
    if (plan.room) {
      if (inRect(q, plan.room, WALL)) return plan.floor;
      // A short ramp in front of the door.
      const d = plan.door!, out = q.z - d.z;
      if (abs(q.x - d.x) < d.wide / 2 + 0.2 && out > 0 && out < 1.1) return plan.floor * (1 - out / 1.1);
    }
  }
  return 0;
}

/** The walls around a room, with a gap for the door. */
export function walls({ room, door }: Plan): Rect[] {
  if (!room || !door) return [];
  const [x0, x1, z0, z1] = room, w = WALL;
  return [[x0 - w, x0, z0 - w, z1 + w], [x1, x1 + w, z0 - w, z1 + w], [x0, x1, z0 - w, z0], [x0, door.x - door.wide / 2, z1, z1 + w], [door.x + door.wide / 2, x1, z1, z1 + w]];
}
const solids = Object.fromEntries(Object.entries(PLANS).map(([kind, plan]) => [kind, [...walls(plan), ...plan.solid]])) as Record<BuildingKind, Rect[]>;

/** Push something round out of the walls and furniture. */
export function keepOut(b: Building, p: Point, radius: number): void {
  const q = toPlan(b, p);
  let moved = false;
  for (const [x0, x1, z0, z1] of solids[b.kind]) {
    const dx = q.x - max(x0, min(x1, q.x)), dz = q.z - max(z0, min(z1, q.z)), d = hypot(dx, dz);
    if (d >= radius) continue;
    moved = true;
    if (d > 1e-6) { q.x += dx / d * (radius - d); q.z += dz / d * (radius - d); continue; }
    // Right inside: leave by the nearest face.
    const ways = [q.x - x0, x1 - q.x, q.z - z0, z1 - q.z], k = ways.indexOf(min(...ways));
    if (k === 0) q.x = x0 - radius; else if (k === 1) q.x = x1 + radius; else if (k === 2) q.z = z0 - radius; else q.z = z1 + radius;
  }
  if (moved) Object.assign(p, fromPlan(b, q));
}

/** The place to work that is in reach, or null. */
export function stationAt(b: Building, p: Point): Station | null {
  const q = toPlan(b, p);
  let best: Station | null = null, reach = Infinity;
  for (const s of PLANS[b.kind]?.stations ?? []) { const d = hypot(s.x - q.x, s.z - q.z); if (d < (s.reach ?? 1.35) && d < reach) { best = s; reach = d; } }
  return best;
}
