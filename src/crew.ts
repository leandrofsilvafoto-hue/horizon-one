// Draws the crew. Where they are and what they do is decided in people.ts; here they walk through doors, work and leave tracks.
import { isChest } from './chests.ts';
import { rovers, type Game } from './game.ts';
import { LOOK } from './look.ts';
import { distance, lerp, near, turn, type Point } from './maths.ts';
import { makeMan, type Man } from './man.ts';
import { crewOf, doingOf } from './people.ts';
import { groundAt } from './planet.ts';
import { floorUnder, fromPlan, keepOut, planOf, roomAt, toPlan } from './plans.ts';
import { bareGround } from './roads.ts';
import type { Building } from './state.ts';
import { leaveTracks } from './tracks.ts';
import { scene } from './world.ts';

const { atan2, min, max } = Math;
/** deep: how far in they are, 0 outside the door, 1 at their place in the room. room: the building it is about. */
type Shown = { man: Man; deep: number; room: Building | null; x: number; z: number; heading: number };
const shown = new Map<number, Shown>();
const ENTER = 2.6; // seconds from outside the door to a place in the room

export function resetCrew(): void { for (const c of shown.values()) c.man.discard(); shown.clear(); }

/** The door, and a place inside for the i-th person there. */
function wayIn(b: Building, i: number): { door: Point; inside: Point; face: Point } {
  const plan = planOf(b), door = plan?.door ?? { x: 0, z: 4.6 }, all = plan?.stations ?? [], places = [...all.filter(o => !isChest(o.id)), ...all.filter(o => isChest(o.id))], s = places[i % max(1, places.length)] ?? { x: door.x, z: door.z - 2.5 };
  // Beside the place itself, so the commander can still get to it.
  const inside = fromPlan(b, { x: s.x + (i >= places.length ? -0.85 : 0.85), z: s.z }), at = toPlan(b, inside), face = plan?.round ? { x: 0, z: 0 } : { x: at.x, z: at.z * 3 };
  if (plan?.room) keepOut(b, inside, 0.4);
  return { door: fromPlan(b, door), inside, face: fromPlan(b, face) };
}

export function showCrew(g: Game, d: number, visible: boolean): void {
  const all = crewOf(g);
  if (!all.length || !visible) { if (shown.size) resetCrew(); return; }
  const here = roomAt(g.s.buildings, g.s.inRover ? rovers(g.s)[0] : g.s);
  all.forEach((p, i) => {
    const m = doingOf(g, p);
    if (!m) return;
    let c = shown.get(p.who);
    if (!c) {
      const man = makeMan(LOOK.accent, i * 1.7 + 0.4);
      man.close(false);
      scene.add(man.group);
      shown.set(p.who, c = { man, deep: m.there && m.task.inside ? 1 : 0, room: null, x: p.x, z: p.z, heading: m.heading });
    }
    const inside = m.there ? m.task.inside : undefined;
    if (inside) c.room = inside;
    c.deep = min(1, max(0, c.deep + (inside && inside === c.room ? d : -d) / ENTER));
    let at: Point = near(g.s, p), heading = m.heading;
    if (c.deep > 0 && c.room) {
      const { door, inside: spot, face } = wayIn(c.room, all.filter((o, k) => k < i && doingOf(g, o)?.task.inside === c.room).length), k = c.deep * 2, going = c.deep < 1;
      const a = k < 1 ? p : door, b = k < 1 ? door : spot, t = k < 1 ? k : k - 1;
      at = { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t) };
      heading = going ? atan2(b.x - a.x, b.z - a.z) + (inside ? 0 : Math.PI) : atan2(face.x - spot.x, face.z - spot.z);
      c.man.group.visible = c.deep < 0.5 || (here === c.room && !!planOf(c.room)?.room);
    } else { c.room = null; c.man.group.visible = true; }
    // The rules move sixty times a second at most, so glide a little on faster screens, and turn without jumps.
    const jump = distance(c, at) > 4, ease = jump ? 1 : 1 - Math.exp(-d * 25);
    if (m.there && m.task.aboard) c.man.group.visible = false;
    c.x = lerp(c.x, at.x, ease); c.z = lerp(c.z, at.z, ease);
    c.heading = jump ? heading : turn(c.heading, heading, min(1, d * 9));
    if (jump) { c.x = at.x; c.z = at.z; }
    c.man.move({ x: c.x, z: c.z, heading: c.heading, working: m.there && (m.task.tool || (c.deep === 1 && m.task.key.startsWith('work'))) || false }, d);
    if (c.man.group.visible && c.deep === 0) leaveTracks(c.man, 'foot', c.x, c.z, c.heading, (x, z) => bareGround(g.s.buildings, g.s.roads, { x, z }));
    c.man.group.position.y = groundAt(c.x, c.z) + floorUnder(g.s.buildings, c);
  });
}
/** Everybody on their way through a door, so that it opens for them. */
export function atDoors(g: Game): (Point & { reach: number })[] {
  return crewOf(g).flatMap(p => { const c = shown.get(p.who); return c && c.deep > 0 && c.deep < 1 ? [{ x: c.x, z: c.z, reach: 2.2 }] : []; });
}
