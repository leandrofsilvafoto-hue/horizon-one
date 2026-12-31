// Turrets, searchlights and base lights: what they see, whom they follow, when they fire, and when they are lit. Drawing is in guard.ts.
import { BLD, CREW, GAIN, TUNE, isPost } from './data.ts';
import { sunHeight, type Game, type Gun, type Mark } from './game.ts';
import { angleBetween, clamp, distance, near } from './maths.ts';
import { groundAt } from './planet.ts';
import { gridOf, isPowered } from './power.ts';
import { levelOf, type Building } from './state.ts';
import { wallHit } from './walls.ts';

const { atan2, abs, min, max, sin, hypot } = Math;
/** Metres above the ground: the pivot of the gun, and of the beam. */
export const GUN = { up: 4.35, light: 6.9 };
/** Dark enough for lamps. They come on a little before the sun is down. */
export const isDark = (s: { time: number }): boolean => sunHeight(s) < 0.12;
/** Close enough to the magnetic field of something with power. */
export function inField(g: Game, b: Building): boolean {
  if (hypot(b.x, b.z) - 6 < TUNE.lampReach) return true;
  return g.s.buildings.some(o => !isPost(o.kind) && distance(o, b) - BLD[o.kind].radius < TUNE.lampReach && isPowered(g, o) && live(g, o));
}
const live = (g: Game, o: Building) => { const l = gridOf(g, o.id); return l.made > 0 || l.stored > 0; };

/** Does this post draw its extra power now? Not known for anything else. */
export const postWorks = (g: Game, b: Building): boolean => b.kind === 'searchlight' ? b.built >= 1 && isDark(g.s) : b.kind === 'turret' && g.guns.get(b.id)?.mark != null;
export const gunRange = (g: Game, b: Building): number => (b.kind === 'turret' ? GAIN.range[levelOf(b) - 1] : TUNE.beam) * (g.manned.has(b.id) ? CREW.manned.range : 1);
export const gunRate = (g: Game, b: Building): number => GAIN.shots[levelOf(b) - 1] * (g.manned.has(b.id) ? CREW.manned.shots : 1);
/** The nearest thing it can see. A wall hides what is behind it, unless the gun looks over it. */
function pick(g: Game, b: Building, up: number): Mark | null {
  let best: Mark | null = null, far = gunRange(g, b);
  for (const m of g.marks) { const d = distance(b, m); if (m.health > 0 && d < far && wallHit(g, b, near(b, m), up, m.up) === null) { far = d; best = m; } }
  return best;
}
const fresh = (b: Building): Gun => ({ yaw: b.angle, pitch: 0, mark: null, cool: 0, shots: 0, since: 99 });
export const gunOf = (g: Game, b: Building): Gun => { let o = g.guns.get(b.id); if (!o) g.guns.set(b.id, o = fresh(b)); return o; };

/** One small step of play. Nothing here happens while the game is closed. hit: takes health off a mark. */
export function runPosts(g: Game, d: number, hit: (m: Mark, amount: number) => void): void {
  if ((g.litTimer -= d) <= 0) {
    g.litTimer = 0.5;
    g.lit = new Set(isDark(g.s) ? g.s.buildings.filter(b => b.kind === 'lamp' && b.built >= 1 && inField(g, b)).map(b => b.id) : []);
  }
  for (const b of g.s.buildings) {
    if ((b.kind !== 'turret' && b.kind !== 'searchlight') || b.built < 1) continue;
    const o = gunOf(g, b), gun = b.kind === 'turret', up = gun ? GUN.up : GUN.light, on = isPowered(g, b) && (gun || isDark(g.s)), m = on && g.marks.length ? pick(g, b, up) : null;
    o.mark = m?.id ?? null;
    o.since += d;
    o.cool = max(0, o.cool - d);
    if (!on) { o.pitch += (0.35 - o.pitch) * min(1, d * 1.5); continue; } // without power its nose hangs down
    let yaw = b.angle + sin(g.s.time * (gun ? 0.16 : 0.13) + b.id * 2.4) * (gun ? 1.1 : 1.5), pitch = gun ? 0.04 : 0.19;
    if (m) { const at = near(b, m), flat = distance(b, m); yaw = atan2(at.x - b.x, at.z - b.z); pitch = -atan2(groundAt(m.x, m.z) + m.up - groundAt(b.x, b.z) - up, flat); }
    const most = (m ? 2.6 : 0.5) * d, off = angleBetween(o.yaw, yaw);
    o.yaw += clamp(off, -most, most);
    o.pitch += clamp(pitch - o.pitch, -most, most);
    if (!gun || !m || o.cool > 0 || abs(off) > 0.06 || abs(pitch - o.pitch) > 0.08) continue;
    o.cool = 1 / gunRate(g, b);
    o.since = 0;
    g.events.push({ type: 'fire', gun: b.id, barrel: o.shots++, to: { x: m.x, z: m.z, up: m.up } });
    g.events.push({ type: 'soundAt', name: 'turret', x: b.x, z: b.z });
    hit(m, GAIN.hit[levelOf(b) - 1]);
  }
}
/** What a post is up to, in a few words. */
export function postText(g: Game, b: Building): string {
  if (b.kind === 'lamp') return !inField(g, b) ? `No building with power within ${TUNE.lampReach} m` : isDark(g.s) ? 'On' : 'Comes on after dark';
  const o = g.guns.get(b.id), who = g.manned.has(b.id) ? ', with your crew at it' : '';
  if (b.kind === 'searchlight' && !isDark(g.s)) return 'Comes on after dark' + who;
  return (o?.mark != null ? b.kind === 'turret' ? 'Firing' : 'Following something' : b.kind === 'turret' ? 'Keeping watch' : 'Sweeping the ground') + who;
}
