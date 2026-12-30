// The four crew, once they have landed: they stroll about the base and look after things. Only for show, never saved.
import { BLD } from './data.ts';
import { rovers, type Game } from './game.ts';
import { LOOK } from './look.ts';
import { distance, turn } from './maths.ts';
import { makeMan, type Man } from './man.ts';
import { groundAt } from './planet.ts';
import { floorUnder } from './plans.ts';
import { bareGround } from './roads.ts';
import { leaveTracks } from './tracks.ts';
import { scene } from './world.ts';

const { sin, cos, atan2, hypot, min, random, PI } = Math;
type Member = { man: Man; x: number; z: number; heading: number; to: { x: number; z: number; look: number }; wait: number; working: boolean; stuck: number };
let crew: Member[] = [];
const WALK = 1.75; // metres a second

export function resetCrew(): void { for (const c of crew) c.man.discard(); crew = []; }

/** Somewhere to be: beside a building, facing it. */
function errand(g: Game): Member['to'] {
  const homes = g.s.buildings.filter(b => b.built >= 1 && b.kind !== 'pad' && b.kind !== 'spaceport'), b = homes[Math.floor(random() * homes.length)];
  if (!b) return { x: 8 + random() * 5, z: 8 + random() * 5, look: random() * 6 };
  const a = random() * 2 * PI, r = BLD[b.kind].radius + 1;
  return { x: b.x + sin(a) * r, z: b.z + cos(a) * r, look: a + PI };
}
export function showCrew(g: Game, d: number, shown: boolean): void {
  if (!g.s.crew || !shown) { if (crew.length) resetCrew(); return; }
  while (crew.length < min(4, g.s.crew)) {
    const to = errand(g), man = makeMan(LOOK.accent, crew.length * 1.7 + 0.4);
    man.close(false);
    scene.add(man.group);
    crew.push({ man, x: to.x, z: to.z, heading: to.look, to, wait: random() * 8, working: false, stuck: 0 });
  }
  const walls = [{ x: g.s.x, z: g.s.z, r: g.s.inRover ? 0.1 : 1.1 }, ...rovers(g.s).map(r => ({ x: r.x, z: r.z, r: 3.2 })), ...g.ship.circles, ...g.s.buildings.filter(b => b.kind !== 'pad' && b.kind !== 'spaceport').map(b => ({ x: b.x, z: b.z, r: BLD[b.kind].radius + 0.4 }))];
  for (const c of crew) {
    const left = distance(c, c.to);
    if (left < 0.7 || c.stuck > 6) {
      c.heading = turn(c.heading, c.to.look, min(1, d * 4));
      if ((c.wait -= d) < 0) { c.to = errand(g); c.wait = 4 + random() * 10; c.working = random() < 0.4; c.stuck = 0; }
    } else {
      // Head there, sliding around anything in the way.
      let x = (c.to.x - c.x) / left, z = (c.to.z - c.z) / left;
      for (const w of walls) {
        const dx = c.x - w.x, dz = c.z - w.z, far = hypot(dx, dz), gap = far - w.r;
        if (gap > 1.6 || x * dx + z * dz > 0) continue;
        const side = x * -dz + z * dx > 0 ? 1 : -1, k = 1 - Math.max(0, gap) / 1.6;
        x += (-dz / far * side * 1.6 + dx / far * 0.5) * k;
        z += (dx / far * side * 1.6 + dz / far * 0.5) * k;
      }
      c.heading = turn(c.heading, atan2(x, z), min(1, d * 3.5));
      c.x += sin(c.heading) * WALK * d;
      c.z += cos(c.heading) * WALK * d;
      for (const w of walls) { const far = hypot(c.x - w.x, c.z - w.z); if (far < w.r) { c.x = w.x + (c.x - w.x) / far * w.r; c.z = w.z + (c.z - w.z) / far * w.r; } }
      if (distance(c, c.to) > left - WALK * d * 0.2) c.stuck += d;
    }
    c.man.move({ x: c.x, z: c.z, heading: c.heading, working: c.working && left < 0.7 }, d);
    leaveTracks(c.man, 'foot', c.x, c.z, c.heading, (x, z) => bareGround(g.s.buildings, g.s.roads, { x, z }));
    c.man.group.position.y = groundAt(c.x, c.z) + floorUnder(g.s.buildings, c);
  }
}
