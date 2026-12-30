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
    solid: [[-3.35, -0.6, -2.5, -1.55], [-3.35, -2.45, -1.55, 0.9], [0.5, 3.35, -2.5, -1.8], [-3.35, -1.3, 1.65, 2.5], [-3.35, -2.45, 0.9, 1.65]],
    stations: [{ id: 'bench', name: 'Workbench', x: -1.6, z: -0.95 }, { id: 'locker', name: 'Lockers', x: 1.9, z: -1.2 }, { id: 'chest', name: 'Storage chest', x: -2.05, z: 1.1 }],
  },
  depot: {
    floor: 0.3, room: [-4.5, 4.5, -4, 4], high: 4.4, door: { x: 0, z: 4.14, wide: 6, high: 4.3 },
    solid: [[-4.5, -3.75, -3.6, -0.6], [3.7, 4.5, -3.8, -1.7], [3.85, 4.5, 0.4, 2.4]],
    stations: [{ id: 'console', name: 'Vehicle console', x: 3.3, z: 1.4 }, { id: 'locker', name: 'Lockers', x: -3.2, z: -2.1 }],
    bay: { z: 0.1 },
  },
  foundry: {
    floor: 0.3, room: [-4.2, 4.2, -3.5, 2.9], high: 3.2, door: { x: 1.8, z: 3.04, wide: 2.2, high: 2.5 },
    solid: [[-4.2, -1.7, -3.5, -1.2], [-0.9, 1.5, -3.5, -2.2], [-4.2, -3.3, 0.9, 2.5], [3.3, 4.2, -2.6, 0.2], [4.35, 5.85, -0.2, 1.4]],
    stations: [{ id: 'furnace', name: 'Furnace', x: -2.4, z: -0.6 }, { id: 'press', name: 'Rolling press', x: 0.3, z: -1.6 }, { id: 'chest', name: 'Storage chest', x: -2.7, z: 1.7 }],
  },
  hydro: {
    floor: 0.3, room: [-3.6, 3.6, -5.4, 5.4], high: 1, door: { x: 0, z: 5.54, wide: 2.4, high: 2.5 },
    solid: [[-3.25, -2.25, -4.7, 3.5], [2.25, 3.25, -4.7, 3.5], [-0.5, 0.5, -4.7, 1.7], [-2.8, -1.2, -7, -5.7], [1.2, 2.8, -7, -5.7], [2.6, 3.6, 4.1, 5.1]],
    stations: [{ id: 'racks', name: 'Growing racks', x: 0, z: 2.4 }, { id: 'tank', name: 'Water tank', x: 2.1, z: 4.4 }],
  },
  comms: {
    floor: 0.38, high: 0, deck: { x: 0, z: 0, r: 4.3 },
    solid: [[-1.9, 1.9, -2.5, 0.9], [1.5, 4.05, -0.3, 2.1], [-2.4, -1, 1.85, 2.35], [-3.3, -2.5, -1.6, 0.2]],
    stations: [{ id: 'console', name: 'Transmitter', x: -1.7, z: 3 }],
  },
  spaceport: {
    floor: 0.7, high: 0, deck: { x: -2.6, z: 0.6, r: 10.6 },
    solid: [[9.2, 12.6, -3, 5.8], [5.2, 9.2, 0.6, 2.3], [8.9, 12, -7.8, -4.6], [8.6, 10.6, 6.9, 8.9], [7.3, 9.3, 8.7, 10.7], [-13, -12.2, -5, -4.2], [-13, -12.2, 6, 6.8], [3, 3.8, -12, -11.2], [0.9, 2.3, 9, 9.55], [2.95, 3.65, 6.3, 6.9]],
    stations: [{ id: 'console', name: 'Port control', x: 1.6, z: 10.2 }],
  },
};

/** The ground each building takes up, at its largest, in metres from its middle. It faces the road with its front. door: how far to the side the door is. */
export const FOOT: Record<BuildingKind, { front: number; back: number; side: number; door?: number }> = {
  solar: { front: 3.2, back: 3.2, side: 3.2 }, battery: { front: 1.6, back: 1.6, side: 2.2 }, oxygen: { front: 3.2, back: 3.2, side: 3.2 },
  foundry: { front: 3.4, back: 4, side: 5.9, door: 1.8 }, habitat: { front: 5.4, back: 5, side: 5 }, workshop: { front: 3, back: 3, side: 4, door: 1.7 },
  hydro: { front: 6.4, back: 6.4, side: 6.4 }, depot: { front: 4.5, back: 4.5, side: 10.6 }, pad: { front: 8, back: 8, side: 8 },
  comms: { front: 4.6, back: 4.6, side: 4.6 }, spaceport: { front: 12.2, back: 12, side: 13 }, command: { front: 6, back: 6, side: 6 }, reactor: { front: 6, back: 6, side: 6 },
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

/** Is something round standing in the way of this building's door? A garage needs room to drive out. */
export function blocksDoor(b: Point & { angle: number; kind: BuildingKind }, p: Point, radius: number): boolean {
  const plan = PLANS[b.kind], d = plan?.door;
  if (!d) return false;
  const q = toPlan(b, p), half = plan.bay ? d.wide / 2 : 0.8, far = d.z + (plan.bay ? 6 : 2.4);
  return hypot(q.x - max(d.x - half, min(d.x + half, q.x)), q.z - max(d.z, min(far, q.z))) < radius;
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
